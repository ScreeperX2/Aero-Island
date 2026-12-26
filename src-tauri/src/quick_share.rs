use serde::{Deserialize, Serialize};
use std::fs::{self, File};
use std::io::{Read, Write};
use std::net::{TcpListener, TcpStream, UdpSocket};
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
        // Connecting UDP does not send packets; it asks Windows which local IP routes out
        if socket.connect("1.1.1.1:80").is_ok() || socket.connect("8.8.8.8:80").is_ok() {
            if let Ok(addr) = socket.local_addr() {
                let ip = addr.ip().to_string();
                if !ip.starts_with("127.") && !ip.starts_with("169.254.") {
                    return ip;
                }
            }
        }
    }
    "127.0.0.1".to_string()
}

fn url_encode_filename(name: &str) -> String {
    name.bytes()
        .map(|b| match b {
            b'a'..=b'z' | b'A'..=b'Z' | b'0'..=b'9' | b'.' | b'-' | b'_' => (b as char).to_string(),
            b' ' => "%20".to_string(),
            _ => format!("%{:02X}", b),
        })
        .collect()
}

fn escape_html(s: &str) -> String {
    s.replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
        .replace('"', "&quot;")
        .replace('\'', "&#39;")
}

fn bind_lan_listener() -> Result<TcpListener, String> {
    for port in 45721u16..=45735u16 {
        if let Ok(l) = TcpListener::bind(("0.0.0.0", port)) {
            return Ok(l);
        }
    }
    TcpListener::bind("0.0.0.0:0").map_err(|e| e.to_string())
}

fn handle_client(
    mut stream: TcpStream,
    serve_path: String,
    serve_name: String,
    file_size: u64,
    page_route: String,
    dl_route: String,
) {
    // CRITICAL on Windows/Winsock: accepted sockets inherit non-blocking mode from the listener!
    // Must switch back to blocking mode so read()/write_all()/io::copy() never drop bytes with WouldBlock.
    let _ = stream.set_nonblocking(false);
    let _ = stream.set_read_timeout(Some(Duration::from_secs(5)));
    let _ = stream.set_write_timeout(Some(Duration::from_secs(60)));
    let _ = stream.set_nodelay(true);

    let mut req_buf = Vec::with_capacity(2048);
    let mut chunk = [0u8; 1024];
    loop {
        match stream.read(&mut chunk) {
            Ok(0) => break,
            Ok(n) => {
                req_buf.extend_from_slice(&chunk[..n]);
                if req_buf.windows(4).any(|w| w == b"\r\n\r\n") || req_buf.len() >= 8192 {
                    break;
                }
            }
            Err(_) => break,
        }
    }

    let req = String::from_utf8_lossy(&req_buf);
    let first_line = req.lines().next().unwrap_or("");
    let method = first_line.split_whitespace().next().unwrap_or("GET");
    let raw_path = first_line.split_whitespace().nth(1).unwrap_or("/");
    let req_path = raw_path.split('?').next().unwrap_or("/");

    if req_path == "/favicon.ico" {
        let _ = stream.write_all(b"HTTP/1.1 204 No Content\r\nConnection: close\r\n\r\n");
        let _ = stream.flush();
        return;
    }

    if req_path.starts_with(&dl_route) {
        match File::open(&serve_path) {
            Ok(mut f) => {
                let len = f.metadata().map(|m| m.len()).unwrap_or(file_size);
                let safe_name = url_encode_filename(&serve_name);
                let ascii_name: String = serve_name
                    .chars()
                    .map(|c| if c.is_ascii() && c != '"' && c != '\\' { c } else { '_' })
                    .collect();
                let headers = format!(
                    "HTTP/1.1 200 OK\r\nContent-Type: application/octet-stream\r\nContent-Length: {}\r\nContent-Disposition: attachment; filename=\"{}\"; filename*=UTF-8''{}\r\nCache-Control: no-store\r\nConnection: close\r\n\r\n",
                    len, ascii_name, safe_name
                );
                let _ = stream.write_all(headers.as_bytes());
                if method != "HEAD" {
                    let _ = std::io::copy(&mut f, &mut stream);
                }
            }
            Err(_) => {
                let body = b"File is no longer available.";
                let resp = format!(
                    "HTTP/1.1 404 Not Found\r\nContent-Type: text/plain\r\nContent-Length: {}\r\nConnection: close\r\n\r\n",
                    body.len()
                );
                let _ = stream.write_all(resp.as_bytes());
                let _ = stream.write_all(body);
            }
        }
    } else if req_path.starts_with(&page_route) || req_path == "/" {
        let mb = file_size as f64 / (1024.0 * 1024.0);
        let size_label = if mb >= 1.0 {
            format!("{:.2} MB", mb)
        } else {
            format!("{:.1} KB", file_size as f64 / 1024.0)
        };
        let escaped_name = escape_html(&serve_name);
        let html = format!(
            "<!doctype html><html lang='en'><head><meta charset='utf-8'><meta name='viewport' content='width=device-width,initial-scale=1'><title>AeroIsland Quick Share</title><style>*{{box-sizing:border-box}}body{{margin:0;min-height:100vh;display:grid;place-items:center;background:#070d10;color:#f5f7fa;font-family:system-ui,-apple-system,sans-serif;padding:24px}}.card{{max-width:360px;width:100%;background:rgba(20,26,30,.94);border:1px solid rgba(45,212,191,.35);border-radius:26px;padding:30px 26px;text-align:center;box-shadow:0 24px 60px rgba(0,0,0,.6)}}.badge{{display:inline-block;padding:4px 12px;border-radius:999px;background:rgba(45,212,191,.16);color:#2dd4bf;font-size:11px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;margin-bottom:14px}}h1{{font-size:19px;margin:0 0 8px;word-break:break-word}}.meta{{color:#94a3b8;font-size:13px;margin:0 0 24px}}.btn{{display:inline-block;width:100%;padding:14px 24px;background:linear-gradient(135deg,#14b8a6,#2dd4bf);color:#042f2e;text-decoration:none;border-radius:999px;font-weight:700;font-size:15px}}</style></head><body><div class='card'><div class='badge'>AeroIsland Quick Share</div><h1>{}</h1><p class='meta'>{}</p><a class='btn' href='{}' download>Download File</a></div></body></html>",
            escaped_name, size_label, dl_route
        );
        let resp = format!(
            "HTTP/1.1 200 OK\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: {}\r\nCache-Control: no-store\r\nConnection: close\r\n\r\n",
            html.len()
        );
        let _ = stream.write_all(resp.as_bytes());
        if method != "HEAD" {
            let _ = stream.write_all(html.as_bytes());
        }
    } else {
        let _ = stream.write_all(b"HTTP/1.1 404 Not Found\r\nContent-Length: 0\r\nConnection: close\r\n\r\n");
    }
    let _ = stream.flush();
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
        return Err(
            "Select a single file for Wi-Fi QR sharing (folders use Windows Share).".to_string(),
        );
    }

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

    let listener = bind_lan_listener()?;
    let port = listener.local_addr().map_err(|e| e.to_string())?.port();
    let _ = listener.set_nonblocking(true);

    let lan_ip = detect_lan_ip();
    let route = format!("/d/{:x}", token);
    let dl_route = format!("/dl/{:x}", token);
    let url = format!("http://{}:{}{}", lan_ip, port, route);

    let stop_flag = Arc::new(AtomicBool::new(false));
    let thread_flag = stop_flag.clone();
    let serve_path = file_path.clone();
    let serve_name = file_name.clone();
    let page_route = route.clone();

    thread::spawn(move || {
        let start = std::time::Instant::now();
        while !thread_flag.load(Ordering::Relaxed) && start.elapsed() < Duration::from_secs(600) {
            match listener.accept() {
                Ok((stream, _)) => {
                    let sp = serve_path.clone();
                    let sn = serve_name.clone();
                    let pr = page_route.clone();
                    let dr = dl_route.clone();
                    thread::spawn(move || {
                        handle_client(stream, sp, sn, file_size, pr, dr);
                    });
                }
                Err(ref e) if e.kind() == std::io::ErrorKind::WouldBlock => {
                    thread::sleep(Duration::from_millis(60));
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
