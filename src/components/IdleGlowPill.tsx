import React, { useMemo } from 'react';
import type { AppSettings, IdleGlowSpeed } from '../types';
import { MiniCreeper, MiniDrDoom, NightSkyMeteors } from './ThemeCharacter';
import {
  MiniCampfire,
  MiniHollowKnight,
  MiniIronMan,
  MiniNaruto,
  MiniPacMan,
  MiniSpiderMan,
} from './ExtraThemeCharacters';

interface IdleGlowPillProps {
  settings: AppSettings;
  adaptiveColors?: [string, string, string] | null;
  width?: number;
  height?: number;
  radius?: number;
  className?: string;
  showLivingContent?: boolean;
  clockText?: string;
  weatherText?: string | null;
  children?: React.ReactNode;
}

const SPEED_DURATION: Record<IdleGlowSpeed, string> = {
  slow: '14s',
  normal: '8.5s',
  fast: '4.2s',
  static: '0s',
};

export function getGlowLinear(
  settings: AppSettings,
  adaptiveColors?: [string, string, string] | null,
): string {
  // Adaptive album-art glow takes precedence ONLY when whitelisted player provides colors
  if (adaptiveColors && adaptiveColors.length === 3) {
    const [a, b, c] = adaptiveColors;
    return `linear-gradient(120deg, ${a}, ${b}, ${c}, ${b}, ${a})`;
  }

  // Theme-signature defaults when user hasn't picked Solid/Custom override
  if (settings.idleGlowMode === 'sunset') {
    if (settings.theme === 'dr-doom') {
      return 'linear-gradient(120deg, #0F5132, #198754, #39D353, #94A3B8, #198754, #0F5132)';
    }
    if (settings.theme === 'night-sky') {
      return 'linear-gradient(120deg, #312E81, #6366F1, #38BDF8, #818CF8, #1E1B4B, #6366F1)';
    }
    if (settings.theme === 'minecraft') {
      return 'linear-gradient(120deg, #15803D, #4ADE80, #22C55E, #38BDF8, #4ADE80, #15803D)';
    }
    if (settings.theme === 'hollow-knight') {
      return 'linear-gradient(120deg, #1E3A8A, #60A5FA, #E2E8F0, #FFFFFF, #93C5FD, #1E3A8A)';
    }
    if (settings.theme === 'pac-man') {
      return 'linear-gradient(120deg, #FACC15, #FDE047, #EF4444, #2563EB, #38BDF8, #FACC15)';
    }
    if (settings.theme === 'campfire') {
      return 'linear-gradient(120deg, #9A3412, #EA580C, #F97316, #FBBF24, #FDE047, #F97316, #9A3412)';
    }
    if (settings.theme === 'spider-man') {
      return 'linear-gradient(120deg, #E11D48, #EF4444, #2563EB, #38BDF8, #EF4444, #E11D48)';
    }
    if (settings.theme === 'iron-man') {
      return 'linear-gradient(120deg, #991B1B, #DC2626, #FACC15, #38BDF8, #FACC15, #DC2626)';
    }
    if (settings.theme === 'naruto') {
      return 'linear-gradient(120deg, #EA580C, #F97316, #FDE047, #38BDF8, #F97316, #EA580C)';
    }
    // GTA 6 Sunset default
    return 'linear-gradient(120deg, #FFBE55, #FF7A33, #FF3E8E, #4B4BFF, #FF3E8E, #FF7A33, #FFBE55)';
  }

  if (settings.idleGlowMode === 'solid') {
    const c = settings.idleGlowSolidColor || '#FF3E8E';
    return `linear-gradient(120deg, ${c}55, ${c}, ${c}cc, ${c}44, ${c}, ${c}55)`;
  }

  const c1 = settings.idleGlowColor1 || '#FFBE55';
  const c2 = settings.idleGlowColor2 || '#FF3E8E';
  const c3 = settings.idleGlowColor3 || '#4B4BFF';
  return `linear-gradient(120deg, ${c1}, ${c2}, ${c3}, ${c2}, ${c1})`;
}

export function getGlowCssVars(
  settings: AppSettings,
  radius = 12,
  adaptiveColors?: [string, string, string] | null,
): React.CSSProperties {
  const linear = getGlowLinear(settings, adaptiveColors);
  const intensity = Math.max(0.2, Math.min(1.6, settings.idleGlowIntensity ?? 1.0));
  const duration = SPEED_DURATION[settings.idleGlowSpeed] ?? '8.5s';

  return {
    '--glow-linear': linear,
    '--glow-duration': duration,
    '--glow-intensity': intensity,
    '--glow-radius': `${radius}px`,
  } as React.CSSProperties;
}

export function getGlowClassName(settings: AppSettings): string {
  if (settings.idleGlowEnabled === false) return 'aero-glow-off';
  if (settings.idleGlowSpeed === 'static') return 'aero-glow-frame aero-glow-static';
  return 'aero-glow-frame';
}

export function getAccentColor(
  settings: AppSettings,
  adaptiveColors?: [string, string, string] | null,
): string {
  if (adaptiveColors && adaptiveColors[1]) return adaptiveColors[1];
  if (settings.idleGlowMode === 'solid') return settings.idleGlowSolidColor || '#FF3E8E';
  if (settings.idleGlowMode === 'custom-gradient') {
    return settings.idleGlowColor2 || settings.idleGlowColor1 || '#FF3E8E';
  }
  if (settings.theme === 'dr-doom') return '#39D353';
  if (settings.theme === 'night-sky') return '#818CF8';
  if (settings.theme === 'minecraft') return '#4ADE80';
  if (settings.theme === 'hollow-knight') return '#93C5FD';
  if (settings.theme === 'pac-man') return '#FACC15';
  if (settings.theme === 'campfire') return '#F97316';
  if (settings.theme === 'spider-man') return '#EF4444';
  if (settings.theme === 'iron-man') return '#38BDF8';
  if (settings.theme === 'naruto') return '#F97316';
  return '#FF3E8E';
}

export const IdleGlowPill: React.FC<IdleGlowPillProps> = ({
  settings,
  adaptiveColors,
  width = 148,
  height = 24,
  radius = 12,
  className = '',
  showLivingContent = false,
  clockText,
  weatherText,
  children,
}) => {
  const glowVars = useMemo(
    () => getGlowCssVars(settings, radius, adaptiveColors),
    [settings, radius, adaptiveColors],
  );
  const glowClass = getGlowClassName(settings);
  const glowOn = settings.idleGlowEnabled !== false;
  const staticMode = settings.idleGlowSpeed === 'static';

  const coreBg =
    settings.theme === 'dr-doom'
      ? '#0d1411'
      : settings.theme === 'night-sky'
        ? '#070B1A'
        : settings.theme === 'minecraft'
          ? '#161a16'
          : settings.theme === 'hollow-knight'
            ? '#0a0f1d'
            : settings.theme === 'pac-man'
              ? '#080c18'
              : settings.theme === 'campfire'
                ? '#140b08'
                : settings.theme === 'spider-man'
                  ? '#0c0a16'
                  : settings.theme === 'iron-man'
                    ? '#14090b'
                    : settings.theme === 'naruto'
                      ? '#120c08'
                      : '#050507';

  return (
    <div
      className={`${glowClass} relative ${className}`}
      style={{
        width,
        height,
        ...glowVars,
      }}
    >
      {/* Single lightweight feathered optical bloom layer (low GPU RAM) */}
      {glowOn && !staticMode && <span className="aero-bloom-layer" aria-hidden="true" />}

      <span className="aero-gta-core relative overflow-hidden" style={{ backgroundColor: coreBg }}>
        {settings.theme === 'night-sky' && <NightSkyMeteors />}

        {showLivingContent && settings.livingIdleMode ? (
          <div className="relative z-10 w-full h-full grid grid-cols-[1fr_auto_1fr] items-center gap-2 px-4">
            {/* Left lane: animated character (or empty spacer to keep time perfectly centered!) */}
            <div className="flex items-center justify-start overflow-hidden h-full">
              {settings.theme === 'dr-doom' && (
                <div className="w-[54px] h-full flex items-center justify-center overflow-hidden">
                  <MiniDrDoom />
                </div>
              )}
              {settings.theme === 'minecraft' && (
                <div className="w-[54px] h-full flex items-center justify-center overflow-hidden">
                  <MiniCreeper roaming />
                </div>
              )}
              {settings.theme === 'hollow-knight' && (
                <div className="w-[54px] h-full flex items-center justify-center overflow-hidden">
                  <MiniHollowKnight />
                </div>
              )}
              {settings.theme === 'pac-man' && (
                <div className="w-[54px] h-full flex items-center justify-center overflow-hidden">
                  <MiniPacMan />
                </div>
              )}
              {settings.theme === 'campfire' && (
                <div className="w-[54px] h-full flex items-center justify-center overflow-hidden">
                  <MiniCampfire />
                </div>
              )}
              {settings.theme === 'spider-man' && (
                <div className="w-[54px] h-full flex items-center justify-center overflow-hidden">
                  <MiniSpiderMan />
                </div>
              )}
              {settings.theme === 'iron-man' && (
                <div className="w-[54px] h-full flex items-center justify-center overflow-hidden">
                  <MiniIronMan />
                </div>
              )}
              {settings.theme === 'naruto' && (
                <div className="w-[54px] h-full flex items-center justify-center overflow-hidden">
                  <MiniNaruto />
                </div>
              )}
            </div>

            {/* Center: larger bold clock matching the mockup (e.g. "7:07" bold + "am" lighter) */}
            {clockText ? (
              (() => {
                const match = clockText.match(/^(.*?)(\s*[apAP][mM])$/);
                return (
                  <span className="flex items-baseline justify-center gap-1 whitespace-nowrap tabular-nums text-white/95">
                    <span className="text-[17px] font-bold tracking-tight leading-none">
                      {match ? match[1] : clockText}
                    </span>
                    {match && (
                      <span className="text-[12.5px] font-normal opacity-80 leading-none">
                        {match[2].trim().toLowerCase()}
                      </span>
                    )}
                  </span>
                );
              })()
            ) : (
              <span />
            )}

            {/* Right: crisp weather badge + privacy dots */}
            <div className="flex items-center justify-end gap-2 min-w-0">
              {settings.showWeather && weatherText && (
                <span className="text-[14px] font-semibold text-white/90 whitespace-nowrap tabular-nums leading-none">
                  {weatherText}
                </span>
              )}
              {children}
            </div>
          </div>
        ) : (
          children
        )}
      </span>
    </div>
  );
};
