// A voice take the Engine did not store: the line beside its bubble and the
// menu it opens instead of the stored entry's one.
import { Text, View } from "nsh";
import type { NativeMenuItem } from "./native-menu";
import type { ThemeColors } from "./themes";

export function unsavedMenu(
  id: string,
  onRetry: (id: string) => void,
  onDelete: (id: string) => void,
): NativeMenuItem[] {
  return [
    {
      label: "Повторить сохранение",
      onSelect: () => onRetry(id),
    },
    null,
    {
      label: "Удалить",
      icon: "trash",
      destructive: true,
      onSelect: () => onDelete(id),
    },
  ];
}

export function UnsavedNotice(props: { colors: ThemeColors; onRetry(): void }) {
  return (
    <View class="mr-2 shrink-0 items-end" style={{ gap: 2 }}>
      <Text class="text-[13px]" style={{ color: "#ff453a" }}>
        Не сохранено
      </Text>
      <View
        onPress={props.onRetry}
        role="button"
        accessibilityLabel="Повторить сохранение голосовой записи"
        hoverStyle={{ opacity: 0.8 }}
        activeStyle={{ opacity: 0.6 }}
        style={{ cursor: "pointer" }}
      >
        <Text class="text-[13px]" style={{ color: props.colors.accent }}>
          Повторить
        </Text>
      </View>
    </View>
  );
}
