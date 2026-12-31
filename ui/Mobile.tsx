import {
  effect,
  keyboardFrame,
  mount,
  safeAreaInsets,
  signal,
  View,
} from "nsh";
import { BackHandler } from "nsh/mobile";
import "./fonts";
import { MobileGlassDock } from "./mobile-dock";
import type { DockAction } from "./mobile-dock";
import {
  closeJournalComposer,
  journalComposing,
  MobileJournalScreen,
  openJournalComposer,
} from "./mobile-journal";
import { MobileSettingsScreen } from "./mobile-settings";
import { initMobileStore } from "./mobile-store";
import {
  closeTaskComposer,
  MobileTasksScreen,
  openTaskComposer,
  tasksComposing,
} from "./mobile-tasks";
import {
  initMobileTheme,
  mobileColors,
  mobileDark,
  mobileThemeStamp,
} from "./mobile-theme";
import { initMobileTypes, isTypeEnabled, visibleTabs } from "./mobile-types";
import type { MobileTabId } from "./mobile-types";
import { initMobileUpdates } from "./mobile-update-nsh";
import { MobileUpdateBanner } from "./mobile-update-section";
import { enableMobileActionSheet } from "./native-menu";
import { closeOpenNote, createNote, hasOpenNote, NotesPage } from "./notes";

/// Atlas on Android & iOS: floating Liquid Glass bottom dock over a soft fade
/// scrim, spring-animated tab transitions, Linear-grade stream & list chrome,
/// shared NotesPage editor with keyboard avoidance, native Android BackHandler,
/// and full Atlas Light/Dark + MonoAtlas/Mundus theming.

const activeTab = signal<MobileTabId>("journal");

function TabPane(props: { active: () => boolean; children: unknown }) {
  return (
    <View
      class="absolute bottom-0 left-0 right-0 top-0 flex-col"
      style={{
        opacity: props.active() ? 1 : 0,
        transform: [{ translateY: props.active() ? 0 : 10 }],
        pointerEvents: props.active() ? "auto" : "none",
        transitionProperty: "opacity, transform",
        transitionTimingFunction: "spring(380, 34)",
      }}
    >
      {props.children as never}
    </View>
  );
}

function MobileNotesTab() {
  return (
    <View
      class="h-full w-full flex-col"
      style={{ backgroundColor: mobileColors().background }}
    >
      <Each of={[mobileThemeStamp()]} key={((stamp: string) => stamp) as never}>
        {() => (
          <NotesPage
            colors={mobileColors()}
            dark={mobileDark()}
            titlebarInset={0}
            mobile
          />
        )}
      </Each>
    </View>
  );
}

function MobileApp() {
  const insets = safeAreaInsets();

  effect(() => {
    const tabs = visibleTabs();
    if (!tabs.some((tab) => tab.id === activeTab())) {
      activeTab.set(tabs[0]?.id ?? "settings");
    }
  });

  BackHandler.on("press", () => {
    if (activeTab() === "journal" && journalComposing()) {
      closeJournalComposer();
      return true;
    }
    if (activeTab() === "tasks" && tasksComposing()) {
      closeTaskComposer();
      return true;
    }
    if (activeTab() === "notes" && hasOpenNote()) {
      closeOpenNote();
      return true;
    }
    const primary = visibleTabs()[0]?.id ?? "journal";
    if (activeTab() !== primary) {
      activeTab.set(primary);
      return true;
    }
    return false;
  });

  const isComposing = () =>
    (activeTab() === "journal" && journalComposing()) ||
    (activeTab() === "tasks" && tasksComposing());

  const dockHidden = () =>
    keyboardFrame().height > 0 ||
    isComposing() ||
    (activeTab() === "notes" && hasOpenNote());

  const dockAction = (): DockAction => {
    const tab = activeTab();
    if (tab === "notes") {
      return {
        glyph: "plus",
        label: "Новая заметка",
        onPress: () => createNote(),
      };
    }
    if (tab === "tasks") {
      return {
        glyph: "plus",
        label: "Новая задача",
        onPress: openTaskComposer,
      };
    }
    if (tab === "settings") {
      if (isTypeEnabled("journal")) {
        return {
          glyph: "edit",
          label: "Быстрая запись в дневник",
          onPress: () => {
            activeTab.set("journal");
            openJournalComposer();
          },
        };
      }
      if (isTypeEnabled("notes")) {
        return {
          glyph: "plus",
          label: "Новая заметка",
          onPress: () => {
            activeTab.set("notes");
            createNote();
          },
        };
      }
      return {
        glyph: "plus",
        label: "Новая задача",
        onPress: () => {
          activeTab.set("tasks");
          openTaskComposer();
        },
      };
    }
    return {
      glyph: "edit",
      label: "Новая запись",
      onPress: openJournalComposer,
    };
  };

  return (
    <View
      class="relative h-full w-full flex-col"
      style={{
        backgroundColor: mobileColors().background,
        paddingTop: insets().top,
        paddingLeft: insets().left,
        paddingRight: insets().right,
        paddingBottom:
          keyboardFrame().height > 0
            ? keyboardFrame().height
            : dockHidden()
              ? insets().bottom
              : 0,
      }}
    >
      <MobileUpdateBanner />

      <View class="relative min-h-0 flex-1">
        {isTypeEnabled("journal") && (
          <TabPane active={() => activeTab() === "journal"}>
            <MobileJournalScreen />
          </TabPane>
        )}
        {isTypeEnabled("notes") && (
          <TabPane active={() => activeTab() === "notes"}>
            <MobileNotesTab />
          </TabPane>
        )}
        {isTypeEnabled("tasks") && (
          <TabPane active={() => activeTab() === "tasks"}>
            <MobileTasksScreen />
          </TabPane>
        )}
        <TabPane active={() => activeTab() === "settings"}>
          <MobileSettingsScreen />
        </TabPane>
      </View>

      <MobileGlassDock
        tabs={visibleTabs}
        active={activeTab}
        bottomInset={() => insets().bottom}
        hidden={dockHidden}
        action={dockAction}
        onSelect={(id) => activeTab.set(id)}
      />
    </View>
  );
}

enableMobileActionSheet();
initMobileTheme();
initMobileTypes();
initMobileStore();
initMobileUpdates();
mount(MobileApp);
