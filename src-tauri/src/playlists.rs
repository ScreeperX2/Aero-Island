use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::fs::{self, File};
use std::io::{Read, Seek, SeekFrom, Write};
use std::net::TcpListener;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};
use std::thread;

const AUDIO_EXTS: &[&str] = &["mp3", "wav", "flac", "ogg", "m4a"];

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PlaylistTrack {
    pub id: String,
    pub name: String,
    pub file_name: String,
    pub path: String,
    pub extension: String,
    pub size_bytes: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MusicPlaylist {
    pub id: String,
    pub name: String,
    pub folder_path: String,
    pub tracks: Vec<PlaylistTrack>,
}

#[derive(Default)]
pub struct AudioServerState {
    pub port: Mutex<Option<u16>>,
    pub tokens: Arc<Mutex<HashMap<String, PathBuf>>>,
}

fn music_dir() -> PathBuf {
    if let Ok(profile) = std::env::var("USERPROFILE") {
        return PathBuf::from(profile).join("Music");
    }
    PathBuf::from(".")
}

fn content_type_for(path: &Path) -> &'static str {
    match path
        .extension()
        .and_then(|s| s.to_str())
        .map(|s| s.to_lowercase())
        .as_deref()
    {
        Some("mp3") => "audio/mpeg",
        Some("wav") => "audio/wav",
        Some("flac") => "audio/flac",
        Some("ogg") => "audio/ogg",
        Some("m4a") => "audio/mp4",
        _ => "application/octet-stream",
    }
}

fn collect_tracks(dir: &Path) -> Vec<PlaylistTrack> {
    let mut tracks = Vec::new();
    let Ok(entries) = fs::read_dir(dir) else {
        return tracks;
    };
    for entry in entries.flatten() {
        let p = entry.path();
        if !p.is_file() {
            continue;
        }
        let ext = p
            .extension()
            .and_then(|s| s.to_str())
            .map(|s| s.to_lowercase())
            .unwrap_or_default();
        if !AUDIO_EXTS.contains(&ext.as_str()) {
            continue;
        }
        let file_name = p
            .file_name()
            .map(|s| s.to_string_lossy().to_string())
            .unwrap_or_default();
        let name = p
            .file_stem()
            .map(|s| s.to_string_lossy().to_string())
            .unwrap_or_else(|| file_name.clone());
        let size_bytes = fs::metadata(&p).map(|m| m.len()).unwrap_or(0);
        let path_str = p.to_string_lossy().to_string();
        tracks.push(PlaylistTrack {
            id: path_str.clone(),
            name,
            file_name,
            path: path_str,
            extension: ext,
            size_bytes,
        });
    }
    tracks.sort_by(|a, b| a.name.to_lowercase().cmp(&b.name.to_lowercase()));
    tracks
}

pub fn scan_music_playlists() -> Vec<MusicPlaylist> {
    let root = music_dir();
    let mut playlists = Vec::new();

    // Direct audio files in Music root as "Library"
    let root_tracks = collect_tracks(&root);
    if !root_tracks.is_empty() {
        let folder_path = root.to_string_lossy().to_string();
        playlists.push(MusicPlaylist {
            id: folder_path.clone(),
            name: "Music Library".to_string(),
            folder_path,
            tracks: root_tracks,
        });
    }

    // Subfolders become playlists
    if let Ok(entries) = fs::read_dir(&root) {
        for entry in entries.flatten() {
            let p = entry.path();
            if !p.is_dir() {
                continue;
            }
            let tracks = collect_tracks(&p);
            if tracks.is_empty() {
                continue;
            }
            let name = p
                .file_name()
                .map(|s| s.to_string_lossy().to_string())
                .unwrap_or_else(|| "Playlist".to_string());
            let folder_path = p.to_string_lossy().to_string();
            playlists.push(MusicPlaylist {
                id: folder_path.clone(),
                name,
                folder_path,
                tracks,
            });
        }
    }

    playlists.sort_by(|a, b| a.name.to_lowercase().cmp(&b.name.to_lowercase()));
    playlists
}

pub fn ensure_audio_server(state: &AudioServerState) -> Result<u16, String> {
    let mut port_guard = state.port.lock().map_err(|e| e.to_string())?;
    if let Some(p) = *port_guard {
        return Ok(p);
    }

    let listener = TcpListener::bind("127.0.0.1:0").map_err(|e| e.to_string())?;
    let port = listener.local_addr().map_err(|e| e.to_string())?.port();
    let tokens = state.tokens.clone();

    thread::spawn(move || {
        for incoming in listener.incoming() {
            let Ok(mut stream) = incoming else { continue };
            let tokens_ref = tokens.clone();
            thread::spawn(move || {
                let mut buf = [0u8; 4096];
                let n = stream.read(&mut buf).unwrap_or(0);
                if n == 0 {
                    return;
                }
                let req = String::from_utf8_lossy(&buf[..n]);
                let first_line = req.lines().next().unwrap_or("");
                let req_path = first_line.split_whitespace().nth(1).unwrap_or("");
                let token = req_path.trim_start_matches("/a/");
                let path_opt = tokens_ref.lock().ok().and_then(|m| m.get(token).cloned());

                let Some(file_path) = path_opt else {
                    let _ = stream.write_all(b"HTTP/1.1 404 Not Found\r\nConnection: close\r\n\r\n");
                    return;
                };
                let Ok(mut f) = File::open(&file_path) else {
                    let _ = stream.write_all(b"HTTP/1.1 404 Not Found\r\nConnection: close\r\n\r\n");
                    return;
                };
                let total = f.metadata().map(|m| m.len()).unwrap_or(0);
                let ctype = content_type_for(&file_path);

                // Parse optional Range: bytes=start-end header for instant seeking
                let mut start = 0u64;
                let mut end = total.saturating_sub(1);
                let mut is_partial = false;
                for line in req.lines() {
                    if let Some(val) = line.strip_prefix("Range: bytes=").or_else(|| line.strip_prefix("range: bytes=")) {
                        let parts: Vec<&str> = val.trim().split('-').collect();
                        if let Some(s) = parts.first().and_then(|p| p.parse::<u64>().ok()) {
                            start = s.min(total.saturating_sub(1));
                            is_partial = true;
                        }
                        if let Some(e) = parts.get(1).and_then(|p| p.parse::<u64>().ok()) {
                            end = e.min(total.saturating_sub(1));
                        }
                    }
                }
                let len = end.saturating_sub(start) + 1;
                let header = if is_partial {
                    format!(
                        "HTTP/1.1 206 Partial Content\r\nContent-Type: {}\r\nAccept-Ranges: bytes\r\nAccess-Control-Allow-Origin: *\r\nContent-Range: bytes {}-{}/{}\r\nContent-Length: {}\r\nConnection: close\r\n\r\n",
                        ctype, start, end, total, len
                    )
                } else {
                    format!(
                        "HTTP/1.1 200 OK\r\nContent-Type: {}\r\nAccept-Ranges: bytes\r\nAccess-Control-Allow-Origin: *\r\nContent-Length: {}\r\nConnection: close\r\n\r\n",
                        ctype, total
                    )
                };
                let _ = stream.write_all(header.as_bytes());
                let _ = f.seek(SeekFrom::Start(start));
                let mut remaining = len;
                let mut chunk = [0u8; 32768];
                while remaining > 0 {
                    let to_read = remaining.min(chunk.len() as u64) as usize;
                    match f.read(&mut chunk[..to_read]) {
                        Ok(0) | Err(_) => break,
                        Ok(r) => {
                            if stream.write_all(&chunk[..r]).is_err() {
                                break;
                            }
                            remaining -= r as u64;
                        }
                    }
                }
                let _ = stream.flush();
            });
        }
    });

    *port_guard = Some(port);
    Ok(port)
}

pub fn get_track_stream_url(path: String, state: &AudioServerState) -> Result<String, String> {
    let p = PathBuf::from(&path);
    if !p.is_file() {
        return Err("Audio file not found".to_string());
    }
    let port = ensure_audio_server(state)?;
    let mut hash: u64 = 14695981039346656037;
    for b in path.bytes() {
        hash ^= b as u64;
        hash = hash.wrapping_mul(1099511628211);
    }
    let token = format!("{:x}", hash);
    if let Ok(mut guard) = state.tokens.lock() {
        guard.insert(token.clone(), p);
    }
    Ok(format!("http://127.0.0.1:{}/a/{}", port, token))
}

pub fn open_music_folder() -> Result<(), String> {
    let root = music_dir();
    let _ = fs::create_dir_all(&root);
    #[cfg(windows)]
    {
        std::process::Command::new("explorer")
            .arg(root)
            .spawn()
            .map_err(|e| e.to_string())?;
    }
    Ok(())
}
