import type { Note } from "./state";

/// Notes for the fixtures of the notes screen.

function body(tag: string) {
  return {
    type: "doc",
    content: [
      {
        type: "heading",
        attrs: { level: 1 },
        content: [{ type: "text", text: "Раздел" }],
      },
      {
        type: "paragraph",
        content: [{ type: "text", text: `Текст заметки ${tag}` }],
      },
      {
        type: "heading",
        attrs: { level: 2 },
        content: [{ type: "text", text: "Подраздел" }],
      },
      { type: "paragraph", content: [{ type: "text", text: "Ещё строка." }] },
    ],
  };
}

export function fixtureNotes(count: number): Note[] {
  return Array.from({ length: count }, (_, index) => ({
    id: `note-${index}`,
    title: `Заметка ${index + 1}`,
    doc: body(String(index + 1)),
    text: `Текст заметки ${index + 1}`,
    createdAt: "2026-11-01T09:00:00.000Z",
    updatedAt: "2026-11-09T10:00:00.000Z",
  }));
}
