import React from 'react';

interface ProgressRingProps {
  value: number; // 0..100
  size?: number;
  thickness?: number;
  color?: string;
  trackColor?: string;
  glowColor?: string;
  label?: string;
  children?: React.ReactNode;
}

export const ProgressRing: React.FC<ProgressRingProps> = ({
  value,
  size = 28,
  thickness = 3.5,
  color = 'var(--accent-blue)',
  trackColor = 'var(--ring-track)',
  glowColor,
  label = 'Progress',
  children,
}) => {
  const clamped = Math.max(0, Math.min(100, value));
  return (
    <div
      className="progress-ring-wrapper"
      style={{
        width: size,
        height: size,
        filter: glowColor ? `drop-shadow(0 0 8px ${glowColor})` : undefined,
      }}
    >
      <progress
        className="progress-ring"
        value={clamped}
        max={100}
        aria-label={label}
        aria-valuetext={`${Math.round(clamped)}%`}
        style={
          {
            '--size': `${size}px`,
            '--thickness': `${thickness}px`,
            '--fill-color': color,
            '--track-color': trackColor,
            '--value': clamped,
          } as React.CSSProperties
        }
      />
      {children ? (
        <div className="progress-ring-content" aria-hidden="true">
          {children}
        </div>
      ) : null}
    </div>
  );
};
