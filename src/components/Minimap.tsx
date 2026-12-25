import React from 'react';
import { LANDMARKS, type HudSnapshot } from '../game/types';
import { ISLAND_RADIUS } from '../game/world';

interface MinimapProps {
  hud: HudSnapshot;
}

const SIZE = 148;
const HALF = SIZE / 2;
const SCALE = (HALF - 10) / ISLAND_RADIUS;

function toMap(x: number, z: number): { mx: number; my: number } {
  return {
    mx: HALF + x * SCALE,
    my: HALF + z * SCALE,
  };
}

export const Minimap: React.FC<MinimapProps> = ({ hud }) => {
  const player = toMap(hud.playerPos.x, hud.playerPos.z);
  const currZ = toMap(hud.zoneCurrent.x, hud.zoneCurrent.z);
  const nextZ = toMap(hud.zoneNext.x, hud.zoneNext.z);

  // Player yaw: 0 faces -Z (North / Up on minimap)
  const deg = (-hud.playerPos.yaw * 180) / Math.PI;

  return (
    <div className="pointer-events-none select-none flex flex-col gap-1">
      <div className="relative w-[96px] h-[96px] sm:w-[122px] sm:h-[122px] lg:w-[148px] lg:h-[148px] rounded-lg overflow-hidden bg-[#0c1a26]/92 border border-white/15 shadow-lg">
        <svg className="w-full h-full block" viewBox={`0 0 ${SIZE} ${SIZE}`}>
          {/* Bermuda Island landmass silhouette */}
          <circle
            cx={HALF}
            cy={HALF}
            r={ISLAND_RADIUS * SCALE * 0.96}
            fill="#283d2c"
            stroke="#c9b484"
            strokeWidth="2.5"
          />
          {/* Dirt road crosshairs */}
          <line x1={HALF} y1={14} x2={HALF} y2={SIZE - 14} stroke="#5a5646" strokeWidth="1.2" opacity="0.7" />
          <line x1={14} y1={HALF} x2={SIZE - 14} y2={HALF} stroke="#5a5646" strokeWidth="1.2" opacity="0.7" />

          {/* Landmark markers */}
          {LANDMARKS.map((lm) => {
            const p = toMap(lm.x, lm.z);
            return (
              <g key={lm.name}>
                <rect x={p.mx - 2} y={p.my - 2} width={4} height={4} fill="#cbd5e1" opacity="0.55" />
                <text
                  x={p.mx}
                  y={p.my - 5}
                  textAnchor="middle"
                  fill="#e2e8f0"
                  fontSize="6.5"
                  fontWeight="600"
                  opacity="0.72"
                >
                  {lm.name.split(' ')[0]}
                </text>
              </g>
            );
          })}

          {/* Next Safe Zone (White dashed) */}
          <circle
            cx={nextZ.mx}
            cy={nextZ.my}
            r={Math.max(2, hud.zoneNext.radius * SCALE)}
            fill="none"
            stroke="#ffffff"
            strokeWidth="1.2"
            strokeDasharray="3 2"
            opacity="0.85"
          />

          {/* Current Safe Zone (Electric Blue) */}
          <circle
            cx={currZ.mx}
            cy={currZ.my}
            r={Math.max(2, hud.zoneCurrent.radius * SCALE)}
            fill="none"
            stroke="#38bdf8"
            strokeWidth="2"
          />

          {/* Enemy gunshot / Moco blips, Airdrops, & nearby Weapons while unarmed */}
          {hud.radarBlips.map((b, i) => {
            const p = toMap(b.x, b.z);
            if (b.type === 'airdrop') {
              return (
                <polygon
                  key={`air_${i}`}
                  points={`${p.mx},${p.my - 4.5} ${p.mx + 4.5},${p.my} ${p.mx},${p.my + 4.5} ${p.mx - 4.5},${p.my}`}
                  fill="#facc15"
                  stroke="#0b0e13"
                  strokeWidth="1"
                />
              );
            }
            if (b.type === 'loot') {
              return (
                <rect
                  key={`l_${i}`}
                  x={p.mx - 1.8}
                  y={p.my - 1.8}
                  width={3.6}
                  height={3.6}
                  fill="#22c55e"
                  opacity="0.9"
                />
              );
            }
            return (
              <circle
                key={`e_${i}`}
                cx={p.mx}
                cy={p.my}
                r={b.spotted ? 3.2 : 2.3}
                fill={b.spotted ? '#ef4444' : '#f97316'}
                stroke="#0b0e13"
                strokeWidth="0.8"
              />
            );
          })}

          {/* Player FOV cone & arrow */}
          <g transform={`translate(${player.mx}, ${player.my}) rotate(${deg})`}>
            <polygon points="0,0 -11,-22 11,-22" fill="#f59e0b" opacity="0.24" />
            <polygon points="0,-5.5 4,4.5 0,2 -4,4.5" fill="#f59e0b" stroke="#0b0e13" strokeWidth="0.9" />
          </g>
        </svg>

        {/* Compass N label */}
        <span className="absolute top-0.5 left-1/2 -translate-x-1/2 text-[9px] sm:text-[10px] font-mono-num font-bold text-white/80">
          N
        </span>
      </div>

      {/* Zone & Location Strip */}
      <div className="bg-[#0c1017]/88 border border-white/12 rounded-md px-2 py-1 text-[10px] sm:text-xs flex items-center justify-between gap-1.5 w-[96px] sm:w-[122px] lg:w-[148px]">
        <span className="hidden sm:inline text-slate-300 font-medium truncate">
          {hud.currentLandmark.split(' ')[0]}
        </span>
        <span
          className={`font-mono-num font-bold whitespace-nowrap mx-auto sm:mx-0 ${
            !hud.inSafeZone
              ? 'text-red-400'
              : hud.zoneShrinking
                ? 'text-sky-400'
                : 'text-amber-400'
          }`}
        >
          {hud.zoneShrinking ? `Z ${hud.zoneTimer}s` : `Z${hud.zonePhase} ${hud.zoneTimer}s`}
        </span>
      </div>
    </div>
  );
};
