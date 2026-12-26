use serde::{Deserialize, Serialize};
use std::thread;
use std::time::Duration;
use tauri::{AppHandle, Emitter};

#[cfg(windows)]
use windows::core::PCWSTR;
#[cfg(windows)]
use windows::Win32::System::Registry::{
    RegCloseKey, RegEnumKeyExW, RegOpenKeyExW, RegQueryValueExW, HKEY, HKEY_CURRENT_USER,
    KEY_READ, REG_QWORD,
};

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Default)]
#[serde(rename_all = "camelCase")]
pub struct PrivacyState {
    pub mic_active: bool,
    pub camera_active: bool,
    pub mic_apps: Vec<String>,
    pub camera_apps: Vec<String>,
}

#[cfg(windows)]
fn to_wide(s: &str) -> Vec<u16> {
    s.encode_utf16().chain(std::iter::once(0)).collect()
}

#[cfg(windows)]
fn friendly_app_name(raw_key: &str) -> String {
    let cleaned = raw_key
        .replace('#', "\\")
        .rsplit('\\')
        .next()
        .unwrap_or(raw_key)
        .replace(".exe", "")
        .replace(".EXE", "");
    cleaned
        .split('_')
        .next()
        .unwrap_or(&cleaned)
        .to_string()
}

#[cfg(windows)]
fn is_subkey_in_use(hkey: HKEY) -> bool {
    unsafe {
        let val_name = to_wide("LastUsedTimeStop");
        let mut data = [0u8; 8];
        let mut data_len = 8u32;
        let mut val_type = Default::default();
        if RegQueryValueExW(
            hkey,
            PCWSTR(val_name.as_ptr()),
            None,
            Some(&mut val_type),
            Some(data.as_mut_ptr()),
            Some(&mut data_len),
        )
        .is_ok()
            && val_type == REG_QWORD
            && data_len == 8
        {
            let stop_time = u64::from_le_bytes(data);
            if stop_time == 0 {
                // Confirm it actually started (LastUsedTimeStart > 0)
                let start_name = to_wide("LastUsedTimeStart");
                let mut sdata = [0u8; 8];
                let mut slen = 8u32;
                let mut stype = Default::default();
                if RegQueryValueExW(
                    hkey,
                    PCWSTR(start_name.as_ptr()),
                    None,
                    Some(&mut stype),
                    Some(sdata.as_mut_ptr()),
                    Some(&mut slen),
                )
                .is_ok()
                    && u64::from_le_bytes(sdata) > 0
                {
                    return true;
                }
            }
        }
        false
    }
}

#[cfg(windows)]
fn scan_consent_subkey(path: &str, out: &mut Vec<String>) {
    unsafe {
        let mut root = HKEY::default();
        let wide_path = to_wide(path);
        if RegOpenKeyExW(
            HKEY_CURRENT_USER,
            PCWSTR(wide_path.as_ptr()),
            None,
            KEY_READ,
            &mut root,
        )
        .is_err()
        {
            return;
        }

        let mut index = 0u32;
        loop {
            let mut name_buf = [0u16; 512];
            let mut name_len = name_buf.len() as u32;
            let status = RegEnumKeyExW(
                root,
                index,
                Some(windows::core::PWSTR(name_buf.as_mut_ptr())),
                &mut name_len,
                None,
                None,
                None,
                None,
            );
            if status.is_err() {
                break;
            }
            index += 1;
            let name = String::from_utf16_lossy(&name_buf[..name_len as usize]);
            if name == "NonPackaged" {
                let np_path = format!("{}\\NonPackaged", path);
                scan_consent_subkey(&np_path, out);
                continue;
            }
            let child_path = format!("{}\\{}", path, name);
            let wide_child = to_wide(&child_path);
            let mut child_key = HKEY::default();
            if RegOpenKeyExW(
                HKEY_CURRENT_USER,
                PCWSTR(wide_child.as_ptr()),
                None,
                KEY_READ,
                &mut child_key,
            )
            .is_ok()
            {
                if is_subkey_in_use(child_key) {
                    let friendly = friendly_app_name(&name);
                    if !friendly.is_empty() && !out.contains(&friendly) {
                        out.push(friendly);
                    }
                }
                let _ = RegCloseKey(child_key);
            }
        }
        let _ = RegCloseKey(root);
    }
}

pub fn get_privacy_state() -> PrivacyState {
    let mut mic_apps = Vec::new();
    let mut camera_apps = Vec::new();
    #[cfg(windows)]
    {
        scan_consent_subkey(
            r"SOFTWARE\Microsoft\Windows\CurrentVersion\CapabilityAccessManager\ConsentStore\microphone",
            &mut mic_apps,
        );
        scan_consent_subkey(
            r"SOFTWARE\Microsoft\Windows\CurrentVersion\CapabilityAccessManager\ConsentStore\webcam",
            &mut camera_apps,
        );
    }
    PrivacyState {
        mic_active: !mic_apps.is_empty(),
        camera_active: !camera_apps.is_empty(),
        mic_apps,
        camera_apps,
    }
}

pub fn start_privacy_watcher(app: AppHandle) {
    thread::spawn(move || {
        let mut last = get_privacy_state();
        let _ = app.emit("privacy-changed", &last);
        loop {
            thread::sleep(Duration::from_millis(3500));
            let current = get_privacy_state();
            if current != last {
                last = current.clone();
                let _ = app.emit("privacy-changed", &current);
            }
        }
    });
}
