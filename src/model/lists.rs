use super::*;
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum SmartList {
    Week,
    Logbook,
}

/// Index-based twin of [`filter_todos`]: returns positions into `todos`
/// without cloning any `Todo` — the hot path for virtualized lists.
pub fn filter_idx(list: SmartList, todos: &[Todo]) -> Vec<usize> {
    let today = today_key();
    if list == SmartList::Week {
        let week = week_bounds(&today).unwrap_or_else(|| (today.clone(), today.clone()));
        let mut v: Vec<usize> = todos
            .iter()
            .enumerate()
            .filter(|(_, t)| is_overdue(t, &today))
            .map(|(i, _)| i)
            .collect();
        v.sort_by_cached_key(|&i| {
            (
                task_date(&todos[i]).0.unwrap_or_default(),
                todos[i].sort_order,
            )
        });
        let mut due: Vec<usize> = todos
            .iter()
            .enumerate()
            .filter(|(_, t)| in_week_list(t, &week, &today))
            .map(|(i, _)| i)
            .collect();
        due.sort_by_key(|&i| todos[i].sort_order);
        v.extend(due);
        return v;
    }
    let mut v: Vec<usize> = todos
        .iter()
        .enumerate()
        .filter(|(_, t)| match list {
            SmartList::Week => unreachable!(),
            SmartList::Logbook => is_archived(t, &today),
        })
        .map(|(i, _)| i)
        .collect();
    match list {
        SmartList::Logbook => v.sort_by_cached_key(|&i| {
            std::cmp::Reverse(instant_key(todos[i].completed_at.as_deref()))
        }),
        _ => v.sort_by_key(|&i| todos[i].sort_order),
    }
    v
}
