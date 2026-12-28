//! Window dragging uses the platform's native drag handle.
use crate::error::{AppError, Result};
use tauri::WebviewWindow;

#[derive(serde::Deserialize, Clone, Copy, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
enum Phase {
    Start,
    Move,
    End,
    Cancel,
}

#[derive(Clone, Copy, serde::Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(crate) struct Contact {
    phase: Phase,
    id: u32,
    seq: u32,
    // Screen coordinates are independent of the moving WebView's origin.
    x: f64,
    y: f64,
    client_x: f64,
    client_y: f64,
    scale: f64,
}

impl Contact {
    fn valid(self) -> bool {
        self.id != 0
            && (0.25..=10.).contains(&self.scale)
            && [self.x, self.y, self.client_x, self.client_y]
                .iter()
                .all(|v| v.abs() <= 1_000_000.)
    }
}

pub(crate) fn active(_: &str) -> bool {
    false
}
pub(crate) fn forget(_: &str) {}

#[tauri::command]
pub(crate) async fn touch_window_move(window: WebviewWindow, point: Contact) -> Result<()> {
    if !point.valid() {
        return Err(AppError::stale());
    }
    let _ = point.seq;
    if point.phase == Phase::Start {
        window.start_dragging().map_err(|_| AppError::stale())?;
    }
    Ok(())
}
