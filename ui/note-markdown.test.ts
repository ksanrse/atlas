import { expect, test } from "nsh/test";
import { createBacklinks } from "./note-backlinks";
import { documentFrom, markdownOf, openedNoteDoc } from "./note-markdown";
import { bodyOf } from "./note-row";
import { searchNotes } from "./note-search";
import type { Note } from "./state";

/// The exact result of opening, saving and reopening each note on NSH 0.11.1,
/// captured before the migration. A note must keep going through 0.12 the same
/// way: opening an old note may not rewrite it and saving must not change its
/// Markdown or document.
interface BaselineEntry {
  name: string;
  markdown: string;
  opened: unknown;
  saved: string;
  reopened: unknown;
}

const baseline: BaselineEntry[] = JSON.parse(
  String.raw`
[
  {"name":"картинка в абзаце","markdown":"Текст до ![схема](https://example.com/a.png) текст после\n","opened":{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Текст до "},{"type":"image","attrs":{"alt":"схема","height":null,"src":"https://example.com/a.png","title":null,"width":null}},{"type":"text","text":" текст после"}]}]},"saved":"Текст до ![схема](https://example.com/a.png) текст после\n","reopened":{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Текст до "},{"type":"image","attrs":{"alt":"схема","height":null,"src":"https://example.com/a.png","title":null,"width":null}},{"type":"text","text":" текст после"}]}]},"stable":true},
  {"name":"картинка-ссылка","markdown":"[![схема](https://example.com/a.png)](https://example.com/page)\n","opened":{"type":"doc","content":[{"type":"paragraph","content":[{"type":"image","attrs":{"alt":"схема","height":null,"src":"https://example.com/a.png","title":null,"width":null},"marks":[{"type":"link","attrs":{"href":"https://example.com/page","title":null}}]}]}]},"saved":"[![схема](https://example.com/a.png)](https://example.com/page)\n","reopened":{"type":"doc","content":[{"type":"paragraph","content":[{"type":"image","attrs":{"alt":"схема","height":null,"src":"https://example.com/a.png","title":null,"width":null},"marks":[{"type":"link","attrs":{"href":"https://example.com/page","title":null}}]}]}]},"stable":true},
  {"name":"картинки mundus-файлов","markdown":"До ![фото](mundus://image/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa) после\n\n![отдельно](mundus://image/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa)\n","opened":{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"До "},{"type":"image","attrs":{"alt":"фото","height":null,"src":"mundus://image/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa","title":null,"width":null}},{"type":"text","text":" после"}]},{"type":"paragraph","content":[{"type":"image","attrs":{"alt":"отдельно","height":null,"src":"mundus://image/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa","title":null,"width":null}}]}]},"saved":"До ![фото](mundus://image/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa) после\n\n![отдельно](mundus://image/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa)\n","reopened":{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"До "},{"type":"image","attrs":{"alt":"фото","height":null,"src":"mundus://image/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa","title":null,"width":null}},{"type":"text","text":" после"}]},{"type":"paragraph","content":[{"type":"image","attrs":{"alt":"отдельно","height":null,"src":"mundus://image/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa","title":null,"width":null}}]}]},"stable":true},
  {"name":"таблица","markdown":"| A | B |\n| --- | --- |\n| 1 | 2 |\n","opened":{"type":"doc","content":[{"type":"table","content":[{"type":"tableRow","attrs":{"height":null},"content":[{"type":"tableHeader","attrs":{"align":null,"colspan":1,"colwidth":null,"rowspan":1},"content":[{"type":"paragraph","content":[{"type":"text","text":"A"}]}]},{"type":"tableHeader","attrs":{"align":null,"colspan":1,"colwidth":null,"rowspan":1},"content":[{"type":"paragraph","content":[{"type":"text","text":"B"}]}]}]},{"type":"tableRow","attrs":{"height":null},"content":[{"type":"tableCell","attrs":{"align":null,"colspan":1,"colwidth":null,"rowspan":1},"content":[{"type":"paragraph","content":[{"type":"text","text":"1"}]}]},{"type":"tableCell","attrs":{"align":null,"colspan":1,"colwidth":null,"rowspan":1},"content":[{"type":"paragraph","content":[{"type":"text","text":"2"}]}]}]}]}]},"saved":"| A | B |\n| --- | --- |\n| 1 | 2 |\n","reopened":{"type":"doc","content":[{"type":"table","content":[{"type":"tableRow","attrs":{"height":null},"content":[{"type":"tableHeader","attrs":{"align":null,"colspan":1,"colwidth":null,"rowspan":1},"content":[{"type":"paragraph","content":[{"type":"text","text":"A"}]}]},{"type":"tableHeader","attrs":{"align":null,"colspan":1,"colwidth":null,"rowspan":1},"content":[{"type":"paragraph","content":[{"type":"text","text":"B"}]}]}]},{"type":"tableRow","attrs":{"height":null},"content":[{"type":"tableCell","attrs":{"align":null,"colspan":1,"colwidth":null,"rowspan":1},"content":[{"type":"paragraph","content":[{"type":"text","text":"1"}]}]},{"type":"tableCell","attrs":{"align":null,"colspan":1,"colwidth":null,"rowspan":1},"content":[{"type":"paragraph","content":[{"type":"text","text":"2"}]}]}]}]}]},"stable":true},
  {"name":"списки","markdown":"- один\n- два\n  - вложенный\n\n1. первый\n2. второй\n\n- [ ] задача\n- [x] готово\n","opened":{"type":"doc","content":[{"type":"bulletList","content":[{"type":"listItem","content":[{"type":"paragraph","content":[{"type":"text","text":"один"}]}]},{"type":"listItem","content":[{"type":"paragraph","content":[{"type":"text","text":"два"}]},{"type":"bulletList","content":[{"type":"listItem","content":[{"type":"paragraph","content":[{"type":"text","text":"вложенный"}]}]}]}]}]},{"type":"orderedList","attrs":{"start":1},"content":[{"type":"listItem","content":[{"type":"paragraph","content":[{"type":"text","text":"первый"}]}]},{"type":"listItem","content":[{"type":"paragraph","content":[{"type":"text","text":"второй"}]}]}]},{"type":"taskList","content":[{"type":"taskItem","attrs":{"checked":false},"content":[{"type":"paragraph","content":[{"type":"text","text":"задача"}]}]},{"type":"taskItem","attrs":{"checked":true},"content":[{"type":"paragraph","content":[{"type":"text","text":"готово"}]}]}]}]},"saved":"- один\n\n- два\n\n  - вложенный\n\n1. первый\n2. второй\n\n- [ ] задача\n- [x] готово\n","reopened":{"type":"doc","content":[{"type":"bulletList","content":[{"type":"listItem","content":[{"type":"paragraph","content":[{"type":"text","text":"один"}]}]},{"type":"listItem","content":[{"type":"paragraph","content":[{"type":"text","text":"два"}]},{"type":"bulletList","content":[{"type":"listItem","content":[{"type":"paragraph","content":[{"type":"text","text":"вложенный"}]}]}]}]}]},{"type":"orderedList","attrs":{"start":1},"content":[{"type":"listItem","content":[{"type":"paragraph","content":[{"type":"text","text":"первый"}]}]},{"type":"listItem","content":[{"type":"paragraph","content":[{"type":"text","text":"второй"}]}]}]},{"type":"taskList","content":[{"type":"taskItem","attrs":{"checked":false},"content":[{"type":"paragraph","content":[{"type":"text","text":"задача"}]}]},{"type":"taskItem","attrs":{"checked":true},"content":[{"type":"paragraph","content":[{"type":"text","text":"готово"}]}]}]}]},"stable":true},
  {"name":"одиночная тильда","markdown":"до ~x~ после\n","opened":{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"до "},{"type":"text","marks":[{"type":"strike"}],"text":"x"},{"type":"text","text":" после"}]}]},"saved":"до ~~x~~ после\n","reopened":{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"до "},{"type":"text","marks":[{"type":"strike"}],"text":"x"},{"type":"text","text":" после"}]}]},"stable":true},
  {"name":"двойная тильда","markdown":"до ~~x~~ после\n","opened":{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"до "},{"type":"text","marks":[{"type":"strike"}],"text":"x"},{"type":"text","text":" после"}]}]},"saved":"до ~~x~~ после\n","reopened":{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"до "},{"type":"text","marks":[{"type":"strike"}],"text":"x"},{"type":"text","text":" после"}]}]},"stable":true},
  {"name":"details","markdown":"<details>\n<summary>Сводка</summary>\n\nТекст деталей\n\n</details>\n","opened":{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"<details>\n<summary>Сводка</summary>"}]},{"type":"paragraph","content":[{"type":"text","text":"Текст деталей"}]},{"type":"paragraph","content":[{"type":"text","text":"</details>"}]}]},"saved":"\\<details>\n\\<summary>Сводка\\</summary>\n\nТекст деталей\n\n\\</details>\n","reopened":{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"<details>\n<summary>Сводка</summary>"}]},{"type":"paragraph","content":[{"type":"text","text":"Текст деталей"}]},{"type":"paragraph","content":[{"type":"text","text":"</details>"}]}]},"stable":true},
  {"name":"CJK","markdown":"中文 **粗体** 和 https://example.com。下一句\n","opened":{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"中文 "},{"type":"text","marks":[{"type":"bold"}],"text":"粗体"},{"type":"text","text":" 和 "},{"type":"text","marks":[{"type":"link","attrs":{"href":"https://example.com。下一句","title":null}}],"text":"https://example.com。下一句"}]}]},"saved":"中文 **粗体** 和 [https://example.com。下一句](https://example.com。下一句)\n","reopened":{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"中文 "},{"type":"text","marks":[{"type":"bold"}],"text":"粗体"},{"type":"text","text":" 和 "},{"type":"siteLink","attrs":{"href":"https://example.com。下一句","label":"https://example.com。下一句"}}]}]},"stable":false},
  {"name":"знаки рядом с текстом","markdown":"**жирный**, далее и *курсив*! «цитата»\n","opened":{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","marks":[{"type":"bold"}],"text":"жирный"},{"type":"text","text":", далее и "},{"type":"text","marks":[{"type":"italic"}],"text":"курсив"},{"type":"text","text":"! «цитата»"}]}]},"saved":"**жирный**, далее и *курсив*! «цитата»\n","reopened":{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","marks":[{"type":"bold"}],"text":"жирный"},{"type":"text","text":", далее и "},{"type":"text","marks":[{"type":"italic"}],"text":"курсив"},{"type":"text","text":"! «цитата»"}]}]},"stable":true},
  {"name":"пустые строки","markdown":"первый абзац\n\n\nвторой абзац\n\n**третий**\n","opened":{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"первый абзац"}]},{"type":"paragraph","content":[{"type":"text","text":"второй абзац"}]},{"type":"paragraph","content":[{"type":"text","marks":[{"type":"bold"}],"text":"третий"}]}]},"saved":"первый абзац\n\nвторой абзац\n\n**третий**\n","reopened":{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"первый абзац"}]},{"type":"paragraph","content":[{"type":"text","text":"второй абзац"}]},{"type":"paragraph","content":[{"type":"text","marks":[{"type":"bold"}],"text":"третий"}]}]},"stable":true}
]
`,
);

/// NSH 0.12 changed two answers (#8596): single tildes stay text and the
/// Markdown writer escapes them (`\~x\~`), while a bare URL stops before CJK
/// text. The 0.11.1 baseline above stays untouched; these are the explicit
/// 0.12 expectations for the two changed cases.
const expected012: BaselineEntry[] = [
  {
    name: "одиночная тильда",
    markdown: "до ~x~ после\n",
    opened: {
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [{ type: "text", text: "до ~x~ после" }],
        },
      ],
    },
    saved: "до \\~x\\~ после\n",
    reopened: {
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [{ type: "text", text: "до ~x~ после" }],
        },
      ],
    },
  },
  {
    name: "CJK",
    markdown: "中文 **粗体** 和 https://example.com。下一句\n",
    opened: {
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [
            { type: "text", text: "中文 " },
            { type: "text", marks: [{ type: "bold" }], text: "粗体" },
            { type: "text", text: " 和 " },
            {
              type: "text",
              marks: [
                {
                  type: "link",
                  attrs: { href: "https://example.com", title: null },
                },
              ],
              text: "https://example.com",
            },
            { type: "text", text: "。下一句" },
          ],
        },
      ],
    },
    saved:
      "中文 **粗体** 和 [https://example.com](https://example.com)。下一句\n",
    reopened: {
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [
            { type: "text", text: "中文 " },
            { type: "text", marks: [{ type: "bold" }], text: "粗体" },
            { type: "text", text: " 和 " },
            {
              type: "siteLink",
              attrs: {
                href: "https://example.com",
                label: "https://example.com",
              },
            },
            { type: "text", text: "。下一句" },
          ],
        },
      ],
    },
  },
];

/// The two cases are 0.12 answers; the other nine are held to 0.11.1.
const changed012 = new Set(["одиночная тильда", "CJK"]);

function checkNote(entry: BaselineEntry) {
  const opened = documentFrom(entry.markdown);
  expect(opened).toEqual(entry.opened);
  const saved = markdownOf(opened);
  expect(saved).toEqual(entry.saved);
  expect(openedNoteDoc(opened)).toEqual(entry.reopened);
  // Second and third saving keep the same bytes: no backslashes accumulate and
  // a link never nests in another link.
  const again = documentFrom(saved);
  expect(again).toEqual(entry.opened);
  const second = markdownOf(again);
  expect(second).toEqual(entry.saved);
  const third = markdownOf(documentFrom(second));
  expect(third).toEqual(entry.saved);
}

for (const entry of baseline) {
  if (changed012.has(entry.name)) continue;
  test(`заметка в Markdown: ${entry.name}`, () => checkNote(entry));
}

for (const entry of expected012) {
  test(`заметка в Markdown на 0.12: ${entry.name}`, () => checkNote(entry));
}

test("тильда без обратной косой в списке, поиске и упоминаниях", () => {
  const markdown = "до ~x~ и ~5 минут\n";
  const note = {
    id: "n",
    title: "Тильда",
    doc: documentFrom(markdown),
    text: "до ~x~ и ~5 минут",
    createdAt: "2026-11-01T09:00:00.000Z",
    updatedAt: "2026-11-09T10:00:00.000Z",
    version: "v1",
  } as Note;
  const body = bodyOf(note);
  expect(body.preview).toBe("до ~x~ и ~5 минут");
  expect(JSON.stringify(body)).not.toContain("\\");
  expect(searchNotes([note], { request: 1, needle: "~x~" }).ids).toEqual(["n"]);
  expect(searchNotes([note], { request: 2, needle: "\\~" }).ids).toEqual([]);

  const doc = {
    type: "doc",
    content: [
      {
        type: "paragraph",
        content: [
          { type: "text", text: "до ~x~ " },
          {
            type: "text",
            marks: [
              {
                type: "link",
                attrs: { href: "atlas://note/target", title: null },
              },
            ],
            text: "Цель",
          },
          { type: "text", text: " после ~5 минут" },
        ],
      },
    ],
  };
  const source = {
    ...note,
    id: "src",
    doc,
    text: "до ~x~ Цель после ~5 минут",
  } as Note;
  const row = bodyOf(source);
  expect(row.preview).toBe("до ~x~ Цель после ~5 минут");
  const index = createBacklinks();
  index.sync([row]);
  const links = index.of("target");
  expect(links).toEqual([
    { id: "src", before: "до ~x~ ", after: " после ~5 минут" },
  ]);
  expect(JSON.stringify(links)).not.toContain("\\");
});
