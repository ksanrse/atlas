import { Text, View } from "nsh";
import { colorAlpha } from "./chrome";
import { Glyph } from "./glyph";
import { journalPieces, namedAs } from "./journal-links";
import type { LinkedText } from "./journal-links";
import { noteTitle } from "./note-mention";

const CHIP_RADIUS = 6;
/// "middle" is the middle of the small letters. The plate's middle, which is
/// also the capitals', is higher by this share of the type's size (Inter).
const ICON_LIFT = 0.09;

/// The words of an entry; a note named among them is a chip that opens it.
export function JournalText(props: {
  text: string;
  ink: string;
  size: number;
  onOpenNote(id: string): void;
}) {
  return (
    <>
      {journalPieces(props.text).map((piece) => {
        if (typeof piece === "string") return piece;
        // Gone, or the library has not come yet: only the name is known.
        if (noteTitle(piece.id) === null) return namedAs(piece);
        return (
          <Text
            role="link"
            onPress={() => props.onOpenNote(piece.id)}
            hoverStyle={{ backgroundColor: colorAlpha(props.ink, 0.24) }}
            style={{
              backgroundColor: colorAlpha(props.ink, 0.14),
              borderRadius: CHIP_RADIUS,
              paddingHorizontal: 5,
              paddingVertical: 1,
              cursor: "pointer",
            }}
          >
            <View
              testID="journal-chip"
              onPress={() => props.onOpenNote(piece.id)}
              style={{
                verticalAlign: "middle",
                cursor: "pointer",
                transform: [
                  { translateY: -Math.round(props.size * ICON_LIFT * 2) / 2 },
                ],
              }}
            >
              <Glyph
                name="noteSolid"
                size={Math.round(props.size * 0.875)}
                color={props.ink}
              />
            </View>
            {"\u00a0"}
            <Text>{namedAs(piece)}</Text>
          </Text>
        );
      })}
    </>
  );
}

/// The chips of a field that is typed in. A field holds plain text only, so
/// their plates lie under it: the same words in the same type, unseen.
export function JournalPlates(props: {
  linked: LinkedText;
  accent: string;
  fontSize: number;
  lineHeight: number;
  padding: { left: number; right: number; y: number };
}) {
  const named = () =>
    props.linked.pieces().some((piece) => typeof piece !== "string");
  return (
    <>
      {named() && (
        <Text
          testID="journal-plates"
          accessibilityElementsHidden
          class="absolute left-0 right-0 top-0"
          style={{
            pointerEvents: "none",
            color: "transparent",
            fontSize: props.fontSize,
            lineHeight: props.lineHeight,
            paddingLeft: props.padding.left,
            paddingRight: props.padding.right,
            paddingTop: props.padding.y,
          }}
        >
          {props.linked.pieces().map((piece) =>
            typeof piece === "string" ? (
              piece
            ) : (
              <Text
                style={{
                  backgroundColor: colorAlpha(props.accent, 0.28),
                  borderRadius: CHIP_RADIUS,
                  paddingVertical: 1,
                }}
              >
                {piece.words}
              </Text>
            ),
          )}
        </Text>
      )}
    </>
  );
}
