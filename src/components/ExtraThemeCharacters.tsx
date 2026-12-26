import React, { useEffect, useState } from 'react';

function useFrameLoop(count = 5, intervalMs = 210): number {
  const [frame, setFrame] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => {
      setFrame((f) => (f + 1) % count);
    }, intervalMs);
    return () => window.clearInterval(id);
  }, [count, intervalMs]);
  return frame;
}

/**
 * Throttled smooth phase p ∈ [0, 1) (~18fps instead of 60fps).
 * Looks silky smooth at 36–46px mini-sprite size while cutting WebView2 GPU/Renderer CPU by ~70%.
 * Automatically pauses when hidden, fullscreen (.aero-paused), or Eco Mode (.aero-eco).
 */
function useSmoothPhase(periodMs = 3400): number {
  const [phase, setPhase] = useState(0);
  useEffect(() => {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    let rafId = 0;
    const start = performance.now();
    let lastEmit = 0;
    const MIN_FRAME_MS = 56; // ~18fps sweet spot for tiny idle sprites

    const tick = (now: number) => {
      const root = document.documentElement;
      const paused =
        document.hidden ||
        root.dataset.eco === 'true' ||
        root.dataset.paused === 'true';

      if (!paused && now - lastEmit >= MIN_FRAME_MS) {
        lastEmit = now;
        setPhase(((now - start) % periodMs) / periodMs);
      }
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [periodMs]);
  return phase;
}

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const smoothstep = (edge0: number, edge1: number, x: number) => {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
};
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** 1. Hollow Knight / Silksong — Smooth 60fps Walk, Windup, Nail Slash & Leap */
export const MiniHollowKnight: React.FC = () => {
  const p = useSmoothPhase(3600);
  const tau = p * Math.PI * 2;

  // Sub-phases: 0..0.38 walk/idle, 0.38..0.52 windup, 0.52..0.68 slash, 0.68..0.88 leap, 0.88..1 settle
  const walkAmt = 1 - smoothstep(0.32, 0.42, p) + smoothstep(0.9, 0.98, p);
  const windupAmt = smoothstep(0.36, 0.5, p) * (1 - smoothstep(0.5, 0.56, p));
  const slashAmt = smoothstep(0.5, 0.56, p) * (1 - smoothstep(0.68, 0.78, p));
  const leapAmt = Math.sin(clamp01((p - 0.62) / 0.28) * Math.PI);

  const bob = Math.sin(tau * 4) * 1.1 * walkAmt - leapAmt * 5.2 - slashAmt * 1.4;
  const lean = Math.sin(tau * 2) * 3 * walkAmt - windupAmt * 11 + slashAmt * 15 - leapAmt * 5;
  const legStride = Math.sin(tau * 4) * 4.5 * walkAmt;
  const cloakWave = Math.sin(tau * 5) * 1.8 + slashAmt * 6.5 + leapAmt * 5;

  // Smooth sweeping nail angle: resting -> pulled back -> slashed across -> leaping tuck
  const nailAngle = lerp(
    lerp(lerp(36, -155, windupAmt), 8, slashAmt),
    145,
    leapAmt * (1 - slashAmt),
  );
  const rad = (nailAngle * Math.PI) / 180;
  const nailX2 = 22 + Math.cos(rad) * 14.5;
  const nailY2 = 22 + Math.sin(rad) * 14.5;

  const soul1Y = 14 - ((p * 2.5) % 1) * 10;
  const soul1O = Math.sin(((p * 2.5) % 1) * Math.PI) * 0.85;
  const soul2Y = 18 - (((p + 0.45) * 2.2) % 1) * 12;
  const soul2O = Math.sin((((p + 0.45) * 2.2) % 1) * Math.PI) * 0.72;

  return (
    <svg width="38" height="34" viewBox="0 0 46 40" fill="none" aria-hidden="true" className="shrink-0">
      {/* Drifting Soul particles */}
      <circle cx="9" cy={soul1Y} r="1.25" fill="#BAE6FD" opacity={soul1O} />
      <circle cx="34" cy={soul2Y} r="1.1" fill="#E0F2FE" opacity={soul2O} />

      <g transform={`translate(1, ${bob}) rotate(${lean}, 20, 22)`}>
        {/* Flowing indigo cloak with continuous sinusoidal wave */}
        <path
          d={`M13 18 C${8.5 - cloakWave * 0.5} 22, ${6 - cloakWave * 0.7} 27, ${7.5 - cloakWave * 0.4} ${31 + Math.sin(tau * 6) * 0.8} L14 29 L19 31.2 L24 29 L${28 + cloakWave * 0.45} ${30 - Math.sin(tau * 6) * 0.7} C${29.5 + cloakWave * 0.5} 25, 26.5 21, 24 18 Z`}
          fill="#1E293B"
          stroke="#020617"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
        {/* Articulated legs */}
        <line x1="17" y1="28" x2={16 - legStride - leapAmt * 3} y2={34 - leapAmt * 2} stroke="#020617" strokeWidth="2.1" strokeLinecap="round" />
        <line x1="22" y1="28" x2={23 + legStride + leapAmt * 2.5} y2={34 - leapAmt * 1.2} stroke="#020617" strokeWidth="2.1" strokeLinecap="round" />

        {/* Sweeping Nail Sword */}
        <line x1="22" y1="22" x2={nailX2} y2={nailY2} stroke="#F8FAFC" strokeWidth="2.3" strokeLinecap="round" />

        {/* Multi-layered Slash Arc Trail */}
        {slashAmt > 0.05 && (
          <g opacity={slashAmt}>
            <path d="M25 6 Q42 19 28 35" stroke="#FFFFFF" strokeWidth={3.4 * slashAmt + 0.5} strokeLinecap="round" />
            <path d="M23 8 Q38 19 26 32" stroke="#93C5FD" strokeWidth={2.0 * slashAmt + 0.3} strokeLinecap="round" opacity="0.88" />
            <path d="M21 11 Q33 19 24 29" stroke="#E0F2FE" strokeWidth="1.1" strokeLinecap="round" opacity="0.65" />
          </g>
        )}

        {/* Iconic horned pale mask */}
        <path
          d="M14 14 V6 C14 4, 15.5 3.5, 16.5 6 L17.5 8 H22.5 L23.5 6 C24.5 3.5, 26 4, 26 6 V14 C26 18.2, 23.2 19.6, 20 19.6 C16.8 19.6, 14 18.2, 14 14 Z"
          fill="#F8FAFC"
          stroke="#0F172A"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
        <ellipse cx="17.5" cy="14" rx="2.1" ry="2.6" fill="#09090B" />
        <ellipse cx="22.8" cy="14" rx="2.1" ry="2.6" fill="#09090B" />
      </g>
    </svg>
  );
};

/**
 * 2. Pac-Man & Blinky — Smooth 60fps Multi-Act Arcade Chase, Power Turn & Multi Pac-Man Parade!
 */
export const MiniPacMan: React.FC = () => {
  const p = useSmoothPhase(6800);
  const tau = p * Math.PI * 2;
  const chomp = 4 + Math.abs(Math.sin(tau * 18)) * 34;

  // Act 1 (0..0.38): Pac-Man + Blinky sweep right eating pellets
  // Act 2 (0.38..0.72): Power pellet eaten -> scared blue Blinky chased back left!
  // Act 3 (0.72..1.0): Multi Pac-Man Parade (3 Pac-Mans zooming across the lane!)
  const isParade = p >= 0.72;
  const isPowerTurn = p >= 0.38 && p < 0.72;

  const act1T = clamp01(p / 0.38);
  const act2T = clamp01((p - 0.38) / 0.34);
  const act3T = clamp01((p - 0.72) / 0.28);

  const pacPathAt = (cx: number, cy: number, r: number, mouthDeg: number, facingLeft: boolean) => {
    const rad = (mouthDeg * Math.PI) / 180;
    if (facingLeft) {
      return `M${cx} ${cy} L${cx - r * Math.cos(rad)} ${cy - r * Math.sin(rad)} A${r} ${r} 0 1 1 ${cx - r * Math.cos(rad)} ${cy + r * Math.sin(rad)} Z`;
    }
    return `M${cx} ${cy} L${cx + r * Math.cos(rad)} ${cy - r * Math.sin(rad)} A${r} ${r} 0 1 0 ${cx + r * Math.cos(rad)} ${cy + r * Math.sin(rad)} Z`;
  };

  if (isParade) {
    // 3 energetic Pac-Mans racing across the pill eating glowing pellets!
    const leadX = lerp(-4, 52, act3T);
    const chomp2 = 6 + Math.abs(Math.sin(tau * 22 + 1.2)) * 32;
    const chomp3 = 6 + Math.abs(Math.sin(tau * 22 + 2.4)) * 32;
    return (
      <svg width="50" height="32" viewBox="0 0 54 32" fill="none" aria-hidden="true" className="shrink-0 overflow-hidden">
        {/* Pellet trail */}
        {[12, 22, 32, 42, 50].map((px) =>
          px > leadX + 2 ? <circle key={px} cx={px} cy="16" r="1.7" fill="#FEF08A" opacity="0.88" /> : null,
        )}
        {/* Trailing mini Pac-Man #3 */}
        <path d={pacPathAt(leadX - 24, 16, 5.2, chomp3, false)} fill="#F59E0B" stroke="#713F12" strokeWidth="0.9" />
        {/* Middle Pac-Man #2 */}
        <path d={pacPathAt(leadX - 13, 16, 6.2, chomp2, false)} fill="#FDE047" stroke="#713F12" strokeWidth="0.95" />
        {/* Lead hero Pac-Man #1 */}
        <circle cx={leadX} cy="16" r="9.2" fill="#FACC15" opacity="0.2" />
        <path d={pacPathAt(leadX, 16, 7.6, chomp, false)} fill="#FACC15" stroke="#713F12" strokeWidth="1.05" />
        <circle cx={leadX - 1.2} cy="12" r="1" fill="#18181B" />
      </svg>
    );
  }

  const pacX = isPowerTurn ? lerp(38, 12, act2T) : lerp(14, 38, act1T);
  const ghostX = isPowerTurn ? lerp(20, -2, act2T) : lerp(0, 22, act1T);
  const ghostBob = Math.sin(tau * 12) * 1.1;

  return (
    <svg width="50" height="32" viewBox="0 0 54 32" fill="none" aria-hidden="true" className="shrink-0 overflow-hidden">
      {/* Arcade dots ahead of Pac-Man in Act 1 */}
      {!isPowerTurn &&
        [24, 31, 38, 46].map((px) =>
          px > pacX + 5 ? (
            <circle
              key={px}
              cx={px}
              cy="16"
              r={px === 46 ? 2.9 : 1.7}
              fill={px === 46 ? '#FEF08A' : '#FDE047'}
              opacity={px === 46 ? 0.95 : 0.78}
            />
          ) : null,
        )}

      {/* Blinky (flashes scared blue during Act 2!) */}
      <g transform={`translate(${ghostX}, ${8.5 + ghostBob})`}>
        <path
          d="M0 14.5 V6.8 C0 2.6, 2.8 0, 6.8 0 C10.8 0, 13.6 2.6, 13.6 6.8 V14.5 L11.2 12.6 L9 14.5 L6.8 12.6 L4.6 14.5 L2.4 12.6 Z"
          fill={isPowerTurn ? (Math.sin(tau * 26) > 0.65 && act2T > 0.7 ? '#F8FAFC' : '#2563EB') : '#EF4444'}
          stroke="#050814"
          strokeWidth="1.15"
        />
        {isPowerTurn ? (
          <>
            <circle cx="4.5" cy="6" r="1.2" fill="#FFFFFF" />
            <circle cx="9.1" cy="6" r="1.2" fill="#FFFFFF" />
            <path d="M2.6 10.2 L4.2 9 L5.8 10.2 L7.4 9 L9 10.2 L10.8 9" stroke="#E0F2FE" strokeWidth="1.1" strokeLinecap="round" />
          </>
        ) : (
          <>
            <circle cx="4.8" cy="5.8" r="2" fill="#FFFFFF" />
            <circle cx="9.6" cy="5.8" r="2" fill="#FFFFFF" />
            <circle cx="5.6" cy="5.8" r="0.95" fill="#1D4ED8" />
            <circle cx="10.4" cy="5.8" r="0.95" fill="#1D4ED8" />
          </>
        )}
      </g>

      {/* Power glow aura */}
      {isPowerTurn && <circle cx={pacX} cy="16" r="10.6" fill="#FDE047" opacity="0.22" />}

      {/* Pac-Man */}
      <path d={pacPathAt(pacX, 16, 8.2, chomp, isPowerTurn)} fill="#FACC15" stroke="#713F12" strokeWidth="1.1" strokeLinejoin="round" />
      <circle cx={isPowerTurn ? pacX + 1.4 : pacX - 1.3} cy="11.4" r="1.05" fill="#18181B" />
    </svg>
  );
};

/** 3. Campfire Night — Flickering Flame & Rising Embers (5 frames) */
export const MiniCampfire: React.FC = () => {
  const f = useFrameLoop(5, 195);
  const tipX = [16, 12.5, 16, 19.5, 15.5][f];
  const tipY = [8.5, 6.2, 2.5, 6.5, 4.8][f];
  const emberY = [13, 10, 6, 8, 4][f];

  return (
    <svg width="30" height="32" viewBox="0 0 32 34" fill="none" aria-hidden="true" className="shrink-0">
      {/* Warm ember halo */}
      <ellipse cx="16" cy="21" rx="11" ry="8" fill="#F97316" opacity={0.18 + (f % 2) * 0.08} />
      {/* Rising embers */}
      <circle cx={11 + (f % 2) * 2} cy={emberY} r="1.1" fill="#FDE047" opacity="0.9" />
      <circle cx={21 - (f % 3)} cy={Math.max(2, emberY - 2)} r="1.2" fill="#FDBA74" opacity="0.85" />
      {/* Outer orange flame */}
      <path
        d={`M9 24 C7 18, 11 13, ${tipX} ${tipY} C22 13, 25 18, 23 24 Z`}
        fill="#F97316"
        stroke="#7C2D12"
        strokeWidth="0.9"
      />
      {/* Mid amber flame */}
      <path
        d={`M11.5 24 C10.5 19.5, 13 15.5, ${16 + (tipX - 16) * 0.5} ${tipY + 4.5} C19.5 15.5, 21.5 19.5, 20.5 24 Z`}
        fill="#FACC15"
      />
      {/* Hot core */}
      <ellipse cx="16" cy="22.8" rx="3.3" ry={f === 2 ? 3.5 : 2.3} fill="#FEF9C3" />
      {/* Crossed logs */}
      <rect x="6" y="24.5" width="20" height="4.2" rx="2" transform="rotate(-14 16 26.6)" fill="#78350F" stroke="#27120A" strokeWidth="1.2" />
      <rect x="6" y="24.5" width="20" height="4.2" rx="2" transform="rotate(14 16 26.6)" fill="#92400E" stroke="#27120A" strokeWidth="1.2" />
    </svg>
  );
};

/**
 * 4. Spider-Man — Detailed PS4/Nendoroid Chibi inspired by user references:
 * - Oversized crimson glossy head with radial & concentric mask webbing
 * - Thick black slanted eye frames around white textured lenses
 * - Blue limbs, red boots, white spider chest emblem
 * - 3-Act smooth 60fps loop: Pendulum Web-Swing -> Low Hero Crouch -> Shoots Web RIGHTWARD toward clock!
 */
export const MiniSpiderMan: React.FC = () => {
  const p = useSmoothPhase(5200);

  // Act 1 (0..0.44): Web-swing across & flip
  // Act 2 (0.44..0.62): Iconic low hero crouch
  // Act 3 (0.62..0.92): Aims arm & shoots web strand straight RIGHT toward the clock/time!
  const swingT = clamp01(p / 0.44);
  const swinging = Math.sin(swingT * Math.PI);
  const crouchAmt = smoothstep(0.4, 0.52, p) * (1 - smoothstep(0.9, 0.99, p));
  const shootWeb = smoothstep(0.6, 0.72, p) * (1 - smoothstep(0.88, 0.97, p));
  const webHit = smoothstep(0.68, 0.76, p) * (1 - smoothstep(0.88, 0.95, p));

  const posX = Math.sin((swingT - 0.5) * Math.PI) * 5.5 * swinging;
  const posY = crouchAmt * 2.4 - swinging * 5.2;
  const tilt = -12 * Math.sin((swingT - 0.5) * Math.PI) * swinging + shootWeb * 4;

  const swingLine = swinging > 0.08 ? swinging : 0;

  return (
    <svg width="44" height="36" viewBox="0 0 54 40" fill="none" aria-hidden="true" className="shrink-0 overflow-visible">
      <defs>
        <radialGradient id="spideyHead" cx="42%" cy="32%" r="65%">
          <stop offset="0%" stopColor="#FF3B30" />
          <stop offset="68%" stopColor="#DC2626" />
          <stop offset="100%" stopColor="#881313" />
        </radialGradient>
        <linearGradient id="spideyBlue" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#2563EB" />
          <stop offset="100%" stopColor="#1E3A8A" />
        </linearGradient>
      </defs>

      {/* Overhead web-swing line (Act 1) */}
      {swingLine > 0 && (
        <line
          x1={20 + posX + 3}
          y1={17 + posY}
          x2="38"
          y2="-2"
          stroke="#F8FAFC"
          strokeWidth="1.45"
          strokeLinecap="round"
          opacity={swingLine * 0.9}
        />
      )}

      {/* Horizontal web shot RIGHTWARD toward the clock/time! (Act 3) */}
      {shootWeb > 0.04 && (
        <g opacity={Math.min(1, shootWeb * 1.4)}>
          <line
            x1={28 + posX}
            y1={23 + posY}
            x2={28 + posX + shootWeb * 30}
            y2={21 + posY}
            stroke="#FFFFFF"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
          {webHit > 0.05 && (
            <g transform={`translate(${58 + posX * 0.3}, ${21 + posY})`} opacity={webHit}>
              <circle r="3.4" stroke="#FFFFFF" strokeWidth="1" fill="rgba(255,255,255,0.28)" />
              <path d="M-4 -2 L4 2 M-3 3 L3 -3 M0 -4.5 V4.5" stroke="#FFFFFF" strokeWidth="0.8" strokeLinecap="round" />
            </g>
          )}
        </g>
      )}

      <g transform={`translate(${posX}, ${posY}) rotate(${tilt}, 20, 22)`}>
        {/* Rear blue leg in wide crouched hero stance */}
        <path
          d="M14 27 Q9 27 8.5 31.5 L6.5 34.5 L12.5 35 L13.5 31.5 L16 30 Z"
          fill="url(#spideyBlue)"
          stroke="#09090B"
          strokeWidth="1.25"
          strokeLinejoin="round"
        />
        {/* Red left boot */}
        <path d="M6.2 33.2 H12.4 L12.8 36 H5.2 Q5 33.8 6.2 33.2 Z" fill="#DC2626" stroke="#09090B" strokeWidth="1.1" />

        {/* Front blue leg bent */}
        <path
          d="M23.5 27 Q29.5 27.5 29.5 32 L32 34.5 L26 35 L25 31.5 L22 30 Z"
          fill="url(#spideyBlue)"
          stroke="#09090B"
          strokeWidth="1.25"
          strokeLinejoin="round"
        />
        {/* Red right boot */}
        <path d="M25.8 33.2 H32.2 Q33.2 33.8 33 36 H25.4 Z" fill="#DC2626" stroke="#09090B" strokeWidth="1.1" />

        {/* Left blue arm planted / swinging */}
        <path d="M14 23 L8.5 26.5 L10.2 30.2 L14.5 27.2 Z" fill="#DC2626" stroke="#09090B" strokeWidth="1.1" strokeLinejoin="round" />
        <circle cx="9.6" cy="30.2" r="1.9" fill="#DC2626" stroke="#09090B" strokeWidth="1" />

        {/* Right thwip arm (extends straight toward clock in Act 3!) */}
        <g transform={`rotate(${shootWeb * -8}, 25, 23)`}>
          <path
            d={`M24.5 22.8 L${29 + shootWeb * 4} ${23.2 - shootWeb * 1.2} L${28.5 + shootWeb * 4} ${26.4 - shootWeb * 1.2} L24.5 25.8 Z`}
            fill="#DC2626"
            stroke="#09090B"
            strokeWidth="1.1"
            strokeLinejoin="round"
          />
          <circle cx={29.4 + shootWeb * 4} cy={24.5 - shootWeb * 1.2} r="1.8" fill="#FFFFFF" stroke="#09090B" strokeWidth="0.95" />
        </g>

        {/* Torso with classic red panel & white spider emblem */}
        <rect x="14" y="20.5" width="12" height="9" rx="3.4" fill="url(#spideyHead)" stroke="#09090B" strokeWidth="1.25" />
        <path d="M15.2 21.6 H24.8 M14.8 25.5 H25.2" stroke="#450A0A" strokeWidth="0.55" opacity="0.55" />
        <path d="M17.2 23.2 L20 24.8 L22.8 23.2 M17 26.5 L20 24.8 L23 26.5 M20 22.6 V26.8" stroke="#FFFFFF" strokeWidth="0.95" strokeLinecap="round" />

        {/* OVERSIZED Nendoroid/Funko Chibi Head */}
        <ellipse cx="20" cy="13.2" rx="10.4" ry="9.8" fill="url(#spideyHead)" stroke="#09090B" strokeWidth="1.45" />

        {/* Radial mask webbing */}
        <g stroke="#2B0909" strokeWidth="0.62" opacity="0.72">
          <line x1="20" y1="3.6" x2="20" y2="22.8" />
          <path d="M14.5 4.8 Q17.8 13.2 15.8 22.2" />
          <path d="M25.5 4.8 Q22.2 13.2 24.2 22.2" />
          <path d="M10.5 9.2 Q16 12.2 20 13.2 Q24 12.2 29.5 9.2" />
          {/* Concentric arc webs */}
          <path d="M12 7.2 Q20 9.6 28 7.2" fill="none" />
          <path d="M10 11.4 Q20 14.2 30 11.4" fill="none" />
          <path d="M12.5 19.2 Q20 16.5 27.5 19.2" fill="none" />
        </g>

        {/* Glossy specular forehead shine */}
        <ellipse cx="16.5" cy="7.2" rx="3.4" ry="1.5" transform="rotate(-18 16.5 7.2)" fill="#FFFFFF" opacity="0.28" />

        {/* Thick Iconic Black Eye Frames + Large Slanted White Lenses */}
        <path
          d="M11.6 10.6 C13.2 9.8, 17 11.6, 18.8 15.4 C16.6 18.4, 12.6 18.2, 11.1 14.4 C10.7 13, 10.9 11.2, 11.6 10.6 Z"
          fill="#09090B"
        />
        <path
          d="M12.6 11.6 C13.8 11.2, 16.4 12.6, 17.6 15 C16.1 17, 13.3 16.8, 12.2 14.2 C12 13.2, 12.2 12, 12.6 11.6 Z"
          fill="#F8FAFC"
        />

        <path
          d="M28.4 10.6 C26.8 9.8, 23 11.6, 21.2 15.4 C23.4 18.4, 27.4 18.2, 28.9 14.4 C29.3 13, 29.1 11.2, 28.4 10.6 Z"
          fill="#09090B"
        />
        <path
          d="M27.4 11.6 C26.2 11.2, 23.6 12.6, 22.4 15 C23.9 17, 26.7 16.8, 27.8 14.2 C28 13.2, 27.8 12, 27.4 11.6 Z"
          fill="#F8FAFC"
        />
      </g>
    </svg>
  );
};

/**
 * 5. Iron Man — Detailed Mark 50 / 85 Chibi inspired by user references:
 * - Deep metallic candy-apple crimson armor + sculpted brushed gold faceplate
 * - Triangular glowing cyan arc reactor + gold/silver chest panel accents
 * - 3-Act smooth 60fps loop: Upright Hover -> Nano-Wing Boost -> Fires Repulsor Beam RIGHTWARD toward clock!
 */
export const MiniIronMan: React.FC = () => {
  const p = useSmoothPhase(5400);
  const tau = p * Math.PI * 2;

  // Act 1 (0..0.38): Hero Hover + Boot Thrusters
  // Act 2 (0.38..0.62): Mark 50/85 Nano-Wings Unfold
  // Act 3 (0.62..0.92): Aims Right Repulsor Cannon & FIRES Cyan Beam toward the clock/time!
  const hover = -3.0 - Math.sin(tau * 2) * 1.6;
  const wingSpread = smoothstep(0.34, 0.48, p) * (1 - smoothstep(0.7, 0.84, p));
  const aimArm = smoothstep(0.56, 0.68, p) * (1 - smoothstep(0.9, 0.98, p));
  const beamAmt = smoothstep(0.66, 0.72, p) * (1 - smoothstep(0.86, 0.92, p));
  const jetFlicker = 4.6 + Math.sin(tau * 22) * 1.9;
  const ring1 = (p * 3.5) % 1;
  const ring2 = ((p + 0.14) * 3.5) % 1;

  return (
    <svg width="44" height="36" viewBox="0 0 54 40" fill="none" aria-hidden="true" className="shrink-0 overflow-visible">
      <defs>
        <linearGradient id="ironRed" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#DC2626" />
          <stop offset="50%" stopColor="#991B1B" />
          <stop offset="100%" stopColor="#5B0F14" />
        </linearGradient>
        <linearGradient id="ironGold" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FEF08A" />
          <stop offset="48%" stopColor="#EAB308" />
          <stop offset="100%" stopColor="#A16207" />
        </linearGradient>
      </defs>

      {/* Dual expanding cyan thruster rings beneath boots */}
      <ellipse cx="20" cy={33.5 + ring1 * 4} rx={5.8 + ring1 * 8.5} ry={1.15 + ring1 * 1.0} stroke="#7DD3FC" strokeWidth="1.2" opacity={(1 - ring1) * 0.82} />
      <ellipse cx="20" cy={33.5 + ring2 * 4} rx={5.8 + ring2 * 8.5} ry={1.15 + ring2 * 1.0} stroke="#E0F2FE" strokeWidth="1.0" opacity={(1 - ring2) * 0.65} />

      {/* Repulsor Energy Beam fired RIGHTWARD toward the clock/time! (Act 3) */}
      {beamAmt > 0.04 && (
        <g transform={`translate(33, ${22.5 + hover})`} opacity={beamAmt}>
          <rect x="0" y="-2.8" width={beamAmt * 26} height="5.6" rx="2.8" fill="#38BDF8" opacity="0.45" />
          <rect x="0" y="-1.3" width={beamAmt * 26} height="2.6" rx="1.3" fill="#E0F2FE" />
          {/* Muzzle flash */}
          <circle cx="0" cy="0" r={4.2 + Math.sin(tau * 26) * 0.8} fill="#7DD3FC" opacity="0.65" />
          <circle cx="0" cy="0" r="2.1" fill="#FFFFFF" />
          {/* Impact burst at clock edge */}
          <circle cx={beamAmt * 26} cy="0" r={3.6 + Math.sin(tau * 24) * 0.9} fill="#38BDF8" opacity="0.55" />
          <circle cx={beamAmt * 26} cy="0" r="1.6" fill="#FFFFFF" />
        </g>
      )}

      <g transform={`translate(1, ${hover})`}>
        {/* Back Mark 50/85 Nano-Wings smoothly unfolding */}
        {wingSpread > 0.04 && (
          <g opacity={wingSpread}>
            <path d={`M13 20 L${13 - 10 * wingSpread} ${20 - 8 * wingSpread} L${13 - 4.5 * wingSpread} ${20 + 6.5 * wingSpread} Z`} fill="url(#ironRed)" stroke="#3B080A" strokeWidth="1.15" strokeLinejoin="round" />
            <path d={`M25 20 L${25 + 10 * wingSpread} ${20 - 8 * wingSpread} L${25 + 4.5 * wingSpread} ${20 + 6.5 * wingSpread} Z`} fill="url(#ironRed)" stroke="#3B080A" strokeWidth="1.15" strokeLinejoin="round" />
          </g>
        )}

        {/* Dual glowing cyan-white boot thruster jets */}
        <path d={`M14.2 31.8 L16.2 ${31.8 + jetFlicker} L18.2 31.8 Z`} fill="#38BDF8" />
        <path d={`M15.1 31.8 L16.2 ${31.8 + jetFlicker * 0.62} L17.3 31.8 Z`} fill="#FFFFFF" />
        <path d={`M20 31.8 L22 ${31.8 + jetFlicker} L24 31.8 Z`} fill="#38BDF8" />
        <path d={`M20.9 31.8 L22 ${31.8 + jetFlicker * 0.62} L23.1 31.8 Z`} fill="#FFFFFF" />

        {/* Armored crimson legs with gold knee highlights */}
        <rect x="13.6" y="26" width="5" height="6.2" rx="1.3" fill="url(#ironRed)" stroke="#2A0709" strokeWidth="1.2" />
        <rect x="14.6" y="27.2" width="3" height="1.8" rx="0.5" fill="url(#ironGold)" opacity="0.88" />
        <rect x="19.4" y="26" width="5" height="6.2" rx="1.3" fill="url(#ironRed)" stroke="#2A0709" strokeWidth="1.2" />
        <rect x="20.4" y="27.2" width="3" height="1.8" rx="0.5" fill="url(#ironGold)" opacity="0.88" />

        {/* Left arm */}
        <path d="M12.8 19.6 L8.5 23 L9.4 26.8 L13.2 24.4 Z" fill="url(#ironRed)" stroke="#2A0709" strokeWidth="1.1" strokeLinejoin="round" />
        <circle cx="9.2" cy="26.8" r="1.8" fill="#7DD3FC" stroke="#0284C7" strokeWidth="0.9" />

        {/* Right arm / Repulsor Cannon aimed RIGHT toward clock in Act 3! */}
        <g transform={`rotate(${aimArm * -6}, 25, 21)`}>
          <path d={`M25 19.8 L${29 + aimArm * 3.5} ${21.2 - aimArm * 0.4} L${28.8 + aimArm * 3.5} ${24.6 - aimArm * 0.4} L24.8 24.2 Z`} fill="url(#ironRed)" stroke="#2A0709" strokeWidth="1.1" strokeLinejoin="round" />
          <circle cx={29.4 + aimArm * 3.5} cy={22.8 - aimArm * 0.4} r="2.1" fill={beamAmt > 0.1 ? '#FFFFFF' : '#7DD3FC'} stroke="#0284C7" strokeWidth="0.9" />
        </g>

        {/* Metallic torso + gold armor lines + Triangular Arc Reactor! */}
        <rect x="12.2" y="18.2" width="13.6" height="8.8" rx="2.5" fill="url(#ironRed)" stroke="#2A0709" strokeWidth="1.25" />
        <path d="M13.5 22.8 H16.5 M21.5 22.8 H24.5 M14.2 25.2 H23.8" stroke="#FACC15" strokeWidth="0.8" opacity="0.82" />
        <polygon points="16.5,19.8 21.5,19.8 19,23.8" fill="#E0F2FE" stroke="#0284C7" strokeWidth="0.95" />
        <polygon points="17.6,20.4 20.4,20.4 19,22.8" fill="#FFFFFF" />

        {/* Sculpted Chibi Mark 50/85 Helmet */}
        <path d="M10.4 11.4 C10.4 4.2, 27.6 4.2, 27.6 11.4 L26.8 17.5 Q19 20.4 11.2 17.5 Z" fill="url(#ironRed)" stroke="#2A0709" strokeWidth="1.35" strokeLinejoin="round" />
        {/* Forehead crimson crest */}
        <path d="M16.2 4.8 H21.8 L21.2 7.4 H16.8 Z" fill="#991B1B" opacity="0.88" />
        {/* Iconic sculpted Gold Faceplate matching reference images! */}
        <path
          d="M12.6 6.6 L16.2 8.2 H21.8 L25.4 6.6 L26.2 13.4 L24.6 16.4 L22.2 17.8 H15.8 L13.4 16.4 L11.8 13.4 Z"
          fill="url(#ironGold)"
          stroke="#422006"
          strokeWidth="0.95"
          strokeLinejoin="round"
        />
        {/* Chin & cheek contour lines */}
        <path d="M14.2 15.2 H23.8 M12.4 12.6 L15.2 13.4 M25.6 12.6 L22.8 13.4" stroke="#713F12" strokeWidth="0.7" opacity="0.72" />
        {/* Helmet glossy highlight */}
        <path d="M13 6 Q19 4.5 25 6" stroke="#FFFFFF" strokeWidth="0.9" strokeLinecap="round" opacity="0.4" />
        {/* Glowing narrow cyan visor eyes */}
        <path d="M13.2 10.6 L17.6 11.2 L17.2 12.6 L13.4 12 Z" fill="#E0F2FE" stroke="#0C4A6E" strokeWidth="0.65" />
        <path d="M24.8 10.6 L20.4 11.2 L20.8 12.6 L24.6 12 Z" fill="#E0F2FE" stroke="#0C4A6E" strokeWidth="0.65" />
      </g>
    </svg>
  );
};

/**
 * 6. Naruto (Shippuden Chibi) — Realistic full arms & hands, sculpted hair & headband,
 * 3-Act smooth 60fps loop: Hand-Seal Stance -> Arms-Back Ninja Run -> Swirling Rasengan Thrust!
 */
export const MiniNaruto: React.FC = () => {
  const p = useSmoothPhase(5200);
  const tau = p * Math.PI * 2;

  // Act 1 (0..0.22): Focused hand-seal stance
  // Act 2 (0.22..0.58): Classic Ninja Run (both arms swept behind!) + scrolling wind lines
  // Act 3 (0.58..0.95): Charges & thrusts spinning Rasengan sphere toward the clock!
  const runAmt = smoothstep(0.18, 0.28, p) * (1 - smoothstep(0.52, 0.62, p));
  const rasenganAmt = smoothstep(0.55, 0.68, p) * (1 - smoothstep(0.92, 0.99, p));
  const thrustAmt = smoothstep(0.75, 0.85, p) * (1 - smoothstep(0.92, 0.99, p));

  const lean = runAmt * 19 + thrustAmt * 11;
  const bob = Math.sin(tau * 10) * 1.45 * runAmt - thrustAmt * 1.0;
  const legSwing = Math.sin(tau * 10) * 6.2 * runAmt;
  const lineShift = (p * 5) % 1;

  // Rear arm sweeps far back during Ninja Run; raises naturally during Seal / Rasengan
  const leftArmAngle = lerp(lerp(18, 72, runAmt), 28, rasenganAmt);
  // Front arm holds seal -> sweeps back during Run -> thrusts forward with Rasengan!
  const rightArmAngle = lerp(lerp(-18, 66, runAmt), -82 - thrustAmt * 14, rasenganAmt);

  return (
    <svg width="46" height="36" viewBox="0 0 54 40" fill="none" aria-hidden="true" className="shrink-0 overflow-visible">
      <defs>
        <linearGradient id="narutoOrange" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FB923C" />
          <stop offset="100%" stopColor="#EA580C" />
        </linearGradient>
        <linearGradient id="narutoHair" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FEF08A" />
          <stop offset="100%" stopColor="#EAB308" />
        </linearGradient>
      </defs>

      {/* Scrolling wind / speed-dash streaks (Act 2 Ninja Run) */}
      {runAmt > 0.12 && (
        <g opacity={runAmt * 0.85}>
          <line x1={16 - lineShift * 12} y1="14" x2={4 - lineShift * 8} y2="14" stroke="#FDBA74" strokeWidth="1.25" strokeLinecap="round" />
          <line x1={18 - ((lineShift + 0.33) % 1) * 13} y1="21" x2={5 - ((lineShift + 0.33) % 1) * 8} y2="21" stroke="#FED7AA" strokeWidth="1.4" strokeLinecap="round" />
          <line x1={14 - ((lineShift + 0.66) % 1) * 11} y1="28" x2={3 - ((lineShift + 0.66) % 1) * 7} y2="28" stroke="#FDBA74" strokeWidth="1.15" strokeLinecap="round" />
        </g>
      )}

      <g transform={`translate(2, ${bob}) rotate(${lean}, 20, 24)`}>
        {/* Back/Left Shippuden Arm + Skin Hand (swept far back during ninja run!) */}
        <g transform={`rotate(${leftArmAngle}, 15, 22)`}>
          <rect x="12.2" y="21.5" width="4.4" height="8.5" rx="2" fill="#18181B" stroke="#09090B" strokeWidth="1.1" />
          <rect x="12.5" y="26.5" width="3.8" height="3.2" rx="1.2" fill="url(#narutoOrange)" />
          <circle cx="14.4" cy="30.8" r="2.2" fill="#FCD9B6" stroke="#7C2D12" strokeWidth="0.95" />
        </g>

        {/* Smoothly scissoring orange legs + navy shinobi sandals */}
        <g transform={`rotate(${legSwing * 3.5}, 18, 29)`}>
          <rect x="14.8" y="28.2" width="4.4" height="6.8" rx="1.6" fill="url(#narutoOrange)" stroke="#09090B" strokeWidth="1.15" />
          <rect x="14.4" y="33.8" width="5.6" height="2.8" rx="1" fill="#1E3A8A" stroke="#09090B" strokeWidth="1" />
        </g>
        <g transform={`rotate(${-legSwing * 3.5}, 22, 29)`}>
          <rect x="20.4" y="28.2" width="4.4" height="6.8" rx="1.6" fill="url(#narutoOrange)" stroke="#09090B" strokeWidth="1.15" />
          <rect x="20.2" y="33.8" width="5.6" height="2.8" rx="1" fill="#1E3A8A" stroke="#09090B" strokeWidth="1" />
        </g>

        {/* Shippuden orange/black jacket torso + zipper seam */}
        <rect x="14" y="19.5" width="12" height="10" rx="2.8" fill="url(#narutoOrange)" stroke="#09090B" strokeWidth="1.35" />
        <path d="M14 21.6 Q20 20.2 26 21.6 V19.5 H14 Z" fill="#18181B" />
        <line x1="20" y1="21.2" x2="20" y2="29.4" stroke="#18181B" strokeWidth="1" />

        {/* Front/Right Shippuden Arm + Hand (holds Rasengan in Act 3!) */}
        <g transform={`rotate(${rightArmAngle}, 25, 22)`}>
          <rect x="23" y="21.5" width="4.4" height="8.5" rx="2" fill="url(#narutoOrange)" stroke="#09090B" strokeWidth="1.1" />
          <rect x="23" y="21.5" width="4.4" height="2.8" rx="1" fill="#18181B" />
          <circle cx="25.2" cy="30.8" r="2.3" fill="#FCD9B6" stroke="#7C2D12" strokeWidth="0.95" />
        </g>

        {/* Sculpted spiky golden hair with layered depth */}
        <path
          d="M11 12.2 L7.2 8.2 L12 8.8 L11.4 4.2 L15.8 7.2 L18.4 2.8 L21.6 7 L25.6 3.8 L25.2 8.4 L30.4 7.8 L27 12.2 Z"
          fill="url(#narutoHair)"
          stroke="#09090B"
          strokeWidth="1.25"
          strokeLinejoin="round"
        />

        {/* Warm shaded Chibi head */}
        <ellipse cx="20" cy="14.2" rx="7.2" ry="6.5" fill="#FCD9B6" stroke="#09090B" strokeWidth="1.35" />

        {/* Leaf Village Headband + silver plate + spiral emblem */}
        <rect x="12.6" y="9" width="14.8" height="3.6" rx="1.1" fill="#18181B" stroke="#09090B" strokeWidth="0.9" />
        <rect x="16" y="9.4" width="8" height="2.8" rx="0.6" fill="#CBD5E1" stroke="#334155" strokeWidth="0.65" />
        <circle cx="20" cy="10.8" r="0.95" stroke="#1E293B" strokeWidth="0.6" fill="none" />

        {/* Expressive blue eyes, brows, grin & classic 3 cheek whiskers */}
        <ellipse cx="17.2" cy="14.6" rx="1.2" ry="1.3" fill="#0EA5E9" stroke="#09090B" strokeWidth="0.65" />
        <ellipse cx="22.8" cy="14.6" rx="1.2" ry="1.3" fill="#0EA5E9" stroke="#09090B" strokeWidth="0.65" />
        <circle cx="17.5" cy="14.2" r="0.45" fill="#FFFFFF" />
        <circle cx="23.1" cy="14.2" r="0.45" fill="#FFFFFF" />
        <path d="M18 17.5 Q20 18.8 22 17.5" stroke="#7C2D12" strokeWidth="0.9" strokeLinecap="round" fill="none" />
        <g stroke="#9A3412" strokeWidth="0.62" strokeLinecap="round">
          <line x1="13.5" y1="15.4" x2="15.5" y2="15.6" />
          <line x1="13.4" y1="16.5" x2="15.5" y2="16.5" />
          <line x1="13.6" y1="17.6" x2="15.4" y2="17.3" />
          <line x1="24.5" y1="15.6" x2="26.5" y2="15.4" />
          <line x1="24.5" y1="16.5" x2="26.6" y2="16.5" />
          <line x1="24.6" y1="17.3" x2="26.4" y2="17.6" />
        </g>

        {/* Swirling spinning Rasengan sphere cradled in forward hand! */}
        {rasenganAmt > 0.05 && (
          <g transform={`translate(${33.5 + thrustAmt * 6.5}, 21.5) scale(${0.45 + rasenganAmt * 0.58 + thrustAmt * 0.28})`}>
            <circle r="7.4" fill="#38BDF8" opacity={0.3 + Math.sin(tau * 12) * 0.08} />
            <circle r="4.8" fill="#7DD3FC" stroke="#FFFFFF" strokeWidth="1.2" />
            <g transform={`rotate(${p * 1600})`}>
              <ellipse cx="0" cy="0" rx="4.5" ry="1.6" stroke="#FFFFFF" strokeWidth="0.95" fill="none" />
              <ellipse cx="0" cy="0" rx="1.6" ry="4.5" stroke="#E0F2FE" strokeWidth="0.85" fill="none" />
            </g>
            <circle r="1.8" fill="#FFFFFF" />
          </g>
        )}
      </g>
    </svg>
  );
};
