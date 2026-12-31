import { Text, View } from "nsh";
import { colorAlpha } from "./chrome";
import { MONO } from "./fonts";
import { Glyph } from "./glyph";
import { journalWords } from "./journal-links";
import { formatJournalStamp } from "./journal-model";
import {
  mobileColors,
  mobileDark,
  mobileHairline,
  mobileSubtleFill,
} from "./mobile-theme";
import { textSize } from "./reading-size";
import type { JournalEntry } from "./state";

export type JournalFeedRow = {
  key: string;
  entry: JournalEntry;
  dayLabel: string | null;
  isLastInDay: boolean;
};

function formatVoiceDuration(durationMs: number): string {
  const totalSec = Math.max(0, Math.round(durationMs / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = String(totalSec % 60).padStart(2, "0");
  return `${mins}:${secs}`;
}

export function MobileJournalRow(props: {
  row: () => JournalFeedRow;
  editingId: () => string | null;
  onAction: (entry: JournalEntry) => void;
}) {
  // A recycled List cell gets a new row through the same signal: every field
  // is read lazily inside JSX, never captured once in the cell body.
  const entry = () => props.row().entry;
  const isEditing = () => props.editingId() === entry().id;
  const textBody = () => journalWords(entry().text).trim();
  const voice = () => entry().voice ?? null;

  return (
    <View>
      {props.row().dayLabel && (
        <View
          class="flex-row items-center"
          style={{
            paddingLeft: 18,
            paddingRight: 18,
            paddingTop: 18,
            paddingBottom: 10,
            gap: 10,
          }}
        >
          <Text
            style={{
              fontFamily: MONO,
              fontSize: 11,
              fontWeight: 600,
              letterSpacing: 0.7,
              color: colorAlpha(mobileColors().muted, 0.85),
            }}
          >
            {props.row().dayLabel}
          </Text>
          <View
            class="flex-1"
            style={{ height: 1, backgroundColor: mobileHairline() }}
          />
        </View>
      )}
      <View
        class="flex-row"
        style={{
          paddingLeft: 18,
          paddingRight: 16,
          paddingBottom: props.row().isLastInDay ? 6 : 10,
          gap: 10,
        }}
      >
        <View class="items-center" style={{ width: 12, paddingTop: 16 }}>
          <View
            style={{
              width: 7,
              height: 7,
              borderRadius: 4,
              backgroundColor: isEditing()
                ? mobileColors().accent
                : colorAlpha(
                    mobileColors().types.journal,
                    mobileDark() ? 0.75 : 0.8,
                  ),
            }}
          />
          {!props.row().isLastInDay && (
            <View
              class="flex-1"
              style={{
                width: 1,
                marginTop: 6,
                backgroundColor: mobileHairline(),
              }}
            />
          )}
        </View>

        <View
          onPress={() => props.onAction(entry())}
          onLongPress={() => props.onAction(entry())}
          role="button"
          accessibilityLabel={
            textBody() || (voice() ? "Голосовая запись" : "Запись дневника")
          }
          activeStyle={{ transform: [{ scale: 0.985 }], opacity: 0.88 }}
          class="min-w-0 flex-1"
          style={{
            paddingLeft: 14,
            paddingRight: 10,
            paddingTop: 11,
            paddingBottom: 13,
            borderRadius: 13,
            borderCurve: "continuous",
            borderWidth: 1,
            borderColor: isEditing() ? mobileColors().accent : mobileHairline(),
            backgroundColor: mobileColors().card,
            transitionProperty: "transform, opacity",
            transitionTimingFunction: "spring(460, 32)",
            cursor: "pointer",
          }}
        >
          <View
            class="flex-row items-center"
            style={{ marginBottom: 4, gap: 6 }}
          >
            <Text
              class="flex-1"
              style={{
                fontFamily: MONO,
                fontSize: 11.5,
                fontWeight: 500,
                color: isEditing()
                  ? mobileColors().accent
                  : colorAlpha(mobileColors().muted, 0.82),
              }}
            >
              {formatJournalStamp(entry().createdAt)}
            </Text>
            <View
              class="items-center justify-center"
              style={{ width: 24, height: 20, opacity: 0.45 }}
            >
              <Glyph name="more" size={14} color={mobileColors().muted} />
            </View>
          </View>
          {voice() && (
            <View
              class="flex-row items-center"
              style={{
                marginTop: 2,
                marginBottom: textBody() ? 8 : 0,
                paddingLeft: 10,
                paddingRight: 10,
                paddingTop: 7,
                paddingBottom: 7,
                borderRadius: 9,
                gap: 8,
                backgroundColor: mobileSubtleFill(),
              }}
            >
              <Glyph
                name="mic"
                size={14}
                color={mobileColors().types.journal}
              />
              <Text
                class="flex-1 text-[13.5px] font-medium"
                style={{ color: mobileColors().foreground }}
              >
                Голосовая запись
              </Text>
              <Text
                style={{
                  fontFamily: MONO,
                  fontSize: 11.5,
                  color: mobileColors().muted,
                }}
              >
                {formatVoiceDuration(voice()!.durationMs)}
              </Text>
            </View>
          )}
          {textBody().length > 0 && (
            <Text
              style={{
                paddingRight: 4,
                color: mobileColors().foreground,
                fontSize: textSize(),
                lineHeight: Math.round(textSize() * 1.44),
              }}
            >
              {textBody()}
            </Text>
          )}
        </View>
      </View>
    </View>
  );
}
