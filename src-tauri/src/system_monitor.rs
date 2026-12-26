use serde::{Deserialize, Serialize};
use std::process::Command;
use std::sync::{
    atomic::{AtomicBool, Ordering},
    Arc, Mutex,
};
use std::thread;
use std::time::Duration;
use tauri::{AppHandle, Emitter};

#[cfg(windows)]
use std::os::windows::process::CommandExt;
#[cfg(windows)]
use windows::Win32::Foundation::FILETIME;
#[cfg(windows)]
use windows::Win32::System::SystemInformation::{GlobalMemoryStatusEx, MEMORYSTATUSEX};
#[cfg(windows)]
use windows::Win32::System::Threading::GetSystemTimes;

#[cfg(windows)]
const CREATE_NO_WINDOW: u32 = 0x08000000;

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct SystemStats {
    pub cpu_percent: f32,
    pub ram_percent: f32,
    pub ram_used_gb: f32,
    pub ram_total_gb: f32,
    pub gpu_percent: f32,
    pub net_down_kbps: f32,
    pub net_up_kbps: f32,
}

#[derive(Default)]
pub struct MonitorControlState {
    pub active: AtomicBool,
    pub latest: Mutex<SystemStats>,
}

#[cfg(windows)]
fn filetime_to_u64(ft: FILETIME) -> u64 {
    ((ft.dwHighDateTime as u64) << 32) | (ft.dwLowDateTime as u64)
}

#[cfg(windows)]
fn sample_cpu_times() -> Option<(u64, u64, u64)> {
    unsafe {
        let mut idle = FILETIME::default();
        let mut kernel = FILETIME::default();
        let mut user = FILETIME::default();
        GetSystemTimes(Some(&mut idle), Some(&mut kernel), Some(&mut user)).ok()?;
        Some((
            filetime_to_u64(idle),
            filetime_to_u64(kernel),
            filetime_to_u64(user),
        ))
    }
}

#[cfg(windows)]
fn sample_memory() -> (f32, f32, f32) {
    unsafe {
        let mut mem = MEMORYSTATUSEX::default();
        mem.dwLength = std::mem::size_of::<MEMORYSTATUSEX>() as u32;
        if GlobalMemoryStatusEx(&mut mem).is_ok() {
            let total_gb = mem.ullTotalPhys as f64 / (1024.0 * 1024.0 * 1024.0);
            let avail_gb = mem.ullAvailPhys as f64 / (1024.0 * 1024.0 * 1024.0);
            let used_gb = (total_gb - avail_gb).max(0.0);
            return (mem.dwMemoryLoad as f32, used_gb as f32, total_gb as f32);
        }
    }
    (0.0, 0.0, 0.0)
}

#[cfg(windows)]
fn sample_gpu_and_net_rates() -> (Option<f32>, Option<(f32, f32)>) {
    let script = r#"
$gpu = ''
try {
  $samples = (Get-Counter '\GPU Engine(*engtype_3D)\Utilization Percentage' -ErrorAction Stop).CounterSamples
  if ($samples) { $gpu = [math]::Min(100, [math]::Round(($samples | Measure-Object CookedValue -Sum).Sum, 1)) }
} catch {}
$rx = 0.0; $tx = 0.0
try {
  $nics = Get-CimInstance Win32_PerfFormattedData_Tcpip_NetworkInterface -ErrorAction Stop
  foreach ($n in $nics) {
    $rx += [double]$n.BytesReceivedPersec
    $tx += [double]$n.BytesSentPersec
  }
} catch {}
$rxKb = [math]::Round($rx / 1024.0, 1)
$txKb = [math]::Round($tx / 1024.0, 1)
Write-Output "$gpu|$rxKb|$txKb"
"#;
    let out = Command::new("powershell")
        .creation_flags(CREATE_NO_WINDOW)
        .args(["-NoProfile", "-NonInteractive", "-Command", script])
        .output();
    if let Ok(o) = out {
        if o.status.success() {
            let text = String::from_utf8_lossy(&o.stdout).trim().to_string();
            let parts: Vec<&str> = text.split('|').collect();
            if parts.len() == 3 {
                let gpu = parts[0].trim().parse::<f32>().ok();
                let rx_kb = parts[1].trim().parse::<f32>().unwrap_or(0.0);
                let tx_kb = parts[2].trim().parse::<f32>().unwrap_or(0.0);
                return (gpu, Some((rx_kb, tx_kb)));
            }
        }
    }
    (None, None)
}

pub fn get_snapshot(state: &MonitorControlState) -> SystemStats {
    state.latest.lock().map(|s| s.clone()).unwrap_or_default()
}

pub fn start_system_monitor(app: AppHandle, state: Arc<MonitorControlState>) {
    // Fast CPU + RAM thread (~1Hz when visible or compact mode active, ~4s when hidden)
    let app_fast = app.clone();
    let state_fast = state.clone();
    thread::spawn(move || {
        #[cfg(windows)]
        let mut prev_cpu = sample_cpu_times();
        loop {
            let active = state_fast.active.load(Ordering::Relaxed);
            thread::sleep(if active {
                Duration::from_millis(1200)
            } else {
                Duration::from_millis(5000)
            });
            if !active {
                #[cfg(windows)]
                {
                    prev_cpu = sample_cpu_times();
                }
                continue;
            }

            let mut cpu_pct = 0.0f32;
            #[cfg(windows)]
            {
                if let (Some((pi, pk, pu)), Some((ci, ck, cu))) = (prev_cpu, sample_cpu_times()) {
                    let idle = ci.saturating_sub(pi) as f64;
                    let total = (ck.saturating_sub(pk) + cu.saturating_sub(pu)) as f64;
                    if total > 0.0 {
                        cpu_pct = (((total - idle) / total) * 100.0).clamp(0.0, 100.0) as f32;
                    }
                    prev_cpu = Some((ci, ck, cu));
                }
            }

            #[cfg(windows)]
            let (ram_pct, ram_used, ram_total) = sample_memory();
            #[cfg(not(windows))]
            let (ram_pct, ram_used, ram_total) = (0.0f32, 0.0f32, 0.0f32);

            let snapshot = if let Ok(mut guard) = state_fast.latest.lock() {
                guard.cpu_percent = (cpu_pct * 10.0).round() / 10.0;
                guard.ram_percent = ram_pct;
                guard.ram_used_gb = (ram_used * 10.0).round() / 10.0;
                guard.ram_total_gb = (ram_total * 10.0).round() / 10.0;
                guard.clone()
            } else {
                SystemStats::default()
            };
            let _ = app_fast.emit("system-stats", &snapshot);
        }
    });

    // Gentle GPU + Net live rate thread (only runs when monitor view is active!)
    thread::spawn(move || {
        loop {
            if !state.active.load(Ordering::Relaxed) {
                thread::sleep(Duration::from_millis(4000));
                continue;
            }
            #[cfg(windows)]
            {
                let (gpu, net_opt) = sample_gpu_and_net_rates();
                if let Ok(mut guard) = state.latest.lock() {
                    if let Some(g) = gpu {
                        guard.gpu_percent = g;
                    }
                    if let Some((down_kbps, up_kbps)) = net_opt {
                        guard.net_down_kbps = down_kbps;
                        guard.net_up_kbps = up_kbps;
                    }
                    let _ = app.emit("system-stats", &*guard);
                }
            }
            thread::sleep(Duration::from_millis(1800));
        }
    });
}
