import React, { useEffect, useState } from 'react';
import { emit } from '@tauri-apps/api/event';
import {
  BatteryCharging,
  Bell,
  Bluetooth,
  Check,
  Clock,
  FolderOpen,
  Monitor,
  Music,
  Sliders,
  Sparkles,
  Volume2,
  X,
} from 'lucide-react';
import type {
  AppSettings,
  DodgeMode,
  IdleGlowMode,
  IdleGlowSpeed,
  MonitorDescriptor,
  RazorLineMode,
  ThemeId,
} from '../types';
import { api, isTauri } from '../lib/tauri';
import { ToggleSwitch } from './ToggleSwitch';
import { GlassSlider } from './GlassSlider';
import { IdleGlowPill } from './IdleGlowPill';

interface SettingsWindowProps {
  settings: AppSettings;
  onUpdate: (next: AppSettings) => void;
}

const THEMES: Array<{
  id: ThemeId;
  name: string;
  subtitle: string;
  bg: string;
  border: string;
  dot: string;
}> = [
  {
    id: 'liquid-glass',
    name: 'Liquid Glass',
    subtitle: 'Gray-Dark',
    bg: 'linear-gradient(180deg, rgba(64,68,78,0.88) 0%, rgba(30,32,38,0.92) 100%)',
    border: 'rgba(255,255,255,0.22)',
    dot: '#60a5fa',
  },
  {
    id: 'frosted-white',
    name: 'Frosted White',
    subtitle: 'Light Glass',
    bg: 'linear-gradient(180deg, rgba(252,253,255,0.96) 0%, rgba(226,232,240,0.94) 100%)',
    border: 'rgba(255,255,255,0.85)',
    dot: '#2563eb',
  },
  {
    id: 'obsidian-black',
    name: 'Obsidian Black',
    subtitle: 'Classic OLED',
    bg: 'linear-gradient(180deg, rgba(16,16,20,0.98) 0%, rgba(5,5,7,0.99) 100%)',
    border: 'rgba(255,255,255,0.16)',
    dot: '#38bdf8',
  },
];

export const SettingsWindow: React.FC<SettingsWindowProps> = ({ settings, onUpdate }) => {
  const [monitors, setMonitors] = useState<MonitorDescriptor[]>([]);
  const [updateMsg, setUpdateMsg] = useState<string | null>(null);

  useEffect(() => {
    api.getMonitors().then(setMonitors).catch(() => {});
  }, []);

  const patch = (partial: Partial<AppSettings>) => {
    onUpdate({ ...settings, ...partial });
  };

  const patchModule = (key: keyof AppSettings['modules'], val: boolean) => {
    onUpdate({
      ...settings,
      modules: { ...settings.modules, [key]: val },
    });
  };

  const sendPreview = async (payload: Record<string, unknown>) => {
    if (isTauri()) {
      await emit('preview-popup', payload);
    }
  };

  return (
    <div
      className="w-full h-full flex flex-col overflow-hidden"
      style={{
        background: 'var(--settings-bg)',
        backdropFilter: 'blur(32px) saturate(165%)',
        color: 'var(--text-primary)',
        border: '1px solid var(--glass-border)',
        borderRadius: 16,
      }}
    >
      {/* Draggable Titlebar */}
      <header
        data-tauri-drag-region
        className="flex items-center justify-between px-5 py-3.5 shrink-0"
        style={{ borderBottom: '1px solid var(--glass-border)' }}
      >
        <div className="flex items-center gap-2.5 pointer-events-none">
          <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-blue-500 to-indigo-600 grid place-items-center shadow-md">
            <Sparkles className="w-4 h-4 text-white" />
          </div>
          <div>
            <h1 className="text-[15px] font-semibold leading-tight">AeroIsland Settings</h1>
            <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              Dynamic Island for Windows 11 · v1.1.0
            </p>
          </div>
        </div>
        <button
          type="button"
          aria-label="Close settings"
          onClick={() => api.closeSettingsWindow()}
          className="aero-glass-btn w-7.5 h-7.5 rounded-full grid place-items-center cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </header>

      {/* Scrollable Body */}
      <main className="flex-1 overflow-y-auto aero-scroll px-5 py-4 flex flex-col gap-5">
        {/* Visual 3-Card Theme Switcher */}
        <section>
          <SectionTitle icon={<Sparkles className="w-3.5 h-3.5" />} title="Appearance Theme" />
          <div className="grid grid-cols-3 gap-2.5 mt-2.5">
            {THEMES.map((t) => {
              const active = settings.theme === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => patch({ theme: t.id })}
                  className="group relative flex flex-col items-center gap-2 p-2.5 rounded-2xl transition-all cursor-pointer text-center"
                  style={{
                    background: active ? 'var(--surface-hover)' : 'var(--surface-subtle)',
                    border: `1.5px solid ${active ? '#3b82f6' : 'var(--glass-border)'}`,
                    boxShadow: active ? '0 0 18px rgba(59,130,246,0.22)' : 'none',
                  }}
                >
                  <div
                    className="w-full h-[46px] rounded-xl flex items-center justify-center relative overflow-hidden"
                    style={{
                      background: t.bg,
                      border: `1px solid ${t.border}`,
                      boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.28)',
                    }}
                  >
                    <div className="w-12 h-3.5 rounded-full bg-black/50 flex items-center justify-end px-1">
                      <span
                        className="w-1.5 h-1.5 rounded-full"
                        style={{ backgroundColor: t.dot, boxShadow: `0 0 6px ${t.dot}` }}
                      />
                    </div>
                    {active && (
                      <span className="absolute top-1.5 right-1.5 w-4 h-4 rounded-full bg-blue-500 text-white grid place-items-center">
                        <Check className="w-2.5 h-2.5" strokeWidth={3} />
                      </span>
                    )}
                  </div>
                  <div>
                    <div className="text-[12px] font-semibold leading-tight">{t.name}</div>
                    <div className="text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
                      {t.subtitle}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          <div
            className="mt-3 p-3.5 rounded-2xl flex flex-col gap-3"
            style={{ background: 'var(--surface-subtle)', border: '1px solid var(--glass-border)' }}
          >
            <SliderRow
              id="opacity-slider"
              label="Glass Opacity"
              valueText={`${Math.round(settings.opacity * 100)}%`}
              min={25}
              max={98}
              value={Math.round(settings.opacity * 100)}
              onChange={(v) => patch({ opacity: Number((v / 100).toFixed(2)) })}
            />
            <SliderRow
              id="blur-slider"
              label="Blur Intensity"
              valueText={`${settings.blurIntensity}px`}
              min={8}
              max={48}
              value={settings.blurIntensity}
              onChange={(v) => patch({ blurIntensity: v })}
            />
          </div>
        </section>

        {/* Idle Glow (GTA 6 Sunset Matte Black Pill) */}
        <section>
          <SectionTitle icon={<Sparkles className="w-3.5 h-3.5" />} title="Idle Glow" />
          <div
            className="mt-2 p-3.5 rounded-2xl flex flex-col gap-3.5"
            style={{ background: 'var(--surface-subtle)', border: '1px solid var(--glass-border)' }}
          >
            {/* Live Preview of the matte black pill */}
            <div
              className="w-full py-5 rounded-2xl flex items-center justify-center"
              style={{ background: 'rgba(8, 9, 12, 0.55)', border: '1px solid rgba(255,255,255,0.06)' }}
            >
              <IdleGlowPill settings={settings} width={148} height={19} />
            </div>

            <ToggleSwitch
              id="tog-idle-glow"
              label="Neon Rim Glow"
              description="Smooth flowing border glow around the matte-black idle pill"
              checked={settings.idleGlowEnabled}
              onChange={(v) => patch({ idleGlowEnabled: v })}
            />

            {/* Mode Presets */}
            <div className="flex flex-col gap-1.5">
              <div className="text-[12.5px] font-medium">Glow Preset</div>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    {
                      id: 'sunset',
                      label: 'GTA 6 Sunset',
                      swatch: 'linear-gradient(90deg, #FFBE55, #FF7A33, #FF3E8E, #4B4BFF)',
                    },
                    {
                      id: 'solid',
                      label: 'Solid Color',
                      swatch: settings.idleGlowSolidColor,
                    },
                    {
                      id: 'custom-gradient',
                      label: 'Custom 3-Color',
                      swatch: `linear-gradient(90deg, ${settings.idleGlowColor1}, ${settings.idleGlowColor2}, ${settings.idleGlowColor3})`,
                    },
                  ] as Array<{ id: IdleGlowMode; label: string; swatch: string }>
                ).map((preset) => {
                  const active = settings.idleGlowMode === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => patch({ idleGlowMode: preset.id })}
                      className="flex flex-col items-center gap-1.5 p-2 rounded-xl text-[11px] font-semibold cursor-pointer transition-all"
                      style={{
                        background: active ? 'var(--surface-hover)' : 'rgba(0,0,0,0.16)',
                        border: `1.5px solid ${active ? '#FF3E8E' : 'var(--glass-border)'}`,
                      }}
                    >
                      <span
                        className="w-full h-2.5 rounded-full"
                        style={{ background: preset.swatch }}
                      />
                      <span>{preset.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Color pickers for Solid or Custom Gradient */}
            {settings.idleGlowMode === 'solid' && (
              <ColorPickerRow
                label="Glow Color"
                value={settings.idleGlowSolidColor}
                onChange={(v) => patch({ idleGlowSolidColor: v })}
              />
            )}

            {settings.idleGlowMode === 'custom-gradient' && (
              <div className="grid grid-cols-3 gap-2">
                <ColorSwatchInput
                  label="Start"
                  value={settings.idleGlowColor1}
                  onChange={(v) => patch({ idleGlowColor1: v })}
                />
                <ColorSwatchInput
                  label="Middle"
                  value={settings.idleGlowColor2}
                  onChange={(v) => patch({ idleGlowColor2: v })}
                />
                <ColorSwatchInput
                  label="End"
                  value={settings.idleGlowColor3}
                  onChange={(v) => patch({ idleGlowColor3: v })}
                />
              </div>
            )}

            {/* Glow Intensity / Bloom */}
            <SliderRow
              id="glow-intensity"
              label="Glow Intensity / Bloom"
              valueText={`${Math.round(settings.idleGlowIntensity * 100)}%`}
              min={20}
              max={160}
              step={5}
              value={Math.round(settings.idleGlowIntensity * 100)}
              onChange={(v) => patch({ idleGlowIntensity: Number((v / 100).toFixed(2)) })}
            />

            {/* Rotation Speed */}
            <div className="flex flex-col gap-1.5">
              <div className="text-[12.5px] font-medium">Flow Speed</div>
              <div className="grid grid-cols-4 gap-1 p-1 rounded-xl" style={{ background: 'rgba(0,0,0,0.18)' }}>
                {(
                  [
                    { id: 'slow', label: 'Slow' },
                    { id: 'normal', label: 'Normal' },
                    { id: 'fast', label: 'Fast' },
                    { id: 'static', label: 'Static' },
                  ] as Array<{ id: IdleGlowSpeed; label: string }>
                ).map((spd) => (
                  <button
                    key={spd.id}
                    type="button"
                    onClick={() => patch({ idleGlowSpeed: spd.id })}
                    className="py-1 rounded-lg text-[11px] font-semibold cursor-pointer transition-colors"
                    style={{
                      background: settings.idleGlowSpeed === spd.id ? 'var(--surface-hover)' : 'transparent',
                      color: settings.idleGlowSpeed === spd.id ? 'var(--text-primary)' : 'var(--text-muted)',
                    }}
                  >
                    {spd.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Smart Browser-Tab Avoidance & Position */}
        <section>
          <SectionTitle icon={<Monitor className="w-3.5 h-3.5" />} title="Tab Avoidance & Position" />
          <div
            className="mt-2 p-3.5 rounded-2xl flex flex-col gap-3.5"
            style={{ background: 'var(--surface-subtle)', border: '1px solid var(--glass-border)' }}
          >
            {/* Razor-Line Mode */}
            <div className="flex flex-col gap-1.5">
              <div className="text-[12.5px] font-medium">Razor-Line Peek Mode</div>
              <div className="grid grid-cols-3 gap-1 p-1 rounded-xl" style={{ background: 'rgba(0,0,0,0.18)' }}>
                {(
                  [
                    { id: 'auto', label: 'Auto (Max)' },
                    { id: 'always', label: 'Always' },
                    { id: 'off', label: 'Off' },
                  ] as Array<{ id: RazorLineMode; label: string }>
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => patch({ razorLineMode: opt.id })}
                    className="py-1 rounded-lg text-[11.5px] font-semibold cursor-pointer transition-colors"
                    style={{
                      background: settings.razorLineMode === opt.id ? 'var(--surface-hover)' : 'transparent',
                      color: settings.razorLineMode === opt.id ? 'var(--text-primary)' : 'var(--text-muted)',
                    }}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              <span className="text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
                Collapses to the sleek text-free glowing black pill when idle so browser tabs stay unobstructed.
              </span>
            </div>

            {/* Alt-Hold Dodge Mode */}
            <div className="flex flex-col gap-1.5">
              <div className="text-[12.5px] font-medium">Hold Alt Dodge Behavior</div>
              <div className="grid grid-cols-2 gap-1 p-1 rounded-xl" style={{ background: 'rgba(0,0,0,0.18)' }}>
                {(
                  [
                    { id: 'ghost', label: 'Ghost Pass-Through' },
                    { id: 'slide', label: 'Slide 180px Away' },
                  ] as Array<{ id: DodgeMode; label: string }>
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => patch({ dodgeMode: opt.id })}
                    className="py-1 rounded-lg text-[11.5px] font-semibold cursor-pointer transition-colors"
                    style={{
                      background: settings.dodgeMode === opt.id ? 'var(--surface-hover)' : 'transparent',
                      color: settings.dodgeMode === opt.id ? 'var(--text-primary)' : 'var(--text-muted)',
                    }}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <SliderRow
              id="offset-slider"
              label="Top Edge Offset"
              valueText={`${settings.topOffset}px`}
              min={0}
              max={64}
              value={settings.topOffset}
              onChange={(v) => patch({ topOffset: v })}
            />

            {/* Horizontal Position + Snap Presets */}
            <div className="flex flex-col gap-1.5">
              <SliderRow
                id="hoffset-slider"
                label="Horizontal Position"
                valueText={settings.horizontalOffset === 0 ? 'Center' : `${settings.horizontalOffset}px`}
                min={-550}
                max={550}
                step={5}
                value={settings.horizontalOffset}
                onChange={(v) => patch({ horizontalOffset: v })}
              />
              <div className="grid grid-cols-3 gap-1.5">
                {[
                  { label: 'Left', val: -420 },
                  { label: 'Center', val: 0 },
                  { label: 'Right', val: 420 },
                ].map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => patch({ horizontalOffset: preset.val })}
                    className="aero-glass-btn py-1 rounded-lg text-[11px] font-semibold cursor-pointer"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
              <span className="text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
                Tip: Hold <kbd className="px-1 rounded bg-white/10">Ctrl</kbd> and drag the pill to reposition directly.
              </span>
            </div>

            {monitors.length > 0 && (
              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between text-[12.5px]">
                  <span className="font-medium">Target Monitor</span>
                  <span style={{ color: 'var(--text-muted)' }}>
                    {monitors[settings.monitorIndex]?.width ?? 1920}×
                    {monitors[settings.monitorIndex]?.height ?? 1080}
                  </span>
                </div>
                <select
                  aria-label="Target Monitor"
                  value={settings.monitorIndex}
                  onChange={(e) => patch({ monitorIndex: Number(e.target.value) })}
                  className="w-full rounded-xl px-3 py-2 text-[12.5px] outline-none cursor-pointer"
                  style={{
                    background: 'rgba(0,0,0,0.2)',
                    color: 'var(--text-primary)',
                    border: '1px solid var(--glass-border)',
                  }}
                >
                  {monitors.map((m) => (
                    <option key={m.index} value={m.index} className="bg-zinc-900 text-white">
                      Display {m.index + 1} — {m.width}×{m.height}
                      {m.isPrimary ? ' (Primary)' : ''}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
        </section>

        {/* Window Behavior Toggles */}
        <section>
          <SectionTitle icon={<Sliders className="w-3.5 h-3.5" />} title="Window & Behavior" />
          <div
            className="mt-2 px-3.5 py-1 rounded-2xl divide-y divide-white/8"
            style={{ background: 'var(--surface-subtle)', border: '1px solid var(--glass-border)' }}
          >
            <ToggleSwitch
              id="tog-aot"
              label="Always on Top"
              description="Keep AeroIsland floating above open apps"
              checked={settings.alwaysOnTop}
              onChange={(v) => patch({ alwaysOnTop: v })}
            />
            <ToggleSwitch
              id="tog-autostart"
              label="Auto-Start with Windows"
              description="Launch silently to the system tray at login"
              checked={settings.autoStart}
              onChange={(v) => patch({ autoStart: v })}
            />
            <ToggleSwitch
              id="tog-clickthrough"
              label="Click-Through Lock"
              description="Pass all mouse clicks through the pill itself"
              checked={settings.clickThrough}
              onChange={(v) => patch({ clickThrough: v })}
            />
            <ToggleSwitch
              id="tog-anim"
              label="Fluid Animations"
              description="iOS-style spring physics for morphing states"
              checked={settings.fluidAnimations}
              onChange={(v) => patch({ fluidAnimations: v })}
            />
            <ToggleSwitch
              id="tog-fs"
              label="Auto-Hide in Fullscreen"
              description="Hide smoothly during fullscreen games & videos"
              checked={settings.autoHideFullscreen}
              onChange={(v) => patch({ autoHideFullscreen: v })}
            />
            <ToggleSwitch
              id="tog-hotkey"
              label="Command Bar Hotkey (Alt + Space)"
              description="Open quick actions bar from anywhere"
              checked={settings.commandHotkeyEnabled}
              onChange={(v) => patch({ commandHotkeyEnabled: v })}
            />
            <ToggleSwitch
              id="tog-secs"
              label="Show Seconds in Clock"
              description="Display live seconds on the idle pill"
              checked={settings.showSeconds}
              onChange={(v) => patch({ showSeconds: v })}
            />
          </div>
        </section>

        {/* Individual Modules */}
        <section>
          <SectionTitle icon={<Music className="w-3.5 h-3.5" />} title="Modules" />
          <div
            className="mt-2 px-3.5 py-1 rounded-2xl divide-y divide-white/8"
            style={{ background: 'var(--surface-subtle)', border: '1px solid var(--glass-border)' }}
          >
            <ToggleSwitch
              id="mod-media"
              label="Now Playing (SMTC) + Visualizer"
              description="Spotify, Brave, YouTube, VLC + Live Audio & Lyrics"
              checked={settings.modules.media}
              onChange={(v) => patchModule('media', v)}
            />
            <ToggleSwitch
              id="mod-vol"
              label="Volume & Brightness HUD"
              description="Sleek slider pill when levels change"
              checked={settings.modules.volumeBrightness}
              onChange={(v) => patchModule('volumeBrightness', v)}
            />
            <ToggleSwitch
              id="mod-bat"
              label="Battery & Bluetooth Popups"
              description="Charging ring & headset connect banners"
              checked={settings.modules.batteryBluetooth}
              onChange={(v) => patchModule('batteryBluetooth', v)}
            />
            <ToggleSwitch
              id="mod-priv"
              label="Mic & Camera Privacy Dots"
              description="Glowing orange (Mic) & green (Camera) indicators"
              checked={settings.modules.privacyDots}
              onChange={(v) => patchModule('privacyDots', v)}
            />
            <ToggleSwitch
              id="mod-stats"
              label="System Monitor Mini-HUD"
              description="Live CPU%, RAM%, GPU%, and Network throughput"
              checked={settings.modules.systemMonitor}
              onChange={(v) => patchModule('systemMonitor', v)}
            />
            <ToggleSwitch
              id="mod-clip"
              label="Clipboard History & Screenshots"
              description="Snippets, links, Win+Shift+S captures with masking"
              checked={settings.modules.clipboard}
              onChange={(v) => patchModule('clipboard', v)}
            />
            <ToggleSwitch
              id="mod-notes"
              label="Quick Scratchpad"
              description="Auto-saved Markdown/text sticky note tab"
              checked={settings.modules.scratchpad}
              onChange={(v) => patchModule('scratchpad', v)}
            />
            <ToggleSwitch
              id="mod-utils"
              label="Eyedropper & Mini Calculator"
              description="Screen HEX picker and instant math bar"
              checked={settings.modules.utilities}
              onChange={(v) => patchModule('utilities', v)}
            />
            <ToggleSwitch
              id="mod-timer"
              label="Focus Timer & Pomodoro"
              description="Countdown ring inside compact & split pill"
              checked={settings.modules.timer}
              onChange={(v) => patchModule('timer', v)}
            />
            <ToggleSwitch
              id="mod-notif"
              label="Notifications Mirror"
              description="Mirror Windows toast notifications with quick reply"
              checked={settings.modules.notifications}
              onChange={(v) => patchModule('notifications', v)}
            />
            <ToggleSwitch
              id="mod-shelf"
              label="Dual Drop-Zone: Quick Share & Shelf"
              description="Wi-Fi QR phone sharing + drag-out file shelf"
              checked={settings.modules.fileShelf}
              onChange={(v) => patchModule('fileShelf', v)}
            />
          </div>
        </section>

        {/* Focus Timer Durations */}
        <section>
          <SectionTitle icon={<Clock className="w-3.5 h-3.5" />} title="Pomodoro Defaults" />
          <div
            className="mt-2 p-3.5 rounded-2xl flex flex-col gap-3"
            style={{ background: 'var(--surface-subtle)', border: '1px solid var(--glass-border)' }}
          >
            <SliderRow
              id="pomo-min"
              label="Focus Session"
              valueText={`${settings.pomodoroMinutes} min`}
              min={5}
              max={90}
              step={5}
              value={settings.pomodoroMinutes}
              onChange={(v) => patch({ pomodoroMinutes: v })}
            />
            <SliderRow
              id="break-min"
              label="Break Duration"
              valueText={`${settings.breakMinutes} min`}
              min={1}
              max={30}
              step={1}
              value={settings.breakMinutes}
              onChange={(v) => patch({ breakMinutes: v })}
            />
          </div>
        </section>

        {/* Live Popup Preview Strip */}
        <section>
          <SectionTitle icon={<FolderOpen className="w-3.5 h-3.5" />} title="Test Popups on Island" />
          <div className="grid grid-cols-2 gap-2 mt-2">
            <button
              type="button"
              onClick={() => sendPreview({ kind: 'volume', level: 64, muted: false })}
              className="aero-glass-btn rounded-xl py-2 px-3 text-[12px] font-medium flex items-center justify-center gap-2 cursor-pointer"
            >
              <Volume2 className="w-3.5 h-3.5 text-sky-400" /> Volume HUD
            </button>
            <button
              type="button"
              onClick={() =>
                sendPreview({
                  kind: 'battery',
                  battery: {
                    hasBattery: true,
                    percentage: 84,
                    isCharging: true,
                    acPlugged: true,
                    batterySaver: false,
                    remainingSeconds: null,
                  },
                })
              }
              className="aero-glass-btn rounded-xl py-2 px-3 text-[12px] font-medium flex items-center justify-center gap-2 cursor-pointer"
            >
              <BatteryCharging className="w-3.5 h-3.5 text-green-400" /> Charging Ring
            </button>
            <button
              type="button"
              onClick={() =>
                sendPreview({ kind: 'bluetooth', deviceName: 'AeroPods Max', connected: true })
              }
              className="aero-glass-btn rounded-xl py-2 px-3 text-[12px] font-medium flex items-center justify-center gap-2 cursor-pointer"
            >
              <Bluetooth className="w-3.5 h-3.5 text-blue-400" /> Bluetooth Banner
            </button>
            <button
              type="button"
              onClick={() =>
                sendPreview({
                  kind: 'notification',
                  notification: {
                    id: Date.now(),
                    appName: 'Discord',
                    title: 'Aris',
                    body: 'Hey, check out the new AeroIsland v1.1 build!',
                    timestamp: Math.floor(Date.now() / 1000) - 120,
                  },
                })
              }
              className="aero-glass-btn rounded-xl py-2 px-3 text-[12px] font-medium flex items-center justify-center gap-2 cursor-pointer"
            >
              <Bell className="w-3.5 h-3.5 text-indigo-400" /> Toast Mirror
            </button>
          </div>
        </section>

        <footer className="flex items-center justify-between pt-2 pb-1 text-[11.5px]">
          <span style={{ color: 'var(--text-muted)' }}>
            {updateMsg ?? 'Saved automatically'}
          </span>
          <button
            type="button"
            onClick={async () => {
              const msg = await api.checkForUpdates();
              setUpdateMsg(msg);
            }}
            className="aero-glass-btn px-3 py-1 rounded-full text-[11.5px] font-medium cursor-pointer"
          >
            Check for Updates
          </button>
        </footer>
      </main>
    </div>
  );
};

const SectionTitle: React.FC<{ icon: React.ReactNode; title: string }> = ({ icon, title }) => (
  <div
    className="flex items-center gap-1.5 text-[11.5px] font-semibold uppercase tracking-wider"
    style={{ color: 'var(--text-muted)' }}
  >
    {icon}
    <span>{title}</span>
  </div>
);

const SliderRow: React.FC<{
  id: string;
  label: string;
  valueText: string;
  min: number;
  max: number;
  step?: number;
  value: number;
  onChange: (v: number) => void;
}> = ({ id, label, valueText, min, max, step = 1, value, onChange }) => (
  <div className="flex flex-col gap-0.5">
    <div className="flex items-center justify-between text-[12.5px]">
      <label htmlFor={id} className="font-medium">
        {label}
      </label>
      <span className="tabular-nums font-semibold" style={{ color: 'var(--text-secondary)' }}>
        {valueText}
      </span>
    </div>
    <GlassSlider id={id} label={label} min={min} max={max} step={step} value={value} onChange={onChange} />
  </div>
);

const ColorPickerRow: React.FC<{
  label: string;
  value: string;
  onChange: (v: string) => void;
}> = ({ label, value, onChange }) => (
  <label className="flex items-center justify-between gap-2 cursor-pointer">
    <span className="text-[12.5px] font-medium">{label}</span>
    <span className="flex items-center gap-2">
      <span className="text-[11px] font-mono uppercase" style={{ color: 'var(--text-secondary)' }}>
        {value}
      </span>
      <input
        type="color"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-7 h-7 rounded-lg border-0 bg-transparent cursor-pointer"
      />
    </span>
  </label>
);

const ColorSwatchInput: React.FC<{
  label: string;
  value: string;
  onChange: (v: string) => void;
}> = ({ label, value, onChange }) => (
  <label
    className="flex flex-col items-center gap-1 p-2 rounded-xl cursor-pointer"
    style={{ background: 'rgba(0,0,0,0.16)', border: '1px solid var(--glass-border)' }}
  >
    <input
      type="color"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="w-full h-6 rounded-md border-0 bg-transparent cursor-pointer"
    />
    <span className="text-[10px] font-medium" style={{ color: 'var(--text-muted)' }}>
      {label} · {value.toUpperCase()}
    </span>
  </label>
);
