mod clipboard_history;
mod converter;
mod file_shelf;
mod media_smtc;
mod notifications;
mod playlists;
mod power_bluetooth;
mod privacy_indicators;
mod quick_share;
mod settings;
mod system_monitor;
mod updater;
mod utilities;
mod volume_brightness;
mod win32_window;

use clipboard_history::{set_clipboard_text, start_clipboard_watcher, ClipboardEntry, ClipboardState};
use converter::{convert_file, inspect_file, ConvertResult, ConverterInfo};
use file_shelf::{build_shelf_file, open_file_default, reveal_in_explorer, FileShelfState, ShelfFile};
use media_smtc::MediaState;
use notifications::open_whatsapp;
use playlists::{get_track_stream_url, open_music_folder as open_music_dir, scan_music_playlists as scan_playlists, AudioServerState, MusicPlaylist};
use power_bluetooth::{BatteryState, BluetoothEvent};
use privacy_indicators::{get_privacy_state, PrivacyState};
use quick_share::{start_lan_share, stop_share_session, trigger_windows_share, QuickShareState, ShareSession};
use settings::{
    load_scratchpad, load_settings, save_scratchpad, save_settings, AppSettings, ThemeId,
};
use std::sync::{atomic::Ordering, Arc, Mutex};
use system_monitor::{get_snapshot, start_system_monitor, MonitorControlState, SystemStats};
use tauri::menu::{MenuBuilder, MenuItemBuilder, SubmenuBuilder};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, DragDropEvent, Emitter, Manager, State, WindowEvent};
use tauri_plugin_autostart::{MacosLauncher, ManagerExt};
use utilities::{
    get_mic_muted, hotkey_string_to_id, launch_custom_action, lock_workstation, pick_action_file,
    sleep_workstation, start_audio_visualizer_and_hotkeys, toggle_mic_mute, trigger_screenshot_snip,
    UtilityState,
};
use volume_brightness::{BrightnessState, VolumeState};
use win32_window::{
    configure_overlay_window, list_monitors, position_overlay_on_monitor,
    start_cursor_and_fullscreen_watchers, HitRect, MonitorDescriptor, OverlayInteractionState,
};

struct SettingsState(Mutex<AppSettings>);

#[tauri::command]
fn get_settings(state: State<'_, SettingsState>) -> AppSettings {
    state.0.lock().map(|s| s.clone()).unwrap_or_default()
}

#[tauri::command]
async fn update_settings(
    app: AppHandle,
    settings: AppSettings,
    settings_state: State<'_, SettingsState>,
    overlay_state: State<'_, Arc<OverlayInteractionState>>,
    util_state: State<'_, Arc<UtilityState>>,
) -> Result<AppSettings, String> {
    let prev = settings_state
        .0
        .lock()
        .map(|s| s.clone())
        .unwrap_or_default();
    if let Ok(mut guard) = settings_state.0.lock() {
        *guard = settings.clone();
    }

    let aot_changed = prev.always_on_top != settings.always_on_top;
    let ct_changed = prev.click_through != settings.click_through;
    let autostart_changed = prev.auto_start != settings.auto_start;
    let pos_changed = prev.monitor_index != settings.monitor_index
        || prev.top_offset != settings.top_offset
        || prev.horizontal_offset != settings.horizontal_offset;

    overlay_state
        .force_click_through
        .store(settings.click_through, Ordering::Relaxed);
    overlay_state
        .auto_hide_fullscreen
        .store(settings.auto_hide_fullscreen, Ordering::Relaxed);
    util_state
        .command_hotkey_enabled
        .store(settings.command_hotkey_enabled, Ordering::Relaxed);
    util_state
        .command_hotkey_id
        .store(hotkey_string_to_id(&settings.command_hotkey), Ordering::Relaxed);
    media_smtc::set_preferred_media_app(settings.preferred_media_app.clone());

    if let Some(main_win) = app.get_webview_window("main") {
        if aot_changed {
            let _ = main_win.set_always_on_top(settings.always_on_top);
        }
        if ct_changed && settings.click_through {
            win32_window::apply_click_through_style(&main_win, true);
        }
    }

    if pos_changed {
        position_overlay_on_monitor(
            &app,
            settings.monitor_index,
            settings.top_offset,
            settings.horizontal_offset,
        );
    }

    // Emit immediately to both windows without blocking the UI thread
    let _ = app.emit("settings-updated", &settings);

    // Perform disk write & Registry autostart update off the main UI thread
    let app_bg = app.clone();
    let settings_bg = settings.clone();
    tauri::async_runtime::spawn_blocking(move || {
        let _ = save_settings(&app_bg, &settings_bg);
        if autostart_changed {
            let autolaunch = app_bg.autolaunch();
            if settings_bg.auto_start {
                let _ = autolaunch.enable();
            } else {
                let _ = autolaunch.disable();
            }
            sync_windows_autostart(settings_bg.auto_start);
        }
    });

    Ok(settings)
}

#[tauri::command]
fn update_hit_regions(
    rects: Vec<HitRect>,
    overlay_state: State<'_, Arc<OverlayInteractionState>>,
) {
    if let Ok(mut guard) = overlay_state.hit_rects.lock() {
        *guard = rects;
    }
}

#[tauri::command]
fn set_dodge_pass_through(
    active: bool,
    overlay_state: State<'_, Arc<OverlayInteractionState>>,
) {
    overlay_state
        .dodge_pass_through
        .store(active, Ordering::Relaxed);
}

#[tauri::command]
fn get_monitors(app: AppHandle) -> Vec<MonitorDescriptor> {
    list_monitors(&app)
}

#[cfg(windows)]
fn sync_windows_autostart(enabled: bool) {
    use std::os::windows::process::CommandExt;
    const CREATE_NO_WINDOW: u32 = 0x0800_0000;
    const RUN_KEY: &str = r"HKCU\Software\Microsoft\Windows\CurrentVersion\Run";
    const APP_NAME: &str = "AeroIsland";

    if enabled {
        if let Ok(exe_path) = std::env::current_exe() {
            let quoted = format!("\"{}\"", exe_path.to_string_lossy());
            let _ = std::process::Command::new("reg.exe")
                .args(["add", RUN_KEY, "/v", APP_NAME, "/t", "REG_SZ", "/d", &quoted, "/f"])
                .creation_flags(CREATE_NO_WINDOW)
                .status();
        }
    } else {
        let _ = std::process::Command::new("reg.exe")
            .args(["delete", RUN_KEY, "/v", APP_NAME, "/f"])
            .creation_flags(CREATE_NO_WINDOW)
            .status();
    }
}

#[cfg(not(windows))]
fn sync_windows_autostart(_enabled: bool) {}

static SETTINGS_CREATING: std::sync::atomic::AtomicBool =
    std::sync::atomic::AtomicBool::new(false);

fn ensure_settings_window(app: &AppHandle) {
    if let Some(win) = app.get_webview_window("settings") {
        let _ = win.show();
        let _ = win.unminimize();
        let _ = win.set_focus();
        return;
    }

    // Guard against rapid double-clicks spawning duplicate builders
    if SETTINGS_CREATING
        .compare_exchange(false, true, Ordering::SeqCst, Ordering::SeqCst)
        .is_err()
    {
        return;
    }

    // CRITICAL: On Windows WebView2 + Tauri v2, calling WebviewWindowBuilder::build()
    // synchronously on the main UI thread / IPC handler deadlocks and crashes!
    // Spawning it on a worker thread keeps the message loop responsive.
    let app_clone = app.clone();
    std::thread::spawn(move || {
        struct ResetGuard;
        impl Drop for ResetGuard {
            fn drop(&mut self) {
                SETTINGS_CREATING.store(false, Ordering::SeqCst);
            }
        }
        let _guard = ResetGuard;

        if let Some(win) = app_clone.get_webview_window("settings") {
            let _ = win.show();
            let _ = win.unminimize();
            let _ = win.set_focus();
            return;
        }

        let builder = tauri::WebviewWindowBuilder::new(
            &app_clone,
            "settings",
            tauri::WebviewUrl::App("index.html?view=settings".into()),
        )
        .title("AeroIsland Settings")
        .inner_size(520.0, 680.0)
        .min_inner_size(460.0, 580.0)
        .resizable(true)
        .decorations(false)
        .transparent(true)
        .always_on_top(false)
        .skip_taskbar(false)
        .center();

        if let Ok(win) = builder.build() {
            let _ = win.show();
            let _ = win.set_focus();
        }
    });
}

#[tauri::command]
async fn open_settings_window(app: AppHandle) {
    ensure_settings_window(&app);
}

#[tauri::command]
async fn close_settings_window(app: AppHandle) {
    // Fully destroy the settings WebView2 renderer when closed to reclaim ~94 MB RAM!
    if let Some(win) = app.get_webview_window("settings") {
        let _ = win.close();
    }
}

#[tauri::command]
async fn get_media_state() -> MediaState {
    tauri::async_runtime::spawn_blocking(media_smtc::get_media_snapshot)
        .await
        .unwrap_or_default()
}

#[tauri::command]
async fn media_toggle_play_pause() -> Result<bool, String> {
    tauri::async_runtime::spawn_blocking(media_smtc::media_toggle_play_pause)
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn media_next() -> Result<bool, String> {
    tauri::async_runtime::spawn_blocking(media_smtc::media_next)
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn media_previous() -> Result<bool, String> {
    tauri::async_runtime::spawn_blocking(media_smtc::media_previous)
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn media_seek(position_ms: i64) -> Result<bool, String> {
    tauri::async_runtime::spawn_blocking(move || media_smtc::media_seek(position_ms))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn get_volume() -> VolumeState {
    tauri::async_runtime::spawn_blocking(volume_brightness::get_volume)
        .await
        .unwrap_or(VolumeState { level: 50, muted: false })
}

#[tauri::command]
async fn set_volume(level: u32) -> Result<VolumeState, String> {
    tauri::async_runtime::spawn_blocking(move || volume_brightness::set_volume(level))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn toggle_mute() -> Result<VolumeState, String> {
    tauri::async_runtime::spawn_blocking(volume_brightness::toggle_mute)
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn get_brightness() -> BrightnessState {
    tauri::async_runtime::spawn_blocking(volume_brightness::get_brightness)
        .await
        .unwrap_or(BrightnessState { level: 75, supported: false })
}

#[tauri::command]
async fn set_brightness(level: u32) -> Result<BrightnessState, String> {
    tauri::async_runtime::spawn_blocking(move || volume_brightness::set_brightness(level))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn get_battery() -> BatteryState {
    tauri::async_runtime::spawn_blocking(power_bluetooth::get_battery_state)
        .await
        .unwrap_or(BatteryState {
            has_battery: false,
            percentage: 100,
            is_charging: false,
            ac_plugged: true,
            battery_saver: false,
            remaining_seconds: None,
        })
}

#[tauri::command]
async fn get_bluetooth_devices() -> Vec<String> {
    tauri::async_runtime::spawn_blocking(power_bluetooth::get_connected_bluetooth_devices)
        .await
        .unwrap_or_default()
}

#[tauri::command]
fn dismiss_notification(id: u32) -> Result<(), String> {
    notifications::dismiss_notification(id)
}

#[tauri::command]
fn open_whatsapp_app() -> Result<(), String> {
    open_whatsapp()
}

#[tauri::command]
fn get_shelf_files(shelf: State<'_, FileShelfState>) -> Vec<ShelfFile> {
    shelf.0.lock().map(|v| v.clone()).unwrap_or_default()
}

#[tauri::command]
fn add_shelf_files(
    app: AppHandle,
    paths: Vec<String>,
    shelf: State<'_, FileShelfState>,
) -> Vec<ShelfFile> {
    let mut result = Vec::new();
    if let Ok(mut guard) = shelf.0.lock() {
        for p in paths {
            if !guard.iter().any(|existing| existing.path == p) {
                guard.push(build_shelf_file(&p));
            }
        }
        result = guard.clone();
    }
    let _ = app.emit("shelf-updated", &result);
    result
}

#[tauri::command]
fn remove_shelf_file(
    app: AppHandle,
    id: String,
    shelf: State<'_, FileShelfState>,
) -> Vec<ShelfFile> {
    let mut result = Vec::new();
    if let Ok(mut guard) = shelf.0.lock() {
        guard.retain(|f| f.id != id);
        result = guard.clone();
    }
    let _ = app.emit("shelf-updated", &result);
    result
}

#[tauri::command]
fn clear_shelf_files(app: AppHandle, shelf: State<'_, FileShelfState>) -> Vec<ShelfFile> {
    if let Ok(mut guard) = shelf.0.lock() {
        guard.clear();
    }
    let empty: Vec<ShelfFile> = Vec::new();
    let _ = app.emit("shelf-updated", &empty);
    empty
}

#[tauri::command]
fn reveal_shelf_file(path: String) -> Result<(), String> {
    reveal_in_explorer(&path)
}

#[tauri::command]
fn open_shelf_file(path: String) -> Result<(), String> {
    open_file_default(&path)
}

#[tauri::command]
fn start_native_file_drag(app: AppHandle, path: String) -> Result<(), String> {
    let Some(win) = app.get_webview_window("main") else {
        return Err("Overlay window not found".to_string());
    };
    let icon_path = app
        .path()
        .resource_dir()
        .map(|d| d.join("icons").join("32x32.png"))
        .unwrap_or_default();
    let image = if icon_path.exists() {
        drag::Image::File(icon_path)
    } else {
        drag::Image::Raw(vec![
            0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0x00, 0x00, 0x00, 0x0D, 0x49, 0x48,
            0x44, 0x52, 0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01, 0x08, 0x06, 0x00, 0x00,
            0x00, 0x1F, 0x15, 0xC4, 0x89, 0x00, 0x00, 0x00, 0x0A, 0x49, 0x44, 0x41, 0x54, 0x78,
            0x9C, 0x63, 0x00, 0x01, 0x00, 0x00, 0x05, 0x00, 0x01, 0x0D, 0x0A, 0x2D, 0xB4, 0x00,
            0x00, 0x00, 0x00, 0x49, 0x45, 0x4E, 0x44, 0xAE, 0x42, 0x60, 0x82,
        ])
    };
    let item = drag::DragItem::Files(vec![std::path::PathBuf::from(path)]);
    drag::start_drag(&win, item, image, |_result, _cursor| {}, drag::Options::default())
        .map_err(|e| format!("{:?}", e))
}

// --- Quick Share commands ---
#[tauri::command]
fn quick_share_lan_qr(
    path: String,
    share_state: State<'_, QuickShareState>,
) -> Result<ShareSession, String> {
    start_lan_share(path, &share_state)
}

#[tauri::command]
fn quick_share_windows(path: String) -> Result<(), String> {
    trigger_windows_share(path)
}

#[tauri::command]
fn stop_quick_share(share_state: State<'_, QuickShareState>) {
    stop_share_session(&share_state);
}

// --- Music Playlist commands ---
#[tauri::command]
async fn scan_music_playlists() -> Vec<MusicPlaylist> {
    tauri::async_runtime::spawn_blocking(scan_playlists)
        .await
        .unwrap_or_default()
}

#[tauri::command]
fn get_playlist_track_url(
    path: String,
    audio_state: State<'_, AudioServerState>,
) -> Result<String, String> {
    get_track_stream_url(path, &audio_state)
}

#[tauri::command]
fn open_music_folder() -> Result<(), String> {
    open_music_dir()
}

// --- File Extension Converter commands ---
#[tauri::command]
async fn inspect_converter_file(path: String) -> ConverterInfo {
    tauri::async_runtime::spawn_blocking(move || inspect_file(&path))
        .await
        .unwrap_or_else(|_| ConverterInfo {
            file_path: String::new(),
            file_name: String::new(),
            category: "unsupported".to_string(),
            current_ext: String::new(),
            targets: Vec::new(),
            ffmpeg_available: false,
        })
}

#[tauri::command]
async fn convert_file_cmd(
    app: AppHandle,
    source_path: String,
    target_ext: String,
) -> Result<ConvertResult, String> {
    tauri::async_runtime::spawn_blocking(move || convert_file(&app, source_path, target_ext))
        .await
        .map_err(|e| e.to_string())?
}

// --- System Monitor commands ---
#[tauri::command]
fn set_system_monitor_active(
    active: bool,
    mon_state: State<'_, Arc<MonitorControlState>>,
) {
    mon_state.active.store(active, Ordering::Relaxed);
}

#[tauri::command]
fn get_system_stats(mon_state: State<'_, Arc<MonitorControlState>>) -> SystemStats {
    get_snapshot(&mon_state)
}

// --- Privacy Dots command ---
#[tauri::command]
async fn get_privacy_indicators() -> PrivacyState {
    tauri::async_runtime::spawn_blocking(get_privacy_state)
        .await
        .unwrap_or_default()
}

// --- Clipboard History commands ---
#[tauri::command]
fn get_clipboard_history(clip: State<'_, ClipboardState>) -> Vec<ClipboardEntry> {
    clip.0.lock().map(|v| v.clone()).unwrap_or_default()
}

#[tauri::command]
fn toggle_clipboard_pin(
    app: AppHandle,
    id: String,
    clip: State<'_, ClipboardState>,
) -> Vec<ClipboardEntry> {
    let mut snapshot = Vec::new();
    if let Ok(mut guard) = clip.0.lock() {
        if let Some(entry) = guard.iter_mut().find(|e| e.id == id) {
            entry.pinned = !entry.pinned;
        }
        guard.sort_by(|a, b| b.pinned.cmp(&a.pinned).then_with(|| b.timestamp.cmp(&a.timestamp)));
        snapshot = guard.clone();
    }
    let _ = app.emit("clipboard-updated", &snapshot);
    snapshot
}

#[tauri::command]
fn delete_clipboard_entry(
    app: AppHandle,
    id: String,
    clip: State<'_, ClipboardState>,
) -> Vec<ClipboardEntry> {
    let mut snapshot = Vec::new();
    if let Ok(mut guard) = clip.0.lock() {
        guard.retain(|e| e.id != id);
        snapshot = guard.clone();
    }
    let _ = app.emit("clipboard-updated", &snapshot);
    snapshot
}

#[tauri::command]
fn clear_clipboard_history(
    app: AppHandle,
    clip: State<'_, ClipboardState>,
) -> Vec<ClipboardEntry> {
    let mut snapshot = Vec::new();
    if let Ok(mut guard) = clip.0.lock() {
        guard.retain(|e| e.pinned);
        snapshot = guard.clone();
    }
    let _ = app.emit("clipboard-updated", &snapshot);
    snapshot
}

#[tauri::command]
fn copy_text_to_clipboard(text: String) -> Result<(), String> {
    set_clipboard_text(&text)
}

// --- Scratchpad commands ---
#[tauri::command]
fn get_scratchpad(app: AppHandle) -> String {
    load_scratchpad(&app)
}

#[tauri::command]
fn set_scratchpad(app: AppHandle, content: String) -> Result<(), String> {
    save_scratchpad(&app, &content)
}

// --- Custom Quick Actions & Utilities ---
#[tauri::command]
async fn pick_action_file_cmd() -> Result<Option<String>, String> {
    tauri::async_runtime::spawn_blocking(pick_action_file)
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn launch_custom_action_cmd(path: String) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || launch_custom_action(path))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
fn set_visualizer_active(active: bool, util_state: State<'_, Arc<UtilityState>>) {
    util_state.visualizer_active.store(active, Ordering::Relaxed);
}

#[tauri::command]
async fn get_mic_mute_state() -> bool {
    tauri::async_runtime::spawn_blocking(get_mic_muted)
        .await
        .unwrap_or(false)
}

#[tauri::command]
async fn toggle_mic_mute_cmd() -> Result<bool, String> {
    tauri::async_runtime::spawn_blocking(toggle_mic_mute)
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
fn trigger_snip() -> Result<(), String> {
    trigger_screenshot_snip()
}

#[tauri::command]
fn lock_pc() -> Result<(), String> {
    lock_workstation()
}

#[tauri::command]
fn sleep_pc() -> Result<(), String> {
    sleep_workstation()
}

#[tauri::command]
fn emit_demo_bluetooth(app: AppHandle, device_name: String, connected: bool) {
    let _ = app.emit(
        "bluetooth-event",
        BluetoothEvent {
            device_name,
            connected,
        },
    );
}

#[tauri::command]
async fn check_for_updates(app: AppHandle) -> updater::UpdateInfo {
    let info = tauri::async_runtime::spawn_blocking(updater::check_github_update)
        .await
        .unwrap_or_else(|_| updater::UpdateInfo {
            current_version: env!("CARGO_PKG_VERSION").to_string(),
            latest_version: env!("CARGO_PKG_VERSION").to_string(),
            has_update: false,
            release_url: "https://github.com/ScreeperX2/Aero-Island/releases/latest".to_string(),
            exe_download_url: None,
            dll_download_url: None,
            notes: String::new(),
        });
    if info.has_update {
        let _ = app.emit("update-available", &info);
        let _ = app.emit("update-status", format!("Update v{} available!", info.latest_version));
    } else {
        let _ = app.emit("update-status", format!("AeroIsland v{} is up to date.", info.current_version));
    }
    info
}

#[tauri::command]
async fn install_update(
    app: AppHandle,
    exe_url: Option<String>,
    dll_url: Option<String>,
    release_url: String,
) -> Result<(), String> {
    if let Some(url) = exe_url.filter(|s| !s.is_empty()) {
        let res = tauri::async_runtime::spawn_blocking(move || {
            updater::download_and_install_update(url, dll_url)
        })
        .await
        .map_err(|e| e.to_string())?;
        if res.is_ok() {
            app.exit(0);
            return Ok(());
        }
    }
    updater::open_url_in_browser(&release_url);
    Ok(())
}

fn switch_theme_from_tray(app: &AppHandle, theme: ThemeId) {
    let settings_state = app.state::<SettingsState>();
    let mut updated = None;
    if let Ok(mut guard) = settings_state.0.lock() {
        guard.theme = theme;
        updated = Some(guard.clone());
    }
    if let Some(s) = updated {
        let _ = save_settings(app, &s);
        let _ = app.emit("settings-updated", &s);
    }
}

fn build_tray(app: &AppHandle) -> tauri::Result<()> {
    let open_settings = MenuItemBuilder::with_id("open_settings", "Open Settings").build(app)?;
    let cmd_bar = MenuItemBuilder::with_id("cmd_bar", "Quick Command Bar (Alt+Space)").build(app)?;
    let theme_liquid = MenuItemBuilder::with_id("theme_liquid", "Liquid Glass (Gray-Dark)").build(app)?;
    let theme_white = MenuItemBuilder::with_id("theme_white", "Frosted White").build(app)?;
    let theme_obsidian = MenuItemBuilder::with_id("theme_obsidian", "Obsidian Black").build(app)?;
    let theme_doom = MenuItemBuilder::with_id("theme_doom", "Dr. Doom (Doomsday)").build(app)?;
    let theme_night = MenuItemBuilder::with_id("theme_night", "Night Sky (Meteors)").build(app)?;
    let theme_mc = MenuItemBuilder::with_id("theme_mc", "Minecraft (Creeper)").build(app)?;
    let theme_hk = MenuItemBuilder::with_id("theme_hk", "Hollow Knight").build(app)?;
    let theme_pac = MenuItemBuilder::with_id("theme_pac", "Pac-Man & Blinky").build(app)?;
    let theme_fire = MenuItemBuilder::with_id("theme_fire", "Campfire Night").build(app)?;
    let theme_spidey = MenuItemBuilder::with_id("theme_spidey", "Spider-Man (Chibi)").build(app)?;
    let theme_iron = MenuItemBuilder::with_id("theme_iron", "Iron Man (Mark 85)").build(app)?;
    let theme_naruto = MenuItemBuilder::with_id("theme_naruto", "Naruto (Shippuden)").build(app)?;
    let theme_submenu = SubmenuBuilder::new(app, "Switch Theme")
        .item(&theme_liquid)
        .item(&theme_white)
        .item(&theme_obsidian)
        .separator()
        .item(&theme_doom)
        .item(&theme_night)
        .item(&theme_mc)
        .separator()
        .item(&theme_hk)
        .item(&theme_pac)
        .item(&theme_fire)
        .item(&theme_spidey)
        .item(&theme_iron)
        .item(&theme_naruto)
        .build()?;
    let toggle_overlay = MenuItemBuilder::with_id("toggle_overlay", "Show / Hide Island").build(app)?;
    let check_updates = MenuItemBuilder::with_id("check_updates", "Check for Updates").build(app)?;
    let quit = MenuItemBuilder::with_id("quit", "Quit AeroIsland").build(app)?;

    let menu = MenuBuilder::new(app)
        .item(&open_settings)
        .item(&cmd_bar)
        .item(&theme_submenu)
        .item(&toggle_overlay)
        .separator()
        .item(&check_updates)
        .separator()
        .item(&quit)
        .build()?;

    let mut tray_builder = TrayIconBuilder::new()
        .menu(&menu)
        .tooltip("AeroIsland — Dynamic Island for Windows 11")
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| match event.id().as_ref() {
            "open_settings" => {
                ensure_settings_window(app);
            }
            "cmd_bar" => {
                let _ = app.emit("command-bar-toggle", true);
            }
            "theme_liquid" => switch_theme_from_tray(app, ThemeId::LiquidGlass),
            "theme_white" => switch_theme_from_tray(app, ThemeId::FrostedWhite),
            "theme_obsidian" => switch_theme_from_tray(app, ThemeId::ObsidianBlack),
            "theme_doom" => switch_theme_from_tray(app, ThemeId::DrDoom),
            "theme_night" => switch_theme_from_tray(app, ThemeId::NightSky),
            "theme_mc" => switch_theme_from_tray(app, ThemeId::Minecraft),
            "theme_hk" => switch_theme_from_tray(app, ThemeId::HollowKnight),
            "theme_pac" => switch_theme_from_tray(app, ThemeId::PacMan),
            "theme_fire" => switch_theme_from_tray(app, ThemeId::Campfire),
            "theme_spidey" => switch_theme_from_tray(app, ThemeId::SpiderMan),
            "theme_iron" => switch_theme_from_tray(app, ThemeId::IronMan),
            "theme_naruto" => switch_theme_from_tray(app, ThemeId::Naruto),
            "toggle_overlay" => {
                let state = app.state::<Arc<OverlayInteractionState>>();
                let currently = state.is_visible_manual.load(Ordering::Relaxed);
                let next = !currently;
                state.is_visible_manual.store(next, Ordering::Relaxed);
                if let Some(win) = app.get_webview_window("main") {
                    if next {
                        let _ = win.show();
                    } else {
                        let _ = win.hide();
                    }
                }
                let _ = app.emit("overlay-visibility", next);
            }
            "check_updates" => {
                let _ = app.emit("update-status", "AeroIsland is up to date.");
            }
            "quit" => {
                app.exit(0);
            }
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                let app = tray.app_handle();
                if let Some(win) = app.get_webview_window("settings") {
                    let _ = win.close();
                } else {
                    ensure_settings_window(app);
                }
            }
        });

    if let Some(icon) = app.default_window_icon().cloned() {
        tray_builder = tray_builder.icon(icon);
    }

    tray_builder.build(app)?;
    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let overlay_state = Arc::new(OverlayInteractionState::default());
    let monitor_state = Arc::new(MonitorControlState::default());
    let clipboard_entries = Arc::new(Mutex::new(Vec::<ClipboardEntry>::new()));
    let util_state = Arc::new(UtilityState::default());

    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            ensure_settings_window(app);
        }))
        .plugin(tauri_plugin_autostart::init(
            MacosLauncher::LaunchAgent,
            Some(vec![]),
        ))
        .manage(overlay_state.clone())
        .manage(monitor_state.clone())
        .manage(ClipboardState(clipboard_entries.clone()))
        .manage(util_state.clone())
        .manage(QuickShareState::default())
        .manage(AudioServerState::default())
        .manage(FileShelfState::default())
        .setup(move |app| {
            let handle = app.handle().clone();
            let (initial_settings, is_first_run) = load_settings(&handle);

            // Sync Windows autostart reliably via both plugin and direct HKCU\...\Run registry key
            if is_first_run && initial_settings.auto_start {
                let _ = app.autolaunch().enable();
                sync_windows_autostart(true);
                let _ = save_settings(&handle, &initial_settings);
            } else if initial_settings.auto_start {
                let _ = app.autolaunch().enable();
                sync_windows_autostart(true);
            } else {
                sync_windows_autostart(false);
            }

            overlay_state
                .force_click_through
                .store(initial_settings.click_through, Ordering::Relaxed);
            overlay_state
                .auto_hide_fullscreen
                .store(initial_settings.auto_hide_fullscreen, Ordering::Relaxed);
            util_state
                .command_hotkey_enabled
                .store(initial_settings.command_hotkey_enabled, Ordering::Relaxed);
            util_state
                .command_hotkey_id
                .store(hotkey_string_to_id(&initial_settings.command_hotkey), Ordering::Relaxed);
            media_smtc::set_preferred_media_app(initial_settings.preferred_media_app.clone());

            if let Some(main_win) = app.get_webview_window("main") {
                configure_overlay_window(&main_win);
                let _ = main_win.set_always_on_top(initial_settings.always_on_top);
                win32_window::apply_click_through_style(&main_win, true);

                // Triple Drop-Zone tracking: left third = Quick Share | middle = File Shelf | right = Converter
                let app_dd = handle.clone();
                let state_dd = overlay_state.clone();
                let win_dd = main_win.clone();
                main_win.on_window_event(move |event| {
                    if let WindowEvent::DragDrop(dd_event) = event {
                        match dd_event {
                            DragDropEvent::Enter { position, .. }
                            | DragDropEvent::Over { position } => {
                                state_dd.is_dragging_files.store(true, Ordering::Relaxed);
                                let scale = win_dd.scale_factor().unwrap_or(1.0);
                                let lx = position.x / scale;
                                let third = win32_window::OVERLAY_LOGICAL_WIDTH / 3.0;
                                let zone = if lx < third {
                                    "share"
                                } else if lx < third * 2.0 {
                                    "shelf"
                                } else {
                                    "convert"
                                };
                                let _ = app_dd.emit("shelf-drag-hover", true);
                                let _ = app_dd.emit("shelf-drag-zone", zone);
                            }
                            DragDropEvent::Leave => {
                                state_dd.is_dragging_files.store(false, Ordering::Relaxed);
                                let _ = app_dd.emit("shelf-drag-hover", false);
                                let _ = app_dd.emit("shelf-drag-zone", "");
                            }
                            DragDropEvent::Drop { paths, position } => {
                                state_dd.is_dragging_files.store(false, Ordering::Relaxed);
                                let _ = app_dd.emit("shelf-drag-hover", false);
                                let _ = app_dd.emit("shelf-drag-zone", "");
                                let scale = win_dd.scale_factor().unwrap_or(1.0);
                                let lx = position.x / scale;
                                let third = win32_window::OVERLAY_LOGICAL_WIDTH / 3.0;

                                if lx < third {
                                    // Zone 1: Quick Share
                                    if let Some(first) = paths.first() {
                                        let p_str = first.to_string_lossy().to_string();
                                        let share_state = app_dd.state::<QuickShareState>();
                                        match start_lan_share(p_str.clone(), &share_state) {
                                            Ok(session) => {
                                                let _ = app_dd.emit(
                                                    "quick-share-ready",
                                                    serde_json::json!({
                                                        "path": p_str,
                                                        "session": session
                                                    }),
                                                );
                                            }
                                            Err(_) => {
                                                let _ = trigger_windows_share(p_str);
                                            }
                                        }
                                    }
                                } else if lx < third * 2.0 {
                                    // Zone 2: File Shelf
                                    let shelf = app_dd.state::<FileShelfState>();
                                    let mut snapshot = Vec::new();
                                    if let Ok(mut guard) = shelf.0.lock() {
                                        for p in paths {
                                            let p_str = p.to_string_lossy().to_string();
                                            if !guard.iter().any(|existing| existing.path == p_str) {
                                                guard.push(build_shelf_file(&p_str));
                                            }
                                        }
                                        snapshot = guard.clone();
                                    }
                                    let _ = app_dd.emit("shelf-updated", &snapshot);
                                    let _ = app_dd.emit("shelf-open-request", true);
                                } else {
                                    // Zone 3: Extension Converter
                                    if let Some(first) = paths.first() {
                                        let p_str = first.to_string_lossy().to_string();
                                        let info = inspect_file(&p_str);
                                        let _ = app_dd.emit("converter-open-request", &info);
                                    }
                                }
                            }
                            _ => {}
                        }
                    }
                });
            }

            // Settings window is now created lazily on demand to save ~94 MB idle WebView2 RAM!

            position_overlay_on_monitor(
                &handle,
                initial_settings.monitor_index,
                initial_settings.top_offset,
                initial_settings.horizontal_offset,
            );
            app.manage(SettingsState(Mutex::new(initial_settings)));

            build_tray(&handle)?;

            start_cursor_and_fullscreen_watchers(handle.clone(), overlay_state.clone());
            media_smtc::start_media_watcher(handle.clone());
            volume_brightness::start_volume_brightness_watcher(handle.clone());
            power_bluetooth::start_power_and_bluetooth_watchers(handle.clone());
            notifications::start_notification_watcher(handle.clone());
            privacy_indicators::start_privacy_watcher(handle.clone());
            start_system_monitor(handle.clone(), monitor_state.clone());
            start_clipboard_watcher(handle.clone(), clipboard_entries.clone());
            start_audio_visualizer_and_hotkeys(handle.clone(), util_state.clone());

            // Silent background update check ~8s after startup so the pill prompts users directly
            let app_upd = handle;
            std::thread::spawn(move || {
                std::thread::sleep(std::time::Duration::from_secs(8));
                let info = updater::check_github_update();
                if info.has_update {
                    let _ = app_upd.emit("update-available", &info);
                }
            });

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            get_settings,
            update_settings,
            update_hit_regions,
            set_dodge_pass_through,
            get_monitors,
            open_settings_window,
            close_settings_window,
            get_media_state,
            media_toggle_play_pause,
            media_next,
            media_previous,
            media_seek,
            get_volume,
            set_volume,
            toggle_mute,
            get_brightness,
            set_brightness,
            get_battery,
            get_bluetooth_devices,
            dismiss_notification,
            open_whatsapp_app,
            get_shelf_files,
            add_shelf_files,
            remove_shelf_file,
            clear_shelf_files,
            reveal_shelf_file,
            open_shelf_file,
            start_native_file_drag,
            quick_share_lan_qr,
            quick_share_windows,
            stop_quick_share,
            scan_music_playlists,
            get_playlist_track_url,
            open_music_folder,
            inspect_converter_file,
            convert_file_cmd,
            set_system_monitor_active,
            get_system_stats,
            get_privacy_indicators,
            get_clipboard_history,
            toggle_clipboard_pin,
            delete_clipboard_entry,
            clear_clipboard_history,
            copy_text_to_clipboard,
            get_scratchpad,
            set_scratchpad,
            pick_action_file_cmd,
            launch_custom_action_cmd,
            set_visualizer_active,
            get_mic_mute_state,
            toggle_mic_mute_cmd,
            trigger_snip,
            lock_pc,
            sleep_pc,
            emit_demo_bluetooth,
            check_for_updates,
            install_update
        ])
        .run(tauri::generate_context!())
        .expect("error while running AeroIsland");
}
