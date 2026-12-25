<div align="center">

<img src="docs/assets/logo.png" alt="AeroIsland Logo" width="116" height="116" />

# AeroIsland

**A lightweight, 60/120fps, always-on-top Dynamic Island for Windows 11.**

[![Latest Release](https://img.shields.io/github/v/release/ScreeperX2/Aero-Island?style=flat-square&color=2dd4bf&label=Release)](https://github.com/ScreeperX2/Aero-Island/releases/latest)
[![Windows 11](https://img.shields.io/badge/Windows-11-0078D4?style=flat-square&logo=windows11&logoColor=white)](https://github.com/ScreeperX2/Aero-Island/releases/latest)
[![Rust](https://img.shields.io/badge/Rust-Tauri_v2-24C8DB?style=flat-square&logo=tauri&logoColor=black)](https://tauri.app)
[![React](https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=black)](https://react.dev)
[![License: MIT](https://img.shields.io/badge/License-MIT-22C55E?style=flat-square)](LICENSE)

[**Download Latest Release**](https://github.com/ScreeperX2/Aero-Island/releases/latest) · [**Report Bug**](https://github.com/ScreeperX2/Aero-Island/issues) · [**Changelog**](CHANGELOG.md)

<br />

<img src="docs/assets/aeroisland-hero-demo.svg" alt="AeroIsland Live Showcase" width="100%" />

</div>

---

## Highlights

| Feature | What it does |
| :--- | :--- |
| **12 Animated Themes** | Liquid Glass, Frosted White, Obsidian Black, **Dr. Doom**, **Night Sky** (meteors), **Minecraft** (Creeper), **Hollow Knight**, **Pac-Man & Blinky** (multi-Pac-Man parade!), **Campfire Night**, **Spider-Man**, **Iron Man (Mark 85)**, and **Naruto (Shippuden)** — with smooth 60fps hero sprites and character-matched rim glows. |
| **Persistent Music & Playlists** | Scans subfolders inside `%USERPROFILE%\Music` as playlists with track sidebar, shuffle, repeat, Stop button, and nonstop background playback across tab switches and pill collapses. |
| **Scroll-Wheel Volume & Brightness** | Hover over the pill and scroll up/down for **volume** (`±4%`), or hold **`Shift` + scroll** for **brightness** (`±5%`) with a clean, minimal frosted HUD pill. |
| **SMTC Media & Adaptive Glow** | Controls Spotify, VLC, Windows Media Player, Brave, Chrome, and Edge — with optional **Pinned Media Player**, live Core Audio **Visualizer**, synced **Lyrics**, and album-art adaptive colors (whitelisted to dedicated players). |
| **3-Zone Drag & Drop** | Drag any file onto the Island for **Quick Share** (local Wi-Fi QR + Windows Share), **File Shelf** (park & drag out), or **Extension Converter** (video-to-audio, audio, image, doc) with a **draggable output shelf**. |
| **Focus Timer & Ambient Mixer** | Built-in Pomodoro ring plus a zero-file procedural Web Audio mixer (**Rain**, **Focus Noise**, **Campfire**) that runs with ~0 MB extra RAM. |
| **Productivity Suite** | Live System Monitor (`CPU / RAM / GPU / Net`), Clipboard History & `Win+Shift+S` screenshots, auto-saved Scratchpad, tactile Keypad Calculator, and customizable `.exe`/`.lnk` **Command Bar** (`Alt+Space` or rebindable). |
| **Smart & Unobtrusive** | True click-through (`WS_EX_TRANSPARENT`), fullscreen auto-hide, **zero duplicate Windows toast popups**, `Alt`-dodge, `Ctrl+Drag` reposition, and silent Windows startup autostart. |
| **One-Click Auto-Updater** | Checks GitHub Releases in the background and shows a direct **Update Now** prompt right inside the Island when a new version ships. |

---

## Install (Windows 11)

1. Download **both** files from the [latest release](https://github.com/ScreeperX2/Aero-Island/releases/latest):
   - `Aero.Island.exe` (or `Aero Island.exe`)
   - `WebView2Loader.dll`
2. Place **both** files inside the same folder.
3. Run `Aero Island.exe`. *(It launches silently into the system tray and registers to start with Windows automatically.)*

---

## Local Development & Build

```powershell
# Install dependencies
npm install

# Run in dev mode
npm run tauri dev

# Build production release
npm run tauri build
```

**Tech Stack:** Rust · Tauri v2 · Win32 / WinRT (`windows` crate) · React 19 · TypeScript · Vite · Tailwind CSS v4 · Framer Motion · Lucide Icons

---

## Contributing & License

Pull requests, theme ideas, and bug reports are always welcome — see [CONTRIBUTING.md](CONTRIBUTING.md).

Released under the [MIT License](LICENSE) © 2026 **Screeper**.
