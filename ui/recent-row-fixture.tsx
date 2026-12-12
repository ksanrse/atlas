import { mount, View } from "nsh";
import { RecentRow } from "./chrome";
import { fallback } from "./state";

/// One recently-opened row in a bar too narrow for its name. The test reads
/// where the name's box ends: a name that runs past it was cut by the bar's own
/// clip, and one that stops inside it is the one the ellipsis is drawn in.
export const LONG_TITLE = "Руководство по редактору заметок";

mount(() => (
  <View
    class="h-full w-full flex-col"
    style={{ backgroundColor: fallback.colors.background }}
  >
    <View style={{ width: 200 }}>
      <RecentRow
        entry={{ kind: "note", id: "n1", title: LONG_TITLE }}
        colors={fallback.colors}
        dark={true}
        onPress={() => {}}
      />
    </View>
  </View>
));
