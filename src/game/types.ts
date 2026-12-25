export type GamePhase = 'lobby' | 'plane' | 'parachute' | 'playing' | 'paused' | 'victory' | 'eliminated';

export type GameMode = 'bermuda' | 'clash';

export type CharacterId = 'kelly' | 'alok' | 'hayato' | 'moco';

export type WeaponId = 'm4a1' | 'ak47' | 'mp40' | 'm1887' | 'awm' | 'deagle';

export interface CharacterDef {
  id: CharacterId;
  name: string;
  role: string;
  perkName: string;
  perkSummary: string;
  jacketColor: number;
  accentColor: number;
  pantsColor: number;
  skinColor: number;
  hairColor: number;
  uiAccent: string;
  speedMult: number;
  startEp: number;
  epRegenPerSec: number;
  armorPen: number;
  headshotBonus: number;
}

export interface WeaponDef {
  id: WeaponId;
  name: string;
  category: 'AR' | 'SMG' | 'SG' | 'SR' | 'Pistol';
  damage: number;
  headshotMult: number;
  fireRate: number; // shots per second
  magSize: number;
  reloadTime: number; // seconds
  range: number;
  spread: number; // radians
  adsSpread: number;
  pellets: number;
  recoilPitch: number;
  zoomFov: number;
  hasScopeOverlay: boolean;
  automatic: boolean;
  color: number;
  accentColor: number;
  rarity: 'common' | 'rare' | 'epic' | 'legendary';
}

export interface WeaponSlotState {
  weaponId: WeaponId;
  ammoInMag: number;
  reserveAmmo: number;
}

export interface KillFeedEntry {
  id: number;
  killer: string;
  victim: string;
  weapon: string;
  headshot: boolean;
  isPlayerKiller: boolean;
  isPlayerVictim: boolean;
  timestamp: number;
}

export interface DamageNumber {
  id: number;
  amount: number;
  headshot: boolean;
  screenX: number;
  screenY: number;
  createdAt: number;
}

export interface RadarBlip {
  x: number;
  z: number;
  type: 'enemy' | 'airdrop' | 'loot' | 'gloo';
  spotted?: boolean;
}

export interface LandmarkInfo {
  name: string;
  x: number;
  z: number;
  radius: number;
}

export interface NearbyLootPrompt {
  id: string;
  label: string;
  sublabel: string;
  kind: 'weapon' | 'medkit' | 'gloo' | 'vest' | 'helmet' | 'ammo' | 'airdrop';
}

export interface HudSnapshot {
  phase: GamePhase;
  mode: GameMode;
  hp: number;
  maxHp: number;
  ep: number;
  maxEp: number;
  vestLevel: number;
  vestDurability: number;
  helmetLevel: number;
  aliveCount: number;
  totalCombatants: number;
  playersOnPlane: number;
  planeProgress: number;
  kills: number;
  headshots: number;
  damageDealt: number;
  survivalTime: number;
  placement: number;
  slots: (WeaponSlotState | null)[];
  activeSlot: number;
  reloading: boolean;
  reloadProgress: number;
  glooWalls: number;
  medkits: number;
  healing: boolean;
  healProgress: number;
  isAds: boolean;
  isScoped: boolean;
  isSprinting: boolean;
  isCrouching: boolean;
  altitude: number;
  parachuteOpen: boolean;
  pointerLocked: boolean;
  zonePhase: number;
  zoneTimer: number;
  zoneShrinking: boolean;
  inSafeZone: boolean;
  zoneCurrent: { x: number; z: number; radius: number };
  zoneNext: { x: number; z: number; radius: number };
  playerPos: { x: number; z: number; yaw: number };
  radarBlips: RadarBlip[];
  nearbyLoot: NearbyLootPrompt | null;
  killFeed: KillFeedEntry[];
  announcement: string | null;
  hitMarker: 'none' | 'body' | 'head' | 'kill';
  damageFlash: number; // 0 to 1
  damageDirectionDeg: number | null;
  currentLandmark: string;
  clashRound: number;
  clashWins: number;
  clashLosses: number;
}

export interface CareerStats {
  booyahs: number;
  matches: number;
  totalKills: number;
  totalHeadshots: number;
  rankPoints: number;
  bestKillsInMatch: number;
}

export const CHARACTERS: Record<CharacterId, CharacterDef> = {
  kelly: {
    id: 'kelly',
    name: 'Kelly',
    role: 'Sprinter',
    perkName: 'Dash',
    perkSummary: '+15% sprint speed and faster strafing',
    jacketColor: 0xeab308,
    accentColor: 0x18181b,
    pantsColor: 0x1f2937,
    skinColor: 0xf1c29b,
    hairColor: 0x261a14,
    uiAccent: '#eab308',
    speedMult: 1.15,
    startEp: 25,
    epRegenPerSec: 0,
    armorPen: 1.0,
    headshotBonus: 1.0,
  },
  alok: {
    id: 'alok',
    name: 'DJ Alok',
    role: 'Support',
    perkName: 'Drop the Beat',
    perkSummary: 'Starts with 100 EP and restores +3 EP/s continuously',
    jacketColor: 0x1e293b,
    accentColor: 0x06b6d4,
    pantsColor: 0x0f172a,
    skinColor: 0xd9a074,
    hairColor: 0x111827,
    uiAccent: '#06b6d4',
    speedMult: 1.04,
    startEp: 100,
    epRegenPerSec: 3.0,
    armorPen: 1.0,
    headshotBonus: 1.0,
  },
  hayato: {
    id: 'hayato',
    name: 'Hayato',
    role: 'Vanguard',
    perkName: 'Bushido',
    perkSummary: '+22% armor penetration and tougher vest resilience',
    jacketColor: 0xb91c1c,
    accentColor: 0xf59e0b,
    pantsColor: 0x1e1b24,
    skinColor: 0xeec4a0,
    hairColor: 0x1c1917,
    uiAccent: '#ef4444',
    speedMult: 1.0,
    startEp: 40,
    epRegenPerSec: 0.6,
    armorPen: 1.22,
    headshotBonus: 1.0,
  },
  moco: {
    id: 'moco',
    name: 'Moco',
    role: 'Recon',
    perkName: "Hacker's Eye",
    perkSummary: 'Tags hit enemies on radar and deals +15% headshot damage',
    jacketColor: 0x1d4ed8,
    accentColor: 0x38bdf8,
    pantsColor: 0x111827,
    skinColor: 0xf0c7a6,
    hairColor: 0x0ea5e9,
    uiAccent: '#38bdf8',
    speedMult: 1.03,
    startEp: 30,
    epRegenPerSec: 0.5,
    armorPen: 1.05,
    headshotBonus: 1.15,
  },
};

export const WEAPONS: Record<WeaponId, WeaponDef> = {
  m4a1: {
    id: 'm4a1',
    name: 'M4A1',
    category: 'AR',
    damage: 29,
    headshotMult: 2.3,
    fireRate: 8.5,
    magSize: 30,
    reloadTime: 1.9,
    range: 145,
    spread: 0.019,
    adsSpread: 0.005,
    pellets: 1,
    recoilPitch: 0.011,
    zoomFov: 44,
    hasScopeOverlay: false,
    automatic: true,
    color: 0x2a2f38,
    accentColor: 0xf59e0b,
    rarity: 'common',
  },
  ak47: {
    id: 'ak47',
    name: 'AK47',
    category: 'AR',
    damage: 38,
    headshotMult: 2.4,
    fireRate: 6.4,
    magSize: 30,
    reloadTime: 2.1,
    range: 135,
    spread: 0.026,
    adsSpread: 0.009,
    pellets: 1,
    recoilPitch: 0.018,
    zoomFov: 46,
    hasScopeOverlay: false,
    automatic: true,
    color: 0x332b24,
    accentColor: 0xb45309,
    rarity: 'rare',
  },
  mp40: {
    id: 'mp40',
    name: 'MP40',
    category: 'SMG',
    damage: 22,
    headshotMult: 2.1,
    fireRate: 13.5,
    magSize: 28,
    reloadTime: 1.55,
    range: 72,
    spread: 0.032,
    adsSpread: 0.014,
    pellets: 1,
    recoilPitch: 0.009,
    zoomFov: 52,
    hasScopeOverlay: false,
    automatic: true,
    color: 0x20262e,
    accentColor: 0xf97316,
    rarity: 'rare',
  },
  m1887: {
    id: 'm1887',
    name: 'M1887',
    category: 'SG',
    damage: 24,
    headshotMult: 1.85,
    fireRate: 1.9,
    magSize: 2,
    reloadTime: 1.5,
    range: 36,
    spread: 0.068,
    adsSpread: 0.048,
    pellets: 6,
    recoilPitch: 0.042,
    zoomFov: 56,
    hasScopeOverlay: false,
    automatic: false,
    color: 0x3b261d,
    accentColor: 0xd97706,
    rarity: 'epic',
  },
  awm: {
    id: 'awm',
    name: 'AWM',
    category: 'SR',
    damage: 118,
    headshotMult: 2.6,
    fireRate: 0.82,
    magSize: 5,
    reloadTime: 2.5,
    range: 260,
    spread: 0.022,
    adsSpread: 0.001,
    pellets: 1,
    recoilPitch: 0.048,
    zoomFov: 18,
    hasScopeOverlay: true,
    automatic: false,
    color: 0x365314,
    accentColor: 0xfacc15,
    rarity: 'legendary',
  },
  deagle: {
    id: 'deagle',
    name: 'Desert Eagle',
    category: 'Pistol',
    damage: 44,
    headshotMult: 2.35,
    fireRate: 3.2,
    magSize: 7,
    reloadTime: 1.35,
    range: 85,
    spread: 0.021,
    adsSpread: 0.007,
    pellets: 1,
    recoilPitch: 0.024,
    zoomFov: 50,
    hasScopeOverlay: false,
    automatic: false,
    color: 0x52525b,
    accentColor: 0xe4e4e7,
    rarity: 'common',
  },
};

export const LANDMARKS: LandmarkInfo[] = [
  { name: 'Clock Tower', x: 0, z: 0, radius: 34 },
  { name: 'Peak', x: 64, z: -48, radius: 30 },
  { name: 'Factory', x: -68, z: -42, radius: 34 },
  { name: 'Bimasakti Strip', x: -56, z: 54, radius: 30 },
  { name: 'Mill', x: 66, z: 52, radius: 30 },
  { name: 'Pochinok', x: 4, z: 78, radius: 26 },
];

export const BOT_NAMES = [
  'ViperX',
  'Kobra_99',
  'ShadowFF',
  'RazeBR',
  'NovaStrike',
  'Maverick7',
  'BlazeKing',
  'KiraPro',
  'GhostOps',
  'Titan_Z',
  'SniperWolf',
  'Reaper9',
  'FuryDrop',
  'AceHead',
  'DracoGG',
  'ZoroClutch',
  'FrostGloo',
  'ApexHunter',
  'VortexFF',
  'NyxSniper',
];

const STATS_KEY = 'ff_bermuda_career_v1';

export function loadCareerStats(): CareerStats {
  try {
    const raw = localStorage.getItem(STATS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<CareerStats>;
      return {
        booyahs: parsed.booyahs ?? 0,
        matches: parsed.matches ?? 0,
        totalKills: parsed.totalKills ?? 0,
        totalHeadshots: parsed.totalHeadshots ?? 0,
        rankPoints: parsed.rankPoints ?? 1000,
        bestKillsInMatch: parsed.bestKillsInMatch ?? 0,
      };
    }
  } catch {
    // ignore storage failures
  }
  return {
    booyahs: 0,
    matches: 0,
    totalKills: 0,
    totalHeadshots: 0,
    rankPoints: 1000,
    bestKillsInMatch: 0,
  };
}

export function saveCareerStats(stats: CareerStats): void {
  try {
    localStorage.setItem(STATS_KEY, JSON.stringify(stats));
  } catch {
    // ignore storage failures
  }
}

export function getRankInfo(rp: number): { tier: string; color: string; nextTierRp: number } {
  if (rp >= 3200) return { tier: 'Grandmaster', color: '#f43f5e', nextTierRp: 4000 };
  if (rp >= 2600) return { tier: 'Heroic', color: '#ef4444', nextTierRp: 3200 };
  if (rp >= 2100) return { tier: 'Diamond', color: '#38bdf8', nextTierRp: 2600 };
  if (rp >= 1700) return { tier: 'Platinum', color: '#2dd4bf', nextTierRp: 2100 };
  if (rp >= 1350) return { tier: 'Gold', color: '#f59e0b', nextTierRp: 1700 };
  if (rp >= 1100) return { tier: 'Silver', color: '#cbd5e1', nextTierRp: 1350 };
  return { tier: 'Bronze', color: '#d97706', nextTierRp: 1100 };
}
