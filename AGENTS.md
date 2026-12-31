# AGENTS.md — Atlas

Atlas desktop app на NSH (задачи и календарь) для Mundus. История репозитория — `atlas-unified`, один крейт
`atlas` (библиотека), который приложение NSH из `ui/` берёт как зависимость. Главная платформа — Windows; macOS собирается и проверяется в CI
вместе с ней, на Linux идёт только гейт. Приложение ставится Engine из GitHub
Releases этого репо.

## Карта

- `src/lib.rs`, `src/host.rs` — вход: модуль NSH `atlas` (`start` отдаёт снимок,
  `nextEvents` — пачки событий, `command` — команды экранов, `graphInput` —
  ввод графа) и отрисовка `atlas.graph`. Окно, меню и выход держат экраны
  (`ui/shell.tsx`) средствами NSH.
- `src/app.rs`, `src/app/` — состояние приложения и связь с хранилищем:
  `engine.rs` (загрузка, ошибки, подписка на события), `actions.rs`,
  `appearance.rs` (тема), `engine_tests.rs`.
- `src/nsh_bridge.rs`, `src/nsh_bridge/` — команды от экранов к Rust и события
  обратно: `games*` — игры,
  `report.submit` — отчёт об ошибке или идее (`report.rs`, `report_logs.rs`:
  окно журнала приложения и вырезание путей и адресов перед отправкой),
  `report.check` — авто-отчёт о сбое при старте (`report_crash.rs`: маркер
  паники, `kind=crash`, анонимный id установки и тумблер в настройках).
  `notes.export-pdf`, `notes.export-markdown` — экспорт заметки: диалог в `note_export.rs`, вёрстка
  страниц PDF в `src/note_pdf.rs` и `src/note_pdf/`; `menu.show` — системное
  меню (`native_menu.rs`, на macOS своё в `native_menu/macos.rs`; со стороны экранов
  `ui/native-menu.ts`).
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
- `src/brand.rs` — имя продукта и папки данных; `src/assets.rs` —
  шрифты для PDF (файлы общие с экранами: `ui/fonts/`).
- `src/palettes.rs`, `src/palettes/shared.rs`, `src/appearance.rs` — палитры и
  тема приложения; экраны берут те же значения из `ui/themes.ts` и
  `ui/shell-theme.ts`.
- `ui/*.tsx` — экраны: `App.tsx` (вход), `shell.tsx` (оболочка), `core.ts` и
  `native.ts` (стык с Rust), `JournalPage.tsx`, `notes.tsx`,
  `games.tsx` с `games-add.tsx`, `game-confirm.tsx`, `game-details.tsx`,
  `settings.tsx` с разделами (`developer-page.tsx`, `dev-settings.tsx`,
  `AtlasAppearanceSettings.tsx`, `update-settings.tsx`, `report-issue.tsx` с
  `report-nsh.ts`). Общий каркас —
  `chrome.tsx`, `kit.tsx`, `modal.tsx`, `glyph.tsx`, `quick-search.tsx`,
  `Mobile.tsx`. Тесты экранов — `ui/*.test.tsx` (`nsh test`).
- `scripts/` — `check-source-size.mjs` (гейт размера), `demo-dev.mjs`,
  `shot.mjs`, `test.sh`, `test-all.sh` (цикл разработки),
  `release.py` (сборка и выпуск), `release_notes.py` (заметки выпуска из
  `changelog/unreleased/`).
- `changelog/unreleased/*.md` — фрагменты изменений, из которых пишутся заметки
  выпуска и `CHANGELOG.md`/`CHANGELOG.ru.md`; формат — `changelog/README.md`.
- `fixtures/engine/` — стенд контракта Engine: payload'ы, которые Atlas
  записывает, байт в байт.
- `docs/` — `atlas-requirements.md`, `games.md` (игры) и `screens/` (снимки
  Android).
- `assets/app-icon/*.icon` — исходники иконки (Icon Composer); все картинки из
  них, включая `windows/`, пишет `scripts/app-icons.py`.
- `windows/`, `build.rs` — иконка Windows.

## Границы

- Все данные идут через операции Engine. Приложение никогда не открывает
  SQLite само (`mundus/docs/write-boundary.md`) и не хранит копию задач.
- Engine ищется по `engine.lock.json`; порядок кандидатов: `MUNDUS_DATA_DIR`,
  `KOSMOS_DATA_DIR`, затем `<config>/Mundus` и `<config>/Kosmos` в официальной
  сборке или только `<config>/Mundus Dev` в любой другой — побеждает первая
  папка с lock-файлом (`src/store/data_dir.rs`, `src/brand.rs`). Старые
  `KOSMOS_*`/`Kosmos` — переходный запас под `MIGRATION(KOS-267)`.

## Живые данные — только из официальной сборки

- Официальная сборка — только та, что собрана с `ATLAS_OFFICIAL_BUILD=1`; его
  ставит один `.github/workflows/release.yml`. `cargo`, `nsh package`,
  `--release` и `scripts/release.py` на своей машине такой сборки не дают. Не
  выставляй переменную у себя иначе как для проверки признака, и такую сборку
  не запускай.
- Неофициальной сборке `<config>/Mundus` и `<config>/Kosmos` закрыты: папка из
  `MUNDUS_DATA_DIR`, ведущая туда (ссылкой, `..`, другим регистром), даёт
  баннер с отказом, а не переход к следующему кандидату.
- Неофициальная сборка берёт lock-файл только с `"official_build": false`
  (поле пишет Engine): скопированный или жёстко связанный живой lock по пути не
  отличить. Нет поля или `true` — тот же отказ. Официальная поле не смотрит:
  Mundus 0.12.2 его не пишет. Не знает, где живые папки, — не пускает никуда.
- Всё, что читает lock-файл или пишет в папку данных, принимает
  `store::data_dir::DataDir`, а не путь. Новый доступ заводи только так.
- У неофициальной сборки свои id (`com.mundus.atlas.dev`, «Atlas Dev» в
  `ui/nsh.json`), папка `Atlas Dev` и нет обновления. Официальные имя, id и
  обновление лежат в `scripts/official-app.json`; `release.py` подставляет их
  только на время официальной упаковки.
- `scripts/release.py verify official|unofficial <папка>` проверяет признак, не
  запуская приложение.
- Демо с `--engine` запускает только Engine, который сам называет себя
  неофициальным (`scripts/engine-binary.mjs`); установленный не берёт никогда.

- Переменные окружения разработки:
  - `ATLAS_DEMO=1` — демо без Engine, ничего не сохраняется; `ATLAS_DEVTASKS=N`
    включает демо (`N` не влияет на набор задач);
  - `ATLAS_ROUTE=<экран>`, `ATLAS_NOTE=<id>` — на чём открыть окно;
  - `ATLAS_WINDOW=x,y,ширина,высота` — место и размер в логических пикселях;
  - `ATLAS_FPS=1` снимает фоновое ограничение кадров;
  - `ATLAS_ALLOW_MULTIPLE=1` разрешает второй экземпляр (по умолчанию второй
    запуск только поднимает уже открытое окно).

  Замеры и служебные ключи:

  - `ATLAS_EMIT_FIXTURES=1` перегенерирует `fixtures/engine/*.json`,
    `ATLAS_THEME_WRITE=1` — `ui/theme.json`;
  - `ATLAS_TEST_CLIENT` читают только тесты переживания перезапуска.
- Без Engine и без `ATLAS_DEMO` приложение открывается с баннером отказа
  хранилища (`ui/engine-banner.tsx`, текст и вид — из `src/store/engine_error.rs`):
  тестовые карточки не появляются, список задач не выглядит пустым, а
  набранное в дневнике или в заметке остаётся в поле; сам отказ уходит в лог
  строкой `[storage] engine error: …`.

## Запуск

```text
just run                       # Engine из <config>/Mundus Dev
MUNDUS_DATA_DIR=<dir> just run # Engine из своей папки; живая не годится
just demo                      # демо без Engine, hot reload (nsh dev)
just package                   # готовое приложение в target/package
mise run demo:engine                       # то же на настоящем Engine с тестовой базой
```

`just demo` — короткая запись для `node scripts/demo-dev.mjs` (`justfile`;
`just` ставится один раз: `brew install just`, `cargo install just` или
`scoop install just`). Скрипт запускает
`nsh dev --auto-reload` в `ui/` с `ATLAS_DEMO=1`: правка экранов обновляет окно
на месте, правка Rust пересобирает крейт и перезапускает окно. `--engine`
берёт настоящий Engine на папке `.dev/engine`, остальные флаги уходят в
`nsh dev`.

CLI `nsh` должен совпадать по версии с `nsh-core` из `Cargo.toml`
(сейчас 0.12.0): старый CLI не знает компонентов вроде `RichEditor` и падает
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

- `just demo` открывает окно на экране: только по слову человека. Окна вне
  экрана у NSH нет, macOS возвращает его обратно.
- Снимок окна: `just shot /tmp/снимок.png` (или `node scripts/shot.mjs`).
  Скрипт находит окно по имени процесса и снимает его через
  `screencapture -l`: снимок настоящий, даже если окно за другим окном.
- UI-тесты — headless (`nsh test`). `nsh test --target macos` поднимает окно
  на экране: без прямой просьбы человека его не запускать.

Виртуальный дисплей штатными средствами macOS не создать: приватный
`CGVirtualDisplay` без нужных прав создаёт объект, но WindowServer его не
включает (проверено: `applySettings` вернул true, дисплея в
`CGGetActiveDisplayList` нет). Отдельный монитор возможен только через
сторонний драйвер вроде BetterDisplay, и это решение человека.

## Мост и экраны

- Готовое приложение собирает `nsh package`: экраны вшиваются в него сами,
  отдельного бандла в репозитории нет. Правка только экранов не пересобирает
  Rust.
- Изменилось состояние — `publish_state`, не изменилось — ничего: экраны шлют
  `appearance.set` после каждого состояния, и лишний ответ замыкает круг.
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
До этой команды агент только коммитит и пушит.
Ни `gh workflow run release.yml`, ни `gh release create|upload|edit|delete`,
ни правка `version` в `Cargo.toml`, ни `scripts/release.py` — без явной
команды.

Пока владелец работает один, обычные правки идут прямо в `main` после
локальной проверки задетого. Крупные и рискованные (данные, хранилище,
обновление, выпуск) — через PR с зелёным CI. Красный `main` чинится следующей
правкой или откатом сразу. Force-push и `--no-verify` запрещены. Push в `main`
запускает проверку, а не релиз.

Каналы (`release.yml`):

Оба канала перед публикацией ждут успешный CI (push) на выпускаемом коммите
(`scripts/ci_gate.py`): упавший, отменённый или отсутствующий прогон — отказ.
Коммит версии своего CI не имеет, за него отвечает родитель.

- **Ночной** — по расписанию (`0 21 * * *`, 00:00 МСК). Собирает пробную
  сборку `vX.Y.Z-nightly.N` и выкладывает её как предварительную: она не
  становится «Latest», версию в `Cargo.toml` не двигает, коммит в ветку не
  делает. Ночь без изменений — выпуска нет.
- **Официальный** — только ручным запуском с каналом `stable`. Он ставит тег
  `vX.Y.Z`, ставит коммит версии и помечает выпуск как «Latest».

Видимое человеку изменение стоит сопроводить фрагментом в
`changelog/unreleased/` (формат — `changelog/README.md`): `kind` — `feature`
или `fix`, `en` и `ru` — готовый текст для человека, а не заголовок коммита.
Фрагмент рекомендован, а не обязателен: у `chore`, `ci`, `docs`, `test` и
`refactor` его обычно нет. Changelog — не гейт релиза: выпуск без фрагментов
проходит и просто не имеет раздела изменений, в теле заметок остаётся только
ссылка на полный список изменений, и заметки никогда не выдумываются из
коммитов. Битый фрагмент пропускается с предупреждением в stderr, и
`python scripts/release_notes.py --release` всё равно завершается успехом.
Официальный выпуск пишет раздел в `CHANGELOG.md` и `CHANGELOG.ru.md` и удаляет
использованные фрагменты в том же коммите версии, только если хотя бы одна
запись отрендерилась; без записей оба файла не трогаются, фрагменты не
удаляются, а коммит версии всё равно выходит. Ночной только рендерит заметки и
ветку не трогает. Строгая проверка `python scripts/release_notes.py --check` —
необязательный локальный линт, релиз её не вызывает. Повторная публикация
после коммита версии идёт без фрагментов: `--release` находит готовый раздел в
обоих changelog-файлах и только рендерит заметки.

Перед ответом «готово» агент проверяет: не запускал ли он сборку, не ставил
ли тег, не менял ли версию. Если запускал без команды — сказать об этом сразу
и предложить откат.

Для проверки работы агент поднимает демо: `just demo`. Это единственный запуск, который разрешён без спроса.

Платного сертификата нет, нотаризации нет, SignPath не подключаем. macOS-бандл
подписывается ad-hoc (`nsh package --sign -` в `scripts/release.py package`),
поэтому Windows показывает SmartScreen, а macOS — Gatekeeper. Шаги для человека живут в `README.md`, раздел «Installing»:
Windows — «More info → Run anyway»; macOS — правый клик → «Open», иначе
«Privacy & Security → Open Anyway», а на «повреждено» —
`xattr -dr com.apple.quarantine /Applications/Atlas.app`. Обещать
нотаризацию или сертификат нельзя.

## Обновления

Атлас обновляет себя сам через `nsh/updater`: проверка, скачивание, проверка
подписи и замена приложения. Своего протокола нет. Сеть даёт движок NSH
(`nsh_engine::net`), ключ и адрес манифеста — файл `nsh-updater.json`.

- Файл в приложение кладёт `nsh package`, замену и перезапуск делает сам NSH.
  Своего кода на Rust для этого нет.
- Экран — `ui/update-settings.tsx` в настройках. Чистые решения —
  `ui/update-model.ts`, мост к `nsh/updater` — `ui/update-nsh.ts`. Канал
  «Пробные версии» лежит в `Storage` под ключом
  `mundus.atlas.updates.channel.v1`.
- При старте обновление спрашивает `ui/update-prompt.tsx`, на том канале,
  что выбран в настройках: «Доступна версия X», «Обновить сейчас» (скачать,
  поставить, перезапустить) или «Пропустить». Пропущенная версия скачивается
  в фоне и встаёт при выходе (`installOnQuit`), как и раньше: без ответа на
  диалог не ставится ничего.
- Публичный ключ подписи — `scripts/official-app.json` → `updater.publicKey`. Секретный
  ключ лежит только в секретах GitHub под именем `ATLAS_UPDATE_SECRET`.
  В репозиторий он не попадает, и в логи его выводить нельзя. Ключ выпущен
  один раз (`nsh keygen`): новая пара ломает доверие у уже установленных
  копий.
- Раскладку пакета пишет `nsh package`: `nsh/app.json` и
  `nsh/assets/nsh-updater.json` лежат рядом с исполняемым файлом, на macOS —
  в `Contents/Resources/nsh`; обновляющий архив держит один каталог верхнего
  уровня (`Atlas.app` или `Atlas`) и исполняемый файл `Atlas`. Это та
  раскладка, которую ждёт `Installation::of`. Имя архива у NSH —
  `Atlas-<версия>-<os>-<arch>.<ext>`; `scripts/release.py package` переименовывает
  его в `atlas-<версия>-<os>-<arch>.<ext>`, собирает из готового `.app` диск
  `Atlas-<версия>.dmg` и Windows-установщик `Atlas-Setup-<версия>.exe` (NSIS),
  а временные файлы NSH (`Atlas.zip`, `Atlas.iss`, `Atlas-setup.exe`) убирает.
- Манифест `latest.json` и подпись `latest.json.sig` пишет
  `scripts/release.py manifest` через `nsh update-manifest`. Нужен CLI NSH
  той же версии, что `nsh-core` из `Cargo.lock` (её читает
  `scripts/nsh_version.py`); в `publish` он скачивается готовым.
- Каналы: стабильный — `releases/latest/download/latest.json` (github
  `ksanrse/atlas`), пробный — тег `nightly`, куда свой манифест кладёт каждый
  выпуск, ночной и официальный: пробный канал включает и релизы. Ночная версия называется `X.Y.Z-nightly.N`: иначе обновление не
  считается новее. Её ставит `release.py set --bundle`.
- Установщик Windows ставит в `%LOCALAPPDATA%\Atlas` без прав
  администратора: приложение может заменить себя только в своей папке.
  Установка в `Program Files` делает `canInstall` ложным — тогда экран
  предлагает скачать выпуск вручную.

## Проверки

Проверка изменений — `.github/workflows/ci.yml` (`CI`): на каждый PR и на push
в `main`. Джобы: `prepare` (правила версий: `python scripts/test_release.py`,
`python scripts/test_release_notes.py`, `python scripts/test_nsh_version.py`),
`check` (`hk check --all`), `Build (x86_64-pc-windows-msvc)`,
`Build (aarch64-apple-darwin)` и `UI tests (nsh)` — тесты экранов. `Build`
на Windows и macOS гоняет `cargo clippy` под платформенным компилятором;
упаковки через `nsh package` в CI нет: её fat-LTO раннер занимает ~15–20
минут на платформу и дублировал бы официальную сборку. Пакет собирается один
раз в `release.yml` (nightly/stable), на macOS с ad-hoc подписью `--sign -`;
отдельной `cargo build --release` сборки нет. Упаковка, DMG, установщик и
Android живут в `release.yml` и на каждый PR не идут. Android собирается без
Rust-крейта: телефонный экран им не пользуется,
поэтому шаг `APK` убирает `dependencies` из `ui/nsh.json` и берёт готовый
рантайм NSH. Linux в матрице сборки нет; на Linux идёт
только гейт.

`UI tests (nsh)` собирает headless-раннер с Rust-крейтом приложения, поэтому
в нём тоже стоят Rust и Linux-зависимости. В обоих workflow каталог сборки
Cargo вынесен в корень (`CARGO_TARGET_DIR`): `nsh test` (и `nsh package` в
релизе) пишет в него, а не в `ui/target`, и `rust-cache` сохраняет собранные
зависимости.
Правка экранов ключ кэша не меняет — в него входят `Cargo.lock` и манифесты,
а не `ui/`.

macOS-сборка `CI` на push в `main` и в PR владельца идёт на его Mac, пока
переменная репозитория `OWN_MAC` равна `on` (`scripts/own-runner/`); вторая
попытка всегда на GitHub. Выпуски собираются только на GitHub. Машина, её гейт
и команды управления — в репозитории `mundus`, `scripts/own-runner/`.

Локальный гейт — `hk` (`hk.pkl`), тот же список, что и в CI. На pre-commit он
лёгкий: `cargo check` вместе с гейтом размера (`scripts/hk-cargo-gate.mjs`),
`cargo fmt --check` и форматтер экранов. На pre-push идёт задетое: шаги Rust и
тесты экранов пропускаются, только если по отличиям от `origin/main` они точно
ни при чём (`scripts/push-skips.mjs`); при сомнении идёт всё. Дешёвые проверки
идут всегда, весь список — `hk check --all` и CI:

```text
cargo install hk --locked && hk install     # один раз на копию
hk run pre-push                             # задетое; всё — hk check --all
```

Гейт: `cargo nextest run --workspace --all-features`, `cargo shear`,
`cargo clippy --workspace --all-targets --all-features -- -D warnings`,
`cargo deny check advisories bans sources`, `cargo fmt --check`,
`bun fmt --check` (встроенный форматтер Bun, нужен 1.4.5 или новее),
`bun scripts/check-source-size.mjs`, `scripts/test-all.sh` (тесты экранов через
`nsh test`).
`cargo-nextest`, `cargo-shear`, `cargo-deny` ставь через `cargo install`.
Не обходи хуки через `--no-verify`.

Rust-тесты — обычные `#[test]` в `src/**/*_tests.rs` и в `#[cfg(test)] mod tests`
рядом с кодом.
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
  `ui/JournalPage.tsx`, `ui/shell.tsx`, `ui/Mobile.tsx`, `ui/notes.tsx`,
  `ui/chrome.tsx`, `src/audio.rs`, `src/nsh_bridge.rs`, `src/store/notes.rs`.
  Список только сокращается: новый код клади в подмодули, а файл из списка
  дели, когда его трогаешь.
- `nsh-core` и `nsh-gpu` закреплены точной версией, той же, что у CLI `nsh`.
  `wgpu` держи той версии, что у `nsh-gpu`: в сборке он должен быть один.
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
- Полный набор: `scripts/test-all.sh`, только перед коммитом, с пределом 15 минут (первый прогон собирает раннер).
- Прямой `nsh test` и `cargo test` блокирует расширение
  `~/.pi/agent/extensions/test-budget`. Оно же блокирует `sleep` дольше 60 с и
  полный набор чаще раза в 20 минут.
- Сначала тест, который воспроизводит ошибку. Потом правка. Потом тот же тест.
  Полный набор — последним.
