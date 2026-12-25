import React, { useRef, useState } from 'react';
import {
  ArrowUp,
  ChevronDown,
  Crosshair,
  Flame,
  Heart,
  RotateCw,
  Shield,
} from 'lucide-react';
import type { HudSnapshot } from '../game/types';

interface MobileControlsProps {
  hud: HudSnapshot;
  onMoveVector: (x: number, y: number) => void;
  onLookDelta: (dx: number, dy: number) => void;
  onFireChange: (active: boolean) => void;
  onJump: () => void;
  onCrouch: () => void;
  onToggleAds: () => void;
  onReload: () => void;
  onDeployGloo: () => void;
  onUseMedkit: () => void;
  onOpenChute: () => void;
}

const MAX_STICK_RADIUS = 44;

export const MobileControls: React.FC<MobileControlsProps> = ({
  hud,
  onMoveVector,
  onLookDelta,
  onFireChange,
  onJump,
  onCrouch,
  onToggleAds,
  onReload,
  onDeployGloo,
  onUseMedkit,
  onOpenChute,
}) => {
  const stickBaseRef = useRef<HTMLDivElement | null>(null);
  const stickPointerId = useRef<number | null>(null);
  const lookPointerId = useRef<number | null>(null);
  const lastLookPos = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const [knobOffset, setKnobOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [fireActive, setFireActive] = useState(false);

  const hasWeapon = hud.slots.some((s) => s !== null);
  const isParachuting = hud.phase === 'parachute';
  const isSprintingStick = -knobOffset.y / MAX_STICK_RADIUS > 0.78;

  const updateStick = (clientX: number, clientY: number) => {
    const base = stickBaseRef.current;
    if (!base) return;
    const rect = base.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const rawX = clientX - cx;
    const rawY = clientY - cy;
    const dist = Math.hypot(rawX, rawY);
    const clamped = Math.min(dist, MAX_STICK_RADIUS);
    const nx = dist > 0.001 ? rawX / dist : 0;
    const ny = dist > 0.001 ? rawY / dist : 0;
    const ox = nx * clamped;
    const oy = ny * clamped;
    setKnobOffset({ x: ox, y: oy });
    // Engine expects forward positive Y
    onMoveVector(ox / MAX_STICK_RADIUS, -oy / MAX_STICK_RADIUS);
  };

  const handleStickDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (stickPointerId.current !== null) return;
    e.stopPropagation();
    stickPointerId.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);
    updateStick(e.clientX, e.clientY);
  };

  const handleStickMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (stickPointerId.current !== e.pointerId) return;
    e.stopPropagation();
    updateStick(e.clientX, e.clientY);
  };

  const handleStickUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (stickPointerId.current !== e.pointerId) return;
    e.stopPropagation();
    stickPointerId.current = null;
    setKnobOffset({ x: 0, y: 0 });
    onMoveVector(0, 0);
  };

  // Full-screen swipe-to-aim look pad (ignores taps on buttons via pointer layering)
  const handleLookDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (lookPointerId.current !== null) return;
    lookPointerId.current = e.pointerId;
    lastLookPos.current = { x: e.clientX, y: e.clientY };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleLookMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (lookPointerId.current !== e.pointerId) return;
    const dx = e.clientX - lastLookPos.current.x;
    const dy = e.clientY - lastLookPos.current.y;
    lastLookPos.current = { x: e.clientX, y: e.clientY };
    onLookDelta(dx, dy);
  };

  const handleLookUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (lookPointerId.current !== e.pointerId) return;
    lookPointerId.current = null;
  };

  const handleFireDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    setFireActive(true);
    onFireChange(true);
  };

  const handleFireUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    setFireActive(false);
    onFireChange(false);
  };

  return (
    <>
      {/* Invisible Full-Viewport Right/Center Swipe Look Pad (multi-touch safe) */}
      <div
        onPointerDown={handleLookDown}
        onPointerMove={handleLookMove}
        onPointerUp={handleLookUp}
        onPointerCancel={handleLookUp}
        className="fixed inset-0 z-[11] pointer-events-auto touch-pad"
        aria-hidden="true"
      />

      {/* Left Thumb Zone: Virtual Analog Joystick + Gloo Wall & Medkit Quick Buttons */}
      <div
        className="fixed z-[15] pointer-events-none flex flex-col-reverse items-start gap-2.5 sm:flex-row sm:items-end sm:gap-3"
        style={{
          left: 'max(14px, env(safe-area-inset-left))',
          bottom: 'max(16px, env(safe-area-inset-bottom))',
        }}
      >
        <div
          ref={stickBaseRef}
          onPointerDown={handleStickDown}
          onPointerMove={handleStickMove}
          onPointerUp={handleStickUp}
          onPointerCancel={handleStickUp}
          className="pointer-events-auto touch-pad relative w-[112px] h-[112px] sm:w-[132px] sm:h-[132px] rounded-full bg-[#0c1017]/55 border-2 border-white/25 flex items-center justify-center"
        >
          {/* Sprint indicator at top of joystick ring */}
          {isSprintingStick && (
            <span className="absolute -top-5 left-1/2 -translate-x-1/2 text-[10px] font-bold tracking-wide text-amber-400">
              SPRINT
            </span>
          )}
          <div className="w-2.5 h-2.5 rounded-full bg-white/20" />
          {/* Movable thumb knob */}
          <div
            className="absolute w-11 h-11 sm:w-14 sm:h-14 rounded-full bg-slate-100/85 border-2 border-amber-400 shadow-lg pointer-events-none"
            style={{
              transform: `translate(${knobOffset.x}px, ${knobOffset.y}px)`,
            }}
          />
        </div>

        {/* Left quick consumables (only on ground combat) */}
        {!isParachuting && (
          <div className="pointer-events-auto flex flex-row sm:flex-col gap-2 pb-0.5 sm:pb-1">
            <button
              onPointerDown={(e) => {
                e.stopPropagation();
                onDeployGloo();
              }}
              disabled={hud.glooWalls <= 0}
              aria-label="Deploy Gloo Wall"
              className="touch-pad w-12 h-12 sm:w-14 sm:h-14 rounded-xl bg-[#0e2233]/88 border border-sky-400/60 active:scale-95 disabled:opacity-40 flex flex-col items-center justify-center text-sky-200 shadow-lg"
            >
              <Shield className="w-4 h-4 text-sky-400" />
              <span className="font-mono-num text-[11px] font-bold text-white leading-none mt-0.5">
                {hud.glooWalls}
              </span>
            </button>

            <button
              onPointerDown={(e) => {
                e.stopPropagation();
                onUseMedkit();
              }}
              disabled={hud.medkits <= 0 || hud.hp >= hud.maxHp || hud.healing}
              aria-label="Use Medkit"
              className="touch-pad w-12 h-12 sm:w-14 sm:h-14 rounded-xl bg-[#0f261b]/88 border border-emerald-400/60 active:scale-95 disabled:opacity-40 flex flex-col items-center justify-center text-emerald-200 shadow-lg"
            >
              <Heart className="w-4 h-4 text-emerald-400" />
              <span className="font-mono-num text-[11px] font-bold text-white leading-none mt-0.5">
                {hud.medkits}
              </span>
            </button>
          </div>
        )}
      </div>

      {/* Right Thumb Zone: Fire / Scope / Jump / Crouch / Reload Cluster */}
      <div
        className="fixed z-[15] pointer-events-none flex flex-col items-end gap-2.5"
        style={{
          right: 'max(14px, env(safe-area-inset-right))',
          bottom: 'max(16px, env(safe-area-inset-bottom))',
        }}
      >
        {isParachuting ? (
          !hud.parachuteOpen && (
            <button
              onPointerDown={(e) => {
                e.stopPropagation();
                onOpenChute();
              }}
              className="pointer-events-auto touch-pad px-5 h-14 rounded-xl bg-amber-500 active:bg-amber-400 text-slate-950 font-display font-bold text-sm shadow-xl"
            >
              Open Chute
            </button>
          )
        ) : (
          <div className="pointer-events-auto grid grid-cols-3 gap-1.5 sm:gap-2 items-end justify-items-center">
            {/* Row 1: Scope & Jump */}
            <div />
            <button
              onPointerDown={(e) => {
                e.stopPropagation();
                onToggleAds();
              }}
              disabled={!hasWeapon}
              aria-label="Toggle Scope"
              className={`touch-pad w-12 h-12 sm:w-14 sm:h-14 rounded-full border flex flex-col items-center justify-center active:scale-95 disabled:opacity-35 shadow-lg ${
                hud.isAds
                  ? 'bg-amber-500 text-slate-950 border-amber-300'
                  : 'bg-[#0c1017]/82 text-white border-white/25'
              }`}
            >
              <Crosshair className="w-5 h-5" />
            </button>

            <button
              onPointerDown={(e) => {
                e.stopPropagation();
                onJump();
              }}
              aria-label="Jump"
              className="touch-pad w-12 h-12 sm:w-14 sm:h-14 rounded-full bg-[#0c1017]/82 border border-white/25 active:scale-95 text-white flex items-center justify-center shadow-lg"
            >
              <ArrowUp className="w-5 h-5" />
            </button>

            {/* Row 2: Reload, Crouch, FIRE */}
            <button
              onPointerDown={(e) => {
                e.stopPropagation();
                onReload();
              }}
              disabled={!hasWeapon}
              aria-label="Reload"
              className="touch-pad w-11 h-11 sm:w-13 sm:h-13 rounded-full bg-[#0c1017]/82 border border-white/25 active:scale-95 disabled:opacity-35 text-amber-300 flex items-center justify-center shadow-lg"
            >
              <RotateCw className="w-4 h-4 sm:w-5 sm:h-5" />
            </button>

            <button
              onPointerDown={(e) => {
                e.stopPropagation();
                onCrouch();
              }}
              aria-label="Toggle Crouch"
              className={`touch-pad w-11 h-11 sm:w-13 sm:h-13 rounded-full border flex items-center justify-center active:scale-95 shadow-lg ${
                hud.isCrouching
                  ? 'bg-slate-200 text-slate-950 border-white'
                  : 'bg-[#0c1017]/82 text-white border-white/25'
              }`}
            >
              <ChevronDown className="w-5 h-5" />
            </button>

            {/* Dominant Primary Fire / Punch Button */}
            <button
              onPointerDown={handleFireDown}
              onPointerUp={handleFireUp}
              onPointerCancel={handleFireUp}
              aria-label={hasWeapon ? 'Fire Weapon' : 'Punch'}
              className={`touch-pad w-[68px] h-[68px] sm:w-[78px] sm:h-[78px] rounded-full border-2 flex flex-col items-center justify-center shadow-2xl transition-transform ${
                fireActive
                  ? 'bg-amber-400 border-white text-slate-950 scale-95'
                  : 'bg-amber-500/92 border-amber-200 text-slate-950'
              }`}
            >
              <Flame className="w-6 h-6 sm:w-7 sm:h-7 fill-current" />
              <span className="font-display font-bold text-[10px] leading-none tracking-wide mt-0.5">
                {hasWeapon ? 'FIRE' : 'PUNCH'}
              </span>
            </button>
          </div>
        )}
      </div>
    </>
  );
};
