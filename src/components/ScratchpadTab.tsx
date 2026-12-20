import React, { useEffect, useRef, useState } from 'react';
import { Check, Copy, Trash2 } from 'lucide-react';
import { api } from '../lib/tauri';

export const ScratchpadTab: React.FC = () => {
  const [content, setContent] = useState('');
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const saveTimerRef = useRef<number | null>(null);

  useEffect(() => {
    api.getScratchpad().then(setContent).catch(() => {});
  }, []);

  const handleChange = (val: string) => {
    setContent(val);
    setSavedAt('Saving…');
    if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    saveTimerRef.current = window.setTimeout(() => {
      api.setScratchpad(val).then(() => setSavedAt('Auto-saved')).catch(() => setSavedAt(null));
    }, 380);
  };

  const handleCopyAll = () => {
    if (!content) return;
    api.copyTextToClipboard(content).catch(() => navigator.clipboard?.writeText(content));
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1200);
  };

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between text-[11px]">
        <span style={{ color: 'var(--text-muted)' }}>
          {savedAt ?? `${content.length} chars · Auto-saves locally`}
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            title="Copy all"
            onClick={handleCopyAll}
            className="aero-glass-btn px-2 py-0.5 rounded-full flex items-center gap-1 cursor-pointer"
          >
            {copied ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
            Copy
          </button>
          <button
            type="button"
            title="Clear scratchpad"
            onClick={() => handleChange('')}
            className="aero-glass-btn px-2 py-0.5 rounded-full flex items-center gap-1 cursor-pointer"
          >
            <Trash2 className="w-3 h-3" /> Clear
          </button>
        </div>
      </div>

      <textarea
        value={content}
        onChange={(e) => handleChange(e.target.value)}
        placeholder="Jot quick notes, links, Markdown, or code snippets…"
        className="w-full h-[145px] resize-none rounded-2xl p-3 text-[12.5px] leading-relaxed outline-none aero-scroll"
        style={{
          background: 'var(--surface-subtle)',
          color: 'var(--text-primary)',
          border: '1px solid var(--glass-border)',
          fontFamily: "'Cascadia Code', 'JetBrains Mono', ui-monospace, monospace",
        }}
      />
    </div>
  );
};
