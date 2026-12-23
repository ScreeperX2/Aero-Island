use serde::{Deserialize, Serialize};
use std::process::Command;

#[cfg(windows)]
use std::os::windows::process::CommandExt;

#[cfg(windows)]
const CREATE_NO_WINDOW: u32 = 0x0800_0000;

const REPO_API_URL: &str = "https://api.github.com/repos/ScreeperX2/Aero-Island/releases/latest";
const REPO_RELEASES_URL: &str = "https://github.com/ScreeperX2/Aero-Island/releases/latest";

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateInfo {
    pub current_version: String,
    pub latest_version: String,
    pub has_update: bool,
    pub release_url: String,
    pub exe_download_url: Option<String>,
    pub dll_download_url: Option<String>,
    pub notes: String,
}

fn parse_semver(tag: &str) -> (u32, u32, u32) {
    let cleaned = tag.trim().trim_start_matches(['v', 'V']);
    let mut parts = cleaned.split('.').map(|s| s.parse::<u32>().unwrap_or(0));
    (
        parts.next().unwrap_or(0),
        parts.next().unwrap_or(0),
        parts.next().unwrap_or(0),
    )
}

pub fn check_github_update() -> UpdateInfo {
    let current = env!("CARGO_PKG_VERSION").to_string();
    let fallback = UpdateInfo {
        current_version: current.clone(),
        latest_version: current.clone(),
        has_update: false,
        release_url: REPO_RELEASES_URL.to_string(),
        exe_download_url: None,
        dll_download_url: None,
        notes: String::new(),
    };

    #[cfg(not(windows))]
    {
        return fallback;
    }

    #[cfg(windows)]
    {
        let script = format!(
            r#"$ProgressPreference='SilentlyContinue'; try {{ $r = Invoke-RestMethod -Uri '{}' -Headers @{{'User-Agent'='AeroIsland-Updater'}} -TimeoutSec 8; $exe = ($r.assets | Where-Object {{ $_.name -like '*.exe' }} | Select-Object -First 1).browser_download_url; $dll = ($r.assets | Where-Object {{ $_.name -eq 'WebView2Loader.dll' }} | Select-Object -First 1).browser_download_url; @{{ tag = $r.tag_name; url = $r.html_url; exe = $exe; dll = $dll; body = ($r.body | Out-String) }} | ConvertTo-Json -Compress }} catch {{ '' }}"#,
            REPO_API_URL
        );

        let Ok(out) = Command::new("powershell")
            .creation_flags(CREATE_NO_WINDOW)
            .args(["-NoProfile", "-Command", &script])
            .output()
        else {
            return fallback;
        };

        let raw = String::from_utf8_lossy(&out.stdout).trim().to_string();
        if raw.is_empty() {
            return fallback;
        }

        let Ok(val) = serde_json::from_str::<serde_json::Value>(&raw) else {
            return fallback;
        };

        let tag = val
            .get("tag")
            .and_then(|v| v.as_str())
            .unwrap_or(&current)
            .to_string();
        let latest_clean = tag.trim().trim_start_matches(['v', 'V']).to_string();
        let has_update = parse_semver(&tag) > parse_semver(&current);
        let release_url = val
            .get("url")
            .and_then(|v| v.as_str())
            .unwrap_or(REPO_RELEASES_URL)
            .to_string();
        let exe_download_url = val
            .get("exe")
            .and_then(|v| v.as_str())
            .filter(|s| !s.is_empty())
            .map(|s| s.to_string());
        let dll_download_url = val
            .get("dll")
            .and_then(|v| v.as_str())
            .filter(|s| !s.is_empty())
            .map(|s| s.to_string());
        let notes = val
            .get("body")
            .and_then(|v| v.as_str())
            .unwrap_or("")
            .trim()
            .chars()
            .take(400)
            .collect();

        UpdateInfo {
            current_version: current,
            latest_version: latest_clean,
            has_update,
            release_url,
            exe_download_url,
            dll_download_url,
            notes,
        }
    }
}

/// Downloads the latest exe (+ optional WebView2Loader.dll) to %TEMP%\aero-update,
/// then spawns a detached PowerShell swapper that waits for this PID to exit,
/// replaces Aero Island.exe in place, and relaunches it.
pub fn download_and_install_update(
    exe_url: String,
    dll_url: Option<String>,
) -> Result<(), String> {
    #[cfg(not(windows))]
    {
        let _ = (exe_url, dll_url);
        return Err("Auto-update is Windows-only.".to_string());
    }

    #[cfg(windows)]
    {
        let current_exe = std::env::current_exe().map_err(|e| e.to_string())?;
        let exe_dir = current_exe
            .parent()
            .ok_or_else(|| "Cannot resolve install directory".to_string())?;
        let tmp_dir = std::env::temp_dir().join("aero-island-update");
        let _ = std::fs::create_dir_all(&tmp_dir);

        let new_exe = tmp_dir.join("AeroIsland-new.exe");
        let new_dll = tmp_dir.join("WebView2Loader-new.dll");

        let dl_script = if let Some(dll) = dll_url.as_deref() {
            format!(
                "$ProgressPreference='SilentlyContinue'; Invoke-WebRequest -Uri '{}' -OutFile '{}' -UseBasicParsing -TimeoutSec 120; try {{ Invoke-WebRequest -Uri '{}' -OutFile '{}' -UseBasicParsing -TimeoutSec 60 }} catch {{}}",
                exe_url.replace('\'', "''"),
                new_exe.to_string_lossy().replace('\'', "''"),
                dll.replace('\'', "''"),
                new_dll.to_string_lossy().replace('\'', "''"),
            )
        } else {
            format!(
                "$ProgressPreference='SilentlyContinue'; Invoke-WebRequest -Uri '{}' -OutFile '{}' -UseBasicParsing -TimeoutSec 120",
                exe_url.replace('\'', "''"),
                new_exe.to_string_lossy().replace('\'', "''"),
            )
        };

        let status = Command::new("powershell")
            .creation_flags(CREATE_NO_WINDOW)
            .args(["-NoProfile", "-Command", &dl_script])
            .status()
            .map_err(|e| e.to_string())?;

        if !status.success() || !new_exe.exists() {
            return Err("Failed to download update package.".to_string());
        }

        let pid = std::process::id();
        let target_exe = current_exe.to_string_lossy().replace('\'', "''");
        let target_dll = exe_dir
            .join("WebView2Loader.dll")
            .to_string_lossy()
            .replace('\'', "''");
        let src_exe = new_exe.to_string_lossy().replace('\'', "''");
        let src_dll = new_dll.to_string_lossy().replace('\'', "''");
        let work_dir = exe_dir.to_string_lossy().replace('\'', "''");

        let swap_script = format!(
            "Start-Sleep -Milliseconds 600; for ($i=0; $i -lt 25; $i++) {{ if (-not (Get-Process -Id {pid} -ErrorAction SilentlyContinue)) {{ break }}; Start-Sleep -Milliseconds 250 }}; Copy-Item -Path '{src_exe}' -Destination '{target_exe}' -Force; if (Test-Path '{src_dll}') {{ Copy-Item -Path '{src_dll}' -Destination '{target_dll}' -Force }}; Start-Process -FilePath '{target_exe}' -WorkingDirectory '{work_dir}'"
        );

        Command::new("powershell")
            .creation_flags(CREATE_NO_WINDOW)
            .args(["-NoProfile", "-Command", &swap_script])
            .spawn()
            .map_err(|e| e.to_string())?;

        Ok(())
    }
}

pub fn open_url_in_browser(url: &str) {
    #[cfg(windows)]
    {
        let _ = Command::new("cmd")
            .creation_flags(CREATE_NO_WINDOW)
            .args(["/C", "start", "", url])
            .spawn();
    }
}
