import { Keyboard, Scroll, Text, View } from "nsh";
import type { Point } from "nsh";
import { command, Input, toggleMark } from "nsh/base";
import type { RichCommand, RichEditorSession } from "nsh/base";
import { Haptics } from "nsh/mobile";
import { colorAlpha } from "./chrome";
import { MONO } from "./fonts";
import { Glyph } from "./glyph";
import { propertyValue, type DateFormats } from "./note-properties-model";
import { noteLabel } from "./state";
import type { NoteRow } from "./state";
import type { ThemeColors } from "./themes";

export const MOBILE_NOTE_BAR_HEIGHT = 48;
export const MOBILE_FORMAT_BAR_HEIGHT = 44;

/// Top navigation bar for an open note on compact/mobile viewports: provides
/// a thumb-friendly Back button, a subtle scrolled title, and a native action
/// menu button without intruding on desktop's floating NoteTitlebar.
export function MobileNoteBar(props: {
  title: () => string;
  scrolled: () => boolean;
  colors: () => ThemeColors;
  onBack: () => void;
  onMenu: (at: Point) => void;
}) {
  return (
    <View
      class="shrink-0 flex-row items-center"
      style={{
        height: MOBILE_NOTE_BAR_HEIGHT,
        paddingLeft: 8,
        paddingRight: 8,
        gap: 6,
        backgroundColor: props.colors().background,
        borderBottomWidth: 1,
        borderColor: colorAlpha(
          props.colors().foreground,
          props.scrolled() ? 0.1 : 0.06,
        ),
      }}
    >
      <View
        onPress={() => {
          Haptics.selection();
          props.onBack();
        }}
        role="button"
        accessibilityLabel="Назад к заметкам"
        class="flex-row items-center"
        activeStyle={{
          backgroundColor: colorAlpha(props.colors().foreground, 0.06),
        }}
        style={{
          height: 36,
          paddingLeft: 6,
          paddingRight: 10,
          borderRadius: 9,
          gap: 3,
          cursor: "pointer",
        }}
      >
        <Glyph name="arrowLeft" size={18} color={props.colors().muted} />
        <Text
          class="text-[14.5px] font-medium"
          style={{ color: props.colors().foreground }}
        >
          Заметки
        </Text>
      </View>

      <Text
        class="min-w-0 flex-1 truncate text-center text-[14.5px] font-semibold"
        style={{
          color: props.colors().foreground,
        }}
      >
        {noteLabel(props.title())}
      </Text>

      <View
        onPress={(event) => {
          Haptics.selection();
          props.onMenu(event.pagePosition);
        }}
        role="button"
        accessibilityLabel="Действия с заметкой"
        class="items-center justify-center"
        activeStyle={{
          backgroundColor: colorAlpha(props.colors().foreground, 0.08),
        }}
        style={{
          width: 36,
          height: 36,
          borderRadius: 9,
          cursor: "pointer",
        }}
      >
        <Glyph name="more" size={18} color={props.colors().muted} />
      </View>
    </View>
  );
}

/// Normal-flow editable header for an open note on mobile: keeps the title and
/// metadata row outside RichEditor's zero-height contentLayer so Android always
/// renders and hit-tests both reliably.
export function MobileNoteHeader(props: {
  title: () => string;
  note: () => NoteRow | null;
  colors: () => ThemeColors;
  dates: DateFormats;
  onTitleChange: (value: string) => void;
}) {
  const meta = () => {
    const note = props.note();
    if (!note) return "";
    const kind = propertyValue("type", note, props.dates);
    const created = propertyValue("createdAt", note, props.dates);
    const updated = propertyValue("updatedAt", note, props.dates);
    const parts = [kind];
    if (created) parts.push(`Создана ${created}`);
    if (updated && updated !== created) parts.push(`Изменена ${updated}`);
    return parts.filter((part) => part.length > 0).join(" · ");
  };
  return (
    <View
      class="shrink-0 flex-col"
      style={{
        paddingLeft: 16,
        paddingRight: 16,
        paddingTop: 12,
        paddingBottom: 10,
        gap: 4,
        backgroundColor: props.colors().background,
        borderBottomWidth: 1,
        borderColor: colorAlpha(props.colors().foreground, 0.06),
      }}
    >
      <Input
        value={props.title()}
        onChange={(event) => props.onTitleChange(event.value)}
        placeholder="Без названия"
        accessibilityLabel="Название заметки"
        class="w-full"
        style={{
          color: props.colors().foreground,
          fontSize: 22,
          lineHeight: 28,
          fontWeight: "bold",
          backgroundColor: "transparent",
          borderWidth: 0,
          paddingTop: 0,
          paddingBottom: 0,
          paddingLeft: 0,
          paddingRight: 0,
        }}
      />
      {meta().length > 0 && (
        <Text
          class="text-[12px]"
          accessibilityLabel="Свойства заметки"
          style={{ color: props.colors().muted }}
        >
          {meta()}
        </Text>
      )}
    </View>
  );
}

type FormatAction = {
  id: string;
  label: string;
  mono?: boolean;
  a11y: string;
  cmd: () => RichCommand;
};

const FORMAT_ACTIONS: FormatAction[] = [
  {
    id: "h1",
    label: "H1",
    mono: true,
    a11y: "Заголовок 1",
    cmd: () => command("setHeading", { level: 1 }),
  },
  {
    id: "h2",
    label: "H2",
    mono: true,
    a11y: "Заголовок 2",
    cmd: () => command("setHeading", { level: 2 }),
  },
  {
    id: "bold",
    label: "B",
    mono: true,
    a11y: "Жирный",
    cmd: () => toggleMark("bold"),
  },
  {
    id: "italic",
    label: "I",
    mono: true,
    a11y: "Курсив",
    cmd: () => toggleMark("italic"),
  },
  {
    id: "bullet",
    label: "Список",
    a11y: "Маркированный список",
    cmd: () => command("toggleBulletList"),
  },
  {
    id: "task",
    label: "Чек-лист",
    a11y: "Чек-лист",
    cmd: () => command("toggleTaskList"),
  },
  {
    id: "quote",
    label: "Цитата",
    a11y: "Цитата",
    cmd: () => command("toggleBlockquote"),
  },
  {
    id: "code",
    label: "</>",
    mono: true,
    a11y: "Блок кода",
    cmd: () => command("toggleCodeBlock"),
  },
];

/// Compact formatting strip anchored directly above Android's software keyboard
/// while editing a note. Keeps one-tap Markdown block/mark controls reachable
/// and includes a clean keyboard dismiss action.
export function MobileFormatBar(props: {
  colors: () => ThemeColors;
  editor: () => RichEditorSession | null;
}) {
  return (
    <View
      class="shrink-0 flex-row items-center"
      style={{
        height: MOBILE_FORMAT_BAR_HEIGHT,
        backgroundColor: props.colors().card,
        borderTopWidth: 1,
        borderColor: colorAlpha(props.colors().foreground, 0.08),
        paddingRight: 8,
      }}
    >
      <Scroll
        horizontal
        scrollbar={false}
        class="min-w-0 flex-1"
        contentStyle={{
          flexDirection: "row",
          alignItems: "center",
          paddingLeft: 10,
          paddingRight: 6,
          gap: 5,
        }}
      >
        {FORMAT_ACTIONS.map((item) => (
          <View
            onPress={() => {
              const ed = props.editor();
              if (!ed) return;
              Haptics.selection();
              ed.run(item.cmd());
            }}
            role="button"
            accessibilityLabel={item.a11y}
            class="items-center justify-center"
            activeStyle={{
              backgroundColor: colorAlpha(props.colors().foreground, 0.14),
            }}
            style={{
              height: 28,
              paddingLeft: 9,
              paddingRight: 9,
              borderRadius: 7,
              backgroundColor: colorAlpha(props.colors().foreground, 0.06),
              cursor: "pointer",
            }}
          >
            <Text
              style={{
                fontFamily: item.mono ? MONO : undefined,
                fontSize: 12.5,
                fontWeight: 600,
                color: props.colors().foreground,
              }}
            >
              {item.label}
            </Text>
          </View>
        ))}
      </Scroll>

      <View
        style={{
          width: 1,
          height: 20,
          marginLeft: 4,
          marginRight: 4,
          backgroundColor: colorAlpha(props.colors().foreground, 0.1),
        }}
      />

      <View
        onPress={() => {
          Haptics.selection();
          Keyboard.dismiss();
        }}
        role="button"
        accessibilityLabel="Скрыть клавиатуру"
        class="shrink-0 flex-row items-center justify-center"
        activeStyle={{
          backgroundColor: colorAlpha(props.colors().foreground, 0.1),
        }}
        style={{
          height: 28,
          paddingLeft: 9,
          paddingRight: 9,
          borderRadius: 7,
          gap: 4,
          cursor: "pointer",
        }}
      >
        <Glyph name="check" size={14} color={props.colors().accent} />
        <Text
          class="text-[12.5px] font-semibold"
          style={{ color: props.colors().accent }}
        >
          Готово
        </Text>
      </View>
    </View>
  );
}
