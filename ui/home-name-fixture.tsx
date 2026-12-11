// «Имя» as the settings page draws it: the one field «Сегодня» greets by.
import { mount, View } from "nsh";
import { fallback } from "./state";
import { HomeNameSection } from "./home-name";

function Settings() {
  return (
    <View
      class="h-full w-full flex-col"
      style={{ backgroundColor: fallback.colors.background }}
    >
      <HomeNameSection colors={fallback.colors} />
    </View>
  );
}

mount(Settings);
