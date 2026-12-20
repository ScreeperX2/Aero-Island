use serde::{Deserialize, Serialize};
use std::fs::{self, File};
use std::io::{Read, Write};
use std::net::{TcpListener, UdpSocket};
use std::path::Path;
use std::process::Command;
use std::sync::{
    atomic::{AtomicBool, Ordering},
    Arc, Mutex,
};
use std::thread;
use std::time::{Duration, SystemTime, UNIX_EPOCH};

#[cfg(windows)]
use std::os::windows::process::CommandExt;

#[cfg(windows)]
const CREATE_NO_WINDOW: u32 = 0x08000000;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ShareSession {
    pub url: String,
    pub file_name: String,
    pub file_size: u64,
    pub port: u16,
    pub active: bool,
}

#[derive(Default)]
pub struct QuickShareState {
    pub stop_flag: Mutex<Option<Arc<AtomicBool>>>,
    pub current: Mutex<Option<ShareSession>>,
}

fn detect_lan_ip() -> String {
    if let Ok(socket) = UdpSocket::bind("0.0.0.0:0") {
        if socket.connect("8.8.8.8:80").is_ok() {
            if let Ok(addr) = socket.local_addr() {
                return addr.ip().to_string();
            }
        }
    }
    "127.0.0.1".to_string()
}

fn url_encode_filename(name: &str) -> String {
    name.chars()
        .map(|c| match c {
            'a'..='z' | 'A'..='Z' | '0'..='9' | '.' | '-' | '_' => c.to_string(),
            ' ' => "%20".to_string(),
            _ => format!("%{:02X}", c as u32 & 0xFF),
        })
        .collect()
}

pub fn stop_share_session(state: &QuickShareState) {
    if let Ok(mut flag_guard) = state.stop_flag.lock() {
        if let Some(flag) = flag_guard.take() {
            flag.store(true, Ordering::Relaxed);
        }
    }
    if let Ok(mut cur) = state.current.lock() {
        *cur = None;
    }
}

pub fn start_lan_share(file_path: String, state: &QuickShareState) -> Result<ShareSession, String> {
    let p = Path::new(&file_path);
    if !p.exists() || p.is_dir() {
        return Err("Select a single file for Wi-Fi QR sharing (folders use Windows Share).".to_string());
    }

    // Stop any previous one-shot share server
    stop_share_session(state);

    let file_name = p
        .file_name()
        .map(|s| s.to_string_lossy().to_string())
        .unwrap_or_else(|| "shared-file".to_string());
    let file_size = fs::metadata(p).map(|m| m.len()).unwrap_or(0);
    let token = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| (d.as_nanos() & 0xFFFFFF) as u32)
        .unwrap_or(4242);

    let listener = TcpListener::bind("0.0.0.0:0").map_err(|e| e.to_string())?;
    let port = listener.local_addr().map_err(|e| e.to_string())?.port();
    let _ = listener.set_nonblocking(true);

    let lan_ip = detect_lan_ip();
    let route = format!("/d/{:x}", token);
    let url = format!("http://{}:{}{}", lan_ip, port, route);

    let stop_flag = Arc::new(AtomicBool::new(false));
    let thread_flag = stop_flag.clone();
    let serve_path = file_path.clone();
    let serve_name = file_name.clone();
    let dl_route = format!("/dl/{:x}", token);
    let page_route = route.clone();

    thread::spawn(move || {
        let start = std::time::Instant::now();
        // Auto-expire after 10 minutes
        while !thread_flag.load(Ordering::Relaxed) && start.elapsed() < Duration::from_secs(600) {
            match listener.accept() {
                Ok((mut stream, _)) => {
                    let mut buf = [0u8; 2048];
                    let _ = stream.set_read_timeout(Some(Duration::from_secs(2)));
                    let n = stream.read(&mut buf).unwrap_or(0);
                    let req = String::from_utf8_lossy(&buf[..n]);
                    let first_line = req.lines().next().unwrap_or("");
                    let req_path = first_line.split_whitespace().nth(1).unwrap_or("/");

                    if req_path.starts_with(&dl_route) {
                        if let Ok(mut f) = File::open(&serve_path) {
                            let len = f.metadata().map(|m| m.len()).unwrap_or(0);
                            let safe_name = url_encode_filename(&serve_name);
                            let headers = format!(
                                "HTTP/1.1 200 OK\r\nContent-Type: application/octet-stream\r\nContent-Length: {}\r\nContent-Disposition: attachment; filename=\"{}\"; filename*=UTF-8''{}\r\nConnection: close\r\n\r\n",
                                len,
                                serve_name.replace('"', ""),
                                safe_name
                            );
                            let _ = stream.write_all(headers.as_bytes());
                            let _ = std::io::copy(&mut f, &mut stream);
                        } else {
                            let _ = stream.write_all(b"HTTP/1.1 404 Not Found\r\nConnection: close\r\n\r\nFile missing");
                        }
                    } else if req_path.starts_with(&page_route) || req_path == "/" {
                        let mb = file_size as f64 / (1024.0 * 1024.0);
                        let size_label = if mb >= 1.0 {
                            format!("{:.2} MB", mb)
                        } else {
                            format!("{:.1} KB", file_size as f64 / 1024.0)
                        };
                        let html = format!(
                            "<!doctype html><html><head><meta name='viewport' content='width=device-width,initial-scale=1'><title>AeroIsland Quick Share</title><style>body{{margin:0;min-height:100vh;display:grid;place-items:center;background:#0f1116;color:#f5f7fa;font-family:system-ui,sans-serif;padding:24px}}.card{{max-width:360px;width:100%;background:rgba(32,34,40,.9);border:1px solid rgba(255,255,255,.16);border-radius:24px;padding:28px;text-align:center;box-shadow:0 20px 50px rgba(0,0,0,.5)}}h1{{font-size:18px;margin:0 0 6px}}p{{color:#94a3b8;font-size:13px;margin:0 0 22px;word-break:break-word}}.btn{{display:inline-block;padding:13px 26px;background:#3b82f6;color:#fff;text-decoration:none;border-radius:999px;font-weight:600;font-size:15px}}</style></head><body><div class='card'><h1>AeroIsland Quick Share</h1><p>{} · {}</p><a class='btn' href='{}'>Download File</a></div></body></html>",
                            serve_name, size_label, dl_route
                        );
                        let resp = format!(
                            "HTTP/1.1 200 OK\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{}",
                            html.len(),
                            html
                        );
                        let _ = stream.write_all(resp.as_bytes());
                    } else {
                        let _ = stream.write_all(b"HTTP/1.1 404 Not Found\r\nConnection: close\r\n\r\n");
                    }
                    let _ = stream.flush();
                }
                Err(ref e) if e.kind() == std::io::ErrorKind::WouldBlock => {
                    thread::sleep(Duration::from_millis(80));
                }
                Err(_) => break,
            }
        }
    });

    let session = ShareSession {
        url,
        file_name,
        file_size,
        port,
        active: true,
    };
    if let Ok(mut fg) = state.stop_flag.lock() {
        *fg = Some(stop_flag);
    }
    if let Ok(mut cur) = state.current.lock() {
        *cur = Some(session.clone());
    }
    Ok(session)
}

pub fn trigger_windows_share(path: String) -> Result<(), String> {
    #[cfg(windows)]
    {
        // Try invoking Quick Share / Windows Explorer reveal with Share verb fallback
        let escaped = path.replace('\'', "''");
        let script = format!(
            "$p = '{}'; if (Test-Path $p) {{ $sh = New-Object -ComObject Shell.Application; $dir = Split-Path $p; $name = Split-Path $p -Leaf; $item = $sh.NameSpace($dir).ParseName($name); if ($item) {{ $v = $item.Verbs() | Where-Object {{ $_.Name -match 'Share' }} | Select-Object -First 1; if ($v) {{ $v.DoIt() }} else {{ Start-Process explorer.exe \"/select,`\"$p`\"\" }} }} }}",
            escaped
        );
        Command::new("powershell")
            .creation_flags(CREATE_NO_WINDOW)
            .args(["-NoProfile", "-NonInteractive", "-Command", &script])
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
