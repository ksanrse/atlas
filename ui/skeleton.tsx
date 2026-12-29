// The shapes of a page that is still being read. They stand on the lines of
// what comes in their place, so nothing moves when it does.
import { Text, View } from "nsh";
import { surfaceWash } from "./chrome";

export type SkeletonLine = {
  /// How much of the line the bar takes.
  width: number | `${number}%`;
  /// The size of the text the bar stands for.
  size: number;
  lineHeight?: number;
  centered?: boolean;
};

/// A bar in place of one line of text. A blank text of the same size stands
/// under it: the line is as tall as the one that comes, whatever the font.
export function SkeletonBar(props: SkeletonLine & { dark: boolean }) {
  return (
    <View class="relative justify-center">
      <Text
        style={{
          fontSize: props.size,
          ...(props.lineHeight && { lineHeight: props.lineHeight }),
        }}
      >
        {"\u00a0"}
      </Text>
      <View
        class="absolute justify-center"
        style={{
          top: 0,
          bottom: 0,
          left: 0,
          right: 0,
          alignItems: props.centered ? "center" : "flex-start",
        }}
      >
        <View
          style={{
            width: props.width,
            height: Math.round(props.size * 0.6),
            borderRadius: 4,
            backgroundColor: surfaceWash(props.dark, 0.07),
          }}
        />
      </View>
    </View>
  );
}
