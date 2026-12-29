import { bodiesFrom, rowsOf } from "./note-row";
import { searchIn } from "./note-search";
import { mount, Text, View } from "nsh";
import { bindNoteCommands, NotesPage, setNotes } from "./notes";
import { fixtureNotes } from "./notes-fixture-notes";
import { fallback } from "./state";

/// A notes screen with a thousand notes: the load the library is built for.

const colors = fallback.colors;

const library = fixtureNotes(1000);
setNotes(rowsOf(library));
// The page asks the host for its notes when it opens; here the answer is the
// same library, as if it had just arrived.
bindNoteCommands({
  read: bodiesFrom(() => library),
  search: searchIn(() => library),
  create() {},
  save() {},
  remove() {},
  reload() {
    setNotes(rowsOf(library));
  },
});

function NotesFixture() {
  return (
    <View class="h-full w-full" style={{ backgroundColor: colors.background }}>
      <NotesPage colors={colors} dark={true} titlebarInset={0} />
    </View>
  );
}

mount(NotesFixture);
