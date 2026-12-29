// The table of a note's properties under its title. Read only.
import { signal, Text, View } from "nsh";
import {
  NOTE_PROPERTY_KEYS,
  propertyLabel,
  propertyValue,
  type DateFormats,
} from "./note-properties-model";
import { secondarySize } from "./reading-size";
import type { NoteRow } from "./state";
import type { ThemeColors } from "./themes";

const NAME_WIDTH = 120;

/// What the table takes of the title's block, its margin included.
export const propertiesHeight = signal(0);
const TOP_GAP = 12;

export function NoteProperties(props: {
  note: () => NoteRow | null;
  colors: ThemeColors;
  dates: DateFormats;
}) {
  const value = (key: (typeof NOTE_PROPERTY_KEYS)[number]) => {
    const note = props.note();
    return note ? propertyValue(key, note, props.dates) : "";
  };
  return (
    <View
      class="shrink-0 flex-col"
      onLayout={(event) =>
        propertiesHeight.set(event.bounds.size.height + TOP_GAP)
      }
      accessibilityLabel="Свойства заметки"
      style={{
        marginTop: TOP_GAP,
        paddingBottom: 8,
        borderBottomWidth: 1,
        borderColor: props.colors.border,
      }}
    >
      {NOTE_PROPERTY_KEYS.map((key) => (
        <View
          class="flex-row items-center"
          accessibilityLabel={`${propertyLabel(key)}: ${value(key)}`}
          style={{ gap: 12, paddingTop: 3, paddingBottom: 3 }}
        >
          <Text
            class="shrink-0"
            style={{
              width: NAME_WIDTH,
              color: props.colors.muted,
              fontSize: secondarySize(),
            }}
          >
            {propertyLabel(key)}
          </Text>
          <Text
            class="min-w-0 flex-1 truncate"
            style={{
              color: props.colors.foreground,
              fontSize: secondarySize(),
            }}
          >
            {value(key)}
          </Text>
        </View>
      ))}
    </View>
  );
}
