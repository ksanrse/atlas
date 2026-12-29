import { Scroll, Text, View } from "nsh";
import type { KeptDraft } from "./note-save";
import { NOTE_BAR_HEIGHT } from "./note-titlebar";
import { noteLabel } from "./state";
import type { ThemeColors } from "./themes";

export function Action(props: {
  label: string;
  colors: ThemeColors;
  onPress: () => void;
}) {
  return (
    <View
      onPress={props.onPress}
      role="button"
      focusable
      accessibilityLabel={props.label}
      class="h-7 items-center justify-center rounded-[8px] border px-3"
      hoverStyle={{ opacity: 0.88 }}
      focusVisibleStyle={{ borderColor: props.colors.accent }}
      style={{ borderColor: props.colors.border, cursor: "pointer" }}
    >
      <Text class="text-[14px]" style={{ color: props.colors.foreground }}>
        {props.label}
      </Text>
    </View>
  );
}

/// Somebody else's change met the person's unsaved text. Nothing is written
/// until one of the two actions is chosen.
export function NoteTroubleBanner(props: {
  draft: () => KeptDraft | null;
  colors: ThemeColors;
  onTakeTheirs: () => void;
  onKeepMine: () => void;
}) {
  const message = () => {
    const draft = props.draft();
    if (!draft) return "";
    const name = `Заметку «${noteLabel(draft.title)}»`;
    return draft.trouble?.theirs
      ? `${name} изменили в другом месте. Ваши правки не сохранены.`
      : `${name} удалили в другом месте. Ваш текст не сохранён.`;
  };
  return (
    <View class="w-full">
      {props.draft() && (
        <View
          class="mx-7 flex-row flex-wrap items-center rounded-[10px] border px-3 py-2"
          style={{ borderColor: props.colors.border, gap: 10 }}
        >
          <Text
            role="alert"
            class="min-w-0 flex-1 text-[14px]"
            style={{ color: props.colors.foreground, minWidth: 220 }}
          >
            {message()}
          </Text>
          <Action
            label={
              props.draft()?.trouble?.theirs
                ? "Взять новую"
                : "Закрыть без сохранения"
            }
            colors={props.colors}
            onPress={props.onTakeTheirs}
          />
          <Action
            label="Сохранить мою отдельной заметкой"
            colors={props.colors}
            onPress={props.onKeepMine}
          />
        </View>
      )}
    </View>
  );
}

/// A line that says what happened and goes away on a press.
export function NoteNotice(props: {
  message: () => string | null;
  colors: ThemeColors;
  onClose: () => void;
}) {
  return (
    <View class="w-full">
      {props.message() && (
        <View
          class="mx-7 mt-3 flex-row items-center rounded-[10px] border px-3 py-2"
          style={{
            // Under the page's arrows, which lie over its top left corner.
            marginTop: NOTE_BAR_HEIGHT,
            borderColor: props.colors.border,
            gap: 10,
          }}
        >
          <Text
            role="alert"
            class="min-w-0 flex-1 text-[14px]"
            style={{ color: props.colors.muted }}
          >
            {props.message()}
          </Text>
          <Action
            label="Понятно"
            colors={props.colors}
            onPress={props.onClose}
          />
        </View>
      )}
    </View>
  );
}

/// A note the editor cannot show as it is: its text to read and to copy, and
/// no way to write over it.
export function UnreadableNote(props: {
  title: () => string;
  text: () => string;
  pad: () => number;
  colors: ThemeColors;
}) {
  return (
    <Scroll
      class="min-h-0 flex-1"
      contentStyle={{
        paddingTop: NOTE_BAR_HEIGHT + 24,
        paddingBottom: 120,
        paddingLeft: props.pad(),
        paddingRight: props.pad(),
      }}
    >
      <Text
        role="header"
        class="select-text text-[28px] font-bold"
        style={{ color: props.colors.foreground }}
      >
        {noteLabel(props.title())}
      </Text>
      <Text class="mt-3 text-[14px]" style={{ color: props.colors.muted }}>
        Atlas не может показать эту заметку полностью. Ниже её текст, только для
        чтения: так содержимое не будет потеряно при сохранении.
      </Text>
      <Text
        accessibilityLabel="Текст заметки, только чтение"
        class="select-text mt-5 text-[16px]"
        style={{ color: props.colors.foreground, lineHeight: 25 }}
      >
        {props.text()}
      </Text>
    </Scroll>
  );
}
