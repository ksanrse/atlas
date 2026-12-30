// Чем наполнен тестовый Engine: заметки на каждый вид содержимого, связанные
// между собой, месяц дневника, задачи и проекты на все даты. Id постоянные,
// поэтому повторное наполнение обновляет объекты, а не добавляет новые.

import { createHash } from "node:crypto";
import { deflateSync } from "node:zlib";

const DAY = 86_400_000;

const text = (value, ...marks) => ({
  type: "text",
  text: value,
  ...(marks.length ? { marks } : {}),
});
const block = (type, ...content) => ({ type, content });
const p = (...parts) =>
  block(
    "paragraph",
    ...parts.map((part) => (typeof part === "string" ? text(part) : part)),
  );
const h = (level, value) => ({
  type: "heading",
  attrs: { level },
  content: [text(value)],
});
const list = (type, ...items) =>
  block(type, ...items.map((item) => block("listItem", p(item))));
const tasks = (...items) =>
  block(
    "taskList",
    ...items.map(([checked, value]) => ({
      type: "taskItem",
      attrs: { checked },
      content: [p(value)],
    })),
  );
const code = (language, value) => ({
  type: "codeBlock",
  attrs: { language },
  content: [text(value)],
});
const address = (id) => `atlas://note/${encodeURIComponent(id)}`;
const link = (id, title) =>
  text(title, { type: "link", attrs: { href: address(id) } });

/// PNG с плавным переходом цвета: картинки не лежат в репозитории.
function picture(width, height, from, to, alt = null) {
  const rows = Buffer.alloc((width * 3 + 1) * height);
  for (let y = 0; y < height; y += 1)
    for (let x = 0; x < width; x += 1) {
      const share = (x / width + y / height) / 2;
      const at = y * (width * 3 + 1) + 1 + x * 3;
      for (let c = 0; c < 3; c += 1)
        rows[at + c] = from[c] + (to[c] - from[c]) * share;
    }
  const table = Array.from({ length: 256 }, (_, n) => {
    for (let k = 0; k < 8; k += 1) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
    return n >>> 0;
  });
  const chunk = (name, data) => {
    const body = Buffer.concat([Buffer.from(name), data]);
    let crc = 0xffffffff;
    for (const byte of body) crc = table[(crc ^ byte) & 255] ^ (crc >>> 8);
    const size = Buffer.alloc(4);
    size.writeUInt32BE(data.length);
    const sum = Buffer.alloc(4);
    sum.writeUInt32BE(~crc >>> 0);
    return Buffer.concat([size, body, sum]);
  };
  const head = Buffer.alloc(13);
  head.writeUInt32BE(width, 0);
  head.writeUInt32BE(height, 4);
  head.set([8, 2, 0, 0, 0], 8);
  const png = Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", head),
    chunk("IDAT", deflateSync(rows)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
  const sha256 = createHash("sha256").update(png).digest("hex");
  files.set(sha256, { png, width, height });
  const src = `mundus://image/${sha256}`;
  return { type: "image", attrs: { src, alt, title: null } };
}

/// Файлы картинок, названных в заметках: по SHA-256.
const files = new Map();

const VIOLET = [92, 70, 180];
const CORAL = [240, 130, 110];
const TEAL = [30, 120, 130];
const SAND = [235, 205, 150];

const TOPICS = [
  ["Кофе", ["Помол", "Вода", "Зерно из Эфиопии", "Уход за кофемолкой"]],
  ["Поездка в Осло", ["Билеты", "Музеи", "Где поесть", "Что взять с собой"]],
  ["Ремонт", ["Смета", "Свет", "Кухня", "Подрядчики"]],
  ["Rust", ["Владение", "Времена жизни", "Ошибки", "Асинхронность"]],
  ["Книги", ["Типографика", "Научная фантастика", "Биографии", "Очередь"]],
  ["Тренировки", ["Бег", "Силовые", "Растяжка", "Питание"]],
];

function notes() {
  const own = [
    [
      "start",
      "Начни отсюда",
      [
        p("Это тестовый Engine: здесь можно менять и удалять что угодно."),
        list(
          "bulletList",
          "Правки сохраняются по-настоящему и остаются после перезапуска.",
          "Вернуть всё как было: mise run demo:engine --reset",
        ),
        p("Что посмотреть:"),
        p(link("pictures", "Картинки")),
        p(link("text", "Оформление текста")),
        p(link("code", "Код")),
        p(link("long", "Длинная заметка")),
      ],
    ],
    [
      "pictures",
      "Картинки",
      [
        p("Одна, шириной 360:"),
        p(picture(900, 560, VIOLET, CORAL, "Закат|360")),
        p("Шире текста:"),
        p(picture(1400, 600, TEAL, SAND, "Берег|1080")),
        p("Альбом из пяти:"),
        p(
          picture(400, 700, VIOLET, TEAL),
          picture(800, 600, CORAL, SAND),
          picture(700, 700, TEAL, VIOLET),
          picture(900, 500, SAND, CORAL),
          picture(500, 700, VIOLET, SAND),
        ),
        p("Текст под альбомом."),
      ],
    ],
    [
      "text",
      "Оформление текста",
      [
        h(1, "Заголовок первого уровня"),
        p(
          "Обычный, ",
          text("жирный", { type: "bold" }),
          ", ",
          text("курсив", { type: "italic" }),
          " и ",
          text("код", { type: "code" }),
          ".",
        ),
        h(2, "Списки"),
        list("bulletList", "Первый пункт", "Второй пункт"),
        list("orderedList", "Сначала это", "Потом то"),
        tasks([true, "Сделано"], [false, "Ещё нет"]),
        h(2, "Цитата"),
        block("blockquote", p("Простое лучше сложного.")),
        p(link("start", "Начни отсюда")),
      ],
    ],
    [
      "code",
      "Код",
      [
        p("Два языка подряд:"),
        code("rust", 'fn main() {\n    println!("Привет");\n}'),
        code("sql", "SELECT id, title\nFROM notes\nORDER BY updated_at DESC;"),
        p(link("topic-3", "Rust")),
      ],
    ],
    [
      "long",
      "Длинная заметка",
      Array.from({ length: 40 }, (_, at) => [
        h(2, `Раздел ${at + 1}`),
        p(
          "Абзац для проверки прокрутки, поиска и оглавления. ".repeat(
            3 + (at % 4),
          ),
        ),
      ]).flat(),
    ],
    ["empty", "Пустая заметка", [{ type: "paragraph" }]],
  ];
  const topics = TOPICS.flatMap(([title, parts], at) => {
    const id = `topic-${at}`;
    const next = (at + 1) % TOPICS.length;
    return [
      [
        id,
        title,
        [
          p(`Всё по теме «${title}» в одном месте.`),
          ...parts.map((part, n) => p(link(`${id}-${n}`, part))),
          p("Рядом: ", link(`topic-${next}`, TOPICS[next][0])),
        ],
      ],
      ...parts.map((part, n) => [
        `${id}-${n}`,
        part,
        [
          p(`${part}: короткая заметка, чтобы было что искать.`),
          p("Тема: ", link(id, title)),
        ],
      ]),
    ];
  });
  return [...own, ...topics];
}

const JOURNAL = [
  "Утро началось с тишины. Кофе, зарядка, разобрал входящие.",
  "Долгий день: два созвона и ни одной законченной задачи.",
  "Коротко: устал.",
  "Гулял два часа, придумал, как упростить план на неделю.",
  `Дополнил [Кофе](${address("topic-0")}): новый помол оказался лучше.`,
  "Весь вечер читал. Телефон лежал в другой комнате.",
];

const PROJECTS = ["Релиз", "Дом", "Здоровье"];

/// Название, проект и когда: число — дней от сегодня, иначе вид плана.
const TASKS = [
  ["Записаться к стоматологу", 2, "inbox"],
  ["Идея: виджет погоды", null, "inbox"],
  ["Созвон по дизайну", 0, "today"],
  ["Почитать главу книги", null, "today"],
  ["Отправить счёт клиенту", 0, 0],
  ["Вернуть правки по макетам", 0, -1],
  ["Отнести посылку", 1, -3],
  ["Подготовить показ для команды", 0, 1],
  ["Оплатить интернет", 1, 3],
  ["Продлить абонемент", 2, 10],
  ["Собрать домашний кинотеатр", 1, "someday"],
  ["Утренняя планёрка", 0, "done"],
  ["Позвонить в банк", null, "done"],
];

const plain = (node) =>
  node.text ??
  (node.content ?? []).map(plain).join(node.type === "doc" ? "\n" : "");

/// Местная дата, как её пишет Atlas.
const dayKey = (time) => new Date(time).toLocaleDateString("sv-SE");

/// `call` — операция Engine, `upload` — запись файла (`PUT /v1/files`).
export async function seed(call, upload) {
  const now = Date.now();
  const iso = (time) => new Date(time).toISOString();
  const put = async (object) => {
    const { id } = object;
    const expectedSnapshot = await call("objects.snapshot", { id });
    await call("objects.upsert", {
      object: { deletedAt: null, ...object },
      expectedSnapshot,
    });
  };
  const note = (id, title, content, at, kind) => {
    const doc = { type: "doc", content };
    return put({
      id,
      typeId: "core.note",
      typeVersion: "0.2.0",
      title,
      createdAt: iso(at),
      updatedAt: iso(at),
      contentJson: doc,
      propsJson: {
        description: plain(doc),
        kind,
        ...(kind === "journal" ? { voice: null } : {}),
      },
    });
  };

  const library = notes();
  // Сначала файлы: старый движок откажет раньше, чем появятся заметки без них.
  for (const [sha256, { png, width, height }] of files) {
    await upload(png);
    const id = `image:${sha256}`;
    const expectedSnapshot = await call("objects.snapshot", { id });
    if (await call("objects.get", { id })) continue;
    const fileName = `demo-${width}x${height}.png`;
    await call("objects.upsert", {
      object: {
        id,
        typeId: "core.image",
        typeVersion: "0.1.0",
        title: fileName,
        createdAt: iso(now),
        updatedAt: iso(now),
        deletedAt: null,
        contentJson: {},
        propsJson: {
          fileName,
          mimeType: "image/png",
          sizeBytes: png.length,
          width,
          height,
          resolution: null,
          altText: "",
          extensions: { sha256 },
        },
      },
      expectedSnapshot,
    });
  }
  for (const [at, [id, title, content]] of library.entries())
    await note(id, title, content, now - at * 0.4 * DAY, "note");

  let entries = 0;
  for (let back = 0; back < 30; back += 1) {
    // Пропуски и дни с двумя записями, как в настоящем дневнике.
    const count = back % 7 === 3 ? 0 : back % 5 === 0 ? 2 : 1;
    for (let n = 0; n < count; n += 1) {
      const said = JOURNAL[(back + n * 2) % JOURNAL.length];
      const at = now - back * DAY - n * 3_600_000 - 60_000;
      await note(`journal-${back}-${n}`, "Запись", [p(said)], at, "journal");
      entries += 1;
    }
  }

  for (const [at, title] of PROJECTS.entries())
    await put({
      id: `project-${at}`,
      typeId: "core.project",
      typeVersion: "0.1.0",
      title,
      createdAt: iso(now),
      updatedAt: iso(now),
      contentJson: { type: "doc", content: [{ type: "paragraph" }] },
      propsJson: {
        status: "active",
        scheduledAt: null,
        dueAt: null,
        color: null,
        extensions: { sortOrder: at },
      },
    });

  for (const [at, [title, project, when]] of TASKS.entries()) {
    const done = when === "done";
    const dated = typeof when === "number";
    const id = `task-${at}`;
    await put({
      id,
      typeId: "core.task",
      typeVersion: "0.2.0",
      title,
      createdAt: iso(now),
      updatedAt: iso(now),
      contentJson: { type: "doc", content: [{ type: "paragraph" }] },
      propsJson: {
        checklist: [],
        deadline: null,
        extensions: {
          description: null,
          sort_order: at,
          status: done ? "done" : when === "inbox" ? "inbox" : "todo",
        },
        planning: {
          date: dated ? dayKey(now + when * DAY) : null,
          kind: dated ? "date" : done ? "anytime" : when,
          period: "any",
        },
        priority: "none",
        recurrence: null,
        reminders: [],
        state: done
          ? { at: iso(now - 3_600_000), kind: "done" }
          : { at: null, kind: "open" },
      },
    });
    if (project !== null)
      await call("links.replace", {
        object_link: {
          id: `${id}:project`,
          sourceObjectId: id,
          targetObjectId: `project-${project}`,
          linkType: "project",
          createdAt: iso(now),
        },
      });
  }
  return `заметок ${library.length}, записей дневника ${entries}, задач ${TASKS.length}, проектов ${PROJECTS.length}, картинок ${files.size}`;
}
