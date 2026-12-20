import React from 'react';

interface WaveformProps {
  playing: boolean;
  compact?: boolean;
  barCount?: number;
  gradient?: boolean;
  className?: string;
}

const COMPACT_HEIGHTS = [0.42, 0.85, 1.0, 0.68, 0.45, 0.9, 0.58, 0.36];
const SPECTRUM_HEIGHTS = [
  0.25, 0.38, 0.62, 0.48, 0.85, 0.95, 0.72, 1.0, 0.64, 0.82,
  0.54, 0.92, 0.76, 0.6, 0.88, 0.44, 0.74, 0.56, 0.9, 0.66,
  0.42, 0.78, 0.5, 0.34,
];

function barColor(index: number, total: number, gradient: boolean): string {
  if (!gradient) return 'currentColor';
  const t = index / Math.max(1, total - 1);
  if (t < 0.33) {
    // Soft blue -> purple
    return `color-mix(in srgb, #60a5fa ${Math.round((1 - t * 3) * 100)}%, #c084fc)`;
  }
  if (t < 0.66) {
    // Purple -> coral/pink
    const u = (t - 0.33) / 0.33;
    return `color-mix(in srgb, #c084fc ${Math.round((1 - u) * 100)}%, #fb7185)`;
  }
  // Pink -> cyan
  const u = (t - 0.66) / 0.34;
  return `color-mix(in srgb, #fb7185 ${Math.round((1 - u) * 100)}%, #38bdf8)`;
}

export const Waveform: React.FC<WaveformProps> = ({
  playing,
  compact = false,
  barCount,
  gradient = false,
  className = '',
}) => {
  const heights = compact ? COMPACT_HEIGHTS : SPECTRUM_HEIGHTS;
  const count = barCount ?? heights.length;
  const maxPx = compact ? 16 : 36;
  const barWidth = compact ? 2.5 : 3;

  return (
    <div
      className={`flex items-center justify-center ${compact ? 'gap-[2px]' : 'gap-[3px]'} ${className}`}
      style={{ height: maxPx }}
      aria-hidden="true"
    >
      {Array.from({ length: count }).map((_, i) => {
        const base = heights[i % heights.length];
        const delay = `${((i * 0.13) % 1.1).toFixed(2)}s`;
        const duration = `${(0.85 + ((i * 0.19) % 0.6)).toFixed(2)}s`;
        return (
          <span
            key={i}
            className={`rounded-full aero-wave-bar ${playing ? '' : 'aero-wave-paused'}`}
            style={{
              width: barWidth,
              height: Math.max(4, Math.round(maxPx * base)),
              backgroundColor: barColor(i, count, gradient),
              opacity: playing ? 0.94 : 0.45,
              animationDelay: delay,
              animationDuration: duration,
            }}
          />
        );
      })}
    </div>
  );
};
