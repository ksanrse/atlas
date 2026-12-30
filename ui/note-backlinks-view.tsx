import { Text, View } from "nsh";
import { Glyph } from "./glyph";
import type { Backlink } from "./note-backlinks";
import type { ThemeColors } from "./themes";

/// «Где упоминается»: a line at the foot of the open note with how many notes
/// and journal entries name it; a press unfolds them as a table right under it.

const LINE = 32;
const GAP = 4;
const FOOT = 16;
const ROW = 36;
const BORDER = 1;

const tableHeight = (count: number) => count * ROW + 2 * BORDER;

/// The room the block takes at the page's foot.
export const backlinksHeight = (count: number, open: boolean) =>
  LINE + (open ? GAP + tableHeight(count) : 0) + FOOT;

export function NoteBacklinks(props: {
  colors: ThemeColors;
  items: Backlink[];
  title(id: string): string;
  hover: string;
  pad: number;
  open: boolean;
  onToggle(): void;
  onOpen(item: Backlink): void;
}) {
  const title = (item: Backlink) =>
    item.day ? `Дневник, ${item.day}` : props.title(item.id);
  return (
    <View
      testID="note-backlinks"
      style={{
        height: backlinksHeight(props.items.length, props.open),
        paddingHorizontal: props.pad,
      }}
    >
      <View
        role="button"
        focusable
        accessibilityLabel={`Где упоминается: ${props.items.length}`}
        accessibilityState={{ expanded: props.open }}
        onPress={() => props.onToggle()}
        class="flex-row items-center justify-between"
        hoverStyle={{ backgroundColor: props.hover }}
        style={{
          height: LINE,
          marginHorizontal: -8,
          paddingHorizontal: 8,
          borderRadius: 8,
          cursor: "pointer",
        }}
      >
        <Text style={{ fontSize: 13, color: props.colors.muted }}>
          Где упоминается
        </Text>
        <Text style={{ fontSize: 13, color: props.colors.muted }}>
          {String(props.items.length)}
        </Text>
      </View>
      {props.open && (
        <View
          testID="note-backlinks-list"
          style={{
            height: tableHeight(props.items.length),
            marginTop: GAP,
            // The names stand under the line's own words.
            marginHorizontal: -8,
            borderWidth: BORDER,
            borderColor: props.colors.border,
            borderRadius: 8,
            backgroundColor: props.colors.card,
            overflow: "hidden",
          }}
        >
          <Each of={props.items} key={(item: Backlink) => item.id}>
            {(item, index) => (
              <View
                role="button"
                focusable
                accessibilityLabel={`Открыть «${title(item())}»`}
                onPress={() => props.onOpen(item())}
                class="flex-row items-center"
                hoverStyle={{ backgroundColor: props.hover }}
                style={{
                  height: ROW,
                  gap: 8,
                  paddingHorizontal: 8 - BORDER,
                  borderTopWidth: index() > 0 ? 1 : 0,
                  borderColor: props.colors.border,
                  cursor: "pointer",
                }}
              >
                <Text
                  class="min-w-0 flex-1 truncate"
                  style={{ fontSize: 14, color: props.colors.foreground }}
                >
                  {title(item())}
                </Text>
                <Glyph
                  name={item().day ? "journal" : "note"}
                  size={16}
                  color={props.colors.muted}
                />
              </View>
            )}
          </Each>
        </View>
      )}
    </View>
  );
}
