import { Text, View } from "nsh";
import { Input } from "nsh/base";
import { Glyph } from "./glyph";
import type { GlyphName } from "./icons";
import { mobileColors, mobileHairline, mobileSubtleFill } from "./mobile-theme";
import { accentMark } from "./themes";

/// Shared mobile bottom quick-capture composer used by Journal and Tasks.
export function MobileComposerBar(props: {
  icon: GlyphName;
  header: () => string;
  accentHeader?: () => boolean;
  value: () => string;
  placeholder: string;
  inputLabel: string;
  submitIcon: () => GlyphName;
  submitLabel: () => string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  onClose: () => void;
}) {
  const ready = () => Boolean(props.value().trim());
  const highlight = () => Boolean(props.accentHeader?.());
  return (
    <View
      class="shrink-0"
      style={{
        paddingLeft: 12,
        paddingRight: 12,
        paddingTop: 10,
        paddingBottom: 10,
        gap: 8,
        borderTopWidth: 1,
        borderColor: mobileHairline(),
        backgroundColor: mobileColors().card,
      }}
    >
      <View
        class="flex-row items-center"
        style={{ paddingLeft: 4, paddingRight: 2, gap: 6 }}
      >
        <Glyph
          name={props.icon}
          size={13}
          color={highlight() ? mobileColors().accent : mobileColors().muted}
        />
        <Text
          class="flex-1 text-[12.5px] font-medium"
          style={{
            color: highlight() ? mobileColors().accent : mobileColors().muted,
          }}
        >
          {props.header()}
        </Text>
        <View
          onPress={props.onClose}
          role="button"
          accessibilityLabel="Закрыть ввод"
          class="items-center justify-center"
          style={{ width: 28, height: 28, borderRadius: 8, cursor: "pointer" }}
        >
          <Glyph name="close" size={14} color={mobileColors().muted} />
        </View>
      </View>
      <View class="flex-row items-center" style={{ gap: 8 }}>
        <View
          class="min-w-0 flex-1"
          style={{
            backgroundColor: mobileColors().background,
            borderRadius: 12,
            borderWidth: 1,
            borderColor: mobileHairline(),
            paddingLeft: 12,
            paddingRight: 12,
            paddingTop: 9,
            paddingBottom: 9,
          }}
        >
          <Input
            autoFocus
            value={props.value()}
            onChange={(event) => props.onChange(event.value)}
            onSubmit={props.onSubmit}
            autoCorrect
            autoCapitalize="sentences"
            placeholder={props.placeholder}
            accessibilityLabel={props.inputLabel}
            class="w-full text-[15.5px]"
            style={{
              color: mobileColors().foreground,
              placeholderColor: mobileColors().muted,
              backgroundColor: "transparent",
              borderWidth: 0,
            }}
          />
        </View>
        <View
          onPress={props.onSubmit}
          role="button"
          accessibilityLabel={props.submitLabel()}
          activeStyle={{ transform: [{ scale: 0.9 }] }}
          class="items-center justify-center"
          style={{
            width: 40,
            height: 40,
            borderRadius: 12,
            backgroundColor: ready()
              ? mobileColors().accent
              : mobileSubtleFill(true),
            transitionProperty: "transform, background-color",
            transitionTimingFunction: "spring(460, 30)",
            cursor: "pointer",
          }}
        >
          <Glyph
            name={props.submitIcon()}
            size={18}
            color={
              ready() ? accentMark(mobileColors().accent) : mobileColors().muted
            }
          />
        </View>
      </View>
    </View>
  );
}
