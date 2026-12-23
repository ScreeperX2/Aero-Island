import { useCallback, useEffect, useRef, useState } from 'react';

export type AmbientChannel = 'rain' | 'brown' | 'campfire';

export interface AmbientVolumes {
  rain: number;
  brown: number;
  campfire: number;
}

export interface AmbientAudioController {
  volumes: AmbientVolumes;
  setChannelVolume: (channel: AmbientChannel, value: number) => void;
  stopAll: () => void;
  anyActive: boolean;
}

/**
 * Zero-file procedural Web Audio ambient focus sound mixer.
 * Virtually 0 MB extra RAM and never stops across tab switches or pill collapses!
 */
export function useAmbientAudio(): AmbientAudioController {
  const [volumes, setVolumes] = useState<AmbientVolumes>({ rain: 0, brown: 0, campfire: 0 });
  const ctxRef = useRef<AudioContext | null>(null);
  const gainsRef = useRef<Partial<Record<AmbientChannel, GainNode>>>({});
  const crackleTimerRef = useRef<number | null>(null);

  const ensureGraph = useCallback(() => {
    if (ctxRef.current) return ctxRef.current;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioCtx();
    ctxRef.current = ctx;

    const sampleRate = ctx.sampleRate;
    const bufLen = sampleRate * 2;

    // Helper: create looping noise source
    const makeNoise = (mode: 'pink' | 'brown') => {
      const buffer = ctx.createBuffer(1, bufLen, sampleRate);
      const data = buffer.getChannelData(0);
      if (mode === 'brown') {
        let last = 0;
        for (let i = 0; i < bufLen; i++) {
          const white = Math.random() * 2 - 1;
          data[i] = (last + 0.02 * white) / 1.02;
          last = data[i];
          data[i] *= 3.2;
        }
      } else {
        let b0 = 0, b1 = 0, b2 = 0;
        for (let i = 0; i < bufLen; i++) {
          const w = Math.random() * 2 - 1;
          b0 = 0.997 * b0 + w * 0.029;
          b1 = 0.985 * b1 + w * 0.032;
          b2 = 0.95 * b2 + w * 0.048;
          data[i] = (b0 + b1 + b2 + w * 0.18) * 0.55;
        }
      }
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      src.loop = true;
      src.start();
      return src;
    };

    // 1. Rain (band-pass filtered pink noise)
    const rainSrc = makeNoise('pink');
    const rainFilter = ctx.createBiquadFilter();
    rainFilter.type = 'bandpass';
    rainFilter.frequency.value = 1150;
    rainFilter.Q.value = 0.45;
    const rainGain = ctx.createGain();
    rainGain.gain.value = 0;
    rainSrc.connect(rainFilter).connect(rainGain).connect(ctx.destination);
    gainsRef.current.rain = rainGain;

    // 2. Brown noise (warm low-pass rumble)
    const brownSrc = makeNoise('brown');
    const brownFilter = ctx.createBiquadFilter();
    brownFilter.type = 'lowpass';
    brownFilter.frequency.value = 420;
    const brownGain = ctx.createGain();
    brownGain.gain.value = 0;
    brownSrc.connect(brownFilter).connect(brownGain).connect(ctx.destination);
    gainsRef.current.brown = brownGain;

    // 3. Campfire (soft low rumble + occasional crackling pops)
    const fireSrc = makeNoise('brown');
    const fireFilter = ctx.createBiquadFilter();
    fireFilter.type = 'bandpass';
    fireFilter.frequency.value = 260;
    fireFilter.Q.value = 0.7;
    const fireGain = ctx.createGain();
    fireGain.gain.value = 0;
    fireSrc.connect(fireFilter).connect(fireGain).connect(ctx.destination);
    gainsRef.current.campfire = fireGain;

    // Subtle ember crackles
    crackleTimerRef.current = window.setInterval(() => {
      const g = gainsRef.current.campfire;
      if (!g || g.gain.value <= 0.01) return;
      if (Math.random() > 0.42) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const popGain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(1400 + Math.random() * 1800, now);
      osc.frequency.exponentialRampToValueAtTime(220, now + 0.035);
      const peak = g.gain.value * (0.14 + Math.random() * 0.22);
      popGain.gain.setValueAtTime(peak, now);
      popGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.04);
      osc.connect(popGain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.045);
    }, 180);

    return ctx;
  }, []);

  const setChannelVolume = useCallback(
    (channel: AmbientChannel, value: number) => {
      const clamped = Math.max(0, Math.min(1, value));
      setVolumes((prev) => ({ ...prev, [channel]: clamped }));
      if (clamped > 0 || ctxRef.current) {
        const ctx = ensureGraph();
        if (ctx.state === 'suspended' && clamped > 0) {
          ctx.resume().catch(() => {});
        }
        const node = gainsRef.current[channel];
        if (node) {
          node.gain.setTargetAtTime(clamped * 0.35, ctx.currentTime, 0.06);
        }
      }
    },
    [ensureGraph],
  );

  const stopAll = useCallback(() => {
    setVolumes({ rain: 0, brown: 0, campfire: 0 });
    const ctx = ctxRef.current;
    if (!ctx) return;
    (['rain', 'brown', 'campfire'] as AmbientChannel[]).forEach((ch) => {
      const node = gainsRef.current[ch];
      if (node) node.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
    });
  }, []);

  useEffect(() => {
    return () => {
      if (crackleTimerRef.current) window.clearInterval(crackleTimerRef.current);
      if (ctxRef.current) {
        ctxRef.current.close().catch(() => {});
      }
    };
  }, []);

  const anyActive = volumes.rain > 0 || volumes.brown > 0 || volumes.campfire > 0;
  return { volumes, setChannelVolume, stopAll, anyActive };
}
