//! The macOS window reopens at the size and place the user last chose.
use crate::app_settings;
use serde::{Deserialize, Serialize};
use std::{
    sync::{
        atomic::{AtomicBool, Ordering},
        Arc,
    },
    time::Duration,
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

fn save(window: &tauri::WebviewWindow) {
    let (Ok(size), Ok(position)) = (window.inner_size(), window.outer_position()) else {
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
    let pending = Arc::new(AtomicBool::new(false));
    window.on_window_event(move |event| {
        if matches!(event, tauri::WindowEvent::CloseRequested { .. }) {
            save(&target);
            return;
        }
        if !matches!(
            event,
            tauri::WindowEvent::Resized(_) | tauri::WindowEvent::Moved(_)
        ) || pending.swap(true, Ordering::AcqRel)
        {
            return;
        }
        let target = target.clone();
        let pending = pending.clone();
        tauri::async_runtime::spawn(async move {
            tokio::time::sleep(Duration::from_millis(700)).await;
            pending.store(false, Ordering::Release);
            save(&target);
        });
    });
}
