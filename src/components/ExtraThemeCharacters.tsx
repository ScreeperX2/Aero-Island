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

/** 1. Hollow Knight — Idle, Walk, Windup, Big Nail Sword Slash & Leap (5 frames) */
export const MiniHollowKnight: React.FC = () => {
  const f = useFrameLoop(5, 220);
  const bob = [0, -1, 0, -2, -4.5][f];
  const lean = [0, 5, -6, 12, -4][f];
  const cloakSpread = [0, 3, 2, 7, 6][f];

  return (
    <svg width="36" height="32" viewBox="0 0 44 38" fill="none" aria-hidden="true" className="shrink-0">
      <g transform={`translate(0, ${bob}) rotate(${lean}, 20, 22)`}>
        {/* Soul particles */}
        {(f === 1 || f === 4) && (
          <>
            <circle cx="9" cy="11" r="1.2" fill="#BAE6FD" opacity="0.85" />
            <circle cx="31" cy="9" r="1.1" fill="#E0F2FE" opacity="0.75" />
          </>
        )}
        {/* Dark indigo cloak */}
        <path
          d={`M13 18 C${9 - cloakSpread * 0.5} 22, ${7 - cloakSpread * 0.7} 27, ${8 - cloakSpread * 0.4} 31 L14 29 L19 31 L24 29 L${28 + cloakSpread * 0.4} 30 C${29 + cloakSpread * 0.5} 25, 26 21, 24 18 Z`}
          fill="#1E293B"
          stroke="#020617"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
        {/* Legs */}
        <line x1="17" y1="28" x2={f === 1 ? 14 : f === 3 ? 13 : 16} y2="34" stroke="#020617" strokeWidth="2.1" strokeLinecap="round" />
        <line x1="22" y1="28" x2={f === 1 ? 25 : f === 3 ? 27 : 23} y2="34" stroke="#020617" strokeWidth="2.1" strokeLinecap="round" />
        {/* Nail Sword */}
        {f === 0 && <line x1="24" y1="24" x2="34" y2="31" stroke="#E2E8F0" strokeWidth="2.2" strokeLinecap="round" />}
        {f === 1 && <line x1="24" y1="24" x2="36" y2="30" stroke="#E2E8F0" strokeWidth="2.2" strokeLinecap="round" />}
        {f === 2 && <line x1="15" y1="22" x2="4" y2="14" stroke="#F8FAFC" strokeWidth="2.3" strokeLinecap="round" />}
        {f === 3 && (
          <>
            <line x1="22" y1="21" x2="36" y2="23" stroke="#FFFFFF" strokeWidth="2.4" strokeLinecap="round" />
            <path d="M26 7 Q41 19 29 33" stroke="#FFFFFF" strokeWidth="3.2" strokeLinecap="round" opacity="0.92" />
            <path d="M24 9 Q37 19 27 31" stroke="#93C5FD" strokeWidth="1.8" strokeLinecap="round" opacity="0.85" />
          </>
        )}
        {f === 4 && <line x1="19" y1="24" x2="10" y2="32" stroke="#E2E8F0" strokeWidth="2.2" strokeLinecap="round" />}
        {/* Iconic horned pale mask */}
        <path
          d="M14 14 V6 C14 4, 15.5 3.5, 16.5 6 L17.5 8 H22.5 L23.5 6 C24.5 3.5, 26 4, 26 6 V14 C26 18.2, 23.2 19.6, 20 19.6 C16.8 19.6, 14 18.2, 14 14 Z"
          fill="#F8FAFC"
          stroke="#0F172A"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
        {/* Hollow black eyes */}
        <ellipse cx="17.5" cy="14" rx="2.1" ry="2.6" fill="#09090B" />
        <ellipse cx="22.8" cy="14" rx="2.1" ry="2.6" fill="#09090B" />
      </g>
    </svg>
  );
};

/** 2. Pac-Man & Blinky — Arcade Chomp Chase & Power Turnaround (5 frames) */
export const MiniPacMan: React.FC = () => {
  const f = useFrameLoop(5, 210);
  const powerTurn = f === 4;
  const mouth = [36, 20, 4, 34, 32][f];
  const pacX = [25, 26.5, 27.5, 26, 28][f];
  const ghostX = [8, 9, 10, 8.5, 10][f];

  const rad = (mouth * Math.PI) / 180;
  const r = 8.5;
  const pacPath = powerTurn
    ? `M${pacX} 16 L${pacX - r * Math.cos(rad)} ${16 - r * Math.sin(rad)} A${r} ${r} 0 1 1 ${pacX - r * Math.cos(rad)} ${16 + r * Math.sin(rad)} Z`
    : `M${pacX} 16 L${pacX + r * Math.cos(rad)} ${16 - r * Math.sin(rad)} A${r} ${r} 0 1 0 ${pacX + r * Math.cos(rad)} ${16 + r * Math.sin(rad)} Z`;

  return (
    <svg width="46" height="30" viewBox="0 0 48 32" fill="none" aria-hidden="true" className="shrink-0">
      {/* Blinky (turns scared blue on frame 5!) */}
      <g transform={`translate(${ghostX}, 8)`}>
        <path
          d="M0 15 V7 C0 2.8, 3 0, 7 0 C11 0, 14 2.8, 14 7 V15 L11.5 13 L9.3 15 L7 13 L4.7 15 L2.5 13 Z"
          fill={powerTurn ? '#2563EB' : '#EF4444'}
          stroke="#050814"
          strokeWidth="1.2"
        />
        {powerTurn ? (
          <>
            <circle cx="4.8" cy="6.2" r="1.3" fill="#FFFFFF" />
            <circle cx="9.2" cy="6.2" r="1.3" fill="#FFFFFF" />
            <path d="M2.5 10.5 L4.2 9.2 L5.8 10.5 L7.5 9.2 L9.2 10.5 L11 9.2" stroke="#E0F2FE" strokeWidth="1.2" strokeLinecap="round" />
          </>
        ) : (
          <>
            <circle cx="5.2" cy="6" r="2.1" fill="#FFFFFF" />
            <circle cx="10.2" cy="6" r="2.1" fill="#FFFFFF" />
            <circle cx="6" cy="6" r="1" fill="#1D4ED8" />
            <circle cx="11" cy="6" r="1" fill="#1D4ED8" />
          </>
        )}
      </g>

      {/* Power aura on turnaround */}
      {powerTurn && <circle cx={pacX} cy="16" r="10.5" fill="#FDE047" opacity="0.22" />}

      {/* Pac-Man */}
      <path d={pacPath} fill="#FACC15" stroke="#713F12" strokeWidth="1.15" strokeLinejoin="round" />
      <circle cx={powerTurn ? pacX + 1.5 : pacX - 1.2} cy="11.2" r="1.1" fill="#18181B" />

      {/* Pellet / bite spark */}
      {(f === 0 || f === 3) && <circle cx="41" cy="16" r="2.1" fill="#FEF08A" />}
      {f === 1 && (
        <>
          <line x1="36" y1="12" x2="39" y2="10" stroke="#FFFFFF" strokeWidth="1.2" strokeLinecap="round" />
          <line x1="37" y1="16" x2="41" y2="16" stroke="#FEF08A" strokeWidth="1.3" strokeLinecap="round" />
          <line x1="36" y1="20" x2="39" y2="22" stroke="#FFFFFF" strokeWidth="1.2" strokeLinecap="round" />
        </>
      )}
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

/** 4. Spider-Man — Web-Swing & Crouch Animation (5 frames, PS4 White-Spider Chibi) */
export const MiniSpiderMan: React.FC = () => {
  const f = useFrameLoop(5, 220);
  const bob = [3, 1, -2.5, -4, 3][f];
  const tilt = [0, -8, 14, -18, 0][f];

  return (
    <svg width="34" height="34" viewBox="0 0 38 38" fill="none" aria-hidden="true" className="shrink-0">
      {/* Web line on shot/swing/apex */}
      {(f === 1 || f === 2 || f === 3) && (
        <line
          x1={f === 1 ? 25 : 20}
          y1={f === 1 ? 21 : 12}
          x2={f === 3 ? 6 : 35}
          y2="1"
          stroke="#F8FAFC"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
      )}
      <g transform={`translate(0, ${bob}) rotate(${tilt}, 19, 20)`}>
        {/* Legs */}
        <path d="M14 27 L9 32 L14 33" stroke="#2563EB" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M23 27 L29 31 L24 33" stroke="#DC2626" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
        {/* Torso with white spider emblem */}
        <rect x="13" y="19" width="12" height="10" rx="4" fill="#DC2626" stroke="#09090B" strokeWidth="1.5" />
        <path d="M14.5 23 L19 25 L23.5 23 M15.5 27 L19 25 L22.5 27" stroke="#FFFFFF" strokeWidth="1.1" strokeLinecap="round" />
        {/* Round Chibi Head */}
        <circle cx="19" cy="13" r="8.2" fill="#EF4444" stroke="#09090B" strokeWidth="1.6" />
        {/* Subtle web lines */}
        <path d="M19 5 V21 M11 13 H27 M13.5 7.5 Q19 13 24.5 18.5 M24.5 7.5 Q19 13 13.5 18.5" stroke="#450A0A" strokeWidth="0.7" opacity="0.65" />
        {/* Iconic white eyes */}
        <path d="M12.6 11.4 Q15.2 10.6 17.8 14 Q14.4 15.8 12.6 11.4 Z" fill="#FFFFFF" stroke="#09090B" strokeWidth="1.25" />
        <path d="M25.4 11.4 Q22.8 10.6 20.2 14 Q23.6 15.8 25.4 11.4 Z" fill="#FFFFFF" stroke="#09090B" strokeWidth="1.25" />
      </g>
    </svg>
  );
};

/** 5. Iron Man — Upright Repulsor Flight & Idle (5 frames, Mark 50 / 85 Chibi) */
export const MiniIronMan: React.FC = () => {
  const f = useFrameLoop(5, 210);
  const hover = [0, -2.5, -4, -5, -3][f];
  const flying = f >= 1;

  return (
    <svg width="34" height="34" viewBox="0 0 38 38" fill="none" aria-hidden="true" className="shrink-0">
      {/* Wind ring on blaster/wing/hover */}
      {f >= 2 && (
        <ellipse cx="19" cy="34" rx={f === 3 ? 12 : 9.5} ry="2" stroke="#7DD3FC" strokeWidth="1.35" opacity="0.82" />
      )}
      <g transform={`translate(0, ${hover})`}>
        {/* Nano-wings boost on frames 3 & 4 */}
        {(f === 2 || f === 3) && (
          <>
            <path d="M12 19 L4 13 L8 25 Z" fill="#B91C1C" stroke="#09090B" strokeWidth="1.3" strokeLinejoin="round" />
            <path d="M26 19 L34 13 L30 25 Z" fill="#B91C1C" stroke="#09090B" strokeWidth="1.3" strokeLinejoin="round" />
          </>
        )}
        {/* Boot thrusters */}
        {flying && (
          <>
            <path d="M14.5 31 L16 36.5 L17.5 31 Z" fill="#38BDF8" />
            <path d="M20.5 31 L22 36.5 L23.5 31 Z" fill="#38BDF8" />
          </>
        )}
        {/* Legs */}
        <rect x="13.8" y="25" width="4.4" height="6.2" rx="1.4" fill="#DC2626" stroke="#09090B" strokeWidth="1.3" />
        <rect x="19.8" y="25" width="4.4" height="6.2" rx="1.4" fill="#DC2626" stroke="#09090B" strokeWidth="1.3" />
        {/* Torso + Arc Reactor */}
        <rect x="12.5" y="17.5" width="13" height="8.5" rx="2.5" fill="#DC2626" stroke="#09090B" strokeWidth="1.5" />
        <circle cx="19" cy="21.4" r="2.2" fill="#E0F2FE" stroke="#0284C7" strokeWidth="1" />
        {/* Repulsor blast palm on frame 3 */}
        {f === 2 && (
          <>
            <line x1="12" y1="21" x2="6.5" y2="21.5" stroke="#DC2626" strokeWidth="3.2" strokeLinecap="round" />
            <circle cx="5.5" cy="21.5" r="2.8" fill="#7DD3FC" />
          </>
        )}
        {/* Helmet */}
        <rect x="11.5" y="4.5" width="15" height="13.5" rx="4.2" fill="#DC2626" stroke="#09090B" strokeWidth="1.6" />
        <path d="M14 6.5 H24 L25 14.5 Q19 17.5 13 14.5 Z" fill="#FACC15" stroke="#09090B" strokeWidth="1.2" />
        {/* Glowing cyan visor eyes */}
        <rect x="14.2" y="10.4" width="3.8" height="1.7" rx="0.6" fill="#E0F2FE" />
        <rect x="20" y="10.4" width="3.8" height="1.7" rx="0.6" fill="#E0F2FE" />
      </g>
    </svg>
  );
};

/** 6. Naruto — Ninja Run & Rasengan Dash Animation (5 frames, Shippuden Chibi) */
export const MiniNaruto: React.FC = () => {
  const f = useFrameLoop(5, 200);
  const runLean = [0, 14, 18, 6, 12][f];
  const rasengan = f === 3 || f === 4;

  return (
    <svg width="36" height="34" viewBox="0 0 40 36" fill="none" aria-hidden="true" className="shrink-0">
      {/* Speed dash lines on frame 3 */}
      {f === 2 && (
        <>
          <line x1="2" y1="14" x2="10" y2="14" stroke="#FDBA74" strokeWidth="1.3" strokeLinecap="round" opacity="0.8" />
          <line x1="1" y1="19" x2="9" y2="19" stroke="#FED7AA" strokeWidth="1.4" strokeLinecap="round" opacity="0.85" />
          <line x1="3" y1="24" x2="10" y2="24" stroke="#FDBA74" strokeWidth="1.2" strokeLinecap="round" opacity="0.7" />
        </>
      )}
      <g transform={`translate(0, ${f === 2 ? -1.5 : 0}) rotate(${runLean}, 18, 22)`}>
        {/* Shippuden orange/black jacket */}
        <rect x="13" y="18" width="11" height="9.5" rx="2.6" fill="#F97316" stroke="#09090B" strokeWidth="1.4" />
        <rect x="13" y="18" width="11" height="3.2" rx="1" fill="#18181B" />
        {/* Legs */}
        <line x1="16" y1="27" x2={f === 1 || f === 2 ? 12 : 15} y2="33" stroke="#F97316" strokeWidth="3.2" strokeLinecap="round" />
        <line x1="21" y1="27" x2={f === 1 || f === 2 ? 26 : 22} y2="33" stroke="#F97316" strokeWidth="3.2" strokeLinecap="round" />
        {/* Spiky blonde hair */}
        <path
          d="M11 11 L8 8 L12.5 8.5 L12 4.5 L16 7 L18.5 3.5 L21 7 L25 4.5 L24.5 8.5 L29 8 L26 11 Z"
          fill="#FDE047"
          stroke="#09090B"
          strokeWidth="1.2"
          strokeLinejoin="round"
        />
        {/* Face */}
        <circle cx="18.5" cy="13.5" r="6.2" fill="#FED7AA" stroke="#09090B" strokeWidth="1.4" />
        {/* Leaf headband */}
        <rect x="12.2" y="9" width="12.6" height="3.2" rx="1" fill="#18181B" />
        <rect x="15.5" y="9.4" width="6" height="2.4" rx="0.5" fill="#CBD5E1" />
        {/* Eyes & whiskers */}
        <circle cx="16.2" cy="14" r="0.95" fill="#09090B" />
        <circle cx="20.8" cy="14" r="0.95" fill="#09090B" />
        <path d="M13.6 15.2 H15.2 M21.8 15.2 H23.4" stroke="#9A3412" strokeWidth="0.7" />
        {/* Rasengan sphere! */}
        {rasengan && (
          <g transform={`translate(${f === 4 ? 32 : 29.5}, 21)`}>
            <circle r={f === 4 ? 6.2 : 4.8} fill="#38BDF8" opacity="0.34" />
            <circle r={f === 4 ? 4.3 : 3.4} fill="#7DD3FC" stroke="#FFFFFF" strokeWidth="1.2" />
            <circle r="1.8" fill="#FFFFFF" />
          </g>
        )}
      </g>
    </svg>
  );
};
