# Changelog

All notable changes to **AeroIsland** will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Planned
- Configurable custom global hotkey strings in Settings
- Windows auto-updater integration via GitHub Releases
- Optional MSI/NSIS signed installer releases

## [1.0.0] - 2026-12-20

### Added
- **Desktop Overlay Core:** Borderless, transparent, always-on-top Tauri v2 + Rust overlay centered at the top edge with DPI scaling, `Alt+Tab` skip (`WS_EX_TOOLWINDOW`), dynamic click-through hit-testing (`WS_EX_TRANSPARENT`), fullscreen auto-hide, single-instance lock, auto-start support, and system tray menu.
- **Themes & Idle Glowing Pill:** Three glassmorphism themes (**Liquid Glass Gray-Dark**, **Frosted White**, **Obsidian Black**), text-free matte-black idle pill with smooth 60/120fps flowing **GTA 6 Sunset** border aura (`Solid Color` and `Custom 3-Color` presets, bloom intensity, and flow speed), and dynamic `--aero-accent` hover tints.
- **Now Playing (SMTC):** Album art, track title/artist, gradient waveform, live Core Audio peak **Visualizer**, synced **Lyrics** toggle (`lrclib.net`), interactive scrub bar, and play/pause/skip controls.
- **System HUDs & Privacy:** Core Audio Volume & WMI Brightness slider pills, Battery/Charging ring, Bluetooth device connect/disconnect banners, Notification Mirror with quick reply, and Registry-backed orange **Mic** / green **Camera** privacy dots.
- **Productivity & Utilities:** Dual Drop-Zone (**Quick Share** offline LAN Wi-Fi QR server + Windows Share & **File Shelf** with native drag-out), Split Dual-Activity pills, Pomodoro Focus Timer, Live System Monitor (CPU/RAM/GPU/Network), Global Clipboard History & `Win+Shift+S` Screenshot Grabber with sensitive-text masking, auto-saved Scratchpad, Screen Eyedropper, safe Quick Math Bar, and `Alt + Space` Command Bar.
- **Tab Avoidance & Settings:** Razor-Line Peek Mode (`Auto` / `Always` / `Off`), Hold `Alt` Dodge (`Ghost` / `Slide`), `Ctrl` + Drag horizontal reposition, multi-monitor selector, opacity/blur sliders, module toggles, and live popup previews.
