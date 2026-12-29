import { rowsOf, bodyOf } from "./note-row";
import { mount, Text, View } from "nsh";
import { GraphPage } from "./graph-page";
import { TestGraphSurface } from "./test-graph-surface";
import { addNote, noteName, setNotes } from "./notes";
import { fallback } from "./state";
import type { Note } from "./state";

const note = (id: string): Note => ({
  id,
  title: `Заметка ${id}`,
  doc: { type: "doc", content: [] },
  text: "",
  createdAt: "2026-11-01T09:00:00.000Z",
  updatedAt: "2026-11-09T10:00:00.000Z",
});

setNotes(rowsOf([note("7"), note("8")]));

mount(() => (
  <View class="h-full w-full">
    <View
      accessibilityLabel="Добавить заметку"
      onPress={() => addNote(bodyOf(note("9")))}
    >
      <Text>Добавить заметку</Text>
    </View>
    <View
      accessibilityLabel="Оставить одну"
      onPress={() => setNotes(rowsOf([note("8")]))}
    >
      <Text>Оставить одну</Text>
    </View>
    <GraphPage
      colors={fallback.colors}
      titleOf={noteName}
      graphInput={() => {}}
      surface={TestGraphSurface}
      onOpen={() => {}}
    />
  </View>
));
