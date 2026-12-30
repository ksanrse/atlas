import { Input } from "nsh/base";
import { computed, effect, signal, Text, View } from "nsh";
import { Button } from "./kit";
import type { ThemeColors } from "./themes";
import { gameLibrary, guessTitle, visibleGameCards } from "./game-library";
import { AddGamesDialog } from "./games-add";
import { ConfirmGameDialog } from "./game-confirm";
import { Modal } from "./modal";
import { GameDetailsDialog, MetadataChoicesDialog } from "./game-details";
import { forgetRecent, rememberRecent } from "./recent";

export type ProgramUsage = {
  name: string;
  process: string;
  path: string;
  foregroundMs: number;
  sessions: number;
  lastSeenAt: string;
};
export type { GameCandidate, GameCard } from "./game-library";

export const livePrograms = signal<ProgramUsage[]>([]);
const searchQuery = signal("");
const fromDrop = signal(false);
const selectedGameId = signal<string | null>(null);
const pendingAddOpen = computed(() => gameLibrary.pendingAdd() !== null);
export function openGameDetails(item: { id: string; title: string }) {
  selectedGameId.set(item.id);
  rememberRecent({ kind: "game", id: item.id, title: item.title });
}

export function pathFromDrop(uri: string) {
  const decoded = decodeURIComponent(uri);
  const stripped = decoded
    .replace(/^file:\/*(?=[A-Za-z]:)/, "")
    .replace(/^file:\/\//, "");
  return stripped.replaceAll("/", "\\");
}

function usageFor(path: string, programs: ProgramUsage[]) {
  const key = path.replaceAll("/", "\\").toLowerCase();
  const file = key.split("\\").pop() ?? "";
  const stem = file.replace(/\.exe$/i, "").replace(/\.lnk$/i, "");
  return programs.find((program) => {
    const process = program.process.toLowerCase();
    const programPath = program.path.replaceAll("/", "\\").toLowerCase();
    return (
      programPath === key ||
      process === file ||
      process === stem ||
      process === `${stem}.exe`
    );
  });
}

function visibleCards() {
  return visibleGameCards(gameLibrary.cards(), searchQuery());
}

function libraryCount() {
  return visibleGameCards(gameLibrary.cards(), "").length;
}

function emptyTitle() {
  if (searchQuery().trim()) return "Игры не найдены";
  if (gameLibrary.libraryState() === "loading")
    return "Загружаем библиотеку игр…";
  if (gameLibrary.libraryState() === "error")
    return "Не удалось загрузить библиотеку";
  return "Игр нет";
}

function showEmptyAdd() {
  return (
    !searchQuery().trim() &&
    gameLibrary.libraryState() === "ready" &&
    libraryCount() === 0
  );
}

function formatTime(ms: number) {
  const minutes = Math.floor(ms / 60000);
  if (minutes < 1) return "меньше минуты";
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return hours < 1
    ? `${rest} мин`
    : rest
      ? `${hours} ч ${rest} мин`
      : `${hours} ч`;
}

export function GamesLibrary(props: {
  colors: ThemeColors;
  pickedExes: string[];
  pickSource: string;
  onPick: (path: string) => void;
  onBrowse: () => void;
  onBrowseFolder: () => void;
  onLaunch: (path: string) => void;
  onClearPick: () => void;
}) {
  effect(() => {
    const picked = props.pickedExes;
    if (!picked.length) return;
    gameLibrary.closeAddDialog();
    if (picked.length !== 1) return;
    gameLibrary.beginConfirm(picked[0], props.pickSource, !fromDrop());
    fromDrop.set(false);
    props.onClearPick();
  });
  return (
    <View
      class="flex-1"
      onFileDrop={(event) => {
        const path = pathFromDrop(event.uris[0] ?? "");
        if (path) {
          fromDrop.set(true);
          props.onPick(path);
        }
      }}
    >
      {libraryCount() > 0 && (
        <View class="flex-row items-center px-7 pt-3">
          <Input
            value={searchQuery()}
            onChange={(e) => searchQuery.set(e.value)}
            placeholder="Поиск игр"
            accessibilityLabel="Поиск игр"
            class="h-9 min-w-0 flex-1 rounded-lg px-3 text-[15px]"
            style={{
              backgroundColor: props.colors.card,
              color: props.colors.foreground,
              placeholderColor: props.colors.muted,
            }}
          />
        </View>
      )}
      {gameLibrary.launchError() && (
        <Text
          class="px-7 pt-2 text-[13px]"
          style={{ color: props.colors.muted }}
        >
          {gameLibrary.launchError()}
        </Text>
      )}
      {visibleCards().length === 0 && (
        <View class="flex-1 items-center justify-center px-7">
          <Text class="text-[16px]" style={{ color: props.colors.foreground }}>
            {emptyTitle()}
          </Text>
          {gameLibrary.libraryState() === "error" && gameLibrary.error() ? (
            <Text
              class="mt-2 text-center text-[14px]"
              style={{ color: props.colors.muted }}
            >
              {gameLibrary.error()}
            </Text>
          ) : null}
          {gameLibrary.libraryState() === "error" && (
            <View
              onPress={() => gameLibrary.reloadLibrary()}
              role="button"
              accessibilityLabel="Повторить загрузку игр"
              class="mt-4 h-9 items-center justify-center rounded-[10px] px-4"
              hoverStyle={{ opacity: 0.88 }}
              style={{
                borderWidth: 1,
                borderColor: props.colors.border,
                cursor: "pointer",
              }}
            >
              <Text
                class="text-[15px]"
                style={{ color: props.colors.foreground }}
              >
                Повторить
              </Text>
            </View>
          )}
          {showEmptyAdd() && (
            <View
              onPress={() => gameLibrary.openAddDialog()}
              role="button"
              accessibilityLabel="Добавить игру"
              class="mt-4 h-9 items-center justify-center rounded-[10px] px-4"
              style={{
                backgroundColor: props.colors.foreground,
                cursor: "pointer",
              }}
              hoverStyle={{ opacity: 0.88 }}
            >
              <Text
                class="text-[15px]"
                style={{ color: props.colors.background }}
              >
                Добавить игру
              </Text>
            </View>
          )}
        </View>
      )}
      <Each of={visibleCards()}>
        {(card) => {
          const item = card();
          const usage = usageFor(item.exePath, livePrograms());
          const byline =
            item.metadataStatus === "loading"
              ? "Загружаем метаданные…"
              : item.developers?.join(" · ") ||
                item.genres?.slice(0, 2).join(" · ");
          return (
            <View
              class="mx-7 h-14 flex-row items-center border-b"
              style={{ borderColor: props.colors.border }}
            >
              <View
                onPress={() => openGameDetails(item)}
                role="button"
                accessibilityLabel={`Подробнее: ${item.title}`}
                class="min-w-0 flex-1"
              >
                <Text
                  class="text-[16px]"
                  style={{ color: props.colors.foreground }}
                >
                  {item.title}
                </Text>
                <Text class="text-[14px]" style={{ color: props.colors.muted }}>
                  {byline ||
                    (usage
                      ? `${formatTime(usage.foregroundMs)} · ${usage.sessions} сесс.`
                      : "Время ещё не посчитано")}
                </Text>
              </View>
              <Button
                label="Запустить"
                colors={props.colors}
                onPress={() => props.onLaunch(item.exePath)}
                className="border-0 px-0 py-0"
                style={{
                  backgroundColor: "transparent",
                  borderColor: "transparent",
                }}
              />
            </View>
          );
        }}
      </Each>
      {pendingAddOpen() ? (
        <ConfirmGameDialog colors={props.colors} />
      ) : (
        gameLibrary.addOpen() && (
          <AddGamesDialog
            colors={props.colors}
            onBrowse={props.onBrowse}
            onBrowseFolder={props.onBrowseFolder}
          />
        )
      )}
      {props.pickedExes.length > 1 && (
        <Modal
          title="Какой файл запускать"
          colors={props.colors}
          onDismiss={props.onClearPick}
        >
          {props.pickedExes.map((path) => (
            <Button
              label={guessTitle(path)}
              colors={props.colors}
              onPress={() => {
                gameLibrary.beginConfirm(path, props.pickSource, true);
                props.onClearPick();
              }}
              className="border-0 px-0 py-0"
              style={{
                backgroundColor: "transparent",
                borderColor: "transparent",
              }}
            />
          ))}
          <Button
            label="Отмена"
            colors={props.colors}
            onPress={props.onClearPick}
            className="mt-3 border-0 px-0 py-0"
            style={{
              backgroundColor: "transparent",
              borderColor: "transparent",
            }}
          />
        </Modal>
      )}
      {selectedGameId() &&
        gameLibrary.cards().find((card) => card.id === selectedGameId()) && (
          <GameDetailsDialog
            card={gameLibrary
              .cards()
              .find((card) => card.id === selectedGameId())!}
            colors={props.colors}
            onClose={() => selectedGameId.set(null)}
            onSetImage={(source) => {
              const card = gameLibrary
                .cards()
                .find((item) => item.id === selectedGameId());
              if (card) gameLibrary.setImage(card.exePath, source);
            }}
          />
        )}
      {!selectedGameId() && gameLibrary.metadataChoices() && (
        <MetadataChoicesDialog
          choices={gameLibrary.metadataChoices()!}
          colors={props.colors}
          onChoose={gameLibrary.chooseMetadata}
          onClose={() => gameLibrary.metadataChoices.set(null)}
        />
      )}
    </View>
  );
}
