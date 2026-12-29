import { Text, View } from "nsh";
import { NOTE_BAR_HEIGHT } from "./note-titlebar";
import { Action } from "./note-trouble";
import { noteLabel } from "./state";
import type { ThemeColors } from "./themes";

export const READ_FAILED = "Не удалось прочитать заметку";

/// The page of a note whose text is not here: on its way, or not read at all.
/// There is nothing on it to type into.
export function NoteWait(props: {
  at: () => "loading" | "failed" | null;
  title: () => string;
  pad: () => number;
  colors: ThemeColors;
  onRetry: () => void;
}) {
  return (
    <View
      class="min-h-0 flex-1 items-start"
      style={{
        paddingTop: NOTE_BAR_HEIGHT + 24,
        paddingLeft: props.pad(),
        paddingRight: props.pad(),
        gap: 12,
      }}
    >
      <Text
        role="header"
        class="text-[28px] font-bold"
        style={{ color: props.colors.foreground }}
      >
        {noteLabel(props.title())}
      </Text>
      <Text
        role={props.at() === "failed" ? "alert" : undefined}
        class="text-[14px]"
        style={{ color: props.colors.muted }}
      >
        {props.at() === "failed" ? READ_FAILED : "Загрузка…"}
      </Text>
      {props.at() === "failed" && (
        <Action
          label="Повторить"
          colors={props.colors}
          onPress={props.onRetry}
        />
      )}
    </View>
  );
}
