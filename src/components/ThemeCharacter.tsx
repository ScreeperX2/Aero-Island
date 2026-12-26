import React, { useEffect, useState } from 'react';

/** Hook cycling walk frames 0..4 smoothly at ~7fps (zero CSS image decoding overhead) */
function useWalkFrame(active = true, count = 5, intervalMs = 165): number {
  const [frame, setFrame] = useState(0);
  useEffect(() => {
    if (!active) return;
    const id = window.setInterval(() => {
      const root = document.documentElement;
      if (document.hidden || root.dataset.eco === 'true' || root.dataset.paused === 'true') return;
      setFrame((f) => (f + 1) % count);
    }, intervalMs);
    return () => window.clearInterval(id);
  }, [active, count, intervalMs]);
  return frame;
}

// Per-frame poses matching the uploaded 5-frame Walking sprite sheet (WALK 1..WALK 5)
const DOOM_WALK_FRAMES = [
  { bob: 0, legLX: -1.4, legLR: 10, legRX: 1.4, legRR: -10, armL: 16, armR: -16, cape: 1.5 },
  { bob: -1.0, legLX: 0.2, legLR: 0, legRX: -0.2, legRR: 0, armL: 6, armR: -6, cape: -0.5 },
  { bob: 0.4, legLX: -2.0, legLR: 14, legRX: 2.0, legRR: -14, armL: 20, armR: -20, cape: 2.6 },
  { bob: -0.8, legLX: 0.2, legLR: 2, legRX: -0.2, legRR: -2, armL: 8, armR: -8, cape: 0 },
  { bob: 0.2, legLX: 1.6, legLR: -14, legRX: -1.6, legRR: 14, armL: 12, armR: -12, cape: 0.8 },
];

// Per-frame poses matching the uploaded 5-frame Upright Flying + Wind sprite sheet (FLY 1..FLY 5)
const DOOM_FLY_FRAMES = [
  { hoverY: -4.6, armL: 34, armR: -34, capeSpread: 4.5, windShift: 0, ringRx: 14.0 },
  { hoverY: -5.4, armL: 38, armR: -38, capeSpread: 5.4, windShift: 1, ringRx: 15.6 },
  { hoverY: -6.0, armL: 35, armR: -35, capeSpread: 4.9, windShift: 2, ringRx: 16.4 },
  { hoverY: -5.2, armL: 40, armR: -40, capeSpread: 5.6, windShift: 3, ringRx: 15.0 },
  { hoverY: -4.8, armL: 32, armR: -32, capeSpread: 4.4, windShift: 4, ringRx: 14.4 },
];

/**
 * Miniature comic Dr. Doom matching the uploaded 5-frame Walking & Upright Flying sprite sheets:
 * - Chunky bold black outlines, emerald hood/tunic/flared cape, gold shoulder pauldrons & belt buckle
 * - Silver riveted mask with 3-slot mouth grille; eyes & palms glow emerald green when hovering
 * - Alternates smoothly between Walking Patrol and Upright Flying with swirling wind rings below
 */
export const MiniDrDoom: React.FC<{
  roaming?: boolean;
  mode?: 'auto' | 'walk' | 'fly';
}> = ({ roaming = true, mode = 'auto' }) => {
  // ~9s cycle: ticks 0..33 = Walking Patrol, ticks 34..63 = Upright Flying + Wind
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (!roaming) return;
    const id = window.setInterval(() => {
      setTick((t) => (t + 1) % 64);
    }, 135);
    return () => window.clearInterval(id);
  }, [roaming]);

  const isFlying = mode === 'fly' || (mode === 'auto' && tick >= 34);
  const fWalk = DOOM_WALK_FRAMES[tick % 5];
  const fFly = DOOM_FLY_FRAMES[tick % 5];

  const bobY = isFlying ? fFly.hoverY : fWalk.bob;
  const armL = isFlying ? fFly.armL : fWalk.armL;
  const armR = isFlying ? fFly.armR : fWalk.armR;
  const wp = fFly.windShift;

  return (
    <svg
      width="32"
      height="34"
      viewBox="0 0 44 46"
      fill="none"
      aria-hidden="true"
      className={roaming ? 'aero-doom-patrol shrink-0' : 'shrink-0'}
    >
      <defs>
        <linearGradient id="doomHoodGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#22C55E" />
          <stop offset="55%" stopColor="#16A34A" />
          <stop offset="100%" stopColor="#0E5A36" />
        </linearGradient>
        <linearGradient id="doomCapeGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#14532D" />
          <stop offset="100%" stopColor="#052E16" />
        </linearGradient>
        <linearGradient id="doomSteelGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#F1F5F9" />
          <stop offset="52%" stopColor="#CBD5E1" />
          <stop offset="100%" stopColor="#94A3B8" />
        </linearGradient>
        <linearGradient id="doomGoldGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FDE047" />
          <stop offset="100%" stopColor="#CA8A04" />
        </linearGradient>
      </defs>

      {/* Swirling white/emerald wind vortex strictly BELOW boots when flying upright */}
      {isFlying && (
        <g aria-hidden="true">
          <ellipse
            cx="22"
            cy={38.2 + (wp % 2) * 0.6}
            rx={fFly.ringRx - 2}
            ry="2.2"
            stroke="#86EFAC"
            strokeWidth="1.5"
            strokeOpacity={0.9 - (wp % 3) * 0.14}
          />
          <ellipse
            cx="22"
            cy={41.6 + ((wp + 1) % 2) * 0.6}
            rx={fFly.ringRx}
            ry="2.5"
            stroke="#F8FAFC"
            strokeWidth="1.45"
            strokeOpacity={0.78 - ((wp + 1) % 3) * 0.14}
          />
          {/* Curved wind arcs intersecting the rings */}
          <path
            d={`M${14 + (wp % 2) * 1.4} 36.2 Q16 40.5 ${12 + (wp % 2)} 43.2`}
            stroke="#86EFAC"
            strokeWidth="1.3"
            strokeLinecap="round"
            opacity="0.82"
          />
          <path
            d="M22 36.5 V43.5"
            stroke="#FFFFFF"
            strokeWidth="1.35"
            strokeLinecap="round"
            opacity="0.8"
          />
          <path
            d={`M${30 - (wp % 2) * 1.4} 36.2 Q28 40.5 ${32 - (wp % 2)} 43.2`}
            stroke="#86EFAC"
            strokeWidth="1.3"
            strokeLinecap="round"
            opacity="0.82"
          />
        </g>
      )}

      {/* Dr. Doom figure (stays upright in BOTH walking and flying modes) */}
      <g transform={`translate(0, ${bobY})`}>
        {/* Flared dark emerald cape behind body */}
        <path
          d={
            isFlying
              ? `M13 17 C${7 - fFly.capeSpread * 0.6} 22, ${4 - fFly.capeSpread * 0.6} 30, ${5 - fFly.capeSpread * 0.45} 35.5 L13.5 32.5 L17.5 34.5 L22 31.8 L26.5 34.5 L30.5 32.5 L${39 + fFly.capeSpread * 0.45} 35.5 C${40 + fFly.capeSpread * 0.6} 30, ${37 + fFly.capeSpread * 0.6} 22, 31 17 Z`
              : `M13 17 C${8.5 - fWalk.cape * 0.35} 22, ${6.5 - fWalk.cape * 0.45} 30, ${7.5 - fWalk.cape * 0.35} 35.5 L36.5 35.5 C${37.5 + fWalk.cape * 0.35} 30, ${35.5 + fWalk.cape * 0.35} 22, 31 17 Z`
          }
          fill="url(#doomCapeGrad)"
          stroke="#050807"
          strokeWidth="2.1"
          strokeLinejoin="round"
        />

        {/* Left chunky armored leg + boot */}
        <g transform={isFlying ? 'translate(0, 0)' : `translate(${fWalk.legLX}, 0) rotate(${fWalk.legLR}, 17.5, 29)`}>
          <rect x="14.2" y="28.6" width="6.8" height="8.6" rx="1.9" fill="#64748B" stroke="#050807" strokeWidth="1.9" />
          <path d="M13.6 34.5 H21.6 V37.6 Q17.6 38.8 13.6 37.6 Z" fill="#475569" stroke="#050807" strokeWidth="1.8" strokeLinejoin="round" />
        </g>

        {/* Right chunky armored leg + boot */}
        <g transform={isFlying ? 'translate(0, 0)' : `translate(${fWalk.legRX}, 0) rotate(${fWalk.legRR}, 26.5, 29)`}>
          <rect x="23" y="28.6" width="6.8" height="8.6" rx="1.9" fill="#64748B" stroke="#050807" strokeWidth="1.9" />
          <path d="M22.4 34.5 H30.4 V37.6 Q26.4 38.8 22.4 37.6 Z" fill="#475569" stroke="#050807" strokeWidth="1.8" strokeLinejoin="round" />
        </g>

        {/* Emerald green tunic skirt */}
        <path
          d="M14.2 24 H29.8 L31.2 31.6 Q22 33.4 12.8 31.6 Z"
          fill="url(#doomHoodGrad)"
          stroke="#050807"
          strokeWidth="2"
          strokeLinejoin="round"
        />

        {/* Left armored arm + gauntlet (outstretched with glowing green palm when flying) */}
        <g transform={`rotate(${armL}, 13.5, 18.2)`}>
          <path d="M13.6 17.2 L7.8 21.8 L8.8 27.6 L13.8 26.4 Z" fill="url(#doomSteelGrad)" stroke="#050807" strokeWidth="1.9" strokeLinejoin="round" />
          <circle cx="9.2" cy="27.6" r="2.9" fill={isFlying ? '#4ADE80' : '#94A3B8'} stroke="#050807" strokeWidth="1.8" />
          {isFlying && <circle cx="8.6" cy="27.6" r="4.6" fill="#4ADE80" opacity="0.28" />}
        </g>

        {/* Right armored arm + gauntlet (outstretched with glowing green palm when flying) */}
        <g transform={`rotate(${armR}, 30.5, 18.2)`}>
          <path d="M30.4 17.2 L36.2 21.8 L35.2 27.6 L30.2 26.4 Z" fill="url(#doomSteelGrad)" stroke="#050807" strokeWidth="1.9" strokeLinejoin="round" />
          <circle cx="34.8" cy="27.6" r="2.9" fill={isFlying ? '#4ADE80' : '#94A3B8'} stroke="#050807" strokeWidth="1.8" />
          {isFlying && <circle cx="35.4" cy="27.6" r="4.6" fill="#4ADE80" opacity="0.28" />}
        </g>

        {/* Emerald green torso */}
        <rect x="13.5" y="16.2" width="17" height="9.4" rx="2.8" fill="url(#doomHoodGrad)" stroke="#050807" strokeWidth="2" />

        {/* Brown leather belt + chunky gold rectangular buckle */}
        <rect x="12.6" y="23.4" width="18.8" height="3.8" rx="0.9" fill="#78350F" stroke="#050807" strokeWidth="1.75" />
        <rect x="18.2" y="22.5" width="7.6" height="5.6" rx="1" fill="url(#doomGoldGrad)" stroke="#050807" strokeWidth="1.65" />

        {/* Gold shoulder pauldrons */}
        <path d="M10.8 18.2 Q13.8 14.5 18 16.8 L16.2 19.6 Z" fill="url(#doomGoldGrad)" stroke="#050807" strokeWidth="1.7" strokeLinejoin="round" />
        <path d="M33.2 18.2 Q30.2 14.5 26 16.8 L27.8 19.6 Z" fill="url(#doomGoldGrad)" stroke="#050807" strokeWidth="1.7" strokeLinejoin="round" />

        {/* Bold rounded emerald hood */}
        <path
          d="M11.6 8.8 C11.6 2.2, 32.4 2.2, 32.4 8.8 L34.2 17 H9.8 Z"
          fill="url(#doomHoodGrad)"
          stroke="#050807"
          strokeWidth="2.1"
          strokeLinejoin="round"
        />
        <path d="M14.2 9.4 C14.2 4.8, 29.8 4.8, 29.8 9.4 L30.2 15.8 H13.8 Z" fill="#052E16" />

        {/* Sculpted silver mask */}
        <rect x="14.8" y="7.2" width="14.4" height="9.8" rx="3" fill="url(#doomSteelGrad)" stroke="#050807" strokeWidth="1.9" />
        {/* Sharp angry brow ridge */}
        <path d="M15.8 9.8 L21.2 11 H22.8 L28.2 9.8" stroke="#0F172A" strokeWidth="1.4" strokeLinecap="round" />
        {/* Eyes: bright white when walking, glowing emerald green when flying */}
        <path d="M16.4 11.4 L20.4 12.1 L16.8 12.9 Z" fill={isFlying ? '#4ADE80' : '#FFFFFF'} />
        <path d="M27.6 11.4 L23.6 12.1 L27.2 12.9 Z" fill={isFlying ? '#4ADE80' : '#FFFFFF'} />
        {/* 3-slot dark mouth grille matching sprite sheet */}
        <path d="M17.4 14.3 H26.6" stroke="#0F172A" strokeWidth="1.5" strokeLinecap="round" />
        <line x1="19.6" y1="14.3" x2="19.6" y2="16.2" stroke="#0F172A" strokeWidth="1.2" />
        <line x1="22" y1="14.3" x2="22" y2="16.2" stroke="#0F172A" strokeWidth="1.2" />
        <line x1="24.4" y1="14.3" x2="24.4" y2="16.2" stroke="#0F172A" strokeWidth="1.2" />
        {/* Top metallic sheen */}
        <path d="M16.8 8.3 Q22 7.3 27.2 8.3" stroke="#FFFFFF" strokeWidth="1.1" strokeLinecap="round" opacity="0.75" />
      </g>
    </svg>
  );
};

// Per-frame poses matching the uploaded Creeper 5-frame sprite sheet
const CREEPER_FRAMES = [
  { bob: 0, tilt: 2, f1: -22, f2: 20, f3: 18, f4: -16 },
  { bob: -1, tilt: 0, f1: -6, f2: 6, f3: 4, f4: -4 },
  { bob: 0.4, tilt: -2, f1: 22, f2: -20, f3: -18, f4: 18 },
  { bob: -0.8, tilt: 1, f1: 8, f2: -8, f3: -6, f4: 6 },
  { bob: 0.2, tilt: 2, f1: -16, f2: 14, f3: 12, f4: -12 },
];

/** Cute cartoonish Creeper matching the uploaded art & 5-frame walking cycle */
export const MiniCreeper: React.FC<{ roaming?: boolean }> = ({ roaming = true }) => {
  const frame = useWalkFrame(roaming);
  const f = CREEPER_FRAMES[frame];

  return (
    <svg
      width="20"
      height="24"
      viewBox="0 0 24 30"
      fill="none"
      aria-hidden="true"
      className={roaming ? 'aero-lane-walker shrink-0' : 'shrink-0'}
    >
      <g transform={`translate(0, ${f.bob})`}>
        {/* Back articulated legs */}
        <g transform={`rotate(${f.f3}, 11, 21)`}>
          <rect x="7.5" y="20.5" width="4.4" height="6.8" rx="1" fill="#16A34A" stroke="#14532D" strokeWidth="1.1" />
        </g>
        <g transform={`rotate(${f.f4}, 13, 21)`}>
          <rect x="12.5" y="20.5" width="4.4" height="6.8" rx="1" fill="#16A34A" stroke="#14532D" strokeWidth="1.1" />
        </g>
        {/* Front articulated legs */}
        <g transform={`rotate(${f.f1}, 10, 21)`}>
          <rect x="7" y="21" width="4.6" height="6.8" rx="1" fill="#22C55E" stroke="#14532D" strokeWidth="1.1" />
          <rect x="7.8" y="25.6" width="1.1" height="1.5" fill="#14532D" />
          <rect x="9.6" y="25.6" width="1.1" height="1.5" fill="#14532D" />
        </g>
        <g transform={`rotate(${f.f2}, 14, 21)`}>
          <rect x="12.2" y="21" width="4.6" height="6.8" rx="1" fill="#4ADE80" stroke="#14532D" strokeWidth="1.1" />
          <rect x="13" y="25.6" width="1.1" height="1.5" fill="#14532D" />
          <rect x="14.8" y="25.6" width="1.1" height="1.5" fill="#14532D" />
        </g>
        {/* Blocky torso */}
        <rect x="8" y="12.2" width="8.4" height="10" rx="1" fill="#22C55E" stroke="#14532D" strokeWidth="1.2" />
        <rect x="9.4" y="14" width="2.2" height="2.2" fill="#4ADE80" opacity="0.7" />
        <rect x="12.8" y="17.2" width="2.2" height="2.2" fill="#16A34A" opacity="0.75" />
        {/* Head */}
        <g transform={`rotate(${f.tilt}, 12.2, 11.5)`}>
          <rect x="5.5" y="1.8" width="13.4" height="11.2" rx="1.6" fill="#4ADE80" stroke="#14532D" strokeWidth="1.3" />
          <rect x="7" y="3" width="3" height="2.6" fill="#86EFAC" opacity="0.65" />
          {/* Classic Creeper face (slightly turned right for walking) */}
          <rect x="9.2" y="4.8" width="2.8" height="2.8" fill="#09090B" />
          <rect x="14.2" y="4.8" width="2.8" height="2.8" fill="#09090B" />
          <rect x="11.9" y="7.4" width="2.4" height="2.6" fill="#09090B" />
          <rect x="10.4" y="8.8" width="1.6" height="3.2" fill="#09090B" />
          <rect x="14.2" y="8.8" width="1.6" height="3.2" fill="#09090B" />
        </g>
      </g>
    </svg>
  );
};

/** Larger peeking Creeper graphic positioned beside the Minecraft expanded panel */
export const PeekingCreeper: React.FC = () => (
  <svg
    width="38"
    height="46"
    viewBox="0 0 36 44"
    fill="none"
    aria-hidden="true"
    className="drop-shadow-lg select-none pointer-events-none"
  >
    <rect x="4" y="2" width="28" height="28" rx="3" fill="#4ADE80" stroke="#14532D" strokeWidth="2" />
    <rect x="6" y="4" width="6" height="6" fill="#86EFAC" opacity="0.5" />
    <rect x="22" y="20" width="8" height="8" fill="#22C55E" opacity="0.55" />
    <rect x="20" y="4" width="6" height="4" fill="#16A34A" opacity="0.35" />
    <rect x="9" y="10" width="6" height="6" fill="#09090B" />
    <rect x="21" y="10" width="6" height="6" fill="#09090B" />
    <rect x="15" y="16" width="6" height="6" fill="#09090B" />
    <rect x="12" y="19" width="3" height="7" fill="#09090B" />
    <rect x="21" y="19" width="3" height="7" fill="#09090B" />
    <rect x="10" y="30" width="16" height="12" rx="1.5" fill="#22C55E" stroke="#14532D" strokeWidth="2" />
  </svg>
);

/** Periodic meteor shower streaks for the Night Sky theme */
export const NightSkyMeteors: React.FC = () => (
  <div className="absolute inset-0 overflow-hidden rounded-[inherit] pointer-events-none" aria-hidden="true">
    <span className="aero-meteor" style={{ top: -2, left: '12%' }} />
    <span className="aero-meteor aero-meteor-2" />
  </div>
);
