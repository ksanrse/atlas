import type { GraphRecord } from "./graph-view";

/// The pages a record can stand on, as the window has them.
export type GraphOpenPorts = {
  note: (id: string) => void;
  /// The journal, scrolled to the entry and lighting it.
  journal: (id: string) => void;
  /// The games page with the game's card open.
  game: (id: string) => void;
  /// Tasks, projects and trainings have no card of their own: their page.
  page: (route: "tasks" | "trainings") => void;
};

export function openGraphRecord(record: GraphRecord, ports: GraphOpenPorts) {
  switch (record.kind) {
    case "note":
      return ports.note(record.id);
    case "journal":
      return ports.journal(record.id);
    case "game":
      return ports.game(record.id);
    case "task":
    case "project":
      return ports.page("tasks");
    case "training":
      return ports.page("trainings");
  }
}
