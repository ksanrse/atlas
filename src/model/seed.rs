use super::*;
// Seed data (src/dev/seed.ts + src/dev/pseudoCalendar.ts)
// ---------------------------------------------------------------------------

pub fn new_todo(id: impl Into<String>, title: &str) -> Todo {
    todo(id, title)
}

pub(crate) fn todo(id: impl Into<String>, title: &str) -> Todo {
    Todo {
        id: id.into(),
        title: title.into(),
        notes: None,
        scheduled_date: None,
        is_today: false,
        is_someday: false,
        status: Status::Inbox,
        is_completed: false,
        completed_at: None,
        is_trashed: false,
        created_at: String::new(),
        project_id: None,
        sort_order: 0,
    }
}

fn scheduled(id: &str, title: &str, days: i64, project: Option<&str>) -> Todo {
    let mut t = todo(id, title);
    t.status = Status::Todo;
    t.scheduled_date = Some(day_key(days));
    t.project_id = project.map(str::to_owned);
    t
}

fn today_todo(id: &str, title: &str, project: Option<&str>) -> Todo {
    let mut t = todo(id, title);
    t.status = Status::Todo;
    t.is_today = true;
    t.project_id = project.map(str::to_owned);
    t
}

fn someday(id: &str, title: &str, project: Option<&str>) -> Todo {
    let mut t = todo(id, title);
    t.status = Status::Todo;
    t.is_someday = true;
    t.project_id = project.map(str::to_owned);
    t
}

fn done(id: &str, title: &str, days: i64, hour: u32, min: u32, project: Option<&str>) -> Todo {
    let mut t = todo(id, title);
    t.status = Status::Done;
    t.is_completed = true;
    t.completed_at = Some(iso_at(days, hour, min));
    t.scheduled_date = Some(day_key(days));
    t.project_id = project.map(str::to_owned);
    t
}

fn with_notes(mut t: Todo, notes: &str) -> Todo {
    t.notes = Some(notes.to_owned());
    t
}

/// The projects the demo tasks belong to.
pub fn seed_projects() -> Vec<Project> {
    [
        ("dev-proj-release", "Релиз"),
        ("dev-proj-home", "Дом"),
        ("dev-proj-health", "Здоровье"),
    ]
    .into_iter()
    .zip(0..)
    .map(|((id, title), sort_order)| Project {
        id: id.to_owned(),
        title: title.to_owned(),
        status: 0,
        sort_order,
    })
    .collect()
}

pub fn seed_todos() -> Vec<Todo> {
    let mut v: Vec<Todo> = vec![
        // Inbox
        with_notes(
            todo("dev-inbox-1", "Перечитать бриф по лендингу"),
            "Обратить внимание на секцию про ценообразование.",
        ),
        todo("dev-inbox-2", "Записаться к стоматологу"),
        todo("dev-inbox-3", "Идея: виджет погоды в сайдбаре"),
        todo("dev-inbox-4", "Подобрать новый рюкзак для ноутбука"),
        with_notes(
            todo("dev-inbox-5", "Узнать тарифы на облачный бэкап"),
            "Сравнить Backblaze B2 и Hetzner Storage Box.",
        ),
        todo("dev-inbox-6", "Сохранить контакты мастера по велосипедам"),
        todo("dev-inbox-7", "Проверить список книг на зиму"),
        // Today
        today_todo("dev-today-1", "Созвон по дизайну", Some("dev-proj-release")),
        scheduled(
            "dev-today-2",
            "Отправить инвойс клиенту",
            0,
            Some("dev-proj-release"),
        ),
        today_todo("dev-today-evening", "Почитать главу книги", None),
        scheduled(
            "dev-recurring-1",
            "Поливать цветы",
            0,
            Some("dev-proj-home"),
        ),
        with_notes(
            today_todo(
                "dev-today-3",
                "Проверить сборку macOS на чистой установке",
                Some("dev-proj-release"),
            ),
            "Убедиться, что меню, иконка и автообновление подхватываются без ошибок.",
        ),
        scheduled(
            "dev-today-4",
            "Купить кофе в зёрнах и овсяное молоко",
            0,
            Some("dev-proj-home"),
        ),
        // Overdue
        scheduled("dev-overdue-1", "Вернуть правки по макетам", -1, None),
        scheduled(
            "dev-overdue-2",
            "Обновить сертификат локального прокси",
            -2,
            Some("dev-proj-release"),
        ),
        scheduled(
            "dev-overdue-3",
            "Отнести посылку на почту",
            -3,
            Some("dev-proj-home"),
        ),
        // This week
        scheduled(
            "dev-checklist-1",
            "Подготовить демо для команды",
            1,
            Some("dev-proj-release"),
        ),
        scheduled(
            "dev-week-2",
            "Ревью PR по навигации",
            2,
            Some("dev-proj-release"),
        ),
        scheduled("dev-week-3", "Оплатить интернет", 3, Some("dev-proj-home")),
        scheduled("dev-week-4", "Купить подарок Маше", 4, None),
        scheduled(
            "dev-week-5",
            "Сдать анализы утром натощак",
            2,
            Some("dev-proj-health"),
        ),
        scheduled(
            "dev-week-6",
            "Настроить регулярный экспорт заметок",
            5,
            Some("dev-proj-release"),
        ),
        scheduled(
            "dev-week-7",
            "Заменить фильтр в кувшине для воды",
            6,
            Some("dev-proj-home"),
        ),
        // Upcoming / Next week+
        scheduled("dev-next-week-1", "Запланировать отпуск", 8, None),
        scheduled(
            "dev-next-week-2",
            "Продлить абонемент в зал",
            10,
            Some("dev-proj-health"),
        ),
        scheduled(
            "dev-next-week-3",
            "Подготовить заметки к квартальному ретро",
            12,
            Some("dev-proj-release"),
        ),
        scheduled(
            "dev-next-week-4",
            "Проверить страховку на квартиру",
            15,
            Some("dev-proj-home"),
        ),
        // Someday
        someday(
            "dev-someday-1",
            "Собрать домашний кинотеатр",
            Some("dev-proj-home"),
        ),
        someday(
            "dev-someday-2",
            "Попробовать написать небольшой синтезатор на Rust",
            None,
        ),
        someday(
            "dev-someday-3",
            "Разобрать архив фотографий за 2023–2025 годы",
            Some("dev-proj-home"),
        ),
        someday(
            "dev-someday-4",
            "Пройти курс по цветокоррекции в DaVinci",
            None,
        ),
        // Done
        done(
            "dev-done-today",
            "Утренняя планёрка",
            0,
            9,
            30,
            Some("dev-proj-release"),
        ),
        done("dev-done-yesterday", "Позвонить в банк", -1, 14, 0, None),
        done(
            "dev-done-3",
            "Обновить зависимости и проверить CI",
            -2,
            16,
            15,
            Some("dev-proj-release"),
        ),
        done(
            "dev-done-4",
            "Забрать очки из оптики",
            -3,
            18,
            40,
            Some("dev-proj-home"),
        ),
        done(
            "dev-done-5",
            "Синхронизировать тренировки из Hevy",
            -4,
            20,
            10,
            Some("dev-proj-health"),
        ),
        // Trash
        {
            let mut t = todo("dev-trash-1", "Черновик: старый план переезда");
            t.is_trashed = true;
            t
        },
        {
            let mut t = todo("dev-trash-2", "Дубликат задачи про инвойс");
            t.is_trashed = true;
            t
        },
    ];
    let created = Local::now().to_rfc3339();
    for (i, t) in v.iter_mut().enumerate() {
        t.created_at = created.clone();
        t.sort_order = i as i32;
    }
    v
}
