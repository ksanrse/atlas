import {
  computed,
  Keyboard,
  LayoutAnimation,
  List,
  signal,
  Text,
  View,
} from "nsh";
import { AlertDialog } from "nsh/base";
import { Haptics } from "nsh/mobile";
import { colorAlpha } from "./chrome";
import { MONO } from "./fonts";
import { Glyph } from "./glyph";
import { MobileComposerBar } from "./mobile-composer";
import { MOBILE_DOCK_CLEARANCE } from "./mobile-dock";
import {
  addTodo,
  removeTodo,
  storeError,
  storeLoading,
  todos,
  toggleTodo,
} from "./mobile-store";
import { mobileColors, mobileHairline, mobileSubtleFill } from "./mobile-theme";
import type { Todo } from "./state";
import { accentMark } from "./themes";

type TaskRow = {
  key: string;
  todo: Todo;
  sectionLabel: string | null;
};

const taskDraft = signal("");
const taskComposing = signal(false);

export const tasksComposing = computed(() => taskComposing());

function animateTaskLayout() {
  LayoutAnimation.configureNext(
    LayoutAnimation.create(
      220,
      LayoutAnimation.Types.easeInEaseOut,
      LayoutAnimation.Properties.opacity,
    ),
  );
}

export function openTaskComposer() {
  animateTaskLayout();
  taskComposing.set(true);
}

export function closeTaskComposer() {
  animateTaskLayout();
  taskComposing.set(false);
  taskDraft.set("");
  Keyboard.dismiss();
}

const openCount = computed(
  () => todos().filter((item) => !item.is_completed).length,
);

const rows = computed<TaskRow[]>(() => {
  const open = todos().filter((item) => !item.is_completed);
  const done = todos().filter((item) => item.is_completed);
  const out: TaskRow[] = [];
  open.forEach((todo, idx) => {
    out.push({
      key: `task:${todo.id}`,
      todo,
      sectionLabel: idx === 0 ? "ОТКРЫТЫЕ" : null,
    });
  });
  done.forEach((todo, idx) => {
    out.push({
      key: `task:${todo.id}`,
      todo,
      sectionLabel: idx === 0 ? "ВЫПОЛНЕННЫЕ" : null,
    });
  });
  return out;
});

function submitTask() {
  const title = taskDraft().trim();
  if (!title) return;
  addTodo(title);
  taskDraft.set("");
  taskComposing.set(false);
  Keyboard.dismiss();
  Haptics.impact("light");
}

function openTaskActions(todo: Todo) {
  Haptics.selection();
  void AlertDialog.show({
    presentation: "actionSheet",
    title: todo.title,
    actions: [
      {
        id: "toggle",
        label: todo.is_completed ? "Вернуть в работу" : "Отметить выполненной",
        role: "default",
      },
      { id: "delete", label: "Удалить задачу", role: "destructive" },
      { id: "cancel", label: "Отмена", role: "cancel" },
    ],
    closeOnBackdropPress: true,
    closeOnEscape: true,
  }).then((result) => {
    if (!result?.action) return;
    if (result.action === "toggle") {
      toggleTodo(todo.id);
      Haptics.selection();
    } else if (result.action === "delete") {
      removeTodo(todo.id);
      Haptics.notification("warning");
    }
  });
}

export function MobileTasksScreen() {
  return (
    <View
      class="min-h-0 flex-1 flex-col"
      style={{ backgroundColor: mobileColors().background }}
    >
      <View
        class="shrink-0 flex-row items-center"
        style={{
          height: 52,
          paddingLeft: 18,
          paddingRight: 18,
          gap: 8,
          borderBottomWidth: 1,
          borderColor: mobileHairline(),
        }}
      >
        <View
          style={{
            width: 8,
            height: 8,
            borderRadius: 4,
            backgroundColor: mobileColors().types.task,
          }}
        />
        <Text
          class="text-[20px] font-semibold"
          style={{ color: mobileColors().foreground, letterSpacing: -0.4 }}
        >
          Задачи
        </Text>
        <View
          style={{
            paddingLeft: 7,
            paddingRight: 7,
            paddingTop: 2,
            paddingBottom: 2,
            borderRadius: 6,
            backgroundColor: mobileSubtleFill(),
          }}
        >
          <Text
            style={{
              fontFamily: MONO,
              fontSize: 11.5,
              fontWeight: 500,
              color: mobileColors().muted,
            }}
          >
            {String(openCount())}
          </Text>
        </View>
      </View>

      {storeError() && (
        <View
          class="shrink-0 flex-row items-center"
          style={{
            paddingLeft: 16,
            paddingRight: 10,
            paddingTop: 8,
            paddingBottom: 8,
            gap: 8,
            borderBottomWidth: 1,
            borderColor: mobileHairline(),
            backgroundColor: mobileSubtleFill(),
          }}
        >
          <Text
            class="min-w-0 flex-1 text-[12.5px]"
            style={{ color: mobileColors().types.training }}
          >
            {storeError()}
          </Text>
          <View
            onPress={() => storeError.set(null)}
            role="button"
            accessibilityLabel="Скрыть ошибку"
            class="items-center justify-center"
            style={{ width: 28, height: 28 }}
          >
            <Glyph name="close" size={13} color={mobileColors().muted} />
          </View>
        </View>
      )}

      <List
        each={rows()}
        keyExtractor={(row: TaskRow) => row.key}
        estimatedItemSize={52}
        keyboardDismissMode="interactive"
        class="min-h-0 flex-1"
        contentStyle={{
          paddingTop: 4,
          paddingBottom: taskComposing() ? 12 : MOBILE_DOCK_CLEARANCE,
        }}
        empty={
          <View class="items-center" style={{ paddingTop: 96, gap: 6 }}>
            <Text
              class="text-[15px] font-medium"
              style={{ color: mobileColors().foreground }}
            >
              {storeLoading() ? "Загрузка…" : "Задач пока нет"}
            </Text>
            {!storeLoading() && (
              <Text
                class="text-[13.5px]"
                style={{ color: mobileColors().muted }}
              >
                Нажмите + справа внизу, чтобы добавить задачу.
              </Text>
            )}
          </View>
        }
      >
        {(row: () => TaskRow) => {
          // A recycled List cell gets a new row through the same signal: every
          // field is read lazily inside JSX, never captured once in the cell body.
          const todo = () => row().todo;
          return (
            <View>
              {row().sectionLabel && (
                <View
                  class="flex-row items-center"
                  style={{
                    paddingLeft: 18,
                    paddingRight: 18,
                    paddingTop: 18,
                    paddingBottom: 8,
                    gap: 10,
                  }}
                >
                  <Text
                    style={{
                      fontFamily: MONO,
                      fontSize: 11,
                      fontWeight: 600,
                      letterSpacing: 0.7,
                      color: colorAlpha(mobileColors().muted, 0.85),
                    }}
                  >
                    {row().sectionLabel}
                  </Text>
                  <View
                    class="flex-1"
                    style={{ height: 1, backgroundColor: mobileHairline() }}
                  />
                </View>
              )}
              <View
                onPress={() => {
                  Haptics.selection();
                  toggleTodo(todo().id);
                }}
                onLongPress={() => openTaskActions(todo())}
                role="button"
                accessibilityLabel={todo().title}
                activeStyle={{ backgroundColor: mobileSubtleFill() }}
                class="flex-row items-center"
                style={{
                  paddingLeft: 18,
                  paddingRight: 16,
                  paddingTop: 13,
                  paddingBottom: 13,
                  gap: 12,
                  borderBottomWidth: 1,
                  borderColor: mobileHairline(),
                  cursor: "pointer",
                }}
              >
                <View
                  class="shrink-0 items-center justify-center"
                  style={{
                    width: 20,
                    height: 20,
                    borderRadius: 10,
                    borderWidth: todo().is_completed ? 0 : 1.5,
                    borderColor: colorAlpha(mobileColors().muted, 0.65),
                    backgroundColor: todo().is_completed
                      ? mobileColors().accent
                      : "transparent",
                  }}
                >
                  {todo().is_completed && (
                    <Glyph
                      name="check"
                      size={13}
                      color={accentMark(mobileColors().accent)}
                    />
                  )}
                </View>
                <Text
                  class="min-w-0 flex-1 text-[15px]"
                  style={{
                    color: todo().is_completed
                      ? mobileColors().muted
                      : mobileColors().foreground,
                    textDecorationLine: todo().is_completed
                      ? "line-through"
                      : "none",
                  }}
                >
                  {todo().title}
                </Text>
              </View>
            </View>
          );
        }}
      </List>

      {taskComposing() && (
        <MobileComposerBar
          icon="plus"
          header={() => "Новая задача"}
          value={taskDraft}
          placeholder="Что нужно сделать…"
          inputLabel="Новая задача"
          submitIcon={() => "plus"}
          submitLabel={() => "Добавить задачу"}
          onChange={(v) => taskDraft.set(v)}
          onSubmit={submitTask}
          onClose={closeTaskComposer}
        />
      )}
    </View>
  );
}
