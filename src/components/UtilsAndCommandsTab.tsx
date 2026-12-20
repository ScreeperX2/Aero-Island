import React, { useMemo, useState } from 'react';
import {
  Calculator,
  Camera,
  Check,
  Copy,
  Lock,
  Mic,
  MicOff,
  Moon,
  Palette,
  Pin,
  PinOff,
  Pipette,
  SunMoon,
} from 'lucide-react';
import { evaluateQuickMath } from '../lib/math';
import { api } from '../lib/tauri';
import type { AppSettings, PickedColor, ThemeId } from '../types';

interface UtilsTabProps {
  lastColor: PickedColor | null;
  onStartEyedropper: () => void;
}

export const UtilsTab: React.FC<UtilsTabProps> = ({ lastColor, onStartEyedropper }) => {
  const [expr, setExpr] = useState('');
  const [copiedMath, setCopiedMath] = useState(false);
  const [copiedHex, setCopiedHex] = useState(false);
  const result = useMemo(() => evaluateQuickMath(expr), [expr]);

  return (
    <div className="flex flex-col gap-3 py-0.5">
      {/* Quick Math Bar */}
      <div
        className="rounded-2xl p-3 flex flex-col gap-2"
        style={{ background: 'var(--surface-subtle)', border: '1px solid var(--glass-border)' }}
      >
        <div className="flex items-center gap-1.5 text-[11.5px] font-semibold" style={{ color: 'var(--text-secondary)' }}>
          <Calculator className="w-3.5 h-3.5 text-sky-400" />
          Quick Calculator
        </div>
        <div className="flex items-center gap-2">
          <input
            type="text"
            value={expr}
            onChange={(e) => setExpr(e.target.value)}
            placeholder="e.g. 18% of 4500 or 128*16"
            className="flex-1 bg-transparent text-[13px] outline-none placeholder:opacity-50"
            style={{ color: 'var(--text-primary)' }}
          />
          {result && (
            <button
              type="button"
              onClick={() => {
                api.copyTextToClipboard(result).catch(() => navigator.clipboard?.writeText(result));
                setCopiedMath(true);
                window.setTimeout(() => setCopiedMath(false), 1200);
              }}
              className="aero-glass-btn px-2.5 py-1 rounded-full text-[12.5px] font-bold tabular-nums flex items-center gap-1.5 cursor-pointer"
            >
              <span>= {result}</span>
              {copiedMath ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3 opacity-60" />}
            </button>
          )}
        </div>
      </div>

      {/* Screen Eyedropper */}
      <div
        className="rounded-2xl p-3 flex items-center justify-between gap-3"
        style={{ background: 'var(--surface-subtle)', border: '1px solid var(--glass-border)' }}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          {lastColor ? (
            <span
              className="w-8 h-8 rounded-xl shadow-inner shrink-0 border border-white/25"
              style={{ backgroundColor: lastColor.hex }}
            />
          ) : (
            <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-rose-500 via-amber-400 to-sky-500 grid place-items-center shrink-0">
              <Pipette className="w-4 h-4 text-white" />
            </div>
          )}
          <div className="min-w-0">
            <div className="text-[12.5px] font-semibold">Screen Eyedropper</div>
            <div className="text-[11px] truncate" style={{ color: 'var(--text-muted)' }}>
              {lastColor
                ? `${lastColor.hex} · rgb(${lastColor.r}, ${lastColor.g}, ${lastColor.b})`
                : 'Click anywhere on screen to copy HEX'}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {lastColor && (
            <button
              type="button"
              onClick={() => {
                api.copyTextToClipboard(lastColor.hex).catch(() => {});
                setCopiedHex(true);
                window.setTimeout(() => setCopiedHex(false), 1200);
              }}
              className="aero-glass-btn w-7.5 h-7.5 rounded-full grid place-items-center cursor-pointer"
              title="Copy HEX"
            >
              {copiedHex ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
            </button>
          )}
          <button
            type="button"
            onClick={onStartEyedropper}
            className="aero-glass-btn px-3 py-1.5 rounded-full text-[12px] font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <Pipette className="w-3.5 h-3.5 text-pink-400" /> Pick
          </button>
        </div>
      </div>
    </div>
  );
};

interface CommandBarTabProps {
  settings: AppSettings;
  micMuted: boolean;
  dimmerActive: boolean;
  onToggleMic: () => void;
  onToggleDimmer: () => void;
  onUpdateSettings: (next: AppSettings) => void;
  onClose: () => void;
}

const THEME_CYCLE: ThemeId[] = ['liquid-glass', 'frosted-white', 'obsidian-black'];

export const CommandBarTab: React.FC<CommandBarTabProps> = ({
  settings,
  micMuted,
  dimmerActive,
  onToggleMic,
  onToggleDimmer,
  onUpdateSettings,
  onClose,
}) => {
  const cycleTheme = () => {
    const idx = THEME_CYCLE.indexOf(settings.theme);
    const next = THEME_CYCLE[(idx + 1) % THEME_CYCLE.length];
    onUpdateSettings({ ...settings, theme: next });
  };

  return (
    <div className="grid grid-cols-3 gap-2 py-0.5">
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
        sub={settings.theme === 'liquid-glass' ? 'Glass' : settings.theme === 'frosted-white' ? 'White' : 'OLED'}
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
