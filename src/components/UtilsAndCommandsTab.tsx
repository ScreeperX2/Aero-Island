import React, { useState } from 'react';
import {
  Camera,
  Lock,
  Mic,
  MicOff,
  Moon,
  Palette,
  Pin,
  PinOff,
  SunMoon,
} from 'lucide-react';
import { api } from '../lib/tauri';
import type { AppSettings, ThemeId } from '../types';

interface CommandBarTabProps {
  settings: AppSettings;
  micMuted: boolean;
  dimmerActive: boolean;
  onToggleMic: () => void;
  onToggleDimmer: () => void;
  onUpdateSettings: (next: AppSettings) => void;
  onClose: () => void;
}

const THEME_CYCLE: ThemeId[] = [
  'liquid-glass',
  'frosted-white',
  'obsidian-black',
  'dr-doom',
  'night-sky',
  'minecraft',
  'hollow-knight',
  'pac-man',
  'campfire',
  'spider-man',
  'iron-man',
  'naruto',
];

const THEME_SHORT: Record<ThemeId, string> = {
  'liquid-glass': 'Glass',
  'frosted-white': 'White',
  'obsidian-black': 'OLED',
  'dr-doom': 'Doom',
  'night-sky': 'Night',
  minecraft: 'Craft',
  'hollow-knight': 'Knight',
  'pac-man': 'Pac-Man',
  campfire: 'Fire',
  'spider-man': 'Spidey',
  'iron-man': 'IronMan',
  naruto: 'Naruto',
};

export const CommandBarTab: React.FC<CommandBarTabProps> = ({
  settings,
  micMuted,
  dimmerActive,
  onToggleMic,
  onToggleDimmer,
  onUpdateSettings,
  onClose,
}) => {
  const [launchError, setLaunchError] = useState<string | null>(null);

  const cycleTheme = () => {
    const idx = THEME_CYCLE.indexOf(settings.theme);
    const next = THEME_CYCLE[(idx + 1) % THEME_CYCLE.length];
    onUpdateSettings({ ...settings, theme: next });
  };

  const handleLaunch = (path: string) => {
    setLaunchError(null);
    api
      .launchCustomAction(path)
      .then(() => onClose())
      .catch((e) => setLaunchError(String(e)));
  };

  return (
    <div className="flex flex-col gap-2 py-0.5">
      {/* User Custom Emoji Quick Launchers (.exe / .lnk) */}
      {settings.customActions.length > 0 && (
        <div className="flex flex-wrap gap-1.5 pb-1">
          {settings.customActions.map((act) => (
            <button
              key={act.id}
              type="button"
              onClick={() => handleLaunch(act.path)}
              title={act.path}
              className="aero-glass-btn px-2.5 py-1.5 rounded-xl flex items-center gap-1.5 text-[11.5px] font-semibold cursor-pointer"
            >
              <span className="text-[14px] leading-none">{act.emoji || '⚡'}</span>
              <span className="max-w-[90px] truncate">{act.name}</span>
            </button>
          ))}
        </div>
      )}

      {launchError && (
        <div className="text-[10.5px] px-2.5 py-1.5 rounded-lg bg-rose-500/15 text-rose-300 border border-rose-400/30 truncate">
          {launchError}
        </div>
      )}

      <div className="grid grid-cols-3 gap-2">
        <CmdTile
          icon={micMuted ? <MicOff className="w-4 h-4 text-rose-400" /> : <Mic className="w-4 h-4 text-emerald-400" />}
          label={micMuted ? 'Unmute Mic' : 'Mute Mic'}
          active={micMuted}
          onClick={onToggleMic}
        />
        <CmdTile
          icon={<Camera className="w-4 h-4 text-sky-400" />}
          label="Snip Screen"
          onClick={() => {
            onClose();
            api.triggerSnip().catch(() => {});
          }}
        />
        <CmdTile
          icon={<Palette className="w-4 h-4 text-violet-400" />}
          label="Next Theme"
          sub={THEME_SHORT[settings.theme]}
          onClick={cycleTheme}
        />
        <CmdTile
          icon={<SunMoon className="w-4 h-4 text-amber-300" />}
          label={dimmerActive ? 'Dimmer On' : 'Dim Screen'}
          active={dimmerActive}
          onClick={onToggleDimmer}
        />
        <CmdTile
          icon={settings.alwaysOnTop ? <Pin className="w-4 h-4 text-blue-400" /> : <PinOff className="w-4 h-4" />}
          label={settings.alwaysOnTop ? 'Unpin' : 'Pin Top'}
          active={settings.alwaysOnTop}
          onClick={() => onUpdateSettings({ ...settings, alwaysOnTop: !settings.alwaysOnTop })}
        />
        <CmdTile
          icon={<Lock className="w-4 h-4 text-rose-300" />}
          label="Lock PC"
          onClick={() => {
            onClose();
            api.lockPc().catch(() => {});
          }}
        />
        <CmdTile
          icon={<Moon className="w-4 h-4 text-indigo-300" />}
          label="Sleep"
          onClick={() => {
            onClose();
            api.sleepPc().catch(() => {});
          }}
          className="col-span-3 py-2 flex-row"
        />
      </div>
    </div>
  );
};

const CmdTile: React.FC<{
  icon: React.ReactNode;
  label: string;
  sub?: string;
  active?: boolean;
  onClick: () => void;
  className?: string;
}> = ({ icon, label, sub, active, onClick, className = '' }) => (
  <button
    type="button"
    onClick={onClick}
    className={`aero-glass-btn rounded-2xl p-2.5 flex flex-col items-center justify-center gap-1.5 cursor-pointer text-[11.5px] font-semibold ${className}`}
    style={
      active
        ? {
            borderColor: 'color-mix(in srgb, var(--aero-accent) 78%, transparent)',
            background: 'color-mix(in srgb, var(--aero-accent) 22%, var(--surface-subtle))',
            boxShadow: '0 0 12px color-mix(in srgb, var(--aero-accent) 30%, transparent)',
          }
        : undefined
    }
  >
    {icon}
    <span>{label}</span>
    {sub && (
      <span className="text-[9.5px] font-normal -mt-1" style={{ color: 'var(--text-muted)' }}>
        {sub}
      </span>
    )}
  </button>
);
