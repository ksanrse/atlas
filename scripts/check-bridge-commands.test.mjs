// Тесты линтера команд моста UI → Rust (scripts/check-bridge-commands.mjs).
// Запуск: node --test scripts/check-bridge-commands.test.mjs
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

import {
  extractRustHandlers,
  extractUiCommands,
  lintBridge,
} from "./check-bridge-commands.mjs";

const SCRIPT = fileURLToPath(
  new URL("./check-bridge-commands.mjs", import.meta.url),
);

const RUST_DISPATCH = `pub(crate) struct Bridge;

impl Bridge {
    fn command(&mut self, name: &str, args: &Value) {
        match name {
            "games.pick" => {
                self.games.command(name, args);
            }
            "games.browse"
            | "games.browse-folder"
            | "games.launch" => {
                self.games.command(name, args);
            }
            "reload" => {}
            _ => {}
        }
    }

    fn set_prop(&mut self, name: &str, value: Option<&Value>) {
        match name {
            "checked" => self.checked = true,
            "label" => {},
            _ => {}
        }
    }
}
`;

test("ловит команду UI без обработчика в Rust", () => {
  const ui = [
    {
      path: "ui/games.tsx",
      content:
        'const onLaunch = (path) => askEngine("games.launch", { path });\n',
    },
  ];
  const rust = [{ path: "src/nsh_bridge.rs", content: RUST_DISPATCH }];
  // games.launch есть в диспетчере выше — уберём его, чтобы смоделировать боль
  // из AGENTS.md: имя забыли добавить в match, ветка _ => {} глотает молча.
  rust[0].content = rust[0].content.replace('| "games.launch" ', "");
  const result = lintBridge(ui, rust);
  assert.deepEqual(
    result.missing.map((entry) => entry.name),
    ["games.launch"],
  );
  assert.match(result.missing[0].places[0], /^ui\/games\.tsx:\d+$/);
});

test("парная команда проходит: обработчик найден", () => {
  const ui = [
    {
      path: "ui/games.tsx",
      content:
        'askEngine("games.pick", { path });\n' +
        'sendCommand?.("games.browse-folder");\n' +
        'props.ask("reload");\n',
    },
  ];
  const rust = [{ path: "src/nsh_bridge.rs", content: RUST_DISPATCH }];
  const result = lintBridge(ui, rust);
  assert.deepEqual(result.missing, []);
});

test('цепочка паттернов "a" | "b" => даёт оба обработчика', () => {
  const handlers = extractRustHandlers("src/nsh_bridge.rs", RUST_DISPATCH);
  for (const name of [
    "games.pick",
    "games.browse",
    "games.browse-folder",
    "games.launch",
    "reload",
  ]) {
    assert.ok(handlers.has(name), `нет обработчика ${name}`);
  }
});

test("match в set_prop (имена пропсов) не считается диспетчером команд", () => {
  const handlers = extractRustHandlers("src/nsh_bridge.rs", RUST_DISPATCH);
  assert.ok(!handlers.has("checked"));
  assert.ok(!handlers.has("label"));
});

test("команды RichEditor из nsh/base не принимаются за команды моста", () => {
  const content = `import { command, RichEditor } from "nsh/base";
import { signal } from "nsh";

const item = { make: () => command("setParagraph") };
const other = { make: () => command("toggleBulletList") };
askEngine("journal.create", { text });
`;
  const commands = extractUiCommands("ui/notes.tsx", content);
  assert.ok(!commands.has("setParagraph"));
  assert.ok(!commands.has("toggleBulletList"));
  // остальные воронки в том же файле живы
  assert.ok(commands.has("journal.create"));
});

test("тернарный первый аргумент даёт все строковые литералы", () => {
  const content = `props.onChrome(
  double ? "window.titlebar-double-click" : "window.drag",
  extra,
);
`;
  const commands = extractUiCommands("ui/chrome.tsx", content);
  assert.ok(commands.has("window.titlebar-double-click"));
  assert.ok(commands.has("window.drag"));
});

test("обратное направление информационное: обработчик без вызова не ошибка", () => {
  const ui = [{ path: "ui/a.tsx", content: 'askEngine("reload");\n' }];
  const rust = [{ path: "src/nsh_bridge.rs", content: RUST_DISPATCH }];
  const result = lintBridge(ui, rust);
  assert.deepEqual(result.missing, []);
  assert.deepEqual(
    result.unused.map((entry) => entry.name),
    ["games.browse", "games.browse-folder", "games.launch", "games.pick"],
  );
});

test("команда из allow-листа с причиной не роняет проверку", () => {
  const ui = [
    {
      path: "ui/AtlasBridge.tsx",
      content: 'command("window.background", { color });\n',
    },
  ];
  const rust = [{ path: "src/nsh_bridge.rs", content: RUST_DISPATCH }];
  const allow = new Map([["window.background", "мобильный хост"]]);
  const result = lintBridge(ui, rust, allow);
  assert.deepEqual(result.missing, []);
  assert.deepEqual(
    result.allowed.map((entry) => entry.name),
    ["window.background"],
  );
  assert.equal(result.allowed[0].reason, "мобильный хост");
});

test("allow-лист не прячет другие команды без обработчика", () => {
  const ui = [
    {
      path: "ui/a.tsx",
      content: 'command("window.background");\naskEngine("games.launch");\n',
    },
  ];
  const rust = [
    {
      path: "src/nsh_bridge.rs",
      content: RUST_DISPATCH.replace('| "games.launch" ', ""),
    },
  ];
  const allow = new Map([["window.background", "мобильный хост"]]);
  const result = lintBridge(ui, rust, allow);
  assert.deepEqual(
    result.missing.map((entry) => entry.name),
    ["games.launch"],
  );
});

/// Прогон самого CLI на временном дереве: код выхода и вывод.
function runCli(files) {
  const root = mkdtempSync(join(tmpdir(), "bridge-lint-"));
  try {
    mkdirSync(join(root, "ui"), { recursive: true });
    mkdirSync(join(root, "src", "nsh_bridge"), { recursive: true });
    for (const [path, content] of Object.entries(files)) {
      writeFileSync(join(root, path), content);
    }
    return spawnSync(process.execPath, [SCRIPT, root], { encoding: "utf8" });
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

test("CLI выходит с кодом 1, когда команда UI без обработчика", () => {
  const result = runCli({
    "ui/screen.tsx": 'askEngine("games.launch", { path });\n',
    "src/nsh_bridge.rs": RUST_DISPATCH.replace('| "games.launch" ', ""),
    "src/nsh_bridge/games.rs": "// пусто\n",
  });
  assert.equal(result.status, 1, result.stderr);
  assert.match(result.stdout, /games\.launch/);
  assert.match(result.stdout, /без обработчика/);
});

test("CLI выходит с кодом 0, когда все команды парные", () => {
  const result = runCli({
    "ui/screen.tsx":
      'askEngine("games.pick");\nnode.command("reload");\ncommand("app.quit");\n',
    "src/nsh_bridge.rs":
      RUST_DISPATCH + "\n// app.quit живёт в другом диспетчере\n",
    "src/nsh_bridge/games.rs": `fn command(&self, name: &str) {
    match name {
        "app.quit" => {}
        _ => {}
    }
}
`,
  });
  assert.equal(result.status, 0, result.stderr + result.stdout);
  assert.match(result.stdout, /OK/);
});
