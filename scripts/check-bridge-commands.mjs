#!/usr/bin/env node
// Линтер команд моста UI → Rust (atlas.bridge).
//
// Боль из AGENTS.md: ветка `_ => {}` в match-диспетчере глотает вызов молча —
// так терялись games.browse-folder и games.launch. Скрипт сверяет два списка:
//
//   1. Имена команд, которые экраны шлют в мост. Извлекаются из строковых
//      литералов в первом аргументе вызовов-воронок (askEngine, node.command,
//      commandRef, sendCommand, ask, onChrome, command — см. UI_FUNNELS ниже).
//      Воронка `command` пропускается в файле, который импортирует `command`
//      из "nsh" (команды RichEditor вроде setParagraph идут в редактор, а не
//      в мост) — см. EDITOR_COMMAND_IMPORT.
//   2. Имена обработчиков в Rust-диспетчерах: строковые литералы в паттернах
//      веток `match name { ... }` в src/nsh_bridge.rs и src/nsh_bridge/*.rs
//      (включая цепочки `"a" | "b" =>` и второй match в games.rs enqueue).
//      Match внутри `fn set_prop` (имена пропсов, не команд) пропускается.
//
// Команды UI без обработчика в Rust — ошибка, выход с кодом 1.
// Обработчики Rust, которые UI не шлёт, — только информационный список.
// Escape-hatch (паттерн tern: allow всегда с why): команды из
// scripts/check-bridge-commands.allow.json (имя → причина) не роняют проверку
// и печатаются информационно вместе с причиной.
//
// Запуск: node scripts/check-bridge-commands.mjs [корень-репозитория]
// Зависимостей нет, только встроенные модули Node.

import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { pathToFileURL } from "node:url";

/// Вызовы, через которые экран отправляет команду в мост atlas.bridge.
/// pattern должна заканчиваться на открывающую скобку вызова.
/// bareCommand — воронка `command`: её пропускаем в файлах, импортирующих
/// `command` из nsh (команды RichEditor идут в редактор, а не в мост).
const UI_FUNNELS = [
  { pattern: /\baskEngine\s*\(/g },
  { pattern: /\bcommandRef(?:\s*\?\.)?\s*\(/g },
  { pattern: /\bnode\.command\s*\(/g },
  { pattern: /\bsendCommand(?:\s*\?\.)?\s*\(/g },
  { pattern: /\bask\s*\(/g }, // в т.ч. props.ask(...): \b срабатывает после точки
  { pattern: /\bonChrome\s*\(/g }, // в т.ч. props.onChrome(...)
  { pattern: /(?<!node\.)\bcommand\s*\(/g, bareCommand: true },
];

/// Файл, импортирующий `command` из nsh, — это команды редактора RichEditor
/// (setParagraph, toggleBulletList, …), а не моста: воронку `command` в нём
/// не читаем. Остальные воронки (askEngine и др.) в таком файле живы.
const EDITOR_COMMAND_IMPORT =
  /import\s*\{[^}]*\bcommand\b[^}]*\}\s*from\s*["']nsh(?:\/[^"']*)?["']/;

/// `match name {` — диспетчер команд; match в set_prop разбирает имена
/// пропсов ("checked", "label", …), а не команды, его пропускаем.
const MATCH_NAME = /\bmatch\s+name\s*\{/g;
const FN_BEFORE = /\bfn\s+([A-Za-z_][A-Za-z0-9_]*)\s*\(/g;

/// Ветка match: одна или несколько строк в паттерне ("a" | "b") перед =>.
const ARM_PATTERN = /((?:"[^"]+"\s*\|?\s*)+)=>/g;
const STRING_LITERAL = /"([^"]+)"/g;

function lineOf(content, index) {
  let line = 1;
  for (let i = 0; i < index; i++) if (content[i] === "\n") line++;
  return line;
}

/// Текст первого аргумента вызова, открывающая скобка которого кончается на
/// позиции openParen (индекс самого символа "("). Учитывает вложенные скобки,
/// строки и тернарные выражения: из `f(cond ? "a" : "b", x)` вернёт
/// `cond ? "a" : "b"`.
function firstArgument(content, openParen) {
  let depth = 0;
  let quote = null;
  for (let i = openParen; i < content.length; i++) {
    const ch = content[i];
    if (quote) {
      if (ch === "\\") i++;
      else if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === "`") {
      quote = ch;
      continue;
    }
    if (ch === "(" || ch === "{" || ch === "[") depth++;
    else if (ch === ")" || ch === "}" || ch === "]") {
      depth--;
      if (depth === 0) return content.slice(openParen + 1, i);
    } else if (ch === "," && depth === 1) {
      return content.slice(openParen + 1, i);
    }
  }
  return content.slice(openParen + 1);
}

/// Команды, которые файл шлёт в мост: имя → список «путь:строка».
export function extractUiCommands(path, content) {
  const found = new Map();
  const skipBareCommand = EDITOR_COMMAND_IMPORT.test(content);
  for (const { pattern, bareCommand } of UI_FUNNELS) {
    if (bareCommand && skipBareCommand) continue;
    pattern.lastIndex = 0;
    let match;
    while ((match = pattern.exec(content)) !== null) {
      const openParen = match.index + match[0].length - 1;
      const arg = firstArgument(content, openParen);
      STRING_LITERAL.lastIndex = 0;
      let literal;
      while ((literal = STRING_LITERAL.exec(arg)) !== null) {
        const name = literal[1];
        if (!found.has(name)) found.set(name, []);
        found.get(name).push(`${path}:${lineOf(content, match.index)}`);
      }
    }
  }
  return found;
}

/// Тело сбалансированного блока `{ ... }`, открывающая скобка на openBrace.
/// Пропускает строки, символьные литералы и комментарии Rust.
function blockBody(content, openBrace) {
  let depth = 0;
  let i = openBrace;
  while (i < content.length) {
    const ch = content[i];
    const next = content[i + 1];
    if (ch === "/" && next === "/") {
      while (i < content.length && content[i] !== "\n") i++;
      continue;
    }
    if (ch === "/" && next === "*") {
      i += 2;
      while (
        i < content.length &&
        !(content[i] === "*" && content[i + 1] === "/")
      )
        i++;
      i += 2;
      continue;
    }
    if (ch === '"') {
      i++;
      while (i < content.length && content[i] !== '"') {
        if (content[i] === "\\") i++;
        i++;
      }
      i++;
      continue;
    }
    if (ch === "{") depth++;
    else if (ch === "}") {
      depth--;
      if (depth === 0) return content.slice(openBrace + 1, i);
    }
    i++;
  }
  return content.slice(openBrace + 1);
}

/// Имя функции, внутри которой находится позиция index (последний `fn name(`
/// перед ней), или null.
function enclosingFn(content, index) {
  FN_BEFORE.lastIndex = 0;
  let name = null;
  let match;
  while ((match = FN_BEFORE.exec(content)) !== null) {
    if (match.index >= index) break;
    name = match[1];
  }
  return name;
}

/// Обработчики команд в Rust-диспетчерах файла: имя → список «путь:строка».
export function extractRustHandlers(path, content) {
  const found = new Map();
  MATCH_NAME.lastIndex = 0;
  let match;
  while ((match = MATCH_NAME.exec(content)) !== null) {
    if (enclosingFn(content, match.index) === "set_prop") continue;
    const openBrace = match.index + match[0].length - 1;
    const body = blockBody(content, openBrace);
    ARM_PATTERN.lastIndex = 0;
    let arm;
    while ((arm = ARM_PATTERN.exec(body)) !== null) {
      STRING_LITERAL.lastIndex = 0;
      let literal;
      while ((literal = STRING_LITERAL.exec(arm[1])) !== null) {
        const name = literal[1];
        if (!found.has(name)) found.set(name, []);
        found
          .get(name)
          .push(`${path}:${lineOf(content, match.index + arm.index)}`);
      }
    }
  }
  return found;
}

/// Сверка двух списков. missing — команды UI без обработчика (ошибка),
/// allowed — то же, но разрешённое allow-листом с причиной (информация),
/// unused — обработчики, которые UI не шлёт (информация).
/// allow: Map имя → причина (из scripts/check-bridge-commands.allow.json).
export function lintBridge(uiFiles, rustFiles, allow = new Map()) {
  const ui = new Map();
  for (const file of uiFiles) {
    for (const [name, places] of extractUiCommands(file.path, file.content)) {
      if (!ui.has(name)) ui.set(name, []);
      ui.get(name).push(...places);
    }
  }
  const rust = new Map();
  for (const file of rustFiles) {
    for (const [name, places] of extractRustHandlers(file.path, file.content)) {
      if (!rust.has(name)) rust.set(name, []);
      rust.get(name).push(...places);
    }
  }
  const missing = [...ui.keys()]
    .filter((name) => !rust.has(name) && !allow.has(name))
    .sort()
    .map((name) => ({ name, places: ui.get(name) }));
  const allowed = [...ui.keys()]
    .filter((name) => !rust.has(name) && allow.has(name))
    .sort()
    .map((name) => ({ name, places: ui.get(name), reason: allow.get(name) }));
  const unused = [...rust.keys()]
    .filter((name) => !ui.has(name))
    .sort()
    .map((name) => ({ name, places: rust.get(name) }));
  return { missing, allowed, unused, uiCount: ui.size, rustCount: rust.size };
}

function listUiFiles(root) {
  const dir = join(root, "ui");
  return readdirSync(dir, { withFileTypes: true })
    .filter(
      (entry) =>
        entry.isFile() &&
        /\.tsx?$/.test(entry.name) &&
        !/\.test\.tsx?$/.test(entry.name),
    )
    .map((entry) => join(dir, entry.name));
}

function listRustFiles(root) {
  const files = [join(root, "src", "nsh_bridge.rs")];
  const dir = join(root, "src", "nsh_bridge");
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.isFile() && entry.name.endsWith(".rs")) {
      files.push(join(dir, entry.name));
    }
  }
  return files;
}

function readAll(root, paths) {
  return paths.map((path) => ({
    path: relative(root, path).split("\\").join("/"),
    content: readFileSync(path, "utf8"),
  }));
}

export function main(root) {
  const allowPath = join(root, "scripts", "check-bridge-commands.allow.json");
  const allow = existsSync(allowPath)
    ? new Map(Object.entries(JSON.parse(readFileSync(allowPath, "utf8"))))
    : new Map();
  const result = lintBridge(
    readAll(root, listUiFiles(root)),
    readAll(root, listRustFiles(root)),
    allow,
  );
  console.log(
    `Проверено команд UI: ${result.uiCount}, обработчиков Rust: ${result.rustCount}`,
  );
  if (result.missing.length > 0) {
    console.log(
      "\nКоманды UI без обработчика в Rust (ветка _ => {} глотает молча):",
    );
    for (const { name, places } of result.missing) {
      console.log(`  ${name}  (${places.join(", ")})`);
    }
  }
  if (result.allowed.length > 0) {
    console.log("\nРазрешено allow-листом (с причиной, информация):");
    for (const { name, places, reason } of result.allowed) {
      console.log(`  ${name}  (${places.join(", ")})\n    причина: ${reason}`);
    }
  }
  if (result.unused.length > 0) {
    console.log("\nОбработчики Rust, которые UI не шлёт (информация):");
    for (const { name, places } of result.unused) {
      console.log(`  ${name}  (${places.join(", ")})`);
    }
  }
  if (result.missing.length === 0) {
    console.log("\nOK: у каждой команды UI есть обработчик в Rust.");
  }
  return result.missing.length === 0 ? 0 : 1;
}

const invokedDirectly =
  process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (invokedDirectly) {
  const root = process.argv[2] ?? join(import.meta.dirname, "..");
  process.exitCode = main(root);
}
