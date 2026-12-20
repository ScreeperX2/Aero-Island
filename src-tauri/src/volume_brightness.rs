use serde::{Deserialize, Serialize};
use std::process::Command;
use std::thread;
use std::time::Duration;
use tauri::{AppHandle, Emitter};

#[cfg(windows)]
use std::os::windows::process::CommandExt;
#[cfg(windows)]
use windows::Win32::Media::Audio::Endpoints::IAudioEndpointVolume;
#[cfg(windows)]
use windows::Win32::Media::Audio::{eMultimedia, eRender, IMMDeviceEnumerator, MMDeviceEnumerator};
#[cfg(windows)]
use windows::Win32::System::Com::{
    CoCreateInstance, CoInitializeEx, CLSCTX_ALL, COINIT_MULTITHREADED,
};

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct VolumeState {
    pub level: u32,
    pub muted: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct BrightnessState {
    pub level: u32,
    pub supported: bool,
}

#[cfg(windows)]
fn get_endpoint_volume() -> Option<IAudioEndpointVolume> {
    unsafe {
        let enumerator: IMMDeviceEnumerator =
            CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL).ok()?;
        let device = enumerator
            .GetDefaultAudioEndpoint(eRender, eMultimedia)
            .ok()?;
        device.Activate::<IAudioEndpointVolume>(CLSCTX_ALL, None).ok()
    }
}

pub fn get_volume() -> VolumeState {
    #[cfg(windows)]
    unsafe {
        let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
        if let Some(ep) = get_endpoint_volume() {
            let scalar = ep.GetMasterVolumeLevelScalar().unwrap_or(0.5);
            let muted = ep.GetMute().map(|b| b.as_bool()).unwrap_or(false);
            return VolumeState {
                level: (scalar * 100.0).round().clamp(0.0, 100.0) as u32,
                muted,
            };
        }
    }
    VolumeState {
        level: 50,
        muted: false,
    }
}

pub fn set_volume(level: u32) -> Result<VolumeState, String> {
    #[cfg(windows)]
    unsafe {
        let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
        let ep = get_endpoint_volume().ok_or_else(|| "No audio output endpoint".to_string())?;
        let scalar = (level.min(100) as f32) / 100.0;
        ep.SetMasterVolumeLevelScalar(scalar, std::ptr::null())
            .map_err(|e| e.to_string())?;
        if level > 0 {
            let _ = ep.SetMute(false, std::ptr::null());
        }
        return Ok(get_volume());
    }
    #[cfg(not(windows))]
    {
        Ok(VolumeState {
            level: level.min(100),
            muted: false,
        })
    }
}

pub fn toggle_mute() -> Result<VolumeState, String> {
    #[cfg(windows)]
    unsafe {
        let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
        let ep = get_endpoint_volume().ok_or_else(|| "No audio output endpoint".to_string())?;
        let muted = ep.GetMute().map(|b| b.as_bool()).unwrap_or(false);
        ep.SetMute(!muted, std::ptr::null())
            .map_err(|e| e.to_string())?;
        return Ok(get_volume());
    }
    #[cfg(not(windows))]
    {
        Ok(VolumeState {
            level: 50,
            muted: false,
        })
    }
}

#[cfg(windows)]
const CREATE_NO_WINDOW: u32 = 0x08000000;

pub fn get_brightness() -> BrightnessState {
    #[cfg(windows)]
    {
        let output = Command::new("powershell")
            .creation_flags(CREATE_NO_WINDOW)
            .args([
                "-NoProfile",
                "-NonInteractive",
                "-Command",
                "(Get-CimInstance -Namespace root/WMI -ClassName WmiMonitorBrightness -ErrorAction SilentlyContinue | Select-Object -First 1 -ExpandProperty CurrentBrightness)",
            ])
            .output();
        if let Ok(out) = output {
            if out.status.success() {
                let s = String::from_utf8_lossy(&out.stdout).trim().to_string();
                if let Ok(v) = s.parse::<u32>() {
                    return BrightnessState {
                        level: v.min(100),
                        supported: true,
                    };
                }
            }
        }
    }
    BrightnessState {
        level: 75,
        supported: false,
    }
}

pub fn set_brightness(level: u32) -> Result<BrightnessState, String> {
    let clamped = level.min(100);
    #[cfg(windows)]
    {
        let script = format!(
            "$m = Get-CimInstance -Namespace root/WMI -ClassName WmiMonitorBrightnessMethods -ErrorAction SilentlyContinue | Select-Object -First 1; if ($m) {{ Invoke-CimMethod -InputObject $m -MethodName WmiSetBrightness -Arguments @{{ Brightness = {}; Timeout = 1 }} | Out-Null; Write-Output 'OK' }}",
            clamped
        );
        let output = Command::new("powershell")
            .creation_flags(CREATE_NO_WINDOW)
            .args(["-NoProfile", "-NonInteractive", "-Command", &script])
            .output()
            .map_err(|e| e.to_string())?;
        let text = String::from_utf8_lossy(&output.stdout);
        let supported = text.contains("OK");
        Ok(BrightnessState {
            level: clamped,
            supported,
        })
    }
    #[cfg(not(windows))]
    {
        Ok(BrightnessState {
            level: clamped,
            supported: false,
        })
    }
}

pub fn start_volume_brightness_watcher(app: AppHandle) {
    // Fast volume watcher (~10Hz) for instant glassy HUD on media keys
    let app_vol = app.clone();
    thread::spawn(move || {
        #[cfg(windows)]
        unsafe {
            let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
        }
        let mut last = get_volume();
        loop {
            thread::sleep(Duration::from_millis(120));
            let current = get_volume();
            if current != last {
                last = current.clone();
                let _ = app_vol.emit("volume-changed", &current);
            }
        }
    });

    // Slower brightness watcher (every 2.5s) to keep CPU negligible
    thread::spawn(move || {
        let mut last = get_brightness();
        if !last.supported {
            return;
        }
        loop {
            thread::sleep(Duration::from_millis(2500));
            let current = get_brightness();
            if current.supported && current.level != last.level {
                last = current.clone();
                let _ = app.emit("brightness-changed", &current);
            }
        }
    });
}
