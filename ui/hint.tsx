import { Text, View } from "nsh";
import { Tooltip } from "nsh/base";
import { apple, keyLabel } from "./app-shortcuts";
import { interfaceSize } from "./reading-size";
import type { ThemeColors } from "./themes";

/// How long the pointer rests on a button before its hint shows.
const HINT_DELAY_MS = 700;

/// A combination as the platform writes it: «⌘⇧B», «CTRL+SHIFT+B».
export function comboLabel(combo: string) {
  return combo
    .split("+")
    .map(keyLabel)
    .join(apple() ? "" : "+");
}

/// The hint of a button that is only an icon: what it does, and its key. Goes
/// into the button's `tooltip`.
export function Hint(props: {
  label: string;
  combo?: string;
  colors: ThemeColors;
  placement?: "top" | "bottom";
}) {
  return (
    <Tooltip
      placement={props.placement ?? "top"}
      delay={HINT_DELAY_MS}
      offset={6}
      margin={8}
      class="rounded-md border px-2 py-1 transition-opacity duration-150"
      startingClass="opacity-0"
      endingClass="opacity-0"
      style={{
        backgroundColor: props.colors.card,
        borderColor: props.colors.border,
      }}
    >
      <View class="flex-row items-center" style={{ gap: 8 }}>
        <Text
          style={{
            color: props.colors.foreground,
            fontSize: interfaceSize() - 1,
          }}
        >
          {props.label}
        </Text>
        {props.combo && (
          <Text
            style={{
              color: props.colors.muted,
              fontSize: interfaceSize() - 1,
            }}
          >
            {comboLabel(props.combo)}
          </Text>
        )}
      </View>
    </Tooltip>
  );
}
