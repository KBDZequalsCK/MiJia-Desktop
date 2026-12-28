//! Native aspect-ratio tracking for the monitor wall and frameless camera views.
// Match --desktop-title-height in desktop-frame.css.
pub(crate) const TITLE_HEIGHT: f64 = 40.;
pub(crate) const MIN_WIDTH: f64 = 1080.;
pub(crate) const DETACHED_MIN_WIDTH: f64 = 640.;

pub(crate) fn logical_height(width: f64) -> f64 {
    TITLE_HEIGHT + (width * 9. / 16.).max(1.)
}

pub(crate) fn maximum_logical_width(work_width: f64, work_height: f64) -> f64 {
    work_width.min((work_height - TITLE_HEIGHT) * 16. / 9.).max(1.)
}

pub(crate) fn mini_limits(w: i32, h: i32, scale: f64, ratio: f64) -> (i32,i32) {
    let max = w.min((h as f64 * ratio).floor() as i32).max(1);
    let min = ((320f64.max(180. * ratio) * scale).ceil() as i32).clamp(1,max);
    (min,max)
}

// Tauri provides portable enter/leave geometry.
mod platform {
    use std::sync::Mutex;
    use tauri::{PhysicalPosition, PhysicalSize};
    use super::{logical_height, maximum_logical_width, MIN_WIDTH, TITLE_HEIGHT};
    struct Saved {
        position: Option<PhysicalPosition<i32>>,
        size: PhysicalSize<u32>,
        maximized: bool,
        fullscreen: bool,
    }
    static SAVED: Mutex<Option<Saved>> = Mutex::new(None);
    pub fn apply(window: &tauri::WebviewWindow, enabled: bool) -> Result<(), String> {
        // The detached window already owns its builder limits and must not overwrite main's saved bounds.
        if crate::detached_monitor::DetachedMonitor::is_label(window.label()) { return Ok(()); }
        let mut saved = SAVED.lock().map_err(|_| "window state".to_string())?;
        if enabled {
            if saved.is_some() {
                return Ok(());
            }
            let state = Saved {
                position: window.outer_position().ok(),
                size: window.inner_size().map_err(|e| e.to_string())?,
                maximized: window.is_maximized().map_err(|e| e.to_string())?,
                fullscreen: window.is_fullscreen().map_err(|e| e.to_string())?,
            };
            let minimum_width = window.current_monitor().ok().flatten().map_or(MIN_WIDTH, |monitor| {
                let work = monitor.work_area().size;
                let scale = monitor.scale_factor();
                MIN_WIDTH.min(maximum_logical_width(f64::from(work.width) / scale, f64::from(work.height) / scale))
            });
            window
                .set_min_size(Some(tauri::LogicalSize::new(minimum_width, logical_height(minimum_width))))
                .map_err(|e| e.to_string())?;
            if !state.maximized && !state.fullscreen {
                let scale = window.scale_factor().map_err(|e| e.to_string())?;
                let title_height = (TITLE_HEIGHT * scale).round();
                let width = (state.size.width as f64)
                    .min((state.size.height as f64 - title_height) * 16. / 9.)
                    .max(minimum_width * scale)
                    .round() as u32;
                window
                    .set_size(PhysicalSize::new(
                        width,
                        ((width as f64 * 9. / 16.).round() + title_height) as u32,
                    ))
                    .map_err(|e| e.to_string())?;
            }
            *saved = Some(state);
        } else if let Some(state) = saved.take() {
            window.set_fullscreen(false).map_err(|e| e.to_string())?;
            window
                .set_min_size(Some(tauri::LogicalSize::new(480., 420.)))
                .map_err(|e| e.to_string())?;
            if state.maximized {
                window.maximize().map_err(|e| e.to_string())?;
            } else {
                window.unmaximize().map_err(|e| e.to_string())?;
                window.set_size(state.size).map_err(|e| e.to_string())?;
                // Some Wayland compositors reject client positioning; size still restores.
                if let Some(position) = state.position {
                    let _ = window.set_position(position);
                }
            }
            if state.fullscreen {
                window.set_fullscreen(true).map_err(|e| e.to_string())?;
            }
        }
        Ok(())
    }
}
pub async fn set(window: &tauri::WebviewWindow, enabled: bool) -> Result<(), String> {
    constrain(window, enabled, None).await
}

pub async fn constrain(window: &tauri::WebviewWindow, enabled:bool, mini:Option<f64>) -> Result<(),String> {
    let (send, receive) = tokio::sync::oneshot::channel();
    let w = window.clone();
    window
        .run_on_main_thread(move || {
            let result = if mini.is_none() { platform::apply(&w, enabled) } else { Ok(()) };
            let _ = send.send(result);
        })
        .map_err(|e| e.to_string())?;
    receive.await.map_err(|e| e.to_string())?
}
