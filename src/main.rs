#![windows_subsystem = "windows"]
mod app;
mod appearance;
mod assets;
mod audio;
mod background;
mod bench_cli;
mod brand;
#[cfg(feature = "e2e")]
mod e2e;
mod games;
mod leave;
mod link_preview;
mod logging;
#[cfg(target_os = "macos")]
mod macos_menu;
mod model;
mod note_pdf;
mod nsh_bridge;
mod nsh_host;
mod palettes;
mod store;
mod update;
mod win_chrome;
use gpui::{
    actions, px, size, App, AppContext, Bounds, KeyBinding, Styled, WindowBounds, WindowOptions,
};
#[cfg(target_os = "windows")]
use gpui_fast_backend as _;
use nsh_platform_gpui::{App as NshApp, Bundle};

/// How much the screens' script may hold. NSH allows 256 MB unless told
/// otherwise, and a library of 100 000 linked notes, handed over as one value,
/// needs about 370. The rest of NSH's limits stay: a script that holds the
/// thread for two seconds is still stopped.
const SCRIPT_MEMORY: usize = 1 << 30;

/// `ATLAS_OFFSCREEN=1` parks the window far outside the desktop so automated
/// soak runs (FPS/scroll benchmarks) don't pop a window on the user's screen.
/// DWM still composes it, so frame pacing stays representative. The window
/// never takes the focus either: the person keeps the keyboard and the front
/// window while an agent drives the app behind them.
fn window_bounds(cx: &mut App) -> Bounds<gpui::Pixels> {
    if background::requested() {
        gpui::bounds(
            gpui::point(px(-20000.), px(-20000.)),
            size(px(1440.), px(900.)),
        )
    } else if let Some(bounds) = placed_bounds() {
        bounds
    } else {
        Bounds::centered(None, size(px(1440.), px(900.)), cx)
    }
}

/// `ATLAS_WINDOW=x,y,width,height` in logical pixels. The benchmark director
/// passes it so the guest window opens immediately to the right of the checklist.
fn placed_bounds() -> Option<Bounds<gpui::Pixels>> {
    let raw = std::env::var("ATLAS_WINDOW").ok()?;
    let values: Vec<f32> = raw
        .split(',')
        .filter_map(|part| part.trim().parse().ok())
        .collect();
    if values.len() != 4 || values[2] < 1.0 || values[3] < 1.0 {
        return None;
    }
    Some(gpui::bounds(
        gpui::point(px(values[0]), px(values[1])),
        size(px(values[2]), px(values[3])),
    ))
}

use app::Atlas;
use assets::font_bytes;

const WINDOW_TITLE: &str = "Atlas";

actions!(atlas, [Quit, MinimizeWindow, HideApp]);

/// Standard macOS/desktop window shortcuts. The GPUI window sees keys before
/// AppKit's menu bar, so these bindings ensure ⌘Q, ⌘M and ⌘H always work.
///
/// ⌘W is deliberately not one of them: the app's own keymap closes the tab
/// being read, and asks the host to close the window when it was the last one
/// (`ui/App.tsx`). Bound here, it took the key before the screens ever saw it
/// and closed the window over the tab. Left alone, the key still reaches the
/// menu bar's «Закрыть» when nothing in the app claims it.
fn install_window_keys(cx: &mut App) {
    cx.bind_keys([
        KeyBinding::new("cmd-q", Quit, None),
        KeyBinding::new("ctrl-q", Quit, None),
        KeyBinding::new("cmd-m", MinimizeWindow, None),
        KeyBinding::new("cmd-h", HideApp, None),
    ]);
    cx.on_action(|_: &Quit, cx: &mut App| leave::quit(cx));
    cx.on_action(|_: &HideApp, cx: &mut App| cx.hide());
    cx.on_action(|_: &MinimizeWindow, cx: &mut App| {
        if let Some(handle) = cx.active_window() {
            let _ = handle.update(cx, |_, window, _| window.minimize_window());
        }
    });
}

fn atlas_window_options(cx: &mut App) -> WindowOptions {
    WindowOptions {
        window_bounds: Some(WindowBounds::Windowed(window_bounds(cx))),
        // The page is a rounded card with a sidebar beside it: squeezed past
        // this, it stops being a page and becomes a stripe.
        window_min_size: Some(size(px(800.), px(600.))),
        focus: !background::requested() && std::env::var_os("ATLAS_BENCH_NO_FOCUS").is_none(),
        // Windows adaptive pacing owns the background cap and input wakeup.
        // A second focus-only cap would throttle unfocused interaction.
        inactive_frame_interval: if cfg!(target_os = "windows")
            || std::env::var("ATLAS_FPS").is_ok()
        {
            None
        } else {
            Some(std::time::Duration::from_micros(33_333))
        },
        titlebar: Some(gpui::TitlebarOptions {
            // Same as Manager (KOS-368): a title at creation goes through
            // changeWindowsItem: before AppKit tracks the window, so the
            // Dock gets a phantom entry and the real window's close,
            // minimize and zoom stop being the system's buttons.
            title: None,
            appears_transparent: true,
            // The lights stand on the bar's own line, not above it: gpui pins
            // their group to the window's top edge with `y` of air above and
            // below it, and each button starts `y` up from the group's bottom,
            // so a 14pt light is centred `y + 7` from that edge — 25pt here —
            // and `x` puts the first light's centre `x + 7` = 25pt from the
            // left edge. The controls beside them ride the same 25pt line
            // (`TITLEBAR_TOP_PAD` in `ui/chrome.tsx` raises their line from
            // 28pt to meet it), the way the Rex reference lines the lights
            // and the toolbar icons up on one line.
            traffic_light_position: Some(gpui::point(px(18.), px(18.))),
        }),
        // Atlas claims the titlebar strip so interactive controls sit on the
        // traffic-light line without AppKit double-click delay; empty bar
        // double-clicks route to `window.titlebar_double_click()`.
        app_owns_titlebar_drag: true,
        ..Default::default()
    }
}

/// Opens the Atlas window, then runs `opened` with its handle and the agenda
/// entity. 0.9 builds the window on a later turn of the foreground executor and
/// hands it back through a task, so what the window holds arrives there rather
/// than on the way out: blocking on that task would wait on work this thread is
/// the one to run.
fn open_atlas_window(
    cx: &mut App,
    opened: impl FnOnce(&mut App, gpui::AnyWindowHandle, gpui::Entity<Atlas>) + 'static,
) {
    let created = std::rc::Rc::new(std::cell::RefCell::new(None));
    let slot = created.clone();
    let options = atlas_window_options(cx);
    win_chrome::trace("open_window begin");
    let opening = cx.open_window(options, move |window, cx| {
        win_chrome::trace("window builder begin");
        // The platform window is already ordered in when this closure runs,
        // so set_title only renames the entry AppKit added itself.
        window.set_window_title(window_title());
        let agenda = cx.new(Atlas::new);
        win_chrome::trace("agenda new");
        *slot.borrow_mut() = Some(agenda.clone());
        // Shell keeps the FPS meter outside Atlas's subtree; the
        // sidebar and content own their independent caches.
        let recorder = nsh_host::Recorder::default();
        let nsh = cx.new(|cx| {
            let initial = nsh_bridge::initial_snapshot(agenda.read(cx));
            let demo = agenda.read(cx).demo;
            // NSH 0.7 mounts a plain JS root by default in a *desktop
            // window of its own*; Atlas draws the app inside the host
            // window it made (its own custom title bar, sidebar and all),
            // so the root goes inline. Without this, the app opens a
            // second OS window with the system's title bar and the host
            // window stays empty.
            let options = nsh_platform_gpui::AppOptions {
                inline_root: true,
                limits: nsh_engine::Limits {
                    memory_bytes: SCRIPT_MEMORY,
                    ..Default::default()
                },
                ..Default::default()
            };
            let view = nsh_platform_gpui::AppView::new(options, window, cx);
            win_chrome::trace("appview new");
            // The store thread fills it, the graph page draws from it.
            let graph_feed = nsh_bridge::Feed::default();
            view.register_component(
                "atlas.bridge",
                std::rc::Rc::new({
                    let agenda = agenda.clone();
                    let feed = graph_feed.clone();
                    move |context| {
                        Box::new(nsh_bridge::AtlasBridge::new(
                            context,
                            agenda.clone(),
                            demo,
                            feed.clone(),
                        ))
                    }
                }),
            );
            view.register_component(
                "atlas.toggle",
                std::rc::Rc::new(|context| {
                    Box::new(nsh_bridge::toggle::ToggleSwitch::new(context))
                }),
            );
            view.register_component(
                "atlas.graph",
                std::rc::Rc::new(move |context| {
                    Box::new(nsh_bridge::graph::NoteGraph::new(
                        context,
                        graph_feed.clone(),
                    ))
                }),
            );
            view.register_component(
                "atlas.graph.legend",
                std::rc::Rc::new(|context| {
                    Box::new(nsh_bridge::graph_legend::GraphLegend::new(context))
                }),
            );
            view.register_component(
                "atlas.shortcut",
                std::rc::Rc::new({
                    let recorder = recorder.clone();
                    move |context| Box::new(nsh_host::ShortcutListener::mount(&recorder, context))
                }),
            );
            win_chrome::trace("components registered");
            view.on_error(|message| eprintln!("Atlas nsh: {message}"));
            // Dev server: the UI comes from `nsh dev` and hot reloads; the
            // initial snapshot still rides in as a host param. The client
            // lives behind nsh's `dev` feature, which only the demo turns
            // on, so a release binary has no hot reload to connect to and
            // loads the bundle it was built with.
            #[cfg(feature = "dev")]
            if let Ok(url) = std::env::var("ATLAS_NSH_DEV_SERVER") {
                let mut params = serde_json::Map::new();
                params.insert("atlas".into(), initial.clone());
                view.host().set_params(params);
                view.connect_dev_server(url, cx);
                return view;
            }
            // The precompiled bytecode loads in milliseconds where compiling
            // the JS source took seconds; the initial state rides as a host
            // param instead of a global the source used to define.
            let mut params = serde_json::Map::new();
            params.insert("atlas".into(), initial);
            view.host().set_params(params);
            // The update file the release lays beside the executable: the
            // engine reads it for `nsh/updater`, and the installer compares
            // the very bytes it has with the ones on disk before it swaps
            // the app. A development run has none, and then the screen shows
            // no update check at all.
            win_chrome::trace("bundle bytecode ready");
            // SAFETY: the bytecode is this app's own `ui/bundle.nshc`, built by
            // the pinned nsh CLI (scripts/nsh_version.py) for this runtime's
            // BYTECODE_VERSION; CI (check-bundle) keeps it in sync with the
            // sources the JS would come from.
            let mut bundle =
                unsafe { Bundle::bytecode(include_bytes!("../ui/bundle.nshc").to_vec()) };
            bundle.updater_config = update::config().map(Into::into);
            view.load(NshApp::Js(bundle));
            win_chrome::trace("bundle loaded");
            view
        });
        let view = cx.new(|cx| nsh_host::AtlasShell::new(recorder, agenda, nsh, window, cx));
        // gpui-component widgets (Input, menus) require a ui::Root window layer.
        let root = cx.new(|cx| gpui_component::Root::new(view, window, cx));
        // Root paints an opaque theme background over the whole window;
        // Atlas's own root owns the window background so the sidebar
        // acrylic/mica material can show through.
        root.update(cx, |root, _| {
            root.style().background = Some(gpui::transparent_black().into());
        });
        root
    });
    cx.spawn(async move |cx| {
        let window = match opening.await {
            Ok(window) => window,
            Err(error) => {
                eprintln!("Atlas window: {error}");
                return;
            }
        };
        let agenda = created.borrow_mut().take().expect("window builder ran");
        cx.update(|cx| opened(cx, window.into(), agenda));
    })
    .detach();
}

fn window_title() -> &'static str {
    if std::env::var("ATLAS_BENCH_ROLE").as_deref() == Ok("guest") {
        "Atlas — проверка"
    } else {
        WINDOW_TITLE
    }
}

fn main() {
    if let bench_cli::Boot::Exit(code) = bench_cli::boot() {
        std::process::exit(code);
    }
    std::panic::set_hook(Box::new(|info| {
        // The marker the next start reads: a run that ends on a panic is a crash
        // the reports send about by themselves (`src/nsh_bridge/report_crash.rs`).
        nsh_bridge::note_crash(&format!("panic {info}"));
        win_chrome::trace(&format!("panic {info}"));
    }));
    win_chrome::trace("start");
    // An update that started this run: the instance it replaced must be gone
    // before the single-instance lock is free.
    win_chrome::trace("boot");
    update::wait_for_replaced_process();
    win_chrome::trace("replaced-process waited");
    if !win_chrome::claim_single_instance() {
        win_chrome::trace("start: another Atlas is already running");
        return;
    }
    // The rolling file the screens read as `process.logFile` and the reports
    // attach. After the crash marker's hook above: the logger takes the hook in
    // place as the one it chains to, so a panic writes the file and the marker
    // both (`src/logging.rs`, `src/nsh_bridge/report_crash.rs`).
    logging::install();
    win_chrome::trace("logging");
    // NSH 0.6 defaults to nsh/base's core part only (for Rust-only apps);
    // JS hosts register the full nsh/base set so RichEditor, Popover, etc. load.
    nsh_platform_gpui::set_ui_sets(vec![nsh_base::registry()]);
    #[cfg(target_os = "macos")]
    leave::macos::install();
    let app = gpui::application();
    #[cfg(target_os = "macos")]
    let app = background::macos::before_launch(app);
    app.on_reopen(|cx: &mut App| {
        if cx.windows().is_empty() {
            open_atlas_window(cx, |_, _, _| {});
        }
        cx.activate(true);
    });
    app.run(|cx: &mut App| {
        #[cfg(target_os = "macos")]
        background::macos::launched();
        // A quit ends the process inside AppKit on macOS, before `run` returns:
        // the update staged for the way out installs here, while the app still
        // has a host to do it. The subscription lives as long as the app.
        std::mem::forget(cx.on_app_quit(|_| {
            update::finish_exit();
            std::future::ready(())
        }));
        leave::install(cx);
        gpui_component::init(cx);
        win_chrome::trace("gpui component init");
        cx.text_system()
            .add_fonts(font_bytes())
            .expect("failed to load embedded fonts");
        win_chrome::trace("fonts loaded");

        install_window_keys(cx);
        let background = background::requested();
        let no_focus = std::env::var_os("ATLAS_BENCH_NO_FOCUS").is_some();
        open_atlas_window(cx, move |cx, window, agenda| {
            win_chrome::trace("window opened");
            // After the window exists: AppKit draws the menu bar for the app, and
            // the items it carries (⌘Q, ⌘W, ⌘H) are the system's own.
            #[cfg(target_os = "macos")]
            macos_menu::install();
            #[cfg(feature = "e2e")]
            if e2e::requested() {
                e2e::run(window, agenda, cx);
            }
            #[cfg(not(feature = "e2e"))]
            let _ = (window, agenda);
            if !background && !no_focus {
                cx.activate(true);
            }
        });
    });
    // What an update prepared lands here for the platforms whose `run` returns;
    // on macOS the quit callback below has already done it.
    update::finish_exit();
}
