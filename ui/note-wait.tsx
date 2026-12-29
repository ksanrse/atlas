import { Text, View } from "nsh";
import {
  LINE_PAD,
  LINE_ROW,
  LIST_GAP,
  LIST_ROW,
  NAMES,
  PROPERTIES_TOP,
  VALUE_PAD,
} from "./note-properties";
import { NOTE_PROPERTY_KEYS, propertyView } from "./note-properties-model";
import { Action } from "./note-trouble";
import { secondarySize, textSize } from "./reading-size";
import { SkeletonBar } from "./skeleton";
import { noteLabel } from "./state";
import type { ThemeColors } from "./themes";

export const READ_FAILED = "Не удалось прочитать заметку";
export const READING = "Загрузка заметки";

/// Where the note's page has its parts.
export type PageShape = {
  top: number;
  pad: number;
  titleBlock: number;
  titleGap: number;
  /// The properties with the gap over it; none before one was laid out.
  properties: number;
};

/// The words of the line, as wide as they usually are.
const WORDS = [52, 128, 134] as const;
/// What a paragraph keeps over its first line.
const PARAGRAPH_TOP = 2;
const LINES = [96, 88, 93, 61, 0, 91, 97, 84, 42] as const;

/// The page of a note whose text is not here: on its way, or not read at all.
/// There is nothing on it to type into. The name stands where the note's own
/// will, and shapes stand for what is still to come.
export function NoteWait(props: {
  at: () => "loading" | "failed" | null;
  title: () => string;
  shape: () => PageShape;
  colors: ThemeColors;
  dark: boolean;
  onRetry: () => void;
}) {
  const failed = () => props.at() === "failed";
  return (
    <View
      class="min-h-0 flex-1 flex-col overflow-hidden"
      style={{
        paddingTop: props.shape().top,
        paddingLeft: props.shape().pad,
        paddingRight: props.shape().pad,
      }}
    >
      <View
        class="shrink-0 justify-end"
        style={{ minHeight: props.shape().titleBlock }}
      >
        <Text
          role="header"
          class="text-center"
          style={{
            color: props.colors.foreground,
            fontSize: 32,
            fontWeight: 600,
            lineHeight: 40,
          }}
        >
          {noteLabel(props.title())}
        </Text>
      </View>
      {failed() ? (
        <View
          class="items-center"
          style={{ paddingTop: props.shape().titleGap, gap: 12 }}
        >
          <Text
            role="alert"
            class="text-[14px]"
            style={{ color: props.colors.muted }}
          >
            {READ_FAILED}
          </Text>
          <Action
            label="Повторить"
            colors={props.colors}
            onPress={props.onRetry}
          />
        </View>
      ) : (
        <View class="flex-col" accessibilityLabel={READING}>
          <View
            testID="skeleton-properties"
            class="shrink-0"
            style={{
              height: props.shape().properties || undefined,
              paddingTop: PROPERTIES_TOP,
            }}
          >
            {propertyView() === "list" ? (
              <View class="flex-col" style={{ gap: LIST_GAP }}>
                {NOTE_PROPERTY_KEYS.map((_, row) => (
                  <View
                    testID={`skeleton-property-${row}`}
                    class="flex-row items-center"
                    style={{ height: LIST_ROW }}
                  >
                    <View class="shrink-0" style={{ width: NAMES }}>
                      <SkeletonBar
                        dark={props.dark}
                        width={64}
                        size={secondarySize()}
                      />
                    </View>
                    <View
                      class="min-w-0 flex-1"
                      style={{ paddingLeft: VALUE_PAD }}
                    >
                      <SkeletonBar
                        dark={props.dark}
                        width={86}
                        size={secondarySize()}
                      />
                    </View>
                  </View>
                ))}
              </View>
            ) : (
              <View class="flex-row flex-wrap items-center justify-center">
                {WORDS.map((width, at) => (
                  <View
                    testID={`skeleton-property-${at}`}
                    class="flex-row items-center"
                    style={{
                      height: LINE_ROW,
                      paddingLeft: LINE_PAD,
                      paddingRight: LINE_PAD,
                    }}
                  >
                    <SkeletonBar
                      dark={props.dark}
                      width={width}
                      size={secondarySize()}
                    />
                  </View>
                ))}
              </View>
            )}
          </View>
          <View
            testID="skeleton-text"
            style={{ marginTop: props.shape().titleGap + PARAGRAPH_TOP }}
          >
            {LINES.map((width) => (
              <SkeletonBar
                dark={props.dark}
                width={`${width}%`}
                size={textSize()}
                lineHeight={Math.round(textSize() * 1.5)}
              />
            ))}
          </View>
        </View>
      )}
    </View>
  );
}
