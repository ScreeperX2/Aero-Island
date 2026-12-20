import React, { useMemo } from 'react';
import type { AppSettings, IdleGlowSpeed } from '../types';

interface IdleGlowPillProps {
  settings: AppSettings;
  width?: number;
  height?: number;
  radius?: number;
  className?: string;
  children?: React.ReactNode;
}

const SPEED_DURATION: Record<IdleGlowSpeed, string> = {
  slow: '14s',
  normal: '8.5s',
  fast: '4.2s',
  static: '0s',
};

export function getGlowCssVars(settings: AppSettings, radius = 12): React.CSSProperties {
  let linear: string;
  switch (settings.idleGlowMode) {
    case 'solid': {
      const c = settings.idleGlowSolidColor || '#FF3E8E';
      linear = `linear-gradient(120deg, ${c}55, ${c}, ${c}cc, ${c}44, ${c}, ${c}55)`;
      break;
    }
    case 'custom-gradient': {
      const c1 = settings.idleGlowColor1 || '#FFBE55';
      const c2 = settings.idleGlowColor2 || '#FF3E8E';
      const c3 = settings.idleGlowColor3 || '#4B4BFF';
      linear = `linear-gradient(120deg, ${c1}, ${c2}, ${c3}, ${c2}, ${c1})`;
      break;
    }
    case 'sunset':
    default:
      // GTA 6 Sunset flow: Warm Gold -> Sunset Orange -> Neon Pink -> Electric Blue
      linear =
        'linear-gradient(120deg, #FFBE55, #FF7A33, #FF3E8E, #4B4BFF, #FF3E8E, #FF7A33, #FFBE55)';
      break;
  }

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

export const IdleGlowPill: React.FC<IdleGlowPillProps> = ({
  settings,
  width = 148,
  height = 24,
  radius = 10,
  className = '',
  children,
}) => {
  const glowVars = useMemo(() => getGlowCssVars(settings, radius), [settings, radius]);
  const glowClass = getGlowClassName(settings);

  return (
    <div
      className={`${glowClass} ${className}`}
      style={{
        width,
        height,
        ...glowVars,
      }}
    >
      <span className="aero-gta-core">{children}</span>
    </div>
  );
};
