//! One machine-local camera export preference; no account or camera operations.
use crate::{
    camera::saved_media::Kind,
    error::{AppError, Result},
};
use serde::{Deserialize, Serialize};
use std::{
    io::Write,
    path::{Path, PathBuf},
    sync::Mutex,
};

static WRITE: Mutex<()> = Mutex::new(());
#[derive(Serialize, Deserialize, schemars::JsonSchema)]
#[serde(rename_all = "camelCase")]
struct Document {
    version: u32,
    #[serde(default)]
    directory: Option<PathBuf>,
}
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct View {
    pub directory: String,
    pub screenshot_directory: String,
    pub recording_directory: String,
    pub is_default: bool,
}
fn error(message: &str) -> AppError {
    AppError::new("mediaStorage", message, true)
}
fn preference_file() -> Result<PathBuf> {
    Ok(PathBuf::from(
        crate::platform_paths::local_data_dir().ok_or_else(|| error("无法取得本机设置目录。"))?,
    )
    .join("io.mijiadesktop.client")
    .join("media-storage-v1.json"))
}
fn default_directory() -> Result<PathBuf> {
    crate::platform_paths::media_dir()
}
fn load() -> Result<Document> {
    let path = preference_file()?;
    if !path
        .try_exists()
        .map_err(|_| error("无法读取媒体保存设置。"))?
    {
        return Ok(Document {
            version: 1,
            directory: None,
        });
    }
    if std::fs::metadata(&path)
        .map_err(|_| error("无法读取媒体保存设置。"))?
        .len()
        > 16 * 1024
    {
        return Err(error("媒体保存设置格式无效。"));
    }
    let value: Document =
        serde_json::from_slice(&std::fs::read(path).map_err(|_| error("无法读取媒体保存设置。"))?)
            .map_err(|_| error("媒体保存设置格式无效，请在设置中恢复默认位置。"))?;
    if value.version != 1 {
        return Err(error(
            "此版本不能读取媒体保存设置，请在设置中恢复默认位置。",
        ));
    }
    Ok(value)
}
fn base(document: &Document) -> Result<PathBuf> {
    document
        .directory
        .clone()
        .map(Ok)
        .unwrap_or_else(default_directory)
}
fn view(document: &Document) -> Result<View> {
    let directory = base(document)?;
    Ok(View {
        directory: directory.to_string_lossy().into_owned(),
        screenshot_directory: directory.join("截图").to_string_lossy().into_owned(),
        recording_directory: directory.join("录制").to_string_lossy().into_owned(),
        is_default: document.directory.is_none(),
    })
}
fn prepare(directory: &Path) -> Result<()> {
    if !directory.is_absolute() {
        return Err(error("请选择完整的保存目录。"));
    }
    for child in ["截图", "录制"] {
        std::fs::create_dir_all(directory.join(child))
            .map_err(|_| error("无法创建截图或录制目录，请在设置中选择有写入权限的保存位置。"))?;
    }
    Ok(())
}
pub fn get() -> Result<View> {
    view(&load()?)
}
pub fn initialize() -> Result<()> {
    prepare(&base(&load()?)?)
}
pub fn open() -> Result<()> {
    let directory = base(&load()?)?;
    prepare(&directory)?;
    crate::platform_paths::open_directory(&directory)
}
pub fn set(directory: Option<PathBuf>) -> Result<View> {
    let _guard = WRITE.lock().map_err(|_| error("媒体保存设置正在更新。"))?;
    let document = Document {
        version: 1,
        directory,
    };
    let bytes = serde_json::to_vec(&document).map_err(|_| error("无法保存媒体目录设置。"))?;
    if bytes.len() > 16 * 1024 {
        return Err(error("保存路径过长，请选择较短的目录。"));
    }
    prepare(&base(&document)?)?;
    let destination = preference_file()?;
    std::fs::create_dir_all(destination.parent().unwrap())
        .map_err(|_| error("无法保存媒体目录设置。"))?;
    let temporary = destination.with_extension(format!("{}.tmp", uuid::Uuid::new_v4()));
    let result = (|| {
        let mut file = std::fs::OpenOptions::new()
            .create_new(true)
            .write(true)
            .open(&temporary)
            .map_err(|_| error("无法保存媒体目录设置。"))?;
        file.write_all(&bytes)
            .and_then(|_| file.sync_all())
            .map_err(|_| error("无法保存媒体目录设置。"))?;
        drop(file);
        std::fs::rename(&temporary, &destination).map_err(|_| error("无法保存媒体目录设置。"))?;
        view(&document)
    })();
    if result.is_err() {
        let _ = std::fs::remove_file(temporary);
    }
    result
}
pub fn destination(kind: Kind) -> Result<PathBuf> {
    let directory = base(&load()?)?;
    prepare(&directory)?;
    let folder = directory.join(match kind {
        Kind::Screenshot => "截图",
        Kind::Recording => "录制",
    });
    for _ in 0..16 {
        let path = folder.join(crate::camera::saved_media::filename(kind));
        if !path
            .try_exists()
            .map_err(|_| error("无法访问媒体保存目录。"))?
        {
            return Ok(path);
        }
    }
    Err(error("无法生成新的时间戳文件名，请重试。"))
}

#[cfg(feature = "desktop")]
pub fn choose_window(window: &tauri::WebviewWindow) -> Result<Option<View>> {
    use std::sync::atomic::{AtomicBool, Ordering};
    use tauri_plugin_dialog::DialogExt;
    static OPEN: AtomicBool = AtomicBool::new(false);
    if OPEN.swap(true, Ordering::AcqRel) {
        return Err(error("请先关闭当前文件夹选择窗口。"));
    }
    struct Guard;
    impl Drop for Guard {
        fn drop(&mut self) {
            OPEN.store(false, Ordering::Release);
        }
    }
    let _guard = Guard;
    let initial = get()?.directory;
    let path = window
        .dialog()
        .file()
        .set_parent(window)
        .set_title("选择截图和录制的保存位置")
        .set_directory(initial)
        .blocking_pick_folder();
    path.map(|path| {
        path.into_path()
            .map_err(|_| error("请选择本机文件夹。"))
            .and_then(|path| set(Some(path)))
    })
    .transpose()
}
