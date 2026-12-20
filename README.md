# AeroIsland

**A lightweight, 60/120fps, always-on-top Dynamic Island overlay for Windows 11.**

![Windows 11](https://img.shields.io/badge/Windows-11-0078D4?style=flat-square&logo=windows11&logoColor=white)
![Rust](https://img.shields.io/badge/Rust-Backend-DEA584?style=flat-square&logo=rust&logoColor=black)
![Tauri v2](https://img.shields.io/badge/Tauri-v2-24C8DB?style=flat-square&logo=tauri&logoColor=black)
![React](https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=black)
![License: MIT](https://img.shields.io/badge/License-MIT-22C55E?style=flat-square)

AeroIsland brings Apple's Dynamic Island experience to Windows 11 with authentic frosted glassmorphism, GPU-accelerated glowing borders, spring-physics morphing animations, and native Win32/WinRT integration—while staying lightweight (~4 MB binary, ~42 MB RAM).

---

## Features

- **Idle Glowing Black Pill (GTA 6 Sunset Default)**
  - Clean, text-free matte-black top-edge pill (`148 × 22px`, softly rounded) surrounded by a silky 60/120fps flowing border aura with zero interior bleed.
  - Customize in Settings: **GTA 6 Sunset**, **Solid Custom Color**, or **Custom 3-Color Gradient**, plus **Glow Intensity / Bloom**, **Flow Speed** (`Slow` / `Normal` / `Fast` / `Static`), and **Glow On/Off**.
  - Your chosen glow color stays consistent across hover, compact, dual-split, expanded cards, and popup states—and dynamically tints hover accents across buttons and top-bar icons.

- **Three Selectable Glassmorphism Themes**
  - **Liquid Glass (Gray-Dark)** — Default smoky frosted glass with specular inner rim.
  - **Frosted White** — Crisp milk-white light glass with dark charcoal text.
  - **Obsidian Black** — Deep matte OLED black with razor-thin silver edge highlight.

- **Native Windows 11 Integration**
  - **Now Playing (SMTC):** Works with Spotify, Brave, Chrome, YouTube, VLC, and more. Shows album art, track info, animated gradient waveform, live Core Audio peak **Visualizer**, synced **Lyrics** toggle (`lrclib.net`), interactive scrub bar, and play/pause/skip controls.
  - **Volume & Brightness HUD:** Sleek glassy slider pills synced to Windows Core Audio (`IAudioEndpointVolume`) and WMI laptop brightness.
  - **Battery, Charging & Bluetooth Popups:** Live charging ring via `GetSystemPowerStatus` and Bluetooth device connect/disconnect banners via WinRT.
  - **Notifications Mirror:** Mirrors incoming Windows toast notifications via `UserNotificationListener` with dismiss and quick reply copy.
  - **Mic & Camera Privacy Dots:** Glowing orange (Mic) and green (Camera) indicators driven by Windows `ConsentStore` Registry checks.
  - **True Click-Through & Fullscreen Auto-Hide:** Dynamic Win32 cursor hit-testing (`WS_EX_TRANSPARENT`) keeps transparent areas click-through; hides automatically during fullscreen games and videos.
  - **System Tray First:** Launches to the tray with single-instance protection, Windows auto-start, theme switching, and quick actions.

- **Productivity & Utilities**
  - **Dual Drop-Zone (Quick Share & File Shelf):** Drag files onto the Island to split into **Quick Share** (offline SVG QR code served over a temporary LAN HTTP server + Windows Share) and **File Shelf** (temporary stash with native drag-out).
  - **Split Dual-Activity Pills:** Displays two activities side-by-side (e.g., Now Playing + Pomodoro countdown ring).
  - **Smart Browser-Tab Avoidance:** Configurable **Razor-Line Peek Mode** (`Auto` / `Always` / `Off`), **Hold `Alt` Dodge** (Ghost Pass-Through or Slide 180px), and **`Ctrl` + Drag** horizontal repositioning.
  - **Pomodoro Focus Timer:** Built-in focus/break sessions with circular `<progress>` ring.
  - **Live System Monitor:** Real-time CPU%, RAM% (with GB used), GPU%, and live Network Down/Up throughput (`Win32_PerfFormattedData_Tcpip_NetworkInterface`).
  - **Global Clipboard History & Screenshot Grabber:** Captures text, links, and `Win+Shift+S` screenshots with pinning and auto-masking for sensitive entries.
  - **Quick Scratchpad:** Auto-saved local Markdown/text sticky note.
  - **Screen Eyedropper & Quick Math Bar:** Click anywhere on screen to copy `#RRGGBB`, or evaluate quick expressions (`18% of 4500`, `128*16`, `sqrt(144)`).
  - **Quick Command Bar (`Alt + Space`):** Mute Mic, Snip Screen, Next Theme, Dim Screen, Pin/Unpin Island, Lock PC, and Sleep.

- **Settings Panel**
  - Frameless glass settings window with 3-card theme switcher, opacity & blur sliders, Idle Glow customizer with live preview, tab-avoidance & monitor positioning controls, module toggles, Pomodoro defaults, and popup preview buttons.

---

## Tech Stack

- **Backend:** Rust, Tauri v2, `windows` crate (Win32 & WinRT), `window-vibrancy`, `drag`, `image`, `base64`, `serde`
- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, Framer Motion, Lucide React

---

## Prerequisites

- **Windows 11** (WebView2 Runtime pre-installed)
- **Node.js** 18+ and **npm**
- **Rust** (stable toolchain) with **Visual Studio 2022 Build Tools** (Desktop development with C++)

---

## Local Development & Build

```powershell
# 1. Install frontend dependencies
npm install

# 2. Run in development mode (with hot reload)
npm run tauri dev

# 3. Build optimized production executable / installers
npm run tauri build
```

> **Note:** On unpackaged desktop builds, Windows may restrict `UserNotificationListener` access until notification access is enabled or the app is packaged with an app identity. Windows Firewall may also prompt once when using **Quick Share (LAN QR)**.

---

## Support / Donations

If AeroIsland makes your desktop feel smoother, consider supporting development:

- **Ko-fi:** [https://ko-fi.com/yourhandle](https://ko-fi.com/yourhandle)
- **UPI:** *(add your UPI ID here if you'd like to accept domestic tips in India)*

---

## Contributing

Contributions, bug reports, and feature ideas are welcome! See [CONTRIBUTING.md](CONTRIBUTING.md) for quick guidelines.

---

## License

Licensed under the [MIT License](LICENSE) © 2026 **Screeper**.
