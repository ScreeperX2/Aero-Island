import React, { useEffect, useMemo, useState } from 'react';
import type { MediaState } from '../types';
import { safeListen } from '../lib/tauri';

interface AudioVisualizerProps {
  playing: boolean;
  mode: 'visualizer' | 'lyrics';
  media: MediaState;
}

interface LyricLine {
  timeMs: number;
  text: string;
}

function parseLrc(lrc: string): LyricLine[] {
  const out: LyricLine[] = [];
  for (const line of lrc.split(/\r?\n/)) {
    const m = line.match(/^\[(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?\]\s*(.*)$/);
    if (!m) continue;
    const min = parseInt(m[1], 10);
    const sec = parseInt(m[2], 10);
    const ms = m[3] ? parseInt(m[3].padEnd(3, '0').slice(0, 3), 10) : 0;
    const text = m[4].trim();
    if (text) out.push({ timeMs: min * 60000 + sec * 1000 + ms, text });
  }
  return out;
}

export const AudioVisualizer: React.FC<AudioVisualizerProps> = ({
  playing,
  mode,
  media,
}) => {
  const [peak, setPeak] = useState(0);
  const [lyrics, setLyrics] = useState<LyricLine[]>([]);
  const [plainLyrics, setPlainLyrics] = useState<string | null>(null);
  const [lyricsStatus, setLyricsStatus] = useState<'idle' | 'loading' | 'none'>('idle');
  const [tick, setTick] = useState(0);

  // Listen for live audio peak locally so DynamicIsland doesn't re-render on every frame
  useEffect(() => {
    if (mode !== 'visualizer') return;
    let unlisten: (() => void) | undefined;
    safeListen<number>('audio-peak', (p) => {
      setPeak(p);
    }).then((fn) => {
      unlisten = fn;
    });
    return () => {
      unlisten?.();
    };
  }, [mode]);

  // Smooth phase tick for organic multi-band spectrum motion
  useEffect(() => {
    if (mode !== 'visualizer' || !playing) return;
    const id = window.setInterval(() => setTick((t) => t + 1), 85);
    return () => window.clearInterval(id);
  }, [mode, playing]);

  // Fetch synced lyrics from LRCLIB when Lyrics mode is opened
  useEffect(() => {
    if (mode !== 'lyrics' || !media.available || !media.title) return;
    const controller = new AbortController();
    setLyrics([]);
    setPlainLyrics(null);
    setLyricsStatus('loading');

    const params = new URLSearchParams({
      track_name: media.title,
      ...(media.artist ? { artist_name: media.artist } : {}),
    });
    fetch(`https://lrclib.net/api/get?${params.toString()}`, { signal: controller.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!data) {
          setLyricsStatus('none');
          return;
        }
        if (typeof data.syncedLyrics === 'string' && data.syncedLyrics.trim()) {
          const parsed = parseLrc(data.syncedLyrics);
          if (parsed.length > 0) {
            setLyrics(parsed);
            setLyricsStatus('idle');
            return;
          }
        }
        if (typeof data.plainLyrics === 'string' && data.plainLyrics.trim()) {
          setPlainLyrics(data.plainLyrics.split(/\r?\n/).filter(Boolean).slice(0, 6).join('\n'));
          setLyricsStatus('idle');
          return;
        }
        setLyricsStatus('none');
      })
      .catch(() => {
        if (!controller.signal.aborted) setLyricsStatus('none');
      });

    return () => controller.abort();
  }, [mode, media.available, media.title, media.artist]);

  const activeLyricIndex = useMemo(() => {
    if (lyrics.length === 0) return -1;
    let idx = 0;
    for (let i = 0; i < lyrics.length; i++) {
      if (lyrics[i].timeMs <= media.positionMs + 300) idx = i;
      else break;
    }
    return idx;
  }, [lyrics, media.positionMs]);

  if (mode === 'visualizer') {
    const barCount = 24;
    const energy = playing ? Math.max(0.22, Math.min(1, peak * 1.65)) : 0.1;
    return (
      <div
        className="flex items-end justify-center gap-[3px] h-[36px] w-full"
        aria-label="Live audio visualizer"
      >
        {Array.from({ length: barCount }).map((_, i) => {
          const centerDist = Math.abs(i - (barCount - 1) / 2) / ((barCount - 1) / 2);
          const env = 1 - centerDist * 0.52;
          const wave = playing ? 0.52 + 0.48 * Math.sin(tick * 0.48 + i * 0.7) : 0.22;
          const scale = Math.max(0.14, Math.min(1, energy * env * wave));
          const t = i / (barCount - 1);
          const color =
            t < 0.5
              ? `color-mix(in srgb, #38bdf8 ${Math.round((1 - t * 2) * 100)}%, #a78bfa)`
              : `color-mix(in srgb, #a78bfa ${Math.round((1 - (t - 0.5) * 2) * 100)}%, #fb7185)`;
          return (
            <span
              key={i}
              className="rounded-full"
              style={{
                width: 4,
                height: 36,
                background: color,
                transformOrigin: 'bottom',
                transform: `scaleY(${scale.toFixed(3)})`,
                transition: 'transform 85ms ease-out',
                opacity: playing ? 0.94 : 0.4,
              }}
            />
          );
        })}
      </div>
    );
  }

  return (
    <div
      className="w-full min-h-[40px] rounded-xl px-3 py-1.5 text-center flex flex-col justify-center gap-0.5"
      style={{ background: 'var(--surface-subtle)' }}
    >
      {lyricsStatus === 'loading' ? (
        <span className="text-[11.5px]" style={{ color: 'var(--text-muted)' }}>
          Searching synced lyrics…
        </span>
      ) : lyrics.length > 0 && activeLyricIndex >= 0 ? (
        <>
          <span className="text-[12px] font-semibold leading-snug line-clamp-1">
            {lyrics[activeLyricIndex].text}
          </span>
          {lyrics[activeLyricIndex + 1] && (
            <span className="text-[10.5px] line-clamp-1" style={{ color: 'var(--text-muted)' }}>
              {lyrics[activeLyricIndex + 1].text}
            </span>
          )}
        </>
      ) : plainLyrics ? (
        <span className="text-[11px] line-clamp-2" style={{ color: 'var(--text-secondary)' }}>
          {plainLyrics}
        </span>
      ) : (
        <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
          {media.available ? 'No synced lyrics found for this track' : 'Play a track to see lyrics'}
        </span>
      )}
    </div>
  );
};
