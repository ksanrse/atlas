// Какой mundus-engine демо вправе запустить. Официальный Engine открывает живые
// данные, кто бы его ни запустил, поэтому берётся только тот, что сам называет
// себя неофициальным. Сборки без `--build-info` считаются официальными: такая на
// незнакомый ключ поднимет движок, поэтому сначала метка ищется в самом файле.

import { spawnSync } from "node:child_process";
import { readFileSync, realpathSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join, sep } from "node:path";

const UNOFFICIAL = "mundus-build: unofficial";

/// Где лежат установленные программы: оттуда ничего не читается и не запускается.
function installRoots() {
  return [
    "/Applications",
    join(homedir(), "Applications"),
    process.env.LOCALAPPDATA && join(process.env.LOCALAPPDATA, "Mundus"),
    process.env.LOCALAPPDATA && join(process.env.LOCALAPPDATA, "Programs"),
    process.env.ProgramFiles,
    process.env["ProgramFiles(x86)"],
  ].filter(Boolean);
}

const within = (path, root) =>
  `${path.toLowerCase()}${sep}`.startsWith(`${root.toLowerCase()}${sep}`);

/// Почему `path` запускать нельзя, или `null`, если можно.
export function refusal(
  path,
  { roots = installRoots(), run = spawnSync } = {},
) {
  let real;
  try {
    real = realpathSync.native(path);
  } catch {
    return "файла нет";
  }
  if (roots.some((root) => within(real, root) || within(path, root)))
    return "это установленная программа";
  if (!readFileSync(real).includes(UNOFFICIAL))
    return "нет метки неофициальной сборки, считается официальной";
  const nowhere = join(tmpdir(), "atlas-demo-build-info");
  const answer = run(real, ["--build-info"], {
    encoding: "utf8",
    timeout: 10_000,
    env: {
      ...process.env,
      HOME: nowhere,
      APPDATA: nowhere,
      MUNDUS_DATA_DIR: nowhere,
      KOSMOS_DATA_DIR: "",
      MUNDUS_TEST_MODE: "1",
    },
  });
  if (answer.status !== 0 || answer.stdout?.trim() !== UNOFFICIAL)
    return "`--build-info` не называет сборку неофициальной";
  return null;
}

/// Можно ли брать порт и токен из lock-файла: только у Engine, который и в нём
/// называет себя неофициальным. Без поля — это установленный Engine старее его.
export const unofficialLock = (lock) => lock?.official_build === false;
