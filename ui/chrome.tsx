import { LayoutAnimation, Storage, Text, View, platform, signal } from "nsh";
import { Popover } from "nsh/base";
import type { Point } from "nsh";
import { windows } from "nsh/desktop";
import type { TitleBarArea } from "nsh/desktop";
import { accentMark, type ThemeColors } from "./themes";
import { currentLayout } from "./interface-layout";
import { shortcuts } from "./app-shortcuts";
import { Glyph } from "./glyph";
import { Hint } from "./hint";
import type { GlyphName } from "./icons";
import { interfaceSize, navLine, navSize } from "./reading-size";
import { layoutGlide, tabsShown } from "./interface-layout";
import { CoversPage } from "./overlay";

/// One row of the burger's menu: a section header, a hairline, or an item
/// that reports its `action` to the app when pressed.
export type WindowMenuItem =
  | { type: "header"; label: string }
  | { type: "separator" }
  | { type: "submenu"; label: string; items: WindowMenuItem[] }
  | {
      type: "item";
      label: string;
      action: string;
      shortcut?: string;
      disabled?: boolean;
      checked?: boolean;
    };

/// The window bar is 48. The tab plate inside it is 32 tall; the icon tile is
/// 28 wide and 22 tall, so five pixels of the plate show above and below it.
export const TITLEBAR_HEIGHT = 48;
/// The content sits in a rounded card, the way the shell's other surfaces do:
/// a gap to the window's edges, a radius of its own, a hairline border.
export const CARD_GAP = 8;
export const CARD_RADIUS = 14;
/// Half the vertical shift of the bar's control line: the pad is added to
/// every control's top, so -6 raises the line 3pt — from 28pt to 25pt from
/// the window's top edge. That puts the controls on the traffic lights'
/// line (main.rs centres the lights at 25pt from the top too), the way the
/// Rex reference lines lights and toolbar icons up on one line.
export const TITLEBAR_TOP_PAD = -6;
/// The bar's width until a person drags its edge: what a window opens with.
/// The bar keeps its width whether it shows or not — hiding slides the page
/// over it — so nothing squeezes and the rows stay where the eye left them.
export const SIDEBAR_WIDTH = 240;
/// The edge a person drags moves the bar between these, and no further: below
/// the narrower one the page's names stop fitting, above the wider one the page
/// is left too little.
export const SIDEBAR_MIN_WIDTH = 200;
export const SIDEBAR_MAX_WIDTH = 420;
export const ROW_HEIGHT = 32;
// Sidebar rows follow the reference layout: 40pt tall, 10pt radius.
export const NAV_ROW_HEIGHT = 40;
const CONTROL_RADIUS = 6;
const ROW_RADIUS = 8;
const NAV_ROW_RADIUS = 10;
const CLUSTER_START_MACOS = 88;
/// Where the bar's own controls begin: a card gap in from the window's edge, so
/// the toggle clears the sheet's rounded corner when the sheet runs to the top.
const CLUSTER_START = 16;
/// The same air on the far side: the caption buttons stop a card gap short of
/// the sheet's right edge.
const TRAILING_INSET = 16;
/// Between the toggle and the trail beside it: one cluster, read at a glance.
const CLUSTER_GAP = 8;
/// The caption buttons are the toggle's own square, glyph 14: the plate that
/// lights under the pointer is the one the toggle draws, not a wider rectangle
/// that reads as a different kind of control.
const CAPTION_BUTTON_SIZE = 24;
/// The foot of the bar: the glyph sits a step above the row icons beside it, and
/// the plate around it is a target a hand finds without aiming — it shows only
/// on hover and when the screen it names is the one open.
/// How far past the narrowest width a hand must pull before the bar gives up and
/// hides, the way the toggle hides it: the width stops at its floor for a hand
/// that only meant to narrow it, and a hand that keeps pulling means to close it.
const SIDEBAR_COLLAPSE_BELOW = SIDEBAR_MIN_WIDTH - 50;

/// How far the bar's seam reaches into the bar: two points, so the edge a hand
/// aims at is not a hairline it can miss. `REACH` is how far past the page's own
/// left border it goes — the border is what a hand grabs, and a seam that stops
/// at it is a seam the page takes every press from.
const HAIR = 2;
const REACH = 3;
const FOOT_BUTTON_SIZE = 40;
const FOOT_GLYPH_SIZE = 20;
const TOGGLE_SIZE = 24;
/// Between the pages along the top: one cluster, read at a glance.
const PAGE_GAP = 4;

const closeHovered = signal(false);

/// A tab joining or leaving the bar: the strip is a row of chips, so the ones
/// beside it slide over and the new one grows into the space it takes.
export function animateTabs() {
  LayoutAnimation.configureNext({
    duration: 160,
    create: { type: "easeOut", duration: 160 },
    update: { type: "easeOut", duration: 160 },
    delete: { type: "easeIn", duration: 120 },
  });
}

// Zeron RESIZE: cubic-bezier(0, 0, 0.58, 1). The signal is the page's inset —
// how far the bar leaves it from the window's edge — as last painted, so a new
// toggle retargets from the screen, not from a clock that has already run ahead
// of the frame. Hiding is quicker than the old 200 ms; opening runs 1.5 times
// faster than hiding.
export const SIDEBAR_HIDE_MS = 150;
export const SIDEBAR_OPEN_MS = 100;
export const SIDEBAR_MOTION_MS = SIDEBAR_HIDE_MS;

/** How long a toggle runs: hiding is slower than opening by design. */
export function sidebarMotionMs(open: boolean) {
  return open ? SIDEBAR_OPEN_MS : SIDEBAR_HIDE_MS;
}

const sidebarWidth = signal(SIDEBAR_WIDTH);
/// The width the bar takes when it shows: the person's own, dragged by its
/// edge. The width above is the page's inset, which the toggle animates; this
/// one is where the bar rests, so a resize survives a hide and a show.
const sidebarRest = signal(SIDEBAR_WIDTH);
/// Where the person's width is kept: the app's own storage, as the reading
/// sizes are, so it outlasts a restart without an Engine write.
const SIDEBAR_WIDTH_KEY = "mundus.atlas.sidebar-width.v1";
let sidebarTween: {
  from: number;
  to: number;
  started: number;
  duration: number;
} | null = null;
let sidebarScheduled = false;

function clampedSidebarWidth(px: number) {
  if (!Number.isFinite(px)) return SIDEBAR_WIDTH;
  return Math.min(
    SIDEBAR_MAX_WIDTH,
    Math.max(SIDEBAR_MIN_WIDTH, Math.round(px)),
  );
}

/// The width the bar takes while it shows, and the edge it is drawn at.
export function sidebarRestingWidth() {
  return sidebarRest();
}

/// Follows the pointer on the edge: the bar's width and the page's inset move
/// together, and the tween a toggle may be running gives up to the hand.
export function resizeSidebar(px: number) {
  // A hide in flight keeps the page sliding over a bar that is leaving: a hand
  // on the edge then would pin the page inset behind a bar nobody can press.
  if (sidebarTween && sidebarTween.to === 0) return;
  const width = clampedSidebarWidth(px);
  sidebarTween = null;
  sidebarRest.set(width);
  sidebarWidth.set(width);
}

/// What the drag left: the setting, read again on the next start.
export function saveSidebarWidth() {
  void Storage.setItem(SIDEBAR_WIDTH_KEY, String(sidebarRest()));
}

void Storage.getItem(SIDEBAR_WIDTH_KEY).then((value) => {
  const px = Number(value);
  if (!value || !Number.isFinite(px)) return;
  const width = clampedSidebarWidth(px);
  sidebarRest.set(width);
  // The bar opens showing, so the page begins where the hand left it; a
  // toggle running meanwhile owns the inset, and keeps it.
  if (!sidebarTween) sidebarWidth.set(width);
});

function easeOut(t: number) {
  const x2 = 0.58;
  let u = t;
  for (let i = 0; i < 6; i++) {
    const x = 3 * (1 - u) * u * u * x2 + u * u * u;
    const slope = 6 * (1 - u) * u * x2 + 3 * u * u * (1 - x2);
    if (Math.abs(slope) < 1e-6) break;
    u = Math.min(1, Math.max(0, u - (x - t) / slope));
  }
  return 3 * (1 - u) * u * u + u * u * u;
}

export function sidebarWidthAt(
  from: number,
  to: number,
  elapsed: number,
  duration = SIDEBAR_MOTION_MS,
) {
  const t = duration <= 0 ? 1 : Math.min(1, Math.max(0, elapsed / duration));
  return from + (to - from) * easeOut(t);
}

export function sidebarFrame(now: number) {
  const tween = sidebarTween;
  if (!tween) return sidebarWidth();
  if (now - tween.started >= tween.duration) {
    sidebarTween = null;
    sidebarWidth.set(tween.to);
    return tween.to;
  }
  const value = sidebarWidthAt(
    tween.from,
    tween.to,
    now - tween.started,
    tween.duration,
  );
  sidebarWidth.set(value);
  return value;
}

function scheduleSidebar() {
  if (sidebarScheduled || !sidebarTween) return;
  sidebarScheduled = true;
  requestAnimationFrame(() => {
    sidebarScheduled = false;
    if (!sidebarTween) return;
    sidebarFrame(Date.now());
    scheduleSidebar();
  });
}

export function animateSidebar(open: boolean, now?: number) {
  const to = open ? sidebarRest() : 0;
  const from = sidebarWidth();
  if (from === to) {
    sidebarTween = null;
    return;
  }
  sidebarTween = {
    from,
    to,
    started: now ?? Date.now(),
    duration: sidebarMotionMs(open),
  };
  if (now === undefined) scheduleSidebar();
}

/// How far the page stands from the window's left edge: the bar's width while
/// it shows, nothing while the page covers it. Tabs along the top replace the
/// bar outright (as Rune's do), so that layout has none at any width.
export function sidebarInset() {
  return tabsShown() ? 0 : sidebarWidth();
}

/**
 * The seam between the bar and the page: a drag on it sets the bar's width and
 * the page follows, the way a pane's divider does. It covers the gap the page
 * keeps from the bar, and a hair on either side of it, so the place a hand
 * reaches for — the page's own left edge — is the place that answers; it draws
 * nothing, and the pointer alone says it is there (`col-resize`).
 *
 * It belongs beside the bar, not inside it: a drag is the view it started on,
 * and the bar's box is rebuilt whenever its width changes, which would leave
 * the hand holding a view that is gone. Nothing of its own changes with the
 * width but the `left` it keeps to.
 */
export function SidebarEdge(props: {
  dimmed: () => boolean;
  onCollapse: () => void;
  offset?: () => number;
}) {
  let grabbed = 0;
  // A drag that closed the bar: what is left of it is the hand still moving.
  let closed = false;
  return (
    <View
      role="adjustable"
      accessibilityLabel="Ширина боковой панели"
      class="absolute"
      style={{
        top: currentLayout() === "rail" ? TITLEBAR_HEIGHT : 0,
        bottom: currentLayout() === "rail" ? CARD_GAP : 0,
        left:
          currentLayout() === "rail"
            ? (props.offset?.() ?? 0) + sidebarInset() - 4
            : sidebarInset() - HAIR,
        // Over the sheet: the seam takes the presses on the sheet's own left
        // border (or the inner divider in rail mode), which is the edge a hand grabs.
        zIndex: 15,
        width: currentLayout() === "rail" ? 9 : CARD_GAP + HAIR + REACH,
        cursor: "col-resize",
        pointerEvents: sidebarInset() > 0 && !props.dimmed() ? "auto" : "none",
      }}
      onStartShouldSetResponder={(event) => {
        grabbed = sidebarRestingWidth() - event.pageX;
        closed = false;
        return true;
      }}
      onResponderMove={(event) => {
        if (closed) return;
        const width = event.pageX + grabbed;
        if (width < SIDEBAR_COLLAPSE_BELOW) {
          closed = true;
          props.onCollapse();
          return;
        }
        resizeSidebar(width);
      }}
      onResponderRelease={() => {
        if (!closed) saveSidebarWidth();
      }}
      onResponderTerminate={() => {
        if (!closed) saveSidebarWidth();
      }}
    />
  );
}

export function surfaceWash(dark: boolean, alpha = 0.05) {
  return dark ? `rgba(235,235,235,${alpha})` : `rgba(26,26,26,${alpha})`;
}

export function hoverWash(dark: boolean) {
  return surfaceWash(dark, dark ? 0.11 : 0.06);
}

/**
 * The window shell: the ground the page lies on, and the sidebar's fill. It is
 * the palette's own colour, not a mix worked out here: a ground derived from the
 * page kept the page's hue at full strength and read ginger against the
 * reference, whose sidebar is a desaturated brown.
 */
export function shellFill(colors: { sidebar: string }) {
  return colors.sidebar;
}

/**
 * A plate raised over the shell or the unified desktop card: the row being
 * read, a foot button that is lit. Taken from the surface it sits on so a
 * selected row reads clearly in both the outer sidebar and the rail desktop.
 */
export function raisedFill(
  colors: { sidebar: string; background?: string },
  dark: boolean,
  surface: "sidebar" | "background" = "sidebar",
) {
  const base =
    surface === "background" && colors.background
      ? colors.background
      : colors.sidebar;
  const step = surface === "background" ? (dark ? 0.06 : 0.04) : 0.03;
  return mixHex(base, dark ? "#ffffff" : "#000000", step);
}

/// Where a control of `size` starts: on the bar's own line, a card gap in from
/// the window's top edge — the same air the cluster keeps at the sides, so the
/// sheet's corner is framed by one margin rather than by two different ones.
/// Every control centres on that line, whatever its height.
export function titlebarControlTop(size: number) {
  return CLUSTER_START + (TOGGLE_SIZE - size) / 2 + TITLEBAR_TOP_PAD / 2;
}

/// The page's own top edge: right under the bar when tabs ride on top or in
/// the rail layout (where the desktop card starts below the title bar), and
/// the card's own gap from the window's edge in the other layouts.
export function pageTopInset() {
  return tabsShown() || currentLayout() === "rail" ? TITLEBAR_HEIGHT : CARD_GAP;
}

/// Whether an open note's own bar shares the window's band: the sheet runs up
/// to the window's top there, so the two bars are one line.
export function noteBarInWindowBand() {
  return !tabsShown() && currentLayout() !== "rail";
}

/// The air between that bar's last button and the sheet's right edge: the same
/// as `top` above it, so the button sits in its corner the way the traffic
/// lights sit in theirs, but clear of the window's own buttons where the two
/// share a line.
export function noteBarTrailing(top: number) {
  const caption = noteBarInWindowBand() ? captionRoom() : 0;
  return caption > TRAILING_INSET ? caption - CARD_GAP + CLUSTER_GAP : top;
}

/// Where the search button stands: the sidebar's far corner, and beside the
/// toggle when there is no sidebar.
function searchLeft(railOffset: number) {
  const os = hostOs();
  return Math.max(
    leadingClusterLeft(os, barLeft()) +
      (drawsWindowMenu(os) ? TOGGLE_SIZE + CLUSTER_GAP : 0) +
      TOGGLE_SIZE +
      CLUSTER_GAP,
    railOffset + sidebarInset() - TOGGLE_SIZE - CARD_GAP,
  );
}

/// The page's own arrows: as far from the sheet's left edge as the note's dots
/// are from its right one, and past the window's buttons without a sidebar.
export function pageNavLeft(railOffset: number) {
  const corner = titlebarControlTop(TOGGLE_SIZE) - CARD_GAP;
  return Math.max(
    searchLeft(railOffset) + TOGGLE_SIZE + CLUSTER_GAP,
    railOffset + sidebarInset() + CARD_GAP + corner,
  );
}

/// The strip a page that scrolls keeps free at its top, so that its rows never
/// pass under the arrows.
export function pageNavBand() {
  if (!noteBarInWindowBand()) return 0;
  return titlebarControlTop(TOGGLE_SIZE) + TOGGLE_SIZE - pageTopInset();
}

/// How much of the sheet's top left the arrows take where the sheet runs up to
/// the window's top; elsewhere they stand above it.
export function pageNavRoom() {
  if (!noteBarInWindowBand()) return 0;
  return pageNavLeft(0) + 2 * TOGGLE_SIZE - sidebarInset() - CARD_GAP;
}

/// What a tab stands for: a page, or one note beside the list it came from.
export type TabView = {
  key: string;
  route: string;
  /// A note's tab carries the note; a page's carries none.
  noteId?: string;
  label: string;
  active: boolean;
};

const TAB_HEIGHT = 32;
/// The icon's tile: 28 wide, 22 tall, with a 5 corner.
const TAB_TILE_WIDTH = 28;
const TAB_TILE_HEIGHT = 22;
/// The close button and the room kept for it, so a name never shifts when it
/// shows up.
const TAB_CLOSE_SIZE = 20;
const TAB_CLOSE_ROOM = 4 + TAB_CLOSE_SIZE + 4;
/// MonoCode's tab name: 14 pt.
/// A tab is this wide, its name or not: the strip reads as a row of equal
/// chips. It shrinks when the strip runs out of room — its name and then its
/// cross give way — and stops at the icon's plate: `TAB_ICON_ONLY`.
const TAB_WIDTH = 300;
/// The plate's own air on each side of the icon.
const TAB_TILE_PAD = (TAB_HEIGHT - TAB_TILE_HEIGHT) / 2;
/// The smallest chip there is: the icon with its plate and that air, nothing
/// else — no name and no room for the cross.
const TAB_ICON_ONLY = TAB_TILE_PAD + TAB_TILE_WIDTH + TAB_TILE_PAD;
/// Under this the name is gone anyway, so the chip drops it and the cross room
/// with it and becomes the plate itself.
const TAB_NAME_FITS = 96;

/// One width for every chip of the strip: `TAB_WIDTH` while they fit and the
/// icon's plate — `TAB_ICON_ONLY` — when they do not.
export function tabChipWidth(room: number, count: number) {
  if (!(room > 0) || count < 1) return TAB_WIDTH;
  const fit = Math.floor((room - TAB_GAP * (count - 1)) / count);
  return Math.max(TAB_ICON_ONLY, Math.min(TAB_WIDTH, fit));
}
/// How far the name fades out at the chip's right edge when it is longer than
/// the chip: the plate's own tone covers the cut.
const TAB_FADE = 22;
/// Between two tabs.
const TAB_GAP = 2;

/// The icon tile's own colors, one per page, before an appearance has a say.
/// Notes keep the blue, the journal the orange; the others are not the accent.
/// Deep tones, not signals: a tile is 28 by 22, so a pure red or orange reads
/// as an alarm next to the ink. The orange keeps its chroma as it darkens: an
/// orange that loses chroma goes brown, so the deep stop stays at a
/// full-saturation hue (#ff6800) and only the top of the face is lifted.
const TILE_JOURNAL = { top: "#ff8f3d", bottom: "#ff6800" };
const TILE_NOTES = { top: "#3f7fd6", bottom: "#1f4fa8" };
/// Wine, not a signal red: the tile's bottom is a deep burgundy.
const TILE_GAMES = { top: "#a02b3c", bottom: "#6b1224" };
/// Green for tasks: the check marks off, the colour reads as «done».
const TILE_TASKS = { top: "#2d9e5f", bottom: "#1a6b3d" };
/// Violet for trainings: energy and effort, distinct from the journal's orange.
const TILE_TRAININGS = { top: "#7b5cd6", bottom: "#4a2fa8" };
/// Settings and the developer page have no page colour of their own. The tile
/// is still the tasks' slate: a wash a step above the chip disappears, and the
/// bare glyph then reads as a smaller plate than the journal's.
const TILE_NEUTRAL = { top: "#565d69", bottom: "#333944" };

/// The page's own face, whatever the appearance: the hues above, one of them
/// per page. Not the accent, and not a token — it is what the page is.
function pageFace(route: string) {
  if (route === "journal") return TILE_JOURNAL;
  if (route === "notes") return TILE_NOTES;
  if (route === "games") return TILE_GAMES;
  if (route === "tasks") return TILE_TASKS;
  if (route === "trainings") return TILE_TRAININGS;
  return TILE_NEUTRAL;
}

/// A tile's face as the appearance being painted draws it, the way MonoCode
/// does: a lighter stop on top, the page colour deeper at the bottom, over a
/// white sheen. The hue is the page's; the tone is the palette's. The deep
/// stops the dark appearance draws land as three holes in a white page, so a
/// light one wears the same hue washed into its own card — that is the colour
/// that used to stay dark in light mode (ATL-82).
export function tabTileGradient(
  route: string,
  colors: ThemeColors,
  dark: boolean,
): { top: string; bottom: string } {
  const face = pageFace(route);
  if (dark) return face;
  return {
    top: mixHex(face.top, colors.card, 0.62),
    bottom: mixHex(face.bottom, colors.card, 0.5),
  };
}

/// The plate a chip is painted on: the bar's tone lifted a step — 4% of the
/// ink at rest, 10% on the page being read, 7% halfway under the pointer. The
/// palette is an argument rather than something a caller takes once: a tone
/// held in a body is the tone the body last ran with, and the files that draw
/// the bar change appearance under it.
export function tabChipPlate(
  colors: ThemeColors,
  state: { active: boolean; over: boolean },
) {
  return mixHex(
    shellFill(colors),
    colors.foreground,
    state.active ? 0.1 : state.over ? 0.07 : 0.04,
  );
}

/// A page's glyph, taken from what the page is: the journal is its calendar, a
/// note a sheet, the list a tick, games a pad, settings a gear.
function tabGlyph(route: string): GlyphName {
  if (route === "journal") return "journal";
  if (route === "games") return "gamepad";
  if (route === "settings") return "settings";
  if (route === "tasks") return "check";
  return "note";
}

/// The icon's plate: 28 by 22, the page's own colour under a white sheen, the
/// glyph inked to read on the face. One tile wherever a page shows its face —
/// the tab chips and the sidebar's page rows — so a page is recognisable by
/// its colour in both places. Every page wears the same tile: a page without a
/// colour of its own still gets it, in slate, so the glyph sits inside the
/// plate instead of standing in for it.
export function PageTile(props: {
  route: string;
  icon: GlyphName;
  colors: ThemeColors;
  dark: boolean;
  testID?: string;
}) {
  // Nothing taken from the palette is held in the body: the body runs once, so
  // a tone worked out here is the tone of the appearance it ran under. The
  // face and the glyph's ink are read where they are painted.
  const face = () => tabTileGradient(props.route, props.colors, props.dark);
  // The glyph's ink: white on the deep stops of the dark appearance — every
  // face, the journal's bright orange top stop included. accentMark would ink
  // that stop black (its luma passes the threshold), and a black glyph on the
  // orange tile reads as a hole. Once a light appearance washes the face into
  // its own card, the ink flips dark and accentMark decides it.
  const ink = () => (props.dark ? "#ffffff" : accentMark(face().top));
  const sheen = colorAlpha("#ffffff", 0.16);
  return (
    <View
      class="relative shrink-0"
      testID={props.testID}
      style={{ width: TAB_TILE_WIDTH, height: TAB_TILE_HEIGHT }}
    >
      <View
        class="absolute"
        style={{
          left: 0,
          right: 0,
          top: 1,
          height: TAB_TILE_HEIGHT,
          borderRadius: 5,
          backgroundColor: colorAlpha("#000000", props.dark ? 0.3 : 0.1),
        }}
      />
      <View
        class="absolute items-center justify-center overflow-hidden"
        style={{
          left: 0,
          top: 0,
          width: TAB_TILE_WIDTH,
          height: TAB_TILE_HEIGHT,
          borderRadius: 5,
          backgroundImage: `linear-gradient(180deg, ${face().top} 0%, ${face().bottom} 100%)`,
          borderWidth: 1,
          borderColor: colorAlpha("#ffffff", 0.14),
        }}
      >
        <View
          class="absolute"
          style={{
            left: 0,
            right: 0,
            top: 0,
            bottom: 0,
            borderRadius: 5,
            backgroundImage: `linear-gradient(180deg, ${sheen} 0%, ${colorAlpha("#ffffff", 0)} 100%)`,
            pointerEvents: "none",
          }}
        />
        {/* The glyph wears the ink that reads on the face. */}
        <Glyph name={props.icon} size={14} color={ink()} />
      </View>
    </View>
  );
}

/// One chip of the bar's row, the way MonoCode's title tabs are built: a flat
/// plate on the bar, a small gradient tile under the icon, and room for the
/// close button kept on every chip so nothing moves when it appears.
export function TabChip(props: {
  tab: TabView;
  colors: ThemeColors;
  dark: boolean;
  /// The chip's own width, worked out from the room the strip has.
  width: number;
  /// Too narrow for a name: the icon's plate and nothing else.
  compact: boolean;
  onSelect: () => void;
  onClose: () => void;
  /// The secondary button: the tab's own menu (rename, close, delete).
  onMenu?: (at: Point) => void;
}) {
  const over = signal(false);
  const closeOver = signal(false);
  // Nothing taken from the palette is held in the body: the body runs once, so
  // a tone worked out here is the tone of the appearance it ran under. The
  // plate is read where it is painted; the tile reads its own tones in
  // PageTile.
  const plate = () =>
    tabChipPlate(props.colors, { active: props.tab.active, over: over() });
  const ink = (t: number) =>
    mixHex(shellFill(props.colors), props.colors.foreground, t);
  return (
    <View
      onPress={props.onSelect}
      onContextMenu={(event) => props.onMenu?.(event.pagePosition)}
      sharedBounds={`tab-${props.tab.key}`}
      sharedTransition={layoutGlide}
      testID={`tab-${props.tab.key}`}
      role="button"
      accessibilityLabel={props.tab.label}
      accessibilityState={{ selected: props.tab.active }}
      onMouseEnter={() => over.set(true)}
      onMouseLeave={() => over.set(false)}
      desktop={{ windowDrag: false }}
      class="flex-row items-center"
      style={{
        height: TAB_HEIGHT,
        // One width for every chip, the same whether its name is long or not;
        // the strip works it out from the room it has.
        width: props.width,
        // The room the strip measured can be a frame behind the window: a chip
        // gives way rather than run over the list, and the plate is the end of
        // the line — 38, no name, no cross.
        minWidth: TAB_ICON_ONLY,
        flexShrink: 1,
        // As far from the tile as the tile is from the top and bottom.
        paddingLeft: TAB_TILE_PAD,
        // The close button's room is part of the chip, not something the label
        // makes when it appears. The plate alone needs none of it.
        paddingRight: props.compact ? TAB_TILE_PAD : TAB_CLOSE_ROOM,
        gap: props.compact ? 0 : 8,
        borderRadius: 6,
        backgroundColor: plate(),
        cursor: "pointer",
      }}
    >
      <PageTile
        route={props.tab.route}
        icon={tabGlyph(props.tab.route)}
        colors={props.colors}
        dark={props.dark}
      />
      {/* The name is confined to the room the tile and the close button
          leave: fixed, so a name never changes the chip, and clipped, so it
          never reaches under the cross. A chip that is only a plate gives the
          name no room at all: it stays there for the screen reader and for the
          tests, and takes no pixels. */}
      <View
        // One line that never wraps: a wrapped name puts its tail on a second
        // line the chip discards, so a word that did not fit vanished whole
        // instead of running under the fade. `whitespace-nowrap` reaches the
        // texts inside, and `overflow: hidden` does the cut at the chip's edge.
        class="relative whitespace-nowrap"
        style={{
          flexGrow: 1,
          flexShrink: 1,
          minWidth: 0,
          overflow: "hidden",
        }}
      >
        <Text
          style={{
            fontSize: interfaceSize(),
            lineHeight: 20,
            // No clamping and no ellipsis: the line is one line by nowrap, and
            // the container's edge is where it stops.
            fontWeight: props.tab.active ? 600 : 500,
            color: props.tab.active
              ? props.colors.foreground
              : props.colors.muted,
          }}
        >
          {props.tab.label}
        </Text>
        {/* A long name does not end in a hard cut or an ellipsis: the plate's
            own tone comes in from the room's right edge and hides it. Over a
            name that fits it is plate over plate, so it is not seen at all. */}
        <View
          class="absolute"
          style={{
            right: 0,
            top: 0,
            width: TAB_FADE,
            height: 20,
            // The fade dissolves into the plate — the same live tone the chip
            // is painted with, so the pointer cannot leave a dark block at the
            // end of a long name.
            backgroundImage: `linear-gradient(90deg, ${colorAlpha(plate(), 0)} 0%, ${plate()} 100%)`,
          }}
        />
      </View>
      {!props.compact && (
        <View
          onPress={() => props.onClose()}
          role="button"
          accessibilityLabel={`Закрыть ${props.tab.label}`}
          onMouseEnter={() => closeOver.set(true)}
          onMouseLeave={() => closeOver.set(false)}
          class="absolute items-center justify-center"
          hoverStyle={{ backgroundColor: ink(0.18) }}
          desktop={{ windowDrag: false }}
          style={{
            right: 4,
            top: (TAB_HEIGHT - TAB_CLOSE_SIZE) / 2,
            width: TAB_CLOSE_SIZE,
            height: TAB_CLOSE_SIZE,
            borderRadius: 6,
            // Out of the way until the tab is the one being read or the pointer
            // is on it — its room stays either way.
            opacity: props.tab.active || over() ? 1 : 0,
            cursor: "pointer",
          }}
        >
          <Glyph
            name="close"
            size={12}
            color={closeOver() ? props.colors.foreground : props.colors.muted}
          />
        </View>
      )}
    </View>
  );
}

function channel(hex: string, shift: number) {
  const h = hex.trim().replace("#", "");
  if (h.length !== 6) return null;
  const n = Number.parseInt(h, 16);
  if (Number.isNaN(n)) return null;
  return (n >> shift) & 255;
}

export function mixHex(from: string, to: string, t: number) {
  const fr = channel(from, 16);
  const fg = channel(from, 8);
  const fb = channel(from, 0);
  const tr = channel(to, 16);
  const tg = channel(to, 8);
  const tb = channel(to, 0);
  if (
    fr === null ||
    fg === null ||
    fb === null ||
    tr === null ||
    tg === null ||
    tb === null
  )
    return from;
  const mix = (a: number, b: number) =>
    Math.round(a + (b - a) * t)
      .toString(16)
      .padStart(2, "0");
  return `#${mix(fr, tr)}${mix(fg, tg)}${mix(fb, tb)}`;
}

export function colorAlpha(hex: string, alpha: number) {
  const r = channel(hex, 16);
  const g = channel(hex, 8);
  const b = channel(hex, 0);
  if (r === null || g === null || b === null) return hex;
  return `rgba(${r},${g},${b},${alpha})`;
}

export function navInk(
  _selected: boolean,
  _hot: boolean,
  colors: { foreground: string; muted: string },
) {
  return mixHex(colors.muted, colors.foreground, 0.4);
}

export function hostOs() {
  const name = platform.os;
  if (name === "macos") return "macos";
  if (name === "windows") return "windows";
  return name;
}

export function drawsCaptionButtons(os: string, reservedRight: number) {
  return (os === "windows" || os === "linux") && reservedRight === 0;
}

/// The burger is the window's menu where the platform gives the app no menu bar
/// of its own. macOS has one in the system's bar (`src/macos_menu.rs`): the
/// button there would be a second door to commands the person already has.
export function drawsWindowMenu(os: string) {
  return os !== "macos";
}

/// The rows of the burger's menu, drawn like the settings' dropdowns: a
/// header, a hairline, an item, or a submenu that opens beside its own row.
function WindowMenuRows(props: {
  items: WindowMenuItem[];
  colors: ThemeColors;
  dark: boolean;
  onAction: (action: string) => void;
  onCloseAll: () => void;
}) {
  const wash = hoverWash(props.dark);
  return (
    <View class="flex-col">
      {props.items.map((item) =>
        item.type === "header" ? (
          <Text
            class="px-2 pb-1 pt-1 text-[13px] font-medium"
            style={{ color: props.colors.muted }}
          >
            {item.label}
          </Text>
        ) : item.type === "separator" ? (
          <View
            class="mx-1 my-1"
            style={{ height: 1, backgroundColor: props.colors.border }}
          />
        ) : item.type === "submenu" ? (
          <WindowMenuSubmenu
            label={item.label}
            items={item.items}
            colors={props.colors}
            dark={props.dark}
            onAction={props.onAction}
            onCloseAll={props.onCloseAll}
          />
        ) : (
          <View
            onPress={() => {
              if (item.disabled) return;
              props.onCloseAll();
              props.onAction(item.action);
            }}
            role="menuitem"
            accessibilityLabel={item.label}
            accessibilityState={{
              disabled: !!item.disabled,
              checked: !!item.checked,
            }}
            class="flex-row items-center rounded-md px-2"
            hoverStyle={item.disabled ? undefined : { backgroundColor: wash }}
            style={{
              height: interfaceSize() + 15,
              opacity: item.disabled ? 0.45 : 1,
              cursor: item.disabled ? "default" : "pointer",
              gap: 8,
            }}
          >
            <Text
              class="flex-1"
              style={{
                color: props.colors.foreground,
                fontSize: interfaceSize(),
              }}
            >
              {item.label}
            </Text>
            {item.checked ? (
              <Glyph name="check" size={14} color={props.colors.foreground} />
            ) : item.shortcut ? (
              <Text class="text-[13px]" style={{ color: props.colors.muted }}>
                {item.shortcut}
              </Text>
            ) : null}
          </View>
        ),
      )}
    </View>
  );
}

/// A submenu of the burger's menu: its row opens the next level beside it, on
/// a press or on the pointer resting on the row, as the system's menus do.
function WindowMenuSubmenu(props: {
  label: string;
  items: WindowMenuItem[];
  colors: ThemeColors;
  dark: boolean;
  onAction: (action: string) => void;
  onCloseAll: () => void;
}) {
  const open = signal(false);
  const wash = hoverWash(props.dark);
  return (
    <Popover
      trigger={
        <View
          onMouseEnter={() => open.set(true)}
          role="menuitem"
          accessibilityLabel={props.label}
          class="flex-row items-center rounded-md px-2"
          hoverStyle={{ backgroundColor: wash }}
          style={{
            height: interfaceSize() + 15,
            gap: 8,
            cursor: "pointer",
          }}
        >
          <Text
            class="flex-1"
            style={{
              color: props.colors.foreground,
              fontSize: interfaceSize(),
            }}
          >
            {props.label}
          </Text>
          <Glyph name="arrowRight" size={11} color={props.colors.muted} />
        </View>
      }
      open={open()}
      onOpenChange={({ open: next }) => open.set(next)}
      placement="right"
      align="start"
      offset={-4}
      margin={8}
      popupClass="rounded-lg border p-1"
      popupStyle={{
        width: 220,
        backgroundColor: props.colors.card,
        borderColor: props.colors.border,
        boxShadow: props.dark
          ? "0 5px 14px rgba(0,0,0,0.42)"
          : "0 5px 14px rgba(0,0,0,0.14)",
      }}
    >
      <WindowMenuRows
        items={props.items}
        colors={props.colors}
        dark={props.dark}
        onAction={props.onAction}
        onCloseAll={() => {
          open.set(false);
          props.onCloseAll();
        }}
      />
    </Popover>
  );
}

export function TitlebarOverlay(props: {
  colors: ThemeColors;
  dark: boolean;
  /// An open note draws its own bar on this line: the window's drag area stops
  /// at the sheet's edge, or it would take the presses meant for that bar.
  noteBar?: boolean;
  showAddGame?: boolean;
  /// Benchmark checklist: no burger, no tabs.
  bare?: boolean;
  pageInset?: number;
  /// The page's own width: the row of tabs fits itself into it.
  pageWidth?: number;
  /// The pages the strip opens while the bar is gone.
  pages?: { id: string; label: string; devOnly?: boolean }[];
  /// The foot of the bar: the doors the sidebar keeps along its bottom edge.
  /// Along the top they stand at the window's right end, beside its own
  /// controls, as Rune's update button does.
  foot?: { id: string; label: string; icon: GlyphName; selected?: boolean }[];
  route?: string;
  icon?: (id: string) => GlyphName;
  onPage?: (id: string) => void;
  onFoot?: (id: string) => void;
  /// The page's tabs: what is open, in the order it was opened.
  tabs?: readonly TabView[];
  onSelectTab?: (key: string) => void;
  onCloseTab?: (key: string) => void;
  /// The secondary button over a tab: its menu, at that point of the window.
  onTabMenu?: (key: string, at: Point) => void;
  /// The burger at the bar's left end opens the window's own menu, drawn in
  /// the app like the settings' dropdowns.
  windowMenu?: WindowMenuItem[];
  onWindowMenuAction?: (action: string) => void;
  /// The sidebar's own toggle beside the burger; hidden where there is no
  /// sidebar (the tabs along the top).
  onToggleSidebar?: () => void;
  /// Whether the bar is open, as a signal accessor so the toggle's hint names
  /// what a press would do now.
  sidebarVisible?: () => boolean;
  /// Width of the left navigation rail when active, so the search button
  /// stays aligned with the sidebar's right edge.
  railOffset?: number;
  /// The search as one mini icon at the bar's top right, in the burger's row;
  /// hidden where the strip carries its own search (the tabs along the top).
  onSearch?: () => void;
  onAddGame?: () => void;
  onChrome: (command: string) => void;
}) {
  // NSH 0.7: an inline root (a host's window, not the app's own) has no
  // current window, so `titleBar()` throws there. Ask the app's window when
  // there is one and keep the bar's own layout when there is not: the host
  // puts its own controls where the system's would be.
  const controls: TitleBarArea = windows()[0]?.titleBar() ?? {
    height: 0,
    left: 0,
    right: 0,
  };
  const menuOpen = signal(false);
  const searchLabel = () =>
    currentLayout() === "palette" ? "Командная палитра" : "Поиск";
  const os = hostOs();
  const macos = os === "macos";
  const drawsMenu = drawsWindowMenu(os);
  // The burger's room in the cluster: the sidebar's toggle stands beside it
  // where it is drawn, and takes its place where it is not.
  const menuSlot = drawsMenu ? TOGGLE_SIZE + CLUSTER_GAP : 0;
  const drawCaptions = drawsCaptionButtons(os, controls.right);
  const captionWidth = drawCaptions ? CAPTION_BUTTON_SIZE * 3 : controls.right;
  const sidebarLeft = leadingClusterLeft(os, controls.left);
  const controlsRight = captionWidth + TRAILING_INSET;
  const addGameRight = controlsRight;
  const wash = hoverWash(props.dark);
  const barHeight = controls.height || TITLEBAR_HEIGHT;
  const dragLeft = macos ? Math.max(controls.left, 78) : 0;
  // The burger keeps its slot whatever the sidebar and the row of tabs do: a
  // control that read the page's edge would slide every time the bar hid, and
  // a switch between layouts must not move the button a hand aims at.
  /// The bar's empty middle: past the tabs, short of the foot and the window's
  /// own buttons. Without a strip the whole bar drags the window.
  const stripRoom = () =>
    tabsShown() && props.pages && props.pages.length > 0
      ? tabStripRoom(
          props.pageInset,
          props.pageWidth,
          props.pages.length,
          props.tabs?.length ?? 0,
          props.foot?.length ?? 0,
        )
      : null;
  return (
    <View
      class="absolute left-0 right-0 top-0"
      style={{ height: barHeight }}
      desktop={{ windowDrag: true }}
    >
      {/* The row of pages and tabs rides under the sheet: it is drawn here,
          before the sheet, and the sheet is what moves over it as layouts
          switch. A tab travelling between the bar and the list beside the page
          therefore goes behind the sheet, never across it. */}
      {!props.bare && props.pages && props.pages.length > 0 && (
        <TitlebarTabs
          colors={props.colors}
          dark={props.dark}
          pages={props.pages}
          foot={props.foot}
          route={props.route ?? ""}
          icon={props.icon ?? (() => "note")}
          onPage={(id) => props.onPage?.(id)}
          onFoot={(id) => props.onFoot?.(id)}
          pageInset={props.pageInset}
          pageWidth={props.pageWidth}
          tabs={props.tabs}
          onSelectTab={props.onSelectTab}
          onCloseTab={props.onCloseTab}
          onTabMenu={props.onTabMenu}
        />
      )}
      {!props.bare && (
        <View
          style={{
            // The bar's own band, lifted over the sheet: its controls answer
            // presses where the sheet runs to the window's top, and the drag
            // area stays the strip it always was, not the whole window.
            position: "fixed",
            zIndex: 25,
            left: 0,
            right: 0,
            top: 0,
            height: barHeight,
            pointerEvents: "box-none",
          }}
        >
          <View
            onPressDown={(event) =>
              props.onChrome(
                (event?.clickCount ?? 1) >= 2
                  ? "window.titlebar-double-click"
                  : "window.drag",
              )
            }
            class="absolute top-0 bottom-0"
            // Clear of the row of tabs and of the foot at the window's right
            // end: a drag area over either would take the presses meant for
            // them. What is left is the empty middle of the bar.
            style={{
              left: stripRoom() ? stripRoom()!.end + TAB_GAP : dragLeft,
              right: stripRoom() ? stripRoom()!.inset : 0,
              ...(props.noteBar && noteBarInWindowBand()
                ? {
                    right: undefined,
                    width: Math.max(0, (props.pageInset ?? 0) - dragLeft),
                  }
                : {}),
            }}
          />
          {drawsMenu && (
            <Popover
              trigger={
                <View
                  role="button"
                  accessibilityLabel="Меню"
                  class="absolute items-center justify-center"
                  desktop={{ windowDrag: false }}
                  hoverStyle={{ backgroundColor: wash }}
                  style={{
                    top: titlebarControlTop(TOGGLE_SIZE),
                    left: sidebarLeft,
                    width: TOGGLE_SIZE,
                    height: TOGGLE_SIZE,
                    borderRadius: TOGGLE_SIZE / 2,
                    cursor: "pointer",
                  }}
                >
                  <Glyph name="menu" size={16} color={props.colors.muted} />
                </View>
              }
              open={menuOpen()}
              onOpenChange={({ open }) => menuOpen.set(open)}
              placement="bottom"
              align="start"
              offset={4}
              margin={8}
              popupClass="rounded-lg border p-1"
              popupStyle={{
                width: 248,
                backgroundColor: props.colors.card,
                borderColor: props.colors.border,
                boxShadow: props.dark
                  ? "0 5px 14px rgba(0,0,0,0.42)"
                  : "0 5px 14px rgba(0,0,0,0.14)",
              }}
            >
              <CoversPage />
              <WindowMenuRows
                items={props.windowMenu ?? []}
                colors={props.colors}
                dark={props.dark}
                onAction={(action) => {
                  menuOpen.set(false);
                  props.onWindowMenuAction?.(action);
                }}
                onCloseAll={() => menuOpen.set(false)}
              />
            </Popover>
          )}
          {!tabsShown() && (
            <View
              onPress={props.onToggleSidebar}
              role="button"
              accessibilityLabel="Боковая панель"
              tooltip={
                <Hint
                  label={
                    props.sidebarVisible?.() === false
                      ? "Показать боковую панель"
                      : "Скрыть боковую панель"
                  }
                  combo={shortcuts().sidebar}
                  colors={props.colors}
                  placement="bottom"
                />
              }
              class="absolute items-center justify-center"
              desktop={{ windowDrag: false }}
              hoverStyle={{ backgroundColor: wash }}
              style={{
                top: titlebarControlTop(TOGGLE_SIZE),
                left: sidebarLeft + menuSlot,
                width: TOGGLE_SIZE,
                height: TOGGLE_SIZE,
                borderRadius: TOGGLE_SIZE / 2,
                cursor: "pointer",
              }}
            >
              <Glyph name="sidebar" size={16} color={props.colors.muted} />
            </View>
          )}
          {!tabsShown() && props.onSearch && (
            <View
              onPress={props.onSearch}
              role="button"
              accessibilityLabel={searchLabel()}
              tooltip={
                <Hint
                  label={searchLabel()}
                  combo={shortcuts().search}
                  colors={props.colors}
                  placement="bottom"
                />
              }
              class="absolute items-center justify-center"
              desktop={{ windowDrag: false }}
              hoverStyle={{ backgroundColor: wash }}
              style={{
                top: titlebarControlTop(TOGGLE_SIZE),
                // The bar's top right corner, tracking its edge: as the bar
                // closes the button rides that edge in and stops beside the
                // toggle, where it stays while the bar is hidden.
                left: searchLeft(props.railOffset ?? 0),
                width: TOGGLE_SIZE,
                height: TOGGLE_SIZE,
                borderRadius: TOGGLE_SIZE / 2,
                cursor: "pointer",
              }}
            >
              <Glyph
                name={currentLayout() === "palette" ? "command" : "search"}
                size={16}
                color={props.colors.muted}
              />
            </View>
          )}
          {props.showAddGame && (
            <View
              onPress={() => props.onAddGame?.()}
              role="button"
              accessibilityLabel="Добавить игру"
              class="absolute items-center justify-center"
              desktop={{ windowDrag: false }}
              hoverStyle={{ backgroundColor: wash }}
              style={{
                top: titlebarControlTop(28),
                right: addGameRight,
                width: 28,
                height: 28,
                borderRadius: CONTROL_RADIUS,
                cursor: "pointer",
              }}
            >
              <Glyph name="plus" size={16} color={props.colors.muted} />
            </View>
          )}
        </View>
      )}
      {drawCaptions && (
        <View
          class="right-0 flex-row"
          desktop={{ windowDrag: false }}
          style={{
            position: "fixed",
            zIndex: 40,
            top: titlebarControlTop(CAPTION_BUTTON_SIZE),
            height: CAPTION_BUTTON_SIZE,
            paddingRight: TRAILING_INSET,
          }}
        >
          <View
            onPress={() => props.onChrome("window.minimize")}
            role="button"
            accessibilityLabel="Свернуть окно"
            class="items-center justify-center"
            desktop={{ windowDrag: false }}
            hoverStyle={{ backgroundColor: wash }}
            style={{
              width: CAPTION_BUTTON_SIZE,
              height: CAPTION_BUTTON_SIZE,
              borderRadius: CONTROL_RADIUS,
              cursor: "pointer",
            }}
          >
            <Glyph name="windowMin" color={props.colors.muted} size={14} />
          </View>
          <View
            onPress={() => props.onChrome("window.zoom")}
            role="button"
            accessibilityLabel="Развернуть окно"
            class="items-center justify-center"
            desktop={{ windowDrag: false }}
            hoverStyle={{ backgroundColor: wash }}
            style={{
              width: CAPTION_BUTTON_SIZE,
              height: CAPTION_BUTTON_SIZE,
              borderRadius: CONTROL_RADIUS,
              cursor: "pointer",
            }}
          >
            <Glyph name="windowMax" color={props.colors.muted} size={14} />
          </View>
          <View
            onPress={() => props.onChrome("window.close")}
            onMouseEnter={() => closeHovered.set(true)}
            onMouseLeave={() => closeHovered.set(false)}
            role="button"
            accessibilityLabel="Закрыть окно"
            class="items-center justify-center"
            desktop={{ windowDrag: false }}
            hoverStyle={{ backgroundColor: "#e81123" }}
            style={{
              width: CAPTION_BUTTON_SIZE,
              height: CAPTION_BUTTON_SIZE,
              borderRadius: CONTROL_RADIUS,
              cursor: "pointer",
            }}
          >
            <Glyph
              name="windowClose"
              color={closeHovered() ? "#ffffff" : props.colors.muted}
              size={14}
            />
          </View>
        </View>
      )}
    </View>
  );
}

/// Where the bar's own controls begin: the system's inset on macOS, a card gap
/// in from the window's edge everywhere else.
export function leadingClusterLeft(os: string, controlsLeft: number) {
  return os === "macos"
    ? Math.max(controlsLeft, CLUSTER_START_MACOS)
    : Math.max(controlsLeft, CLUSTER_START);
}

/// Where the row of pages begins when the strip is up: past the burger's slot
/// on the platforms that draw it, and in the cluster's own place on the ones
/// that leave the window's menu to the system.
export function leadingPagesLeft(os: string, controlsLeft: number) {
  return (
    leadingClusterLeft(os, controlsLeft) +
    (drawsWindowMenu(os) ? TOGGLE_SIZE + CLUSTER_GAP : 0)
  );
}

/// The inset the system's own window frame takes at the bar's left end.
function barLeft() {
  return windows()[0]?.titleBar()?.left ?? 0;
}

/// How much of the bar's right end the window's own caption buttons keep.
function captionRoom() {
  const controls = windows()[0]?.titleBar();
  const right = controls?.right ?? 0;
  return (
    (drawsCaptionButtons(hostOs(), right) ? CAPTION_BUTTON_SIZE * 3 : right) +
    TRAILING_INSET
  );
}

/// The row of pages and tabs along the top: where its first chip stands, where
/// the row ends, and the width one chip gets. `pages` is how many page buttons
/// stand in front of the chips, and the bar keeps its drag clear of the row
/// this returns.
export function tabStripRoom(
  pageInset: number | undefined,
  pageWidth: number | undefined,
  pages: number,
  tabs: number,
  foot = 0,
) {
  const pagesWidth =
    pages > 0 ? pages * TOGGLE_SIZE + (pages - 1) * PAGE_GAP : 0;
  const left = Math.max(
    leadingPagesLeft(hostOs(), barLeft()) + pagesWidth + CARD_GAP,
    (pageInset ?? CARD_GAP) + CARD_GAP,
  );
  // A chip's room comes from the window's own size, not from a measured box: a
  // measurement is a frame behind the window.
  const windowWidth =
    windows()[0]?.state()?.contentBounds.size.width ??
    windows()[0]?.state()?.bounds.size.width ??
    0;
  const inset =
    captionRoom() +
    44 +
    (foot > 0 ? foot * TOGGLE_SIZE + (foot - 1) * PAGE_GAP + CARD_GAP : 0);
  const pageRight =
    pageWidth && pageWidth > 0
      ? (pageInset ?? CARD_GAP) + pageWidth
      : windowWidth;
  const chipWidth = tabChipWidth(Math.max(0, pageRight - left - inset), tabs);
  return {
    left,
    // What the row keeps clear at the window's right end: the caption buttons.
    inset,
    // Where the chips actually end: whatever has to stand clear of the row
    // reads this, and a window that cannot say its size still gets a right edge.
    end: left + (tabs > 0 ? tabs * chipWidth + (tabs - 1) * TAB_GAP : 0),
    chipWidth,
  };
}

/// The row of pages and tabs along the top, in the layout that has no sidebar.
/// It rides in the bar, and the bar is what the shell draws before the sheet
/// while the tabs are along the top: so a switch between layouts carries the
/// chips behind the sheet instead of across it. They come out of the sheet's
/// edge, never over what a person is reading.
export function TitlebarTabs(props: {
  colors: ThemeColors;
  dark: boolean;
  /// The pages the strip opens: what the sidebar would have listed.
  pages: { id: string; label: string; devOnly?: boolean }[];
  /// The bar's foot, at the window's right end while the strip is up.
  foot?: { id: string; label: string; icon: GlyphName; selected?: boolean }[];
  route: string;
  icon: (id: string) => GlyphName;
  onPage: (id: string) => void;
  onFoot?: (id: string) => void;
  pageInset?: number;
  /// The page's own width: the row of tabs fits itself into it.
  pageWidth?: number;
  tabs?: readonly TabView[];
  onSelectTab?: (key: string) => void;
  onCloseTab?: (key: string) => void;
  onTabMenu?: (key: string, at: Point) => void;
}) {
  const controls: TitleBarArea = windows()[0]?.titleBar() ?? {
    height: 0,
    left: 0,
    right: 0,
  };
  const barHeight = controls.height || TITLEBAR_HEIGHT;
  const wash = hoverWash(props.dark);
  const room = () =>
    tabStripRoom(
      props.pageInset,
      props.pageWidth,
      props.pages.length,
      props.tabs?.length ?? 0,
      props.foot?.length ?? 0,
    );
  const pagesLeft = () => leadingPagesLeft(hostOs(), barLeft());
  return (
    <View
      class="absolute left-0 right-0 top-0"
      style={{ height: barHeight, pointerEvents: "box-none" }}
    >
      <View
        class="absolute flex-row items-center"
        desktop={{ windowDrag: false }}
        style={{
          left: pagesLeft(),
          top: titlebarControlTop(TOGGLE_SIZE),
          height: TOGGLE_SIZE,
          gap: PAGE_GAP,
        }}
      >
        {props.pages.map((item) => (
          <View
            key={"page:" + item.id}
            sharedBounds={"page:" + item.id}
            sharedTransition={layoutGlide}
            onPress={() => props.onPage(item.id)}
            role="button"
            testID={"strip-page:" + item.id}
            accessibilityLabel={item.label}
            accessibilityState={{ selected: props.route === item.id }}
            class="items-center justify-center"
            hoverStyle={{ backgroundColor: wash }}
            style={{
              width: TOGGLE_SIZE,
              height: TOGGLE_SIZE,
              borderRadius: CONTROL_RADIUS,
              backgroundColor: props.route === item.id ? wash : "transparent",
              cursor: "pointer",
            }}
          >
            <Glyph
              name={props.icon(item.id)}
              size={14}
              color={
                props.route === item.id
                  ? props.colors.foreground
                  : props.colors.muted
              }
            />
          </View>
        ))}
      </View>
      {props.foot && props.foot.length > 0 && (
        <View
          class="absolute flex-row items-center"
          desktop={{ windowDrag: false }}
          style={{
            right: captionRoom() + 8,
            top: titlebarControlTop(TOGGLE_SIZE),
            height: TOGGLE_SIZE,
            gap: PAGE_GAP,
          }}
        >
          {props.foot.map((item) => (
            <View
              onPress={() => props.onFoot?.(item.id)}
              role="button"
              testID={"strip-foot:" + item.id}
              accessibilityLabel={item.label}
              accessibilityState={{ selected: !!item.selected }}
              class="items-center justify-center"
              hoverStyle={{ backgroundColor: wash }}
              style={{
                width: TOGGLE_SIZE,
                height: TOGGLE_SIZE,
                borderRadius: CONTROL_RADIUS,
                backgroundColor: item.selected ? wash : "transparent",
                cursor: "pointer",
              }}
            >
              <Glyph
                name={item.icon}
                size={14}
                color={
                  item.selected ? props.colors.foreground : props.colors.muted
                }
              />
            </View>
          ))}
        </View>
      )}
      {props.tabs && props.tabs.length > 0 && (
        <View
          class="absolute flex-row items-center"
          desktop={{ windowDrag: false }}
          style={{
            left: room().left,
            right: room().inset,
            top: titlebarControlTop(TAB_HEIGHT),
            height: TAB_HEIGHT,
            gap: TAB_GAP,
            pointerEvents: "box-none",
          }}
        >
          {props.tabs.map((tab) => (
            <TabChip
              key={tab.key}
              tab={tab}
              colors={props.colors}
              dark={props.dark}
              // A chip that loses its name does not stay wide: it becomes the
              // plate itself, so the row fits more of them.
              width={
                room().chipWidth < TAB_NAME_FITS
                  ? TAB_ICON_ONLY
                  : room().chipWidth
              }
              compact={room().chipWidth < TAB_NAME_FITS}
              onSelect={() => props.onSelectTab?.(tab.key)}
              onClose={() => props.onCloseTab?.(tab.key)}
              onMenu={(at) => props.onTabMenu?.(tab.key, at)}
            />
          ))}
        </View>
      )}
    </View>
  );
}

/// The row's icon plate: a rounded square the way the Rex reference wears
/// its session icons — a raised neutral plate with the glyph centered
/// inside, so the icon reads bigger than a bare glyph without shouting.
function RowIconPlate(props: {
  icon: GlyphName;
  selected: boolean;
  colors: ThemeColors;
  dark: boolean;
}) {
  return (
    <View
      class="items-center justify-center"
      style={{
        width: 22,
        height: 22,
        borderRadius: 6,
        backgroundColor: props.dark
          ? colorAlpha("#ffffff", 0.1)
          : colorAlpha("#000000", 0.05),
        borderWidth: 1,
        borderColor: props.dark
          ? colorAlpha("#ffffff", 0.12)
          : colorAlpha("#000000", 0.08),
      }}
    >
      <Glyph
        name={props.icon}
        size={13}
        color={navInk(props.selected, false, props.colors)}
      />
    </View>
  );
}

export function SidebarRow(props: {
  label: string;
  tabKey?: string;
  /// A key shared with the same control drawn elsewhere (along the top): the
  /// two are one container whose bounds move between the places.
  sharedKey?: string;
  icon: GlyphName;
  selected: boolean;
  dark: boolean;
  colors: ThemeColors;
  onPress: () => void;
  /// The secondary button: the menu of what the row names.
  onMenu?: (at: Point) => void;
  /// Sidebar rows match the recent list: shorter rows, same icon.
  compact?: boolean;
  /// Which surface the row sits on: outer shell sidebar or desktop card.
  surface?: "sidebar" | "background";
}) {
  const wash = hoverWash(props.dark);
  return (
    <View
      sharedBounds={
        props.tabKey ? `tab-${props.tabKey}` : (props.sharedKey ?? undefined)
      }
      sharedTransition={
        props.tabKey || props.sharedKey ? layoutGlide : undefined
      }
      onPress={props.onPress}
      onContextMenu={(event) => props.onMenu?.(event.pagePosition)}
      role="button"
      accessibilityLabel={props.label}
      accessibilityState={{ selected: props.selected }}
      desktop={{ windowDrag: false }}
      class="flex-row items-center"
      hoverStyle={{ backgroundColor: wash }}
      style={{
        height: props.compact ? NAV_ROW_HEIGHT - 6 : NAV_ROW_HEIGHT,
        gap: 10,
        paddingLeft: 10,
        paddingRight: 10,
        borderRadius: NAV_ROW_RADIUS,
        backgroundColor: props.selected
          ? raisedFill(props.colors, props.dark, props.surface)
          : "transparent",
        cursor: "pointer",
      }}
    >
      <RowIconPlate
        icon={props.icon}
        selected={props.selected}
        colors={props.colors}
        dark={props.dark}
      />
      <Text
        class="min-w-0 flex-1 truncate"
        style={{
          color: navInk(props.selected, false, props.colors),
          fontSize: navSize(),
          fontWeight: 500,
          lineHeight: navLine(),
        }}
      >
        {props.label}
      </Text>
    </View>
  );
}

/**
 * The foot of the bar: the screens opened rarely and the door to the tracker,
 * as icons in a row. A name would be three names wide and the bar is not; it
 * stays in the accessibility tree and comes back as a tooltip under the
 * pointer, so a person who does not know the glyph still reads the word.
 */
export function SidebarFootButton(props: {
  label: string;
  icon: GlyphName;
  colors: ThemeColors;
  dark: boolean;
  selected?: boolean;
  surface?: "sidebar" | "background";
  onPress: () => void;
}) {
  const ink = navInk(!!props.selected, false, props.colors);
  return (
    <View
      onPress={props.onPress}
      role="button"
      accessibilityLabel={props.label}
      accessibilityState={{ selected: !!props.selected }}
      desktop={{ windowDrag: false }}
      class="items-center justify-center"
      hoverStyle={{ backgroundColor: hoverWash(props.dark) }}
      tooltip={<Hint label={props.label} colors={props.colors} />}
      style={{
        width: FOOT_BUTTON_SIZE,
        height: FOOT_BUTTON_SIZE,
        borderRadius: NAV_ROW_RADIUS,
        backgroundColor: props.selected
          ? raisedFill(props.colors, props.dark, props.surface)
          : "transparent",
        cursor: "pointer",
      }}
    >
      <Glyph name={props.icon} size={FOOT_GLYPH_SIZE} color={ink} />
    </View>
  );
}

export function GhostButton(props: {
  label: string;
  colors: ThemeColors;
  dark: boolean;
  onPress: () => void;
}) {
  return (
    <View
      onPress={props.onPress}
      role="button"
      accessibilityLabel={props.label}
      class="items-center justify-center"
      hoverStyle={{
        backgroundColor: props.dark
          ? "rgba(255,255,255,0.06)"
          : "rgba(0,0,0,0.06)",
      }}
      style={{
        height: ROW_HEIGHT,
        paddingLeft: 12,
        paddingRight: 12,
        borderRadius: ROW_RADIUS,
        cursor: "pointer",
      }}
    >
      <Text
        class={`text-[15px] hover:text-[${props.colors.foreground}]`}
        style={{ color: props.colors.muted }}
      >
        {props.label}
      </Text>
    </View>
  );
}

export function SolidButton(props: {
  label: string;
  background: string;
  foreground: string;
  onPress: () => void;
}) {
  return (
    <View
      onPress={props.onPress}
      role="button"
      accessibilityLabel={props.label}
      class="items-center justify-center"
      hoverStyle={{ opacity: 0.9 }}
      style={{
        height: ROW_HEIGHT,
        paddingLeft: 12,
        paddingRight: 12,
        borderRadius: ROW_RADIUS,
        backgroundColor: props.background,
        cursor: "pointer",
      }}
    >
      <Text class="text-[15px] font-medium" style={{ color: props.foreground }}>
        {props.label}
      </Text>
    </View>
  );
}
