import type { MundusObject } from "./mobile-mundus";
import type { JournalEntry, Note, Todo } from "./state";

export function replaceKnownObjects(
  target: Map<string, MundusObject>,
  objects: MundusObject[],
) {
  target.clear();
  for (const obj of objects) {
    const deleted =
      typeof obj.deletedAt === "string" && obj.deletedAt.length > 0;
    if (deleted || target.has(obj.id)) continue;
    target.set(obj.id, obj);
  }
}

function doc(text: string, heading?: string) {
  const content: unknown[] = [];
  if (heading) {
    content.push({
      type: "heading",
      attrs: { level: 1 },
      content: [{ type: "text", text: heading }],
    });
  }
  for (const line of text.split("\n")) {
    if (line.trim()) {
      content.push({
        type: "paragraph",
        content: [{ type: "text", text: line }],
      });
    }
  }
  return { type: "doc", content };
}

export function demoEntries(): JournalEntry[] {
  const day = (offset: number, hour: number) => {
    const date = new Date();
    date.setDate(date.getDate() - offset);
    date.setHours(hour, 0, 0, 0);
    return date.toISOString();
  };
  return [
    {
      id: "m-j1",
      text: "Утро началось с тишины. Разобрал входящие, выпил кофе, записал план на день.",
      createdAt: day(2, 8),
    },
    {
      id: "m-j2",
      text: "Долгий день: сводил макеты, спорил про отступы. В итоге оставил 16 на 24.",
      createdAt: day(1, 21),
    },
    {
      id: "m-j3",
      text: "Гулял два часа. Придумал, как сделать нативную навигацию на телефоне.",
      createdAt: day(0, 9),
    },
  ];
}

export function demoNotes(): Note[] {
  const stamp = (offset: number) => {
    const date = new Date();
    date.setDate(date.getDate() - offset);
    return date.toISOString();
  };
  return [
    {
      id: "m-n1",
      title: "Как устроены заметки",
      doc: doc(
        "Заметка живёт в Engine как объект core.note. Другие приложения видят те же заметки.\nТекст — документ, не Markdown. Внутри JSON, снаружи обычный вид.\nТаблицы, код и чек-листы разрешены.",
        "Заметки",
      ),
      text: "Заметки",
      createdAt: stamp(0),
      updatedAt: stamp(0),
    },
    {
      id: "m-n2",
      title: "Идеи",
      doc: doc(
        "быстрый поиск по заметкам\nсвязи между заметками\nэкспорт в папку .md\nсинхронизация с Mundus",
      ),
      text: "Идеи",
      createdAt: stamp(1),
      updatedAt: stamp(1),
    },
    {
      id: "m-n3",
      title: "Борщ",
      doc: doc(
        "Свёкла — 2 шт, капуста — 300 г, говядина — 500 г.\nСварить бульон, потушить свёклу с томатом, добавить капусту.\nДать настояться полчаса.",
        "Рецепт",
      ),
      text: "Борщ",
      createdAt: stamp(2),
      updatedAt: stamp(2),
    },
    {
      id: "m-n4",
      title: "План недели",
      doc: doc(
        "Разобрать входящие\nСвести макеты\nПроверить длинную заметку\nСозвон в четверг",
      ),
      text: "План недели",
      createdAt: stamp(3),
      updatedAt: stamp(3),
    },
  ];
}

export function demoTodos(): Todo[] {
  return [
    { id: "m-t1", title: "Перечитать бриф по лендингу", is_completed: false },
    { id: "m-t2", title: "Созвон по дизайну", is_completed: false },
    { id: "m-t3", title: "Отправить инвойс клиенту", is_completed: false },
    { id: "m-t4", title: "Поливать цветы", is_completed: false },
    { id: "m-t5", title: "Утренняя планёрка", is_completed: true },
  ];
}

export function readStored<T>(raw: string | null): T | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function sameVoice(
  left: JournalEntry["voice"],
  right: JournalEntry["voice"],
): boolean {
  if (left === right) return true;
  if (!left || !right) return false;
  if (left.durationMs !== right.durationMs || left.data !== right.data) {
    return false;
  }
  if (left.peaks.length !== right.peaks.length) return false;
  for (let i = 0; i < left.peaks.length; i += 1) {
    if (left.peaks[i] !== right.peaks[i]) return false;
  }
  return true;
}

export function sameEntries(
  left: readonly JournalEntry[],
  right: readonly JournalEntry[],
): boolean {
  if (left.length !== right.length) return false;
  for (let i = 0; i < left.length; i += 1) {
    const a = left[i]!;
    const b = right[i]!;
    if (
      a.id !== b.id ||
      a.text !== b.text ||
      a.createdAt !== b.createdAt ||
      !sameVoice(a.voice, b.voice)
    ) {
      return false;
    }
  }
  return true;
}

export function sameTodos(
  left: readonly Todo[],
  right: readonly Todo[],
): boolean {
  if (left.length !== right.length) return false;
  for (let i = 0; i < left.length; i += 1) {
    const a = left[i]!;
    const b = right[i]!;
    if (
      a.id !== b.id ||
      a.title !== b.title ||
      a.is_completed !== b.is_completed ||
      a.scheduled_date !== b.scheduled_date ||
      a.notes !== b.notes
    ) {
      return false;
    }
  }
  return true;
}

export function sameNotes(
  left: readonly Note[],
  right: readonly Note[],
): boolean {
  if (left.length !== right.length) return false;
  for (let i = 0; i < left.length; i += 1) {
    const a = left[i]!;
    const b = right[i]!;
    if (
      a.id !== b.id ||
      a.title !== b.title ||
      a.createdAt !== b.createdAt ||
      a.updatedAt !== b.updatedAt ||
      a.version !== b.version ||
      a.text !== b.text ||
      a.unreadable !== b.unreadable
    ) {
      return false;
    }
    if (a.doc !== b.doc && JSON.stringify(a.doc) !== JSON.stringify(b.doc)) {
      return false;
    }
  }
  return true;
}

export function restoreItem<T extends { id: string }>(
  list: T[],
  item: T,
  index: number,
): T[] {
  if (list.some((existing) => existing.id === item.id)) return list;
  const next = [...list];
  const at = Math.max(0, Math.min(index, next.length));
  next.splice(at, 0, item);
  return next;
}
