import React, { useState } from 'react';
import {
  Crosshair,
  Gamepad2,
  Heart,
  Pause,
  Shield,
  Volume2,
  VolumeX,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { WEAPONS, type DamageNumber, type HudSnapshot } from '../game/types';
import { Minimap } from './Minimap';
import { MobileControls } from './MobileControls';

interface GameHudProps {
  hud: HudSnapshot;
  damageNumbers: DamageNumber[];
  muted: boolean;
  touchMode: boolean;
  onToggleTouchMode: () => void;
  onToggleMute: () => void;
  onTogglePause: () => void;
  onSwitchSlot: (idx: number) => void;
  onReload: () => void;
  onDeployGloo: () => void;
  onUseMedkit: () => void;
  onToggleAds: () => void;
  onInteractLoot: () => void;
  onJumpFromPlane: () => void;
  onOpenChute: () => void;
  onLockAim: () => void;
  onFirePulse: () => void;
  onTouchMove: (x: number, y: number) => void;
  onTouchLook: (dx: number, dy: number) => void;
  onTouchFire: (active: boolean) => void;
  onTouchJump: () => void;
  onTouchCrouch: () => void;
}

export const GameHud: React.FC<GameHudProps> = ({
  hud,
  damageNumbers,
  muted,
  touchMode,
  onToggleTouchMode,
  onToggleMute,
  onTogglePause,
  onSwitchSlot,
  onReload,
  onDeployGloo,
  onUseMedkit,
  onToggleAds,
  onInteractLoot,
  onJumpFromPlane,
  onOpenChute,
  onLockAim,
  onFirePulse,
  onTouchMove,
  onTouchLook,
  onTouchFire,
  onTouchJump,
  onTouchCrouch,
}) => {
  const [showKeyGuide, setShowKeyGuide] = useState(false);

  const activeSlot = hud.slots[hud.activeSlot];
  const activeWeapon = activeSlot ? WEAPONS[activeSlot.weaponId] : null;
  const hpPct = Math.max(0, Math.min(100, (hud.hp / hud.maxHp) * 100));
  const epPct = Math.max(0, Math.min(100, (hud.ep / hud.maxEp) * 100));

  return (
    <div className="fixed inset-0 z-10 pointer-events-none select-none overflow-hidden">
      {/* Damage Vignette Flash */}
      {hud.damageFlash > 0.02 && (
        <div
          className="fixed inset-0 pointer-events-none"
          style={{
            boxShadow: `inset 0 0 110px rgba(220, 38, 38, ${Math.min(0.68, hud.damageFlash * 0.72)})`,
          }}
        />
      )}

      {/* Out of Safe Zone Warning Tint */}
      {!hud.inSafeZone && hud.phase === 'playing' && (
        <div
          className="fixed inset-0 pointer-events-none"
          style={{
            boxShadow: 'inset 0 0 90px rgba(14, 165, 233, 0.36)',
          }}
        />
      )}

      {/* 4x Sniper Scope Overlay (AWM ADS) */}
      {hud.isScoped && (
        <div className="fixed inset-0 pointer-events-none flex items-center justify-center">
          <div
            className="w-full h-full relative"
            style={{
              background:
                'radial-gradient(circle at center, transparent 27%, rgba(5, 8, 12, 0.96) 29%)',
            }}
          >
            <div className="absolute top-1/2 left-0 right-0 h-px bg-black/80" />
            <div className="absolute left-1/2 top-0 bottom-0 w-px bg-black/80" />
            <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-2 h-2 rounded-full bg-red-500" />
          </div>
        </div>
      )}

      {/* Center Tactical Crosshair */}
      {hud.phase === 'playing' && !hud.isScoped && (
        <div className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none z-[12]">
          <div className="relative w-10 h-10 flex items-center justify-center">
            <span
              className="absolute w-0.5 h-2.5 bg-white shadow"
              style={{ transform: `translateY(${hud.isAds ? -7 : -11}px)` }}
            />
            <span
              className="absolute w-0.5 h-2.5 bg-white shadow"
              style={{ transform: `translateY(${hud.isAds ? 7 : 11}px)` }}
            />
            <span
              className="absolute h-0.5 w-2.5 bg-white shadow"
              style={{ transform: `translateX(${hud.isAds ? -7 : -11}px)` }}
            />
            <span
              className="absolute h-0.5 w-2.5 bg-white shadow"
              style={{ transform: `translateX(${hud.isAds ? 7 : 11}px)` }}
            />
            <span className="w-1 h-1 rounded-full bg-amber-400" />

            {hud.hitMarker !== 'none' && (
              <svg width="28" height="28" viewBox="0 0 28 28" className="absolute">
                <g
                  stroke={
                    hud.hitMarker === 'head'
                      ? '#ef4444'
                      : hud.hitMarker === 'kill'
                        ? '#f59e0b'
                        : '#ffffff'
                  }
                  strokeWidth={hud.hitMarker === 'head' ? '2.6' : '2'}
                  strokeLinecap="round"
                >
                  <line x1="6" y1="6" x2="11" y2="11" />
                  <line x1="22" y1="6" x2="17" y2="11" />
                  <line x1="6" y1="22" x2="11" y2="17" />
                  <line x1="22" y1="22" x2="17" y2="17" />
                </g>
              </svg>
            )}
          </div>

          {(hud.reloading || hud.healing) && (
            <div className="mt-2 w-28 mx-auto bg-[#0c1017]/90 border border-white/15 rounded px-2 py-1 text-center">
              <div className="text-[10px] font-semibold tracking-wide text-slate-200 mb-1">
                {hud.healing ? 'Using Medkit' : 'Reloading'}
              </div>
              <div className="h-1 w-full bg-white/15 rounded overflow-hidden">
                <div
                  className={`h-full ${hud.healing ? 'bg-emerald-400' : 'bg-amber-400'}`}
                  style={{
                    width: `${Math.round((hud.healing ? hud.healProgress : hud.reloadProgress) * 100)}%`,
                  }}
                />
              </div>
            </div>
          )}
        </div>
      )}

      {/* Floating 3D-Projected Damage Numbers */}
      {damageNumbers.map((d) => (
        <div
          key={d.id}
          className="fixed z-[13] pointer-events-none animate-damage-rise font-display font-bold leading-none drop-shadow-[0_2px_4px_rgba(0,0,0,0.85)]"
          style={{
            left: `${d.screenX}px`,
            top: `${d.screenY}px`,
            color: d.headshot ? '#ef4444' : '#fef08a',
            fontSize: d.headshot ? '26px' : '18px',
          }}
        >
          {d.amount}
          {d.headshot && (
            <span className="block text-[10px] tracking-wider text-red-300 text-center">
              HEADSHOT
            </span>
          )}
        </div>
      ))}

      {/* Top-Left: Responsive Minimap Radar */}
      <div
        className="fixed z-[16]"
        style={{
          top: 'max(10px, env(safe-area-inset-top))',
          left: 'max(10px, env(safe-area-inset-left))',
        }}
      >
        <Minimap hud={hud} />
      </div>

      {/* Top-Center: Tactical Announcement / Clash Score / Storm Warning */}
      <div
        className="fixed left-1/2 -translate-x-1/2 z-[14] flex flex-col items-center gap-1.5 w-[min(420px,52vw)] sm:w-auto sm:max-w-md pointer-events-none"
        style={{ top: 'max(10px, env(safe-area-inset-top))' }}
      >
        {hud.mode === 'clash' && (
          <div className="bg-[#0c1017]/90 border border-white/15 rounded-md px-3 sm:px-4 py-1 flex items-center gap-2 sm:gap-4 text-[11px] sm:text-xs font-mono-num whitespace-nowrap">
            <span className="text-amber-400 font-bold">YOU {hud.clashWins}</span>
            <span className="text-slate-400">R{hud.clashRound}</span>
            <span className="text-red-400 font-bold">SQD {hud.clashLosses}</span>
          </div>
        )}

        {hud.announcement && (
          <div className="animate-banner-in bg-[#0c1017]/92 border border-amber-500/40 rounded-md px-2.5 sm:px-4 py-1 text-center">
            <span className="font-display font-bold text-[11px] sm:text-sm tracking-wide text-amber-400 leading-tight block">
              {hud.announcement}
            </span>
          </div>
        )}

        {!hud.inSafeZone && hud.phase === 'playing' && (
          <div className="bg-red-950/90 border border-red-500/50 rounded-md px-2.5 sm:px-3.5 py-1 text-[10px] sm:text-xs font-semibold text-red-200 text-center">
            Outside Safe Zone
          </div>
        )}
      </div>

      {/* Top-Right: Alive / Kills + Touch Toggle + Audio + Pause + Kill Feed */}
      <div
        className="fixed z-[16] flex flex-col items-end gap-1.5"
        style={{
          top: 'max(10px, env(safe-area-inset-top))',
          right: 'max(10px, env(safe-area-inset-right))',
        }}
      >
        <div className="flex items-center gap-1.5 sm:gap-2 pointer-events-auto">
          <div className="bg-[#0c1017]/90 border border-white/12 rounded-md px-2.5 sm:px-3.5 py-1.5 sm:py-2 flex items-center gap-2 sm:gap-3.5 text-[10px] sm:text-xs">
            <div className="flex items-baseline gap-1">
              <span className="hidden sm:inline text-slate-400 font-medium">Alive</span>
              <span className="sm:hidden text-slate-400 font-medium">A</span>
              <span className="font-mono-num font-bold text-sm sm:text-base text-white">
                {hud.aliveCount}
              </span>
            </div>
            <span className="text-white/20">/</span>
            <div className="flex items-baseline gap-1">
              <span className="hidden sm:inline text-slate-400 font-medium">Kills</span>
              <span className="sm:hidden text-slate-400 font-medium">K</span>
              <span className="font-mono-num font-bold text-sm sm:text-base text-amber-400">
                {hud.kills}
              </span>
            </div>
          </div>

          <button
            onClick={onToggleTouchMode}
            aria-label={touchMode ? 'Switch to keyboard controls' : 'Enable touch controls'}
            title={touchMode ? 'Hide touch controls' : 'Show touch controls'}
            className={`min-h-[38px] min-w-[38px] sm:h-10 sm:w-10 rounded-md border flex items-center justify-center transition-colors cursor-pointer ${
              touchMode
                ? 'bg-amber-500/20 border-amber-400 text-amber-300'
                : 'bg-[#0c1017]/90 border-white/12 text-slate-300 hover:bg-[#1a2230]'
            }`}
          >
            <Gamepad2 className="w-4 h-4" />
          </button>

          <button
            onClick={onToggleMute}
            aria-label={muted ? 'Unmute audio' : 'Mute audio'}
            className="min-h-[38px] min-w-[38px] sm:h-10 sm:w-10 rounded-md bg-[#0c1017]/90 border border-white/12 text-slate-200 hover:bg-[#1a2230] flex items-center justify-center transition-colors cursor-pointer"
          >
            {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>

          <button
            onClick={onTogglePause}
            aria-label="Pause match"
            className="min-h-[38px] min-w-[38px] sm:h-10 sm:w-10 rounded-md bg-[#0c1017]/90 border border-white/12 text-slate-200 hover:bg-[#1a2230] flex items-center justify-center transition-colors cursor-pointer"
          >
            <Pause className="w-4 h-4" />
          </button>
        </div>

        {/* Kill Feed (hidden on very narrow portrait phones while touch controls are active to keep viewport clean) */}
        {hud.killFeed.length > 0 && (
          <div className="hidden sm:flex flex-col items-end gap-1 mt-0.5">
            {hud.killFeed.slice(0, 3).map((entry) => (
              <div
                key={entry.id}
                className="bg-[#0c1017]/82 border border-white/10 rounded px-2.5 py-1 text-[11px] flex items-center gap-1.5"
              >
                <span className={entry.isPlayerKiller ? 'text-amber-400 font-bold' : 'text-slate-200 font-medium'}>
                  {entry.killer}
                </span>
                <span className="text-slate-500">[{entry.weapon}]</span>
                {entry.headshot && <span className="text-red-400 font-bold">HS</span>}
                <span className={entry.isPlayerVictim ? 'text-red-400 font-bold' : 'text-slate-300'}>
                  {entry.victim}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Mobile & Tablet Multi-Touch Controls */}
      {touchMode && (hud.phase === 'parachute' || hud.phase === 'playing') && (
        <MobileControls
          hud={hud}
          onMoveVector={onTouchMove}
          onLookDelta={onTouchLook}
          onFireChange={onTouchFire}
          onJump={onTouchJump}
          onCrouch={onTouchCrouch}
          onToggleAds={onToggleAds}
          onReload={onReload}
          onDeployGloo={onDeployGloo}
          onUseMedkit={onUseMedkit}
          onOpenChute={onOpenChute}
        />
      )}

      {/* Cargo Plane Jump HUD (Responsive on Phone / iPad / Desktop) */}
      {hud.phase === 'plane' && (
        <div
          className="fixed left-1/2 -translate-x-1/2 z-[16] w-[min(92vw,580px)] pointer-events-auto bg-[#0c1017]/94 border border-white/15 rounded-lg px-4 sm:px-6 py-3 sm:py-4 flex flex-col sm:flex-row items-center justify-between gap-3 sm:gap-5 shadow-2xl"
          style={{ bottom: 'max(20px, env(safe-area-inset-bottom))' }}
        >
          <div className="flex items-center gap-4 w-full sm:w-auto">
            <div className="shrink-0">
              <div className="text-[11px] text-slate-400">On Plane</div>
              <div className="font-mono-num font-bold text-xl sm:text-2xl text-white">
                {hud.playersOnPlane}
              </div>
            </div>
            <div className="h-8 w-px bg-white/15 shrink-0" />
            <div className="text-xs text-slate-300">
              <div className="font-semibold text-white">Cargo Plane Over Bermuda</div>
              <div className="text-slate-400 text-[11px]">
                All survivors jump from plane — loot guns after landing
              </div>
            </div>
          </div>

          <button
            onClick={onJumpFromPlane}
            className="w-full sm:w-auto min-h-[46px] px-6 py-2.5 rounded-md bg-amber-500 hover:bg-amber-400 active:bg-amber-600 text-slate-950 font-display font-bold text-sm tracking-wide whitespace-nowrap shrink-0 cursor-pointer transition-colors"
          >
            Jump {touchMode ? '' : '(Space)'}
          </button>
        </div>
      )}

      {/* Parachute Drop Altitude HUD */}
      {hud.phase === 'parachute' && (
        <div
          className={`fixed left-1/2 -translate-x-1/2 z-[16] pointer-events-auto bg-[#0c1017]/92 border border-white/15 rounded-lg px-4 sm:px-5 py-2.5 sm:py-3.5 flex items-center gap-3 sm:gap-5 ${
            touchMode ? 'top-[132px] sm:top-[64px]' : 'bottom-8'
          }`}
        >
          <div>
            <div className="text-[10px] sm:text-xs text-slate-400">Altitude</div>
            <div className="font-mono-num font-bold text-lg sm:text-2xl text-amber-400">
              {hud.altitude}m
            </div>
          </div>
          {!touchMode && (
            <>
              <div className="h-8 w-px bg-white/15" />
              <div className="text-xs text-slate-300 space-y-0.5">
                <div className="font-semibold text-white">
                  {hud.parachuteOpen ? 'Parachute Open — Glide to Cover' : 'Freefall — Steer with WASD'}
                </div>
                <div className="text-slate-400">Find weapons after touchdown</div>
              </div>
              {!hud.parachuteOpen && (
                <button
                  onClick={onOpenChute}
                  className="px-4 py-2 rounded-md bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-xs whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                >
                  Open Chute (Space)
                </button>
              )}
            </>
          )}
        </div>
      )}

      {/* Nearby Loot Prompt */}
      {hud.phase === 'playing' && hud.nearbyLoot && (
        <div
          className={`fixed left-1/2 -translate-x-1/2 z-[17] pointer-events-auto ${
            touchMode ? 'bottom-[268px] sm:bottom-[104px]' : 'bottom-36'
          }`}
        >
          <button
            onClick={onInteractLoot}
            className="min-h-[44px] bg-[#0c1017]/94 border border-amber-500/65 hover:bg-[#18202c] rounded-lg px-4 py-2 flex items-center gap-2.5 text-left cursor-pointer transition-colors shadow-xl"
          >
            <span className="font-mono-num font-bold text-xs px-2 py-0.5 rounded bg-amber-500 text-slate-950">
              {touchMode ? 'TAP' : 'E'}
            </span>
            <div>
              <div className="text-xs font-bold text-white whitespace-nowrap">{hud.nearbyLoot.label}</div>
              <div className="text-[10px] sm:text-[11px] text-slate-400 whitespace-nowrap">
                {touchMode ? 'Equip weapon' : hud.nearbyLoot.sublabel}
              </div>
            </div>
          </button>
        </div>
      )}

      {/* Desktop-only Aim Lock Hint */}
      {!touchMode && hud.phase === 'playing' && !hud.pointerLocked && (
        <div className="fixed bottom-[132px] right-4 z-[16] pointer-events-auto hidden md:flex items-center gap-2">
          <button
            onClick={onLockAim}
            className="bg-[#0c1017]/90 border border-amber-500/40 hover:border-amber-400 text-amber-300 text-xs font-medium px-3 py-1.5 rounded-md cursor-pointer transition-colors whitespace-nowrap"
          >
            Click Viewport for Mouse Aim
          </button>
          <button
            onMouseDown={onFirePulse}
            className="bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs px-3.5 py-1.5 rounded-md cursor-pointer transition-colors whitespace-nowrap"
          >
            Fire
          </button>
        </div>
      )}

      {/* Bottom-Center Health / Weapon Bar (Compact centered strip in Touch Mode, Full dock on Desktop) */}
      {hud.phase === 'playing' && (
        touchMode ? (
          <div
            className="fixed left-1/2 -translate-x-1/2 z-[16] pointer-events-auto flex flex-col items-center gap-1.5 w-[min(280px,72vw)] sm:w-[min(320px,38vw)] bottom-[calc(env(safe-area-inset-bottom)+192px)] sm:bottom-[max(14px,env(safe-area-inset-bottom))]"
          >
            {/* Weapon Slot Buttons */}
            <div className="flex items-center justify-center gap-1.5 w-full">
              {hud.slots.every((s) => s === null) ? (
                <div className="px-2.5 py-1 rounded bg-[#0c1017]/88 border border-white/15 text-[10px] font-semibold text-emerald-300 whitespace-nowrap">
                  Fists · Find weapon
                </div>
              ) : (
                hud.slots.map((slot, idx) => {
                  if (!slot) return null;
                  const wDef = WEAPONS[slot.weaponId];
                  const isActive = idx === hud.activeSlot;
                  return (
                    <button
                      key={`${slot.weaponId}_${idx}`}
                      onClick={() => onSwitchSlot(idx)}
                      className={`min-h-[36px] px-2 py-1 rounded-md border text-center cursor-pointer transition-colors whitespace-nowrap ${
                        isActive
                          ? 'bg-[#0c1017]/95 border-amber-400 text-white'
                          : 'bg-[#0c1017]/75 border-white/12 text-slate-300'
                      }`}
                    >
                      <div className="font-display font-bold text-[11px] leading-none">
                        {wDef.name}
                      </div>
                      {isActive && (
                        <div className="font-mono-num text-[9px] text-amber-300 leading-tight mt-0.5">
                          {slot.ammoInMag}/{slot.reserveAmmo}
                        </div>
                      )}
                    </button>
                  );
                })
              )}
            </div>

            {/* Compact HP + EP Strip */}
            <div className="w-full bg-[#0c1017]/88 border border-white/15 rounded-md px-2 py-1.5 flex flex-col gap-1">
              <div className="h-1 w-full bg-white/10 rounded-sm overflow-hidden">
                <div className="h-full bg-amber-400" style={{ width: `${epPct}%` }} />
              </div>
              <div className="relative h-3.5 w-full bg-white/12 rounded-sm overflow-hidden">
                <div
                  className={`h-full transition-all duration-150 ${
                    hpPct < 30 ? 'bg-red-500' : 'bg-slate-100'
                  }`}
                  style={{ width: `${hpPct}%` }}
                />
                <span className="absolute inset-0 flex items-center justify-center font-mono-num text-[10px] font-bold text-slate-950">
                  {hud.hp} / {hud.maxHp}
                </span>
              </div>
            </div>
          </div>
        ) : (
          <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-[16] w-[min(860px,95vw)] pointer-events-auto flex flex-col items-center gap-1.5">
            <button
              onClick={() => setShowKeyGuide((v) => !v)}
              className="bg-[#0c1017]/88 border border-white/12 rounded-t-md px-3 py-0.5 text-[11px] text-slate-300 hover:text-white flex items-center gap-1 cursor-pointer transition-colors"
            >
              {showKeyGuide ? <ChevronDown className="w-3 h-3" /> : <ChevronUp className="w-3 h-3" />}
              <span>{showKeyGuide ? 'Hide Controls' : 'Controls'}</span>
            </button>

            {showKeyGuide && (
              <div className="w-full bg-[#0c1017]/94 border border-white/12 rounded-md px-4 py-2 text-[11px] text-slate-300 flex flex-wrap items-center justify-center gap-x-4 gap-y-1">
                <span>WASD Move</span>
                <span className="text-white/25">·</span>
                <span>Shift Sprint</span>
                <span className="text-white/25">·</span>
                <span>Space Jump</span>
                <span className="text-white/25">·</span>
                <span>C Crouch</span>
                <span className="text-white/25">·</span>
                <span>Left Click Fire</span>
                <span className="text-white/25">·</span>
                <span>Right Click / V Scope</span>
                <span className="text-white/25">·</span>
                <span>G Gloo Wall</span>
                <span className="text-white/25">·</span>
                <span>H Medkit</span>
                <span className="text-white/25">·</span>
                <span>R Reload</span>
                <span className="text-white/25">·</span>
                <span>1-3 Weapons</span>
              </div>
            )}

            <div className="w-full bg-[#0c1017]/92 border border-white/15 rounded-lg px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 shadow-2xl">
              <div className="flex items-center gap-2 shrink-0">
                <button
                  onClick={onDeployGloo}
                  disabled={hud.glooWalls <= 0}
                  className="px-3 py-1.5 rounded-md bg-[#112233] border border-sky-500/40 hover:border-sky-400 disabled:opacity-40 text-left flex items-center gap-2 cursor-pointer transition-colors whitespace-nowrap"
                >
                  <Shield className="w-4 h-4 text-sky-400 shrink-0" />
                  <div>
                    <div className="text-[11px] font-semibold text-sky-200 leading-tight">
                      Gloo (G)
                    </div>
                    <div className="font-mono-num text-xs font-bold text-white leading-tight">
                      x{hud.glooWalls}
                    </div>
                  </div>
                </button>

                <button
                  onClick={onUseMedkit}
                  disabled={hud.medkits <= 0 || hud.hp >= hud.maxHp || hud.healing}
                  className="px-3 py-1.5 rounded-md bg-[#10261c] border border-emerald-500/40 hover:border-emerald-400 disabled:opacity-40 text-left flex items-center gap-2 cursor-pointer transition-colors whitespace-nowrap"
                >
                  <Heart className="w-4 h-4 text-emerald-400 shrink-0" />
                  <div>
                    <div className="text-[11px] font-semibold text-emerald-200 leading-tight">
                      Medkit (H)
                    </div>
                    <div className="font-mono-num text-xs font-bold text-white leading-tight">
                      x{hud.medkits}
                    </div>
                  </div>
                </button>
              </div>

              <div className="flex-1 min-w-[200px] max-w-[280px] flex flex-col gap-1">
                <div className="flex items-center justify-between text-[11px] text-slate-300">
                  <span className="font-medium">
                    Vest Lv.{hud.vestLevel} · Helm Lv.{hud.helmetLevel}
                  </span>
                  <span className="font-mono-num text-amber-300">EP {hud.ep}</span>
                </div>
                <div className="h-1.5 w-full bg-white/10 rounded-sm overflow-hidden">
                  <div
                    className="h-full bg-amber-400 transition-all duration-150"
                    style={{ width: `${epPct}%` }}
                  />
                </div>
                <div className="relative h-4 w-full bg-white/12 rounded-sm overflow-hidden">
                  <div
                    className={`h-full transition-all duration-150 ${
                      hpPct < 30 ? 'bg-red-500' : 'bg-slate-100'
                    }`}
                    style={{ width: `${hpPct}%` }}
                  />
                  <span className="absolute inset-0 flex items-center justify-center font-mono-num text-[11px] font-bold text-slate-950">
                    HP {hud.hp} / {hud.maxHp}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {hud.slots.every((s) => s === null) ? (
                  <div className="px-3 py-1.5 rounded-md border bg-[#151b24] border-white/15 text-left whitespace-nowrap">
                    <div className="text-[10px] font-mono-num text-emerald-400 leading-none mb-0.5">
                      Green dots on map
                    </div>
                    <div className="font-display font-bold text-xs text-white leading-tight">
                      Fists (Find a Gun)
                    </div>
                  </div>
                ) : (
                  hud.slots.map((slot, idx) => {
                    if (!slot) return null;
                    const wDef = WEAPONS[slot.weaponId];
                    const isActive = idx === hud.activeSlot;
                    return (
                      <button
                        key={`${slot.weaponId}_${idx}`}
                        onClick={() => onSwitchSlot(idx)}
                        className={`px-2.5 py-1.5 rounded-md border text-left cursor-pointer transition-colors whitespace-nowrap ${
                          isActive
                            ? 'bg-amber-500/15 border-amber-400 text-white'
                            : 'bg-[#151b24] border-white/10 text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        <div className="text-[10px] font-mono-num text-slate-400 leading-none mb-0.5">
                          {idx + 1} · {wDef.category}
                        </div>
                        <div className="font-display font-bold text-xs leading-tight">
                          {wDef.name}
                        </div>
                      </button>
                    );
                  })
                )}

                {activeSlot && activeWeapon && (
                  <div className="pl-2 border-l border-white/12 flex items-center gap-2">
                    <div className="text-right">
                      <div className="font-mono-num font-bold text-lg leading-none text-white">
                        {activeSlot.ammoInMag}
                        <span className="text-xs text-slate-400 font-normal">
                          /{activeSlot.reserveAmmo}
                        </span>
                      </div>
                      <div className="flex items-center justify-end gap-2 mt-0.5">
                        <button
                          onClick={onReload}
                          className="text-[10px] text-amber-400 hover:text-amber-300 font-semibold cursor-pointer"
                        >
                          Reload (R)
                        </button>
                        <button
                          onClick={onToggleAds}
                          className="text-[10px] text-slate-300 hover:text-white font-semibold flex items-center gap-0.5 cursor-pointer"
                        >
                          <Crosshair className="w-3 h-3" />
                          <span>Scope</span>
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        )
      )}
    </div>
  );
};
