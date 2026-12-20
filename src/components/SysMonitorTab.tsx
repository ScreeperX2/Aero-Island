import React from 'react';
import { ArrowDown, ArrowUp } from 'lucide-react';
import type { SystemStats } from '../types';
import { ProgressRing } from './ProgressRing';

interface SysMonitorTabProps {
  stats: SystemStats;
}

function formatRate(kbps: number): string {
  if (kbps >= 1024) return `${(kbps / 1024).toFixed(1)} MB/s`;
  return `${kbps.toFixed(0)} KB/s`;
}

export const SysMonitorTab: React.FC<SysMonitorTabProps> = ({ stats }) => {
  return (
    <div className="flex flex-col gap-3 py-1">
      <div className="grid grid-cols-3 gap-2.5">
        <StatRingCard
          label="CPU"
          value={stats.cpuPercent}
          detail={`${Math.round(stats.cpuPercent)}%`}
          color={stats.cpuPercent > 80 ? '#ef4444' : '#38bdf8'}
        />
        <StatRingCard
          label="RAM"
          value={stats.ramPercent}
          detail={`${Math.round(stats.ramPercent)}%`}
          sub={
            stats.ramTotalGb > 0
              ? `${stats.ramUsedGb.toFixed(1)} / ${stats.ramTotalGb.toFixed(0)} GB`
              : undefined
          }
          color={stats.ramPercent > 85 ? '#f59e0b' : '#a78bfa'}
        />
        <StatRingCard
          label="GPU"
          value={stats.gpuPercent}
          detail={`${Math.round(stats.gpuPercent)}%`}
          color={stats.gpuPercent > 80 ? '#fb7185' : '#34d399'}
        />
      </div>

      <div
        className="flex items-center justify-between px-3.5 py-2 rounded-2xl text-[12px]"
        style={{ background: 'var(--surface-subtle)' }}
      >
        <span className="font-medium" style={{ color: 'var(--text-secondary)' }}>
          Network Throughput
        </span>
        <div className="flex items-center gap-3.5 tabular-nums font-semibold">
          <span className="flex items-center gap-1 text-emerald-400">
            <ArrowDown className="w-3.5 h-3.5" />
            {formatRate(stats.netDownKbps)}
          </span>
          <span className="flex items-center gap-1 text-sky-400">
            <ArrowUp className="w-3.5 h-3.5" />
            {formatRate(stats.netUpKbps)}
          </span>
        </div>
      </div>
    </div>
  );
};

const StatRingCard: React.FC<{
  label: string;
  value: number;
  detail: string;
  sub?: string;
  color: string;
}> = ({ label, value, detail, sub, color }) => (
  <div
    className="rounded-2xl p-2.5 flex flex-col items-center gap-1.5"
    style={{ background: 'var(--surface-subtle)' }}
  >
    <ProgressRing value={value} size={52} thickness={5} color={color} label={`${label} usage`}>
      <span className="text-[11.5px] font-bold tabular-nums">{detail}</span>
    </ProgressRing>
    <div className="text-center leading-tight">
      <div className="text-[11.5px] font-semibold">{label}</div>
      {sub && (
        <div className="text-[9.5px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
          {sub}
        </div>
      )}
    </div>
  </div>
);
