import { textSize } from "./reading-size";
import {
  Clipboard,
  createMotion,
  effect,
  Easing,
  Image,
  LayoutAnimation,
  pixelRatio,
  Scroll,
  signal,
  Text,
  View,
} from "nsh";
import { Input } from "nsh/base";
import { windows } from "nsh/desktop";
import { popupNativeMenu } from "./native-menu";
import type { ThemeColors } from "./themes";
import { GhostButton, SolidButton, colorAlpha } from "./chrome";
import { EngineBanner } from "./engine-banner";
import { Glyph } from "./glyph";
import { VoiceLine } from "./voice-line";
import {
  buildJournalDays,
  formatJournalDay,
  formatJournalStamp,
} from "./journal-model";
import {
  editedJournalVersion,
  editingJournalId,
  editingJournal,
  openJournalEditor,
} from "./journal-edit";
import { createLinkedText, journalWords } from "./journal-links";
import { createMentionField, JournalPicker } from "./journal-mention";
import { JournalPlates, JournalText } from "./journal-text";
import { UnsavedNotice, unsavedMenu } from "./journal-unsaved";
import type { JournalEntry } from "./state";
import { accentMark } from "./themes";

const COMPOSER_RADIUS = 25;
const COMPOSER_EXPANDED_RADIUS = 18;
const COMPOSER_COMPACT_HEIGHT = 49;
/** The recording scope sits in its own compartment above the field. */
const SCOPE_HEIGHT = 64;
const SCOPE_RADIUS = 26;
const COMPOSER_SEND = 31;
const COMPOSER_BUTTON_INSET = 8;
const composerFont = () => textSize() - 1;
const composerLine = () => Math.round((composerFont() * 22) / 15);
const COMPOSER_PAD_X = 16;
const COMPOSER_PAD_Y = 12;
const COMPOSER_MAX_WINDOW_SHARE = 0.7;
const COMPOSER_MAX_HEIGHT_FALLBACK = 168;
/** Matches RichEditor's caret in notes (`nsh-base`: 1.5 pt wide, ~0.85 * asc+desc tall, 530 ms blink). */
const CARET_WIDTH = 1.5;
const caretHeight = () => composerFont() * 1.02;
const CARET_BLINK_MS = 530;
const COMPOSER_BOTTOM_MARGIN = 18;
const COMPOSER_FEED_GAP = 14;
const COMPOSER_FADE = 20;
/** The feed's fading edges, and the breathing room kept above its first
 *  message so a scrolled-to-top feed does not glue to the edge. */
const FEED_FADE = 24;
const FEED_TOP_PAD_SHARE = 0.1;
const BUBBLE_RADIUS = 18;
const FEED_PAD = 16;
const THREAD_WIDTH = 650;
export const JOURNAL_DATE_DELAY_MS = 2000;
const feedBox = signal({ width: 0, height: 0 });
const journalHoverId = signal<string | null>(null);
const journalDateShown = signal<string | null>(null);
let journalDateWarm = false;
let journalDateTimer: ReturnType<typeof setTimeout> | undefined;

function threadSpan() {
  const width = feedBox().width;
  return width > 0 ? Math.min(width, THREAD_WIDTH) : THREAD_WIDTH;
}

function clearJournalDateTimer() {
  if (journalDateTimer !== undefined) {
    clearTimeout(journalDateTimer);
    journalDateTimer = undefined;
  }
}

export function journalDateDelay(warm: boolean) {
  return warm ? 0 : JOURNAL_DATE_DELAY_MS;
}

function showJournalDate(id: string) {
  journalHoverId.set(id);
  clearJournalDateTimer();
  const delay = journalDateDelay(journalDateWarm);
  if (delay === 0) {
    journalDateShown.set(id);
    return;
  }
  journalDateShown.set(null);
  journalDateTimer = setTimeout(() => {
    journalDateTimer = undefined;
    if (journalHoverId() !== id) return;
    journalDateWarm = true;
    journalDateShown.set(id);
  }, delay);
}

function hideJournalDate(id: string) {
  if (journalHoverId() !== id) return;
  clearJournalDateTimer();
  journalHoverId.set(null);
  journalDateShown.set(null);
}

function leaveJournalDates() {
  clearJournalDateTimer();
  journalDateWarm = false;
  journalHoverId.set(null);
  journalDateShown.set(null);
}

type CaretRect = { x: number; y: number; height: number };

function createCaretState(initial: CaretRect) {
  const focused = signal(false);
  const selection = signal({ start: 0, end: 0 });
  const composing = signal(false);
  const rect = signal(initial);
  const on = signal(true);
  const tick = signal(0);
  const bump = () => {
    on.set(true);
    tick.update((n) => n + 1);
  };
  const place = (bounds: {
    origin: { x: number; y: number };
    size: { height: number };
  }) => {
    const height = bounds.size.height;
    if (height <= 0) return;
    rect.set({ x: bounds.origin.x, y: bounds.origin.y, height });
    bump();
  };
  const active = () => {
    const range = selection();
    return (
      focused() &&
      (windows()[0]?.state()?.focused ?? true) &&
      range.start === range.end &&
      !composing()
    );
  };
  const focus = () => {
    focused.set(true);
    bump();
  };
  const blur = () => {
    focused.set(false);
    selection.set({ start: 0, end: 0 });
    composing.set(false);
  };
  const reset = () => {
    selection.set({ start: 0, end: 0 });
    composing.set(false);
    rect.set(initial);
    bump();
  };
  return {
    focused,
    selection,
    composing,
    rect,
    on,
    tick,
    bump,
    place,
    active,
    focus,
    blur,
    reset,
  };
}

const draft = createLinkedText();
const journalDraft = draft.text;
const draftField = createMentionField(draft);
const editField = createMentionField(editingJournal);
const journalDraftContentHeight = signal(composerLine());
const composerCaret = createCaretState({
  x: COMPOSER_PAD_X,
  y: COMPOSER_PAD_Y,
  height: composerLine(),
});
const editCaret = createCaretState({ x: 8, y: 4, height: composerLine() });
const journalScrollY = signal(0);
const arrivingId = signal<string | null>(null);
const focusedJournalId = signal<string | null>(null);
const highlightedJournalId = signal<string | null>(null);
let highlightTimer: ReturnType<typeof setTimeout> | undefined;

export function focusJournalEntry(id: string) {
  focusedJournalId.set(id);
  highlightedJournalId.set(id);
  if (highlightTimer) clearTimeout(highlightTimer);
  highlightTimer = setTimeout(() => {
    if (highlightedJournalId() === id) highlightedJournalId.set(null);
  }, 2600);
}
/**
 * The create the composer is waiting on. The field keeps its text until the
 * bridge confirms the write: a failed create must not eat what the person
 * wrote, and an entry that never reached the Engine must not show up as one.
 */
const pendingCreate = signal<{ requestId: string; text: string } | null>(null);
const createConfirmation = signal<{
  requestId: string | null;
  entryId: string;
  seq: number;
} | null>(null);
let confirmSeq = 0;
/// The last confirmation the composer answered; anything older is history.
let handledConfirm = 0;

/// The bridge stored the entry: the composer may clear now.
export function confirmJournalCreate(
  requestId: string | null,
  entryId: string,
) {
  confirmSeq += 1;
  createConfirmation.set({ requestId, entryId, seq: confirmSeq });
}

/// The write did not reach the Engine. The text stays in the field, and the
/// next Enter sends it again instead of waiting for a confirmation that is
/// never coming.
export function failJournalCreate() {
  pendingCreate.set(null);
}
/**
 * The recording compartment hands over to the message: the scope plays its
 * "done" clear, the block fades, and only then does the field close the gap.
 * A plain flag, not a signal, so the effect that drives this subscribes to
 * the recording state alone and a fast second take can cancel the exit.
 */
const scopeShown = signal(false);
/** 0 while recording, 0..1 through the exit. */
const scopeExit = signal(0);
const SCOPE_EXIT_MS = 320;
/** Share of the exit spent fading; the height closes in the rest. */
const SCOPE_FADE_SHARE = 0.7;
let scopeMounted = false;
let scopeExitStep: ReturnType<typeof setTimeout> | null = null;

function stopScopeExit() {
  if (scopeExitStep) {
    clearTimeout(scopeExitStep);
    scopeExitStep = null;
  }
}

function runScopeExit() {
  stopScopeExit();
  const started = Date.now();
  const step = () => {
    const progress = Math.min(1, (Date.now() - started) / SCOPE_EXIT_MS);
    scopeExit.set(progress);
    if (progress < 1) {
      scopeExitStep = setTimeout(step, 16);
      return;
    }
    scopeExitStep = null;
    scopeMounted = false;
    scopeShown.set(false);
    scopeExit.set(0);
  };
  step();
}

function scopeOpacity() {
  const progress = scopeExit();
  if (progress === 0) return 1;
  return Math.max(0, 1 - progress / SCOPE_FADE_SHARE);
}

function scopeHeight() {
  const progress = scopeExit();
  if (progress <= SCOPE_FADE_SHARE) return SCOPE_HEIGHT;
  const closing = (progress - SCOPE_FADE_SHARE) / (1 - SCOPE_FADE_SHARE);
  return SCOPE_HEIGHT * Math.max(0, 1 - closing);
}

/// How long a stored entry takes to land: the bubble's entrance, and the mark
/// that lets it play.
const ARRIVAL_MS = 280;

export function markJournalArriving(id: string) {
  arrivingId.set(id);
  if (arrivingTimer) clearTimeout(arrivingTimer);
  // The mark is dropped once the entrance has played: an id left in the signal
  // plays it again on the next render of that same entry.
  arrivingTimer = setTimeout(() => {
    arrivingTimer = null;
    if (arrivingId() === id) arrivingId.set(null);
  }, ARRIVAL_MS + 40);
}
let arrivingTimer: ReturnType<typeof setTimeout> | null = null;
let sendSeq = 0;
let composerRef: { focus: () => void; blur: () => void } | undefined;
let editFocus: { focus: () => void } | undefined;

function claimJournalComposer() {
  if (editingJournalId() || composerCaret.focused()) return;
  composerRef?.focus();
}

function animateComposer() {
  LayoutAnimation.configureNext({
    duration: 180,
    update: { type: "easeOut", duration: 180 },
  });
}

export function composerMaxHeight(windowHeight: number) {
  if (windowHeight <= 0) return COMPOSER_MAX_HEIGHT_FALLBACK;
  return Math.max(
    COMPOSER_COMPACT_HEIGHT,
    Math.round(windowHeight * COMPOSER_MAX_WINDOW_SHARE),
  );
}

function composerMaxContent() {
  return Math.max(
    composerLine(),
    composerMaxHeight(feedBox().height) - COMPOSER_PAD_Y * 2,
  );
}

function clampDraftHeight(height: number) {
  return Math.round(
    Math.max(composerLine(), Math.min(composerMaxContent(), height)),
  );
}

function composerContentHeight() {
  return Math.max(composerLine(), journalDraftContentHeight());
}

function composerInputHeight() {
  return composerContentHeight() + COMPOSER_PAD_Y * 2;
}

function composerViewportHeight() {
  return clampDraftHeight(composerContentHeight()) + COMPOSER_PAD_Y * 2;
}

function composerPillHeight() {
  return Math.max(
    COMPOSER_COMPACT_HEIGHT,
    Math.min(composerMaxHeight(feedBox().height), composerViewportHeight()),
  );
}

function composerMaxScroll() {
  return Math.max(0, composerInputHeight() - composerViewportHeight());
}

function composerBottomInset() {
  return (
    composerPillHeight() +
    (scopeShown() ? scopeHeight() : 0) +
    COMPOSER_BOTTOM_MARGIN +
    COMPOSER_FEED_GAP
  );
}

export function composerFadeEdges(
  content: number,
  viewport: number,
  scroll: number,
) {
  const max = Math.max(0, content - viewport);
  if (max <= 1) return { top: false, bottom: false };
  return { top: scroll > 1, bottom: scroll < max - 1 };
}

function composerFadeTop() {
  return composerFadeEdges(
    composerInputHeight(),
    composerViewportHeight(),
    journalScrollY(),
  ).top;
}

function composerFadeBottom() {
  return composerFadeEdges(
    composerInputHeight(),
    composerViewportHeight(),
    journalScrollY(),
  ).bottom;
}

function composerExpanded() {
  return journalDraftContentHeight() > composerLine() + 1;
}

export function composerCorners(expanded: boolean, scoped: boolean) {
  const outer = expanded
    ? COMPOSER_EXPANDED_RADIUS
    : scoped
      ? SCOPE_RADIUS
      : COMPOSER_RADIUS;
  const button = Math.min(
    Math.ceil(COMPOSER_SEND / 2),
    Math.max(8, outer - COMPOSER_BUTTON_INSET),
  );
  return { outer, button };
}

export function composerCaretBox(caret: CaretRect, ratio: number) {
  const dpr = Math.max(1, ratio);
  const snap = (value: number) => Math.round(value * dpr) / dpr;
  const width = Math.max(1 / dpr, snap(CARET_WIDTH));
  const height = snap(Math.min(caret.height, caretHeight()));
  const top = snap(caret.y + (caret.height - height) * 0.5);
  const left = Math.max(0, snap(caret.x - width * 0.5));
  return { left, top, width, height };
}

function EditorCaret(props: {
  caret: ReturnType<typeof createCaretState>;
  color: string;
}) {
  effect(() => {
    if (!props.caret.active()) {
      props.caret.on.set(false);
      return;
    }
    props.caret.tick();
    props.caret.on.set(true);
    let timer = setTimeout(function step() {
      props.caret.on.update((visible) => !visible);
      timer = setTimeout(step, CARET_BLINK_MS);
    }, CARET_BLINK_MS);
    return () => clearTimeout(timer);
  });
  const box = () => composerCaretBox(props.caret.rect(), pixelRatio());
  return (
    <View
      class="absolute"
      style={{
        pointerEvents: "none",
        left: box().left,
        top: box().top,
        width: box().width,
        height: box().height,
        backgroundColor: props.color,
        opacity: props.caret.active() && props.caret.on() ? 1 : 0,
        zIndex: 1,
      }}
    />
  );
}

function animateSend() {
  LayoutAnimation.configureNext({
    duration: 280,
    create: { type: "easeOut", property: "opacity", duration: 220 },
    update: { type: "easeOut", duration: 180 },
    delete: { type: "easeOut", property: "opacity", duration: 160 },
  });
}

function nextEntryId() {
  sendSeq += 1;
  return `local-${Date.now()}-${sendSeq}`;
}

/** 0:42, the way a voice message shows its length. */
export function formatVoiceDuration(ms: number) {
  const total = Math.max(0, Math.round(ms / 1000));
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${minutes}:${seconds < 10 ? "0" : ""}${seconds}`;
}

const VOICE_BAR_MIN = 3;
const VOICE_BAR_MAX = 20;

/**
 * One recorded bar's height. Peaks arrive on the recorder's decibel scale
 * (0..100), and the 0.55 curve lifts ordinary speech past the floor: a quiet
 * word at 20 still draws half the range.
 */
export function voiceBarHeight(peak: number) {
  const level = Math.pow(Math.max(0, Math.min(100, peak)) / 100, 0.55);
  return VOICE_BAR_MIN + Math.round(level * (VOICE_BAR_MAX - VOICE_BAR_MIN));
}

function VoiceBubble(props: {
  entry: JournalEntry;
  playing: boolean;
  colors: ThemeColors;
  onPlay(entry: JournalEntry): void;
}) {
  const voice = props.entry.voice!;
  return (
    <View class="flex-row items-center" style={{ gap: 10, height: 26 }}>
      <View
        onPress={() => props.onPlay(props.entry)}
        role="button"
        accessibilityLabel={
          props.playing
            ? "Остановить голосовую запись"
            : "Прослушать голосовую запись"
        }
        accessibilityState={{ selected: props.playing }}
        class="shrink-0 items-center justify-center rounded-full"
        hoverStyle={{ opacity: 0.8 }}
        activeStyle={{ opacity: 0.6 }}
        style={{
          width: 24,
          height: 24,
          backgroundColor: colorAlpha("#ffffff", 0.24),
          cursor: "pointer",
        }}
      >
        <Text class="text-[13px]" style={{ color: "#ffffff" }}>
          {props.playing ? "■" : "▶"}
        </Text>
      </View>
      <View
        class="flex-row items-center"
        style={{ gap: 2, height: VOICE_BAR_MAX }}
      >
        <Each of={voice.peaks}>
          {(peak) => (
            <View
              style={{
                width: 2,
                borderRadius: 1,
                backgroundColor: colorAlpha("#ffffff", 0.78),
                height: voiceBarHeight(peak()),
              }}
            />
          )}
        </Each>
      </View>
      <Text
        class="text-[14px]"
        style={{
          color: colorAlpha("#ffffff", 0.82),
          fontVariant: "tabular-nums",
        }}
      >
        {formatVoiceDuration(voice.durationMs)}
      </Text>
    </View>
  );
}

function JournalBubble(props: {
  entry: JournalEntry;
  arriving: boolean;
  highlighted: boolean;
  colors: ThemeColors;
  dark: boolean;
  playing: boolean;
  onPlay(entry: JournalEntry): void;
  onUpdate(id: string, text: string, version?: string): void;
  onDelete(id: string, version?: string): void;
  onRetrySave(id: string): void;
  onOpenNote(id: string): void;
  onLayout?: (y: number, height: number) => void;
}) {
  const sendMotion = props.arriving
    ? createMotion({
        enter: {
          keyframes: [
            { opacity: 0, translateY: 40, scale: 0.96 },
            { opacity: 1, translateY: 0, scale: 1 },
          ],
          duration: ARRIVAL_MS,
          easing: Easing.bezier(0.16, 1, 0.3, 1),
        },
      })
    : null;
  const bubbleBg = () => props.colors.accent;
  const bubbleInk = () => accentMark(bubbleBg());
  const openEntryMenu = (event: { pagePosition: { x: number; y: number } }) => {
    if (editingJournalId() === props.entry.id) return;
    if (props.entry.unsaved) {
      popupNativeMenu(
        unsavedMenu(props.entry.id, props.onRetrySave, props.onDelete),
        event.pagePosition,
      );
      return;
    }
    // The list may be read again under the open menu: "delete" is about the
    // entry the menu was opened on.
    const version = props.entry.version;
    popupNativeMenu(
      [
        {
          label: "Копировать",
          icon: "copy",
          onSelect: () =>
            void Clipboard.writeText(journalWords(props.entry.text)),
        },
        {
          label: "Изменить",
          icon: "edit",
          onSelect: () => {
            if (
              openJournalEditor(
                props.entry.id,
                props.entry.text,
                props.entry.version,
              )
            )
              return;
            // Unstored text holds the editor: bring the person back to it.
            focusJournalEntry(editingJournalId()!);
            editFocus?.focus();
          },
        },
        null,
        {
          label: "Удалить",
          icon: "trash",
          destructive: true,
          onSelect: () => props.onDelete(props.entry.id, version),
        },
      ],
      event.pagePosition,
    );
  };
  return (
    <View
      onLayout={(e) =>
        props.onLayout?.(e.bounds.origin.y, e.bounds.size.height)
      }
      onMouseEnter={() => showJournalDate(props.entry.id)}
      onMouseLeave={() => hideJournalDate(props.entry.id)}
      class="mb-1 w-full flex-row items-center justify-end"
      style={{
        backgroundColor: props.highlighted
          ? colorAlpha(props.colors.accent, props.dark ? 0.18 : 0.14)
          : "transparent",
        borderRadius: 12,
      }}
    >
      {journalDateShown() === props.entry.id && (
        <Text
          class="mr-2 text-[13px]"
          style={{ color: props.colors.muted, pointerEvents: "none" }}
        >
          {formatJournalStamp(props.entry.createdAt)}
        </Text>
      )}
      {props.entry.unsaved && (
        <UnsavedNotice
          colors={props.colors}
          onRetry={() => props.onRetrySave(props.entry.id)}
        />
      )}
      <View
        onContextMenu={openEntryMenu}
        class="max-w-[75%] px-3 py-2"
        style={{
          backgroundColor:
            editingJournalId() === props.entry.id
              ? props.colors.card
              : bubbleBg(),
          borderRadius: BUBBLE_RADIUS,
          transformOrigin: "bottom right",
          ...(sendMotion?.style ?? {}),
        }}
      >
        {editingJournalId() === props.entry.id ? (
          <View>
            <View
              class="relative w-full overflow-hidden rounded-lg"
              style={{ backgroundColor: props.colors.background }}
            >
              <JournalPlates
                linked={editingJournal}
                accent={props.colors.accent}
                fontSize={composerFont()}
                lineHeight={composerLine()}
                padding={{ left: 8, right: 8, y: 4 }}
              />
              <Input
                ref={(node) => {
                  editFocus = node;
                  editField.bind(node);
                }}
                autoFocus
                value={editingJournal.text()}
                onChange={(e) => {
                  editField.changed(e.value);
                  editCaret.bump();
                }}
                onCaretMove={(event) => {
                  editCaret.place(event.bounds);
                  editField.caretMoved(event.pageBounds);
                }}
                onSelectionChange={(range) => editCaret.selection.set(range)}
                onCompositionChange={(event) =>
                  editCaret.composing.set(event.composing)
                }
                onFocus={editCaret.focus}
                onBlur={editCaret.blur}
                multiline={true}
                submitBehavior="newline"
                caret={false}
                accessibilityLabel="Текст записи"
                class="min-h-[56px] w-full rounded-lg px-2 py-1 text-[16px]"
                style={{
                  fontSize: composerFont(),
                  lineHeight: composerLine(),
                  color: props.colors.foreground,
                  backgroundColor: "transparent",
                  selectionColor: props.colors.accent,
                }}
              />
              <EditorCaret caret={editCaret} color={props.colors.accent} />
            </View>
            <View class="mt-2 flex-row justify-end" style={{ gap: 8 }}>
              <GhostButton
                label="Отмена"
                colors={props.colors}
                dark={props.dark}
                onPress={() => editingJournalId.set(null)}
              />
              <SolidButton
                label="Сохранить"
                background={props.colors.accent}
                foreground={props.colors.background}
                onPress={() =>
                  props.onUpdate(
                    props.entry.id,
                    editingJournal.raw(),
                    editedJournalVersion(),
                  )
                }
              />
            </View>
          </View>
        ) : props.entry.voice ? (
          <VoiceBubble
            entry={props.entry}
            playing={props.playing}
            colors={props.colors}
            onPlay={props.onPlay}
          />
        ) : (
          <Text
            onContextMenu={openEntryMenu}
            class="select-text text-[16px] leading-5"
            style={{
              color: bubbleInk(),
              fontSize: composerFont(),
              lineHeight: composerLine(),
              fontWeight: 500,
              selectionColor: bubbleInk(),
            }}
          >
            <JournalText
              text={props.entry.text}
              ink={bubbleInk()}
              size={composerFont()}
              onOpenNote={props.onOpenNote}
            />
          </Text>
        )}
      </View>
    </View>
  );
}

export function JournalPage(props: {
  entries: () => readonly JournalEntry[];
  colors: ThemeColors;
  /// The Engine's own Russian text while the journal cannot be read or written.
  error: () => string | null;
  onRetry: () => void;
  onCreate(text: string, id: string): void;
  onUpdate(id: string, text: string, version?: string): void;
  onDelete(id: string, version?: string): void;
  onRetrySave(id: string): void;
  onOpenNote(id: string): void;
  recording: () => boolean;
  level: () => number;
  elapsed: () => number;
  playing: () => string | null;
  /// Why the last take never became a clip, in the composer's own words.
  voiceError: () => string | null;
  onStartRecording(): void;
  onStopRecording(): void;
  onPlayVoice(entry: JournalEntry): void;
  titlebarInset: number;
  dark: boolean;
}) {
  let feedRef:
    | {
        scrollTo: (options: { y?: number; animated?: boolean }) => void;
        scrollToEnd: (options?: { animated?: boolean }) => void;
      }
    | undefined;
  let composerScrollRef:
    | { scrollTo: (options: { y?: number; animated?: boolean }) => void }
    | undefined;
  /// Room above the first day's date, over the window's own inset.
  const feedTopInset = () =>
    Math.max(
      props.titlebarInset + FEED_PAD,
      feedBox().height * FEED_TOP_PAD_SHARE,
    );
  const revealComposer = (caret: { y: number; height: number }) => {
    const viewport = composerViewportHeight();
    const max = composerMaxScroll();
    const top = Math.max(0, caret.y - COMPOSER_PAD_Y);
    const bottom =
      caret.y + Math.max(caret.height, composerLine()) + COMPOSER_PAD_Y;
    let next = journalScrollY();
    if (top < next) next = top;
    else if (bottom > next + viewport) next = bottom - viewport;
    next = Math.max(0, Math.min(max, next));
    if (Math.abs(next - journalScrollY()) <= 1) return;
    journalScrollY.set(next);
    composerScrollRef?.scrollTo({ y: next, animated: false });
  };
  effect(() => {
    const max = composerMaxScroll();
    if (journalScrollY() > max) {
      journalScrollY.set(max);
      composerScrollRef?.scrollTo({ y: max, animated: false });
    }
  });
  const groups = () => buildJournalDays(props.entries());
  const groupTops = new Map<string, number>();
  const entryBoxes = new Map<
    string,
    { groupKey: string; y: number; height: number }
  >();
  const scrollToFocused = () => {
    const id = focusedJournalId();
    if (!id || !feedRef) return false;
    const box = entryBoxes.get(id);
    if (!box) return false;
    const groupTop = groupTops.get(box.groupKey);
    if (groupTop === undefined) return false;
    const viewH = feedBox().height;
    const targetY = Math.max(
      0,
      groupTop + box.y - Math.max(0, (viewH - box.height) * 0.42),
    );
    feedRef.scrollTo({ y: targetY, animated: feedOpened });
    feedOpened = true;
    focusedJournalId.set(null);
    return true;
  };
  // The first scroll to the end is the page opening: it lands instantly so
  // the feed does not glide into place; later ones (a new entry arriving)
  // keep the glide. When a search jump targets a specific entry, scroll there
  // instead of jumping to the bottom.
  let feedOpened = false;
  effect(() => {
    const entries = props.entries();
    const target = focusedJournalId();
    if (!entries.length) return;
    if (target) {
      queueMicrotask(() => {
        scrollToFocused();
      });
      return;
    }
    const opening = !feedOpened;
    feedOpened = true;
    if (opening) openingScroll = true;
    queueMicrotask(() => feedRef?.scrollToEnd({ animated: !opening }));
  });
  // The page takes its size over a few layouts: until the reader moves it, the
  // opening scroll is repeated after each, or the newest entry stays under the
  // composer.
  let openingScroll = false;
  let feedScrollY = 0;
  const settleOpening = () => {
    if (openingScroll && !focusedJournalId())
      feedRef?.scrollToEnd({ animated: false });
  };
  // An entry removed elsewhere takes its editor with it: what was typed there
  // moves to the composer instead of going down with the bubble.
  effect(() => {
    const id = editingJournalId();
    if (!id || props.entries().some((entry) => entry.id === id)) return;
    const typed = editingJournal.raw();
    const written = draft.raw();
    draft.set(written ? `${written}\n${typed}` : typed);
    editingJournalId.set(null);
  });
  let prevEditing = editingJournalId();
  effect(() => {
    const editing = editingJournalId();
    if (editing === prevEditing) return;
    prevEditing = editing;
    queueMicrotask(() => {
      if (editing) editFocus?.focus();
      else composerRef?.focus();
    });
  });
  effect(() => () => {
    composerCaret.blur();
    editCaret.blur();
  });
  effect(() => {
    const recording = props.recording();
    if (recording) {
      stopScopeExit();
      scopeMounted = true;
      scopeExit.set(0);
      scopeShown.set(true);
      return;
    }
    if (!scopeMounted) return;
    runScopeExit();
  });

  /// Clears the field once the write is confirmed: the text stays in it until
  /// then, so Enter with a dead Engine costs nothing.
  const clearComposer = () => {
    draft.set("");
    journalDraftContentHeight.set(composerLine());
    journalScrollY.set(0);
    composerScrollRef?.scrollTo({ y: 0, animated: false });
    composerCaret.reset();
    composerRef?.focus();
  };

  effect(() => {
    const done = createConfirmation();
    // Each confirmation is answered once: a stale one — the answer to a create
    // that ended before this one started — must not touch a newer draft.
    if (!done || done.seq <= handledConfirm) return;
    handledConfirm = done.seq;
    const pending = pendingCreate();
    if (!pending) return;
    if (done.requestId && done.requestId !== pending.requestId) return;
    pendingCreate.set(null);
    // Typed again while the write was on its way: that text is newer than the
    // one the Engine stored, and clearing would erase it.
    if (draft.raw().trim() !== pending.text) return;
    clearComposer();
  });

  const send = () => {
    const value = draft.raw().trim();
    if (!value) return;
    // The button and the field's own submit can both fire for one press, and a
    // second write of the same text would store it twice: one is in flight.
    if (pendingCreate()?.text === value) return;
    const id = nextEntryId();
    animateSend();
    pendingCreate.set({ requestId: id, text: value });
    props.onCreate(value, id);
  };

  return (
    <View class="min-h-0 flex-1 overflow-hidden">
      <View class="relative min-h-0 flex-1 flex-col items-center">
        <EngineBanner
          message={props.error}
          onRetry={props.onRetry}
          colors={props.colors}
          retryLabel="Повторить загрузку дневника"
        />
        <View class="relative min-h-0 w-full flex-1">
          <Scroll
            ref={(node) => {
              feedRef = node;
            }}
            onLayout={(e) => {
              const width = e.bounds.size.width;
              const height = e.bounds.size.height;
              const prev = feedBox();
              if (prev.width !== width || prev.height !== height) {
                feedBox.set({ width, height });
              }
              settleOpening();
            }}
            onScroll={(e) => {
              const y = e.offset.y;
              const below = e.contentSize.height - y - e.size.height;
              if (y < feedScrollY && below > 1) openingScroll = false;
              feedScrollY = y;
            }}
            contentStyle={{ flexGrow: 1 }}
            // No scroll bar: the journal is read from its own top, and a thumb
            // over the card's edge is one mark too many (`ui/kit.tsx`
            // `PageScroll` says the same for the settings pages). The wheel,
            // the keys and the trackpad still scroll it.
            scrollbar={false}
            testID="journal-feed"
            class="min-h-0 w-full flex-1"
            fadingEdgeLength={FEED_FADE}
          >
            <View
              onMouseLeave={leaveJournalDates}
              onLayout={settleOpening}
              class="mx-auto justify-end"
              style={{
                width: threadSpan(),
                // The inset is taken out of the floor: padding adds to it, and a
                // feed that is exactly one viewport tall must not scroll.
                minHeight: Math.max(0, feedBox().height - feedTopInset()),
                // Without it the first day's date sits on the card's edge.
                paddingTop: feedTopInset(),
                paddingBottom: composerBottomInset(),
                paddingLeft: FEED_PAD,
                paddingRight: FEED_PAD,
              }}
            >
              <Each
                of={groups()}
                key={((group: { key: string }) => group.key) as any}
              >
                {(group) => (
                  <View
                    class="mb-4"
                    onLayout={(e) => {
                      groupTops.set(group().key, e.bounds.origin.y);
                      if (focusedJournalId()) scrollToFocused();
                    }}
                  >
                    <Text
                      class="mb-3 text-center text-[14px]"
                      style={{ color: props.colors.muted }}
                    >
                      {formatJournalDay(group())}
                    </Text>
                    <Each
                      of={group().entries}
                      key={((entry: JournalEntry) => entry.id) as any}
                    >
                      {(entry) => (
                        <JournalBubble
                          entry={entry()}
                          arriving={arrivingId() === entry().id}
                          highlighted={highlightedJournalId() === entry().id}
                          colors={props.colors}
                          dark={props.dark}
                          playing={props.playing() === entry().id}
                          onPlay={props.onPlayVoice}
                          onUpdate={props.onUpdate}
                          onDelete={props.onDelete}
                          onRetrySave={props.onRetrySave}
                          onOpenNote={props.onOpenNote}
                          onLayout={(y, height) => {
                            entryBoxes.set(entry().id, {
                              groupKey: group().key,
                              y,
                              height,
                            });
                            if (focusedJournalId() === entry().id) {
                              scrollToFocused();
                            }
                          }}
                        />
                      )}
                    </Each>
                  </View>
                )}
              </Each>
              {groups().length === 0 && !props.error() && (
                <View class="flex-1 items-center justify-center py-12">
                  <Text
                    class="text-[15px]"
                    style={{ color: props.colors.muted }}
                  >
                    Записей пока нет
                  </Text>
                </View>
              )}
            </View>
          </Scroll>
        </View>
        <View
          class="absolute left-0 right-0 bottom-0 items-center"
          style={{
            paddingBottom: COMPOSER_BOTTOM_MARGIN,
            pointerEvents: "box-none",
          }}
        >
          <View
            class="mx-auto w-full"
            style={{
              maxWidth: THREAD_WIDTH,
              paddingLeft: FEED_PAD,
              paddingRight: FEED_PAD,
              pointerEvents: "box-none",
            }}
          >
            <View
              onPress={claimJournalComposer}
              class="w-full overflow-hidden"
              style={{
                borderRadius: composerCorners(composerExpanded(), scopeShown())
                  .outer,
                backgroundColor: props.colors.card,
              }}
            >
              {scopeShown() && (
                <View
                  class="relative w-full overflow-hidden"
                  style={{ height: scopeHeight(), opacity: scopeOpacity() }}
                >
                  <View class="absolute left-0 right-0 top-0 bottom-0">
                    <VoiceLine
                      level={props.level}
                      active={props.recording}
                      colors={props.colors}
                    />
                  </View>
                </View>
              )}
              {scopeShown() && (
                <View
                  class="w-full"
                  style={{
                    height: scopeHeight() > 0.5 ? 1 : 0,
                    backgroundColor: props.colors.border,
                  }}
                />
              )}
              {props.voiceError() && (
                <View
                  class="w-full"
                  style={{
                    paddingLeft: COMPOSER_PAD_X,
                    paddingRight: COMPOSER_PAD_X,
                    paddingTop: 8,
                  }}
                >
                  <Text class="text-[14px]" style={{ color: "#ff453a" }}>
                    {props.voiceError()}
                  </Text>
                </View>
              )}
              <View
                class="w-full flex-row"
                style={{
                  height: composerPillHeight(),
                  alignItems: composerExpanded() ? "flex-end" : "center",
                  backgroundColor: "transparent",
                }}
              >
                {!props.recording() && (
                  <View
                    class="relative min-w-0 flex-1 overflow-hidden"
                    style={{ height: composerViewportHeight() }}
                  >
                    <Scroll
                      ref={(node) => {
                        composerScrollRef = node;
                      }}
                      scrollbar={false}
                      onScroll={(event) =>
                        journalScrollY.set(
                          Math.max(
                            0,
                            Math.min(composerMaxScroll(), event.offset.y),
                          ),
                        )
                      }
                      class="w-full"
                      style={{ height: composerViewportHeight() }}
                    >
                      <View
                        class="relative w-full overflow-hidden"
                        style={{ height: composerInputHeight() }}
                      >
                        <JournalPlates
                          linked={draft}
                          accent={props.colors.accent}
                          fontSize={composerFont()}
                          lineHeight={composerLine()}
                          padding={{
                            left: COMPOSER_PAD_X,
                            right: 8,
                            y: COMPOSER_PAD_Y,
                          }}
                        />
                        <Input
                          ref={(node) => {
                            composerRef = node;
                            draftField.bind(node);
                          }}
                          autoFocus
                          value={journalDraft()}
                          onChange={(e) => {
                            draftField.changed(e.value);
                            composerCaret.bump();
                          }}
                          onContentSizeChange={({ size }) => {
                            const raw = Math.max(
                              composerLine(),
                              Math.round(size.height),
                            );
                            if (raw === journalDraftContentHeight()) return;
                            // Not animated, on purpose: a layout transition
                            // grows the field's own frame after its text, so
                            // the new line sits in a frame too short for it
                            // and the platform scrolls the text up to the
                            // caret and back — the jump a line break makes.
                            journalDraftContentHeight.set(raw);
                            revealComposer(composerCaret.rect());
                          }}
                          onCaretMove={(event) => {
                            composerCaret.place(event.bounds);
                            draftField.caretMoved(event.pageBounds);
                            revealComposer(composerCaret.rect());
                          }}
                          onSelectionChange={(range) =>
                            composerCaret.selection.set(range)
                          }
                          onCompositionChange={(event) =>
                            composerCaret.composing.set(event.composing)
                          }
                          onFocus={composerCaret.focus}
                          onBlur={composerCaret.blur}
                          onSubmit={send}
                          multiline={true}
                          submitBehavior="submit"
                          caret={false}
                          placeholder="Запись в дневник…"
                          accessibilityLabel="Новая запись в дневник"
                          class="min-w-0 w-full text-[16px]"
                          style={{
                            height: composerInputHeight(),
                            maxHeight: composerInputHeight(),
                            fontSize: composerFont(),
                            lineHeight: composerLine(),
                            paddingLeft: COMPOSER_PAD_X,
                            paddingRight: 8,
                            paddingTop: COMPOSER_PAD_Y,
                            paddingBottom: COMPOSER_PAD_Y,
                            placeholderColor: props.colors.muted,
                            selectionColor: props.colors.accent,
                            backgroundColor: "transparent",
                            color: props.colors.foreground,
                          }}
                        />
                        <EditorCaret
                          caret={composerCaret}
                          color={props.colors.accent}
                        />
                      </View>
                    </Scroll>
                    {composerFadeTop() && (
                      <View
                        class="absolute left-0 right-0 top-0"
                        style={{
                          pointerEvents: "none",
                          height: COMPOSER_FADE,
                          backgroundImage: `linear-gradient(to bottom, ${props.colors.card}, ${colorAlpha(props.colors.card, 0)})`,
                          zIndex: 2,
                        }}
                      />
                    )}
                    {composerFadeBottom() && (
                      <View
                        class="absolute left-0 right-0 bottom-0"
                        style={{
                          pointerEvents: "none",
                          height: COMPOSER_FADE,
                          backgroundImage: `linear-gradient(to bottom, ${colorAlpha(props.colors.card, 0)}, ${props.colors.card})`,
                          zIndex: 2,
                        }}
                      />
                    )}
                  </View>
                )}
                {props.recording() && (
                  <View
                    class="min-w-0 flex-1 flex-row items-center"
                    style={{ paddingLeft: COMPOSER_PAD_X, gap: 8 }}
                  >
                    <View
                      class="shrink-0 rounded-full"
                      style={{
                        width: 8,
                        height: 8,
                        backgroundColor: "#ff453a",
                      }}
                    />
                    <Text
                      class="text-[15px]"
                      style={{
                        color: props.colors.foreground,
                        fontVariant: "tabular-nums",
                      }}
                    >
                      {formatVoiceDuration(props.elapsed())}
                    </Text>
                  </View>
                )}
                {journalDraft().trim() ? (
                  <View
                    onPress={send}
                    role="button"
                    accessibilityLabel="Отправить запись"
                    class="shrink-0 items-center justify-center"
                    hoverStyle={{
                      opacity: journalDraft().trim() ? 0.85 : 0.35,
                    }}
                    activeStyle={{
                      opacity: journalDraft().trim() ? 0.7 : 0.35,
                    }}
                    style={{
                      width: COMPOSER_SEND,
                      height: COMPOSER_SEND,
                      borderRadius: composerCorners(
                        composerExpanded(),
                        scopeShown(),
                      ).button,
                      marginRight: COMPOSER_BUTTON_INSET,
                      marginBottom: composerExpanded()
                        ? COMPOSER_BUTTON_INSET
                        : 0,
                      backgroundColor: props.colors.accent,
                      opacity: journalDraft().trim() ? 1 : 0.35,
                      cursor: journalDraft().trim() ? "pointer" : "default",
                    }}
                  >
                    <Text
                      class="text-[16px] font-semibold"
                      style={{
                        color: accentMark(props.colors.accent),
                      }}
                    >
                      ↑
                    </Text>
                  </View>
                ) : props.recording() ? (
                  <View
                    onPress={() => {
                      animateComposer();
                      props.onStopRecording();
                    }}
                    role="button"
                    accessibilityLabel="Остановить запись"
                    accessibilityState={{ selected: true }}
                    class="shrink-0 items-center justify-center"
                    hoverStyle={{ opacity: 0.85 }}
                    activeStyle={{ opacity: 0.7 }}
                    style={{
                      width: COMPOSER_SEND,
                      height: COMPOSER_SEND,
                      borderRadius: composerCorners(
                        composerExpanded(),
                        scopeShown(),
                      ).button,
                      marginRight: COMPOSER_BUTTON_INSET,
                      marginBottom: composerExpanded()
                        ? COMPOSER_BUTTON_INSET
                        : 0,
                      backgroundColor: "#ff453a",
                      cursor: "pointer",
                    }}
                  >
                    <View
                      style={{
                        width: 10,
                        height: 10,
                        borderRadius: 2,
                        backgroundColor: "#ffffff",
                      }}
                    />
                  </View>
                ) : (
                  <View
                    onPress={() => {
                      animateComposer();
                      props.onStartRecording();
                    }}
                    role="button"
                    accessibilityLabel="Записать голос"
                    class="shrink-0 items-center justify-center"
                    hoverStyle={{ opacity: 0.85 }}
                    activeStyle={{ opacity: 0.7 }}
                    style={{
                      width: COMPOSER_SEND,
                      height: COMPOSER_SEND,
                      borderRadius: composerCorners(
                        composerExpanded(),
                        scopeShown(),
                      ).button,
                      marginRight: COMPOSER_BUTTON_INSET,
                      marginBottom: composerExpanded()
                        ? COMPOSER_BUTTON_INSET
                        : 0,
                      backgroundColor: props.colors.accent,
                      cursor: "pointer",
                    }}
                  >
                    <Glyph
                      name="mic"
                      size={17}
                      color={accentMark(props.colors.accent)}
                    />
                  </View>
                )}
              </View>
            </View>
          </View>
        </View>
        <JournalPicker colors={props.colors} />
      </View>
    </View>
  );
}
