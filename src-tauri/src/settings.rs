use serde::{Deserialize, Serialize};
use std::fs;
use std::path::PathBuf;
use tauri::{AppHandle, Manager};

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "kebab-case")]
pub enum ThemeId {
    LiquidGlass,
    FrostedWhite,
    ObsidianBlack,
    DrDoom,
    NightSky,
    Minecraft,
    HollowKnight,
    PacMan,
    Campfire,
    SpiderMan,
    IronMan,
    Naruto,
}

impl Default for ThemeId {
    fn default() -> Self {
        Self::LiquidGlass
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CustomQuickAction {
    pub id: String,
    pub name: String,
    pub emoji: String,
    pub path: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ModuleToggles {
    pub media: bool,
    pub volume_brightness: bool,
    pub battery_bluetooth: bool,
    pub timer: bool,
    pub notifications: bool,
    pub file_shelf: bool,
    #[serde(default = "default_true")]
    pub privacy_dots: bool,
    #[serde(default = "default_true")]
    pub system_monitor: bool,
    #[serde(default = "default_true")]
    pub clipboard: bool,
    #[serde(default = "default_true")]
    pub scratchpad: bool,
    #[serde(default = "default_true")]
    pub utilities: bool,
    #[serde(default = "default_true")]
    pub playlists: bool,
    #[serde(default = "default_true")]
    pub whatsapp_quick_reply: bool,
}

fn default_true() -> bool {
    true
}

fn default_razor_mode() -> String {
    "always".to_string()
}

fn default_dodge_mode() -> String {
    "ghost".to_string()
}

fn default_idle_line_style() -> String {
    "auto".to_string()
}

fn default_idle_glow_mode() -> String {
    "sunset".to_string()
}

fn default_idle_glow_solid() -> String {
    "#FF3E8E".to_string()
}

fn default_idle_glow_c1() -> String {
    "#FFBE55".to_string()
}

fn default_idle_glow_c2() -> String {
    "#FF3E8E".to_string()
}

fn default_idle_glow_c3() -> String {
    "#4B4BFF".to_string()
}

fn default_idle_glow_intensity() -> f32 {
    1.0
}

fn default_idle_glow_speed() -> String {
    "normal".to_string()
}

fn default_command_hotkey() -> String {
    "Alt+Space".to_string()
}

impl Default for ModuleToggles {
    fn default() -> Self {
        Self {
            media: true,
            volume_brightness: true,
            battery_bluetooth: true,
            timer: true,
            notifications: true,
            file_shelf: true,
            privacy_dots: true,
            system_monitor: true,
            clipboard: true,
            scratchpad: true,
            utilities: true,
            playlists: true,
            whatsapp_quick_reply: true,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppSettings {
    pub theme: ThemeId,
    pub opacity: f32,
    pub blur_intensity: u32,
    pub always_on_top: bool,
    #[serde(default = "default_true")]
    pub auto_start: bool,
    pub click_through: bool,
    pub fluid_animations: bool,
    pub auto_hide_fullscreen: bool,
    pub modules: ModuleToggles,
    pub top_offset: i32,
    #[serde(default)]
    pub horizontal_offset: i32,
    pub monitor_index: usize,
    pub show_seconds: bool,
    pub pomodoro_minutes: u32,
    pub break_minutes: u32,
    #[serde(default = "default_razor_mode")]
    pub razor_line_mode: String, // "auto" | "always" | "off"
    #[serde(default = "default_idle_line_style")]
    pub idle_line_style: String, // "auto" | "white" | "black"
    #[serde(default = "default_true")]
    pub living_idle_mode: bool,
    #[serde(default = "default_true")]
    pub show_weather: bool,
    #[serde(default = "default_true")]
    pub idle_glow_enabled: bool,
    #[serde(default = "default_idle_glow_mode")]
    pub idle_glow_mode: String, // "sunset" | "solid" | "custom-gradient"
    #[serde(default = "default_idle_glow_solid")]
    pub idle_glow_solid_color: String,
    #[serde(default = "default_idle_glow_c1")]
    pub idle_glow_color1: String,
    #[serde(default = "default_idle_glow_c2")]
    pub idle_glow_color2: String,
    #[serde(default = "default_idle_glow_c3")]
    pub idle_glow_color3: String,
    #[serde(default = "default_idle_glow_intensity")]
    pub idle_glow_intensity: f32,
    #[serde(default = "default_idle_glow_speed")]
    pub idle_glow_speed: String, // "slow" | "normal" | "fast" | "static"
    #[serde(default = "default_dodge_mode")]
    pub dodge_mode: String, // "ghost" | "slide"
    #[serde(default = "default_true")]
    pub command_hotkey_enabled: bool,
    #[serde(default = "default_command_hotkey")]
    pub command_hotkey: String,
    #[serde(default)]
    pub preferred_media_app: String,
    #[serde(default)]
    pub eco_mode: bool,
    #[serde(default)]
    pub custom_actions: Vec<CustomQuickAction>,
}

impl Default for AppSettings {
    fn default() -> Self {
        Self {
            theme: ThemeId::LiquidGlass,
            opacity: 0.72,
            blur_intensity: 28,
            always_on_top: true,
            auto_start: true,
            click_through: false,
            fluid_animations: true,
            auto_hide_fullscreen: true,
            modules: ModuleToggles::default(),
            top_offset: 10,
            horizontal_offset: 0,
            monitor_index: 0,
            show_seconds: false,
            pomodoro_minutes: 25,
            break_minutes: 5,
            razor_line_mode: "always".to_string(),
            idle_line_style: "auto".to_string(),
            living_idle_mode: true,
            show_weather: true,
            idle_glow_enabled: true,
            idle_glow_mode: "sunset".to_string(),
            idle_glow_solid_color: "#FF3E8E".to_string(),
            idle_glow_color1: "#FFBE55".to_string(),
            idle_glow_color2: "#FF3E8E".to_string(),
            idle_glow_color3: "#4B4BFF".to_string(),
            idle_glow_intensity: 1.0,
            idle_glow_speed: "normal".to_string(),
            dodge_mode: "ghost".to_string(),
            command_hotkey_enabled: true,
            command_hotkey: default_command_hotkey(),
            preferred_media_app: String::new(),
            eco_mode: false,
            custom_actions: Vec::new(),
        }
    }
}

pub fn settings_path(app: &AppHandle) -> PathBuf {
    let dir = app
        .path()
        .app_config_dir()
        .unwrap_or_else(|_| PathBuf::from("."));
    let _ = fs::create_dir_all(&dir);
    dir.join("settings.json")
}

pub fn scratchpad_path(app: &AppHandle) -> PathBuf {
    let dir = app
        .path()
        .app_config_dir()
        .unwrap_or_else(|_| PathBuf::from("."));
    let _ = fs::create_dir_all(&dir);
    dir.join("scratchpad.txt")
}

pub fn load_scratchpad(app: &AppHandle) -> String {
    fs::read_to_string(scratchpad_path(app)).unwrap_or_default()
}

pub fn save_scratchpad(app: &AppHandle, content: &str) -> Result<(), String> {
    fs::write(scratchpad_path(app), content).map_err(|e| e.to_string())
}

/// Returns (settings, is_first_run)
pub fn load_settings(app: &AppHandle) -> (AppSettings, bool) {
    let path = settings_path(app);
    if !path.exists() {
        return (AppSettings::default(), true);
    }
    if let Ok(raw) = fs::read_to_string(&path) {
        if let Ok(parsed) = serde_json::from_str::<AppSettings>(&raw) {
            return (parsed, false);
        }
    }
    (AppSettings::default(), false)
}

pub fn save_settings(app: &AppHandle, settings: &AppSettings) -> Result<(), String> {
    let path = settings_path(app);
    let json = serde_json::to_string_pretty(settings).map_err(|e| e.to_string())?;
    fs::write(path, json).map_err(|e| e.to_string())
}
