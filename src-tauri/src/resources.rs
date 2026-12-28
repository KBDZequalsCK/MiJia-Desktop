//! App-owned visibility policy. No device writes and no independent device cache.
use crate::{
    error::{AppError, Result},
    resource_policy::{monitor_background, ResourceState},
};
use std::{
    collections::HashMap,
    sync::{
        atomic::{AtomicBool, AtomicU64, Ordering},
        Arc, Mutex,
    },
    time::Duration,
};
use tauri::{Emitter, Manager, WebviewWindow};

async fn debounce_resource_hint(immediate: &tokio::sync::Notify, delay: Duration) {
    tokio::select! {
        _ = immediate.notified() => {},
        _ = tokio::time::sleep(delay) => {},
    }
}

struct Entry {
    state: ResourceState,
}

impl Entry {
    fn update(
        &mut self,
        visible: bool,
        background: Option<bool>,
        revision: &AtomicU64,
    ) -> bool {
        let previous = &self.state;
        if previous.revision != 0 && previous.visible == visible
            && previous.monitor_background == background
        {
            return false;
        }
        self.state = ResourceState {
            monitor_background: background,
            ..ResourceState::new(revision.fetch_add(1, Ordering::AcqRel), visible)
        };
        true
    }
}

pub struct Resources {
    states: Mutex<HashMap<String, Entry>>,
    revision: AtomicU64,
    pub(crate) changed: tokio::sync::Notify,
    immediate: tokio::sync::Notify,
    main_activation: AtomicU64,
    stopped: AtomicBool,
}

impl Resources {
    pub fn install(app: &tauri::AppHandle) {
        let this = Arc::new(Self {
            states: Mutex::new(HashMap::new()),
            revision: AtomicU64::new(1),
            changed: tokio::sync::Notify::new(),
            immediate: tokio::sync::Notify::new(),
            main_activation: AtomicU64::new(0),
            stopped: AtomicBool::new(false),
        });
        app.manage(this.clone());
        let app = app.clone();
        tauri::async_runtime::spawn(async move {
            let timer = tokio::time::sleep(Duration::ZERO);
            tokio::pin!(timer);
            let mut restored_focus = 0;
            loop {
                tokio::select! {
                    biased;
                    _ = this.immediate.notified() => {},
                    _ = &mut timer => {},
                    _ = this.changed.notified() => {
                        debounce_resource_hint(&this.immediate, Duration::from_millis(60)).await;
                        use std::future::Future;
                        let pending = this.changed.notified();
                        tokio::pin!(pending);
                        let _ = std::future::poll_fn(|cx| std::task::Poll::Ready(pending.as_mut().poll(cx))).await;
                    }
                }
                if this.stopped.load(Ordering::Acquire) {
                    break;
                }
                let activation = this.main_activation.load(Ordering::Acquire);
                if activation != restored_focus
                    && crate::app_runtime::Runtime::restore_focused_main(&app).await
                {
                    restored_focus = activation;
                }
                let needs_timer = this.tick(&app);
                let interval = if needs_timer { Duration::from_secs(1) } else { Duration::from_secs(5) };
                timer.as_mut().reset(tokio::time::Instant::now() + interval);
            }
        });
    }

    pub fn visible(&self, label: &str) -> bool {
        self.states
            .lock()
            .unwrap()
            .get(label)
            .is_none_or(|entry| entry.state.visible)
    }

    pub fn forget(&self, label: &str) {
        self.states.lock().unwrap().remove(label);
        self.changed.notify_one();
    }

    pub fn state(&self, label: &str) -> ResourceState {
        self.states
            .lock()
            .unwrap()
            .get(label)
            .map(|entry| entry.state.clone())
            .unwrap_or_else(|| ResourceState::new(0, true))
    }

    pub fn wake_hint(&self) {
        self.changed.notify_one();
    }

    pub(crate) fn main_focused(&self, _app: &tauri::AppHandle) {
        self.main_activation.fetch_add(1, Ordering::AcqRel);
        self.wake_immediately();
    }

    pub(crate) fn wake_immediately(&self) {
        self.immediate.notify_one();
    }

    pub fn stop(&self) {
        self.stopped.store(true, Ordering::Release);
        self.changed.notify_one();
    }

    fn tick(self: &Arc<Self>, app: &tauri::AppHandle) -> bool {
        let activation = self.main_activation.load(Ordering::Acquire);
        let mut targets = Vec::new();
        if app.get_webview_window("main").is_some() {
            targets.push("main".to_string());
        }
        let runtime = app.state::<crate::app_runtime::Runtime>();
        if let Some(label) = runtime.detached_monitor.label() {
            targets.push(label);
        }
        self.states
            .lock()
            .unwrap()
            .retain(|label, _| targets.contains(label));
        let mut watch_visibility = false;
        for label in targets {
            let Some(window) = app.get_webview_window(&label) else { continue };
            let detached = crate::detached_monitor::DetachedMonitor::is_label(&label);
            let visible = window.is_visible().unwrap_or(true) && !window.is_minimized().unwrap_or(false);
            watch_visibility |= visible;
            let background = monitor_background(
                window.is_visible().unwrap_or(true),
                window.is_minimized().unwrap_or(false),
                false,
            );
            if label == "main" && activation != self.main_activation.load(Ordering::Acquire) {
                continue;
            }
            let changed = {
                let mut states = self.states.lock().unwrap();
                if label == "main" && activation != self.main_activation.load(Ordering::Acquire) {
                    continue;
                }
                states
                    .entry(label.clone())
                    .or_insert_with(|| Entry { state: ResourceState::new(0, true) })
                    .update(visible, Some(background), &self.revision)
            };
            if detached {
                runtime.detached_monitor.set_background(&label, background);
            } else if let Some(state) = app.try_state::<crate::state::AppState>() {
                state.set_monitor_background(background);
            }
            if changed {
                let _ = app.emit_to(&label, "desktop-resource-state", self.state(&label));
            }
        }
        watch_visibility || runtime.monitor.load(Ordering::Acquire) || runtime.detached_monitor.label().is_some()
    }
}

#[tauri::command]
pub fn desktop_resource_snapshot(
    window: WebviewWindow,
    app: tauri::AppHandle,
) -> Result<ResourceState> {
    if window.label() != "main"
        && app.state::<crate::app_runtime::Runtime>().detached_monitor.viewer(window.label()).is_err()
    {
        return Err(AppError::new(
            "permissionDenied",
            "窗口不可访问资源策略。",
            false,
        ));
    }
    Ok(app.state::<Arc<Resources>>().state(window.label()))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn an_immediate_hint_interrupts_an_active_debounce() {
        use std::{future::Future, task::Poll};
        let immediate = tokio::sync::Notify::new();
        let waiting = debounce_resource_hint(&immediate, Duration::from_secs(60));
        tokio::pin!(waiting);
        let first = std::future::poll_fn(|cx| Poll::Ready(waiting.as_mut().poll(cx))).await;
        assert!(first.is_pending());
        immediate.notify_one();
        tokio::time::timeout(Duration::from_secs(1), waiting).await.unwrap();
    }
}
