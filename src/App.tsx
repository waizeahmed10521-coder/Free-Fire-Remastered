import { useCallback, useEffect, useRef, useState } from 'react';
import { GameHud } from './components/GameHud';
import { LobbyOverlay } from './components/LobbyOverlay';
import { MatchOverOverlay } from './components/MatchOverOverlay';
import { soundEngine } from './game/audio';
import { FreeFireEngine } from './game/engine';
import {
  loadCareerStats,
  saveCareerStats,
  type CareerStats,
  type CharacterId,
  type DamageNumber,
  type GameMode,
  type HudSnapshot,
} from './game/types';

function detectTouchDevice(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia?.('(pointer: coarse)').matches ||
    navigator.maxTouchPoints > 0 ||
    window.innerWidth < 900
  );
}

const INITIAL_HUD: HudSnapshot = {
  phase: 'lobby',
  mode: 'bermuda',
  hp: 200,
  maxHp: 200,
  ep: 25,
  maxEp: 200,
  vestLevel: 0,
  vestDurability: 0,
  helmetLevel: 0,
  aliveCount: 20,
  totalCombatants: 20,
  playersOnPlane: 20,
  planeProgress: 0,
  kills: 0,
  headshots: 0,
  damageDealt: 0,
  survivalTime: 0,
  placement: 20,
  slots: [null, null, null],
  activeSlot: 0,
  reloading: false,
  reloadProgress: 0,
  glooWalls: 2,
  medkits: 1,
  healing: false,
  healProgress: 0,
  isAds: false,
  isScoped: false,
  isSprinting: false,
  isCrouching: false,
  altitude: 0,
  parachuteOpen: false,
  pointerLocked: false,
  zonePhase: 1,
  zoneTimer: 32,
  zoneShrinking: false,
  inSafeZone: true,
  zoneCurrent: { x: 0, z: 0, radius: 132 },
  zoneNext: { x: 0, z: 0, radius: 74 },
  playerPos: { x: 0, z: 0, yaw: 0 },
  radarBlips: [],
  nearbyLoot: null,
  killFeed: [],
  announcement: null,
  hitMarker: 'none',
  damageFlash: 0,
  damageDirectionDeg: null,
  currentLandmark: 'Clock Tower',
  clashRound: 1,
  clashWins: 0,
  clashLosses: 0,
};

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<FreeFireEngine | null>(null);

  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [selectedChar, setSelectedChar] = useState<CharacterId>('kelly');
  const [selectedMode, setSelectedMode] = useState<GameMode>('bermuda');
  const [careerStats, setCareerStats] = useState<CareerStats>(() => loadCareerStats());
  const [muted, setMuted] = useState(false);
  const [touchMode, setTouchMode] = useState<boolean>(() => detectTouchDevice());
  const [damageNumbers, setDamageNumbers] = useState<DamageNumber[]>([]);
  const [lastRpDelta, setLastRpDelta] = useState(0);

  const handleMatchEnd = useCallback(
    (result: {
      victory: boolean;
      placement: number;
      kills: number;
      headshots: number;
      damageDealt: number;
      survivalTime: number;
      mode: GameMode;
    }) => {
      const placementRp = result.victory ? 45 : Math.max(-12, 24 - result.placement * 2);
      const killRp = result.kills * 8 + result.headshots * 4;
      const delta = placementRp + killRp;
      setLastRpDelta(delta);

      setCareerStats((prev) => {
        const next: CareerStats = {
          booyahs: prev.booyahs + (result.victory ? 1 : 0),
          matches: prev.matches + 1,
          totalKills: prev.totalKills + result.kills,
          totalHeadshots: prev.totalHeadshots + result.headshots,
          rankPoints: Math.max(800, prev.rankPoints + delta),
          bestKillsInMatch: Math.max(prev.bestKillsInMatch, result.kills),
        };
        saveCareerStats(next);
        return next;
      });
    },
    []
  );

  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    const engine = new FreeFireEngine(mount, {
      onHudUpdate: (snapshot) => {
        setHud(snapshot);
      },
      onDamageNumber: (dmg) => {
        setDamageNumbers((prev) => [...prev.slice(-8), dmg]);
        window.setTimeout(() => {
          setDamageNumbers((prev) => prev.filter((item) => item.id !== dmg.id));
        }, 720);
      },
      onMatchEnd: handleMatchEnd,
    });

    engine.setTouchMode(detectTouchDevice());
    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, [handleMatchEnd]);

  useEffect(() => {
    engineRef.current?.setTouchMode(touchMode);
  }, [touchMode]);

  const handleSelectChar = useCallback((id: CharacterId) => {
    setSelectedChar(id);
    engineRef.current?.setCharacter(id);
  }, []);

  const handleStartMatch = useCallback(() => {
    setDamageNumbers([]);
    engineRef.current?.startMatch(selectedMode, selectedChar);
  }, [selectedMode, selectedChar]);

  const handleToggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      soundEngine.setMuted(next);
      return next;
    });
  }, []);

  const handleToggleTouchMode = useCallback(() => {
    setTouchMode((prev) => !prev);
  }, []);

  return (
    <main className="relative w-screen h-[100dvh] overflow-hidden bg-[#0b0e13]">
      {/* Dedicated Isolated WebGL Canvas Container */}
      <div
        ref={canvasMountRef}
        className="w-full h-full block cursor-crosshair touch-pad"
      />

      {/* Lobby Showcase UI */}
      {hud.phase === 'lobby' && (
        <LobbyOverlay
          selectedChar={selectedChar}
          selectedMode={selectedMode}
          stats={careerStats}
          muted={muted}
          onSelectChar={handleSelectChar}
          onSelectMode={setSelectedMode}
          onStartMatch={handleStartMatch}
          onToggleMute={handleToggleMute}
        />
      )}

      {/* Active Gameplay / Plane / Parachute HUD */}
      {(hud.phase === 'plane' || hud.phase === 'parachute' || hud.phase === 'playing') && (
        <GameHud
          hud={hud}
          damageNumbers={damageNumbers}
          muted={muted}
          touchMode={touchMode}
          onToggleTouchMode={handleToggleTouchMode}
          onToggleMute={handleToggleMute}
          onTogglePause={() => engineRef.current?.togglePause()}
          onSwitchSlot={(idx) => engineRef.current?.switchSlot(idx)}
          onReload={() => engineRef.current?.triggerReload()}
          onDeployGloo={() => engineRef.current?.deployGlooWall()}
          onUseMedkit={() => engineRef.current?.startMedkit()}
          onToggleAds={() => engineRef.current?.toggleAds()}
          onInteractLoot={() => engineRef.current?.interactNearbyLoot()}
          onJumpFromPlane={() => engineRef.current?.jumpFromPlane()}
          onOpenChute={() => engineRef.current?.deployParachuteEarly()}
          onLockAim={() => engineRef.current?.requestPointerLockSafe()}
          onFirePulse={() => engineRef.current?.triggerFirePulse()}
          onTouchMove={(x, y) => engineRef.current?.setTouchMove(x, y)}
          onTouchLook={(dx, dy) => engineRef.current?.addLookDelta(dx, dy)}
          onTouchFire={(active) => engineRef.current?.setTouchFire(active)}
          onTouchJump={() => engineRef.current?.triggerJump()}
          onTouchCrouch={() => engineRef.current?.toggleCrouch()}
        />
      )}

      {/* Pause, BOOYAH! Victory, and Match Summary Overlays */}
      {(hud.phase === 'paused' || hud.phase === 'victory' || hud.phase === 'eliminated') && (
        <MatchOverOverlay
          hud={hud}
          rpDelta={lastRpDelta}
          onPlayAgain={handleStartMatch}
          onReturnLobby={() => engineRef.current?.returnToLobby()}
          onResume={() => engineRef.current?.resumeGame()}
        />
      )}
    </main>
  );
}
