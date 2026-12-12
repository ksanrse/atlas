import { signal, Scroll, Text, View, type Point } from "nsh";
import {
  SidebarRow,
  RecentRow,
  TabChip,
  sidebarRestingWidth,
  type TabView,
} from "./chrome";
import { currentLayout } from "./interface-layout";
import { notes } from "./notes";
import { gameLibrary, visibleGameCards } from "./game-library";
import { noteLabel, type Todo } from "./state";
import { recent } from "./recent";
import type { ThemeColors } from "./themes";
import type { GlyphName } from "./icons";

export function SidebarNavigation(props: {
  colors: ThemeColors;
  dark: boolean;
  pages: { id: string; label: string; devOnly?: boolean }[];
  route: string;
  noteId: string | null;
  tabs: TabView[];
  icon: (id: string) => GlyphName;
  onPage: (id: string) => void;
  onSearch: () => void;
  todos: Todo[];
  onComplete: (id: string) => void;
  onRecent: (entry: { kind: string; id: string; title: string }) => void;
  onSelect: (key: string) => void;
  onClose: (key: string) => void;
  onMenu: (key: string, at: Point) => void;
}) {
  const heading = (name: string) => (
    <Text
      class="mb-1 mt-4 text-[11px] font-medium"
      style={{ color: props.colors.muted, paddingLeft: 10 }}
    >
      {name}
    </Text>
  );
  const page = (item: { id: string; label: string }) => (
    <SidebarRow
      compact
      label={item.label}
      icon={props.icon(item.id)}
      selected={
        props.route === item.id && !(item.id === "notes" && props.noteId)
      }
      colors={props.colors}
      dark={props.dark}
      onPress={() => props.onPage(item.id)}
    />
  );
  const inbox = () => currentLayout() === "inbox";
  const limit = signal(20);
  const expandedTask = signal<string | null>(null);
  const tasks = () =>
    props.pages.some((p) => p.id === "tasks")
      ? props.todos.filter((t) => !t.is_completed)
      : [];
  const games = () =>
    props.pages.some((p) => p.id === "games")
      ? visibleGameCards(gameLibrary.cards(), "")
      : [];
  const more = () =>
    Math.max(tasks().length, notes().length, games().length) > limit();
  return (
    <Scroll class="min-h-0 flex-1">
      <View style={{ gap: 1 }}>
        <SidebarRow
          compact
          label="Поиск"
          icon="search"
          selected={false}
          colors={props.colors}
          dark={props.dark}
          onPress={props.onSearch}
        />
        {props.pages.filter((item) => item.id === "journal").map(page)}
        {props.pages.filter((item) => item.id === "tasks").map(page)}
        {props.pages.filter((item) => item.id === "home").map(page)}
        <View
          class="rounded-xl"
          style={{
            marginTop: 12,
            gap: 1,
            borderWidth: 1,
            borderColor:
              props.route === "games" || props.route === "notes"
                ? props.colors.border
                : "transparent",
          }}
        >
          {props.pages.filter((item) => item.id === "notes").map(page)}
          {props.pages
            .filter((item) => item.id === "games")
            .map((item) => (
              <View style={{ marginLeft: 16 }}>{page(item)}</View>
            ))}
        </View>
        {currentLayout() === "side" && (
          <View style={{ gap: 3 }}>
            {heading("Открытые вкладки")}
            {props.tabs.map((tab) => (
              <TabChip
                key={tab.key}
                tab={tab}
                colors={props.colors}
                dark={props.dark}
                width={sidebarRestingWidth() - 16}
                compact={false}
                onSelect={() => props.onSelect(tab.key)}
                onClose={() => props.onClose(tab.key)}
                onMenu={(at) => props.onMenu(tab.key, at)}
              />
            ))}
          </View>
        )}
        {inbox() && (
          <View testID="inbox">
            {heading("Входящие")}
            {tasks().length > 0 && heading("Открытые задачи")}
            {tasks()
              .slice(0, limit())
              .map((task) => (
                <View>
                  <SidebarRow
                    compact
                    label={task.title}
                    icon="check"
                    selected={expandedTask() === task.id}
                    colors={props.colors}
                    dark={props.dark}
                    onPress={() =>
                      expandedTask.set(
                        expandedTask() === task.id ? null : task.id,
                      )
                    }
                  />
                  {expandedTask() === task.id && (
                    <View class="px-3 py-1">
                      {task.scheduled_date && (
                        <Text style={{ color: props.colors.muted }}>
                          {task.scheduled_date}
                        </Text>
                      )}
                      {task.notes && (
                        <Text style={{ color: props.colors.foreground }}>
                          {task.notes}
                        </Text>
                      )}
                      <View
                        role="button"
                        onPress={() => props.onComplete(task.id)}
                        style={{ paddingVertical: 6, cursor: "pointer" }}
                      >
                        <Text style={{ color: props.colors.accent }}>
                          Завершить задачу
                        </Text>
                      </View>
                    </View>
                  )}
                </View>
              ))}
            {notes().length > 0 && heading("Заметки")}
            {notes()
              .slice(0, limit())
              .map((note) => (
                <SidebarRow
                  compact
                  tabKey={`note:${note.id}`}
                  label={noteLabel(note.title)}
                  icon="note"
                  selected={
                    props.route === "notes" && props.noteId === String(note.id)
                  }
                  colors={props.colors}
                  dark={props.dark}
                  onPress={() =>
                    props.onRecent({
                      kind: "note",
                      id: String(note.id),
                      title: note.title,
                    })
                  }
                />
              ))}
            {games().length > 0 && heading("Игры")}
            {games()
              .slice(0, limit())
              .map((game) => (
                <SidebarRow
                  compact
                  label={game.title}
                  icon="gamepad"
                  selected={false}
                  colors={props.colors}
                  dark={props.dark}
                  onPress={() =>
                    props.onRecent({
                      kind: "game",
                      id: game.id,
                      title: game.title,
                    })
                  }
                />
              ))}
            {more() && (
              <SidebarRow
                compact
                label="Показать ещё"
                icon="plus"
                selected={false}
                colors={props.colors}
                dark={props.dark}
                onPress={() => limit.set(limit() + 20)}
              />
            )}
            {tasks().length + notes().length + games().length === 0 && (
              <Text
                style={{ padding: 10, color: props.colors.muted, fontSize: 13 }}
              >
                Пока ничего нет
              </Text>
            )}
          </View>
        )}
        {currentLayout() === "top" && recent().length > 0 && (
          <View style={{ gap: 1 }}>
            {heading("Недавно открытые")}
            {recent().map((entry) => (
              <RecentRow
                entry={entry}
                selected={
                  entry.kind === "note" &&
                  props.route === "notes" &&
                  props.noteId === entry.id
                }
                colors={props.colors}
                dark={props.dark}
                onPress={() => props.onRecent(entry)}
              />
            ))}
          </View>
        )}
      </View>
    </Scroll>
  );
}
