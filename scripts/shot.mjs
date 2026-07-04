import { chromium, devices } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const baseURL = process.env.BASE_URL || "http://127.0.0.1:5177";
const artifactsDir = path.join(root, "artifacts");
mkdirSync(artifactsDir, { recursive: true });

let server = null;

async function isReachable(url) {
  try {
    const response = await fetch(url);
    return response.ok;
  } catch {
    return false;
  }
}

async function waitForServer(url) {
  for (let i = 0; i < 50; i += 1) {
    if (await isReachable(url)) return;
    await new Promise((resolve) => setTimeout(resolve, 120));
  }
  throw new Error(`Timed out waiting for ${url}`);
}

if (!process.env.BASE_URL && !(await isReachable(baseURL))) {
  server = spawn(process.execPath, ["scripts/serve-demo.mjs", "5177", "--strict"], {
    cwd: root,
    stdio: "ignore"
  });
  await waitForServer(baseURL);
}

const browser = await chromium.launch();
try {
  for (const [name, config] of [
    ["desktop", { viewport: { width: 1440, height: 1000 } }],
    ["mobile", devices["Pixel 7"]]
  ]) {
    const context = await browser.newContext(config);
    const page = await context.newPage();
    await page.goto(baseURL, { waitUntil: "networkidle" });
    await page.waitForSelector(".cbp-svg");
    await page.screenshot({
      path: path.join(artifactsDir, `demo-${name}-latest.png`),
      fullPage: true
    });
    await context.close();
  }
} finally {
  await browser.close();
  if (server) server.kill("SIGTERM");
}
