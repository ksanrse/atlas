# AGENTS.md — Atlas

Atlas desktop app на GPUI и NSH (задачи и календарь) для Mundus. История репозитория — `atlas-unified`, один бинарный
крейт `atlas`. Главная платформа — Windows; macOS собирается и проверяется в CI
вместе с ней, на Linux идёт только гейт. Приложение ставится Engine из GitHub
Releases этого репо.

## Карта

- `src/main.rs` — окно и его окружение: размер и место из `ATLAS_WINDOW` или
  `ATLAS_OFFSCREEN`, горячие клавиши, меню macOS (`src/macos_menu.rs`), рамка
  окна на Windows (`src/win_chrome.rs`).
- `src/background.rs` — запуск в фоне (`ATLAS_OFFSCREEN` или сценарий e2e): на
  macOS такой процесс не попадает в Dock и не может стать активным.
- `src/app.rs`, `src/app/` — состояние приложения и связь с хранилищем:
  `engine.rs` (загрузка, ошибки, подписка на события), `actions.rs`,
  `appearance.rs` (тема), `engine_tests.rs` (единственные тесты
  `#[gpui::test]`).
- `src/nsh_bridge.rs`, `src/nsh_bridge/` — команды от экранов к Rust и события
  обратно: `games*` — игры, `benchmark*` — замеры, `toggle*` — переключатель,
  `report.submit` — отчёт об ошибке или идее (`report.rs`, `report_logs.rs`:
  окно журнала приложения и вырезание путей и адресов перед отправкой),
  `report.check` — авто-отчёт о сбое при старте (`report_crash.rs`: маркер
  паники, `kind=crash`, анонимный id установки и тумблер в настройках).
  `notes.export-pdf`, `notes.export-markdown` — экспорт заметки: диалог в `note_export.rs`, вёрстка
  страниц PDF в `src/note_pdf.rs` и `src/note_pdf/`; `menu.show` — системное
  меню (`native_menu.rs`, на macOS своё в `native_menu/macos.rs`; со стороны экранов
  `ui/native-menu.ts`).
- `src/nsh_host.rs`, `src/e2e/` — хост NSH и сценарии e2e (только с фичей
  `e2e`).
- `src/model.rs`, `src/model/` — модель задач и проектов (`Todo`, `Project`),
  демо-данные и разбор вставленного текста.
- `src/store.rs`, `src/store/` — всё общение с Engine: `transport.rs` (читает
  `engine.lock.json`, шлёт `POST /v1/rpc`), `mapping.rs` (задача),
  `projects.rs`, `journal.rs`, `notes.rs`, `live.rs` (события WebSocket),
  `worker.rs` (поток хранилища), `payload_fixtures.rs` (payload'ы для
  `fixtures/engine/`).
- `src/link_preview.rs`, `src/link_preview/` — название и иконка сайта для
  ссылки в заметке (команда `link.preview`, ответ `linkPreview`): запрет
  частных адресов (`address.rs`), пределы запроса (`fetch.rs`), разбор страницы,
  иконка в PNG и кэш на диске.
- `src/games.rs` — поиск exe для игр; `src/audio.rs` — запись и воспроизведение
  голоса.
- `src/brand.rs` — имя продукта и папки данных; `src/update.rs` —
  автообновление; `src/assets.rs` — шрифты; `src/bench_cli.rs` — CLI замеров.
- `src/logging.rs` — файловый лог nsh (`app.log` и `app.1.log`… в папке
  приложения): его путь экраны читают как `process.logFile`, а отчёты
  прикладывают (`src/nsh_bridge/report_logs.rs`). Ставит его только хост:
  десктопные раннеры nsh делают это сами, Atlas — здесь.
- `src/palettes.rs`, `src/palettes/shared.rs`, `src/appearance.rs` — палитры и
  тема приложения; экраны берут те же значения из `ui/themes.ts` и
  `ui/shell-theme.ts`.
- `ui/*.tsx` — экраны: `App.tsx` (оболочка), `JournalPage.tsx`, `notes.tsx`,
  `games.tsx` с `games-add.tsx`, `game-confirm.tsx`, `game-details.tsx`,
  `settings.tsx` с разделами (`developer-page.tsx`, `dev-settings.tsx`,
  `AtlasAppearanceSettings.tsx`, `update-settings.tsx`, `report-issue.tsx` с
  `report-nsh.ts`). Общий каркас —
  `chrome.tsx`, `kit.tsx`, `modal.tsx`, `glyph.tsx`, `quick-search.tsx`,
  `Mobile.tsx`. Тесты экранов — `ui/*.test.tsx` (`nsh test`).
- `scripts/` — `check-source-size.mjs` (гейт размера), `demo-dev.mjs`,
  `demo-watch.mjs`, `shot.mjs`, `test.sh`, `test-all.sh` (цикл разработки),
  `release.py` (сборка и выпуск).
- `fixtures/engine/` — стенд контракта Engine: payload'ы, которые Atlas
  записывает, байт в байт.
- `docs/` — `atlas-requirements.md`, `games.md` (игры) и `screens/` (снимки
  Android).
- `windows/`, `build.rs` — иконка. Манифест в exe кладёт `gpui-pre`: свой второй
  RT_MANIFEST роняет линковку MSVC с CVT1100 «duplicate resource».

## Границы

- Все данные идут через операции Engine. Приложение никогда не открывает
  SQLite само (`mundus/docs/write-boundary.md`) и не хранит копию задач.
- Engine ищется по `engine.lock.json`; порядок кандидатов: `MUNDUS_DATA_DIR`,
  `KOSMOS_DATA_DIR`, `<config>/Mundus`, `<config>/Kosmos` — побеждает первая
  папка с lock-файлом (`src/store/transport.rs`, `src/brand.rs`). Старые
  `KOSMOS_*`/`Kosmos` — переходный запас под `MIGRATION(KOS-267)`.
  Папку с недоступным Engine приложение не пропускает: пустая `MUNDUS_DATA_DIR`
  без lock-файла отдаст окно живой папке `Mundus` в конфиге.
- Переменные окружения разработки:
  - `ATLAS_DEMO=1` — демо без Engine, ничего не сохраняется; `ATLAS_DEVTASKS=N`
    включает демо (`N` не влияет на набор задач);
  - `ATLAS_ROUTE=<экран>`, `ATLAS_NOTE=<id>` — на чём открыть окно;
  - `ATLAS_OFFSCREEN=1` — окно вне экрана и без фокуса;
    `ATLAS_WINDOW=x,y,ширина,высота` — место и размер в логических пикселях;
  - `ATLAS_FPS=1` снимает фоновое ограничение кадров;
  - `ATLAS_ALLOW_MULTIPLE=1` разрешает второй экземпляр (по умолчанию второй
    запуск только поднимает уже открытое окно).

  Замеры и служебные ключи:

  - `ATLAS_BENCH_ROLE`, `ATLAS_BENCH_CLI`, `ATLAS_BENCH_EXIT`,
    `ATLAS_BENCH_PROGRESS`, `ATLAS_BENCH_NO_FOCUS` — замеры;
  - `ATLAS_EMIT_FIXTURES=1` перегенерирует `fixtures/engine/*.json`,
    `ATLAS_THEME_WRITE=1` — `ui/theme.json`;
  - `ATLAS_NSH_DEV_SERVER` действует только в сборке с фичей `dev` (её включает
    демо-скрипт); `ATLAS_E2E`, `ATLAS_E2E_OUT` — сценарии e2e (фича `e2e`);
  - `ATLAS_TEST_CLIENT` читают только тесты переживания перезапуска.
- Без Engine и без `ATLAS_DEMO` приложение открывается с баннером отказа
  хранилища (`ui/engine-banner.tsx`, текст и вид — из `src/store/engine_error.rs`):
  тестовые карточки не появляются, список задач не выглядит пустым, а
  набранное в дневнике или в заметке остаётся в поле; сам отказ уходит в лог
  строкой `[storage] engine error: …`.

## Запуск

```text
cargo run                                   # против живого Engine
MUNDUS_DATA_DIR=<dir> cargo run             # другая папка данных
ATLAS_DEMO=1 cargo run                     # без Engine
just demo                                  # демо + hot reload UI (nsh dev)
mise run demo:engine                       # то же на настоящем Engine с тестовой базой
```

`just demo` — короткая запись для `node scripts/demo-dev.mjs` (`justfile`;
`just` ставится один раз: `brew install just`, `cargo install just` или
`scoop install just`). Скрипт поднимает
`nsh dev --server-only` в `ui/` на порту 8790, если порт свободен, и запускает
Atlas с `ATLAS_DEMO=1` и `ATLAS_NSH_DEV_SERVER`; выход из Atlas гасит сервер,
поднятый скриптом. Клиент dev-сервера живёт за фичей `dev`: скрипт передаёт
`--features dev`, а `cargo run`, `just run` и релизная сборка идут без неё и
берут экраны из вшитого `ui/bundle.js`.
Флаги: `--restart` (перезапустить dev-сервер), `--no-server` (сервер уже
поднят вручную), `--port N`, `--release`, `--watch`.
`--engine` (`mise run demo:engine`) вместо демо в памяти поднимает настоящий
Engine на папке `.dev/engine` и наполняет её из `scripts/demo-seed.mjs`; `--reset`
наполняет заново. Движок не собирается: берётся `MUNDUS_ENGINE_BIN`, затем
`../mundus/target/debug`, затем установленный Mundus. Он гаснет вместе с демо.
`--watch` следит за тем, что вшивается в бинарник (`src/`, `assets/`,
`windows/`, `build.rs`, `Cargo.toml`): правка пересобирает и перезапускает
окно. `ui/` под слежением не нуждается — его пересобирает dev-сервер
(`scripts/demo-watch.mjs`). Окно, упавшее само (например, hot reload не
пережил правку на уровне модуля и хост умер с кодом 1), поднимается обратно
без вмешательства; три падения подряд за минуту — и скрипт останавливается.
Логи: `.dev-logs/atlas-nsh-server.log`.

CLI `nsh` должен совпадать по версии с `nsh-base`, который линкует хост
(сейчас 0.10.0): старый CLI не знает компонентов вроде `RichEditor` и падает
на «`nsh/base` has no export». Скрипт берёт `~/.nsh/bin/nsh`, если он
есть, иначе `nsh` из `PATH`; путь можно задать через `NSH_BIN`. Версия одна
на всю сборку: `scripts/nsh_version.py` читает её из `Cargo.lock`, по ней
`UI tests (nsh)` ставит CLI, а `Build (android)` берёт тег `vX.Y.Z` в
`longbridge/nsh`. Своей константы в workflow нет.
`ATLAS_ROUTE=notes` открывает окно сразу на нужной странице.

Engine берётся из репозитория `mundus` (`ksanrse/mundus`). В его корне:

```text
pnpm run dev -- --engine-only --data-dir DIR
```

Тот же `DIR` отдай приложению через `MUNDUS_DATA_DIR`. Файл
`engine.lock.json` в этой папке — всё, что нужно Atlas, чтобы найти движок.

На Linux нужен `ld.lld` в `PATH` (`.cargo/config.toml`). Релизная сборка на
Windows требует `fxc.exe` из Windows SDK в `PATH` или `GPUI_FXC_PATH`:
шейдеры вшиваются при сборке.

## Экран человека

Рабочий стол, фокус, клавиатура и мышь принадлежат человеку. Агент их не
забирает: не активирует окна, не двигает курсор, не переключает Space.

- Демо для проверки: `just demo-off` (это `node scripts/demo-dev.mjs
  --offscreen`). Окно уходит за край экрана (`ATLAS_OFFSCREEN=1`) и не берёт
  фокус, поэтому человек продолжает работу.
- Снимок окна: `just shot /tmp/снимок.png` (или `node scripts/shot.mjs`).
  Скрипт находит окно по имени процесса и снимает его через
  `screencapture -l`: снимок настоящий, даже если окно за другим окном или
  вне экрана.
- UI-тесты — headless (`nsh test`). `nsh test --target macos` поднимает окно
  на экране: без прямой просьбы человека его не запускать.
- Показать приложение человеку — только по его слову: `just demo` без
  `--offscreen`.

Виртуальный дисплей штатными средствами macOS не создать: приватный
`CGVirtualDisplay` без нужных прав создаёт объект, но WindowServer его не
включает (проверено: `applySettings` вернул true, дисплея в
`CGGetActiveDisplayList` нет). Отдельный монитор возможен только через
сторонний драйвер вроде BetterDisplay, и это решение человека.

## Мост и экраны

- `ui/bundle.js` — собранный файл, руками не править: его пишет
  `nsh build` (`cd ui && nsh build -o . .`), а хост вшивает эту копию в
  бинарник. После сборки удали `ui/assets/` и верни `ui/capabilities.json`
  в его компактный вид, если бандл их переписал.
- `nsh dev` перезагружает только экраны. Команды моста — Rust в
  `src/nsh_bridge.rs` и `src/nsh_bridge/*.rs`: их правка требует
  `cargo build --bin atlas` и перезапуска окна. Пока exe запущен, линкер не
  может его заменить (`error: failed to remove file`).
- Новая команда бесполезна, пока её имя не добавлено в `match`-диспетчер в
  `src/nsh_bridge.rs`. Ветка `_ => {}` глотает вызов молча: ни ошибки, ни
  строки в логе. Так уже терялись `games.browse-folder` и `games.launch`.
- nsh реактивен как Solid: тело компонента выполняется один раз. Сигнал читай
  только в JSX (атрибут или ребёнок): значение, снятое в теле в `const`,
  замирает на моменте монтирования.
- Ширина — это кадр, а не стиль: `transition` её не анимирует. Расширение
  модалки делает `LayoutAnimation.configureNext(LayoutAnimation.create(…))`
  перед сменой состояния; `transform` и `opacity` анимируются и обычным
  `transitionProperty`.
- В модалке (`ui/modal.tsx`) футер — один ряд: `w-full`, распорка или подсказка
  рядом выбивают последнюю кнопку из дерева доступности. Затемнение — сосед
  карточки, а не её предок: иначе нажатие внутри карточки закрывает окно.
- Демо, замеры и тесты пишут только в свою папку данных (`MUNDUS_DATA_DIR`),
  а не в папку установленного Mundus.

## Релизы

Правило человека, без исключений: **официальный релиз выпускается только с его
согласия**. Согласие — отдельная прямая команда в этом чате («выпускай релиз
vX.Y.Z»). Молчание, «выглядит готовым», зелёный CI и «осталось только
выпустить» — не согласие.

Версию бампает, тег ставит и официальный релиз публикует только человек.
До этой команды агент делает ровно две вещи: коммит и `git push` в свою ветку.
Ни `gh workflow run release.yml`, ни `gh release create|upload|edit|delete`,
ни правка `version` в `Cargo.toml`, ни `scripts/release.py` — без явной
команды.

**В основную ветку агент не пушит.** Работа идёт в ветке по номеру задачи,
сливает человек. Push в `main` запускает проверку, а не релиз, но правило
прежнее: последнее слово за человеком.

Каналы (`release.yml`):

- **Ночной** — по расписанию (`0 21 * * *`, 00:00 МСК). Собирает пробную
  сборку `vX.Y.Z-nightly.N` и выкладывает её как предварительную: она не
  становится «Latest», версию в `Cargo.toml` не двигает, коммит в ветку не
  делает. Ночь без изменений — выпуска нет.
- **Официальный** — только ручным запуском с каналом `stable`. Он ставит тег
  `vX.Y.Z`, ставит коммит версии и помечает выпуск как «Latest».

Перед ответом «готово» агент проверяет: не запускал ли он сборку, не ставил
ли тег, не менял ли версию. Если запускал без команды — сказать об этом сразу
и предложить откат.

Для проверки работы агент поднимает демо: `just demo` (или `cargo run` с
`ATLAS_DEMO=1`). Это единственный запуск, который разрешён без спроса.

Платного сертификата нет, нотаризации нет, SignPath не подключаем. macOS-бандл
подписывается ad-hoc (`codesign --force --deep --sign -` в
`scripts/release.py`), поэтому Windows показывает SmartScreen, а macOS —
Gatekeeper. Шаги для человека живут в `README.md`, раздел «Installing»:
Windows — «More info → Run anyway»; macOS — правый клик → «Open», иначе
«Privacy & Security → Open Anyway», а на «повреждено» —
`xattr -dr com.apple.quarantine /Applications/Atlas.app`. Обещать
нотаризацию или сертификат нельзя.

## Обновления

Атлас обновляет себя сам через `nsh/updater`: проверка, скачивание, проверка
подписи и замена приложения. Своего протокола нет. Сеть даёт движок NSH
(`nsh_engine::net`), ключ и адрес манифеста — файл `nsh-updater.json`.

- `src/update.rs` отдаёт этот файл движку (`Bundle::updater_config`). Он же
  ждёт прежний процесс после перезапуска. При выходе он зовёт
  `nsh_core::restart::run_at_exit`, затем `spawn_after_exit`, если человек
  выбрал перезапуск. Команда выхода — `app.quit` у `atlas.bridge`.
- Работа выхода висит на `app.on_app_quit`. Код после `app.run` её не
  получит: на macOS приложение завершается внутри AppKit, и `app.run` не
  возвращается. Код после него остаётся запасным путём для других платформ.
  Повторный вызов отсекает флаг в `src/update.rs`.
- Экран — `ui/update-settings.tsx` в настройках. Чистые решения —
  `ui/update-model.ts`, мост к `nsh/updater` — `ui/update-nsh.ts`. Канал
  «Пробные версии» лежит в `Storage` под ключом
  `mundus.atlas.updates.channel.v1`.
- При старте обновление спрашивает `ui/update-prompt.tsx`, на том канале,
  что выбран в настройках: «Доступна версия X», «Обновить сейчас» (скачать,
  поставить, перезапустить) или «Пропустить». Пропущенная версия скачивается
  в фоне и встаёт при выходе (`installOnQuit`), как и раньше: без ответа на
  диалог не ставится ничего.
- Публичный ключ подписи — `ui/nsh.json` → `updater.publicKey`. Секретный
  ключ лежит только в секретах GitHub под именем `ATLAS_UPDATE_SECRET`.
  В репозиторий он не попадает, и в логи его выводить нельзя. Ключ выпущен
  один раз (`nsh keygen`): новая пара ломает доверие у уже установленных
  копий.
- Раскладка пакета — та, что ждёт `Installation::of`: `nsh/app.json` и
  `nsh/assets/nsh-updater.json` рядом с exe, на macOS — в
  `Contents/Resources/nsh`. Архив обновления держит один каталог верхнего
  уровня. Имя архива — `atlas-<версия>-<os>-<arch>.<ext>`. Всё это пишет
  `scripts/release.py package`.
- Манифест `latest.json` и подпись `latest.json.sig` пишет
  `scripts/release.py manifest` через `nsh update-manifest`. Нужен CLI NSH
  той же версии, что `nsh-base`; в `publish` он скачивается готовым.
- Каналы: стабильный — `releases/latest/download/latest.json` (github
  `ksanrse/atlas`), пробный — тег `nightly`, куда ночная сборка кладёт свой
  манифест. Ночная версия называется `X.Y.Z-nightly.N`: иначе обновление не
  считается новее. Её ставит `release.py set --bundle`.
- Установщик Windows ставит в `%LOCALAPPDATA%\Atlas` без прав
  администратора: приложение может заменить себя только в своей папке.
  Установка в `Program Files` делает `canInstall` ложным — тогда экран
  предлагает скачать выпуск вручную.

## Проверки

Проверка изменений — `.github/workflows/ci.yml` (`CI`): на каждый PR и на push
в `main`. Джобы: `prepare` (правила версий: `python scripts/test_release.py`,
`python scripts/test_release_notes.py`), `check` (`hk check --all`),
`Build (x86_64-pc-windows-msvc)`, `Build (aarch64-apple-darwin)` и
`UI tests (nsh)` — тесты экранов. Сборка Windows и macOS без `--release`:
релизная сборка, упаковка и Android живут в `release.yml` и на каждый PR не
идут. Linux в матрице сборки нет; на Linux идёт только гейт.

Локальный гейт — `hk` (`hk.pkl`), тот же список, что и в CI. На pre-commit он
лёгкий: `cargo check` вместе с гейтом размера (`scripts/hk-cargo-gate.mjs`),
`cargo fmt --check` и форматтер экранов. Полный гейт идёт на pre-push:

```text
cargo install hk --locked && hk install     # один раз на копию
hk run pre-push                             # или hk check --all
```

Гейт: `cargo nextest run --workspace --all-features`, `cargo shear`,
`cargo clippy --workspace --all-targets --all-features -- -D warnings`,
`cargo deny check advisories bans sources`, `cargo fmt --check`,
Гейт: `cargo nextest run --workspace --all-features`, `cargo shear`,
`cargo clippy --workspace --all-targets --all-features -- -D warnings`,
`cargo deny check advisories bans sources`, `cargo fmt --check`,
`bun fmt --check` (встроенный форматтер Bun, нужен 1.4.5 или новее),
`bun scripts/check-source-size.mjs`, `scripts/test-all.sh` (тесты экранов через
`nsh test`) и `node scripts/check-bundle.mjs` (свежесть `ui/bundle.js`).
`cargo-nextest`, `cargo-shear`, `cargo-deny` ставь через `cargo install`.
Не обходи хуки через `--no-verify`.

Правка любого файла в `ui/` требует пересобрать `ui/bundle.js` и закоммитить
его в том же изменении: `cd ui && nsh build -o . .`. В бинарник вшивается
именно этот файл, а шаг `bundle` сравнивает его байты с исходниками экранов.
Устаревший файл роняет гейт, а не выпуск.

Rust-тесты — обычные `#[test]` в `src/**/*_tests.rs` и в `#[cfg(test)] mod tests`
рядом с кодом; `#[gpui::test]` есть только в `src/app/engine_tests.rs`.
Экраны проверяют `ui/*.test.tsx` через `nsh test`, без окна на экране.

### Cargo

На машине разработчика стоит только форк `huacnlee/cargo`. `cargo --version`
печатает `1.101.0 … (huacnlee/cargo 0.102.0-4)`. Стокового cargo нет.

- Бинарник форка лежит в `~/.local/opt/cargo-fork/bin/cargo`. Ссылки и обёртки
  на него стоят в `~/.cargo/bin`, `/opt/homebrew/bin` и
  `/opt/homebrew/opt/rustup/bin`.
- `rustc`, `rustfmt`, `clippy-driver` берутся из rustup. Версию задаёт
  `rust-toolchain.toml` (сейчас 1.100.1).
- Не ставь mbx и Homebrew rust (`brew install rust`). Они возвращают стоковый
  cargo и отключают общий кэш.
- Общий кэш зависимостей — `~/.cargo/targets/shared-deps`. Его включает строка
  `[env] CARGO_SHARED_DEPS = "1"` в `~/.cargo/config.toml`. Без неё сборка идёт
  в локальную `target/`.
- `cargo +<toolchain>` не работает: этот режим делал прокси rustup. Вместо него
  `RUSTUP_TOOLCHAIN=<toolchain> cargo …`.
- `brew upgrade rustup` возвращает стоковый прокси. После обновления замени
  `/opt/homebrew/Cellar/rustup/*/libexec/bin/cargo` обёрткой с одной строкой:
  `exec "$HOME/.local/opt/cargo-fork/bin/cargo" "$@"`.

## Правила кода

- Мёртвый код удаляй сразу, вместе с тестами только на него. Не используй
  `#[allow(dead_code)]` и не добавляй `-A …` в clippy (`hk.pkl`, `ci.yml`).
- Размер файла: с 300 строк — предупреждение, с 500 — гейт падает
  (`scripts/check-source-size.mjs`). Исключения (`GRANDFATHERED` там же) —
  `ui/JournalPage.tsx`, `ui/App.tsx`, `ui/Mobile.tsx`, `ui/notes.tsx`,
  `ui/chrome.tsx`, `src/audio.rs`, `src/nsh_bridge.rs`, `src/store/notes.rs`.
  Список только сокращается: новый код клади в подмодули, а файл из списка
  дели, когда его трогаешь.
- `gpui` (псевдоним `gpui-kit`) и `gpui-component` закреплены точными
  версиями (`=1.0.0`, вместе с транзитивным `gpui-base`). Их диктует nsh:
  0.10.0 требует `gpui-fast 0.1.23`, а тот приходит только с gpui-kit 1.0 —
  две версии gpui в одной сборке и есть ошибка типов. Поднимать пины надо
  вместе с остальными приложениями на gpui: `dictation` и соседние
  репозитории. У них свои пины. Сборка одного приложения от расхождения не
  ломается. `[patch.crates-io]` в `Cargo.toml` патчит один крейт:
  `gpui-fast-windows` из `vendor/` — фикс vsync-воркера 0.1.23 (окно
  оставалось чёрным, пока его не перетащишь; тот же фикс в Mundus, коммит
  78d197035). Когда выйдет опубликованный релиз с фиксом, патч и `vendor/`
  удалить.
- `gpu-allocator 0.28` принимает `windows` от 0.53 до 0.62, а `wgpu-hal 30/31`
  собраны против 0.62. Cargo может выбрать другой диапазон, и тогда Windows
  падает в `wgpu-hal` с «multiple different versions of crate `windows`».
  После `cargo update` проверь `Cargo.lock`: у `gpu-allocator` должно быть
  `windows 0.62.2`.
- В `[profile.release]` `debug-assertions` должен оставаться `false`:
  иначе gpui-pre-windows не скомпилирует шейдеры (комментарий в `Cargo.toml`).
- Цвета и шрифты — только через токены темы (`palettes.rs`, `ui/themes.ts`).
  Сохраняй клавиатурный доступ, фокус и доступные имена элементов.
- Подписки, таймеры и слушатели снимай при уничтожении окна или view.
- Реактивность nsh: тело компонента выполняется один раз на маунт, а
  JSX-выражения (дети и пропсы) пересчитываются при изменении сигналов, которые
  они читают. Читай сигналы в JSX-выражениях, а не в константах тела — иначе
  структурные части (метки кнопок, условные блоки) застынут. Компонент,
  вернувший null на маунте, больше не перерисовывается: монтируй условно из
  родителя (`{visible() && <View/>}`).
- Строки интерфейса — русские; смотри соседние экраны.

## Тесты

Прогон тестов — самый дорогой шаг в этой работе. Трассировка сессии показала:
82% времени ушло на `nsh test`, потому что полный набор запускался после каждой
правки.

- Один точечный прогон: `scripts/test.sh "<часть имени теста>"` (около 10 с).
- Полный набор: `scripts/test-all.sh`, только перед коммитом, с пределом 180 с.
- Прямой `nsh test` и `cargo test` блокирует расширение
  `~/.pi/agent/extensions/test-budget`. Оно же блокирует `sleep` дольше 60 с и
  полный набор чаще раза в 20 минут.
- Сначала тест, который воспроизводит ошибку. Потом правка. Потом тот же тест.
  Полный набор — последним.
