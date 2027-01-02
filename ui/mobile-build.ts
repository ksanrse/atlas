import { appInfo, signal } from "nsh";

/// Matches `scripts/official-app.json` ("id") and `scripts/release.py`'s
/// identity check. Both nightly and stable (prod) builds are stamped with this
/// id in CI; local dev/demo builds keep `com.mundus.atlas.dev`.
export const OFFICIAL_APP_ID = "com.mundus.atlas";

const appIdOverride = signal<string | null | undefined>(undefined);

export function currentMobileAppId(): string | null {
  const override = appIdOverride();
  return override === undefined ? appInfo().id : override;
}

/// True for official nightly and stable (prod) Atlas builds; false for local
/// dev/demo builds. Intentionally keyed on the app id rather than `-nightly.`
/// because stable (prod) releases carry no `-nightly.` suffix.
export function isOfficialMobileBuild(
  id: string | null | undefined = currentMobileAppId(),
): boolean {
  return id === OFFICIAL_APP_ID;
}

/// Test seam for headless `nsh test`, which runs with `ui/nsh.json`'s dev id.
export function setMobileAppIdForTest(id: string | null | undefined): void {
  appIdOverride.set(id);
}
