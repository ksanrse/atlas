// A note's properties under its title, in a line or as a list. Read only.
import { signal, Text, View } from "nsh";
import {
  NOTE_PROPERTY_KEYS,
  propertyLabel,
  propertyValue,
  propertyView,
  type DateFormats,
  type NotePropertyKey,
} from "./note-properties-model";
import { secondarySize } from "./reading-size";
import type { NoteRow } from "./state";
import type { ThemeColors } from "./themes";

/// What the properties take of the title's block, their margin included.
export const propertiesHeight = signal(0);
export const PROPERTIES_TOP = 8;
export const LINE_ROW = 28;
export const LIST_ROW = 32;
export const LIST_GAP = 2;
export const NAMES = "30%";
/// Beside the words of a line, and before a value in the list.
export const LINE_PAD = 7;
export const VALUE_PAD = 8;

const wordsStyle = (color: string) => ({
  color,
  fontSize: secondarySize(),
  lineHeight: secondarySize() + 8,
  fontWeight: 400 as const,
  letterSpacing: -0.12,
});

type Shown = {
  value: (key: NotePropertyKey) => string;
  colors: ThemeColors;
};

export function NoteProperties(props: {
  note: () => NoteRow | null;
  colors: ThemeColors;
  dates: DateFormats;
}) {
  const value = (key: NotePropertyKey) => {
    const note = props.note();
    return note ? propertyValue(key, note, props.dates) : "";
  };
  return (
    <View
      class="shrink-0 flex-col"
      onLayout={(event) =>
        propertiesHeight.set(event.bounds.size.height + PROPERTIES_TOP)
      }
      accessibilityLabel="Свойства заметки"
      style={{ marginTop: PROPERTIES_TOP }}
    >
      {propertyView() === "list" ? (
        <List value={value} colors={props.colors} />
      ) : (
        <Line value={value} colors={props.colors} />
      )}
    </View>
  );
}

/// Centred, as the title is. A date says whose it is: two bare ones would not
/// be told apart.
function Line(props: Shown) {
  return (
    <View class="flex-row flex-wrap items-center justify-center">
      {NOTE_PROPERTY_KEYS.map((key, index) => (
        <View
          class="flex-row items-center"
          accessibilityLabel={`${propertyLabel(key)}: ${props.value(key)}`}
          style={{ minHeight: LINE_ROW }}
        >
          {index > 0 && (
            <View
              style={{
                width: 2,
                height: 2,
                borderRadius: 1,
                backgroundColor: props.colors.muted,
              }}
            />
          )}
          <Text
            style={{
              ...wordsStyle(props.colors.muted),
              paddingLeft: LINE_PAD,
              paddingRight: LINE_PAD,
            }}
          >
            {key === "type"
              ? props.value(key)
              : `${propertyLabel(key)} ${props.value(key)}`}
          </Text>
        </View>
      ))}
    </View>
  );
}

function List(props: Shown) {
  return (
    <View class="flex-col" style={{ gap: LIST_GAP }}>
      {NOTE_PROPERTY_KEYS.map((key) => (
        <View
          class="flex-row items-center"
          accessibilityLabel={`${propertyLabel(key)}: ${props.value(key)}`}
          style={{ minHeight: LIST_ROW }}
        >
          <Text
            class="shrink-0 truncate"
            style={{ ...wordsStyle(props.colors.muted), width: NAMES }}
          >
            {propertyLabel(key)}
          </Text>
          <Text
            class="min-w-0 flex-1 truncate"
            style={{
              ...wordsStyle(props.colors.foreground),
              paddingLeft: VALUE_PAD,
            }}
          >
            {props.value(key)}
          </Text>
        </View>
      ))}
    </View>
  );
}
