mod actions;
mod appearance;
mod engine;
#[cfg(all(test, feature = "e2e"))]
mod engine_tests;

use crate::appearance::Response;
use crate::model::Todo;
use crate::store::Worker;
use gpui::Context;

pub(crate) struct Atlas {
    pub(crate) demo: bool,
    pub(crate) storage: Option<Worker>,
    pub(crate) storage_ready: bool,
    pub(crate) storage_busy: bool,
    /// A save in flight: the one state in which closing the window would lose
    /// a write. A load never blocks closing.
    pub(crate) storage_save_busy: bool,
    /// A live Engine event arrived while a load was in flight; reload again
    /// instead of dropping it.
    pub(crate) storage_dirty: bool,
    pub(crate) pending_mutations: std::collections::VecDeque<crate::store::Mutation>,
    pub(crate) storage_error: Option<String>,
    pub(crate) todos: Vec<Todo>,
    /// Read with the tasks; the graph draws them.
    pub(crate) projects: Vec<crate::model::Project>,
    pub(crate) current_route: String,
    pub(crate) sidebar_visible: bool,
    pub(crate) appearance: Option<Response>,
    pub(crate) theme_sel: u8,
    pub(crate) theme_idx: usize,
}

impl Atlas {
    pub(crate) fn new(cx: &mut Context<Self>) -> Self {
        let demo = std::env::var("ATLAS_DEMO").as_deref() == Ok("1")
            || std::env::var("ATLAS_DEVTASKS")
                .ok()
                .and_then(|value| value.parse::<usize>().ok())
                .is_some()
            || cfg!(test);
        crate::win_chrome::trace("atlas new begin");
        // The Engine's appearance used to load synchronously here and could
        // block the first frame for seconds; it arrives on a background
        // thread now and is applied when it lands.
        let appearance = Self::default_appearance();
        crate::win_chrome::trace("appearance loaded");
        let mut agenda = Self {
            demo,
            storage: None,
            storage_ready: demo,
            storage_busy: false,
            storage_save_busy: false,
            storage_dirty: false,
            pending_mutations: Default::default(),
            storage_error: None,
            todos: if demo {
                crate::model::seed_todos()
            } else {
                Vec::new()
            },
            projects: if demo {
                crate::model::seed_projects()
            } else {
                Vec::new()
            },
            current_route: "journal".into(),
            sidebar_visible: true,
            appearance: None,
            theme_sel: 0,
            theme_idx: 0,
        };
        agenda.receive_appearance(appearance);
        crate::win_chrome::trace("appearance received");
        if !demo {
            cx.spawn(async move |this, cx| {
                let response = cx
                    .background_executor()
                    .spawn(async move { crate::appearance::load() })
                    .await;
                if let Some(response) = response {
                    let _ = this.update(cx, |agenda, cx| {
                        agenda.receive_appearance(response);
                        cx.notify();
                    });
                }
            })
            .detach();
        }
        agenda.start_storage(cx);
        crate::win_chrome::trace("storage started");
        agenda
    }
}
