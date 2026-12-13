/// The face the app reads code in. The host registers it when it starts, from
/// the files of `assets/fonts` (`src/assets.rs`), so a screen names the family
/// and never the file: an `asset:/` URI has nowhere to resolve in a shipped
/// build, where the runtime keeps no asset location, and the load failed on
/// every start — the code cards and the developer page fell back to the reading
/// face (ATL-36).
export const MONO = "Geist Mono";
