// A note's properties under its title, a block for each value. Read only.
import { signal, Text, View } from "nsh";
import { colorAlpha, mixHex } from "./chrome";
import { Glyph } from "./glyph";
import {
  NOTE_PROPERTY_KEYS,
  propertyLabel,
  propertyValue,
  typeColor,
  type DateFormats,
  type NotePropertyKey,
} from "./note-properties-model";
import { captionSize, secondarySize } from "./reading-size";
import type { NoteRow } from "./state";
import type { ThemeColors } from "./themes";

const NAME_WIDTH = 132;
/// The blocks' own inset: the row of names keeps the title's left edge.
const BLOCK_PAD = 8;

/// What the properties take of the title's block, their margin included.
export const propertiesHeight = signal(0);
const TOP_GAP = 12;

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
        propertiesHeight.set(event.bounds.size.height + TOP_GAP)
      }
      accessibilityLabel="Свойства заметки"
      style={{ marginTop: TOP_GAP, gap: 6 }}
    >
      {NOTE_PROPERTY_KEYS.map((key) => (
        <View
          class="flex-row items-center"
          accessibilityLabel={`${propertyLabel(key)}: ${value(key)}`}
        >
          <Text
            class="shrink-0 truncate"
            style={{
              width: NAME_WIDTH,
              color: props.colors.muted,
              fontSize: captionSize(),
            }}
          >
            {propertyLabel(key)}
          </Text>
          <View class="min-w-0 flex-1 flex-row">
            <Block
              typed={key === "type"}
              text={value(key)}
              colors={props.colors}
            />
          </View>
        </View>
      ))}
    </View>
  );
}

/// The type wears its own colour and an icon; a date stays quiet.
function Block(props: { typed: boolean; text: string; colors: ThemeColors }) {
  const tint = () =>
    props.typed ? typeColor("note", props.colors) : props.colors.foreground;
  const ink = () =>
    props.typed
      ? mixHex(tint(), props.colors.foreground, 0.35)
      : mixHex(props.colors.muted, props.colors.foreground, 0.6);
  return (
    <View
      class="min-w-0 flex-row items-center"
      hoverStyle={{
        backgroundColor: colorAlpha(tint(), props.typed ? 0.26 : 0.1),
      }}
      style={{
        backgroundColor: colorAlpha(tint(), props.typed ? 0.16 : 0.05),
        gap: 5,
        paddingLeft: BLOCK_PAD,
        paddingRight: BLOCK_PAD,
        paddingTop: 3,
        paddingBottom: 3,
        borderRadius: 8,
        transitionProperty: "background-color",
        transitionDuration: "120ms",
      }}
    >
      {props.typed && <Glyph name="note" color={ink()} size={14} />}
      <Text
        class="min-w-0 truncate"
        style={{ color: ink(), fontSize: secondarySize() }}
      >
        {props.text}
      </Text>
    </View>
  );
}
