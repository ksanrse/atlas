mod actions;
mod appearance;
mod engine;

use std::cell::RefCell;
use std::rc::{Rc, Weak};

use nsh_core::prelude::{blocking, spawn};

use crate::appearance::Response;
use crate::host::Events;
use crate::model::Todo;
use crate::store::Worker;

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
    /// Where the state goes when it changes.
    pub(crate) events: Events,
}

impl Atlas {
    pub(crate) fn new(events: Events) -> Self {
        let demo = std::env::var("ATLAS_DEMO").as_deref() == Ok("1")
            || std::env::var("ATLAS_DEVTASKS")
                .ok()
                .and_then(|value| value.parse::<usize>().ok())
                .is_some()
            || cfg!(test);
        // The Engine's appearance arrives on a blocked worker; the window opens
        // with the defaults and takes the stored one when it lands.
        let appearance = Self::default_appearance();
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
            events,
        };
        agenda.receive_appearance(appearance);
        agenda
    }

    /// Starts the storage poll and, outside the demo, the appearance read.
    pub(crate) fn start(this: &Rc<RefCell<Self>>) {
        let demo = this.borrow().demo;
        if !demo {
            let weak = Rc::downgrade(this);
            spawn(async move {
                let response = blocking(crate::appearance::load).await.ok().flatten();
                if let Some(response) = response {
                    let Some(agenda) = weak.upgrade() else {
                        return;
                    };
                    agenda.borrow_mut().receive_appearance(response);
                    let agenda = agenda.borrow();
                    crate::nsh_bridge::publish_state(&agenda);
                }
            });
        }
        let weak: Weak<RefCell<Self>> = Rc::downgrade(this);
        this.borrow_mut().start_storage(weak);
    }
}
