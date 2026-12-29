// The library before its notes: the lines its rows will stand on. The table's
// head is the very one the rows come under.
import { Text, View } from "nsh";
import { windows } from "nsh/desktop";
import { contentSize, secondarySize } from "./reading-size";
import { SkeletonBar } from "./skeleton";
import type { ThemeColors } from "./themes";

/// The room to the right and left of the list's own column of text.
export const LIBRARY_LIST_PAD = 12;
export const TABLE_DATE_W = 118;
export const TABLE_ROW_H = 40;
export const TABLE_GAP = 10;
export const TABLE_PAD_X = LIBRARY_LIST_PAD + 4;
/// About how tall a row of the phone's list is.
export const LIST_ROW_H = 78;

type Look = { colors: ThemeColors; dark: boolean };

/// The table's head does not scroll: the columns keep their names while the
/// rows move under them.
export function TableHead(props: { colors: ThemeColors }) {
  const cell = (label: string, width?: number) => (
    <Text
      class={width ? "shrink-0 truncate" : "min-w-0 flex-1 truncate"}
      style={{
        width,
        color: props.colors.muted,
        fontSize: contentSize(),
        fontWeight: 500,
      }}
    >
      {label}
    </Text>
  );
  return (
    <View
      class="flex-row items-center"
      style={{
        height: 32,
        gap: TABLE_GAP,
        paddingLeft: TABLE_PAD_X,
        paddingRight: LIBRARY_LIST_PAD,
        borderBottomWidth: 1,
        borderColor: props.colors.border,
      }}
    >
      {cell("Название")}
      {cell("Изменена", TABLE_DATE_W)}
      {cell("Создана", TABLE_DATE_W)}
    </View>
  );
}

const NAMES = [34, 52, 26, 61, 43, 30, 56, 38] as const;
const nameWidth = (row: number, share = 1) =>
  `${Math.round(NAMES[row % NAMES.length]! * share)}%` as const;

/// Rows enough to go past the window's bottom, as those of a library do.
function rowsOf(height: number) {
  const tall = Number(windows()[0]?.state()?.contentBounds?.size?.height ?? 0);
  return Array.from({ length: Math.ceil((tall || 900) / height) }, (_, n) => n);
}

export function TableSkeleton(props: Look) {
  const date = () => (
    <View class="shrink-0" style={{ width: TABLE_DATE_W }}>
      <SkeletonBar dark={props.dark} width={84} size={secondarySize()} />
    </View>
  );
  return (
    <View
      class="min-h-0 flex-1 flex-col overflow-hidden"
      testID="notes-skeleton"
      accessibilityLabel="Загрузка заметок"
    >
      <TableHead colors={props.colors} />
      {rowsOf(TABLE_ROW_H).map((row) => (
        <View
          testID={`skeleton-row-${row}`}
          class="shrink-0 flex-row items-center"
          style={{
            height: TABLE_ROW_H,
            gap: TABLE_GAP,
            paddingLeft: TABLE_PAD_X,
            paddingRight: LIBRARY_LIST_PAD,
            borderBottomWidth: 1,
            borderColor: props.colors.border,
          }}
        >
          <View class="min-w-0 flex-1">
            <SkeletonBar
              dark={props.dark}
              width={nameWidth(row)}
              size={contentSize()}
            />
          </View>
          {date()}
          {date()}
        </View>
      ))}
    </View>
  );
}

export function ListSkeleton(props: Look) {
  return (
    <View
      class="min-h-0 flex-1 flex-col overflow-hidden"
      testID="notes-skeleton"
      accessibilityLabel="Загрузка заметок"
      style={{ padding: LIBRARY_LIST_PAD }}
    >
      {rowsOf(LIST_ROW_H).map((row) => (
        <View
          testID={`skeleton-row-${row}`}
          class="shrink-0"
          style={{ padding: 12, gap: 3 }}
        >
          <SkeletonBar dark={props.dark} width={nameWidth(row)} size={16} />
          <SkeletonBar
            dark={props.dark}
            width={nameWidth(row + 3, 1.5)}
            size={15}
          />
          <SkeletonBar dark={props.dark} width={84} size={13} />
        </View>
      ))}
    </View>
  );
}
