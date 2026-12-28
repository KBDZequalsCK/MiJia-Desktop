use crate::{
    app_runtime::Runtime,
    app_settings::StartupTarget,
    error::{AppError, Result},
    state::AppState,
};
use std::{
    ops::Deref,
    sync::{
        atomic::{AtomicBool, Ordering},
        Arc, Mutex,
    },
};
use tauri::{AppHandle, Emitter, Manager, WebviewUrl, WebviewWindow, WebviewWindowBuilder};

pub(crate) struct Viewer {
    label: String,
    home_id: Option<String>,
    account_epoch: u64,
    pub(crate) order_home: tokio::sync::Mutex<OrderHome>,
    manual_first_open: AtomicBool,
    alive: Arc<AtomicBool>,
    state: Arc<AppState>,
}

#[derive(Default)]
pub(crate) struct OrderHome {
    request: u64,
    confirmed: Option<Option<String>>,
}

async fn read_order_catalog(
    order_home: &tokio::sync::Mutex<OrderHome>,
    home: Option<&str>,
    load: impl std::future::Future<Output = Result<crate::monitor_catalog::View>>,
    current: impl FnOnce(u64) -> bool,
) -> Result<crate::monitor_catalog::View> {
    let request = {
        let mut order = order_home.lock().await;
        order.request += 1;
        order.request
    };
    let view = load.await?;
    let mut order = order_home.lock().await;
    if !current(view.generation) {
        return Err(AppError::stale());
    }
    if order.request == request
        && home.is_none_or(|id| view.homes.iter().any(|member| member.home.id == id && member.error.is_none()))
    {
        order.confirmed = Some(home.map(str::to_owned));
    }
    Ok(view)
}

impl Viewer {
    pub(crate) fn movable(&self) -> bool {
        self.alive.load(Ordering::Acquire)
    }

    pub(crate) fn take_manual_first_open(&self) -> bool {
        self.manual_first_open.swap(false, Ordering::AcqRel)
    }

    pub(crate) fn allows_order_home(&self, generation: u64, order: &OrderHome, requested: Option<&str>) -> bool {
        self.account_epoch == generation && self.alive.load(Ordering::Acquire)
            && order_scope_allowed(self.home_id.as_deref(), order.confirmed.as_ref().map(|id| id.as_deref()), requested)
    }

    pub(crate) async fn read_order_catalog(&self, force: bool, home: Option<&str>) -> Result<crate::monitor_catalog::View> {
        read_order_catalog(&self.order_home, home, Box::pin(self.state.monitor_catalog_for(force, home)),
            |generation| self.account_epoch == generation && self.alive.load(Ordering::Acquire)).await
    }

    pub(crate) fn catalog_home<'a>(&'a self, requested: Option<&'a str>, all_homes: bool) -> Option<&'a str> {
        if all_homes { requested } else { requested.or(self.home_id.as_deref()) }
    }
}

fn order_scope_allowed(started_home: Option<&str>, confirmed: Option<Option<&str>>, requested: Option<&str>) -> bool {
    confirmed == Some(requested) && (started_home.is_none() || requested.is_some())
}

#[derive(Default)]
pub(crate) struct DetachedMonitor {
    active: Mutex<Option<Arc<Viewer>>>,
    opening: tokio::sync::Mutex<()>,
}

impl DetachedMonitor {
    pub(crate) fn is_label(label: &str) -> bool {
        label.starts_with("monitor-")
    }

    pub(crate) async fn enter_inline(&self, runtime: &Runtime, startup_ticket: Option<&str>) -> Result<()> {
        let _opening = self.opening.lock().await;
        if let Some(ticket) = startup_ticket {
            if !runtime.startup_monitor_current(ticket) {
                return Err(AppError::new("startupMonitorCancelled", "启动监控已取消。", false));
            }
        } else {
            runtime.cancel_startup_monitor();
        }
        self.check_inline(runtime)?;
        runtime.monitor.store(true, Ordering::Release);
        Ok(())
    }

    pub(crate) fn check_inline(&self, runtime: &Runtime) -> Result<()> {
        if self.label().is_some() || runtime.is_exiting() {
            return Err(AppError::new("monitorWindowOpen", "监控窗口已打开。", false));
        }
        Ok(())
    }

    pub(crate) fn label(&self) -> Option<String> {
        self.active.lock().ok()?.as_ref().map(|view| view.label.clone())
    }

    pub(crate) fn viewer(&self, label: &str) -> Result<Arc<Viewer>> {
        self.active.lock().map_err(|_| AppError::stale())?
            .as_ref().filter(|v| v.label == label).cloned().ok_or_else(AppError::stale)
    }

    pub(crate) fn set_background(&self, label: &str, background: bool) {
        if let Ok(viewer) = self.viewer(label) {
            viewer.state.set_monitor_background(background);
        }
    }

    pub(crate) fn focus(&self, app: &AppHandle) -> Option<String> {
        let label = self.label()?;
        focus_window(&app.get_webview_window(&label)?).ok()?;
        Some(label)
    }

    // Called from asynchronous commands and deferred tray callbacks. Opening the
    // window must not block the caller's own thread.
    pub(crate) async fn open(&self, app: &AppHandle, target: StartupTarget) -> Result<Option<String>> {
        self.open_request(app, target, false, None).await
    }

    async fn open_request(&self, app: &AppHandle, target: StartupTarget, explicit_target: bool, startup_ticket: Option<&str>) -> Result<Option<String>> {
        let runtime = app.state::<Runtime>();
        if startup_ticket.is_none() {
            runtime.cancel_startup_monitor();
        }
        let _opening = self.opening.lock().await;
        if runtime.is_exiting() {
            return Err(AppError::stale());
        }
        if let Some(ticket) = startup_ticket {
            if !runtime.claim_startup_monitor(ticket) || self.label().is_some() {
                return Ok(None);
            }
        }
        let cancelled = || runtime.is_exiting() || startup_ticket.is_some_and(|ticket| !runtime.startup_monitor_current(ticket));
        let (scope, home_id) = match target {
            StartupTarget::Home(home) if !home.home_id.is_empty() && home.home_id.len() <= 256 => {
                (home.scope, Some(home.home_id))
            }
            StartupTarget::All { scope, all_homes: true } => (scope, None),
            _ => return Err(AppError::invalid("请选择要监控的家庭。")),
        };
        if explicit_target {
            let state = app.state::<AppState>();
            if state.account_scope().await? != scope {
                return Err(AppError::stale());
            }
            if let Some(home_id) = home_id.as_deref() {
                if state.context_identity().await?.0 != home_id {
                    return Err(AppError::stale());
                }
            }
        }
        if let Some(label) = self.focus(app) {
            if explicit_target {
                let _ = app.emit_to(&label, "desktop-monitor-select-home", &home_id);
            }
            return Ok(Some(label));
        }
        if let Some(label) = self.label() {
            if app.get_webview_window(&label).is_some() {
                return Err(unavailable());
            }
            self.remove(app, |view| view.label == label);
        }
        if (!explicit_target && !runtime.settings.desktop_options().monitor_separate_window)
            || runtime.monitor.load(Ordering::Acquire)
        {
            return Ok(None);
        }
        let label = format!("monitor-{}", uuid::Uuid::new_v4());
        let alive = Arc::new(AtomicBool::new(true));
        let (state, account_epoch) = Box::pin(app.state::<AppState>()
            .detached_monitor_context(&label, &scope, home_id.as_deref(), alive.clone())).await?;
        if cancelled() {
            return Err(AppError::stale());
        }
        let viewer = Arc::new(Viewer {
            label: label.clone(),
            home_id,
            account_epoch,
            order_home: Default::default(),
            manual_first_open: AtomicBool::new(startup_ticket.is_none()),
            alive,
            state: Arc::new(state),
        });
        *self.active.lock().map_err(|_| AppError::stale())? = Some(viewer.clone());
        let result = async {
            viewer.state.sync_detached_monitor_login().await?;
            if cancelled() || !viewer.alive.load(Ordering::Acquire) {
                return Err(AppError::stale());
            }
            let (width, minimum_width) = initial_widths(app);
            let builder = WebviewWindowBuilder::new(app, &label, WebviewUrl::App("monitor.html".into()))
                .title("米家监控")
                .inner_size(width, crate::monitor_window::logical_height(width))
                .min_inner_size(minimum_width, crate::monitor_window::logical_height(minimum_width))
                .center()
                .decorations(false)
                .visible(false);
            #[cfg(all(feature = "ui-inspect", debug_assertions))]
            let builder = crate::inspection_webview(builder);
            let window = builder.build().map_err(|_| unavailable())?;
            if let Some(icon) = app.default_window_icon() {
                let _ = window.set_icon(icon.clone());
            }
            if cancelled() || !viewer.alive.load(Ordering::Acquire) {
                let _ = window.destroy();
                return Err(AppError::stale());
            }
            let _ = app.emit_to("main", "desktop-monitor-window-changed", ());
            app.state::<Arc<crate::resources::Resources>>().wake_hint();
            Ok(Some(label.clone()))
        }.await;
        if result.is_err() {
            self.remove(app, |v| v.label == label);
        }
        result
    }

    fn remove(&self, app: &AppHandle, matches: impl FnOnce(&Viewer) -> bool) -> Option<Arc<Viewer>> {
        let view = {
            let mut active = self.active.lock().ok()?;
            if !active.as_ref().is_some_and(|v| matches(v)) {
                return None;
            }
            let view = active.take()?;
            view.alive.store(false, Ordering::Release);
            view
        };
        view.state.stop_camera_sessions();
        if let Some(resources) = app.try_state::<Arc<crate::resources::Resources>>() {
            resources.forget(&view.label);
        }
        let _ = app.emit_to("main", "desktop-monitor-window-changed", ());
        Some(view)
    }

    pub(crate) fn destroyed(&self, app: &AppHandle, label: &str) {
        self.remove(app, |v| v.label == label);
    }

    pub(crate) fn account_ended(&self, app: &AppHandle, epoch: u64) {
        if let Some(runtime) = app.try_state::<Runtime>() {
            runtime.cancel_startup_monitor();
        }
        if let Some(view) = self.remove(app, |v| v.account_epoch == epoch) {
            if let Some(window) = app.get_webview_window(&view.label) {
                let _ = window.destroy();
            }
        }
    }

    pub(crate) async fn shutdown(&self, app: &AppHandle) {
        if let Some(view) = self.remove(app, |_| true) {
            if let Some(window) = app.get_webview_window(&view.label) {
                let _ = window.destroy();
            }
            view.state.finish_camera_sessions().await;
        }
    }
}

fn unavailable() -> AppError {
    AppError::new("windowUnavailable", "无法打开监控窗口，请重试。", true)
}

fn initial_widths(app: &AppHandle) -> (f64, f64) {
    use crate::monitor_window::{maximum_logical_width, DETACHED_MIN_WIDTH as MIN_WIDTH};
    let monitor = app.primary_monitor().ok().flatten();
    monitor.as_ref().map_or((1120.0, MIN_WIDTH), |monitor| {
        let work = monitor.work_area().size;
        let scale = monitor.scale_factor();
        let maximum = maximum_logical_width(f64::from(work.width) / scale, f64::from(work.height) / scale);
        let minimum = MIN_WIDTH.min(maximum);
        ((maximum - 24.0).clamp(minimum, 1120.0), minimum)
    })
}

fn focus_window(window: &WebviewWindow) -> tauri::Result<()> {
    if window.is_minimized()? {
        window.unminimize()?;
    }
    window.show()?;
    window.set_focus()
}

pub(crate) enum MediaState<'a> {
    Main(tauri::State<'a, AppState>),
    Detached(Arc<AppState>),
}

impl Deref for MediaState<'_> {
    type Target = AppState;
    fn deref(&self) -> &Self::Target {
        match self {
            Self::Main(state) => state.inner(),
            Self::Detached(state) => state,
        }
    }
}

pub(crate) async fn media_state<'a>(app: &'a AppHandle, label: &str) -> Result<MediaState<'a>> {
    match label {
        "main" => Ok(MediaState::Main(app.state())),
        label if DetachedMonitor::is_label(label) => {
            let state = app.state::<Runtime>().detached_monitor.viewer(label)?.state.clone();
            state.sync_detached_monitor_login().await?;
            Ok(MediaState::Detached(state))
        }
        _ => Err(AppError::stale()),
    }
}

#[tauri::command]
pub async fn open_detached_monitor(window: WebviewWindow, target: StartupTarget, explicit_target: Option<bool>, startup_ticket: Option<String>) -> Result<Option<String>> {
    let app = window.app_handle();
    app.state::<Runtime>().detached_monitor.open_request(app, target, explicit_target.unwrap_or(false), startup_ticket.as_deref()).await
}

#[tauri::command]
pub fn detached_monitor_status(app: AppHandle) -> Option<String> {
    app.state::<Runtime>().detached_monitor.label()
}

#[tauri::command]
pub async fn close_detached_monitor(window: WebviewWindow, label: String) -> Result<()> {
    let app = window.app_handle();
    app.state::<Runtime>().cancel_startup_monitor();
    if app.state::<Runtime>().detached_monitor.viewer(&label).is_ok() {
        if let Some(view) = app.get_webview_window(&label) {
            view.close().map_err(|_| unavailable())?;
        }
    }
    Ok(())
}

#[tauri::command]
pub async fn focus_camera_view(window: WebviewWindow, home_id: String, generation: u64, did: String, gallery_id: Option<String>) -> Result<bool> {
    let app = window.app_handle();
    let state = crate::camera_gallery::camera_state(app, window.label(), gallery_id.as_deref()).await?;
    state.validate_camera_decoder(&home_id, generation, &did).await?;
    let Some(owner) = state.current_media_owner(&did).filter(|owner| owner != window.label()) else {
        return Ok(false);
    };
    let Some(view) = app.get_webview_window(&owner) else {
        return Ok(false);
    };
    if crate::camera_mini::is_mini(&owner) {
        crate::camera_mini::focus(&view, &home_id, &did).await?;
        return Ok(true);
    }
    media_state(app, &owner).await?;
    if state.current_media_owner(&did).as_deref() != Some(owner.as_str()) {
        return Ok(false);
    }
    if DetachedMonitor::is_label(&owner) {
        focus_window(&view).map_err(|_| unavailable())?;
        let _ = app.emit_to(&owner, "desktop-monitor-focus-camera", did);
    } else {
        Runtime::show_async(app, "open").await?;
    }
    Ok(true)
}

// The separate page has no ordinary account, device, desktop-card or update IPC.
fn allows(command: &str) -> bool {
    matches!(command,
        "touch_window_move" | "feedback_observation" | "desktop_resource_snapshot" | "monitor_catalog" | "change_monitor_order" | "create_monitor_all" |
        "read_monitor_all" | "retry_monitor_all" | "stop_monitor_all" |
        "monitor_detail_open" | "monitor_detail_command" | "monitor_detail_microphone" |
        "monitor_detail_close" | "monitor_command" | "monitor_screenshot" |
        "camera_power" | "change_camera_power" | "camera_auxiliary" | "change_camera_auxiliary" |
        "camera_care" | "camera_care_thumbnail" | "camera_care_video" | "camera_care_video_part" |
        "camera_care_video_close" | "camera_cloud_save" | "camera_media_folder" | "focus_camera_view")
}

pub(crate) fn guard(
    handler: impl Fn(tauri::ipc::Invoke) -> bool + Send + Sync + 'static,
) -> impl Fn(tauri::ipc::Invoke) -> bool + Send + Sync + 'static {
    move |invoke| {
        if DetachedMonitor::is_label(invoke.message.webview_ref().label()) && !allows(invoke.message.command()) {
            invoke.resolver.reject(AppError::invalid("此窗口无法执行该操作。"));
            return true;
        }
        handler(invoke)
    }
}

#[cfg(test)]
mod tests {
    use super::{allows, order_scope_allowed};
    #[tokio::test]
    async fn slow_catalog_read_does_not_block_order_notifications_or_replace_newer_scope() {
        use super::{read_order_catalog, OrderHome};
        use crate::monitor_catalog::{Household, View};
        use tokio::sync::{oneshot, Mutex};
        fn view(home: &str) -> View {
            View {
                scope: "mock".into(), generation: 7, all_homes: false, device_order: vec![],
                order_revision: 0, split_lenses: None, available_homes: vec![], incomplete: false,
                shared_incomplete: false,
                homes: vec![Household {
                    home: serde_json::from_value(serde_json::json!({
                        "id":home,"name":"test","ownerId":"1","rooms":[],"shared":false
                    })).unwrap(),
                    devices: vec![], excluded_device_ids: vec![], device_order: vec![],
                    order_revision: 0, error: None,
                }],
            }
        }
        let state = Mutex::new(OrderHome { request: 0, confirmed: Some(Some("previous".into())) });
        let (waiting, started) = oneshot::channel();
        let (resume, paused) = oneshot::channel();
        let slow = read_order_catalog(&state, Some("slow"), async {
            waiting.send(()).unwrap();
            paused.await.unwrap();
            Ok(view("slow"))
        }, |generation| generation == 7);
        let during = async {
            started.await.unwrap();
            assert_eq!(state.try_lock().unwrap().confirmed.as_ref().unwrap().as_deref(),Some("previous"));
            read_order_catalog(&state, Some("fast"), async { Ok(view("fast")) }, |generation| generation == 7).await.unwrap();
            resume.send(()).unwrap();
        };
        assert!(tokio::join!(slow, during).0.is_ok());
        assert_eq!(state.lock().await.confirmed,Some(Some("fast".into())));
        assert!(read_order_catalog(&state, Some("slow"), async { Ok(view("slow")) }, |_| false).await.is_err());
        assert_eq!(state.lock().await.confirmed,Some(Some("fast".into())));
    }
    #[test]
    fn order_permission_tracks_the_confirmed_view_without_expanding_a_single_home_launch() {
        assert!(!order_scope_allowed(Some("a"), None, Some("a")));
        assert!(order_scope_allowed(Some("a"), Some(Some("b")), Some("b")));
        assert!(!order_scope_allowed(Some("a"), Some(Some("b")), Some("a")));
        assert!(!order_scope_allowed(Some("a"), Some(None), None));
        assert!(order_scope_allowed(None, Some(None), None));
        assert!(!order_scope_allowed(None, Some(Some("b")), None));
    }
    #[test]
    fn only_scoped_monitor_and_media_commands_are_admitted() {
        for command in ["touch_window_move", "monitor_catalog", "change_monitor_order", "create_monitor_all", "focus_camera_view"] {
            assert!(allows(command));
        }
        for command in ["select_home", "logout", "set_property", "start_camera", "application_settings",
            "change_desktop_option", "open_detached_monitor", "change_monitor_selection", "change_application_settings", "camera_decode_open"] {
            assert!(!allows(command));
        }
    }
}
