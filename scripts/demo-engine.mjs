// Тестовый Engine для `mise run demo:engine`: настоящий движок на своей папке
// `.dev/engine`, наполненной из `demo-seed.mjs`. Папку установленного Mundus он
// не видит. Движок живёт, пока открыто демо, а данные остаются до `--reset`.
//
// Ничего не собирает: берёт `MUNDUS_ENGINE_BIN`, иначе отладочную сборку из
// соседнего репозитория `mundus`, и только неофициальную
// (`engine-binary.mjs`). Движок установленного Mundus не запускается.

import { spawn } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { homedir, userInfo } from "node:os";
import { dirname, join, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { seed } from "./demo-seed.mjs";
import { refusal, unofficialLock } from "./engine-binary.mjs";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const EXE = process.platform === "win32" ? ".exe" : "";
export const ENGINE_DIR = join(root, ".dev", "engine");
const LOCK = join(ENGINE_DIR, "engine.lock.json");
/// Есть, когда наполнение дошло до конца: оборванное повторится.
const SEEDED = join(ENGINE_DIR, "demo-seeded");
/// Родитель движка. В lock-файле записан его рабочий процесс, и погасить один
/// его мало: родитель тут же поднимет новый.
const PARENT = join(ENGINE_DIR, "demo-engine.pid");

const pause = (ms) => new Promise((done) => setTimeout(done, ms));

function engineBinary() {
  const candidates = [
    process.env.MUNDUS_ENGINE_BIN,
    join(root, "..", "mundus", "target", "debug", `mundus-engine${EXE}`),
  ].filter(Boolean);
  const refused = [];
  for (const path of candidates) {
    const reason = refusal(path);
    if (!reason) return path;
    refused.push(`${path}: ${reason}`);
  }
  throw new Error(
    `нет неофициальной сборки движка:\n  ${refused.join("\n  ")}\n` +
      "Собери свежий репозиторий mundus или укажи сборку из него в MUNDUS_ENGINE_BIN; " +
      "демо без Engine — тот же запуск без --engine.",
  );
}

/// Вызовы движка, которому принадлежит lock-файл папки, или `null`, пока тот
/// не отвечает.
async function connect() {
  let lock;
  try {
    lock = JSON.parse(readFileSync(LOCK, "utf8"));
  } catch {
    return null;
  }
  if (!unofficialLock(lock)) return null;
  const version = lock.api_version;
  const send = (method, path, type, body) =>
    fetch(`http://127.0.0.1:${lock.http_port}${path}`, {
      method,
      headers: {
        authorization: `Bearer ${lock.auth_token}`,
        "content-type": type,
        "x-client-class": "atlas-demo",
        "x-kosmos-client-pid": String(process.pid),
        "x-kosmos-api-version":
          typeof version === "string"
            ? version
            : `${version.major}.${version.minor}.${version.patch}`,
      },
      body,
    });
  const upload = async (bytes) => {
    const response = await send(
      "PUT",
      "/v1/files",
      "application/octet-stream",
      bytes,
    );
    if (response.status === 404 || response.status === 405)
      throw new Error(
        "этот движок не умеет хранить картинки: обнови Mundus или укажи новый в MUNDUS_ENGINE_BIN",
      );
    if (!response.ok) throw new Error(`PUT /v1/files: ${response.status}`);
  };
  const call = async (operation, params = {}) => {
    const response = await send(
      "POST",
      "/v1/rpc",
      "application/json",
      JSON.stringify({
        _req_id: crypto.randomUUID(),
        operation,
        ...params,
      }),
    );
    const answer = await response.json();
    if (!answer.ok)
      throw new Error(`${operation}: ${JSON.stringify(answer.error)}`);
    return answer.data;
  };
  try {
    await call("objects.list", { typeId: "core.project" });
    return { call, upload, pid: lock.pid };
  } catch {
    return null;
  }
}

/// Гасит родителя, затем рабочий процесс.
function stop(worker) {
  const pids = [worker];
  try {
    pids.unshift(Number(readFileSync(PARENT, "utf8")));
  } catch {}
  for (const pid of pids)
    try {
      if (pid > 0) process.kill(pid, "SIGTERM");
    } catch {}
  rmSync(PARENT, { force: true });
}

/// Папка демо или её lock-файл могут оказаться ссылкой на живые данные: тогда
/// наполнение ушло бы в них.
function refuseLiveData() {
  const homes = [homedir(), userInfo().homedir];
  const bases = homes.flatMap((home) => [
    join(home, "Library", "Application Support"),
    join(home, ".config"),
    join(home, "AppData", "Roaming"),
  ]);
  bases.push(process.env.APPDATA, process.env.XDG_CONFIG_HOME);
  const real = (path) => {
    try {
      return realpathSync.native(path).toLowerCase();
    } catch {
      return path.toLowerCase();
    }
  };
  const live = bases
    .filter(Boolean)
    .flatMap((base) => [join(base, "Mundus"), join(base, "Kosmos")])
    .map(real);
  for (const path of [ENGINE_DIR, LOCK]) {
    const found = real(path);
    if (live.some((dir) => found === dir || found.startsWith(dir + sep)))
      throw new Error(`демо не трогает живые данные: ${path}`);
  }
}

/// Поднимает движок и возвращает, как его погасить. Оставшийся от прерванного
/// демо движок этой же папки берёт себе, а не запускает второй.
export async function startEngine({ reset, log }) {
  refuseLiveData();
  let running = await connect();
  if (reset) {
    if (running) {
      stop(running.pid);
      for (let i = 0; i < 50 && (await connect()); i += 1) await pause(100);
      running = null;
    }
    rmSync(ENGINE_DIR, { recursive: true, force: true });
  }
  if (!running) {
    const binary = engineBinary();
    mkdirSync(ENGINE_DIR, { recursive: true });
    rmSync(LOCK, { force: true });
    const child = spawn(binary, ["--start"], {
      stdio: "ignore",
      windowsHide: true,
      env: {
        ...process.env,
        MUNDUS_DATA_DIR: ENGINE_DIR,
        KOSMOS_DATA_DIR: "",
        // Ни синхронизации, ни учёта времени, ни автозапуска.
        MUNDUS_TEST_MODE: "1",
        MUNDUS_SKIP_SYNC: "1",
        MUNDUS_USAGE_TRACKER: "0",
        MUNDUS_FILE_INDEX: "0",
      },
    });
    // Демо гасит движок само и не ждёт его, чтобы выйти.
    child.unref();
    if (child.pid) writeFileSync(PARENT, String(child.pid));
    let failed = null;
    child.on("error", (error) => (failed = error.message));
    child.on("exit", (code) => (failed ??= `код ${code}`));
    for (let i = 0; i < 300 && !running && !failed; i += 1) {
      await pause(100);
      running = await connect();
    }
    if (!running) {
      child.kill();
      throw new Error(
        `движок не запустился (${failed ?? "не ответил за 30 с или не пишет official_build: false в lock-файл"}), логи: ${join(ENGINE_DIR, "logs")}`,
      );
    }
    log(`Engine: ${binary} (pid ${running.pid})`);
  }
  const { call, upload, pid } = running;
  if (!existsSync(SEEDED)) {
    try {
      log(`Engine наполнен: ${await seed(call, upload)}`);
    } catch (error) {
      stop(pid);
      throw error;
    }
    writeFileSync(SEEDED, "");
  }
  log(`данные: ${ENGINE_DIR}`);
  return () => stop(pid);
}
