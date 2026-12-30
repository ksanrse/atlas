// The shell with a library in it: the tab bookkeeping needs notes to open, and
// the app's own bridge is the host's, which a headless test does not have. The
// seed comes first so the notes are there before the shell mounts.
import "./tabs-seed";
import "./test-app.tsx";
import { bindLibrary } from "./tabs-seed";

// The app binds the notes page to the host as it mounts; a headless run has no
// host, so the library takes the binding back and answers for it.
bindLibrary();
