use serde::{Deserialize, Serialize};
use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;
use tauri::{AppHandle, Emitter};

#[cfg(windows)]
use std::os::windows::process::CommandExt;

#[cfg(windows)]
const CREATE_NO_WINDOW: u32 = 0x08000000;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ConverterInfo {
    pub file_path: String,
    pub file_name: String,
    pub category: String, // "video" | "audio" | "image" | "doc" | "unsupported"
    pub current_ext: String,
    pub targets: Vec<String>,
    pub ffmpeg_available: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ConvertResult {
    pub output_path: String,
    pub file_name: String,
    pub size_bytes: u64,
}

fn find_ffmpeg() -> Option<String> {
    let candidates = [
        "ffmpeg".to_string(),
        r"C:\Program Files (x86)\ffmpeg\bin\ffmpeg.exe".to_string(),
        r"C:\Program Files\ffmpeg\bin\ffmpeg.exe".to_string(),
    ];
    for c in candidates {
        let mut cmd = Command::new(&c);
        #[cfg(windows)]
        cmd.creation_flags(CREATE_NO_WINDOW);
        if let Ok(out) = cmd.arg("-version").output() {
            if out.status.success() {
                return Some(c);
            }
        }
    }
    None
}

pub fn inspect_file(path: &str) -> ConverterInfo {
    let p = Path::new(path);
    let file_name = p
        .file_name()
        .map(|s| s.to_string_lossy().to_string())
        .unwrap_or_else(|| path.to_string());
    let ext = p
        .extension()
        .and_then(|s| s.to_str())
        .map(|s| s.to_lowercase())
        .unwrap_or_default();
    let ffmpeg_available = find_ffmpeg().is_some();

    let (category, all_targets): (&str, &[&str]) = match ext.as_str() {
        "mp4" | "mkv" | "mov" | "avi" | "webm" => (
            "video",
            &[
                "mp4", "mkv", "mov", "avi", "webm", "gif",
                // Also extract audio directly from video files
                "mp3", "wav", "ogg", "flac", "m4a", "aac",
            ],
        ),
        "gif" => ("video", &["mp4", "mkv", "mov", "avi", "webm"]),
        "mp3" | "wav" | "ogg" | "flac" | "m4a" | "aac" => {
            ("audio", &["mp3", "wav", "ogg", "flac", "m4a", "aac"])
        }
        "png" | "jpg" | "jpeg" | "webp" | "bmp" | "ico" => {
            ("image", &["png", "jpg", "jpeg", "webp", "bmp", "ico"])
        }
        "txt" | "md" => ("doc", &["txt", "md"]),
        "json" | "csv" => ("doc", &["json", "csv"]),
        _ => ("unsupported", &[]),
    };

    let targets = all_targets
        .iter()
        .filter(|&&t| t != ext.as_str())
        .map(|s| s.to_string())
        .collect();

    ConverterInfo {
        file_path: path.to_string(),
        file_name,
        category: category.to_string(),
        current_ext: ext,
        targets,
        ffmpeg_available,
    }
}

fn unique_output_path(source: &Path, target_ext: &str) -> PathBuf {
    let parent = source.parent().unwrap_or_else(|| Path::new("."));
    let stem = source
        .file_stem()
        .map(|s| s.to_string_lossy().to_string())
        .unwrap_or_else(|| "converted".to_string());
    let out_dir = parent.join("Converted");
    let _ = fs::create_dir_all(&out_dir);
    let mut candidate = out_dir.join(format!("{}.{}", stem, target_ext));
    let mut idx = 1u32;
    while candidate.exists() {
        candidate = out_dir.join(format!("{}_{}.{}", stem, idx, target_ext));
        idx += 1;
    }
    candidate
}

fn convert_json_to_csv(text: &str) -> Result<String, String> {
    let val: serde_json::Value = serde_json::from_str(text).map_err(|e| e.to_string())?;
    let arr = val
        .as_array()
        .ok_or_else(|| "JSON must be an array of objects to convert to CSV".to_string())?;
    if arr.is_empty() {
        return Ok(String::new());
    }
    let first = arr[0]
        .as_object()
        .ok_or_else(|| "JSON array items must be objects".to_string())?;
    let headers: Vec<String> = first.keys().cloned().collect();
    let mut out = String::new();
    out.push_str(&headers.join(","));
    out.push('\n');
    for item in arr {
        if let Some(obj) = item.as_object() {
            let row: Vec<String> = headers
                .iter()
                .map(|k| {
                    let s = obj
                        .get(k)
                        .map(|v| match v {
                            serde_json::Value::String(st) => st.clone(),
                            other => other.to_string(),
                        })
                        .unwrap_or_default();
                    if s.contains(',') || s.contains('"') || s.contains('\n') {
                        format!("\"{}\"", s.replace('"', "\"\""))
                    } else {
                        s
                    }
                })
                .collect();
            out.push_str(&row.join(","));
            out.push('\n');
        }
    }
    Ok(out)
}

fn convert_csv_to_json(text: &str) -> Result<String, String> {
    let mut lines = text.lines().filter(|l| !l.trim().is_empty());
    let header_line = lines.next().ok_or_else(|| "CSV is empty".to_string())?;
    let headers: Vec<String> = header_line
        .split(',')
        .map(|s| s.trim().trim_matches('"').to_string())
        .collect();
    let mut rows = Vec::new();
    for line in lines {
        let cols: Vec<&str> = line.split(',').collect();
        let mut obj = serde_json::Map::new();
        for (i, h) in headers.iter().enumerate() {
            let val = cols
                .get(i)
                .map(|s| s.trim().trim_matches('"').to_string())
                .unwrap_or_default();
            obj.insert(h.clone(), serde_json::Value::String(val));
        }
        rows.push(serde_json::Value::Object(obj));
    }
    serde_json::to_string_pretty(&rows).map_err(|e| e.to_string())
}

pub fn convert_file(
    app: &AppHandle,
    source_path: String,
    target_ext: String,
) -> Result<ConvertResult, String> {
    let src = Path::new(&source_path);
    if !src.is_file() {
        return Err("Source file does not exist".to_string());
    }
    let src_ext = src
        .extension()
        .and_then(|s| s.to_str())
        .map(|s| s.to_lowercase())
        .unwrap_or_default();
    let target = target_ext.trim_start_matches('.').to_lowercase();
    let out_path = unique_output_path(src, &target);

    let _ = app.emit("converter-progress", 20u32);

    // Pure-Rust Document / Data conversions
    if (src_ext == "txt" && target == "md") || (src_ext == "md" && target == "txt") {
        let content = fs::read_to_string(src).map_err(|e| e.to_string())?;
        fs::write(&out_path, content).map_err(|e| e.to_string())?;
    } else if src_ext == "json" && target == "csv" {
        let content = fs::read_to_string(src).map_err(|e| e.to_string())?;
        let csv = convert_json_to_csv(&content)?;
        fs::write(&out_path, csv).map_err(|e| e.to_string())?;
    } else if src_ext == "csv" && target == "json" {
        let content = fs::read_to_string(src).map_err(|e| e.to_string())?;
        let json = convert_csv_to_json(&content)?;
        fs::write(&out_path, json).map_err(|e| e.to_string())?;
    } else if (src_ext == "png" || src_ext == "bmp") && (target == "png" || target == "bmp") {
        let img = image::open(src).map_err(|e| e.to_string())?;
        let _ = app.emit("converter-progress", 60u32);
        img.save(&out_path).map_err(|e| e.to_string())?;
    } else {
        // Use FFmpeg for audio, video, GIF, JPG, WEBP, ICO conversions
        let ffmpeg = find_ffmpeg().ok_or_else(|| {
            "FFmpeg not found. Install via: winget install Gyan.FFmpeg".to_string()
        })?;
        let _ = app.emit("converter-progress", 45u32);
        let mut cmd = Command::new(ffmpeg);
        #[cfg(windows)]
        cmd.creation_flags(CREATE_NO_WINDOW);
        cmd.args(["-y", "-i", &source_path]);
        if target == "gif" {
            cmd.args(["-vf", "fps=12,scale=480:-1:flags=lanczos"]);
        } else if target == "ico" {
            cmd.args(["-vf", "scale=256:256:force_original_aspect_ratio=decrease"]);
        } else if matches!(target.as_str(), "mp3" | "wav" | "ogg" | "flac" | "m4a" | "aac") {
            // Strip video stream when extracting audio from video files
            cmd.arg("-vn");
            match target.as_str() {
                "mp3" => {
                    cmd.args(["-c:a", "libmp3lame", "-q:a", "2"]);
                }
                "m4a" | "aac" => {
                    cmd.args(["-c:a", "aac", "-b:a", "192k"]);
                }
                "ogg" => {
                    cmd.args(["-c:a", "libvorbis", "-q:a", "5"]);
                }
                "flac" => {
                    cmd.args(["-c:a", "flac"]);
                }
                "wav" => {
                    cmd.args(["-c:a", "pcm_s16le"]);
                }
                _ => {}
            }
        }
        cmd.arg(&out_path);

        let output = cmd.output().map_err(|e| e.to_string())?;
        if !output.status.success() {
            let err = String::from_utf8_lossy(&output.stderr);
            let tail: String = err.chars().rev().take(240).collect::<Vec<_>>().into_iter().rev().collect();
            return Err(format!("Conversion failed: {}", tail.trim()));
        }
    }

    let _ = app.emit("converter-progress", 100u32);
    let size_bytes = fs::metadata(&out_path).map(|m| m.len()).unwrap_or(0);
    let file_name = out_path
        .file_name()
        .map(|s| s.to_string_lossy().to_string())
        .unwrap_or_default();

    Ok(ConvertResult {
        output_path: out_path.to_string_lossy().to_string(),
        file_name,
        size_bytes,
    })
}
