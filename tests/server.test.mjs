import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { request } from "node:http";
import path from "node:path";
import { spawn } from "node:child_process";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const projectParent = path.dirname(projectRoot);
const projectName = path.basename(projectRoot);
let baseUrl;
let server;
let siblingRoot;
const secret = `outside-${Date.now()}`;

before(async () => {
  siblingRoot = await mkdtemp(path.join(projectParent, `${projectName}-secret-`));
  await writeFile(path.join(siblingRoot, "secret.txt"), secret);
  await mkdir(path.join(siblingRoot, "nested"));

  server = spawn(process.execPath, ["scripts/serve-demo.mjs", "0", "--strict"], {
    cwd: projectRoot,
    stdio: ["ignore", "pipe", "pipe"]
  });
  const [url] = await Promise.race([
    waitForServerUrl(server),
    once(server, "exit").then(([code]) => {
      throw new Error(`demo server exited before listening with code ${code}`);
    })
  ]);
  baseUrl = url;
});

after(async () => {
  if (server && server.exitCode === null) {
    server.kill("SIGTERM");
    await once(server, "exit");
  }
  if (siblingRoot) await rm(siblingRoot, { recursive: true, force: true });
});

test("serves files inside the document root", async () => {
  const response = await get("/");
  assert.equal(response.status, 200);
  assert.match(response.body, /Chakra Box Plot/);
});

test("rejects encoded separators that traverse into a sibling-prefix directory", async () => {
  const siblingName = path.basename(siblingRoot);
  const response = await get(`/..%2f${siblingName}%2fsecret.txt`);
  assert.equal(response.status, 403);
  assert.doesNotMatch(response.body, new RegExp(secret));
});

test("never serves parent traversal or sibling-prefix paths", async () => {
  const siblingName = path.basename(siblingRoot);
  for (const pathname of [
    `/../${siblingName}/secret.txt`,
    `/%2e%2e/${siblingName}/secret.txt`,
    `/..%5c${siblingName}%5csecret.txt`
  ]) {
    const response = await get(pathname);
    assert.notEqual(response.status, 200, pathname);
    assert.doesNotMatch(response.body, new RegExp(secret), pathname);
  }
});

function waitForServerUrl(child) {
  return new Promise((resolve, reject) => {
    let output = "";
    child.stdout.on("data", (chunk) => {
      output += chunk;
      const match = output.match(/(http:\/\/127\.0\.0\.1:\d+)/);
      if (match) resolve([match[1]]);
    });
    child.stderr.on("data", (chunk) => {
      output += chunk;
    });
    child.on("error", reject);
  });
}

function get(pathname) {
  return new Promise((resolve, reject) => {
    const req = request(`${baseUrl}${pathname}`, (response) => {
      let body = "";
      response.setEncoding("utf8");
      response.on("data", (chunk) => {
        body += chunk;
      });
      response.on("end", () => {
        resolve({ status: response.statusCode, body });
      });
    });
    req.on("error", reject);
    req.end();
  });
}
