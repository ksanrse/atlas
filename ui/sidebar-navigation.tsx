import { Scroll, View, type Point } from "nsh";
import { SidebarRow, type TabView } from "./chrome";
import { noteLabel, type Todo } from "./state";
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
  todos: Todo[];
  onComplete: (id: string) => void;
  onRecent: (entry: { kind: string; id: string; title: string }) => void;
  onSelect: (key: string) => void;
  onClose: (key: string) => void;
  onMenu: (key: string, at: Point) => void;
}) {
  const page = (item: { id: string; label: string }) => (
    <SidebarRow
      key={"page:" + item.id}
      sharedKey={"page:" + item.id}
      compact
      label={item.label}
      icon={props.icon(item.id)}
      tileRoute={item.id}
      selected={
        props.route === item.id && !(item.id === "notes" && props.noteId)
      }
      colors={props.colors}
      dark={props.dark}
      onPress={() => props.onPage(item.id)}
    />
  );
  return (
    <Scroll class="min-h-0 flex-1">
      <View style={{ gap: 1 }}>
        {props.pages.filter((item) => item.id === "journal").map(page)}
        {props.pages.filter((item) => item.id === "notes").map(page)}
        {props.pages.filter((item) => item.id === "tasks").map(page)}
        {props.pages.filter((item) => item.id === "games").map(page)}
      </View>
    </Scroll>
  );
}
