import { mount, signal, Text, View } from "nsh";
import { GraphPage } from "./graph-page";
import { fallback } from "./state";

/// What the graph was told, by its last event of each kind.
const told = signal<Record<string, string>>({});
const hear = (event: unknown) => {
  const { type, x, y } = event as { type: string; x: number; y: number };
  told.set({ ...told(), [type]: `${type} ${x} ${y}` });
};

mount(() => (
  <View class="h-full w-full">
    <Text testID="told">{Object.values(told()).join(", ")}</Text>
    <GraphPage
      colors={fallback.colors}
      titleOf={() => ""}
      graphInput={hear}
      surface={(props) => <View testID={props.testID} style={props.style} />}
      onOpen={() => {}}
    />
  </View>
));
