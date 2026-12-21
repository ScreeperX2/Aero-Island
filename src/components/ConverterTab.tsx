import React, { useEffect, useState } from 'react';
import { CheckCircle2, FileCog, FolderOpen, GripVertical, RefreshCw, Trash2, X } from 'lucide-react';
import type { ConverterInfo, ConvertResult } from '../types';
import { api, safeListen } from '../lib/tauri';
import { ProgressRing } from './ProgressRing';

interface ConverterTabProps {
  info: ConverterInfo | null;
  onClear: () => void;
  onStartFileDrag?: (path: string, clientX: number, clientY: number) => void;
}

export const ConverterTab: React.FC<ConverterTabProps> = ({ info, onClear, onStartFileDrag }) => {
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [outputs, setOutputs] = useState<ConvertResult[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setError(null);
    setProgress(0);
  }, [info?.filePath]);

  useEffect(() => {
    let unlisten: (() => void) | undefined;
    safeListen<number>('converter-progress', (p) => setProgress(p)).then((fn) => {
      unlisten = fn;
    });
    return () => {
      unlisten?.();
    };
  }, []);

  const handleConvert = async (target: string) => {
    if (!info) return;
    setBusy(true);
    setError(null);
    setProgress(10);
    try {
      const res = await api.convertFile(info.filePath, target);
      setOutputs((prev) => [res, ...prev.filter((item) => item.outputPath !== res.outputPath)]);
      setProgress(100);
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
    }
  };

  if (!info && outputs.length === 0) {
    return (
      <div className="py-6 text-center flex flex-col items-center gap-2 text-[12px]" style={{ color: 'var(--text-muted)' }}>
        <FileCog className="w-7 h-7 opacity-60" />
        <div>
          Drag any video, audio, image, or doc file onto the <strong>right drop zone</strong> to
          convert formats locally.
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2.5">
      {info && (
        <>
          <div
            className="rounded-2xl p-3 flex items-center justify-between gap-2.5"
            style={{ background: 'var(--surface-subtle)', border: '1px solid var(--glass-border)' }}
          >
            <div className="min-w-0 flex-1">
              <div className="text-[12.5px] font-semibold truncate">{info.fileName}</div>
              <div className="text-[10.5px] uppercase" style={{ color: 'var(--text-muted)' }}>
                {info.category} · .{info.currentExt || '?'}
              </div>
            </div>
            {busy ? (
              <ProgressRing value={progress} size={32} thickness={3.5} color="var(--aero-accent)" label="Converting" />
            ) : (
              <button
                type="button"
                onClick={onClear}
                className="aero-glass-btn px-2 py-0.5 rounded-full text-[10.5px] cursor-pointer"
              >
                Clear
              </button>
            )}
          </div>

          {!info.ffmpegAvailable && (info.category === 'video' || info.category === 'audio') && (
            <div className="text-[11px] px-3 py-2 rounded-xl bg-amber-500/15 text-amber-300 border border-amber-400/30">
              FFmpeg is required for audio/video conversion. Run:{' '}
              <code>winget install Gyan.FFmpeg</code>
            </div>
          )}

          {info.targets.length > 0 ? (
            <div className="flex flex-wrap gap-1.5">
              {info.targets.map((ext) => (
                <button
                  key={ext}
                  type="button"
                  disabled={busy}
                  onClick={() => handleConvert(ext)}
                  className="aero-glass-btn px-3 py-1.5 rounded-xl text-[12px] font-semibold uppercase cursor-pointer disabled:opacity-50"
                >
                  {busy ? <RefreshCw className="w-3 h-3 animate-spin inline mr-1" /> : null}→ .{ext}
                </button>
              ))}
            </div>
          ) : (
            <div className="text-[11.5px]" style={{ color: 'var(--text-muted)' }}>
              No supported conversion targets for <code>.{info.currentExt}</code>.
            </div>
          )}
        </>
      )}

      {error && (
        <div className="text-[11px] px-3 py-2 rounded-xl bg-rose-500/15 text-rose-300 border border-rose-400/30 break-words">
          {error}
        </div>
      )}

      {/* Draggable Converted Output Shelf — drag straight into any folder or app! */}
      {outputs.length > 0 && (
        <div
          className="rounded-2xl p-2.5 flex flex-col gap-2"
          style={{ background: 'rgba(16, 185, 129, 0.08)', border: '1px dashed rgba(52, 211, 153, 0.42)' }}
        >
          <div className="flex items-center justify-between gap-2 px-0.5">
            <span className="text-[11px] font-semibold text-emerald-300 flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              Ready to Drag Out ({outputs.length})
            </span>
            {outputs.length > 1 && (
              <button
                type="button"
                onClick={() => setOutputs([])}
                className="text-[10.5px] flex items-center gap-1 opacity-70 hover:opacity-100 cursor-pointer"
              >
                <Trash2 className="w-3 h-3" /> Clear
              </button>
            )}
          </div>

          <div className="flex flex-col gap-1.5 max-h-[126px] overflow-y-auto aero-scroll">
            {outputs.map((item) => (
              <div
                key={item.outputPath}
                onPointerDown={(e) => {
                  if (e.button === 0 && onStartFileDrag) {
                    onStartFileDrag(item.outputPath, e.clientX, e.clientY);
                  }
                }}
                onDoubleClick={() => api.openShelfFile(item.outputPath).catch(() => {})}
                title={`${item.fileName} — Drag out to any folder or app, double-click to open`}
                className="group rounded-xl px-2.5 py-2 flex items-center justify-between gap-2 cursor-grab active:cursor-grabbing transition-colors hover:bg-emerald-500/15"
                style={{ background: 'var(--surface-subtle)', border: '1px solid rgba(52, 211, 153, 0.25)' }}
              >
                <div className="flex items-center gap-2 min-w-0 flex-1">
                  <GripVertical className="w-3.5 h-3.5 text-emerald-400/75 shrink-0" />
                  <div className="min-w-0 flex-1">
                    <div className="text-[11.5px] font-semibold truncate">{item.fileName}</div>
                    <div className="text-[10px] opacity-65">Drag to any folder · Double-click open</div>
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    title="Reveal in Explorer"
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation();
                      api.revealShelfFile(item.outputPath).catch(() => {});
                    }}
                    className="aero-glass-btn w-6.5 h-6.5 rounded-full grid place-items-center cursor-pointer"
                  >
                    <FolderOpen className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    title="Remove from list"
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation();
                      setOutputs((prev) => prev.filter((o) => o.outputPath !== item.outputPath));
                    }}
                    className="aero-glass-btn w-6.5 h-6.5 rounded-full grid place-items-center cursor-pointer opacity-75 hover:opacity-100"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
