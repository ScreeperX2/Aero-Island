import React, { useCallback, useEffect, useState } from 'react';
import { Check, Copy, Delete } from 'lucide-react';
import { evaluateQuickMath } from '../lib/math';
import { api } from '../lib/tauri';

const KEYS = [
  ['C', '%', '⌫', '/'],
  ['7', '8', '9', '*'],
  ['4', '5', '6', '-'],
  ['1', '2', '3', '+'],
  ['0', '.', '='],
];

export const KeypadCalculator: React.FC = () => {
  const [expr, setExpr] = useState('');
  const [result, setResult] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const pressKey = useCallback((key: string) => {
    if (key === 'C') {
      setExpr('');
      setResult(null);
      return;
    }
    if (key === '⌫') {
      setExpr((prev) => {
        const next = prev.slice(0, -1);
        setResult(evaluateQuickMath(next));
        return next;
      });
      return;
    }
    if (key === '=') {
      setExpr((prev) => {
        const evaluated = evaluateQuickMath(prev);
        if (evaluated !== null) {
          const clean = evaluated.replace(/,/g, '');
          setResult(evaluated);
          return clean;
        }
        return prev;
      });
      return;
    }
    if (key === '%') {
      setExpr((prev) => {
        const next = `${prev}/100`;
        const evaluated = evaluateQuickMath(next);
        if (evaluated !== null) {
          setResult(evaluated);
          return evaluated.replace(/,/g, '');
        }
        return prev;
      });
      return;
    }
    setExpr((prev) => {
      const next = prev + key;
      setResult(evaluateQuickMath(next));
      return next;
    });
  }, []);

  // Direct keyboard support while calculator tab is open
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (/^[0-9+\-*/.]$/.test(e.key)) {
        e.preventDefault();
        pressKey(e.key);
      } else if (e.key === 'Enter' || e.key === '=') {
        e.preventDefault();
        pressKey('=');
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        pressKey('⌫');
      } else if (e.key === 'Escape') {
        pressKey('C');
      } else if (e.key === '%') {
        e.preventDefault();
        pressKey('%');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [pressKey]);

  const copyResult = () => {
    const toCopy = result ?? expr;
    if (!toCopy) return;
    api.copyTextToClipboard(toCopy).catch(() => navigator.clipboard?.writeText(toCopy));
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1200);
  };

  return (
    <div className="flex flex-col gap-2">
      {/* Compact Readout */}
      <div
        className="rounded-2xl px-3.5 py-2 flex items-center justify-between gap-2"
        style={{ background: 'var(--surface-subtle)', border: '1px solid var(--glass-border)' }}
      >
        <div className="min-w-0 flex-1 text-right">
          <div className="text-[11px] truncate opacity-60 tabular-nums min-h-[14px]">
            {expr || 'Type or tap keys'}
          </div>
          <div className="text-[20px] font-bold tabular-nums leading-tight truncate">
            {result ?? (expr || '0')}
          </div>
        </div>
        <button
          type="button"
          title="Copy result"
          onClick={copyResult}
          className="aero-glass-btn w-7.5 h-7.5 rounded-full grid place-items-center shrink-0 cursor-pointer"
        >
          {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
        </button>
      </div>

      {/* Tactile Glass Keypad */}
      <div className="flex flex-col gap-1.5">
        {KEYS.map((row, ri) => (
          <div key={ri} className="grid grid-cols-4 gap-1.5">
            {row.map((key) => {
              const isOp = ['/', '*', '-', '+'].includes(key);
              const isEq = key === '=';
              const isUtil = ['C', '%', '⌫'].includes(key);
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => pressKey(key)}
                  className={`aero-glass-btn h-8.5 rounded-xl text-[13.5px] font-semibold grid place-items-center cursor-pointer tabular-nums ${
                    key === '0' ? 'col-span-2' : ''
                  }`}
                  style={
                    isEq
                      ? {
                          background: 'var(--aero-accent)',
                          color: '#ffffff',
                          borderColor: 'transparent',
                        }
                      : isOp
                        ? { color: 'var(--aero-accent)' }
                        : isUtil
                          ? { opacity: 0.85 }
                          : undefined
                  }
                >
                  {key === '⌫' ? <Delete className="w-4 h-4" /> : key === '*' ? '×' : key === '/' ? '÷' : key}
                </button>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
};
