use serde::{Deserialize, Serialize};
use std::collections::HashSet;
use std::thread;
use std::time::Duration;
use tauri::{AppHandle, Emitter};

#[cfg(windows)]
use windows::Devices::Bluetooth::BluetoothDevice;
#[cfg(windows)]
use windows::Devices::Enumeration::DeviceInformation;
#[cfg(windows)]
use windows::Win32::System::Com::{CoInitializeEx, COINIT_MULTITHREADED};
#[cfg(windows)]
use windows::Win32::System::Power::{GetSystemPowerStatus, SYSTEM_POWER_STATUS};

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct BatteryState {
    pub has_battery: bool,
    pub percentage: u32,
    pub is_charging: bool,
    pub ac_plugged: bool,
    pub battery_saver: bool,
    pub remaining_seconds: Option<u32>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BluetoothEvent {
    pub device_name: String,
    pub connected: bool,
}

pub fn get_battery_state() -> BatteryState {
    #[cfg(windows)]
    unsafe {
        let mut status = SYSTEM_POWER_STATUS::default();
        if GetSystemPowerStatus(&mut status).is_ok() {
            let has_battery = status.BatteryFlag != 128 && status.BatteryLifePercent <= 100;
            let percentage = if status.BatteryLifePercent <= 100 {
                status.BatteryLifePercent as u32
            } else {
                100
            };
            let ac_plugged = status.ACLineStatus == 1;
            let is_charging = ac_plugged && (status.BatteryFlag & 8 != 0 || percentage < 100);
            let battery_saver = status.SystemStatusFlag == 1;
            let remaining_seconds = if status.BatteryLifeTime != u32::MAX {
                Some(status.BatteryLifeTime)
            } else {
                None
            };
            return BatteryState {
                has_battery,
                percentage,
                is_charging,
                ac_plugged,
                battery_saver,
                remaining_seconds,
            };
        }
    }

    BatteryState {
        has_battery: false,
        percentage: 100,
        is_charging: false,
        ac_plugged: true,
        battery_saver: false,
        remaining_seconds: None,
    }
}

#[cfg(windows)]
fn query_connected_bluetooth_devices() -> Vec<String> {
    let mut names = Vec::new();
    let Ok(selector) = BluetoothDevice::GetDeviceSelectorFromConnectionStatus(
        windows::Devices::Bluetooth::BluetoothConnectionStatus::Connected,
    ) else {
        return names;
    };
    let Ok(op) = DeviceInformation::FindAllAsyncAqsFilter(&selector) else {
        return names;
    };
    let Ok(devices) = op.get() else {
        return names;
    };
    for info in devices {
        if let Ok(name) = info.Name() {
            let s = name.to_string();
            if !s.is_empty() && !names.contains(&s) {
                names.push(s);
            }
        }
    }
    names
}

pub fn get_connected_bluetooth_devices() -> Vec<String> {
    #[cfg(windows)]
    {
        unsafe {
            let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
        }
        query_connected_bluetooth_devices()
    }
    #[cfg(not(windows))]
    {
        Vec::new()
    }
}

pub fn start_power_and_bluetooth_watchers(app: AppHandle) {
    // Battery watcher (every 2s)
    let app_bat = app.clone();
    thread::spawn(move || {
        let mut last = get_battery_state();
        loop {
            thread::sleep(Duration::from_secs(2));
            let current = get_battery_state();
            if current != last {
                let plugged_changed = current.ac_plugged != last.ac_plugged;
                last = current.clone();
                let _ = app_bat.emit("battery-changed", &current);
                if plugged_changed {
                    let _ = app_bat.emit("battery-popup", &current);
                }
            }
        }
    });

    // Bluetooth device connect/disconnect watcher (every 4s)
    thread::spawn(move || {
        #[cfg(windows)]
        unsafe {
            let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
        }
        let mut known: HashSet<String> = get_connected_bluetooth_devices().into_iter().collect();
        loop {
            thread::sleep(Duration::from_secs(4));
            let current: HashSet<String> = get_connected_bluetooth_devices().into_iter().collect();

            for added in current.difference(&known) {
                let _ = app.emit(
                    "bluetooth-event",
                    BluetoothEvent {
                        device_name: added.clone(),
                        connected: true,
                    },
                );
            }
            for removed in known.difference(&current) {
                let _ = app.emit(
                    "bluetooth-event",
                    BluetoothEvent {
                        device_name: removed.clone(),
                        connected: false,
                    },
                );
            }
            known = current;
        }
    });
}
