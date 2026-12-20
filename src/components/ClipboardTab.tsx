import React, { useState } from 'react';
import {
  Check,
  Copy,
  Eye,
  EyeOff,
  Image as ImageIcon,
  Link2,
  Pin,
  Trash2,
  X,
} from 'lucide-react';
import type { ClipboardEntry } from '../types';
import { api } from '../lib/tauri';

interface ClipboardTabProps {
  entries: ClipboardEntry[];
  onChange: (next: ClipboardEntry[]) => void;
}

export const ClipboardTab: React.FC<ClipboardTabProps> = ({ entries, onChange }) => {
  const [revealedIds, setRevealedIds] = useState<Set<string>>(new Set());
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const handleCopy = (entry: ClipboardEntry) => {
    if (!entry.text) return;
    api.copyTextToClipboard(entry.text).catch(() => {
      navigator.clipboard?.writeText(entry.text || '').catch(() => {});
    });
    setCopiedId(entry.id);
    window.setTimeout(() => setCopiedId(null), 1300);
  };

  const toggleReveal = (id: string) => {
    setRevealedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between">
        <span className="text-[11.5px] font-semibold" style={{ color: 'var(--text-secondary)' }}>
          Clipboard & Screenshots ({entries.length})
        </span>
        {entries.some((e) => !e.pinned) && (
          <button
            type="button"
            onClick={() => api.clearClipboardHistory().then(onChange).catch(() => {})}
            className="text-[11px] flex items-center gap-1 opacity-70 hover:opacity-100 cursor-pointer"
          >
            <Trash2 className="w-3 h-3" /> Clear unpinned
          </button>
        )}
      </div>

      {entries.length === 0 ? (
        <div className="py-6 text-center text-[12px]" style={{ color: 'var(--text-muted)' }}>
          Copy any text, link, or take a <kbd className="px-1 py-0.5 rounded bg-white/10">Win+Shift+S</kbd>{' '}
          screenshot — it appears here automatically.
        </div>
      ) : (
        <div className="flex flex-col gap-1.5 max-h-[195px] overflow-y-auto aero-scroll pr-0.5">
          {entries.map((entry) => {
            const masked = entry.sensitive && !revealedIds.has(entry.id);
            return (
              <div
                key={entry.id}
                className="group flex items-center gap-2.5 p-2 rounded-xl transition-colors"
                style={{
                  background: entry.pinned ? 'rgba(59, 130, 246, 0.14)' : 'var(--surface-subtle)',
                  border: `1px solid ${entry.pinned ? 'rgba(96, 165, 250, 0.35)' : 'transparent'}`,
                }}
              >
                {entry.kind === 'image' && entry.imageDataUrl ? (
                  <img
                    src={entry.imageDataUrl}
                    alt="Copied screenshot"
                    className="w-14 h-9 rounded-lg object-cover shrink-0 border border-white/10"
                  />
                ) : (
                  <div className="w-7 h-7 rounded-lg bg-white/8 grid place-items-center shrink-0">
                    {entry.kind === 'link' ? (
                      <Link2 className="w-3.5 h-3.5 text-sky-400" />
                    ) : entry.kind === 'image' ? (
                      <ImageIcon className="w-3.5 h-3.5 text-emerald-400" />
                    ) : (
                      <Copy className="w-3.5 h-3.5 opacity-70" />
                    )}
                  </div>
                )}

                <div className="min-w-0 flex-1">
                  <div
                    className="text-[12px] truncate font-medium"
                    style={{
                      color: entry.sensitive ? '#fbbf24' : 'var(--text-primary)',
                      fontFamily: masked ? 'monospace' : undefined,
                    }}
                  >
                    {masked
                      ? '•••••••••••• (sensitive)'
                      : entry.text || 'Screenshot / Image'}
                  </div>
                  <div className="text-[10px] flex items-center gap-1.5" style={{ color: 'var(--text-muted)' }}>
                    <span className="uppercase">{entry.kind}</span>
                    {entry.sensitive && <span>· Masked</span>}
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  {entry.sensitive && (
                    <button
                      type="button"
                      title={masked ? 'Reveal' : 'Hide'}
                      onClick={() => toggleReveal(entry.id)}
                      className="aero-glass-btn w-6 h-6 rounded-full grid place-items-center cursor-pointer"
                    >
                      {masked ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                    </button>
                  )}
                  {entry.text && entry.kind !== 'image' && (
                    <button
                      type="button"
                      title="Copy"
                      onClick={() => handleCopy(entry)}
                      className="aero-glass-btn w-6 h-6 rounded-full grid place-items-center cursor-pointer"
                    >
                      {copiedId === entry.id ? (
                        <Check className="w-3 h-3 text-emerald-400" />
                      ) : (
                        <Copy className="w-3 h-3" />
                      )}
                    </button>
                  )}
                  <button
                    type="button"
                    title={entry.pinned ? 'Unpin' : 'Pin'}
                    onClick={() => api.toggleClipboardPin(entry.id).then(onChange).catch(() => {})}
                    className="aero-glass-btn w-6 h-6 rounded-full grid place-items-center cursor-pointer"
                    style={{ color: entry.pinned ? '#60a5fa' : undefined }}
                  >
                    <Pin className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    title="Delete"
                    onClick={() => api.deleteClipboardEntry(entry.id).then(onChange).catch(() => {})}
                    className="aero-glass-btn w-6 h-6 rounded-full grid place-items-center cursor-pointer opacity-70 hover:opacity-100"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
