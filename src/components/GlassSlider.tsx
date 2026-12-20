import React from 'react';

interface GlassSliderProps {
  id?: string;
  value: number;
  min?: number;
  max?: number;
  step?: number;
  label: string;
  fillColor?: string;
  trackColor?: string;
  thumbColor?: string;
  onChange: (value: number) => void;
  onCommit?: (value: number) => void;
  className?: string;
}

export const GlassSlider: React.FC<GlassSliderProps> = ({
  id,
  value,
  min = 0,
  max = 100,
  step = 1,
  label,
  fillColor,
  trackColor,
  thumbColor,
  onChange,
  onCommit,
  className = '',
}) => {
  const pct = max > min ? ((value - min) / (max - min)) * 100 : 0;

  return (
    <input
      id={id}
      type="range"
      min={min}
      max={max}
      step={step}
      value={value}
      aria-label={label}
      aria-valuetext={`${Math.round(value)}`}
      className={`aero-slider ${className}`}
      style={
        {
          '--slider-progress': `${Math.max(0, Math.min(100, pct))}%`,
          ...(fillColor ? { '--slider-fill-color': fillColor } : {}),
          ...(trackColor ? { '--slider-track-color': trackColor } : {}),
          ...(thumbColor ? { '--slider-thumb-color': thumbColor } : {}),
        } as React.CSSProperties
      }
      onChange={(e) => onChange(Number(e.target.value))}
      onPointerUp={(e) => onCommit?.(Number((e.target as HTMLInputElement).value))}
      onKeyUp={(e) => onCommit?.(Number((e.target as HTMLInputElement).value))}
    />
  );
};
