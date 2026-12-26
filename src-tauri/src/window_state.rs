//! The macOS window reopens at the size and place the user last chose.
use crate::app_settings;
use serde::{Deserialize, Serialize};
use std::{
    sync::Mutex,
    time::{Duration, Instant},
};
use tauri::{Manager, PhysicalPosition, PhysicalSize};

#[derive(Serialize, Deserialize)]
struct Geometry {
    width: u32,
    height: u32,
    x: i32,
    y: i32,
}

fn path() -> Option<std::path::PathBuf> {
    app_settings::directory()
        .ok()
        .map(|directory| directory.join("window-geometry.json"))
}

pub(crate) fn install(app: &tauri::AppHandle) {
    let Some(window) = app.get_webview_window("main") else {
        return;
    };
    if let Some(state) = path()
        .and_then(|path| std::fs::read_to_string(path).ok())
        .and_then(|text| serde_json::from_str::<Geometry>(&text).ok())
    {
        let _ = window.set_size(PhysicalSize::new(
            state.width.max(480),
            state.height.max(420),
        ));
        let _ = window.set_position(PhysicalPosition::new(state.x, state.y));
    }
    let target = window.clone();
    // Resizing fires continuously; one write per gesture is enough.
    let saved = Mutex::new(Instant::now() - Duration::from_secs(5));
    window.on_window_event(move |event| {
        if !matches!(
            event,
            tauri::WindowEvent::Resized(_) | tauri::WindowEvent::Moved(_)
        ) {
            return;
        }
        let Ok(mut last) = saved.lock() else { return };
        if last.elapsed() < Duration::from_millis(700) {
            return;
        }
        *last = Instant::now();
        let (Ok(size), Ok(position)) = (target.inner_size(), target.outer_position()) else {
            return;
        };
        if size.width == 0 || size.height == 0 {
            return;
        }
        let state = Geometry {
            width: size.width,
            height: size.height,
            x: position.x,
            y: position.y,
        };
        if let (Some(path), Ok(text)) = (path(), serde_json::to_string(&state)) {
            let _ = app_settings::atomic_write(&path, text.as_bytes());
        }
    });
}
