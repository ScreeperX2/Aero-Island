use base64::engine::general_purpose::STANDARD as BASE64;
use base64::Engine;
use image::{ImageBuffer, ImageFormat, Rgba};
use serde::{Deserialize, Serialize};
use std::io::Cursor;
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::{Duration, SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, Emitter};

#[cfg(windows)]
use windows::Win32::Foundation::{HANDLE, HGLOBAL};
#[cfg(windows)]
use windows::Win32::System::DataExchange::{
    CloseClipboard, EmptyClipboard, GetClipboardData, GetClipboardSequenceNumber,
    IsClipboardFormatAvailable, OpenClipboard, SetClipboardData,
};
#[cfg(windows)]
use windows::Win32::System::Memory::{GlobalAlloc, GlobalLock, GlobalSize, GlobalUnlock, GMEM_MOVEABLE};

const CF_UNICODETEXT: u32 = 13;
const CF_DIB: u32 = 8;
const MAX_CLIPBOARD_ITEMS: usize = 30;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ClipboardEntry {
    pub id: String,
    pub kind: String, // "text" | "link" | "image"
    pub text: Option<String>,
    pub image_data_url: Option<String>,
    pub pinned: bool,
    pub sensitive: bool,
    pub timestamp: u64,
}

#[derive(Default)]
pub struct ClipboardState(pub Arc<Mutex<Vec<ClipboardEntry>>>);

fn looks_sensitive(text: &str) -> bool {
    let trimmed = text.trim();
    if trimmed.is_empty() {
        return false;
    }
    let lower = trimmed.to_lowercase();
    if lower.contains("password")
        || lower.contains("secret")
        || lower.contains("api_key")
        || lower.contains("apikey")
        || lower.contains("bearer ")
        || trimmed.starts_with("sk-")
        || trimmed.starts_with("ghp_")
        || trimmed.starts_with("AIza")
    {
        return true;
    }
    // 4-8 digit OTP-like numeric string
    if (4..=8).contains(&trimmed.len()) && trimmed.chars().all(|c| c.is_ascii_digit()) {
        return true;
    }
    false
}

fn looks_link(text: &str) -> bool {
    let t = text.trim();
    (t.starts_with("http://") || t.starts_with("https://")) && !t.contains('\n') && !t.contains(' ')
}

#[cfg(windows)]
fn read_clipboard_text() -> Option<String> {
    unsafe {
        if IsClipboardFormatAvailable(CF_UNICODETEXT).is_err() {
            return None;
        }
        if OpenClipboard(None).is_err() {
            return None;
        }
        let result = (|| {
            let handle: HANDLE = GetClipboardData(CF_UNICODETEXT).ok()?;
            let hglobal = HGLOBAL(handle.0);
            let ptr = GlobalLock(hglobal) as *const u16;
            if ptr.is_null() {
                return None;
            }
            let max_units = GlobalSize(hglobal) / 2;
            let slice = std::slice::from_raw_parts(ptr, max_units);
            let len = slice.iter().position(|&c| c == 0).unwrap_or(slice.len());
            let text = String::from_utf16_lossy(&slice[..len]);
            let _ = GlobalUnlock(hglobal);
            if text.trim().is_empty() {
                None
            } else {
                Some(text)
            }
        })();
        let _ = CloseClipboard();
        result
    }
}

#[cfg(windows)]
fn read_clipboard_image_data_url() -> Option<String> {
    unsafe {
        if IsClipboardFormatAvailable(CF_DIB).is_err() {
            return None;
        }
        if OpenClipboard(None).is_err() {
            return None;
        }
        let result = (|| {
            let handle: HANDLE = GetClipboardData(CF_DIB).ok()?;
            let hglobal = HGLOBAL(handle.0);
            let size = GlobalSize(hglobal);
            if size < 40 || size > 24 * 1024 * 1024 {
                return None;
            }
            let ptr = GlobalLock(hglobal) as *const u8;
            if ptr.is_null() {
                return None;
            }
            let bytes = std::slice::from_raw_parts(ptr, size).to_vec();
            let _ = GlobalUnlock(hglobal);

            // Parse BITMAPINFOHEADER
            let header_size = u32::from_le_bytes(bytes[0..4].try_into().ok()?) as usize;
            let width = i32::from_le_bytes(bytes[4..8].try_into().ok()?);
            let height_raw = i32::from_le_bytes(bytes[8..12].try_into().ok()?);
            let bit_count = u16::from_le_bytes(bytes[14..16].try_into().ok()?);
            if width <= 0 || height_raw == 0 || (bit_count != 24 && bit_count != 32) {
                return None;
            }
            let height = height_raw.unsigned_abs();
            let w = width as u32;
            let top_down = height_raw < 0;
            let pixel_offset = header_size.min(bytes.len());
            let bpp = (bit_count / 8) as usize;
            let stride = ((w as usize * bpp) + 3) & !3;
            if pixel_offset + stride * height as usize > bytes.len() {
                return None;
            }

            let mut img = ImageBuffer::<Rgba<u8>, Vec<u8>>::new(w, height);
            for y in 0..height {
                let src_y = if top_down { y } else { height - 1 - y } as usize;
                let row = &bytes[pixel_offset + src_y * stride..];
                for x in 0..w {
                    let i = x as usize * bpp;
                    let b = row[i];
                    let g = row[i + 1];
                    let r = row[i + 2];
                    let a = if bpp == 4 { row[i + 3] } else { 255 };
                    img.put_pixel(x, y, Rgba([r, g, b, if a == 0 && bpp == 4 { 255 } else { a }]));
                }
            }

            // Resize thumbnail for lightweight glass UI
            let thumb = if w > 420 || height > 260 {
                image::DynamicImage::ImageRgba8(img)
                    .thumbnail(420, 260)
                    .to_rgba8()
            } else {
                img
            };
            let mut png_bytes = Vec::new();
            thumb
                .write_to(&mut Cursor::new(&mut png_bytes), ImageFormat::Png)
                .ok()?;
            Some(format!("data:image/png;base64,{}", BASE64.encode(&png_bytes)))
        })();
        let _ = CloseClipboard();
        result
    }
}

pub fn set_clipboard_text(text: &str) -> Result<(), String> {
    #[cfg(windows)]
    unsafe {
        if OpenClipboard(None).is_err() {
            return Err("Could not open clipboard".to_string());
        }
        let _ = EmptyClipboard();
        let wide: Vec<u16> = text.encode_utf16().chain(std::iter::once(0)).collect();
        let byte_len = wide.len() * 2;
        if let Ok(hmem) = GlobalAlloc(GMEM_MOVEABLE, byte_len) {
            let ptr = GlobalLock(hmem) as *mut u16;
            if !ptr.is_null() {
                std::ptr::copy_nonoverlapping(wide.as_ptr(), ptr, wide.len());
                let _ = GlobalUnlock(hmem);
                let _ = SetClipboardData(CF_UNICODETEXT, Some(HANDLE(hmem.0)));
            }
        }
        let _ = CloseClipboard();
        Ok(())
    }
    #[cfg(not(windows))]
    {
        let _ = text;
        Ok(())
    }
}

pub fn start_clipboard_watcher(app: AppHandle, state: Arc<Mutex<Vec<ClipboardEntry>>>) {
    thread::spawn(move || {
        #[cfg(windows)]
        let mut last_seq = unsafe { GetClipboardSequenceNumber() };

        loop {
            thread::sleep(Duration::from_millis(1200));
            #[cfg(windows)]
            {
                let seq = unsafe { GetClipboardSequenceNumber() };
                if seq == last_seq {
                    continue;
                }
                last_seq = seq;

                let now = SystemTime::now()
                    .duration_since(UNIX_EPOCH)
                    .map(|d| d.as_secs())
                    .unwrap_or(0);

                let new_entry = if let Some(text) = read_clipboard_text() {
                    let kind = if looks_link(&text) { "link" } else { "text" };
                    let sensitive = looks_sensitive(&text);
                    Some(ClipboardEntry {
                        id: format!("txt-{}-{}", now, seq),
                        kind: kind.to_string(),
                        text: Some(text.chars().take(1200).collect()),
                        image_data_url: None,
                        pinned: false,
                        sensitive,
                        timestamp: now,
                    })
                } else {
                    read_clipboard_image_data_url().map(|data_url| ClipboardEntry {
                        id: format!("img-{}-{}", now, seq),
                        kind: "image".to_string(),
                        text: Some("Screenshot / Image".to_string()),
                        image_data_url: Some(data_url),
                        pinned: false,
                        sensitive: false,
                        timestamp: now,
                    })
                };

                if let Some(entry) = new_entry {
                    if let Ok(mut guard) = state.lock() {
                        // Avoid exact duplicate at top
                        let dup = guard.first().is_some_and(|top| {
                            top.kind == entry.kind
                                && top.text == entry.text
                                && top.image_data_url.as_ref().map(|s| s.len())
                                    == entry.image_data_url.as_ref().map(|s| s.len())
                        });
                        if !dup {
                            guard.insert(0, entry);
                            // Keep pinned entries plus up to MAX_CLIPBOARD_ITEMS total
                            while guard.len() > MAX_CLIPBOARD_ITEMS {
                                if let Some(pos) = guard.iter().rposition(|e| !e.pinned) {
                                    guard.remove(pos);
                                } else {
                                    break;
                                }
                            }
                            let snapshot = guard.clone();
                            drop(guard);
                            let _ = app.emit("clipboard-updated", &snapshot);
                        }
                    }
                }
            }
        }
    });
}
