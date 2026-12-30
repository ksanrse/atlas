use std::cell::RefCell;
use std::rc::Weak;
use std::time::Duration;

use nsh_core::prelude::{spawn, timer};

use super::Atlas;
use crate::model::Todo;
use crate::store::{Command, EngineError, ErrorKind, Mutation, Reply, Snapshot, Worker};

impl Atlas {
    pub(crate) fn start_storage(&mut self, weak: Weak<RefCell<Atlas>>) {
        if self.demo {
            return;
        }
        self.storage = Some(Worker::start());
        self.reload_storage();
        spawn(async move {
            loop {
                timer(Duration::from_millis(100)).await;
                let Some(agenda) = weak.upgrade() else {
                    break;
                };
                let mut this = agenda.borrow_mut();
                let reply = match this
                    .storage
                    .as_ref()
                    .map(|worker| worker.replies.try_recv())
                {
                    Some(Ok(reply)) => Some(reply),
                    Some(Err(std::sync::mpsc::TryRecvError::Disconnected)) => {
                        this.storage = None;
                        this.storage_busy = false;
                        this.storage_save_busy = false;
                        this.storage_ready = false;
                        this.storage_error =
                            Some("Соединение с Engine завершено. Перезапустите приложение.".into());
                        crate::nsh_bridge::publish_state(&this);
                        break;
                    }
                    _ => None,
                };
                if let Some(reply) = reply {
                    this.on_storage_reply(reply);
                }
            }
        });
    }

    pub(crate) fn reload_storage(&mut self) {
        if self.storage_busy {
            return;
        }
        self.storage_ready = false;
        self.storage_error = None;
        self.send_storage(Command::Load);
    }

    /// The Engine announced a change to what this app reads. Reload quietly:
    /// the current list stays on screen (`storage_ready` is not cleared) and a
    /// second event during the load only asks for one more pass.
    pub(crate) fn refresh_storage(&mut self) {
        if self.storage_busy {
            self.storage_dirty = true;
            return;
        }
        self.send_storage(Command::Load);
    }

    pub(crate) fn send_storage(&mut self, command: Command) -> bool {
        let save = matches!(command, Command::Save(_));
        if self
            .storage
            .as_ref()
            .is_some_and(|worker| worker.commands.send(command).is_ok())
        {
            self.storage_busy = true;
            self.storage_save_busy = save;
            true
        } else {
            self.storage_error =
                Some("Соединение с Engine завершено. Перезапустите приложение.".into());
            self.storage_ready = false;
            false
        }
    }

    pub(crate) fn can_save(&mut self) -> bool {
        if self.demo {
            return true;
        }
        if !self.storage_ready {
            self.storage_error.get_or_insert_with(|| {
                format!("Подключитесь к {} и обновите список.", crate::brand::NAME)
            });
            return false;
        }
        true
    }

    pub(super) fn queue_mutation(&mut self, mutation: Mutation) {
        if let Some(pending) = self
            .pending_mutations
            .iter_mut()
            .find(|pending| pending.todo.id == mutation.todo.id)
        {
            *pending = mutation;
        } else {
            self.pending_mutations.push_back(mutation);
        }
        self.flush_mutation();
    }

    fn flush_mutation(&mut self) {
        if self.storage_ready && !self.storage_busy {
            if let Some(mutation) = self.pending_mutations.pop_front() {
                self.send_storage(Command::Save(Box::new(mutation)));
            }
        }
    }

    pub(super) fn on_storage_reply(&mut self, reply: Reply) {
        if matches!(reply, Reply::Changed) {
            if let Some(worker) = &self.storage {
                worker.acknowledge_change();
            }
            self.refresh_storage();
            crate::nsh_bridge::publish_state(self);
            return;
        }
        self.storage_busy = false;
        self.storage_save_busy = false;
        match reply {
            Reply::Loaded(Ok(snapshot)) => self.load_snapshot(snapshot),
            Reply::Loaded(Err(error)) => self.fail_load(error),
            Reply::Saved(mutation, Ok(())) => {
                self.accept_todo(mutation.todo);
                if let Some(next) = mutation.next {
                    self.accept_todo(next);
                }
                self.storage_error = None;
            }
            Reply::Saved(_, Err(error)) => self.fail_write(error),
            Reply::Changed => unreachable!("handled without clearing the busy flag"),
        }
        self.flush_mutation();
        if self.storage_dirty && !self.storage_busy {
            self.storage_dirty = false;
            self.refresh_storage();
        }
        crate::nsh_bridge::publish_state(self);
    }

    fn load_snapshot(&mut self, snapshot: Snapshot) {
        self.todos = snapshot.todos;
        self.projects = snapshot.projects;
        self.storage_ready = true;
        self.storage_error = None;
    }

    fn fail_load(&mut self, error: EngineError) {
        eprintln!("[storage] engine error: {error}");
        self.storage_error = Some(error.message());
    }

    fn fail_write(&mut self, error: EngineError) {
        eprintln!("[storage] engine error: {error}");
        self.storage_error = Some(error.message());
        if error.kind == ErrorKind::Conflict {
            self.reload_storage();
        }
    }

    pub(super) fn accept_todo(&mut self, todo: Todo) {
        if let Some(stored) = self.todos.iter_mut().find(|stored| stored.id == todo.id) {
            *stored = todo;
        } else {
            self.todos.push(todo);
        }
    }
}
