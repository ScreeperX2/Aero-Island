use serde::{Deserialize, Serialize};
use std::collections::HashSet;
use std::thread;
use std::time::{Duration, SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, Emitter};

#[cfg(windows)]
use windows::UI::Notifications::Management::{
    UserNotificationListener, UserNotificationListenerAccessStatus,
};
#[cfg(windows)]
use windows::UI::Notifications::{KnownNotificationBindings, NotificationKinds};
#[cfg(windows)]
use windows::Win32::System::Com::{CoInitializeEx, COINIT_MULTITHREADED};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MirroredNotification {
    pub id: u32,
    pub app_name: String,
    pub title: String,
    pub body: String,
    pub timestamp: u64,
    pub is_whatsapp: bool,
}

#[cfg(windows)]
fn poll_windows_notifications() -> Result<Vec<MirroredNotification>, String> {
    let listener = UserNotificationListener::Current().map_err(|e| e.to_string())?;
    let status = listener
        .RequestAccessAsync()
        .map_err(|e| e.to_string())?
        .get()
        .map_err(|e| e.to_string())?;
    if status != UserNotificationListenerAccessStatus::Allowed {
        return Err("Notification access not granted".to_string());
    }

    let list = listener
        .GetNotificationsAsync(NotificationKinds::Toast)
        .map_err(|e| e.to_string())?
        .get()
        .map_err(|e| e.to_string())?;

    let mut out = Vec::new();
    let now = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0);

    for notif in list {
        let id = notif.Id().unwrap_or(0);
        let app_name = notif
            .AppInfo()
            .ok()
            .and_then(|ai| ai.DisplayInfo().ok())
            .and_then(|di| di.DisplayName().ok())
            .map(|s| s.to_string())
            .unwrap_or_else(|| "Windows".to_string());

        let mut title = String::new();
        let mut body = String::new();

        if let Ok(notification) = notif.Notification() {
            if let Ok(visual) = notification.Visual() {
                if let Ok(binding) =
                    visual.GetBinding(&KnownNotificationBindings::ToastGeneric().unwrap_or_default())
                {
                    if let Ok(texts) = binding.GetTextElements() {
                        for (idx, el) in texts.into_iter().enumerate() {
                            if let Ok(t) = el.Text() {
                                let s = t.to_string();
                                if idx == 0 {
                                    title = s;
                                } else if !s.is_empty() {
                                    if !body.is_empty() {
                                        body.push(' ');
                                    }
                                    body.push_str(&s);
                                }
                            }
                        }
                    }
                }
            }
        }

        if !title.is_empty() || !body.is_empty() {
            let lower_app = app_name.to_lowercase();
            let is_whatsapp =
                lower_app.contains("whatsapp") || lower_app.contains("5319275a.whatsappdesktop");
            out.push(MirroredNotification {
                id,
                app_name,
                title,
                body,
                timestamp: now,
                is_whatsapp,
            });
        }
    }

    Ok(out)
}

pub fn open_whatsapp() -> Result<(), String> {
    #[cfg(windows)]
    {
        std::process::Command::new("explorer")
            .arg("whatsapp:")
            .spawn()
            .map_err(|e| e.to_string())?;
    }
    Ok(())
}

pub fn dismiss_notification(id: u32) -> Result<(), String> {
    #[cfg(windows)]
    {
        unsafe {
            let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
        }
        if let Ok(listener) = UserNotificationListener::Current() {
            let _ = listener.RemoveNotification(id);
        }
    }
    let _ = id;
    Ok(())
}

pub fn start_notification_watcher(app: AppHandle) {
    thread::spawn(move || {
        #[cfg(windows)]
        unsafe {
            let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
        }

        let mut seen_ids: HashSet<u32> = HashSet::new();
        let mut initialized = false;

        loop {
            #[cfg(windows)]
            {
                match poll_windows_notifications() {
                    Ok(list) => {
                        let current_ids: HashSet<u32> = list.iter().map(|n| n.id).collect();
                        if initialized {
                            for n in &list {
                                if !seen_ids.contains(&n.id) {
                                    let _ = app.emit("notification-received", n);
                                    if n.is_whatsapp {
                                        let _ = app.emit("whatsapp-notification", n);
                                    }
                                }
                            }
                        } else {
                            initialized = true;
                        }
                        seen_ids = current_ids;
                    }
                    Err(_) => {
                        // Access may be denied in unpackaged desktop context; sleep longer and retry quietly
                        thread::sleep(Duration::from_secs(10));
                        continue;
                    }
                }
            }
            thread::sleep(Duration::from_millis(1800));
        }
    });
}
