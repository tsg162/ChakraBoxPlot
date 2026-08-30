import assert from "node:assert/strict";
import { cp, mkdtemp, mkdir, readFile, rm } from "node:fs/promises";
import { spawn } from "node:child_process";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const cleanRoot = await mkdtemp(path.join(projectRoot, ".package-smoke-"));
const consumerRoot = await mkdtemp(path.join(os.tmpdir(), "chakra-box-plot-consumer-"));

try {
  for (const entry of [
    "package.json",
    "package-lock.json",
    "README.md",
    "SPECS.md",
    "src",
    "vite.config.js"
  ]) {
    await cp(path.join(projectRoot, entry), path.join(cleanRoot, entry), { recursive: true });
  }

  const packOutput = await run(
    process.platform === "win32" ? "npm.cmd" : "npm",
    ["pack", "--json", "--pack-destination", consumerRoot],
    {
      cwd: cleanRoot,
      env: {
        ...process.env,
        PATH: `${path.join(projectRoot, "node_modules", ".bin")}${path.delimiter}${process.env.PATH || ""}`
      }
    }
  );
  const jsonStart = packOutput.lastIndexOf("\n[");
  const packResult = JSON.parse(packOutput.slice(jsonStart >= 0 ? jsonStart + 1 : 0)).at(-1);
  assert.ok(packResult?.filename, "npm pack did not report a tarball filename");

  const packagedFiles = new Set(packResult.files.map((file) => file.path));
  assert.ok(packagedFiles.has("dist/chakra-box-plot.js"), "ES build is missing from the tarball");
  assert.ok(
    packagedFiles.has("dist/chakra-box-plot.iife.js"),
    "IIFE build is missing from the tarball"
  );

  const packageDirectory = path.join(consumerRoot, "node_modules", "@chakra-box-plot", "core");
  await mkdir(path.dirname(packageDirectory), { recursive: true });
  await run(
    process.platform === "win32" ? "npm.cmd" : "npm",
    [
      "install",
      "--ignore-scripts",
      "--no-audit",
      "--no-fund",
      path.join(consumerRoot, packResult.filename)
    ],
    { cwd: consumerRoot }
  );

  const publicExports = [
    "BoxPlot",
    "computeBoxStats",
    "computeDensity",
    "createBoxPlot",
    "normalizeData"
  ];
  const importOutput = await run(
    process.execPath,
    [
      "--input-type=module",
      "--eval",
      'import * as library from "@chakra-box-plot/core"; console.log(JSON.stringify(Object.fromEntries(Object.entries(library).map(([name, value]) => [name, typeof value]))));'
    ],
    { cwd: consumerRoot }
  );
  const importedTypes = JSON.parse(importOutput);
  for (const publicExport of publicExports) {
    assert.equal(
      importedTypes[publicExport],
      "function",
      `public export ${publicExport} is not importable`
    );
  }

  const installedPackage = JSON.parse(
    await readFile(path.join(packageDirectory, "package.json"), "utf8")
  );
  assert.equal(installedPackage.exports["."].import, "./dist/chakra-box-plot.js");
  console.log(
    `package smoke passed: ${packResult.filename} contains both builds and imports ${publicExports.length} public exports`
  );
} finally {
  await Promise.all([
    rm(cleanRoot, { recursive: true, force: true }),
    rm(consumerRoot, { recursive: true, force: true })
  ]);
}

function run(command, args, options) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      ...options,
      stdio: ["ignore", "pipe", "pipe"]
    });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (chunk) => {
      stdout += chunk;
    });
    child.stderr.on("data", (chunk) => {
      stderr += chunk;
    });
    child.on("error", reject);
    child.on("exit", (code) => {
      if (code === 0) {
        resolve(stdout);
      } else {
        reject(
          new Error(
            `${command} ${args.join(" ")} exited ${code}\n${stdout.trim()}\n${stderr.trim()}`
          )
        );
      }
    });
  });
}
