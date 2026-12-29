import { Text, View } from "nsh";
import { Button } from "./kit";
import { useOverlay } from "./overlay";
import type { ThemeColors } from "./themes";

/// The one modal shell of the app, after MonoCode's GPUI `modal.rs`: a dimmed
/// page, a 16px card with a hairline rule, a 15/600 title, an optional back
/// step, and a footer rule. A press anywhere outside the card closes it.
///
/// The page behind goes out almost completely (the window colour at 94%):
/// GPUI draws no `backdropFilter` on the desktop, so the scrim alone has to
/// hide the app rather than blur it.
export function Modal(props: {
  /// A palette-style modal passes no title: its own field is the header.
  title?: string;
  colors: ThemeColors;
  onDismiss: () => void;
  children: any;
  footer?: any;
  onBack?: () => void;
  width?: number;
  /// Drop the body's own padding (for edge-to-edge command palettes).
  flush?: boolean;
  /// Anchor the modal this many points from the top instead of centering it.
  topInset?: number;
  /// The ✕ over the title. A dialog whose footer carries its own «Закрыть»
  /// turns it off: one way out is enough, and two read as two different ones.
  closeIcon?: boolean;
}) {
  const closeIcon = props.closeIcon ?? true;
  useOverlay();
  return (
    <View
      class={`inset-0 items-center px-6 ${props.topInset !== undefined ? "justify-start" : "justify-center"}`}
      style={{
        position: "fixed",
        zIndex: 30,
        ...(props.topInset !== undefined ? { paddingTop: props.topInset } : {}),
      }}
    >
      <View
        onPress={props.onDismiss}
        accessibilityLabel="Закрыть диалог"
        role="button"
        class="absolute inset-0"
        style={{ backgroundColor: props.colors.background + "F0" }}
      />
      <View
        class="z-10 flex-col rounded-[16px] border"
        style={{
          width: props.width ?? 420,
          borderColor: props.colors.border,
          backgroundColor: props.colors.card,
          // The scrim is the window's own colour, so on light the card needs
          // the shadow to lift off it; on dark it only deepens the edge.
          boxShadow: "0 12px 32px rgba(0,0,0,0.28)",
        }}
        role="none"
      >
        {(props.title || props.onBack) && (
          <View
            class="w-full flex-row items-center px-5 pb-3 pt-5"
            style={{ gap: 6 }}
          >
            {closeIcon && (
              <View
                onPress={props.onDismiss}
                role="button"
                accessibilityLabel="Закрыть карточку"
                class="h-6 w-6 items-center justify-center rounded-md"
                style={{ marginLeft: -6 }}
                hoverStyle={{ backgroundColor: props.colors.background }}
              >
                <Text class="text-[15px]" style={{ color: props.colors.muted }}>
                  ✕
                </Text>
              </View>
            )}
            {props.onBack && (
              <View
                onPress={props.onBack}
                role="button"
                accessibilityLabel="Шаг назад"
                class="h-6 w-6 items-center justify-center rounded-md"
                hoverStyle={{ backgroundColor: props.colors.background }}
              >
                <Text class="text-[16px]" style={{ color: props.colors.muted }}>
                  ←
                </Text>
              </View>
            )}
            {!!props.title && (
              <Text
                class="flex-1 text-[16px] font-semibold"
                style={{ color: props.colors.foreground }}
              >
                {props.title}
              </Text>
            )}
          </View>
        )}
        <View class={props.flush ? "w-full" : "w-full px-5 pb-5"}>
          {props.children}
        </View>
        {props.footer && (
          <View
            class="flex-row items-center justify-between border-t px-5 py-3"
            style={{ borderColor: props.colors.border, gap: 12 }}
          >
            {props.footer}
          </View>
        )}
      </View>
    </View>
  );
}

export function modalNote(colors: ThemeColors, text: string) {
  return (
    <Text class="text-[14px] leading-[18px]" style={{ color: colors.muted }}>
      {text}
    </Text>
  );
}

/// Footer actions shared by every modal, so their look never drifts.
export function ModalGhost(props: {
  label: string;
  colors: ThemeColors;
  onPress: () => void;
  /// A footer that spreads its buttons gives each one a share of the row.
  className?: string;
}) {
  return (
    <Button
      label={props.label}
      colors={props.colors}
      onPress={props.onPress}
      className={`border-0 px-0 py-0 ${props.className ?? ""}`}
      style={{ backgroundColor: "transparent", borderColor: "transparent" }}
      hoverStyle={{ backgroundColor: props.colors.background }}
    />
  );
}

export function ModalPrimary(props: {
  label: string;
  colors: ThemeColors;
  onPress: () => void;
  /// A footer that spreads its buttons gives each one a share of the row.
  className?: string;
}) {
  return (
    <Button
      label={props.label}
      colors={props.colors}
      onPress={props.onPress}
      selected
      primary
      className={`h-9 items-center justify-center px-3 py-0 ${props.className ?? ""}`}
      style={{
        backgroundColor: props.colors.accent,
        borderColor: "transparent",
      }}
      hoverStyle={{ opacity: 0.88 }}
      textColor={props.colors.background}
    />
  );
}
