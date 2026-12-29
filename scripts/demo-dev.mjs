#!/usr/bin/env node
// Демо-цикл разработки Atlas: nsh dev-сервер с hot reload + GPUI-хост в демо.
//
//   node scripts/demo-dev.mjs                 # поднять сервер (если не поднят) и запустить Atlas
//   node scripts/demo-dev.mjs --restart       # перезапустить уже запущенный nsh dev-сервер
//   node scripts/demo-dev.mjs --no-server     # не трогать сервер, только приложение
//   node scripts/demo-dev.mjs --port 8800     # другой порт dev-сервера
//   node scripts/demo-dev.mjs --release       # release-сборка Atlas
//   node scripts/demo-dev.mjs --offscreen     # окно вне экрана и без фокуса: агент снимает его,
//                             # а человек продолжает работать за своими окнами
//   node scripts/demo-dev.mjs --watch         # правки в src/, assets/, windows/ и манифестах
//                             # пересобирают и перезапускают окно
//   node scripts/demo-dev.mjs --engine        # вместо ATLAS_DEMO настоящий Engine на своей
//                             # наполненной папке .dev/engine (scripts/demo-engine.mjs)
//   node scripts/demo-dev.mjs --engine --reset  # наполнить эту папку заново
//
// Правки в ui/ сам скрипт замечает опросом раз в 2 с и перезапускает
// dev-сервер: его собственный watcher на Windows теряет события под нагрузкой,
// а окно при переподключении само применяет свежую сборку.
//
// Окно, которое упало само (например, hot reload не пережил module-level
// правку и хост умер), поднимается обратно без вмешательства: три падения
// подряд за минуту — и скрипт останавливается, чтобы не крутиться в цикле.
//
// Приложение получает ATLAS_DEMO=1 и ATLAS_NSH_DEV_SERVER: Engine не нужен,
// ничего не сохраняется. ATLAS_ROUTE открывает окно на другой странице
// (например, ATLAS_ROUTE=notes), это удобно для проверки по снимку экрана.
// Выход из Atlas гасит сервер, если его поднял этот скрипт. Ctrl+C и закрытие
// терминала гасят и окно, и сервер: окно — GUI-приложение, событий консоли не
// получает и иначе остаётся сиротой.
// Аргументов у бинарника `atlas` нет, поэтому все аргументы скрипта — его
// собственные флаги.

import { execFile, spawn, spawnSync } from "node:child_process";
import {
  mkdirSync,
  createWriteStream,
  existsSync,
  readdirSync,
  statSync,
} from "node:fs";
import { connect } from "node:net";
import { dirname, join } from "node:path";
import { homedir } from "node:os";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { ENGINE_DIR, startEngine } from "./demo-engine.mjs";
import { watchSources } from "./demo-watch.mjs";

const execFileAsync = promisify(execFile);
const root = dirname(dirname(fileURLToPath(import.meta.url)));
const uiDir = join(root, "ui");
const logsDir = join(root, ".dev-logs");
const isWindows = process.platform === "win32";
const usage =
  "использование: node scripts/demo-dev.mjs [--restart] [--no-server] [--port N] [--release] [--offscreen] [--watch] [--engine [--reset]]";

function parseArgs(argv) {
  const options = {
    port: 8790,
    restart: false,
    server: true,
    release: false,
    offscreen: false,
    watch: false,
    engine: false,
    reset: false,
  };
  // Менеджеры пакетов передают разделитель `--` как обычный аргумент.
  const args = argv[0] === "--" ? argv.slice(1) : argv;
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (arg === "--restart") options.restart = true;
    else if (arg === "--no-server") options.server = false;
    else if (arg === "--release") options.release = true;
    else if (arg === "--offscreen") options.offscreen = true;
    else if (arg === "--watch" || arg === "-w") options.watch = true;
    else if (arg === "--engine") options.engine = true;
    else if (arg === "--reset") options.reset = true;
    else if (arg === "--port") options.port = Number(args[++index]);
    else if (arg.startsWith("--port=")) options.port = Number(arg.slice(7));
    else if (arg === "--help" || arg === "-h") throw new Error(usage);
    else throw new Error(`неизвестный аргумент ${arg}`);
  }
  if (!Number.isInteger(options.port) || options.port <= 0)
    throw new Error("--port ждёт число");
  if (options.reset && !options.engine)
    throw new Error("--reset нужен только вместе с --engine");
  return options;
}

function log(message) {
  process.stdout.write(`atlas demo: ${message}\n`);
}

function portOpen(port, timeout = 400) {
  return new Promise((resolve) => {
    const socket = connect({ host: "127.0.0.1", port });
    const done = (open) => {
      socket.removeAllListeners();
      socket.destroy();
      resolve(open);
    };
    socket.setTimeout(timeout, () => done(false));
    socket.once("connect", () => done(true));
    socket.once("error", () => done(false));
  });
}

async function waitForPort(port, milliseconds) {
  const deadline = Date.now() + milliseconds;
  while (Date.now() < deadline) {
    if (await portOpen(port)) return true;
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  return false;
}

// Освободить порт перед --restart: нужен только владелец порта, его и гасим.
async function killPortOwner(port) {
  try {
    if (isWindows) {
      const { stdout } = await execFileAsync("netstat", ["-ano", "-p", "TCP"]);
      const pids = new Set();
      for (const line of stdout.split(/\r?\n/)) {
        const fields = line.trim().split(/\s+/);
        if (
          fields.length >= 5 &&
          fields[3] === "LISTENING" &&
          fields[1].endsWith(`:${port}`)
        ) {
          pids.add(fields[4]);
        }
      }
      for (const pid of pids)
        await execFileAsync("taskkill", ["/pid", pid, "/t", "/f"]);
    } else {
      const { stdout } = await execFileAsync("lsof", [
        "-ti",
        `tcp:${port}`,
        "-sTCP:LISTEN",
      ]);
      for (const pid of stdout.split(/\s+/).filter(Boolean))
        process.kill(Number(pid), "SIGTERM");
    }
  } catch {
    // Порт уже свободен или владельца не нашли — это не ошибка запуска.
  }
  const deadline = Date.now() + 5_000;
  while (Date.now() < deadline) {
    if (!(await portOpen(port))) return true;
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  return false;
}

/// The nsh CLI must match the runtime nsh-base the host links: the dev server
/// bundles the app against that version's components, so an older CLI refuses
/// the ones it does not know (`RichEditor`) and its types lie about events.
/// `NSH_BIN` overrides the pair below.
function nshBin() {
  const candidates = [
    process.env.NSH_BIN,
    join(homedir(), ".nsh", "bin", "nsh"),
  ].filter(Boolean);
  for (const candidate of candidates) {
    if (existsSync(candidate)) return candidate;
  }
  return "nsh";
}

function childEnv() {
  return { ...process.env };
}

async function startDevServer(port) {
  mkdirSync(logsDir, { recursive: true });
  const logPath = join(logsDir, "atlas-nsh-server.log");
  const stream = createWriteStream(logPath, { flags: "a" });
  const nsh = nshBin();
  const child = spawn(
    nsh,
    ["dev", "--server-only", "--port", String(port), "."],
    {
      cwd: uiDir,
      env: childEnv(),
      stdio: ["ignore", "pipe", "pipe"],
      shell: isWindows,
    },
  );
  child.stdout.pipe(stream);
  child.stderr.pipe(stream);
  child.on("exit", (code) => {
    if (code !== null && code !== 0)
      log(`nsh dev завершился с кодом ${code}, лог: ${logPath}`);
  });
  log(`${nsh} dev запущен (pid ${child.pid}), лог: ${logPath}`);
  if (!(await waitForPort(port, 60_000))) {
    child.kill();
    throw new Error(
      `nsh dev не открыл порт ${port} за 60 с, смотри ${logPath}`,
    );
  }
  return child;
}

function stopDevServer(child) {
  if (!child || child.exitCode !== null) return;
  log(`останавливаю nsh dev (pid ${child.pid})`);
  if (isWindows)
    spawn("taskkill", ["/pid", String(child.pid), "/t", "/f"], {
      stdio: "ignore",
    });
  else child.kill("SIGTERM");
}

// Синхронное гашение дерева процесса — для обработчика exit, где асинхронный
// spawn уже не выполнится. taskkill /t гасит всё дерево: cmd → cargo → atlas.exe.
function killChildTree(child) {
  if (!child || child.exitCode !== null || !child.pid) return;
  if (isWindows)
    spawnSync("taskkill", ["/pid", String(child.pid), "/t", "/f"], {
      stdio: "ignore",
    });
  else child.kill("SIGKILL");
}

let atlas = null;
// "run" — окно работает; "stop" — его гасит сам скрипт, и обработчик выхода
// не должен принять это за падение.
let intent = "run";
let restartQueued = false;
let restarting = false;
let restartedInARow = 0;
let firstRestartAt = 0;
let closeWatch = () => {};

function spawnAtlas(options) {
  const env = childEnv();
  if (options.engine) {
    delete env.ATLAS_DEMO;
    delete env.ATLAS_DEVTASKS;
    env.MUNDUS_DATA_DIR = ENGINE_DIR;
  } else env.ATLAS_DEMO = "1";
  // Окно в стороне от рабочего стола: фокус, клавиатура и мышь остаются
  // у человека. Снимок окна при этом настоящий (`screencapture -l`).
  if (options.offscreen) env.ATLAS_OFFSCREEN = "1";
  env.ATLAS_NSH_DEV_SERVER = `ws://127.0.0.1:${options.port}/ws`;
  // `dev` is what puts nsh's dev-server client in the binary: a release build
  // leaves the feature off, so the demo is the only place hot reload exists.
  const args = ["run", "--bin", "atlas", "--features", "dev"];
  if (options.release) args.push("--release");
  log(
    `Atlas: ${options.engine ? `MUNDUS_DATA_DIR=${ENGINE_DIR}` : "ATLAS_DEMO=1"} ATLAS_NSH_DEV_SERVER=${env.ATLAS_NSH_DEV_SERVER}${options.offscreen ? " ATLAS_OFFSCREEN=1" : ""}`,
  );
  const startedAt = Date.now();
  const child = spawn("cargo", args, {
    cwd: root,
    env,
    stdio: "inherit",
    shell: isWindows,
  });
  child.on("exit", (code, signal) => {
    if (atlas === child) atlas = null;
    if (intent !== "run") return;
    if (code === 0) {
      if (Date.now() - startedAt < 3_000) {
        log(
          "Atlas вышел сразу: проверь другой запущенный экземпляр или лог окна",
        );
      }
      log("Atlas закрыт");
      finish(0);
      return;
    }
    // Окно умерло само: не пережило правку модуля в UI или упало на старте.
    const now = Date.now();
    if (!firstRestartAt || now - firstRestartAt > 60_000) {
      firstRestartAt = now;
      restartedInARow = 0;
    }
    restartedInARow += 1;
    if (restartedInARow > 3) {
      log(
        `Atlas падает ${restartedInARow}-й раз за минуту, останавливаюсь: смотри вывод выше`,
      );
      finish(code ?? 1);
      return;
    }
    log(
      `Atlas завершился (${code === null ? signal : `код ${code}`}), перезапускаю`,
    );
    restartAtlas(options, 500);
  });
  return child;
}

function finish(code) {
  closeWatch();
  stopDevServer(server);
  process.exit(code);
}

function stopAtlas() {
  const child = atlas;
  if (!child || child.exitCode !== null) return Promise.resolve();
  intent = "stop";
  return new Promise((resolve) => {
    const done = () => {
      intent = "run";
      resolve();
    };
    child.once("exit", done);
    if (isWindows)
      spawn("taskkill", ["/pid", String(child.pid), "/t", "/f"], {
        stdio: "ignore",
      });
    else child.kill("SIGTERM");
    // Окно, которое не умирает, не должно держать перезапуск вечно.
    setTimeout(done, 5_000);
  });
}

function restartAtlas(options, delay) {
  if (restarting) {
    restartQueued = true;
    return;
  }
  restarting = true;
  setTimeout(async () => {
    await stopAtlas();
    atlas = spawnAtlas(options);
    restarting = false;
    if (restartQueued) {
      restartQueued = false;
      restartAtlas(options, 0);
    }
  }, delay);
}

let options;
try {
  options = parseArgs(process.argv.slice(2));
} catch (error) {
  log(error.message);
  process.exit(2);
}
let server = null;
let stopEngine = () => {};
process.on("SIGINT", () => {
  closeWatch();
  stopDevServer(server);
  process.exit(130);
});
process.on("SIGTERM", () => {
  closeWatch();
  stopDevServer(server);
  process.exit(143);
});
// Прибираем детей на любом выходе: окно Atlas — GUI-приложение и событий
// консоли не получает, поэтому без этого после Ctrl+C или закрытия терминала
// оно и cargo run остаются висеть сиротами. На нормальном пути (пользователь
// сам закрыл окно) atlas уже null — обработчик ничего не делает.
process.on("exit", () => {
  killChildTree(atlas);
  killChildTree(server);
  stopEngine();
});

if (options.restart && (await portOpen(options.port))) {
  log(`перезапуск dev-сервера на порту ${options.port}`);
  if (!(await killPortOwner(options.port))) {
    log(`порт ${options.port} всё ещё занят, подними сервер вручную`);
    process.exit(1);
  }
}

if (options.server) {
  if (await portOpen(options.port))
    log(`dev-сервер уже слушает ${options.port}, использую его`);
  else {
    try {
      server = await startDevServer(options.port);
    } catch (error) {
      log(`ошибка: ${error.message}`);
      process.exit(1);
    }
  }
} else if (!(await portOpen(options.port))) {
  log(
    `ошибка: порт ${options.port} закрыт, а --no-server запрещает поднимать сервер`,
  );
  process.exit(1);
}

if (options.engine) {
  try {
    stopEngine = await startEngine({ reset: options.reset, log });
  } catch (error) {
    log(`ошибка: ${error.message}`);
    process.exit(1);
  }
}

atlas = spawnAtlas(options);
if (options.watch) {
  closeWatch = watchSources(root, () => {
    log("исходники изменились: пересобираю и перезапускаю Atlas");
    restartAtlas(options, 0);
  });
  log(
    "слежение включено: src/, assets/, windows/, build.rs, Cargo.toml — перезапуск; ui/ — перезапуск dev-сервера",
  );
}

/// The nsh CLI's own source watcher loses events on Windows under load (test
/// runs write many files into ui/, and the directory watcher's buffer
/// overflows silently), so the demo polls the ui/ sources itself: a change
/// bounces the dev server, and the window's client reconnects and loads the
/// fresh build on its own — no pill to click, no Ctrl+R to press. A poll
/// cannot miss an event the way a directory watcher can.
const UI_SOURCE = /\.(ts|tsx|js|jsx|json)$/;
const UI_OUTPUT = /^bundle\.(js|nshc)$/;

function uiSignature() {
  let signature = "";
  for (const name of readdirSync(uiDir).sort()) {
    if (!UI_SOURCE.test(name) || UI_OUTPUT.test(name)) continue;
    try {
      const stat = statSync(join(uiDir, name));
      signature += `${name}:${stat.mtimeMs}:${stat.size};`;
    } catch {}
  }
  return signature;
}

let bouncing = false;
async function bounceDevServer(port) {
  log("ui/ изменился: перезапускаю dev-сервер, окно подхватит сборку само");
  stopDevServer(server);
  for (let i = 0; i < 50 && (await portOpen(port)); i++)
    await new Promise((resolve) => setTimeout(resolve, 100));
  server = await startDevServer(port);
}

if (options.server && server) {
  let last = uiSignature();
  const uiPoll = setInterval(async () => {
    if (bouncing) return;
    const next = uiSignature();
    if (next === last) return;
    bouncing = true;
    try {
      await bounceDevServer(options.port);
    } catch (error) {
      log(`ошибка перезапуска dev-сервера: ${error.message}`);
    } finally {
      bouncing = false;
      // A save that landed mid-bounce may predate the running build: force
      // one more bounce on the next tick rather than absorb it silently.
      last = uiSignature();
      if (last !== next) last = "";
    }
  }, 2000);
  const prevCloseWatch = closeWatch;
  closeWatch = () => {
    prevCloseWatch();
    clearInterval(uiPoll);
  };
  log(
    "слежение за ui/: правка перезапускает dev-сервер, окно применяет сборку само",
  );
} else if (options.server) {
  log(
    "dev-сервер запущен не этим скриптом: автоперезапуск при правках ui/ выключен (--restart чтобы забрать его себе)",
  );
}
