use std::process::Command;
use std::sync::{
    atomic::{AtomicBool, AtomicU8, Ordering},
    Arc,
};
use std::thread;
use std::time::Duration;
use tauri::{AppHandle, Emitter};

#[cfg(windows)]
use std::os::windows::process::CommandExt;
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
    GetAsyncKeyState, VK_CONTROL, VK_MENU, VK_SHIFT, VK_SPACE,
};
#[cfg(windows)]
use windows::Win32::UI::WindowsAndMessaging::{
    GetForegroundWindow, GetWindowPlacement, SW_SHOWMAXIMIZED, WINDOWPLACEMENT,
};

#[cfg(windows)]
const CREATE_NO_WINDOW: u32 = 0x08000000;

#[derive(Default)]
pub struct UtilityState {
    pub visualizer_active: AtomicBool,
    pub command_hotkey_enabled: AtomicBool,
    /// 0 = Alt+Space, 1 = Ctrl+Space, 2 = Alt+Shift+Space, 3 = Ctrl+Shift+A
    pub command_hotkey_id: AtomicU8,
}

pub fn hotkey_string_to_id(combo: &str) -> u8 {
    match combo {
        "Ctrl+Space" => 1,
        "Alt+Shift+Space" => 2,
        "Ctrl+Shift+A" => 3,
        _ => 0,
    }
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

/// Native Windows file picker for custom Quick Action launchers (.exe / .lnk)
pub fn pick_action_file() -> Result<Option<String>, String> {
    #[cfg(windows)]
    {
        let script = r#"
Add-Type -AssemblyName System.Windows.Forms
$d = New-Object System.Windows.Forms.OpenFileDialog
$d.Filter = 'Programs & Shortcuts (*.exe;*.lnk)|*.exe;*.lnk|All Files (*.*)|*.*'
$d.Title = 'Select Program or Shortcut for Quick Action'
if ($d.ShowDialog() -eq [System.Windows.Forms.DialogResult]::OK) {
    Write-Output $d.FileName
}
"#;
        let out = Command::new("powershell")
            .creation_flags(CREATE_NO_WINDOW)
            .args(["-NoProfile", "-Sta", "-Command", script])
            .output()
            .map_err(|e| e.to_string())?;
        let path = String::from_utf8_lossy(&out.stdout).trim().to_string();
        if path.is_empty() {
            Ok(None)
        } else {
            Ok(Some(path))
        }
    }
    #[cfg(not(windows))]
    {
        Ok(None)
    }
}

/// Safely launches a user-configured .exe or .lnk shortcut
pub fn launch_custom_action(path: String) -> Result<(), String> {
    let p = std::path::Path::new(&path);
    if !p.exists() {
        return Err(format!("Target not found: {}", path));
    }
    #[cfg(windows)]
    {
        let ext = p
            .extension()
            .and_then(|s| s.to_str())
            .map(|s| s.to_lowercase())
            .unwrap_or_default();
        if ext == "lnk" {
            Command::new("cmd")
                .creation_flags(CREATE_NO_WINDOW)
                .args(["/C", "start", "", &path])
                .spawn()
                .map_err(|e| e.to_string())?;
        } else {
            let mut cmd = Command::new(&path);
            if let Some(parent) = p.parent() {
                cmd.current_dir(parent);
            }
            cmd.spawn().map_err(|e| e.to_string())?;
        }
        Ok(())
    }
    #[cfg(not(windows))]
    {
        Err("Not supported on this platform".to_string())
    }
}

pub fn start_audio_visualizer_and_hotkeys(app: AppHandle, state: Arc<UtilityState>) {
    // 1. Live audio peak meter (only runs when Media Visualizer is open & playing)
    let app_vis = app.clone();
    let state_vis = state.clone();
    thread::spawn(move || {
        #[cfg(windows)]
        unsafe {
            let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
            let mut meter: Option<IAudioMeterInformation> = None;
            loop {
                if !state_vis.visualizer_active.load(Ordering::Relaxed) {
                    thread::sleep(Duration::from_millis(320));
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

    // 2. Global hotkey (Alt + Space), Alt-hold Dodge detector, and Maximized detector
    thread::spawn(move || {
        let mut alt_space_was_down = false;
        let mut alt_was_down = false;
        let mut last_maximized = false;
        let mut max_tick = 0u32;

        loop {
            thread::sleep(Duration::from_millis(36));
            #[cfg(windows)]
            unsafe {
                let alt_down = (GetAsyncKeyState(VK_MENU.0 as i32) as u16 & 0x8000) != 0;
                let ctrl_down = (GetAsyncKeyState(VK_CONTROL.0 as i32) as u16 & 0x8000) != 0;
                let shift_down = (GetAsyncKeyState(VK_SHIFT.0 as i32) as u16 & 0x8000) != 0;
                let space_down = (GetAsyncKeyState(VK_SPACE.0 as i32) as u16 & 0x8000) != 0;
                let a_down = (GetAsyncKeyState(0x41) as u16 & 0x8000) != 0;

                if alt_down != alt_was_down {
                    alt_was_down = alt_down;
                    let _ = app.emit("alt-hold-changed", alt_down);
                }

                if state.command_hotkey_enabled.load(Ordering::Relaxed) {
                    let hk = state.command_hotkey_id.load(Ordering::Relaxed);
                    let combo = match hk {
                        1 => ctrl_down && space_down && !alt_down,
                        2 => alt_down && shift_down && space_down,
                        3 => ctrl_down && shift_down && a_down,
                        _ => alt_down && space_down && !shift_down,
                    };
                    if combo && !alt_space_was_down {
                        let _ = app.emit("command-bar-toggle", true);
                    }
                    alt_space_was_down = combo;
                }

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
