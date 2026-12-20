use serde::{Deserialize, Serialize};
use std::fs;
use std::path::Path;
use std::process::Command;
use std::sync::Mutex;
use std::time::{SystemTime, UNIX_EPOCH};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ShelfFile {
    pub id: String,
    pub path: String,
    pub name: String,
    pub extension: String,
    pub size_bytes: u64,
    pub kind: String,
    pub is_dir: bool,
    pub added_at: u64,
}

pub struct FileShelfState(pub Mutex<Vec<ShelfFile>>);

impl Default for FileShelfState {
    fn default() -> Self {
        Self(Mutex::new(Vec::new()))
    }
}

fn classify_kind(ext: &str, is_dir: bool) -> String {
    if is_dir {
        return "folder".to_string();
    }
    match ext {
        "png" | "jpg" | "jpeg" | "gif" | "webp" | "svg" | "bmp" | "ico" => "image",
        "pdf" => "pdf",
        "doc" | "docx" | "txt" | "md" | "rtf" => "doc",
        "rs" | "ts" | "tsx" | "js" | "jsx" | "py" | "json" | "toml" | "html" | "css" | "go"
        | "cpp" | "c" | "h" => "code",
        "zip" | "rar" | "7z" | "tar" | "gz" => "archive",
        "mp3" | "wav" | "flac" | "m4a" | "ogg" => "audio",
        "mp4" | "mkv" | "mov" | "avi" | "webm" => "video",
        _ => "file",
    }
    .to_string()
}

pub fn build_shelf_file(raw_path: &str) -> ShelfFile {
    let p = Path::new(raw_path);
    let name = p
        .file_name()
        .map(|s| s.to_string_lossy().to_string())
        .unwrap_or_else(|| raw_path.to_string());
    let is_dir = p.is_dir();
    let extension = if is_dir {
        String::new()
    } else {
        p.extension()
            .map(|s| s.to_string_lossy().to_lowercase())
            .unwrap_or_default()
    };
    let size_bytes = fs::metadata(p).map(|m| m.len()).unwrap_or(0);
    let added_at = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0);
    let id = format!("{}-{}", added_at, raw_path);
    let kind = classify_kind(&extension, is_dir);

    ShelfFile {
        id,
        path: raw_path.to_string(),
        name,
        extension,
        size_bytes,
        kind,
        is_dir,
        added_at,
    }
}

pub fn reveal_in_explorer(path: &str) -> Result<(), String> {
    #[cfg(windows)]
    {
        Command::new("explorer")
            .arg(format!("/select,{}", path))
            .spawn()
            .map_err(|e| e.to_string())?;
        Ok(())
    }
    #[cfg(not(windows))]
    {
        let _ = path;
        Err("Not supported on this platform".to_string())
    }
}

pub fn open_file_default(path: &str) -> Result<(), String> {
    #[cfg(windows)]
    {
        Command::new("cmd")
            .args(["/C", "start", "", path])
            .spawn()
            .map_err(|e| e.to_string())?;
        Ok(())
    }
    #[cfg(not(windows))]
    {
        let _ = path;
        Err("Not supported on this platform".to_string())
    }
}
