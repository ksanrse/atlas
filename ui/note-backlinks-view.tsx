import { Text, View } from "nsh";
import type { Backlink } from "./note-backlinks";
import { Glyph } from "./glyph";
import type { ThemeColors } from "./themes";

/// «Где упоминается»: the notes that name the open one, after its text and
/// scrolling with it.

const ROW = 46;
/// The room the block takes: the page keeps it free under the text.
export const backlinksHeight = (count: number) => 59 + ROW * count;

export function NoteBacklinks(props: {
  colors: ThemeColors;
  items: Backlink[];
  /// The open note's name, as the line that links to it says it.
  name: string;
  title(id: string): string;
  hover: string;
  pad: number;
  onOpen(id: string): void;
}) {
  return (
    <View
      testID="note-backlinks"
      class="flex-col"
      style={{
        height: backlinksHeight(props.items.length),
        paddingTop: 16,
        paddingHorizontal: props.pad,
      }}
    >
      <View
        class="border-t"
        style={{ borderColor: props.colors.border, paddingTop: 10 }}
      >
        <Text
          style={{
            fontSize: 12,
            lineHeight: 16,
            marginBottom: 4,
            color: props.colors.muted,
          }}
        >
          {`Где упоминается · ${props.items.length}`}
        </Text>
        <Each of={props.items} key={(item: Backlink) => item.id}>
          {(item) => (
            <View
              role="button"
              focusable
              accessibilityLabel={`Открыть «${props.title(item().id)}»`}
              onPress={() => props.onOpen(item().id)}
              class="flex-col justify-center"
              hoverStyle={{ backgroundColor: props.hover }}
              style={{
                height: ROW,
                marginHorizontal: -8,
                paddingHorizontal: 8,
                borderRadius: 8,
                cursor: "pointer",
              }}
            >
              <View class="flex-row items-center" style={{ gap: 6 }}>
                <Glyph name="note" size={14} color={props.colors.muted} />
                <Text
                  class="min-w-0 flex-1 truncate"
                  style={{
                    fontSize: 14,
                    lineHeight: 20,
                    color: props.colors.foreground,
                  }}
                >
                  {props.title(item().id)}
                </Text>
              </View>
              <Text
                class="truncate"
                style={{
                  fontSize: 12,
                  lineHeight: 18,
                  paddingLeft: 20,
                  color: props.colors.muted,
                }}
              >
                {`${item().before}${props.name}${item().after}`}
              </Text>
            </View>
          )}
        </Each>
      </View>
    </View>
  );
}
