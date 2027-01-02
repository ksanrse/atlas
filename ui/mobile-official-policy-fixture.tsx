import { mount, Text, View } from "nsh";
import { setMobileAppIdForTest } from "./mobile-build";
import { MobileSettingsScreen } from "./mobile-settings";
import {
  engineAvailable,
  engineReady,
  syncError,
  syncSnapshot,
} from "./mobile-sync";
import { enabledTypes } from "./mobile-types";

// Simulate an official nightly/prod install with a stale `tasks` preference
// and an embedded engine whose sync transport is not yet running.
setMobileAppIdForTest("com.mundus.atlas");
enabledTypes.set(["journal", "notes", "tasks"]);
engineAvailable.set(true);
engineReady.set(true);
syncError.set(null);
syncSnapshot.set({ running: false, peers: [], incoming_pairing_requests: [] });

function MobileOfficialPolicyFixture() {
  return (
    <View class="h-full w-full flex-col">
      <View class="flex-row" style={{ gap: 6, padding: 4 }}>
        <View
          role="button"
          accessibilityLabel="Синк готов"
          onPress={() => {
            syncError.set(null);
            syncSnapshot.set({
              running: true,
              peers: [
                {
                  device_id: "peer-1",
                  device_name: "Desktop Mac",
                  platform: "macos",
                  connected: true,
                },
              ],
              incoming_pairing_requests: [
                { device_id: "req-1", device_name: "Work Laptop" },
              ],
            });
          }}
        >
          <Text>Синк готов</Text>
        </View>
        <View
          role="button"
          accessibilityLabel="Ошибка синка"
          onPress={() => {
            syncError.set("network down");
            syncSnapshot.set({
              running: false,
              peers: [],
              incoming_pairing_requests: [],
            });
          }}
        >
          <Text>Ошибка синка</Text>
        </View>
        <View
          role="button"
          accessibilityLabel="Режим dev"
          onPress={() => {
            setMobileAppIdForTest("com.mundus.atlas.dev");
          }}
        >
          <Text>Режим dev</Text>
        </View>
        <View
          role="button"
          accessibilityLabel="Режим official"
          onPress={() => {
            setMobileAppIdForTest("com.mundus.atlas");
          }}
        >
          <Text>Режим official</Text>
        </View>
      </View>
      <View class="min-h-0 flex-1">
        <MobileSettingsScreen />
      </View>
    </View>
  );
}

mount(MobileOfficialPolicyFixture);
