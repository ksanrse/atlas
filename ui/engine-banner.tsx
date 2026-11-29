import { Text, View } from "nsh";
import type { ThemeColors } from "./themes";

/// The one place an Engine failure is shown: the Russian text the store already
/// wrote (`EngineError::message`) and a retry. A screen draws it above its list,
/// so an unreachable Engine never looks like a fresh, empty account.
///
/// The body runs once, so the message and the button are read inside JSX: a
/// value taken in the body would freeze at the first frame.
export function EngineBanner(props: {
  message: () => string | null;
  onRetry: () => void;
  colors: ThemeColors;
  /// Named for a screen reader: the button is the only control the banner has,
  /// and "Повторить" alone does not say what is retried.
  retryLabel?: string;
}) {
  const colors = props.colors;
  return (
    <View class="w-full">
      {props.message() && (
        <View
          class="mx-7 mt-3 flex-row items-center rounded-[10px] border px-3 py-2"
          style={{ borderColor: colors.border, gap: 10 }}
        >
          <Text
            class="min-w-0 flex-1 text-[12px]"
            style={{ color: colors.muted }}
          >
            {props.message()}
          </Text>
          <View
            onPress={props.onRetry}
            role="button"
            accessibilityLabel={props.retryLabel ?? "Повторить"}
            class="h-7 items-center justify-center rounded-[8px] border px-3"
            hoverStyle={{ opacity: 0.88 }}
            style={{ borderColor: colors.border, cursor: "pointer" }}
          >
            <Text class="text-[12px]" style={{ color: colors.foreground }}>
              Повторить
            </Text>
          </View>
        </View>
      )}
    </View>
  );
}
