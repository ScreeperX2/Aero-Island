import React, { useEffect, useState } from 'react';
import { emit } from '@tauri-apps/api/event';
import {
  ArrowDown,
  ArrowUp,
  BatteryCharging,
  Bell,
  Bluetooth,
  Check,
  Clock,
  FolderOpen,
  MessageCircle,
  Monitor,
  Music,
  Plus,
  Sliders,
  Sparkles,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import type {
  AppSettings,
  CustomQuickAction,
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
  {
    id: 'dr-doom',
    name: 'Dr. Doom',
    subtitle: 'Doomsday',
    bg: 'linear-gradient(145deg, #1b2420 0%, #0f5132 58%, #09120e 100%)',
    border: 'rgba(57,211,83,0.48)',
    dot: '#39d353',
  },
  {
    id: 'night-sky',
    name: 'Night Sky',
    subtitle: 'Starlight',
    bg: 'linear-gradient(160deg, #111a3a 0%, #070b1a 100%)',
    border: 'rgba(129,140,248,0.42)',
    dot: '#818cf8',
  },
  {
    id: 'minecraft',
    name: 'Minecraft',
    subtitle: 'Creeper',
    bg: 'linear-gradient(180deg, #2e7d32 0%, #1c1f1d 42%, #111211 100%)',
    border: 'rgba(74,222,128,0.45)',
    dot: '#4ade80',
  },
  {
    id: 'hollow-knight',
    name: 'Hollow Knight',
    subtitle: 'Nail Slash',
    bg: 'linear-gradient(160deg, #162038 0%, #0a0f1d 100%)',
    border: 'rgba(147,197,253,0.48)',
    dot: '#93c5fd',
  },
  {
    id: 'pac-man',
    name: 'Pac-Man',
    subtitle: 'Blinky Chase',
    bg: 'linear-gradient(160deg, #121b36 0%, #080c18 100%)',
    border: 'rgba(250,204,21,0.52)',
    dot: '#facc15',
  },
  {
    id: 'campfire',
    name: 'Campfire',
    subtitle: 'Ember Night',
    bg: 'linear-gradient(160deg, #3b190d 0%, #140b08 100%)',
    border: 'rgba(249,115,22,0.52)',
    dot: '#f97316',
  },
  {
    id: 'spider-man',
    name: 'Spider-Man',
    subtitle: 'Web-Swing',
    bg: 'linear-gradient(155deg, #3b111c 0%, #121830 58%, #0c0a16 100%)',
    border: 'rgba(239,68,68,0.52)',
    dot: '#ef4444',
  },
  {
    id: 'iron-man',
    name: 'Iron Man',
    subtitle: 'Mark 85',
    bg: 'linear-gradient(155deg, #450a0a 0%, #1f140c 62%, #14090b 100%)',
    border: 'rgba(250,204,21,0.5)',
    dot: '#38bdf8',
  },
  {
    id: 'naruto',
    name: 'Naruto',
    subtitle: 'Rasengan',
    bg: 'linear-gradient(155deg, #431407 0%, #1c1917 58%, #120c08 100%)',
    border: 'rgba(249,115,22,0.55)',
    dot: '#f97316',
  },
];

const EMOJI_PRESETS = ['📸', '😎', '🎞️', '👾', '🕹️', '🎮', '🎳', '🎲', '⚡', '🛠️', '🎵', '📁', '💻', '🚀', '🔥', '🎨'];

export const SettingsWindow: React.FC<SettingsWindowProps> = ({ settings, onUpdate }) => {
  const [monitors, setMonitors] = useState<MonitorDescriptor[]>([]);
  const [updateMsg, setUpdateMsg] = useState<string | null>(null);

  // Quick Action Creator state
  const [newName, setNewName] = useState('');
  const [newEmoji, setNewEmoji] = useState('⚡');
  const [newPath, setNewPath] = useState('');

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

  const addCustomAction = () => {
    if (!newName.trim() || !newPath.trim()) return;
    const next: CustomQuickAction = {
      id: `act-${Date.now()}`,
      name: newName.trim(),
      emoji: newEmoji.trim() || '⚡',
      path: newPath.trim(),
    };
    patch({ customActions: [...settings.customActions, next] });
    setNewName('');
    setNewPath('');
  };

  const moveAction = (index: number, dir: -1 | 1) => {
    const arr = [...settings.customActions];
    const target = index + dir;
    if (target < 0 || target >= arr.length) return;
    [arr[index], arr[target]] = [arr[target], arr[index]];
    patch({ customActions: arr });
  };

  const removeAction = (id: string) => {
    patch({ customActions: settings.customActions.filter((a) => a.id !== id) });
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
              Dynamic Island for Windows 11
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
        {/* Visual 6-Card Theme Switcher */}
        <section>
          <SectionTitle icon={<Sparkles className="w-3.5 h-3.5" />} title="Signature Themes" />
          <div className="grid grid-cols-3 gap-2.5 mt-2.5">
            {THEMES.map((t) => {
              const active = settings.theme === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => patch({ theme: t.id, idleGlowMode: 'sunset' })}
                  className="group relative flex flex-col items-center gap-2 p-2.5 rounded-2xl transition-all cursor-pointer text-center"
                  style={{
                    background: active ? 'var(--surface-hover)' : 'var(--surface-subtle)',
                    border: `1.5px solid ${active ? 'var(--aero-accent)' : 'var(--glass-border)'}`,
                  }}
                >
                  <div
                    className="w-full h-[42px] rounded-xl flex items-center justify-center relative overflow-hidden"
                    style={{
                      background: t.bg,
                      border: `1px solid ${t.border}`,
                      boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.22)',
                    }}
                  >
                    <div className="w-11 h-3 rounded-full bg-black/50 flex items-center justify-end px-1">
                      <span
                        className="w-1.5 h-1.5 rounded-full"
                        style={{ backgroundColor: t.dot, boxShadow: `0 0 6px ${t.dot}` }}
                      />
                    </div>
                    {active && (
                      <span className="absolute top-1 right-1 w-4 h-4 rounded-full bg-blue-500 text-white grid place-items-center">
                        <Check className="w-2.5 h-2.5" strokeWidth={3} />
                      </span>
                    )}
                  </div>
                  <div>
                    <div className="text-[11.5px] font-semibold leading-tight">{t.name}</div>
                    <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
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
            <SliderRow id="opacity-slider" label="Glass Opacity" valueText={`${Math.round(settings.opacity * 100)}%`} min={25} max={98} value={Math.round(settings.opacity * 100)} onChange={(v) => patch({ opacity: Number((v / 100).toFixed(2)) })} />
            <SliderRow id="blur-slider" label="Blur Intensity" valueText={`${settings.blurIntensity}px`} min={8} max={48} value={settings.blurIntensity} onChange={(v) => patch({ blurIntensity: v })} />
          </div>
        </section>

        {/* Idle Glow & Living Idle Pill */}
        <section>
          <SectionTitle icon={<Sparkles className="w-3.5 h-3.5" />} title="Idle Glow & Living Pill" />
          <div
            className="mt-2 p-3.5 rounded-2xl flex flex-col gap-3.5"
            style={{ background: 'var(--surface-subtle)', border: '1px solid var(--glass-border)' }}
          >
            <div
              className="w-full py-7 rounded-2xl flex items-center justify-center overflow-hidden"
              style={{ background: 'rgba(8, 9, 12, 0.55)', border: '1px solid rgba(255,255,255,0.06)' }}
            >
              <IdleGlowPill
                settings={settings}
                width={settings.livingIdleMode ? 190 : 148}
                height={settings.livingIdleMode ? 26 : 22}
                showLivingContent={settings.livingIdleMode}
                clockText="10:42 AM"
                weatherText={settings.showWeather ? '⛅ 24°' : null}
              />
            </div>

            <ToggleSwitch
              id="tog-living-idle"
              label="Living Idle Mode"
              description="Show clock, weather, and animated theme characters (off = pure matte bar)"
              checked={settings.livingIdleMode}
              onChange={(v) => patch({ livingIdleMode: v })}
            />
            {settings.livingIdleMode && (
              <ToggleSwitch
                id="tog-weather"
                label="Live Weather (Open-Meteo)"
                description="Auto-hidden silently when offline"
                checked={settings.showWeather}
                onChange={(v) => patch({ showWeather: v })}
              />
            )}
            <ToggleSwitch
              id="tog-idle-glow"
              label="Feathered Neon Rim Glow"
              description="Multi-layer soft optical light spread around the Island border"
              checked={settings.idleGlowEnabled}
              onChange={(v) => patch({ idleGlowEnabled: v })}
            />

            <div className="flex flex-col gap-1.5">
              <div className="text-[12.5px] font-medium">Glow Preset</div>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    { id: 'sunset', label: 'Theme / GTA 6', swatch: 'linear-gradient(90deg, #FFBE55, #FF7A33, #FF3E8E, #4B4BFF)' },
                    { id: 'solid', label: 'Solid Color', swatch: settings.idleGlowSolidColor },
                    { id: 'custom-gradient', label: 'Custom 3-Color', swatch: `linear-gradient(90deg, ${settings.idleGlowColor1}, ${settings.idleGlowColor2}, ${settings.idleGlowColor3})` },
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
                        border: `1.5px solid ${active ? 'var(--aero-accent)' : 'var(--glass-border)'}`,
                      }}
                    >
                      <span className="w-full h-2.5 rounded-full" style={{ background: preset.swatch }} />
                      <span>{preset.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {settings.idleGlowMode === 'solid' && (
              <ColorPickerRow label="Glow Color" value={settings.idleGlowSolidColor} onChange={(v) => patch({ idleGlowSolidColor: v })} />
            )}

            {settings.idleGlowMode === 'custom-gradient' && (
              <div className="grid grid-cols-3 gap-2">
                <ColorSwatchInput label="Start" value={settings.idleGlowColor1} onChange={(v) => patch({ idleGlowColor1: v })} />
                <ColorSwatchInput label="Middle" value={settings.idleGlowColor2} onChange={(v) => patch({ idleGlowColor2: v })} />
                <ColorSwatchInput label="End" value={settings.idleGlowColor3} onChange={(v) => patch({ idleGlowColor3: v })} />
              </div>
            )}

            <SliderRow id="glow-intensity" label="Glow Intensity / Bloom" valueText={`${Math.round(settings.idleGlowIntensity * 100)}%`} min={20} max={160} step={5} value={Math.round(settings.idleGlowIntensity * 100)} onChange={(v) => patch({ idleGlowIntensity: Number((v / 100).toFixed(2)) })} />

            <div className="flex flex-col gap-1.5">
              <div className="text-[12.5px] font-medium">Flow Speed</div>
              <div className="grid grid-cols-4 gap-1 p-1 rounded-xl" style={{ background: 'rgba(0,0,0,0.18)' }}>
                {(['slow', 'normal', 'fast', 'static'] as IdleGlowSpeed[]).map((spd) => (
                  <button
                    key={spd}
                    type="button"
                    onClick={() => patch({ idleGlowSpeed: spd })}
                    className="py-1 rounded-lg text-[11px] font-semibold capitalize cursor-pointer transition-colors"
                    style={{
                      background: settings.idleGlowSpeed === spd ? 'var(--surface-hover)' : 'transparent',
                      color: settings.idleGlowSpeed === spd ? 'var(--text-primary)' : 'var(--text-muted)',
                    }}
                  >
                    {spd}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Custom Quick Actions Launcher Manager */}
        <section>
          <SectionTitle icon={<Plus className="w-3.5 h-3.5" />} title="Custom Quick Actions (.exe / .lnk)" />
          <div
            className="mt-2 p-3.5 rounded-2xl flex flex-col gap-3"
            style={{ background: 'var(--surface-subtle)', border: '1px solid var(--glass-border)' }}
          >
            {/* Existing launchers */}
            {settings.customActions.length > 0 && (
              <div className="flex flex-col gap-1.5">
                {settings.customActions.map((act, idx) => (
                  <div key={act.id} className="flex items-center gap-2 p-2 rounded-xl" style={{ background: 'rgba(0,0,0,0.18)' }}>
                    <span className="text-[16px] w-7 text-center">{act.emoji}</span>
                    <div className="min-w-0 flex-1">
                      <div className="text-[12px] font-semibold truncate">{act.name}</div>
                      <div className="text-[10px] truncate opacity-55">{act.path}</div>
                    </div>
                    <button type="button" title="Move up" onClick={() => moveAction(idx, -1)} className="aero-glass-btn w-6 h-6 rounded-full grid place-items-center cursor-pointer">
                      <ArrowUp className="w-3 h-3" />
                    </button>
                    <button type="button" title="Move down" onClick={() => moveAction(idx, 1)} className="aero-glass-btn w-6 h-6 rounded-full grid place-items-center cursor-pointer">
                      <ArrowDown className="w-3 h-3" />
                    </button>
                    <button type="button" title="Delete" onClick={() => removeAction(act.id)} className="aero-glass-btn w-6 h-6 rounded-full grid place-items-center cursor-pointer text-rose-400">
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {/* Add new launcher */}
            <div className="flex flex-col gap-2">
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={newEmoji}
                  onChange={(e) => setNewEmoji(e.target.value)}
                  maxLength={4}
                  aria-label="Emoji icon"
                  className="w-11 text-center rounded-xl py-1.5 text-[15px] outline-none"
                  style={{ background: 'rgba(0,0,0,0.22)', border: '1px solid var(--glass-border)' }}
                />
                <input
                  type="text"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Shortcut name (e.g. OBS, VS Code)"
                  className="flex-1 rounded-xl px-3 py-1.5 text-[12px] outline-none"
                  style={{ background: 'rgba(0,0,0,0.22)', border: '1px solid var(--glass-border)', color: 'var(--text-primary)' }}
                />
              </div>

              <div className="flex flex-wrap gap-1">
                {EMOJI_PRESETS.map((em) => (
                  <button
                    key={em}
                    type="button"
                    onClick={() => setNewEmoji(em)}
                    className="w-7 h-7 rounded-lg grid place-items-center text-[14px] cursor-pointer transition-transform hover:scale-110"
                    style={{
                      background: newEmoji === em ? 'color-mix(in srgb, var(--aero-accent) 28%, transparent)' : 'rgba(0,0,0,0.16)',
                      border: `1px solid ${newEmoji === em ? 'var(--aero-accent)' : 'transparent'}`,
                    }}
                  >
                    {em}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={newPath}
                  onChange={(e) => setNewPath(e.target.value)}
                  placeholder="Path to .exe or .lnk"
                  className="flex-1 rounded-xl px-3 py-1.5 text-[11.5px] outline-none"
                  style={{ background: 'rgba(0,0,0,0.22)', border: '1px solid var(--glass-border)', color: 'var(--text-primary)' }}
                />
                <button
                  type="button"
                  onClick={async () => {
                    const picked = await api.pickActionFile();
                    if (picked) {
                      setNewPath(picked);
                      if (!newName.trim()) {
                        const base = picked.split(/[/\\]/).pop()?.replace(/\.(exe|lnk)$/i, '') ?? '';
                        setNewName(base);
                      }
                    }
                  }}
                  className="aero-glass-btn px-2.5 py-1.5 rounded-xl text-[11.5px] font-medium flex items-center gap-1 cursor-pointer shrink-0"
                >
                  <FolderOpen className="w-3.5 h-3.5" /> Browse
                </button>
                <button
                  type="button"
                  onClick={addCustomAction}
                  disabled={!newName.trim() || !newPath.trim()}
                  className="aero-glass-btn px-3 py-1.5 rounded-xl text-[11.5px] font-semibold cursor-pointer disabled:opacity-40"
                >
                  Add
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* Smart Browser-Tab Avoidance & Position */}
        <section>
          <SectionTitle icon={<Monitor className="w-3.5 h-3.5" />} title="Tab Avoidance & Position" />
          <div className="mt-2 p-3.5 rounded-2xl flex flex-col gap-3.5" style={{ background: 'var(--surface-subtle)', border: '1px solid var(--glass-border)' }}>
            <div className="flex flex-col gap-1.5">
              <div className="text-[12.5px] font-medium">Idle Pill Mode</div>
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
            </div>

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

            <SliderRow id="offset-slider" label="Top Edge Offset" valueText={`${settings.topOffset}px`} min={0} max={64} value={settings.topOffset} onChange={(v) => patch({ topOffset: v })} />

            <div className="flex flex-col gap-1.5">
              <SliderRow id="hoffset-slider" label="Horizontal Position" valueText={settings.horizontalOffset === 0 ? 'Center' : `${settings.horizontalOffset}px`} min={-550} max={550} step={5} value={settings.horizontalOffset} onChange={(v) => patch({ horizontalOffset: v })} />
              <div className="grid grid-cols-3 gap-1.5">
                {[{ label: 'Left', val: -420 }, { label: 'Center', val: 0 }, { label: 'Right', val: 420 }].map((preset) => (
                  <button key={preset.label} type="button" onClick={() => patch({ horizontalOffset: preset.val })} className="aero-glass-btn py-1 rounded-lg text-[11px] font-semibold cursor-pointer">
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            {monitors.length > 0 && (
              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between text-[12.5px]">
                  <span className="font-medium">Target Monitor</span>
                  <span style={{ color: 'var(--text-muted)' }}>
                    {monitors[settings.monitorIndex]?.width ?? 1920}×{monitors[settings.monitorIndex]?.height ?? 1080}
                  </span>
                </div>
                <select
                  aria-label="Target Monitor"
                  value={settings.monitorIndex}
                  onChange={(e) => patch({ monitorIndex: Number(e.target.value) })}
                  className="w-full rounded-xl px-3 py-2 text-[12.5px] outline-none cursor-pointer"
                  style={{ background: 'rgba(0,0,0,0.2)', color: 'var(--text-primary)', border: '1px solid var(--glass-border)' }}
                >
                  {monitors.map((m) => (
                    <option key={m.index} value={m.index} className="bg-zinc-900 text-white">
                      Display {m.index + 1} — {m.width}×{m.height}{m.isPrimary ? ' (Primary)' : ''}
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
          <div className="mt-2 px-3.5 py-1 rounded-2xl divide-y divide-white/8" style={{ background: 'var(--surface-subtle)', border: '1px solid var(--glass-border)' }}>
            <ToggleSwitch id="tog-aot" label="Always on Top" description="Keep AeroIsland floating above open apps" checked={settings.alwaysOnTop} onChange={(v) => patch({ alwaysOnTop: v })} />
            <ToggleSwitch id="tog-autostart" label="Auto-Start with Windows" description="Start silently to the tray / idle pill at login" checked={settings.autoStart} onChange={(v) => patch({ autoStart: v })} />
            <ToggleSwitch id="tog-clickthrough" label="Click-Through Lock" description="Pass all mouse clicks through the pill itself" checked={settings.clickThrough} onChange={(v) => patch({ clickThrough: v })} />
            <ToggleSwitch id="tog-anim" label="Fluid Animations" description="iOS-style spring physics for morphing states" checked={settings.fluidAnimations} onChange={(v) => patch({ fluidAnimations: v })} />
            <ToggleSwitch id="tog-fs" label="Auto-Hide in Fullscreen" description="Hide smoothly during fullscreen games & videos" checked={settings.autoHideFullscreen} onChange={(v) => patch({ autoHideFullscreen: v })} />
            <ToggleSwitch id="tog-eco" label="Low Power / Eco Mode" description="Pause idle glow & character animations for ~0% GPU" checked={settings.ecoMode} onChange={(v) => patch({ ecoMode: v })} />
            <ToggleSwitch id="tog-hotkey" label="Command Bar Hotkey" description="Open quick actions bar from anywhere" checked={settings.commandHotkeyEnabled} onChange={(v) => patch({ commandHotkeyEnabled: v })} />
            {settings.commandHotkeyEnabled && (
              <div className="py-2.5 flex items-center justify-between gap-2">
                <span className="text-[12px] font-medium">Hotkey Shortcut</span>
                <select
                  aria-label="Command Bar Hotkey"
                  value={settings.commandHotkey || 'Alt+Space'}
                  onChange={(e) => patch({ commandHotkey: e.target.value })}
                  className="rounded-xl px-2.5 py-1.5 text-[12px] outline-none cursor-pointer"
                  style={{ background: 'rgba(0,0,0,0.22)', color: 'var(--text-primary)', border: '1px solid var(--glass-border)' }}
                >
                  <option value="Alt+Space" className="bg-zinc-900 text-white">Alt + Space</option>
                  <option value="Ctrl+Space" className="bg-zinc-900 text-white">Ctrl + Space</option>
                  <option value="Alt+Shift+Space" className="bg-zinc-900 text-white">Alt + Shift + Space</option>
                  <option value="Ctrl+Shift+A" className="bg-zinc-900 text-white">Ctrl + Shift + A</option>
                </select>
              </div>
            )}
            <div className="py-2.5 flex items-center justify-between gap-2">
              <div className="flex flex-col">
                <span className="text-[12px] font-medium">Pinned Media Player</span>
                <span className="text-[10.5px]" style={{ color: 'var(--text-muted)' }}>Prefer one player even when browser videos play</span>
              </div>
              <select
                aria-label="Pinned Media Player"
                value={settings.preferredMediaApp || ''}
                onChange={(e) => patch({ preferredMediaApp: e.target.value })}
                className="rounded-xl px-2.5 py-1.5 text-[12px] outline-none cursor-pointer"
                style={{ background: 'rgba(0,0,0,0.22)', color: 'var(--text-primary)', border: '1px solid var(--glass-border)' }}
              >
                <option value="" className="bg-zinc-900 text-white">Auto (Active)</option>
                <option value="spotify" className="bg-zinc-900 text-white">Spotify</option>
                <option value="vlc" className="bg-zinc-900 text-white">VLC</option>
                <option value="wmplayer" className="bg-zinc-900 text-white">Windows Media Player</option>
                <option value="brave" className="bg-zinc-900 text-white">Brave</option>
                <option value="chrome" className="bg-zinc-900 text-white">Chrome</option>
                <option value="msedge" className="bg-zinc-900 text-white">Edge</option>
              </select>
            </div>
            <ToggleSwitch id="tog-secs" label="Show Seconds in Clock" description="Display live seconds in the clock" checked={settings.showSeconds} onChange={(v) => patch({ showSeconds: v })} />
          </div>
        </section>

        {/* Modules */}
        <section>
          <SectionTitle icon={<Music className="w-3.5 h-3.5" />} title="Modules" />
          <div className="mt-2 px-3.5 py-1 rounded-2xl divide-y divide-white/8" style={{ background: 'var(--surface-subtle)', border: '1px solid var(--glass-border)' }}>
            <ToggleSwitch id="mod-media" label="Now Playing (SMTC) + Adaptive Glow" description="Spotify, VLC & WMP adapt outer glow to album art" checked={settings.modules.media} onChange={(v) => patchModule('media', v)} />
            <ToggleSwitch id="mod-pl" label="Folder-Based Music Playlists" description="Scans subfolders inside Windows Music directory" checked={settings.modules.playlists} onChange={(v) => patchModule('playlists', v)} />
            <ToggleSwitch id="mod-wa" label="WhatsApp Quick Reply" description="Inline chat toast for WhatsApp Desktop notifications" checked={settings.modules.whatsappQuickReply} onChange={(v) => patchModule('whatsappQuickReply', v)} />
            <ToggleSwitch id="mod-vol" label="Volume & Brightness HUD" description="Sleek slider pill when levels change" checked={settings.modules.volumeBrightness} onChange={(v) => patchModule('volumeBrightness', v)} />
            <ToggleSwitch id="mod-bat" label="Battery & Bluetooth Popups" description="Charging ring & headset connect banners" checked={settings.modules.batteryBluetooth} onChange={(v) => patchModule('batteryBluetooth', v)} />
            <ToggleSwitch id="mod-priv" label="Mic & Camera Privacy Dots" description="Glowing orange (Mic) & green (Camera) indicators" checked={settings.modules.privacyDots} onChange={(v) => patchModule('privacyDots', v)} />
            <ToggleSwitch id="mod-stats" label="System Monitor Mini-HUD" description="Live CPU%, RAM%, GPU%, and Network throughput" checked={settings.modules.systemMonitor} onChange={(v) => patchModule('systemMonitor', v)} />
            <ToggleSwitch id="mod-clip" label="Clipboard History & Screenshots" description="Snippets, links, Win+Shift+S captures with masking" checked={settings.modules.clipboard} onChange={(v) => patchModule('clipboard', v)} />
            <ToggleSwitch id="mod-notes" label="Quick Scratchpad" description="Auto-saved Markdown/text sticky note tab" checked={settings.modules.scratchpad} onChange={(v) => patchModule('scratchpad', v)} />
            <ToggleSwitch id="mod-utils" label="Keypad Calculator" description="Compact tactile keypad with keyboard support" checked={settings.modules.utilities} onChange={(v) => patchModule('utilities', v)} />
            <ToggleSwitch id="mod-timer" label="Focus Timer & Pomodoro" description="Countdown ring inside compact & split pill" checked={settings.modules.timer} onChange={(v) => patchModule('timer', v)} />
            <ToggleSwitch id="mod-notif" label="Notifications Mirror" description="Mirror Windows toast notifications with quick reply" checked={settings.modules.notifications} onChange={(v) => patchModule('notifications', v)} />
            <ToggleSwitch id="mod-shelf" label="3-Zone Drop: Share, Shelf & Converter" description="QR sharing, file shelf & local format converter" checked={settings.modules.fileShelf} onChange={(v) => patchModule('fileShelf', v)} />
          </div>
        </section>

        {/* Pomodoro Defaults */}
        <section>
          <SectionTitle icon={<Clock className="w-3.5 h-3.5" />} title="Pomodoro Defaults" />
          <div className="mt-2 p-3.5 rounded-2xl flex flex-col gap-3" style={{ background: 'var(--surface-subtle)', border: '1px solid var(--glass-border)' }}>
            <SliderRow id="pomo-min" label="Focus Session" valueText={`${settings.pomodoroMinutes} min`} min={5} max={90} step={5} value={settings.pomodoroMinutes} onChange={(v) => patch({ pomodoroMinutes: v })} />
            <SliderRow id="break-min" label="Break Duration" valueText={`${settings.breakMinutes} min`} min={1} max={30} step={1} value={settings.breakMinutes} onChange={(v) => patch({ breakMinutes: v })} />
          </div>
        </section>

        {/* Test Popups */}
        <section>
          <SectionTitle icon={<FolderOpen className="w-3.5 h-3.5" />} title="Test Popups on Island" />
          <div className="grid grid-cols-2 gap-2 mt-2">
            <button type="button" onClick={() => sendPreview({ kind: 'volume', level: 64, muted: false })} className="aero-glass-btn rounded-xl py-2 px-3 text-[12px] font-medium flex items-center justify-center gap-2 cursor-pointer">
              <Volume2 className="w-3.5 h-3.5 text-sky-400" /> Volume HUD
            </button>
            <button type="button" onClick={() => sendPreview({ kind: 'battery', battery: { hasBattery: true, percentage: 84, isCharging: true, acPlugged: true, batterySaver: false, remainingSeconds: null } })} className="aero-glass-btn rounded-xl py-2 px-3 text-[12px] font-medium flex items-center justify-center gap-2 cursor-pointer">
              <BatteryCharging className="w-3.5 h-3.5 text-green-400" /> Charging Ring
            </button>
            <button type="button" onClick={() => sendPreview({ kind: 'bluetooth', deviceName: 'AeroPods Max', connected: true })} className="aero-glass-btn rounded-xl py-2 px-3 text-[12px] font-medium flex items-center justify-center gap-2 cursor-pointer">
              <Bluetooth className="w-3.5 h-3.5 text-blue-400" /> Bluetooth Banner
            </button>
            <button type="button" onClick={() => sendPreview({ kind: 'whatsapp', notification: { id: Date.now(), appName: 'WhatsApp', title: 'Alex', body: 'Ready to test AeroIsland v2?', timestamp: Math.floor(Date.now() / 1000), isWhatsapp: true } })} className="aero-glass-btn rounded-xl py-2 px-3 text-[12px] font-medium flex items-center justify-center gap-2 cursor-pointer">
              <MessageCircle className="w-3.5 h-3.5 text-emerald-400" /> WhatsApp Reply
            </button>
            <button type="button" onClick={() => sendPreview({ kind: 'notification', notification: { id: Date.now(), appName: 'Discord', title: 'Aris', body: 'Hey, check out the new AeroIsland build!', timestamp: Math.floor(Date.now() / 1000) - 120, isWhatsapp: false } })} className="aero-glass-btn rounded-xl py-2 px-3 text-[12px] font-medium flex items-center justify-center gap-2 cursor-pointer col-span-2">
              <Bell className="w-3.5 h-3.5 text-indigo-400" /> Toast Mirror
            </button>
          </div>
        </section>

        <footer className="flex items-center justify-between pt-2 pb-1 text-[11.5px]">
          <span style={{ color: 'var(--text-muted)' }}>{updateMsg ?? 'Saved automatically'}</span>
          <button
            type="button"
            onClick={async () => {
              setUpdateMsg('Checking GitHub…');
              const info = await api.checkForUpdates();
              if (info.hasUpdate) {
                setUpdateMsg(`v${info.latestVersion} available! Prompted on pill.`);
              } else {
                setUpdateMsg(`v${info.currentVersion} is up to date.`);
              }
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
  <div className="flex items-center gap-1.5 text-[11.5px] font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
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
      <label htmlFor={id} className="font-medium">{label}</label>
      <span className="tabular-nums font-semibold" style={{ color: 'var(--text-secondary)' }}>{valueText}</span>
    </div>
    <GlassSlider id={id} label={label} min={min} max={max} step={step} value={value} onChange={onChange} />
  </div>
);

const ColorPickerRow: React.FC<{ label: string; value: string; onChange: (v: string) => void }> = ({ label, value, onChange }) => (
  <label className="flex items-center justify-between gap-2 cursor-pointer">
    <span className="text-[12.5px] font-medium">{label}</span>
    <span className="flex items-center gap-2">
      <span className="text-[11px] font-mono uppercase" style={{ color: 'var(--text-secondary)' }}>{value}</span>
      <input type="color" value={value} onChange={(e) => onChange(e.target.value)} className="w-7 h-7 rounded-lg border-0 bg-transparent cursor-pointer" />
    </span>
  </label>
);

const ColorSwatchInput: React.FC<{ label: string; value: string; onChange: (v: string) => void }> = ({ label, value, onChange }) => (
  <label className="flex flex-col items-center gap-1 p-2 rounded-xl cursor-pointer" style={{ background: 'rgba(0,0,0,0.16)', border: '1px solid var(--glass-border)' }}>
    <input type="color" value={value} onChange={(e) => onChange(e.target.value)} className="w-full h-6 rounded-md border-0 bg-transparent cursor-pointer" />
    <span className="text-[10px] font-medium" style={{ color: 'var(--text-muted)' }}>
      {label} · {value.toUpperCase()}
    </span>
  </label>
);
