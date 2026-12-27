use serde_json::json;

use crate::store::Note;

/// Additional demo notes appended to the core showcase set so the library list,
/// quick search and recent history have rich, varied material across topics.
pub(super) fn extra_demo_notes() -> Vec<Note> {
    vec![
        Note::demo_doc(
            "demo:architecture",
            "Граница записи в Engine",
            &json!({
                "type": "doc",
                "content": [
                    {"type": "heading", "attrs": {"level": 1}, "content": [{"type": "text", "text": "Почему клиент не открывает SQLite"}]},
                    {"type": "paragraph", "content": [{"type": "text", "text": "Все операции чтения и записи проходят через локальный RPC движка Mundus. Так не возникает конфликтов блокировок и дублирования схемы."}]},
                    {"type": "bulletList", "content": [
                        {"type": "listItem", "content": [{"type": "paragraph", "content": [{"type": "text", "text": "Движок держит engine.lock.json с портом и токеном."}]}]},
                        {"type": "listItem", "content": [{"type": "paragraph", "content": [{"type": "text", "text": "События прилетают по WebSocket и обновляют экраны без опроса."}]}]},
                        {"type": "listItem", "content": [{"type": "paragraph", "content": [{"type": "text", "text": "Демо-режим работает целиком в памяти и ничего не трогает на диске."}]}]},
                    ]},
                ]
            }),
            "2026-11-18T14:20:00.000Z",
        ),
        Note::demo_doc(
            "demo:coffee",
            "Рецепт воронки V60",
            &json!({
                "type": "doc",
                "content": [
                    {"type": "paragraph", "content": [{"type": "text", "text": "Базовый рецепт на одну кружку: 18 г зерна среднего помола на 300 мл воды температурой 93 °C."}]},
                    {"type": "orderedList", "content": [
                        {"type": "listItem", "content": [{"type": "paragraph", "content": [{"type": "text", "text": "Промыть бумажный фильтр горячей водой и прогреть сервер."}]}]},
                        {"type": "listItem", "content": [{"type": "paragraph", "content": [{"type": "text", "text": "Блуминг: влить 50 мл, слегка перемешать, подождать до 0:45."}]}]},
                        {"type": "listItem", "content": [{"type": "paragraph", "content": [{"type": "text", "text": "Второе вливание до 180 мл к 1:20, затем долить до 300 мл к 2:00."}]}]},
                        {"type": "listItem", "content": [{"type": "paragraph", "content": [{"type": "text", "text": "Полное проливание должно закончиться в районе 2:45–3:05."}]}]},
                    ]},
                ]
            }),
            "2026-11-17T08:15:00.000Z",
        ),
        Note::demo_doc(
            "demo:books",
            "Книги на зиму",
            &json!({
                "type": "doc",
                "content": [
                    {"type": "paragraph", "content": [{"type": "text", "text": "Короткий список того, что хочется прочитать до весны без спешки:"}]},
                    {"type": "taskList", "content": [
                        {"type": "taskItem", "attrs": {"checked": true}, "content": [{"type": "paragraph", "content": [{"type": "text", "text": "Роберт Брингхёрст — Основы стиля в типографике"}]}]},
                        {"type": "taskItem", "attrs": {"checked": false}, "content": [{"type": "paragraph", "content": [{"type": "text", "text": "Мартин Клеппман — Высоконагруженные приложения"}]}]},
                        {"type": "taskItem", "attrs": {"checked": false}, "content": [{"type": "paragraph", "content": [{"type": "text", "text": "Дональд Норман — Дизайн привычных вещей"}]}]},
                        {"type": "taskItem", "attrs": {"checked": false}, "content": [{"type": "paragraph", "content": [{"type": "text", "text": "Урсула Ле Гуин — Волшебник Земноморья"}]}]},
                    ]},
                ]
            }),
            "2026-11-16T21:10:00.000Z",
        ),
        Note::demo_doc(
            "demo:travel-oslo",
            "Маршрут: выходные в Осло",
            &json!({
                "type": "doc",
                "content": [
                    {"type": "heading", "attrs": {"level": 2}, "content": [{"type": "text", "text": "День первый"}]},
                    {"type": "paragraph", "content": [{"type": "text", "text": "Оперный театр, прогулка вдоль фьорда до крепости Акерсхус, вечером кофе в Грюнерлёкке."}]},
                    {"type": "heading", "attrs": {"level": 2}, "content": [{"type": "text", "text": "День второй"}]},
                    {"type": "paragraph", "content": [{"type": "text", "text": "Музей Мунка с утра, паром на полуостров Бюгдёй и спокойный ужин у воды."}]},
                ]
            }),
            "2026-11-15T19:00:00.000Z",
        ),
        Note::demo_doc(
            "demo:release-checklist",
            "Чеклист выпуска Atlas",
            &json!({
                "type": "doc",
                "content": [
                    {"type": "taskList", "content": [
                        {"type": "taskItem", "attrs": {"checked": true}, "content": [{"type": "paragraph", "content": [{"type": "text", "text": "Прогнать локальный гейт и экранные тесты"}]}]},
                        {"type": "taskItem", "attrs": {"checked": true}, "content": [{"type": "paragraph", "content": [{"type": "text", "text": "Пересобрать ui/bundle.js и проверить check-bundle"}]}]},
                        {"type": "taskItem", "attrs": {"checked": false}, "content": [{"type": "paragraph", "content": [{"type": "text", "text": "Проверить тёмную и светлую темы на macOS и Windows"}]}]},
                        {"type": "taskItem", "attrs": {"checked": false}, "content": [{"type": "paragraph", "content": [{"type": "text", "text": "Проверить обновление с предыдущей версии"}]}]},
                    ]},
                ]
            }),
            "2026-11-14T16:45:00.000Z",
        ),
        Note::demo_doc(
            "demo:sql-notes",
            "Заметки по SQLite и WAL",
            &json!({
                "type": "doc",
                "content": [
                    {"type": "paragraph", "content": [{"type": "text", "text": "Базовые прагмы для локальной базы десктопного приложения:"}]},
                    {"type": "codeBlock", "attrs": {"language": "sql"}, "content": [{"type": "text", "text": "PRAGMA journal_mode = WAL;\nPRAGMA synchronous = NORMAL;\nPRAGMA foreign_keys = ON;\nPRAGMA busy_timeout = 5000;"}]},
                ]
            }),
            "2026-11-13T11:30:00.000Z",
        ),
        Note::demo_doc(
            "demo:shortcuts",
            "Горячие клавиши",
            &json!({
                "type": "doc",
                "content": [
                    {"type": "bulletList", "content": [
                        {"type": "listItem", "content": [{"type": "paragraph", "content": [{"type": "text", "text": "⌘K — быстрый поиск по заметкам, задачам и дневнику"}]}]},
                        {"type": "listItem", "content": [{"type": "paragraph", "content": [{"type": "text", "text": "⌘\\ — скрыть или показать боковую панель"}]}]},
                        {"type": "listItem", "content": [{"type": "paragraph", "content": [{"type": "text", "text": "⌘, — открыть настройки приложения"}]}]},
                    ]},
                ]
            }),
            "2026-11-12T10:05:00.000Z",
        ),
        Note::demo_doc(
            "demo:training-plan",
            "План тренировок на цикл",
            &json!({
                "type": "doc",
                "content": [
                    {"type": "paragraph", "content": [{"type": "text", "text": "Четыре тренировки в неделю: Push, Pull, Legs и одна лёгкая пробежка по выходным. Прибавка по 2,5 кг в базовых движениях раз в две недели."}]},
                    {"type": "blockquote", "content": [{"type": "paragraph", "content": [{"type": "text", "text": "Главное — регулярность и чистая техника, а не рекорд на каждой тренировке."}]}]},
                ]
            }),
            "2026-11-11T09:40:00.000Z",
        ),
        Note::demo_doc(
            "demo:films",
            "Фильмы на вечер",
            &json!({
                "type": "doc",
                "content": [
                    {"type": "bulletList", "content": [
                        {"type": "listItem", "content": [{"type": "paragraph", "content": [{"type": "text", "text": "Идеальные дни (Вим Вендерс, 2023)"}]}]},
                        {"type": "listItem", "content": [{"type": "paragraph", "content": [{"type": "text", "text": "Прибытие (Дени Вильнёв, 2016)"}]}]},
                        {"type": "listItem", "content": [{"type": "paragraph", "content": [{"type": "text", "text": "Трудности перевода (София Коппола, 2003)"}]}]},
                        {"type": "listItem", "content": [{"type": "paragraph", "content": [{"type": "text", "text": "Отель «Гранд Будапешт» (Уэс Андерсон, 2014)"}]}]},
                    ]},
                ]
            }),
            "2026-11-10T22:15:00.000Z",
        ),
        Note::demo_doc(
            "demo:groceries",
            "Список продуктов",
            &json!({
                "type": "doc",
                "content": [
                    {"type": "taskList", "content": [
                        {"type": "taskItem", "attrs": {"checked": false}, "content": [{"type": "paragraph", "content": [{"type": "text", "text": "Авокадо, черри и руккола"}]}]},
                        {"type": "taskItem", "attrs": {"checked": false}, "content": [{"type": "paragraph", "content": [{"type": "text", "text": "Овсяное молоко и греческий йогурт"}]}]},
                        {"type": "taskItem", "attrs": {"checked": true}, "content": [{"type": "paragraph", "content": [{"type": "text", "text": "Хлеб на закваске"}]}]},
                        {"type": "taskItem", "attrs": {"checked": false}, "content": [{"type": "paragraph", "content": [{"type": "text", "text": "Пармезан и оливковое масло"}]}]},
                    ]},
                ]
            }),
            "2026-11-08T13:00:00.000Z",
        ),
        Note::demo_doc(
            "demo:desk-setup",
            "Рабочее место: заметки по свету",
            &json!({
                "type": "doc",
                "content": [
                    {"type": "paragraph", "content": [{"type": "text", "text": "Тёплая лампа за монитором на 3000K сильно снижает усталость глаз вечером. Экран лучше держать чуть ниже уровня взгляда."}]}
                ]
            }),
            "2026-11-06T18:50:00.000Z",
        ),
        Note::demo_doc(
            "demo:gift-ideas",
            "Идеи подарков",
            &json!({
                "type": "doc",
                "content": [
                    {"type": "bulletList", "content": [
                        {"type": "listItem", "content": [{"type": "paragraph", "content": [{"type": "text", "text": "Маше — керамическая кружка ручной работы или виниловая пластинка"}]}]},
                        {"type": "listItem", "content": [{"type": "paragraph", "content": [{"type": "text", "text": "Папе — хороший термос для прогулок"}]}]},
                        {"type": "listItem", "content": [{"type": "paragraph", "content": [{"type": "text", "text": "Сестре — подписка на аудиокниги и плед"}]}]},
                    ]},
                ]
            }),
            "2026-11-04T15:10:00.000Z",
        ),
    ]
}
