import { Text, View } from "nsh";
import { CARD_GAP, CARD_RADIUS, colorAlpha } from "./chrome";
import { Glyph } from "./glyph";
import { useFloating } from "./overlay";
import { interfaceSize } from "./reading-size";
import type { ThemeColors } from "./themes";
import type { UpdatePorts } from "./update-settings";
import {
  dismissUpdateNotice,
  noticeModel,
  runUpdateAction,
} from "./update-state";

/// The update notice as a capsule in the window's corner, the way Nex shows
/// it: it says what the update is doing and, once one can be installed,
/// offers the action. It stays until closed, never dims the page and never
/// takes a press meant for the page — unlike the launch dialog it replaces.
///
/// Every read of the shared phase sits in a JSX expression: nsh re-evaluates
/// those when the signals they touch change, while a component body runs once
/// per mount. Parents mount this conditionally on updateNoticeVisible().
export function UpdateNotice(props: {
  colors: ThemeColors;
  ports: UpdatePorts;
}) {
  const colors = props.colors;
  const model = () => noticeModel();
  if (!model()) return null;
  const box = useFloating();
  return (
    <View
      testID="update-notice"
      {...box}
      accessibilityLiveRegion="polite"
      class="absolute"
      style={{
        right: CARD_GAP + 8,
        bottom: CARD_GAP + 8,
        width: 340,
        zIndex: 30,
        borderRadius: CARD_RADIUS,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.card,
        paddingLeft: 12,
        paddingRight: 6,
        paddingTop: 8,
        paddingBottom: 8,
      }}
    >
      <View class="flex-row items-center" style={{ gap: 8 }}>
        <Glyph
          name={model()?.ready ? "check" : "download"}
          size={16}
          color={model()?.busy ? colors.muted : colors.accent}
        />
        <Text
          class="flex-1"
          style={{
            color: model()?.busy ? colors.muted : colors.foreground,
            fontSize: interfaceSize() - 1,
            fontWeight: 500,
          }}
        >
          {model()?.text}
        </Text>
        {model()?.action ? (
          <View
            role="button"
            accessibilityLabel={model()?.action ?? ""}
            onPress={() => void runUpdateAction(props.ports)}
            hoverStyle={{
              backgroundColor: colorAlpha(colors.accent, 0.18),
            }}
            style={{
              paddingHorizontal: 10,
              paddingVertical: 5,
              borderRadius: 8,
              backgroundColor: colorAlpha(colors.accent, 0.12),
              cursor: "pointer",
            }}
          >
            <Text
              style={{
                color: colors.accent,
                fontSize: interfaceSize() - 1,
                fontWeight: 600,
              }}
            >
              {model()?.action}
            </Text>
          </View>
        ) : null}
        <View
          role="button"
          accessibilityLabel="Скрыть уведомление"
          onPress={dismissUpdateNotice}
          hoverStyle={{ backgroundColor: colorAlpha(colors.foreground, 0.08) }}
          style={{ padding: 5, borderRadius: 6, cursor: "pointer" }}
        >
          <Glyph name="close" size={12} color={colors.muted} />
        </View>
      </View>
    </View>
  );
}
