#!/usr/bin/env node
// Демо-цикл разработки Atlas: `nsh dev` собирает приложение, открывает окно и
// сам следит за правками. Экраны (`ui/`) обновляются на месте, а правка Rust
// (`src/`) пересобирает крейт и перезапускает окно.
//
//   node scripts/demo-dev.mjs                   # демо без Engine, ничего не сохраняется
//   node scripts/demo-dev.mjs --engine          # настоящий Engine на своей папке .dev/engine
//   node scripts/demo-dev.mjs --engine --reset  # наполнить эту папку заново
//
// Остальные флаги уходят в `nsh dev` как есть (`--port 8800`, `--release`).
// ATLAS_ROUTE открывает окно на другой странице (ATLAS_ROUTE=notes).

import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { ENGINE_DIR, startEngine } from "./demo-engine.mjs";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const args = process.argv.slice(2).filter((arg) => arg !== "--");
const engine = args.includes("--engine");
const reset = args.includes("--reset");
const rest = args.filter((arg) => arg !== "--engine" && arg !== "--reset");

function log(message) {
  process.stdout.write(`atlas demo: ${message}\n`);
}

if (reset && !engine) {
  log("--reset нужен только вместе с --engine");
  process.exit(2);
}

/// Версия CLI должна совпадать с `nsh-core` из Cargo.toml: NSH_BIN задаёт путь.
function nshBin() {
  if (process.env.NSH_BIN) return process.env.NSH_BIN;
  const name = process.platform === "win32" ? "nsh.exe" : "nsh";
  const installed = join(homedir(), ".nsh", "bin", name);
  return existsSync(installed) ? installed : "nsh";
}

const env = { ...process.env };
let stopEngine = () => {};
if (engine) {
  try {
    stopEngine = await startEngine({ reset, log });
  } catch (error) {
    log(`ошибка: ${error.message}`);
    process.exit(1);
  }
  delete env.ATLAS_DEMO;
  delete env.ATLAS_DEVTASKS;
  env.MUNDUS_DATA_DIR = ENGINE_DIR;
  delete env.KOSMOS_DATA_DIR;
} else env.ATLAS_DEMO = "1";
process.on("exit", () => stopEngine());

const child = spawn(nshBin(), ["dev", "--auto-reload", ...rest, "."], {
  cwd: join(root, "ui"),
  env,
  stdio: "inherit",
});
child.on("error", (error) => {
  log(`nsh не запустился: ${error.message}`);
  process.exit(1);
});
child.on("exit", (code) => process.exit(code ?? 1));
for (const signal of ["SIGINT", "SIGTERM"])
  process.on(signal, () => child.kill(signal));
