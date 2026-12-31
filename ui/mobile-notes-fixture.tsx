import { mount, Text, View } from "nsh";
import { initMobileStore, library } from "./mobile-store";
import { mobileColors, mobileDark } from "./mobile-theme";
import { NotesPage } from "./notes";

initMobileStore();

function MobileNotesFixture() {
  const savedSummary = () => {
    const plan = library().find((n) => n.id === "m-n4");
    return plan ? `SAVED:${plan.title}` : "";
  };
  return (
    <View
      class="h-full w-full flex-col"
      style={{ backgroundColor: mobileColors().background }}
    >
      <View class="min-h-0 flex-1 flex-col">
        <NotesPage
          colors={mobileColors()}
          dark={mobileDark()}
          titlebarInset={0}
          mobile
        />
      </View>
      <Text testID="saved-summary" class="text-[10px]">
        {savedSummary()}
      </Text>
    </View>
  );
}

mount(MobileNotesFixture);
