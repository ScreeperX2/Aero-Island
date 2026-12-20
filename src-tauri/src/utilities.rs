use serde::{Deserialize, Serialize};
use std::process::Command;
use std::sync::{
    atomic::{AtomicBool, Ordering},
    Arc,
};
use std::thread;
use std::time::Duration;
use tauri::{AppHandle, Emitter};

#[cfg(windows)]
use std::os::windows::process::CommandExt;
#[cfg(windows)]
use windows::Win32::Foundation::POINT;
#[cfg(windows)]
use windows::Win32::Graphics::Gdi::{GetDC, GetPixel, ReleaseDC};
#[cfg(windows)]
use windows::Win32::Media::Audio::Endpoints::{IAudioEndpointVolume, IAudioMeterInformation};
#[cfg(windows)]
use windows::Win32::Media::Audio::{
    eCapture, eMultimedia, eRender, IMMDeviceEnumerator, MMDeviceEnumerator,
};
#[cfg(windows)]
use windows::Win32::System::Com::{
    CoCreateInstance, CoInitializeEx, CLSCTX_ALL, COINIT_MULTITHREADED,
};
#[cfg(windows)]
use windows::Win32::System::Shutdown::LockWorkStation;
#[cfg(windows)]
use windows::Win32::UI::Input::KeyboardAndMouse::{
    GetAsyncKeyState, VK_ESCAPE, VK_LBUTTON, VK_MENU, VK_SPACE,
};
#[cfg(windows)]
use windows::Win32::UI::WindowsAndMessaging::{
    GetCursorPos, GetForegroundWindow, GetWindowPlacement, WINDOWPLACEMENT, SW_SHOWMAXIMIZED,
};

#[cfg(windows)]
const CREATE_NO_WINDOW: u32 = 0x08000000;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PickedColor {
    pub hex: String,
    pub r: u8,
    pub g: u8,
    pub b: u8,
    pub committed: bool,
}

#[derive(Default)]
pub struct UtilityState {
    pub visualizer_active: AtomicBool,
    pub eyedropper_active: AtomicBool,
    pub command_hotkey_enabled: AtomicBool,
}

#[cfg(windows)]
fn get_mic_endpoint() -> Option<IAudioEndpointVolume> {
    unsafe {
        let enumerator: IMMDeviceEnumerator =
            CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL).ok()?;
        let device = enumerator
            .GetDefaultAudioEndpoint(eCapture, eMultimedia)
            .ok()?;
        device.Activate::<IAudioEndpointVolume>(CLSCTX_ALL, None).ok()
    }
}

pub fn get_mic_muted() -> bool {
    #[cfg(windows)]
    unsafe {
        let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
        if let Some(ep) = get_mic_endpoint() {
            return ep.GetMute().map(|b| b.as_bool()).unwrap_or(false);
        }
    }
    false
}

pub fn toggle_mic_mute() -> Result<bool, String> {
    #[cfg(windows)]
    unsafe {
        let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
        let ep = get_mic_endpoint().ok_or_else(|| "No microphone device found".to_string())?;
        let muted = ep.GetMute().map(|b| b.as_bool()).unwrap_or(false);
        ep.SetMute(!muted, std::ptr::null())
            .map_err(|e| e.to_string())?;
        return Ok(!muted);
    }
    #[cfg(not(windows))]
    {
        Ok(false)
    }
}

pub fn trigger_screenshot_snip() -> Result<(), String> {
    #[cfg(windows)]
    {
        Command::new("explorer")
            .arg("ms-screenclip:")
            .spawn()
            .map_err(|e| e.to_string())?;
        Ok(())
    }
    #[cfg(not(windows))]
    {
        Ok(())
    }
}

pub fn lock_workstation() -> Result<(), String> {
    #[cfg(windows)]
    unsafe {
        LockWorkStation().map_err(|e| e.to_string())?;
        Ok(())
    }
    #[cfg(not(windows))]
    {
        Ok(())
    }
}

pub fn sleep_workstation() -> Result<(), String> {
    #[cfg(windows)]
    {
        Command::new("rundll32.exe")
            .creation_flags(CREATE_NO_WINDOW)
            .args(["powrprof.dll,SetSuspendState", "0,1,0"])
            .spawn()
            .map_err(|e| e.to_string())?;
        Ok(())
    }
    #[cfg(not(windows))]
    {
        Ok(())
    }
}

pub fn start_eyedropper(app: AppHandle, state: Arc<UtilityState>) {
    if state.eyedropper_active.swap(true, Ordering::SeqCst) {
        return;
    }
    thread::spawn(move || {
        #[cfg(windows)]
        {
            // Small delay so the click that triggered the eyedropper doesn't immediately pick
            thread::sleep(Duration::from_millis(260));
            let mut last_hex = String::new();
            loop {
                if !state.eyedropper_active.load(Ordering::Relaxed) {
                    break;
                }
                unsafe {
                    if (GetAsyncKeyState(VK_ESCAPE.0 as i32) as u16 & 0x8000) != 0 {
                        let _ = app.emit("eyedropper-cancelled", true);
                        break;
                    }
                    let mut pt = POINT::default();
                    if GetCursorPos(&mut pt).is_ok() {
                        let hdc = GetDC(None);
                        if !hdc.is_invalid() {
                            let color = GetPixel(hdc, pt.x, pt.y);
                            let _ = ReleaseDC(None, hdc);
                            let raw = color.0;
                            if raw != 0xFFFFFFFF {
                                let r = (raw & 0xFF) as u8;
                                let g = ((raw >> 8) & 0xFF) as u8;
                                let b = ((raw >> 16) & 0xFF) as u8;
                                let hex = format!("#{:02X}{:02X}{:02X}", r, g, b);
                                let clicked =
                                    (GetAsyncKeyState(VK_LBUTTON.0 as i32) as u16 & 0x8000) != 0;
                                if clicked {
                                    let _ = crate::clipboard_history::set_clipboard_text(&hex);
                                    let _ = app.emit(
                                        "eyedropper-color",
                                        PickedColor {
                                            hex,
                                            r,
                                            g,
                                            b,
                                            committed: true,
                                        },
                                    );
                                    break;
                                } else if hex != last_hex {
                                    last_hex = hex.clone();
                                    let _ = app.emit(
                                        "eyedropper-color",
                                        PickedColor {
                                            hex,
                                            r,
                                            g,
                                            b,
                                            committed: false,
                                        },
                                    );
                                }
                            }
                        }
                    }
                }
                thread::sleep(Duration::from_millis(24));
            }
        }
        state.eyedropper_active.store(false, Ordering::SeqCst);
    });
}

pub fn start_audio_visualizer_and_hotkeys(app: AppHandle, state: Arc<UtilityState>) {
    // 1. Live audio peak meter for Media Visualizer (~25Hz only when visualizer view is visible)
    let app_vis = app.clone();
    let state_vis = state.clone();
    thread::spawn(move || {
        #[cfg(windows)]
        unsafe {
            let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
            let mut meter: Option<IAudioMeterInformation> = None;
            loop {
                if !state_vis.visualizer_active.load(Ordering::Relaxed) {
                    thread::sleep(Duration::from_millis(250));
                    continue;
                }
                if meter.is_none() {
                    if let Ok(en) = CoCreateInstance::<_, IMMDeviceEnumerator>(
                        &MMDeviceEnumerator,
                        None,
                        CLSCTX_ALL,
                    ) {
                        if let Ok(dev) = en.GetDefaultAudioEndpoint(eRender, eMultimedia) {
                            meter = dev.Activate::<IAudioMeterInformation>(CLSCTX_ALL, None).ok();
                        }
                    }
                }
                if let Some(m) = &meter {
                    match m.GetPeakValue() {
                        Ok(peak) => {
                            let _ = app_vis.emit("audio-peak", peak.clamp(0.0, 1.0));
                        }
                        Err(_) => {
                            meter = None;
                        }
                    }
                }
                thread::sleep(Duration::from_millis(80));
            }
        }
    });

    // 2. Global hotkey (Alt + Space), Alt-hold Dodge detector, and Maximized foreground detector
    thread::spawn(move || {
        let mut alt_space_was_down = false;
        let mut alt_was_down = false;
        let mut last_maximized = false;
        let mut max_tick = 0u32;

        loop {
            thread::sleep(Duration::from_millis(32));
            #[cfg(windows)]
            unsafe {
                let alt_down = (GetAsyncKeyState(VK_MENU.0 as i32) as u16 & 0x8000) != 0;
                let space_down = (GetAsyncKeyState(VK_SPACE.0 as i32) as u16 & 0x8000) != 0;

                // Alt-hold dodge pass-through
                if alt_down != alt_was_down {
                    alt_was_down = alt_down;
                    let _ = app.emit("alt-hold-changed", alt_down);
                }

                // Alt + Space global command bar trigger
                if state.command_hotkey_enabled.load(Ordering::Relaxed) {
                    let combo = alt_down && space_down;
                    if combo && !alt_space_was_down {
                        let _ = app.emit("command-bar-toggle", true);
                    }
                    alt_space_was_down = combo;
                }

                // Maximized foreground window check (~2Hz)
                max_tick += 1;
                if max_tick >= 16 {
                    max_tick = 0;
                    let fg = GetForegroundWindow();
                    let mut is_max = false;
                    if !fg.0.is_null() {
                        let mut wp = WINDOWPLACEMENT::default();
                        wp.length = std::mem::size_of::<WINDOWPLACEMENT>() as u32;
                        if GetWindowPlacement(fg, &mut wp).is_ok() {
                            is_max = wp.showCmd == SW_SHOWMAXIMIZED.0 as u32;
                        }
                    }
                    if is_max != last_maximized {
                        last_maximized = is_max;
                        let _ = app.emit("maximized-changed", is_max);
                    }
                }
            }
        }
    });
}
