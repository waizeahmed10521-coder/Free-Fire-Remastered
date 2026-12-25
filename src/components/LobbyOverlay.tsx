import React from 'react';
import { Play, Volume2, VolumeX } from 'lucide-react';
import {
  CHARACTERS,
  getRankInfo,
  type CareerStats,
  type CharacterId,
  type GameMode,
} from '../game/types';

interface LobbyOverlayProps {
  selectedChar: CharacterId;
  selectedMode: GameMode;
  stats: CareerStats;
  muted: boolean;
  onSelectChar: (id: CharacterId) => void;
  onSelectMode: (mode: GameMode) => void;
  onStartMatch: () => void;
  onToggleMute: () => void;
}

const CHAR_ORDER: CharacterId[] = ['kelly', 'alok', 'hayato', 'moco'];

export const LobbyOverlay: React.FC<LobbyOverlayProps> = ({
  selectedChar,
  selectedMode,
  stats,
  muted,
  onSelectChar,
  onSelectMode,
  onStartMatch,
  onToggleMute,
}) => {
  const activeChar = CHARACTERS[selectedChar];
  const rank = getRankInfo(stats.rankPoints);

  return (
    <div className="fixed inset-0 z-10 pointer-events-none select-none flex flex-col justify-between p-5 md:p-7">
      {/* Top Bar: Brand Wordmark — Unboxed Career Metadata — Audio Toggle */}
      <header className="w-full flex items-center justify-between gap-8 pointer-events-auto">
        <div className="font-display font-bold text-2xl tracking-wider text-white whitespace-nowrap shrink-0 drop-shadow-[0_2px_6px_rgba(0,0,0,0.65)]">
          FREE FIRE
        </div>

        <div className="hidden sm:flex items-center gap-3 text-xs font-medium text-slate-200 bg-[#0c1017]/88 border border-white/12 rounded-md px-4 py-2 whitespace-nowrap">
          <span style={{ color: rank.color }} className="font-bold">
            {rank.tier}
          </span>
          <span className="text-white/25" aria-hidden="true">·</span>
          <span className="font-mono-num">{stats.rankPoints} RP</span>
          <span className="text-white/25" aria-hidden="true">·</span>
          <span className="font-mono-num">{stats.booyahs} Booyahs</span>
          <span className="text-white/25" aria-hidden="true">·</span>
          <span className="font-mono-num">{stats.totalKills} Kills</span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={onToggleMute}
            aria-label={muted ? 'Unmute audio' : 'Mute audio'}
            className="h-10 px-3 rounded-md bg-[#0c1017]/88 border border-white/12 text-slate-200 hover:bg-[#19212e] flex items-center gap-2 text-xs font-medium cursor-pointer transition-colors whitespace-nowrap"
          >
            {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            <span>{muted ? 'Muted' : 'Sound On'}</span>
          </button>
        </div>
      </header>

      {/* Center stays 100% open for the live 3D Character & Bermuda Clock Tower Showcase */}

      {/* Bottom Unified Lobby Dock */}
      <div className="w-full max-w-[980px] mx-auto pointer-events-auto bg-[#0c1017]/92 border border-white/15 rounded-xl p-4 md:p-5 shadow-2xl">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          {/* Operator Selector + Active Perk */}
          <div className="flex-1 min-w-0">
            <div className="flex items-baseline justify-between gap-4 mb-2.5">
              <div className="flex items-baseline gap-2.5 min-w-0">
                <h1 className="font-display font-bold text-xl text-white truncate">
                  {activeChar.name}
                </h1>
                <span className="text-xs text-slate-400 whitespace-nowrap">
                  {activeChar.role} · {activeChar.perkName}
                </span>
              </div>
              <span className="hidden md:inline text-xs text-slate-300 truncate">
                {activeChar.perkSummary}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {CHAR_ORDER.map((id) => {
                const c = CHARACTERS[id];
                const selected = id === selectedChar;
                return (
                  <button
                    key={id}
                    onClick={() => onSelectChar(id)}
                    className={`px-3 py-2 rounded-lg border text-left transition-colors cursor-pointer ${
                      selected
                        ? 'bg-[#18202c] border-amber-400 text-white'
                        : 'bg-[#10151e] border-white/10 text-slate-300 hover:border-white/25 hover:text-white'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className="w-2.5 h-2.5 rounded-sm shrink-0"
                        style={{ backgroundColor: c.uiAccent }}
                      />
                      <span className="font-display font-bold text-sm truncate">
                        {c.name}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-400 truncate mt-0.5">
                      {c.perkName}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Mode Selector + Dominant Primary CTA */}
          <div className="flex flex-col sm:flex-row lg:flex-col items-stretch gap-2.5 lg:w-[270px] shrink-0">
            <div className="grid grid-cols-2 gap-1 p-1 bg-[#141a24] border border-white/10 rounded-lg">
              <button
                onClick={() => onSelectMode('bermuda')}
                className={`px-2.5 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  selectedMode === 'bermuda'
                    ? 'bg-slate-100 text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Bermuda (20)
              </button>
              <button
                onClick={() => onSelectMode('clash')}
                className={`px-2.5 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  selectedMode === 'clash'
                    ? 'bg-slate-100 text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Clash Squad
              </button>
            </div>

            <button
              onClick={onStartMatch}
              className="w-full py-3 px-6 rounded-lg bg-amber-500 hover:bg-amber-400 active:bg-amber-600 text-slate-950 font-display font-bold text-base tracking-wide flex items-center justify-center gap-2 cursor-pointer transition-colors whitespace-nowrap"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>Start Match</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
