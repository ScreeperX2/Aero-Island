import React from 'react';

interface ToggleSwitchProps {
  id?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  description?: string;
}

export const ToggleSwitch: React.FC<ToggleSwitchProps> = ({
  id,
  checked,
  onChange,
  label,
  description,
}) => {
  return (
    <label
      htmlFor={id}
      className="flex items-center justify-between gap-3 py-2 cursor-pointer group"
    >
      <div className="min-w-0">
        <div
          className="text-[13px] font-medium leading-tight"
          style={{ color: 'var(--text-primary)' }}
        >
          {label}
        </div>
        {description ? (
          <div
            className="text-[11px] leading-snug mt-0.5"
            style={{ color: 'var(--text-muted)' }}
          >
            {description}
          </div>
        ) : null}
      </div>

      <span className="relative inline-flex items-center shrink-0">
        <input
          id={id}
          type="checkbox"
          role="switch"
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
          className="peer sr-only"
        />
        <span
          className="w-[42px] h-[24px] rounded-full transition-colors duration-200 border peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[#3b82f6]"
          style={{
            backgroundColor: checked ? '#3b82f6' : 'rgba(148, 163, 184, 0.25)',
            borderColor: checked ? 'rgba(96, 165, 250, 0.65)' : 'var(--glass-border)',
            boxShadow: checked ? '0 0 12px rgba(59, 130, 246, 0.42)' : 'inset 0 1px 2px rgba(0,0,0,0.2)',
          }}
        />
        <span
          className="pointer-events-none absolute left-[3px] w-[18px] h-[18px] rounded-full bg-white shadow-md transition-transform duration-200 ease-out"
          style={{
            transform: checked ? 'translateX(18px)' : 'translateX(0px)',
          }}
        />
      </span>
    </label>
  );
};
