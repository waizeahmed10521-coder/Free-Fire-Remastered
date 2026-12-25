import React from 'react';
import { RotateCcw, Home, Play } from 'lucide-react';
import type { GameMode, HudSnapshot } from '../game/types';

interface MatchOverOverlayProps {
  hud: HudSnapshot;
  rpDelta: number;
  onPlayAgain: () => void;
  onReturnLobby: () => void;
  onResume: () => void;
}

function formatTime(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}

function modeLabel(mode: GameMode): string {
  return mode === 'clash' ? 'Clash Squad' : 'Bermuda Classic';
}

export const MatchOverOverlay: React.FC<MatchOverOverlayProps> = ({
  hud,
  rpDelta,
  onPlayAgain,
  onReturnLobby,
  onResume,
}) => {
  if (hud.phase === 'paused') {
    return (
      <div className="fixed inset-0 z-20 bg-black/68 flex items-center justify-center p-4 overflow-y-auto">
        <div className="w-full max-w-sm bg-[#0c1017] border border-white/15 rounded-xl p-5 sm:p-6 shadow-2xl max-h-[90dvh] overflow-y-auto">
          <h2 className="font-display font-bold text-2xl text-white mb-1">Match Paused</h2>
          <p className="text-xs text-slate-400 mb-4 sm:mb-5">
            {modeLabel(hud.mode)} · Alive {hud.aliveCount} · Kills {hud.kills}
          </p>

          <div className="text-xs text-slate-300 space-y-1.5 border-y border-white/10 py-3.5 mb-5">
            <div className="flex justify-between gap-2">
              <span className="text-slate-400">Move / Sprint / Jump</span>
              <span className="font-mono-num text-white text-right">Joystick / WASD</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-400">Aim / Fire / Scope</span>
              <span className="font-mono-num text-white text-right">Swipe / Mouse</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-400">Deploy Gloo Wall</span>
              <span className="font-mono-num text-white text-right">Button / G</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-400">Medkit / Reload / Loot</span>
              <span className="font-mono-num text-white text-right">H / R / E</span>
            </div>
          </div>

          <div className="flex flex-col gap-2.5">
            <button
              onClick={onResume}
              className="w-full min-h-[46px] py-2.5 px-4 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-bold text-sm flex items-center justify-center gap-2 cursor-pointer transition-colors"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>Resume Match</span>
            </button>
            <button
              onClick={onReturnLobby}
              className="w-full min-h-[46px] py-2.5 px-4 rounded-lg bg-[#161d28] hover:bg-[#1f2938] border border-white/12 text-slate-200 font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer transition-colors"
            >
              <Home className="w-4 h-4" />
              <span>Return to Lobby</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (hud.phase !== 'victory' && hud.phase !== 'eliminated') return null;

  const isVictory = hud.phase === 'victory';

  return (
    <div className="fixed inset-0 z-20 bg-black/72 flex items-center justify-center p-4 overflow-y-auto">
      <div className="w-full max-w-lg bg-[#0c1017] border border-white/15 rounded-xl p-5 sm:p-6 md:p-8 shadow-2xl max-h-[90dvh] overflow-y-auto">
        <div className="text-xs font-medium text-slate-400 mb-1">
          {modeLabel(hud.mode)} · Rank #{hud.placement} / {hud.totalCombatants}
        </div>
        <h2
          className={`font-display font-bold text-3xl sm:text-4xl md:text-5xl tracking-wide mb-2 ${
            isVictory ? 'text-amber-400' : 'text-red-400'
          }`}
        >
          {isVictory ? 'BOOYAH!' : 'ELIMINATED'}
        </h2>
        <p className="text-xs sm:text-sm text-slate-300 mb-5 sm:mb-6">
          {isVictory
            ? 'Last survivor standing on Bermuda Island.'
            : 'Better luck on the next drop — deploy Gloo Walls early during firefights.'}
        </p>

        {/* Match Stats Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 border-y border-white/10 py-4 mb-6">
          <div>
            <div className="text-xs text-slate-400">Kills</div>
            <div className="font-mono-num font-bold text-2xl text-white mt-0.5">{hud.kills}</div>
          </div>
          <div>
            <div className="text-xs text-slate-400">Headshots</div>
            <div className="font-mono-num font-bold text-2xl text-red-400 mt-0.5">
              {hud.headshots}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-400">Damage</div>
            <div className="font-mono-num font-bold text-2xl text-amber-300 mt-0.5">
              {hud.damageDealt}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-400">Survived</div>
            <div className="font-mono-num font-bold text-2xl text-slate-100 mt-0.5">
              {formatTime(hud.survivalTime)}
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between text-xs text-slate-300 mb-6">
          <span>Rank Points Change</span>
          <span
            className={`font-mono-num font-bold text-sm ${
              rpDelta >= 0 ? 'text-emerald-400' : 'text-red-400'
            }`}
          >
            {rpDelta >= 0 ? `+${rpDelta}` : rpDelta} RP
          </span>
        </div>

        <div className="flex flex-col sm:flex-row gap-3">
          <button
            onClick={onPlayAgain}
            className="flex-1 py-3 px-5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-bold text-sm flex items-center justify-center gap-2 cursor-pointer transition-colors whitespace-nowrap"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Play Again</span>
          </button>
          <button
            onClick={onReturnLobby}
            className="flex-1 py-3 px-5 rounded-lg bg-[#161d28] hover:bg-[#1f2938] border border-white/12 text-slate-200 font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer transition-colors whitespace-nowrap"
          >
            <Home className="w-4 h-4" />
            <span>Return to Lobby</span>
          </button>
        </div>
      </div>
    </div>
  );
};
