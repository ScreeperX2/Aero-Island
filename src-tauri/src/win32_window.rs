use serde::{Deserialize, Serialize};
use std::sync::{
    atomic::{AtomicBool, Ordering},
    Arc, Mutex,
};
use std::thread;
use std::time::Duration;
use tauri::{AppHandle, Emitter, Manager, PhysicalPosition, WebviewWindow};

#[cfg(windows)]
use windows::core::BOOL;
#[cfg(windows)]
use windows::Win32::Foundation::{HWND, LPARAM, POINT, RECT};
#[cfg(windows)]
use windows::Win32::Graphics::Gdi::{
    EnumDisplayMonitors, GetMonitorInfoW, MonitorFromWindow, HDC, HMONITOR, MONITORINFOEXW,
    MONITOR_DEFAULTTONEAREST,
};
#[cfg(windows)]
use windows::Win32::UI::WindowsAndMessaging::{
    GetClassNameW, GetCursorPos, GetForegroundWindow, GetWindowLongPtrW, GetWindowRect,
    IsIconic, IsWindowVisible, SetWindowLongPtrW, SetWindowPos, GWL_EXSTYLE, HWND_TOPMOST,
    SWP_NOACTIVATE, SWP_NOMOVE, SWP_NOSIZE, WS_EX_APPWINDOW, WS_EX_NOACTIVATE, WS_EX_TOOLWINDOW,
    WS_EX_TRANSPARENT,
};

pub const OVERLAY_LOGICAL_WIDTH: f64 = 900.0;
pub const OVERLAY_LOGICAL_HEIGHT: f64 = 560.0;
/// Invisible glow padding margin inside the transparent window so wide feathered blurs never clip
pub const GLOW_TOP_PADDING: f64 = 48.0;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HitRect {
    pub x: f64,
    pub y: f64,
    pub width: f64,
    pub height: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MonitorDescriptor {
    pub index: usize,
    pub name: String,
    pub x: i32,
    pub y: i32,
    pub width: i32,
    pub height: i32,
    pub is_primary: bool,
    pub scale_factor: f64,
}

pub struct OverlayInteractionState {
    pub hit_rects: Mutex<Vec<HitRect>>,
    pub force_click_through: AtomicBool,
    pub auto_hide_fullscreen: AtomicBool,
    pub is_fullscreen: AtomicBool,
    pub is_dragging_files: AtomicBool,
    pub is_visible_manual: AtomicBool,
    pub dodge_pass_through: AtomicBool,
}

impl Default for OverlayInteractionState {
    fn default() -> Self {
        Self {
            hit_rects: Mutex::new(Vec::new()),
            force_click_through: AtomicBool::new(false),
            auto_hide_fullscreen: AtomicBool::new(true),
            is_fullscreen: AtomicBool::new(false),
            is_dragging_files: AtomicBool::new(false),
            is_visible_manual: AtomicBool::new(true),
            dodge_pass_through: AtomicBool::new(false),
        }
    }
}

#[cfg(windows)]
fn hwnd_from_webview(win: &WebviewWindow) -> Option<HWND> {
    win.hwnd()
        .ok()
        .map(|h| HWND(h.0 as usize as *mut core::ffi::c_void))
}

#[cfg(windows)]
pub fn configure_overlay_window(win: &WebviewWindow) {
    if let Some(hwnd) = hwnd_from_webview(win) {
        unsafe {
            let ex_style = GetWindowLongPtrW(hwnd, GWL_EXSTYLE);
            // Hide from Alt+Tab (WS_EX_TOOLWINDOW), remove taskbar presence, prevent focus stealing
            let mut next = ex_style | (WS_EX_TOOLWINDOW.0 as isize) | (WS_EX_NOACTIVATE.0 as isize);
            next &= !(WS_EX_APPWINDOW.0 as isize);
            SetWindowLongPtrW(hwnd, GWL_EXSTYLE, next);

            let _ = SetWindowPos(
                hwnd,
                Some(HWND_TOPMOST),
                0,
                0,
                0,
                0,
                SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE,
            );
        }
    }
}

#[cfg(not(windows))]
pub fn configure_overlay_window(_win: &WebviewWindow) {}

#[cfg(windows)]
pub fn apply_click_through_style(win: &WebviewWindow, ignore: bool) {
    let _ = win.set_ignore_cursor_events(ignore);
    if let Some(hwnd) = hwnd_from_webview(win) {
        unsafe {
            let ex_style = GetWindowLongPtrW(hwnd, GWL_EXSTYLE);
            let next = if ignore {
                ex_style | (WS_EX_TRANSPARENT.0 as isize)
            } else {
                ex_style & !(WS_EX_TRANSPARENT.0 as isize)
            };
            if next != ex_style {
                SetWindowLongPtrW(hwnd, GWL_EXSTYLE, next);
            }
        }
    }
}

#[cfg(not(windows))]
pub fn apply_click_through_style(win: &WebviewWindow, ignore: bool) {
    let _ = win.set_ignore_cursor_events(ignore);
}

pub fn list_monitors(app: &AppHandle) -> Vec<MonitorDescriptor> {
    let mut result = Vec::new();
    let primary_name = app
        .primary_monitor()
        .ok()
        .flatten()
        .and_then(|m| m.name().map(|s| s.to_string()));

    if let Ok(monitors) = app.available_monitors() {
        for (idx, m) in monitors.into_iter().enumerate() {
            let pos = m.position();
            let size = m.size();
            let name = m
                .name()
                .map(|s| s.to_string())
                .unwrap_or_else(|| format!("Display {}", idx + 1));
            let is_primary = primary_name
                .as_ref()
                .map(|p| p == &name)
                .unwrap_or(idx == 0);
            result.push(MonitorDescriptor {
                index: idx,
                name,
                x: pos.x,
                y: pos.y,
                width: size.width as i32,
                height: size.height as i32,
                is_primary,
                scale_factor: m.scale_factor(),
            });
        }
    }

    #[cfg(windows)]
    if result.is_empty() {
        unsafe extern "system" fn enum_proc(
            hmon: HMONITOR,
            _hdc: HDC,
            _rect: *mut RECT,
            lparam: LPARAM,
        ) -> BOOL {
            let list = &mut *(lparam.0 as *mut Vec<MonitorDescriptor>);
            let mut info = MONITORINFOEXW::default();
            info.monitorInfo.cbSize = std::mem::size_of::<MONITORINFOEXW>() as u32;
            if GetMonitorInfoW(hmon, &mut info as *mut _ as *mut _).as_bool() {
                let r = info.monitorInfo.rcMonitor;
                let is_primary = (info.monitorInfo.dwFlags & 1) != 0;
                let end = info
                    .szDevice
                    .iter()
                    .position(|&c| c == 0)
                    .unwrap_or(info.szDevice.len());
                let name = String::from_utf16_lossy(&info.szDevice[..end]);
                list.push(MonitorDescriptor {
                    index: list.len(),
                    name,
                    x: r.left,
                    y: r.top,
                    width: r.right - r.left,
                    height: r.bottom - r.top,
                    is_primary,
                    scale_factor: 1.0,
                });
            }
            BOOL(1)
        }
        unsafe {
            let _ = EnumDisplayMonitors(
                None,
                None,
                Some(enum_proc),
                LPARAM(&mut result as *mut _ as isize),
            );
        }
    }

    result
}

pub fn position_overlay_on_monitor(
    app: &AppHandle,
    monitor_index: usize,
    top_offset: i32,
    horizontal_offset: i32,
) {
    let Some(win) = app.get_webview_window("main") else {
        return;
    };

    let monitors = app.available_monitors().unwrap_or_default();
    let target = monitors
        .get(monitor_index)
        .cloned()
        .or_else(|| app.primary_monitor().ok().flatten());

    if let Some(m) = target {
        let scale = m.scale_factor();
        let pos = m.position();
        let size = m.size();
        let phys_w = (OVERLAY_LOGICAL_WIDTH * scale).round() as i32;
        let phys_h = (OVERLAY_LOGICAL_HEIGHT * scale).round() as i32;
        let raw_x = pos.x + (size.width as i32 - phys_w) / 2
            + (horizontal_offset as f64 * scale).round() as i32;
        let min_x = pos.x - (phys_w / 3);
        let max_x = pos.x + size.width as i32 - (phys_w * 2 / 3);
        let x = raw_x.clamp(min_x, max_x.max(min_x));
        let y = pos.y + ((top_offset as f64 - GLOW_TOP_PADDING) * scale).round() as i32;

        let _ = win.set_size(tauri::PhysicalSize::new(phys_w as u32, phys_h as u32));
        let _ = win.set_position(PhysicalPosition::new(x, y));
    }
}

#[cfg(windows)]
fn is_foreground_fullscreen_on_overlay_monitor(overlay_hwnd: HWND) -> bool {
    unsafe {
        let fg = GetForegroundWindow();
        if fg.0.is_null() || fg == overlay_hwnd {
            return false;
        }
        if !IsWindowVisible(fg).as_bool() || IsIconic(fg).as_bool() {
            return false;
        }

        // Ignore desktop shell / tray / start menu
        let mut class_buf = [0u16; 128];
        let len = GetClassNameW(fg, &mut class_buf);
        if len > 0 {
            let class_name = String::from_utf16_lossy(&class_buf[..len as usize]);
            if matches!(
                class_name.as_str(),
                "Progman"
                    | "WorkerW"
                    | "Shell_TrayWnd"
                    | "Shell_SecondaryTrayWnd"
                    | "Windows.UI.Core.CoreWindow"
                    | "TopLevelWindowForOverflowXamlIsland"
            ) {
                return false;
            }
        }

        let mut fg_rect = RECT::default();
        if GetWindowRect(fg, &mut fg_rect).is_err() {
            return false;
        }

        let overlay_mon = MonitorFromWindow(overlay_hwnd, MONITOR_DEFAULTTONEAREST);
        let fg_mon = MonitorFromWindow(fg, MONITOR_DEFAULTTONEAREST);
        if overlay_mon != fg_mon {
            return false;
        }

        let mut mon_info = MONITORINFOEXW::default();
        mon_info.monitorInfo.cbSize = std::mem::size_of::<MONITORINFOEXW>() as u32;
        if !GetMonitorInfoW(overlay_mon, &mut mon_info as *mut _ as *mut _).as_bool() {
            return false;
        }

        let mr = mon_info.monitorInfo.rcMonitor;
        // Tolerance of 2px for borderless fullscreen apps
        fg_rect.left <= mr.left + 2
            && fg_rect.top <= mr.top + 2
            && fg_rect.right >= mr.right - 2
            && fg_rect.bottom >= mr.bottom - 2
    }
}

pub fn start_cursor_and_fullscreen_watchers(
    app: AppHandle,
    state: Arc<OverlayInteractionState>,
) {
    // Adaptive cursor hit-test thread (click-through outside pill rects)
    // Sleeps 110ms when cursor is far below top strip (~9Hz), 24ms near top edge (~40Hz) — huge CPU savings!
    let app_cursor = app.clone();
    let state_cursor = state.clone();
    thread::spawn(move || {
        let mut last_ignore = true;
        let mut sleep_ms = 80u64;
        loop {
            thread::sleep(Duration::from_millis(sleep_ms));
            let Some(win) = app_cursor.get_webview_window("main") else {
                continue;
            };

            if state_cursor.force_click_through.load(Ordering::Relaxed)
                || state_cursor.dodge_pass_through.load(Ordering::Relaxed)
                || !state_cursor.is_visible_manual.load(Ordering::Relaxed)
                || (state_cursor.auto_hide_fullscreen.load(Ordering::Relaxed)
                    && state_cursor.is_fullscreen.load(Ordering::Relaxed))
            {
                if !last_ignore {
                    apply_click_through_style(&win, true);
                    last_ignore = true;
                }
                sleep_ms = 140;
                continue;
            }

            if state_cursor.is_dragging_files.load(Ordering::Relaxed) {
                if last_ignore {
                    apply_click_through_style(&win, false);
                    last_ignore = false;
                }
                sleep_ms = 40;
                continue;
            }

            #[cfg(windows)]
            {
                let mut pt = POINT::default();
                let mut inside = false;
                if unsafe { GetCursorPos(&mut pt).is_ok() } {
                    // Fast path: if cursor is well below top edge, stay in low-power sleep
                    if pt.y > 600 && last_ignore {
                        sleep_ms = 110;
                        continue;
                    }
                    if let (Ok(win_pos), Ok(scale)) = (win.outer_position(), win.scale_factor()) {
                        let lx = (pt.x - win_pos.x) as f64 / scale;
                        let ly = (pt.y - win_pos.y) as f64 / scale;
                        let near_top = ly >= -20.0 && ly <= 160.0;
                        sleep_ms = if near_top || !last_ignore { 24 } else { 110 };
                        if let Ok(rects) = state_cursor.hit_rects.lock() {
                            for r in rects.iter() {
                                let pad = 8.0; // generous edge cushion for smooth hover entry
                                if lx >= r.x - pad
                                    && lx <= r.x + r.width + pad
                                    && ly >= r.y - pad
                                    && ly <= r.y + r.height + pad
                                {
                                    inside = true;
                                    break;
                                }
                            }
                        }
                    }
                }
                let should_ignore = !inside;
                if should_ignore != last_ignore {
                    apply_click_through_style(&win, should_ignore);
                    last_ignore = should_ignore;
                }
            }
        }
    });

    // Fullscreen detection watcher (~0.8Hz)
    thread::spawn(move || {
        let mut last_fs = false;
        loop {
            thread::sleep(Duration::from_millis(1200));
            let Some(win) = app.get_webview_window("main") else {
                continue;
            };

            #[cfg(windows)]
            {
                let fs = if let Some(hwnd) = hwnd_from_webview(&win) {
                    if state.auto_hide_fullscreen.load(Ordering::Relaxed) {
                        is_foreground_fullscreen_on_overlay_monitor(hwnd)
                    } else {
                        false
                    }
                } else {
                    false
                };

                if fs != last_fs {
                    last_fs = fs;
                    state.is_fullscreen.store(fs, Ordering::Relaxed);
                    let _ = app.emit("fullscreen-changed", fs);
                }
            }
        }
    });
}
