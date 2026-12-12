import { signal, Storage } from "nsh";

/// Whether the title bar draws its row of tabs. A person's own choice, kept in
/// the app's storage as the sidebar's width and the reading sizes are, so it
/// outlasts a restart without an Engine write.
const shown = signal(true);
const TABS_SHOWN_KEY = "mundus.atlas.tabs-shown.v1";

export function tabsShown() {
  return shown();
}

export function setTabsShown(on: boolean) {
  shown.set(on);
  void Storage.setItem(TABS_SHOWN_KEY, on ? "1" : "0");
}

void Storage.getItem(TABS_SHOWN_KEY).then((value) => {
  if (value === "1") shown.set(true);
  else if (value === "0") shown.set(false);
});
