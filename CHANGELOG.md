# Changelog

All notable changes to **AeroIsland** will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Planned
- Configurable custom global hotkey strings in Settings
- Windows auto-updater integration via GitHub Releases
- Optional MSI/NSIS signed installer releases

## [2.5.0] - 2026-12-26

### Added
- **Low Power / Eco Mode:** New toggle in Settings (`Window & Behavior`) to pause idle glow & character animations completely for near-0% CPU/GPU usage on battery.

### Changed (Massive CPU / GPU / Fan-Noise Overhaul)
- **Eliminated Continuous `background-position` GPU Repaints:** Replaced the non-composited `aero-glow-slide` animation behind `filter: blur(...)` with GPU-composited `opacity` breathing (`aero-glow-breathe`), stopping constant per-frame Gaussian blur recomputation in WebView2's GPU process.
- **Throttled & Auto-Paused Sprite Loops:** Throttled `useSmoothPhase` in `ExtraThemeCharacters` from 60fps to ~18fps (~70% fewer React re-renders and GPU repaints) and auto-paused all sprites (`MiniDrDoom`, `MiniCreeper`, hero sprites) when hidden, fullscreen, or in Eco Mode.
- **Event-Driven Hit-Region Sync:** Replaced the continuous `160ms` `getBoundingClientRect()` polling loop + IPC spam in `DynamicIsland.tsx` with `ResizeObserver` + one-shot delayed syncs on state changes.
- **Paused Hidden Media Progress Timer:** The `500ms` local elapsed media ticker now runs only when the expanded Media tab is visible.
- **Adaptive Rust Backend Watchers:** Cursor hit-testing now sleeps `110ms` when your mouse is far from the top edge (`24ms` near the top strip), with gentler intervals for fullscreen (`1200ms`), SMTC (`950ms` playing / `1800ms` idle), hotkeys (`75ms`), clipboard (`1200ms`), privacy registry (`3500ms`), Bluetooth (`8s`), and inactive system monitor (`4–5s`).

### Fixed
- **Quick Share (LAN QR) Download Server:** Fixed Windows/Winsock inheriting `nonblocking(true)` onto accepted client sockets (which caused blank/dropped responses on phones), added per-connection blocking threads, full HTTP header reading, `/favicon.ico` `204`, UTF-8 filename encoding, and fixed port range (`45721–45735`).

## [2.4.1] - 2026-12-26

### Fixed
- **Theme-Synced Media Icon, Waveform & Visualizer:** Replaced the hardcoded purple/pink disc gradient and pink/blue waveform & visualizer bars with dynamic `var(--aero-accent)` gradients so they always match your active theme.
- **Real Song Title Instead of `AeroIsland / msedgewebview2.exe`:** Detected AeroIsland's own WebView2 SMTC session when playing local Playlists and routed the compact pill, split pill, and expanded Media tab directly to the real track name, playlist folder name, scrub bar, and play/pause/next/prev controls (and stripped raw `.exe` fallback labels).

## [2.4.0] - 2026-12-25

### Added
- **New Official App Logo & Icons:** Updated AeroIsland's icon across the app window, system tray, executable (`icon.ico`), and GitHub repository (`docs/assets/logo.png`).
- **Professional GitHub README & Animated Showcase:** Added centered brand header, download/version badges, animated vector showcase (`docs/assets/aeroisland-hero-demo.svg`), and clean feature matrix.

### Changed
- **Refined Glass Glow & Minimal Hover Strip:** Toned down thick double borders into a razor-thin `1px` specular rim and softer ambient halo; removed noisy circular borders around every quick-bar icon.
- **Redesigned Volume & Brightness HUD:** Replaced the heavy glowing slider popup with a sleek, minimal iOS-style frosted pill (`.aero-hud-pill`) featuring a crisp `5px` click-to-seek progress bar.

### Removed
- **Duplicate Floating Notification Popups:** Stopped popping up duplicate toast banners underneath the pill since Windows already shows native notifications in the bottom-right corner. Notifications remain quietly accessible inside the Notifications tab.

## [2.3.0] - 2026-12-23

### Added
- **Real GitHub Auto-Updater + Direct Pill Prompt:** Silently checks `ScreeperX2/Aero-Island` releases on startup (and via **Check for Updates** in Settings), displays a direct **Update Now** prompt right inside the Island when a newer release exists, downloads the new executable (+ `WebView2Loader.dll`), swaps cleanly, and relaunches automatically.
- **Scroll-Wheel Volume & Brightness:** Hover over the pill and scroll up/down to smoothly adjust Windows **volume** (±4%) with the glassy HUD popup; hold **`Shift` + scroll** for **brightness** (±5%).
- **Focus Ambient Sound Mixer:** Zero-file procedural Web Audio mixer inside the Focus Timer tab with independent sliders for **Rain**, **Focus Noise**, and **Campfire** crackle (runs persistently across tab switches and pill collapses with ~0 MB extra RAM).
- **Configurable Command Hotkey & Pinned Media Player:** Choose your global hotkey (`Alt+Space`, `Ctrl+Space`, `Alt+Shift+Space`, `Ctrl+Shift+A`) and pin a preferred SMTC player (Spotify, VLC, Windows Media Player, Brave, Chrome, Edge) right inside Settings.

## [2.2.0] - 2026-12-23

### Added
- **Playlist Stop & Close Button:** Added a Stop button (`Square`) inside Playlists to completely clear the active track back to idle.
- **Smart Pill Display & Random Theme Peek:** When music is **paused**, the pill immediately displays your theme's idle character animation. While music plays (SMTC or Playlists), the pill randomly peeks your theme animation for ~4.5s every 14–22s before smoothly returning to the song name.

### Changed
- **60fps Continuous Hero Sprite Animations:** Replaced choppy discrete intervals with smooth `requestAnimationFrame` interpolated motion (auto-paused when hidden & respecting `prefers-reduced-motion`).
- **Spider-Man (Nendoroid / PS4 Chibi):** Redesigned with oversized webbed crimson head, thick slanted black eye frames, blue limbs, red boots, white chest spider, and a 3-act loop (web-swing → crouch → shoots web strand rightward onto the clock).
- **Iron Man (Mark 50 / 85 Chibi):** Redesigned with candy-apple crimson armor, sculpted brushed-gold faceplate, triangular arc reactor, nano-wings, boot thrusters, and a repulsor beam fired rightward onto the clock.
- **Naruto (Shippuden Chibi):** Added full sculpted arms & hands, Shippuden jacket, shinobi sandals, spiky layered golden hair, Konoha headband, blue eyes & cheek whiskers, and a 3-act loop (hand seal → arms-back ninja run → spinning Rasengan thrust).
- **Pac-Man & Blinky:** Upgraded to a smooth 60fps 3-act arcade loop (pellet chase → scared flashing-blue Blinky turnaround → **3-Pac-Man Parade**).
- **Character-Matched Theme Glow Palettes:** Tuned each theme's flowing rim glow to match its main character (Spider-Man red/blue/sky, Campfire pure warm embers, Iron Man crimson/gold/cyan, Naruto orange/gold/cyan, Hollow Knight indigo/soul-blue/white, Pac-Man yellow/red/blue).

## [2.1.0] - 2026-12-22

### Added
- **6 New Signature Animated Themes** (with custom glass palettes, rim glows, tray switcher entries, and 5-frame Living Idle Pill animations):
  - **Hollow Knight** — Idle, Walk, Windup, Big Nail Sword Slash, and Leap Pose.
  - **Pac-Man & Blinky** — Arcade Chomp Chase & scared-blue Power Turnaround.
  - **Campfire Night** — Flickering crossed-log flame with rising embers.
  - **Spider-Man (PS4 White-Spider Chibi)** — Crouch, Web Shot, Swing, Apex Flip, and Land.
  - **Iron Man (Mark 50 / 85 Chibi)** — Hero Idle, Liftoff, Blaster Fly, Wing Boost, and Hover.
  - **Naruto (Shippuden Chibi)** — Seal Idle, Ninja Run, Speed Dash, Rasengan, and Thrust.

### Fixed
- **Persistent Background Playlist Audio:** Moved the playlist `<audio>` element and playback state into `usePlaylistPlayer()` mounted permanently at the root of `DynamicIsland`, so songs continue playing nonstop when switching tabs, closing the expanded Island, or hiding in fullscreen until you explicitly click Pause.

## [2.0.1] - 2026-12-22

### Fixed
- **Settings Window Crash:** Moved dynamic Settings window creation off the main UI thread (`std::thread::spawn`) with an `AtomicBool` double-click guard, converted `open_settings_window` / `close_settings_window` to `async fn`, and removed the unstable dynamic `apply_acrylic` call on the popup Settings window.
- **Reliable Windows Autostart:** Added direct `HKCU\Software\Microsoft\Windows\CurrentVersion\Run` registry sync (`sync_windows_autostart`) alongside `tauri-plugin-autostart` so portable `.exe` builds always register cleanly on Windows startup.

## [2.0.0] - 2026-12-21

### Added
- **Integrated WhatsApp Quick Reply:** Inline reply input box directly inside the Island for incoming WhatsApp Desktop notifications without switching apps.
- **Folder-Based Music Playlists:** Automatic scanning of `%USERPROFILE%\Music` subfolders into playable playlists with a scrollable track sidebar, seek bar, shuffle, repeat single/all, and localhost streaming server.
- **3 New Signature Themes:** **Dr. Doom (Avengers: Doomsday)**, **Night Sky** (with periodic animated meteor shower streaks), and **Minecraft** (with block-sharp styling & peeking Creeper).
- **Living Idle Pill & Animated Characters:** Optional ambient idle pill showing a bold centered clock, cached Open-Meteo weather (auto-hidden offline), and theme-aware miniature **Dr. Doom** (5-frame **Walking Patrol** + 5-frame **Upright Flying with wind rings below**) & **Creeper** animations.
- **Triple Drop-Zone & Draggable Converter Shelf:** Drag files onto **Quick Share**, **File Shelf**, or **Extension Converter** (supports video-to-audio, audio, image, and document conversions via FFmpeg / `image` crate). Converted outputs stay listed inside a **Ready to Drag Out** shelf so you can drag them straight into any folder or app.
- **Redesigned Keypad Calculator:** Tactile glass keypad supporting digits, operators, `%`, `C`, backspace, keyboard input, and one-click copy result.
- **Custom Quick Actions:** Add, edit, reorder, and delete custom `.exe` / `.lnk` launcher shortcuts with an emoji icon picker right inside Settings.
- **App-Specific Adaptive Album-Art Glow:** Automatically adapts outer glow and visualizer colors from album art only for whitelisted dedicated players (Spotify, VLC, Windows Media Player), downsampled to `128×128`.
- **Autostart Enabled by Default:** Windows Startup registration via `tauri-plugin-autostart` with Settings toggle.

### Changed
- **GPU-Composited Transitions & Subtle Motion Blur:** Eliminated flex/layout thrashing and hover-out displacement by stacking pills in an overlapping CSS Grid (`grid place-items-center`), animating only `transform` / `opacity`, and tuning the zero-re-render SVG directional motion blur pulse to a crisp, subtle whisper.
- **RAM Optimization:** Converted the Settings window to load lazily on demand and close cleanly (eliminating the hidden background renderer, ~94 MB saved), consolidated bloom blur layers into a single lightweight feathered layer (~41 MB GPU private saved), and set shared lean WebView2 flags (~86 MB total tree WS reduction).

### Removed
- Removed Screen Eyedropper / Color Picker tool and its backend hooks to keep AeroIsland lean.

## [1.0.0] - 2026-12-20

### Added
- **Desktop Overlay Core:** Borderless, transparent, always-on-top Tauri v2 + Rust overlay centered at the top edge with DPI scaling, `Alt+Tab` skip (`WS_EX_TOOLWINDOW`), dynamic click-through hit-testing (`WS_EX_TRANSPARENT`), fullscreen auto-hide, single-instance lock, auto-start support, and system tray menu.
- **Themes & Idle Glowing Pill:** Three glassmorphism themes (**Liquid Glass Gray-Dark**, **Frosted White**, **Obsidian Black**), text-free matte-black idle pill with smooth 60/120fps flowing **GTA 6 Sunset** border aura (`Solid Color` and `Custom 3-Color` presets, bloom intensity, and flow speed), and dynamic `--aero-accent` hover tints.
- **Now Playing (SMTC):** Album art, track title/artist, gradient waveform, live Core Audio peak **Visualizer**, synced **Lyrics** toggle (`lrclib.net`), interactive scrub bar, and play/pause/skip controls.
- **System HUDs & Privacy:** Core Audio Volume & WMI Brightness slider pills, Battery/Charging ring, Bluetooth device connect/disconnect banners, Notification Mirror with quick reply, and Registry-backed orange **Mic** / green **Camera** privacy dots.
- **Productivity & Utilities:** Dual Drop-Zone (**Quick Share** offline LAN Wi-Fi QR server + Windows Share & **File Shelf** with native drag-out), Split Dual-Activity pills, Pomodoro Focus Timer, Live System Monitor (CPU/RAM/GPU/Network), Global Clipboard History & `Win+Shift+S` Screenshot Grabber with sensitive-text masking, auto-saved Scratchpad, Screen Eyedropper, safe Quick Math Bar, and `Alt + Space` Command Bar.
- **Tab Avoidance & Settings:** Razor-Line Peek Mode (`Auto` / `Always` / `Off`), Hold `Alt` Dodge (`Ghost` / `Slide`), `Ctrl` + Drag horizontal reposition, multi-monitor selector, opacity/blur sliders, module toggles, and live popup previews.
