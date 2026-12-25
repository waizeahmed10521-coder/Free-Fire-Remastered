import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { soundEngine } from './audio';
import {
  createCargoPlaneMesh,
  createCharacterModel,
  createGlooWallMesh,
  createWeaponMesh,
  type CharacterRig,
} from './models';
import { createProceduralTextures, type ProceduralTextureSet } from './textures';
import {
  BOT_NAMES,
  CHARACTERS,
  LANDMARKS,
  WEAPONS,
  type CharacterId,
  type DamageNumber,
  type GameMode,
  type GamePhase,
  type HudSnapshot,
  type KillFeedEntry,
  type NearbyLootPrompt,
  type RadarBlip,
  type WeaponId,
  type WeaponSlotState,
} from './types';
import {
  buildBermudaWorld,
  groundHeightAt,
  ISLAND_RADIUS,
  type BermudaWorld,
} from './world';

interface LootItem {
  id: string;
  kind: 'weapon' | 'medkit' | 'gloo' | 'vest' | 'helmet' | 'airdrop';
  weaponId?: WeaponId;
  level?: number;
  label: string;
  sublabel: string;
  x: number;
  y: number;
  z: number;
  mesh: THREE.Group;
  collected: boolean;
  isAirdrop?: boolean;
  descending?: boolean;
}

interface GlooWallEntity {
  id: string;
  group: THREE.Group;
  hitMesh: THREE.Mesh;
  x: number;
  y: number;
  z: number;
  yaw: number;
  hp: number;
  maxHp: number;
  spawnAnim: number; // 0 -> 1 pop-up animation
}

type BotDropState = 'in_plane' | 'freefall' | 'parachute' | 'ground';

interface BotEntity {
  id: string;
  name: string;
  rig: CharacterRig;
  x: number;
  y: number;
  z: number;
  vy: number;
  yaw: number;
  hp: number;
  maxHp: number;
  vestLevel: number;
  helmetLevel: number;
  weaponId: WeaponId | null;
  glooWalls: number;
  alive: boolean;
  dropState: BotDropState;
  jumpAtProgress: number;
  dropTarget: THREE.Vector3;
  targetPos: THREE.Vector3;
  fireCooldown: number;
  strafeDir: number;
  strafeTimer: number;
  lastFiredTime: number;
  taggedUntil: number;
  animPhase: number;
  muzzleFlashTimer: number;
  recoilAnim: number;
  equipAnim: number;
  punchTimer: number;
  punchSide: number;
}

interface TracerBeam {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
}

interface ParticleBurst {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
  gravity: number;
}

export interface EngineCallbacks {
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onDamageNumber: (dmg: DamageNumber) => void;
  onMatchEnd: (result: {
    victory: boolean;
    placement: number;
    kills: number;
    headshots: number;
    damageDealt: number;
    survivalTime: number;
    mode: GameMode;
  }) => void;
}

// Reusable math objects (zero GC in render loop)
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _raycaster = new THREE.Raycaster();
const _ndcCenter = new THREE.Vector2(0, 0);

function detectSoftwareGl(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class FreeFireEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private textures: ProceduralTextureSet;
  private world: BermudaWorld;

  // Cargo plane & flight path
  private cargoPlane: THREE.Group;
  private planeProgress = 0;
  private planeActive = false;
  private planeIsDropFlight = false;
  private airdropDropped = false;
  private planeStart = new THREE.Vector3(0, 96, 155);
  private planeEnd = new THREE.Vector3(0, 96, -155);
  private planeHeadingYaw = 0;
  private planePos = new THREE.Vector3(0, 96, 155);

  // Loop management
  private frameId = 0;
  private disposed = false;
  private lastTimestamp = 0;
  private hudEmitAccum = 0;

  // Game State
  private phase: GamePhase = 'lobby';
  private mode: GameMode = 'bermuda';
  private selectedChar: CharacterId = 'kelly';

  // Player state
  private playerRig: CharacterRig;
  private px = 0;
  private py = 2;
  private pz = 14;
  private pvx = 0;
  private pvy = 0;
  private pvz = 0;
  private pYaw = 0;
  private pPitch = -0.06;
  private onGround = true;
  private parachuteOpen = false;
  private hp = 200;
  private maxHp = 200;
  private ep = 25;
  private maxEp = 200;
  private vestLevel = 0;
  private vestDurability = 0;
  private helmetLevel = 0;
  private kills = 0;
  private headshots = 0;
  private damageDealt = 0;
  private survivalTime = 0;
  private placement = 1;
  private totalCombatants = 20;

  // Clash squad state
  private clashRound = 1;
  private clashWins = 0;
  private clashLosses = 0;

  // Weapons & Equipment
  private slots: (WeaponSlotState | null)[] = [null, null, null];
  private activeSlot = 0;
  private fireCooldown = 0;
  private reloading = false;
  private reloadTimer = 0;
  private reloadDuration = 1.8;
  private glooWalls = 2;
  private medkits = 1;
  private healing = false;
  private healTimer = 0;
  private healDuration = 2.6;
  private playerMuzzleFlashTimer = 0;
  private playerAnimPhase = 0;

  // Rich player weapon / combat animations
  private playerRecoilAnim = 0; // 0..1 decays smoothly after each shot
  private playerEquipAnim = 0;  // 0..1 plays on weapon switch / pickup
  private playerPunchTimer = 0; // >0 while throwing unarmed melee punch
  private playerPunchSide = 1;  // alternates left/right jab
  private playerGlooAnim = 0;   // >0 right after throwing a Gloo Wall

  // Camera smoothing
  private camPos = new THREE.Vector3(0, 6, 22);
  private camLook = new THREE.Vector3(0, 2, 14);
  private currentFov = 64;
  private recoilKick = 0;
  private lobbyOrbitAngle = 0;

  // Input state (keyboard/mouse + mobile multi-touch)
  private keys = new Set<string>();
  private pointerLocked = false;
  private mouseDownLeft = false;
  private mouseDownRight = false;
  private adsToggle = false;
  private crouchToggle = false;
  private isDraggingLook = false;
  private lastDragX = 0;
  private lastDragY = 0;
  private fireRequestedOnce = false;
  private touchMoveX = 0;
  private touchMoveY = 0;
  private touchFireHeld = false;
  private touchEnabled = false;

  // Dynamic entities
  private dynamicGroup = new THREE.Group();
  private bots: BotEntity[] = [];
  private lootItems: LootItem[] = [];
  private glooEntities: GlooWallEntity[] = [];
  private tracers: TracerBeam[] = [];
  private particles: ParticleBurst[] = [];

  // Safe zone state
  private zonePhase = 1;
  private zoneTimer = 28;
  private zoneShrinking = false;
  private zoneCurrent = { x: 0, z: 0, radius: 132 };
  private zoneStart = { x: 0, z: 0, radius: 132 };
  private zoneNext = { x: 0, z: 0, radius: 78 };
  private zoneShrinkDuration = 26;
  private zoneShrinkElapsed = 0;
  private zoneDamageAccum = 0;

  // HUD feedback
  private killFeed: KillFeedEntry[] = [];
  private killFeedCounter = 1;
  private damageNumCounter = 1;
  private announcement: string | null = null;
  private announcementTimer = 0;
  private hitMarker: 'none' | 'body' | 'head' | 'kill' = 'none';
  private hitMarkerTimer = 0;
  private damageFlash = 0;
  private damageDirectionDeg: number | null = null;
  private nearbyLoot: NearbyLootPrompt | null = null;
  private nearbyLootRef: LootItem | null = null;

  // Shared tracer/particle geometries
  private tracerGeo = new THREE.CylinderGeometry(0.025, 0.025, 1, 5);
  private particleGeo = new THREE.BoxGeometry(0.18, 0.18, 0.18);
  private shellGeo = new THREE.CylinderGeometry(0.018, 0.018, 0.075, 5);

  // Bound event listeners
  private onResizeBound: () => void;
  private onKeyDownBound: (e: KeyboardEvent) => void;
  private onKeyUpBound: (e: KeyboardEvent) => void;
  private onMouseMoveBound: (e: MouseEvent) => void;
  private onMouseDownBound: (e: MouseEvent) => void;
  private onMouseUpBound: (e: MouseEvent) => void;
  private onContextMenuBound: (e: MouseEvent) => void;
  private onPointerLockChangeBound: () => void;
  private onWheelBound: (e: WheelEvent) => void;

  constructor(container: HTMLElement, callbacks: EngineCallbacks) {
    this.container = container;
    this.callbacks = callbacks;
    this.isSoftwareGl = detectSoftwareGl();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h);
    container.innerHTML = '';
    container.appendChild(this.renderer.domElement);

    this.renderer.domElement.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
    });

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x7cc4e8);
    this.scene.fog = new THREE.FogExp2(0x8ecae6, 0.0042);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(64, w / h, 0.25, 560);

    const hemi = new THREE.HemisphereLight(0xbbe6ff, 0x5c5342, 0.72);
    hemi.position.set(0, 80, 0);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xfff1d6, 1.45);
    sun.position.set(68, 96, 54);
    sun.castShadow = !this.isSoftwareGl;
    sun.shadow.mapSize.width = 2048;
    sun.shadow.mapSize.height = 2048;
    const d = 115;
    sun.shadow.camera.left = -d;
    sun.shadow.camera.right = d;
    sun.shadow.camera.top = d;
    sun.shadow.camera.bottom = -d;
    sun.shadow.camera.near = 10;
    sun.shadow.camera.far = 260;
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.02;
    this.scene.add(sun);

    const rimLight = new THREE.DirectionalLight(0x93c5fd, 0.35);
    rimLight.position.set(-70, 45, -60);
    this.scene.add(rimLight);

    this.textures = createProceduralTextures(this.renderer);
    this.world = buildBermudaWorld(this.textures, this.isSoftwareGl);
    this.scene.add(this.world.group);
    this.scene.add(this.dynamicGroup);

    this.cargoPlane = createCargoPlaneMesh();
    this.cargoPlane.visible = false;
    this.scene.add(this.cargoPlane);

    this.playerRig = createCharacterModel(this.selectedChar, this.textures.contactShadow, 'player', false);
    this.scene.add(this.playerRig.root);
    this.setupLobbyShowcase();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.onResizeBound = () => this.handleResize();
    this.onKeyDownBound = (e) => this.handleKeyDown(e);
    this.onKeyUpBound = (e) => this.handleKeyUp(e);
    this.onMouseMoveBound = (e) => this.handleMouseMove(e);
    this.onMouseDownBound = (e) => this.handleMouseDown(e);
    this.onMouseUpBound = (e) => this.handleMouseUp(e);
    this.onContextMenuBound = (e) => e.preventDefault();
    this.onPointerLockChangeBound = () => this.handlePointerLockChange();
    this.onWheelBound = (e) => this.handleWheel(e);

    window.addEventListener('resize', this.onResizeBound);
    window.addEventListener('orientationchange', this.onResizeBound);
    window.visualViewport?.addEventListener('resize', this.onResizeBound);
    window.addEventListener('keydown', this.onKeyDownBound);
    window.addEventListener('keyup', this.onKeyUpBound);
    window.addEventListener('mousemove', this.onMouseMoveBound);
    this.renderer.domElement.addEventListener('mousedown', this.onMouseDownBound);
    window.addEventListener('mouseup', this.onMouseUpBound);
    this.renderer.domElement.addEventListener('contextmenu', this.onContextMenuBound);
    document.addEventListener('pointerlockchange', this.onPointerLockChangeBound);
    window.addEventListener('wheel', this.onWheelBound, { passive: true });

    this.lastTimestamp = performance.now();
    this.emitHud();
    this.tick();
  }

  public setCharacter(charId: CharacterId): void {
    if (this.selectedChar === charId) return;
    this.selectedChar = charId;
    this.scene.remove(this.playerRig.root);
    this.playerRig = createCharacterModel(charId, this.textures.contactShadow, 'player', false);
    this.scene.add(this.playerRig.root);
    if (this.phase === 'lobby') {
      this.setupLobbyShowcase();
    } else {
      this.playerRig.root.position.set(this.px, this.py, this.pz);
      this.playerRig.setArmorVisual(this.vestLevel, this.helmetLevel);
      const slot = this.slots[this.activeSlot];
      this.playerRig.setWeapon(slot ? slot.weaponId : null);
    }
  }

  public startMatch(mode: GameMode, charId: CharacterId): void {
    soundEngine.unlock();
    this.mode = mode;
    this.setCharacter(charId);
    this.clearDynamicEntities();
    this.resetBarrels();

    const charDef = CHARACTERS[charId];
    this.hp = 200;
    this.maxHp = 200;
    this.ep = charDef.startEp;
    this.maxEp = 200;
    this.kills = 0;
    this.headshots = 0;
    this.damageDealt = 0;
    this.survivalTime = 0;
    this.killFeed = [];
    this.reloading = false;
    this.healing = false;
    this.adsToggle = false;
    this.crouchToggle = false;
    this.damageFlash = 0;
    this.hitMarker = 'none';
    this.playerRecoilAnim = 0;
    this.playerEquipAnim = 0;
    this.playerPunchTimer = 0;
    this.playerGlooAnim = 0;
    this.keys.clear();
    this.mouseDownLeft = false;
    this.mouseDownRight = false;

    if (mode === 'clash') {
      this.clashRound = 1;
      this.clashWins = 0;
      this.clashLosses = 0;
      this.startClashRound();
      return;
    }

    // === BERMUDA CLASSIC: Everyone starts on the C-130 Cargo Plane with NO weapons! ===
    this.totalCombatants = 20;
    this.placement = 20;
    this.vestLevel = 0;
    this.vestDurability = 0;
    this.helmetLevel = 0;
    this.glooWalls = 2; // Ready to test Gloo Wall cover
    this.medkits = 1;

    // NO WEAPON ON LANDING — find guns across Bermuda after landing!
    this.slots = [null, null, null];
    this.activeSlot = 0;
    this.playerRig.setWeapon(null);
    this.playerRig.setArmorVisual(0, 0);
    this.playerRig.parachuteGroup.visible = false;
    this.playerRig.root.visible = false; // Player is inside the cargo plane!

    // Randomized scenic flight line right across Bermuda Island
    const angle = (Math.random() - 0.5) * 0.7;
    const distEdge = 152;
    this.planeStart.set(Math.sin(angle) * distEdge, 94, Math.cos(angle) * distEdge);
    this.planeEnd.set(-Math.sin(angle) * distEdge, 94, -Math.cos(angle) * distEdge);
    this.planeHeadingYaw = Math.atan2(
      this.planeStart.x - this.planeEnd.x,
      this.planeStart.z - this.planeEnd.z
    );
    this.planeProgress = 0.08;
    this.planePos.lerpVectors(this.planeStart, this.planeEnd, this.planeProgress);
    this.cargoPlane.position.copy(this.planePos);
    this.cargoPlane.rotation.y = this.planeHeadingYaw;
    this.cargoPlane.visible = true;
    this.planeActive = true;
    this.planeIsDropFlight = true;
    this.airdropDropped = true; // Drop plane does not drop supply crate

    this.px = this.planePos.x;
    this.py = this.planePos.y - 3;
    this.pz = this.planePos.z;
    this.pYaw = this.planeHeadingYaw;
    this.pPitch = -0.5;
    this.onGround = false;
    this.parachuteOpen = false;
    this.phase = 'plane';

    // Snap camera right behind plane
    this.camPos.set(
      this.planePos.x + Math.sin(this.planeHeadingYaw) * 28,
      this.planePos.y + 11,
      this.planePos.z + Math.cos(this.planeHeadingYaw) * 28
    );
    this.camLook.copy(this.planePos);

    // Safe zone setup
    this.zonePhase = 1;
    this.zoneCurrent = { x: 0, z: 0, radius: 132 };
    this.zoneStart = { x: 0, z: 0, radius: 132 };
    const nextAngle = Math.random() * Math.PI * 2;
    const nextDist = 12 + Math.random() * 20;
    this.zoneNext = {
      x: Math.cos(nextAngle) * nextDist,
      z: Math.sin(nextAngle) * nextDist,
      radius: 74,
    };
    this.zoneTimer = 32;
    this.zoneShrinking = false;
    this.zoneShrinkElapsed = 0;
    this.updateZoneVisuals();

    this.spawnIslandLoot();
    // ALL 19 bots start ABOARD the plane (zero bots on the ground yet!)
    this.spawnBots(19, false);
    this.showAnnouncement('PRESS SPACE OR JUMP TO EJECT FROM PLANE', 4.0);
    this.exitPointerLockSafe();
    this.emitHud();
  }

  public jumpFromPlane(): void {
    if (this.phase !== 'plane') return;
    soundEngine.unlock();
    soundEngine.playJumpFromPlane();

    this.px = this.planePos.x;
    this.py = this.planePos.y - 4;
    this.pz = this.planePos.z;
    this.pvx = 0;
    this.pvy = -12;
    this.pvz = 0;
    this.pYaw = this.planeHeadingYaw;
    this.pPitch = -0.35;
    this.onGround = false;
    this.parachuteOpen = false;
    this.phase = 'parachute';

    this.playerRig.root.visible = true;
    this.playerRig.root.position.set(this.px, this.py, this.pz);
    this.playerRig.root.rotation.y = this.pYaw;

    this.showAnnouncement('SKYDIVE TO LANDMARK — FIND A WEAPON!', 2.8);
    this.requestPointerLockSafe();
    this.emitHud();
  }

  private startClashRound(): void {
    this.clearDynamicEntities();
    this.resetBarrels();

    const charDef = CHARACTERS[this.selectedChar];
    this.hp = 200;
    this.ep = Math.max(50, charDef.startEp);
    this.vestLevel = 2;
    this.vestDurability = 150;
    this.helmetLevel = 2;
    this.glooWalls = 4;
    this.medkits = 2;
    this.reloading = false;
    this.healing = false;
    this.playerRecoilAnim = 0;
    this.playerEquipAnim = 1;
    this.playerPunchTimer = 0;
    this.playerGlooAnim = 0;

    const primaryWeapon: WeaponId = this.clashRound >= 3 ? 'ak47' : 'm4a1';
    const closeWeapon: WeaponId = this.clashRound >= 2 ? 'm1887' : 'mp40';
    this.slots = [
      { weaponId: primaryWeapon, ammoInMag: WEAPONS[primaryWeapon].magSize, reserveAmmo: 150 },
      { weaponId: closeWeapon, ammoInMag: WEAPONS[closeWeapon].magSize, reserveAmmo: 64 },
      { weaponId: 'deagle', ammoInMag: WEAPONS.deagle.magSize, reserveAmmo: 42 },
    ];
    this.activeSlot = 0;
    this.playerRig.root.visible = true;
    this.playerRig.setWeapon(primaryWeapon);
    this.playerRig.setArmorVisual(this.vestLevel, this.helmetLevel);
    this.playerRig.parachuteGroup.visible = false;

    this.px = 0;
    this.pz = 24;
    this.py = groundHeightAt(this.px, this.pz);
    this.pYaw = 0;
    this.pPitch = -0.04;
    this.onGround = true;
    this.parachuteOpen = false;
    this.phase = 'playing';

    this.totalCombatants = 5;
    this.zonePhase = 1;
    this.zoneCurrent = { x: 0, z: 2, radius: 42 };
    this.zoneStart = { x: 0, z: 2, radius: 42 };
    this.zoneNext = { x: 0, z: 2, radius: 14 };
    this.zoneTimer = 22;
    this.zoneShrinking = false;
    this.zoneShrinkElapsed = 0;
    this.updateZoneVisuals();

    this.spawnBots(4, true);
    this.showAnnouncement(`CLASH SQUAD — ROUND ${this.clashRound}`, 2.6);
    this.requestPointerLockSafe();
    this.emitHud();
  }

  public returnToLobby(): void {
    this.exitPointerLockSafe();
    this.clearDynamicEntities();
    this.phase = 'lobby';
    this.cargoPlane.visible = false;
    this.planeActive = false;
    this.setupLobbyShowcase();
    this.emitHud();
  }

  public togglePause(): void {
    if (this.phase === 'playing' || this.phase === 'parachute' || this.phase === 'plane') {
      this.prevActivePhase = this.phase;
      this.phase = 'paused';
      this.exitPointerLockSafe();
      this.emitHud();
    } else if (this.phase === 'paused') {
      this.phase = this.prevActivePhase;
      if (this.phase !== 'plane') this.requestPointerLockSafe();
      this.emitHud();
    }
  }

  private prevActivePhase: 'plane' | 'parachute' | 'playing' = 'playing';

  public resumeGame(): void {
    if (this.phase === 'paused') {
      this.phase = this.prevActivePhase;
      if (this.phase !== 'plane') this.requestPointerLockSafe();
      this.emitHud();
    }
  }

  public requestPointerLockSafe(): void {
    try {
      if (document.pointerLockElement !== this.renderer.domElement) {
        this.renderer.domElement.requestPointerLock?.();
      }
    } catch {
      // ignore iframe restrictions
    }
  }

  private exitPointerLockSafe(): void {
    try {
      if (document.pointerLockElement) {
        document.exitPointerLock?.();
      }
    } catch {
      // ignore
    }
  }

  public switchSlot(idx: number): void {
    if (this.phase !== 'playing') return;
    if (idx < 0 || idx >= this.slots.length) return;
    if (!this.slots[idx] && idx !== 0) return;
    this.activeSlot = idx;
    this.reloading = false;
    this.adsToggle = false;
    this.playerEquipAnim = 1.0;
    const slot = this.slots[idx];
    this.playerRig.setWeapon(slot ? slot.weaponId : null);
    if (slot) soundEngine.playPickup();
    this.emitHud();
  }

  public triggerReload(): void {
    if (this.phase !== 'playing' || this.reloading) return;
    const slot = this.slots[this.activeSlot];
    if (!slot) return;
    const def = WEAPONS[slot.weaponId];
    if (slot.ammoInMag >= def.magSize || slot.reserveAmmo <= 0) return;
    this.reloading = true;
    this.reloadDuration = def.reloadTime;
    this.reloadTimer = 0;
    this.healing = false;
    soundEngine.playReload();
    this.emitHud();
  }

  public deployGlooWall(): void {
    if (this.phase !== 'playing' || this.glooWalls <= 0) return;
    this.glooWalls--;
    this.playerGlooAnim = 0.28;

    // Place Gloo Wall 3.2m directly IN FRONT of the player's facing direction (-sin(yaw), -cos(yaw))
    const dist = 3.2;
    const gx = this.px - Math.sin(this.pYaw) * dist;
    const gz = this.pz - Math.cos(this.pYaw) * dist;
    const gy = groundHeightAt(gx, gz);
    this.spawnGlooWallAt(gx, gy, gz, this.pYaw);
    soundEngine.playGlooDeploy();
    this.emitHud();
  }

  public startMedkit(): void {
    if (this.phase !== 'playing' || this.healing || this.medkits <= 0 || this.hp >= this.maxHp) return;
    this.healing = true;
    this.healTimer = 0;
    this.reloading = false;
    this.emitHud();
  }

  public toggleAds(): void {
    if (this.phase !== 'playing') return;
    if (!this.slots[this.activeSlot]) return;
    this.adsToggle = !this.adsToggle;
    this.emitHud();
  }

  public interactNearbyLoot(): void {
    if (this.phase !== 'playing' || !this.nearbyLootRef || this.nearbyLootRef.collected) return;
    const item = this.nearbyLootRef;
    if (item.kind === 'weapon' && item.weaponId) {
      this.equipLootWeapon(item);
    } else if (item.kind === 'airdrop') {
      const awmDef = WEAPONS.awm;
      const targetIdx = this.slots.findIndex((s) => s === null) !== -1
        ? this.slots.findIndex((s) => s === null)
        : this.activeSlot <= 1 ? this.activeSlot : 0;
      this.slots[targetIdx] = {
        weaponId: 'awm',
        ammoInMag: awmDef.magSize,
        reserveAmmo: 25,
      };
      this.activeSlot = targetIdx;
      this.playerEquipAnim = 1.0;
      this.playerRig.setWeapon('awm');
      this.vestLevel = 3;
      this.vestDurability = 200;
      this.helmetLevel = 3;
      this.playerRig.setArmorVisual(3, 3);
      this.glooWalls = Math.min(8, this.glooWalls + 3);
      this.medkits = Math.min(6, this.medkits + 2);
      this.ep = Math.min(this.maxEp, this.ep + 80);
      this.collectLootEntity(item);
      soundEngine.playPickup();
      this.showAnnouncement('AIRDROP CLAIMED: AWM + LV.3 ARMOR + 3 GLOO WALLS', 3.0);
      this.emitHud();
    }
  }

  private equipLootWeapon(item: LootItem): void {
    if (!item.weaponId) return;
    const def = WEAPONS[item.weaponId];
    let targetIdx = this.slots.findIndex((s) => s === null);
    if (targetIdx === -1) {
      targetIdx = this.activeSlot <= 1 ? this.activeSlot : 0;
    }
    this.slots[targetIdx] = {
      weaponId: item.weaponId,
      ammoInMag: def.magSize,
      reserveAmmo: def.magSize * 4,
    };
    // Switch immediately if previously unarmed or swapping active slot
    if (!this.slots[this.activeSlot] || targetIdx === this.activeSlot) {
      this.activeSlot = targetIdx;
      this.playerRig.setWeapon(item.weaponId);
      this.playerEquipAnim = 1.0;
    }
    this.reloading = false;
    this.collectLootEntity(item);
    soundEngine.playPickup();
    this.showAnnouncement(`EQUIPPED ${def.name}`, 1.5);
    this.emitHud();
  }

  public deployParachuteEarly(): void {
    if (this.phase === 'parachute' && !this.parachuteOpen) {
      this.parachuteOpen = true;
      this.playerRig.parachuteGroup.visible = true;
      soundEngine.playPickup();
    }
  }

  public triggerFirePulse(): void {
    soundEngine.unlock();
    this.fireRequestedOnce = true;
  }

  // Mobile / Tablet Multi-Touch Controls
  public setTouchMode(enabled: boolean): void {
    this.touchEnabled = enabled;
    if (enabled) {
      this.exitPointerLockSafe();
    } else {
      this.touchMoveX = 0;
      this.touchMoveY = 0;
      this.touchFireHeld = false;
    }
  }

  public setTouchMove(x: number, y: number): void {
    this.touchMoveX = THREE.MathUtils.clamp(x, -1, 1);
    this.touchMoveY = THREE.MathUtils.clamp(y, -1, 1);
  }

  public addLookDelta(dx: number, dy: number): void {
    if (this.phase !== 'playing' && this.phase !== 'parachute') return;
    const isScoped = this.isPlayerScoped();
    const sens = isScoped ? 0.0022 : this.isPlayerAds() ? 0.0042 : 0.0062;
    this.pYaw -= dx * sens;
    this.pPitch = THREE.MathUtils.clamp(this.pPitch - dy * sens, -0.82, 0.72);
  }

  public setTouchFire(active: boolean): void {
    soundEngine.unlock();
    if (active && !this.touchFireHeld) {
      this.fireRequestedOnce = true;
    }
    this.touchFireHeld = active;
  }

  public triggerJump(): void {
    if (this.phase !== 'playing') return;
    if (this.onGround) {
      this.pvy = 7.4;
      this.onGround = false;
      this.crouchToggle = false;
    }
  }

  public toggleCrouch(): void {
    if (this.phase !== 'playing') return;
    this.crouchToggle = !this.crouchToggle;
    this.emitHud();
  }

  private setupLobbyShowcase(): void {
    this.px = 0;
    this.pz = 6;
    this.py = groundHeightAt(this.px, this.pz);
    this.pYaw = 0;
    this.playerRig.root.visible = true;
    this.playerRig.root.position.set(this.px, this.py, this.pz);
    this.playerRig.root.rotation.set(0, Math.PI, 0);
    this.playerRig.parachuteGroup.visible = false;
    this.playerRig.setWeapon('ak47');
    this.playerRig.setArmorVisual(2, 0);
    this.playerRig.weaponAnimPivot.position.set(0, 0, 0);
    this.playerRig.weaponAnimPivot.rotation.set(0, 0, 0);
    this.playerRig.medkitMesh.visible = false;
    this.world.safeZoneWall.scale.set(132, 1, 132);
    this.world.safeZoneWall.position.set(0, 44, 0);
    this.world.nextZoneRing.visible = false;
  }

  private clearDynamicEntities(): void {
    while (this.dynamicGroup.children.length > 0) {
      this.dynamicGroup.remove(this.dynamicGroup.children[0]);
    }
    this.bots = [];
    this.lootItems = [];
    this.glooEntities = [];
    this.tracers = [];
    this.particles = [];
    this.nearbyLoot = null;
    this.nearbyLootRef = null;
  }

  private resetBarrels(): void {
    for (const b of this.world.barrels) {
      b.hp = 45;
      b.exploded = false;
      b.mesh.visible = true;
    }
  }

  private spawnGlooWallAt(x: number, y: number, z: number, yaw: number): GlooWallEntity {
    const id = `gloo_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const { group, hitMesh } = createGlooWallMesh(id);
    group.position.set(x, y, z);
    group.rotation.y = yaw;
    group.scale.set(0.35, 0.08, 0.35);
    this.dynamicGroup.add(group);
    const entity: GlooWallEntity = {
      id,
      group,
      hitMesh,
      x,
      y,
      z,
      yaw,
      hp: 280,
      maxHp: 280,
      spawnAnim: 0,
    };
    this.glooEntities.push(entity);
    return entity;
  }

  private spawnIslandLoot(): void {
    const weaponPool: WeaponId[] = ['m4a1', 'ak47', 'mp40', 'm1887', 'deagle', 'awm', 'm4a1', 'mp40', 'ak47'];
    let idx = 0;

    // Guaranteed rich loot around every landmark so unarmed players can find guns quickly!
    for (const lm of LANDMARKS) {
      // 4 guaranteed weapons + 2 utility pickups per landmark
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + Math.random() * 0.45;
        const r = 6 + Math.random() * (lm.radius * 0.58);
        const lx = THREE.MathUtils.clamp(lm.x + Math.cos(a) * r, -104, 104);
        const lz = THREE.MathUtils.clamp(lm.z + Math.sin(a) * r, -104, 104);
        const ly = groundHeightAt(lx, lz);
        if (ly < 0.4) continue;

        if (i < 4) {
          const wId = weaponPool[idx % weaponPool.length];
          this.createLootPickup('weapon', lx, ly, lz, wId);
        } else if (i === 4) {
          this.createLootPickup(idx % 2 === 0 ? 'gloo' : 'medkit', lx, ly, lz);
        } else {
          this.createLootPickup(idx % 2 === 0 ? 'vest' : 'helmet', lx, ly, lz, undefined, Math.min(3, 1 + (idx % 3)));
        }
        idx++;
      }
    }

    // Extra scattered field weapons across open terrain so landing anywhere gives a fair chance
    for (let i = 0; i < 16; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = 14 + Math.random() * 76;
      const lx = Math.cos(a) * r;
      const lz = Math.sin(a) * r;
      const ly = groundHeightAt(lx, lz);
      if (ly < 0.5) continue;
      const wId = weaponPool[i % weaponPool.length];
      this.createLootPickup('weapon', lx, ly, lz, wId);
    }
  }

  private createLootPickup(
    kind: LootItem['kind'],
    x: number,
    y: number,
    z: number,
    weaponId?: WeaponId,
    level = 2,
    isAirdrop = false
  ): LootItem {
    const group = new THREE.Group();
    group.position.set(x, y, z);

    let colorHex = 0xf59e0b;
    let label = 'Supply';
    let sublabel = 'Auto-loot';

    if (kind === 'airdrop') {
      colorHex = 0xfacc15;
      label = 'Supply Airdrop';
      sublabel = 'Press E — AWM + Lv.3 Armor + Gloo';
      const crate = new THREE.Mesh(
        new THREE.BoxGeometry(1.6, 1.6, 1.6),
        new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.45, metalness: 0.4 })
      );
      crate.position.y = 0.8;
      const stripe = new THREE.Mesh(
        new THREE.BoxGeometry(1.66, 0.35, 1.66),
        new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.35, metalness: 0.5 })
      );
      stripe.position.y = 0.8;
      const beacon = new THREE.Mesh(
        new THREE.CylinderGeometry(0.16, 0.45, 55, 10, 1, true),
        new THREE.MeshBasicMaterial({
          color: 0xfacc15,
          transparent: true,
          opacity: 0.24,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      beacon.position.y = 28;
      group.add(crate, stripe, beacon);
    } else if (kind === 'weapon' && weaponId) {
      // Render REAL floating 3D Weapon Mesh with rarity ground ring & subtle beacon
      const w = WEAPONS[weaponId];
      colorHex = w.rarity === 'legendary' ? 0xfacc15 : w.rarity === 'epic' ? 0xa855f7 : w.rarity === 'rare' ? 0x38bdf8 : 0xf97316;
      label = w.name;
      sublabel = `Press E or walk over (${w.category})`;

      const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.55, 0.78, 20),
        new THREE.MeshBasicMaterial({
          color: colorHex,
          transparent: true,
          opacity: 0.78,
          side: THREE.DoubleSide,
        })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.08;

      const beam = new THREE.Mesh(
        new THREE.CylinderGeometry(0.06, 0.14, 3.6, 8, 1, true),
        new THREE.MeshBasicMaterial({
          color: colorHex,
          transparent: true,
          opacity: 0.18,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      beam.position.y = 1.8;

      const weaponModel = createWeaponMesh(weaponId);
      weaponModel.scale.setScalar(1.45);
      weaponModel.position.set(0, 0.65, 0);
      weaponModel.rotation.z = 0.22;
      group.add(ring, beam, weaponModel);
    } else {
      if (kind === 'medkit') {
        colorHex = 0x22c55e;
        label = 'Medkit';
        sublabel = '+80 HP';
      } else if (kind === 'gloo') {
        colorHex = 0x38bdf8;
        label = 'Gloo Wall x2';
        sublabel = 'Deployable cover';
      } else if (kind === 'vest') {
        colorHex = 0x3b82f6;
        label = `Lv.${level} Vest`;
        sublabel = 'Body armor';
      } else if (kind === 'helmet') {
        colorHex = 0x6366f1;
        label = `Lv.${level} Helmet`;
        sublabel = 'Head protection';
      }

      const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.45, 0.62, 16),
        new THREE.MeshBasicMaterial({
          color: colorHex,
          transparent: true,
          opacity: 0.65,
          side: THREE.DoubleSide,
        })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.06;

      const box = new THREE.Mesh(
        new THREE.BoxGeometry(0.55, 0.36, 0.55),
        new THREE.MeshStandardMaterial({
          color: colorHex,
          emissive: colorHex,
          emissiveIntensity: 0.32,
          roughness: 0.35,
          metalness: 0.45,
        })
      );
      box.position.y = 0.48;
      group.add(ring, box);
    }

    this.dynamicGroup.add(group);
    const item: LootItem = {
      id: `loot_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      kind,
      weaponId,
      level,
      label,
      sublabel,
      x,
      y,
      z,
      mesh: group,
      collected: false,
      isAirdrop,
      descending: isAirdrop,
    };
    this.lootItems.push(item);
    return item;
  }

  private spawnBots(count: number, clashMode: boolean): void {
    const charIds: CharacterId[] = ['kelly', 'alok', 'hayato', 'moco'];
    const clashWeapons: WeaponId[] = ['m4a1', 'ak47', 'mp40', 'm1887', 'deagle'];

    for (let i = 0; i < count; i++) {
      const id = `bot_${i}`;
      const cId = charIds[i % charIds.length];
      const rig = createCharacterModel(cId, this.textures.contactShadow, id, true);

      if (clashMode) {
        const spread = (i - (count - 1) / 2) * 8.5;
        const bx = spread + (Math.random() - 0.5) * 3;
        const bz = -22 + (Math.random() - 0.5) * 6;
        const by = groundHeightAt(bx, bz);
        const wId = clashWeapons[i % clashWeapons.length];
        rig.setWeapon(wId);
        rig.setArmorVisual(2, 2);
        rig.root.position.set(bx, by, bz);
        rig.root.visible = true;
        this.dynamicGroup.add(rig.root);

        this.bots.push({
          id,
          name: BOT_NAMES[i % BOT_NAMES.length],
          rig,
          x: bx,
          y: by,
          z: bz,
          vy: 0,
          yaw: 0,
          hp: 200,
          maxHp: 200,
          vestLevel: 2,
          helmetLevel: 2,
          weaponId: wId,
          glooWalls: 2,
          alive: true,
          dropState: 'ground',
          jumpAtProgress: 0,
          dropTarget: new THREE.Vector3(bx, by, bz),
          targetPos: new THREE.Vector3(bx, by, bz),
          fireCooldown: 0.9 + Math.random() * 1.1,
          strafeDir: Math.random() > 0.5 ? 1 : -1,
          strafeTimer: 1.5 + Math.random() * 2,
          lastFiredTime: -10,
          taggedUntil: 0,
          animPhase: Math.random() * 6,
          muzzleFlashTimer: 0,
          recoilAnim: 0,
          equipAnim: 0,
          punchTimer: 0,
          punchSide: 1,
        });
      } else {
        // BERMUDA CLASSIC: Every bot starts ABOARD THE PLANE with NO weapon!
        const lm = LANDMARKS[i % LANDMARKS.length];
        const a = Math.random() * Math.PI * 2;
        const r = 8 + Math.random() * 22;
        const targetX = THREE.MathUtils.clamp(lm.x + Math.cos(a) * r, -96, 96);
        const targetZ = THREE.MathUtils.clamp(lm.z + Math.sin(a) * r, -96, 96);

        rig.setWeapon(null);
        rig.setArmorVisual(0, 0);
        rig.root.visible = false; // Hidden inside plane until they jump!
        this.dynamicGroup.add(rig.root);

        this.bots.push({
          id,
          name: BOT_NAMES[i % BOT_NAMES.length],
          rig,
          x: this.planeStart.x,
          y: this.planeStart.y,
          z: this.planeStart.z,
          vy: 0,
          yaw: this.planeHeadingYaw,
          hp: 200,
          maxHp: 200,
          vestLevel: 0,
          helmetLevel: 0,
          weaponId: null, // Unarmed until picking up a ground weapon!
          glooWalls: 1,
          alive: true,
          dropState: 'in_plane',
          jumpAtProgress: 0.14 + (i / count) * 0.68 + (Math.random() - 0.5) * 0.05,
          dropTarget: new THREE.Vector3(targetX, 0, targetZ),
          targetPos: new THREE.Vector3(targetX, 0, targetZ),
          fireCooldown: 0.8 + Math.random() * 1.0,
          strafeDir: Math.random() > 0.5 ? 1 : -1,
          strafeTimer: 1.5 + Math.random() * 2,
          lastFiredTime: -10,
          taggedUntil: 0,
          animPhase: Math.random() * 6,
          muzzleFlashTimer: 0,
          recoilAnim: 0,
          equipAnim: 0,
          punchTimer: 0,
          punchSide: 1,
        });
      }
    }
  }

  private showAnnouncement(text: string, duration = 2.4): void {
    this.announcement = text;
    this.announcementTimer = duration;
  }

  private addKillFeed(
    killer: string,
    victim: string,
    weapon: string,
    headshot: boolean,
    isPlayerKiller: boolean,
    isPlayerVictim: boolean
  ): void {
    this.killFeed.unshift({
      id: this.killFeedCounter++,
      killer,
      victim,
      weapon,
      headshot,
      isPlayerKiller,
      isPlayerVictim,
      timestamp: performance.now(),
    });
    if (this.killFeed.length > 4) {
      this.killFeed.pop();
    }
  }

  private updateZoneVisuals(): void {
    this.world.safeZoneWall.position.set(this.zoneCurrent.x, 44, this.zoneCurrent.z);
    this.world.safeZoneWall.scale.set(
      Math.max(1.5, this.zoneCurrent.radius),
      1,
      Math.max(1.5, this.zoneCurrent.radius)
    );
    this.world.nextZoneRing.visible =
      this.phase === 'plane' || this.phase === 'playing' || this.phase === 'parachute';
    this.world.nextZoneRing.position.set(
      this.zoneNext.x,
      groundHeightAt(this.zoneNext.x, this.zoneNext.z) + 0.25,
      this.zoneNext.z
    );
    this.world.nextZoneRing.scale.set(
      Math.max(1.5, this.zoneNext.radius),
      Math.max(1.5, this.zoneNext.radius),
      1
    );
  }

  // === INPUT HANDLERS ===
  private handleResize(): void {
    if (this.disposed) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  private handlePointerLockChange(): void {
    this.pointerLocked = document.pointerLockElement === this.renderer.domElement;
    if (!this.pointerLocked) {
      this.mouseDownLeft = false;
      this.mouseDownRight = false;
    }
    this.emitHud();
  }

  private handleKeyDown(e: KeyboardEvent): void {
    if (e.repeat && (e.code === 'KeyG' || e.code === 'KeyR' || e.code === 'KeyE' || e.code === 'KeyH')) return;
    this.keys.add(e.code);

    if (e.code === 'Escape') {
      if (this.phase === 'plane' || this.phase === 'playing' || this.phase === 'parachute' || this.phase === 'paused') {
        this.togglePause();
      }
      return;
    }

    if (this.phase === 'plane') {
      if (e.code === 'Space' || e.code === 'KeyF') {
        this.jumpFromPlane();
      }
      return;
    }

    if (this.phase === 'parachute') {
      if (e.code === 'Space') {
        this.deployParachuteEarly();
      }
      return;
    }

    if (this.phase !== 'playing') return;

    switch (e.code) {
      case 'Digit1':
        this.switchSlot(0);
        break;
      case 'Digit2':
        this.switchSlot(1);
        break;
      case 'Digit3':
        this.switchSlot(2);
        break;
      case 'KeyR':
        this.triggerReload();
        break;
      case 'KeyG':
        this.deployGlooWall();
        break;
      case 'KeyH':
      case 'Digit4':
        this.startMedkit();
        break;
      case 'KeyC':
        this.crouchToggle = !this.crouchToggle;
        break;
      case 'KeyE':
      case 'KeyF':
        this.interactNearbyLoot();
        break;
      case 'KeyV':
        this.toggleAds();
        break;
    }
  }

  private handleKeyUp(e: KeyboardEvent): void {
    this.keys.delete(e.code);
  }

  private handleMouseDown(e: MouseEvent): void {
    if (this.touchEnabled) return;
    if (this.phase !== 'playing' && this.phase !== 'parachute') return;
    soundEngine.unlock();

    if (!this.pointerLocked && this.phase === 'playing') {
      this.requestPointerLockSafe();
    }

    if (e.button === 0) {
      this.mouseDownLeft = true;
      this.fireRequestedOnce = true;
      if (!this.pointerLocked) {
        this.isDraggingLook = true;
        this.lastDragX = e.clientX;
        this.lastDragY = e.clientY;
      }
    } else if (e.button === 2) {
      this.mouseDownRight = true;
    }
  }

  private handleMouseUp(e: MouseEvent): void {
    if (e.button === 0) {
      this.mouseDownLeft = false;
      this.isDraggingLook = false;
    } else if (e.button === 2) {
      this.mouseDownRight = false;
    }
  }

  private handleMouseMove(e: MouseEvent): void {
    if (this.phase !== 'playing' && this.phase !== 'parachute') return;
    const isScoped = this.isPlayerScoped();
    const sens = isScoped ? 0.00095 : this.isPlayerAds() ? 0.0017 : 0.0024;

    if (this.pointerLocked) {
      this.pYaw -= e.movementX * sens;
      this.pPitch = THREE.MathUtils.clamp(this.pPitch - e.movementY * sens, -0.82, 0.72);
    } else if (this.isDraggingLook) {
      const dx = e.clientX - this.lastDragX;
      const dy = e.clientY - this.lastDragY;
      this.lastDragX = e.clientX;
      this.lastDragY = e.clientY;
      this.pYaw -= dx * sens * 1.4;
      this.pPitch = THREE.MathUtils.clamp(this.pPitch - dy * sens * 1.4, -0.82, 0.72);
    }
  }

  private handleWheel(e: WheelEvent): void {
    if (this.phase !== 'playing') return;
    const dir = e.deltaY > 0 ? 1 : -1;
    for (let step = 1; step <= 3; step++) {
      const next = (this.activeSlot + dir * step + 3) % 3;
      if (this.slots[next]) {
        this.switchSlot(next);
        break;
      }
    }
  }

  private isPlayerAds(): boolean {
    if (this.phase !== 'playing') return false;
    if (!this.slots[this.activeSlot]) return false;
    return this.mouseDownRight || this.adsToggle;
  }

  private isPlayerScoped(): boolean {
    if (!this.isPlayerAds()) return false;
    const slot = this.slots[this.activeSlot];
    return Boolean(slot && WEAPONS[slot.weaponId].hasScopeOverlay);
  }

  // === MAIN LOOP ===
  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick = (): void => {
    if (this.disposed) return;
    const now = performance.now();
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTimestamp) / 1000));
    this.lastTimestamp = now;

    this.update(dt, now);
    this.renderer.render(this.scene, this.camera);

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  private update(dt: number, nowMs: number): void {
    this.world.oceanMesh.position.y = -0.35 + Math.sin(nowMs * 0.0012) * 0.06;

    if (this.phase === 'lobby') {
      this.lobbyOrbitAngle += dt * 0.28;
      this.playerRig.root.rotation.y = Math.PI + Math.sin(this.lobbyOrbitAngle * 0.8) * 0.35;
      this.playerRig.bodyGroup.position.y = Math.sin(nowMs * 0.003) * 0.025;

      const camR = 5.4;
      this.camera.position.set(
        this.px + Math.sin(this.lobbyOrbitAngle * 0.45) * camR * 0.55,
        this.py + 2.05,
        this.pz + camR
      );
      this.camera.lookAt(this.px, this.py + 1.25, this.pz);
      return;
    }

    if (this.phase === 'paused' || this.phase === 'victory' || this.phase === 'eliminated') {
      this.updateEffects(dt);
      return;
    }

    this.survivalTime += dt;

    if (this.announcementTimer > 0) {
      this.announcementTimer -= dt;
      if (this.announcementTimer <= 0) this.announcement = null;
    }
    if (this.hitMarkerTimer > 0) {
      this.hitMarkerTimer -= dt;
      if (this.hitMarkerTimer <= 0) this.hitMarker = 'none';
    }
    if (this.damageFlash > 0) {
      this.damageFlash = Math.max(0, this.damageFlash - dt * 2.2);
    }
    if (this.playerMuzzleFlashTimer > 0) {
      this.playerMuzzleFlashTimer -= dt;
      if (this.playerMuzzleFlashTimer <= 0) {
        this.playerRig.muzzleFlash.visible = false;
      }
    }

    this.updateCargoPlane(dt);

    if (this.phase === 'plane') {
      // Keep player synced to plane belly while aboard
      this.px = this.planePos.x;
      this.py = this.planePos.y;
      this.pz = this.planePos.z;
      this.updatePlaneCamera(dt);
    } else if (this.phase === 'parachute') {
      this.updateParachute(dt);
      this.updateThirdPersonCamera(dt);
    } else if (this.phase === 'playing') {
      this.updatePlayerMovement(dt);
      this.updatePlayerCombat(dt, nowMs);
      this.updatePlayerPassives(dt);
      this.updateWeaponAnimations(dt, nowMs);
      this.updateThirdPersonCamera(dt);
    }

    this.updateSafeZone(dt);
    this.updateBots(dt, nowMs);
    this.updateLoot(dt, nowMs);
    this.updateGlooWallAnimations(dt);
    this.updateEffects(dt);

    this.hudEmitAccum += dt;
    if (this.hudEmitAccum >= 0.05) {
      this.hudEmitAccum = 0;
      this.emitHud();
    }
  }

  private updateCargoPlane(dt: number): void {
    if (!this.planeActive) return;
    const speed = this.planeIsDropFlight ? 0.042 : 0.048;
    this.planeProgress += dt * speed;

    this.planePos.lerpVectors(this.planeStart, this.planeEnd, Math.min(1.15, this.planeProgress));
    this.cargoPlane.position.copy(this.planePos);
    this.cargoPlane.rotation.y = this.planeHeadingYaw;

    // Auto-eject bots when plane reaches their scheduled drop progress
    if (this.planeIsDropFlight) {
      for (const bot of this.bots) {
        if (bot.alive && bot.dropState === 'in_plane' && this.planeProgress >= bot.jumpAtProgress) {
          this.ejectBotFromPlane(bot);
        }
      }

      // Auto-eject player near the end of the flight line
      if (this.phase === 'plane' && this.planeProgress >= 0.88) {
        this.jumpFromPlane();
      }
    }

    // Supply Airdrop flyby
    if (!this.planeIsDropFlight && !this.airdropDropped && this.planeProgress >= 0.48) {
      this.airdropDropped = true;
      const dropX = THREE.MathUtils.clamp(this.zoneNext.x + (Math.random() - 0.5) * 24, -85, 85);
      const dropZ = THREE.MathUtils.clamp(this.zoneNext.z + (Math.random() - 0.5) * 24, -85, 85);
      this.createLootPickup('airdrop', dropX, 78, dropZ, 'awm', 3, true);
      this.showAnnouncement('SUPPLY AIRDROP INCOMING — CHECK RADAR', 3.2);
    }

    if (this.planeProgress >= 1.12) {
      this.planeActive = false;
      this.cargoPlane.visible = false;
    }
  }

  private ejectBotFromPlane(bot: BotEntity): void {
    bot.dropState = 'freefall';
    bot.x = this.planePos.x + (Math.random() - 0.5) * 4;
    bot.y = this.planePos.y - 4.5;
    bot.z = this.planePos.z + (Math.random() - 0.5) * 4;
    bot.rig.root.visible = true;
    bot.rig.root.position.set(bot.x, bot.y, bot.z);
    bot.rig.parachuteGroup.visible = false;
  }

  private updatePlaneCamera(dt: number): void {
    const behindX = this.planePos.x + Math.sin(this.planeHeadingYaw) * 28;
    const behindZ = this.planePos.z + Math.cos(this.planeHeadingYaw) * 28;
    const targetPos = _v1.set(behindX, this.planePos.y + 13, behindZ);

    this.camPos.x = THREE.MathUtils.damp(this.camPos.x, targetPos.x, 8, dt);
    this.camPos.y = THREE.MathUtils.damp(this.camPos.y, targetPos.y, 8, dt);
    this.camPos.z = THREE.MathUtils.damp(this.camPos.z, targetPos.z, 8, dt);

    const lookAtPos = _v2.set(
      this.planePos.x - Math.sin(this.planeHeadingYaw) * 18,
      this.planePos.y - 16,
      this.planePos.z - Math.cos(this.planeHeadingYaw) * 18
    );
    this.camLook.lerp(lookAtPos, 1 - Math.exp(-8 * dt));
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camLook);
  }

  private updateParachute(dt: number): void {
    const groundY = groundHeightAt(this.px, this.pz);
    const altitude = Math.max(0, this.py - groundY);

    if (!this.parachuteOpen && altitude <= 42) {
      this.parachuteOpen = true;
      this.playerRig.parachuteGroup.visible = true;
      soundEngine.playPickup();
      this.showAnnouncement('PARACHUTE DEPLOYED', 1.5);
    }

    if (this.keys.has('ArrowLeft')) this.pYaw += dt * 1.9;
    if (this.keys.has('ArrowRight')) this.pYaw -= dt * 1.9;

    const keyF = (this.keys.has('KeyW') ? 1 : 0) - (this.keys.has('KeyS') ? 1 : 0);
    const keyR = (this.keys.has('KeyD') ? 1 : 0) - (this.keys.has('KeyA') ? 1 : 0);
    const moveF = Math.abs(this.touchMoveY) > 0.08 ? this.touchMoveY : keyF;
    const moveR = Math.abs(this.touchMoveX) > 0.08 ? this.touchMoveX : keyR;
    const glideSpeed = this.parachuteOpen ? 20 : 27;
    const fallSpeed = this.parachuteOpen ? 10.5 : 22;

    const sinY = Math.sin(this.pYaw);
    const cosY = Math.cos(this.pYaw);
    const dx = (-sinY * moveF + cosY * moveR) * glideSpeed * dt;
    const dz = (-cosY * moveF - sinY * moveR) * glideSpeed * dt;

    this.px = THREE.MathUtils.clamp(this.px + dx, -108, 108);
    this.pz = THREE.MathUtils.clamp(this.pz + dz, -108, 108);
    this.py -= fallSpeed * dt;

    this.playerRig.root.position.set(this.px, this.py, this.pz);
    this.playerRig.root.rotation.y = this.pYaw;
    this.playerRig.bodyGroup.rotation.x = this.parachuteOpen ? -0.15 : -0.65;

    if (this.py <= groundY + 0.15) {
      this.py = groundY;
      this.onGround = true;
      this.parachuteOpen = false;
      this.playerRig.parachuteGroup.visible = false;
      this.playerRig.bodyGroup.rotation.x = 0;
      this.phase = 'playing';
      this.pPitch = -0.05;
      this.showAnnouncement(
        this.slots.some(Boolean)
          ? 'TOUCHDOWN — ELIMINATE RIVALS FOR BOOYAH!'
          : 'TOUCHDOWN — FIND A WEAPON FAST!',
        3.0
      );
      this.emitHud();
    }
  }

  private updatePlayerMovement(dt: number): void {
    if (this.keys.has('ArrowLeft')) this.pYaw += dt * 2.1;
    if (this.keys.has('ArrowRight')) this.pYaw -= dt * 2.1;
    if (this.keys.has('ArrowUp')) this.pPitch = THREE.MathUtils.clamp(this.pPitch + dt * 1.3, -0.82, 0.72);
    if (this.keys.has('ArrowDown')) this.pPitch = THREE.MathUtils.clamp(this.pPitch - dt * 1.3, -0.82, 0.72);

    const charDef = CHARACTERS[this.selectedChar];
    const keyF = (this.keys.has('KeyW') ? 1 : 0) - (this.keys.has('KeyS') ? 1 : 0);
    const keyR = (this.keys.has('KeyD') ? 1 : 0) - (this.keys.has('KeyA') ? 1 : 0);
    const hasTouchMove = Math.hypot(this.touchMoveX, this.touchMoveY) > 0.1;
    const moveF = hasTouchMove ? this.touchMoveY : keyF;
    const moveR = hasTouchMove ? this.touchMoveX : keyR;
    const isMoving = Math.hypot(moveF, moveR) > 0.05;

    const wantsSprint =
      ((this.keys.has('ShiftLeft') || this.keys.has('ShiftRight')) && moveF > 0) ||
      (hasTouchMove && this.touchMoveY > 0.78 && !this.isPlayerAds() && !this.crouchToggle);

    if (wantsSprint && this.healing) this.healing = false;

    let speed = 8.4 * charDef.speedMult;
    if (wantsSprint) speed *= 1.38;
    else if (this.crouchToggle) speed *= 0.56;
    else if (this.isPlayerAds() || this.healing) speed *= 0.58;

    const sinY = Math.sin(this.pYaw);
    const cosY = Math.cos(this.pYaw);

    let dirX = -sinY * moveF + cosY * moveR;
    let dirZ = -cosY * moveF - sinY * moveR;
    const len = Math.hypot(dirX, dirZ);
    if (len > 0.001) {
      dirX /= len;
      dirZ /= len;
    }

    const dampFactor = 1 - Math.exp(-14 * dt);
    this.pvx = THREE.MathUtils.lerp(this.pvx, dirX * speed, dampFactor);
    this.pvz = THREE.MathUtils.lerp(this.pvz, dirZ * speed, dampFactor);

    if (this.keys.has('Space') && this.onGround) {
      this.pvy = 7.4;
      this.onGround = false;
      this.crouchToggle = false;
    }

    this.pvy -= 21 * dt;
    const resolved = this.resolveCollisions(this.px + this.pvx * dt, this.pz + this.pvz * dt, this.py, 0.48);

    this.px = resolved.x;
    this.pz = resolved.z;
    this.py += this.pvy * dt;

    const groundY = Math.max(-0.2, groundHeightAt(this.px, this.pz));
    if (this.py <= groundY) {
      this.py = groundY;
      this.pvy = 0;
      this.onGround = true;
    }

    const distFromCenter = Math.hypot(this.px, this.pz);
    if (distFromCenter > ISLAND_RADIUS - 4) {
      const s = (ISLAND_RADIUS - 4) / distFromCenter;
      this.px *= s;
      this.pz *= s;
    }

    this.playerRig.root.position.set(this.px, this.py, this.pz);
    this.playerRig.root.rotation.y = this.pYaw;

    const crouchY = this.crouchToggle ? -0.34 : 0;
    this.playerRig.bodyGroup.position.y = THREE.MathUtils.damp(
      this.playerRig.bodyGroup.position.y,
      crouchY,
      14,
      dt
    );

    if (isMoving && this.onGround) {
      this.playerAnimPhase += dt * (wantsSprint ? 13 : 9);
      const swing = Math.sin(this.playerAnimPhase) * (wantsSprint ? 0.65 : 0.42);
      this.playerRig.leftLeg.rotation.x = swing;
      this.playerRig.rightLeg.rotation.x = -swing;
    } else {
      this.playerRig.leftLeg.rotation.x = THREE.MathUtils.damp(this.playerRig.leftLeg.rotation.x, 0, 12, dt);
      this.playerRig.rightLeg.rotation.x = THREE.MathUtils.damp(this.playerRig.rightLeg.rotation.x, 0, 12, dt);
    }

    this.playerRig.headGroup.rotation.x = this.pPitch * 0.45;
  }

  private updateWeaponAnimations(dt: number, nowMs: number): void {
    // Decay animation timers
    this.playerRecoilAnim = Math.max(0, this.playerRecoilAnim - dt * 8.5);
    this.playerEquipAnim = Math.max(0, this.playerEquipAnim - dt * 3.8);
    this.playerPunchTimer = Math.max(0, this.playerPunchTimer - dt);
    this.playerGlooAnim = Math.max(0, this.playerGlooAnim - dt);

    const hasWeapon = Boolean(this.slots[this.activeSlot]);
    const isMoving = Math.hypot(this.pvx, this.pvz) > 1.2 && this.onGround;
    const isSprinting =
      (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight')) &&
      this.keys.has('KeyW') &&
      !this.isPlayerAds() &&
      !this.crouchToggle;
    const isAds = this.isPlayerAds();

    this.playerRig.medkitMesh.visible = this.healing;

    const pivot = this.playerRig.weaponAnimPivot;
    const lArm = this.playerRig.leftArm;
    const rArm = this.playerRig.rightArm;

    if (this.healing) {
      // Healing pose: weapon tucked low, left arm holds glowing green medkit near chest
      const pulse = Math.sin(nowMs * 0.012) * 0.08;
      rArm.rotation.x = THREE.MathUtils.damp(rArm.rotation.x, -0.55, 10, dt);
      rArm.rotation.y = THREE.MathUtils.damp(rArm.rotation.y, 0.25, 10, dt);
      lArm.rotation.x = THREE.MathUtils.damp(lArm.rotation.x, 0.42 + pulse, 12, dt);
      lArm.rotation.y = THREE.MathUtils.damp(lArm.rotation.y, -0.45, 12, dt);
      pivot.position.set(0, -0.05, 0.04);
      pivot.rotation.set(-0.4, 0, 0.25);
      return;
    }

    if (this.playerGlooAnim > 0) {
      // Snappy forward flick when throwing Gloo Wall
      const t = this.playerGlooAnim / 0.28;
      lArm.rotation.x = 0.85 * Math.sin(t * Math.PI);
      rArm.rotation.x = this.pPitch * 0.6 + 0.35 * Math.sin(t * Math.PI);
      pivot.position.set(0, -0.04 * t, 0.05 * t);
      return;
    }

    if (!hasWeapon) {
      // Unarmed combat stance + alternating fist punch animation
      if (this.playerPunchTimer > 0) {
        const p = Math.sin((this.playerPunchTimer / 0.26) * Math.PI);
        if (this.playerPunchSide > 0) {
          rArm.rotation.x = 1.05 * p + this.pPitch * 0.3;
          rArm.rotation.y = -0.25 * p;
          lArm.rotation.x = -0.35;
        } else {
          lArm.rotation.x = 1.05 * p + this.pPitch * 0.3;
          lArm.rotation.y = 0.25 * p;
          rArm.rotation.x = -0.35;
        }
        this.playerRig.bodyGroup.rotation.y = this.playerPunchSide * 0.24 * p;
      } else {
        const swing = isMoving ? Math.sin(this.playerAnimPhase) * (isSprinting ? 0.65 : 0.38) : 0;
        rArm.rotation.x = THREE.MathUtils.damp(rArm.rotation.x, -swing - 0.15, 12, dt);
        lArm.rotation.x = THREE.MathUtils.damp(lArm.rotation.x, swing - 0.15, 12, dt);
        rArm.rotation.y = THREE.MathUtils.damp(rArm.rotation.y, 0, 12, dt);
        lArm.rotation.y = THREE.MathUtils.damp(lArm.rotation.y, 0, 12, dt);
        this.playerRig.bodyGroup.rotation.y = THREE.MathUtils.damp(this.playerRig.bodyGroup.rotation.y, 0, 14, dt);
      }
      pivot.position.set(0, 0, 0);
      pivot.rotation.set(0, 0, 0);
      return;
    }

    this.playerRig.bodyGroup.rotation.y = THREE.MathUtils.damp(this.playerRig.bodyGroup.rotation.y, 0, 14, dt);

    if (this.reloading) {
      // Tactical Reload animation: tilt gun down/sideways + left arm magazine swap pulse
      const rp = Math.min(1, this.reloadTimer / this.reloadDuration);
      const dip = Math.sin(rp * Math.PI);
      const magPulse = rp > 0.32 && rp < 0.72 ? Math.sin(((rp - 0.32) / 0.4) * Math.PI) : 0;
      pivot.position.set(-0.08 * dip, -0.14 * dip, 0.08 * magPulse);
      pivot.rotation.set(-0.55 * dip, 0.35 * dip, 0.72 * dip);
      rArm.rotation.x = this.pPitch * 0.45 - 0.35 * dip;
      rArm.rotation.y = THREE.MathUtils.damp(rArm.rotation.y, -0.18 * dip, 12, dt);
      lArm.rotation.x = 0.25 + 0.55 * magPulse;
      lArm.rotation.y = -0.35 * dip - 0.28 * magPulse;
      return;
    }

    // Active Firearm Animations: Equip rise + Recoil kickback + Sprint carry bob + ADS steady aim
    const bobX = isMoving ? Math.cos(this.playerAnimPhase) * (isAds ? 0.008 : isSprinting ? 0.032 : 0.018) : 0;
    const bobY = isMoving ? Math.abs(Math.sin(this.playerAnimPhase)) * (isAds ? 0.006 : isSprinting ? 0.034 : 0.018) : Math.sin(nowMs * 0.003) * 0.006;

    const recoilZ = this.playerRecoilAnim * 0.14;
    const recoilPitch = this.playerRecoilAnim * 0.24;
    const equipDrop = this.playerEquipAnim * 0.22;
    const equipTilt = this.playerEquipAnim * 0.75;

    const sprintTiltX = isSprinting ? -0.32 : 0;
    const sprintTiltY = isSprinting ? 0.42 : 0;

    pivot.position.set(bobX, bobY - equipDrop, recoilZ);
    pivot.rotation.set(
      recoilPitch + sprintTiltX - equipTilt * 0.65,
      sprintTiltY + equipTilt * 0.3,
      equipTilt * 0.25
    );

    const aimPitch = this.pPitch * 0.68 + recoilPitch * 0.45;
    rArm.rotation.x = THREE.MathUtils.damp(rArm.rotation.x, aimPitch, 18, dt);
    rArm.rotation.y = THREE.MathUtils.damp(rArm.rotation.y, isAds ? -0.05 : 0, 14, dt);
    lArm.rotation.x = THREE.MathUtils.damp(lArm.rotation.x, aimPitch * 0.8 + (isSprinting ? -0.25 : 0.12), 16, dt);
    lArm.rotation.y = THREE.MathUtils.damp(lArm.rotation.y, isAds ? -0.2 : -0.1, 14, dt);
  }

  private updateGlooWallAnimations(dt: number): void {
    for (const g of this.glooEntities) {
      if (g.spawnAnim < 1) {
        g.spawnAnim = Math.min(1, g.spawnAnim + dt * 6.8);
        const easeOut = 1 - Math.pow(1 - g.spawnAnim, 3);
        g.group.scale.set(
          0.4 + 0.6 * easeOut,
          0.08 + 0.92 * easeOut,
          0.4 + 0.6 * easeOut
        );
      }
    }
  }

  private resolveCollisions(
    x: number,
    z: number,
    y: number,
    radius: number
  ): { x: number; z: number } {
    let rx = x;
    let rz = z;

    for (const c of this.world.colliders) {
      if (y > c.maxY - 0.1 || y + 1.7 < c.minY) continue;
      const closestX = THREE.MathUtils.clamp(rx, c.minX, c.maxX);
      const closestZ = THREE.MathUtils.clamp(rz, c.minZ, c.maxZ);
      const dx = rx - closestX;
      const dz = rz - closestZ;
      const distSq = dx * dx + dz * dz;
      if (distSq < radius * radius) {
        const dist = Math.sqrt(distSq);
        if (dist > 0.0001) {
          const push = radius - dist;
          rx += (dx / dist) * push;
          rz += (dz / dist) * push;
        } else {
          const penL = Math.abs(rx - c.minX);
          const penR = Math.abs(c.maxX - rx);
          const penN = Math.abs(rz - c.minZ);
          const penS = Math.abs(c.maxZ - rz);
          const minP = Math.min(penL, penR, penN, penS);
          if (minP === penL) rx = c.minX - radius;
          else if (minP === penR) rx = c.maxX + radius;
          else if (minP === penN) rz = c.minZ - radius;
          else rz = c.maxZ + radius;
        }
      }
    }

    // Collide smoothly against deployed Gloo Wall front shield peak
    for (const g of this.glooEntities) {
      const dx = rx - g.x;
      const dz = rz - g.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 1.05 + radius && dist > 0.001) {
        const push = 1.05 + radius - dist;
        rx += (dx / dist) * push;
        rz += (dz / dist) * push;
      }
    }

    return { x: rx, z: rz };
  }

  private updatePlayerCombat(dt: number, nowMs: number): void {
    if (this.fireCooldown > 0) this.fireCooldown -= dt;
    this.recoilKick = THREE.MathUtils.damp(this.recoilKick, 0, 14, dt);

    if (this.reloading) {
      this.reloadTimer += dt;
      if (this.reloadTimer >= this.reloadDuration) {
        const slot = this.slots[this.activeSlot];
        if (slot) {
          const def = WEAPONS[slot.weaponId];
          const needed = def.magSize - slot.ammoInMag;
          const transfer = Math.min(needed, slot.reserveAmmo);
          slot.ammoInMag += transfer;
          slot.reserveAmmo -= transfer;
        }
        this.reloading = false;
        this.emitHud();
      }
    }

    if (this.healing) {
      this.healTimer += dt;
      if (this.healTimer >= this.healDuration) {
        this.healing = false;
        this.medkits = Math.max(0, this.medkits - 1);
        this.hp = Math.min(this.maxHp, this.hp + 80);
        soundEngine.playHealComplete();
        this.showAnnouncement('MEDKIT APPLIED +80 HP', 1.4);
        this.emitHud();
      }
    }

    const firingHeld = this.mouseDownLeft || this.touchFireHeld;

    const slot = this.slots[this.activeSlot];
    if (!slot) {
      // Unarmed Fist Melee Punch!
      if ((this.fireRequestedOnce || firingHeld) && this.fireCooldown <= 0) {
        this.fireRequestedOnce = false;
        this.performPlayerPunch(nowMs);
      }
      return;
    }

    const weapon = WEAPONS[slot.weaponId];
    const wantsFire = weapon.automatic
      ? firingHeld || this.fireRequestedOnce
      : this.fireRequestedOnce;

    if (wantsFire && this.fireCooldown <= 0 && !this.reloading) {
      this.fireRequestedOnce = false;
      if (slot.ammoInMag <= 0) {
        this.triggerReload();
        return;
      }
      this.firePlayerWeapon(slot, nowMs);
    } else if (!firingHeld) {
      this.fireRequestedOnce = false;
    }
  }

  private performPlayerPunch(nowMs: number): void {
    this.healing = false;
    this.fireCooldown = 0.42;
    this.playerPunchTimer = 0.26;
    this.playerPunchSide *= -1;
    soundEngine.playPunch();

    const range = 3.4;
    const fx = -Math.sin(this.pYaw);
    const fz = -Math.cos(this.pYaw);

    for (const bot of this.bots) {
      if (!bot.alive || bot.dropState !== 'ground') continue;
      const dx = bot.x - this.px;
      const dz = bot.z - this.pz;
      const dist = Math.hypot(dx, dz);
      if (dist > range) continue;
      const dot = (dx * fx + dz * fz) / Math.max(0.001, dist);
      if (dot > 0.35) {
        const isHead = this.pPitch > 0.08;
        this.applyDamageToBot(
          bot,
          isHead ? 44 : 28,
          isHead,
          'Fists',
          'YOU',
          true,
          new THREE.Vector3(bot.x, bot.y + (isHead ? 1.65 : 1.1), bot.z),
          nowMs
        );
        break;
      }
    }
  }

  private firePlayerWeapon(slot: WeaponSlotState, nowMs: number): void {
    const weapon = WEAPONS[slot.weaponId];
    const charDef = CHARACTERS[this.selectedChar];
    this.healing = false;

    slot.ammoInMag--;
    this.fireCooldown = 1 / weapon.fireRate;
    this.recoilKick = Math.min(0.14, this.recoilKick + weapon.recoilPitch * 2.2);
    this.playerRecoilAnim = Math.min(1.0, this.playerRecoilAnim + (weapon.id === 'awm' || weapon.id === 'm1887' ? 1.0 : 0.72));
    this.pPitch = THREE.MathUtils.clamp(this.pPitch + weapon.recoilPitch * 0.45, -0.82, 0.72);

    this.playerRig.muzzleFlash.visible = true;
    this.playerRig.muzzleFlash.rotation.z = Math.random() * Math.PI * 2;
    this.playerMuzzleFlashTimer = 0.055;

    soundEngine.playGunshot(weapon.id, 1.0);

    this.playerRig.root.updateMatrixWorld(true);
    const muzzleWorld = new THREE.Vector3();
    this.playerRig.muzzlePoint.getWorldPosition(muzzleWorld);

    // Eject spinning brass shell casing from gun right side!
    this.spawnShellCasing(muzzleWorld, this.pYaw);

    const botHitMeshes: THREE.Object3D[] = [];
    for (const bot of this.bots) {
      if (!bot.alive || bot.dropState === 'in_plane') continue;
      botHitMeshes.push(bot.rig.headHitbox, bot.rig.bodyHitbox);
    }
    const glooMeshes = this.glooEntities.map((g) => g.hitMesh);
    const allTargets: THREE.Object3D[] = [
      ...botHitMeshes,
      ...glooMeshes,
      ...this.world.bulletMeshes,
    ];

    const isAds = this.isPlayerAds();
    const baseSpread = isAds ? weapon.adsSpread : weapon.spread;

    for (let p = 0; p < weapon.pellets; p++) {
      const sx = (Math.random() - 0.5) * baseSpread * 2;
      const sy = (Math.random() - 0.5) * baseSpread * 2;
      _ndcCenter.set(sx, sy);
      _raycaster.setFromCamera(_ndcCenter, this.camera);
      _raycaster.far = weapon.range;

      const hits = _raycaster.intersectObjects(allTargets, false);
      const endPoint = _raycaster.ray.origin
        .clone()
        .add(_raycaster.ray.direction.clone().multiplyScalar(weapon.range));

      if (hits.length > 0) {
        const hit = hits[0];
        endPoint.copy(hit.point);
        const ud = hit.object.userData;

        if (ud?.entityId && ud?.isBot) {
          const bot = this.bots.find((b) => b.id === ud.entityId);
          if (bot && bot.alive) {
            const isHead = ud.hitbox === 'head';
            let rawDmg = weapon.damage;
            if (isHead) {
              rawDmg *= weapon.headshotMult * charDef.headshotBonus;
              const helmetReduce = bot.helmetLevel === 3 ? 0.35 : bot.helmetLevel === 2 ? 0.25 : bot.helmetLevel === 1 ? 0.14 : 0;
              rawDmg *= 1 - helmetReduce / charDef.armorPen;
            } else {
              const vestReduce = bot.vestLevel === 3 ? 0.42 : bot.vestLevel === 2 ? 0.28 : bot.vestLevel === 1 ? 0.16 : 0;
              rawDmg *= 1 - vestReduce / charDef.armorPen;
            }

            const finalDmg = Math.max(8, Math.round(rawDmg));
            this.applyDamageToBot(bot, finalDmg, isHead, weapon.name, 'YOU', true, hit.point, nowMs);
          }
        } else if (ud?.glooId) {
          this.damageGlooWall(ud.glooId, weapon.damage * 1.15, hit.point);
        } else if (ud?.barrelId) {
          this.damageBarrel(ud.barrelId, weapon.damage, 'YOU', true);
        } else {
          this.spawnImpactParticles(hit.point, 0xd6d3d1, 3);
        }
      }

      this.spawnTracer(muzzleWorld, endPoint, weapon.id === 'awm' ? 0xfef08a : 0xffedd5);
    }

    if (slot.ammoInMag === 0 && slot.reserveAmmo > 0) {
      this.triggerReload();
    }
  }

  private spawnShellCasing(origin: THREE.Vector3, yaw: number): void {
    const mat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
    const mesh = new THREE.Mesh(this.shellGeo, mat);
    mesh.position.copy(origin);
    this.dynamicGroup.add(mesh);

    const rightX = Math.cos(yaw);
    const rightZ = -Math.sin(yaw);
    this.particles.push({
      mesh,
      vel: new THREE.Vector3(
        rightX * (2.6 + Math.random() * 1.2),
        2.2 + Math.random() * 1.1,
        rightZ * (2.6 + Math.random() * 1.2)
      ),
      life: 0.48,
      maxLife: 0.48,
      gravity: 14,
    });
  }

  private applyDamageToBot(
    bot: BotEntity,
    dmg: number,
    headshot: boolean,
    weaponName: string,
    attackerName: string,
    attackerIsPlayer: boolean,
    hitPoint: THREE.Vector3,
    nowMs: number
  ): void {
    if (!bot.alive) return;
    bot.hp -= dmg;

    if (attackerIsPlayer) {
      this.damageDealt += dmg;
      if (this.selectedChar === 'moco') {
        bot.taggedUntil = nowMs + 8500;
      }
      soundEngine.playHit(headshot);
      this.hitMarker = headshot ? 'head' : 'body';
      this.hitMarkerTimer = 0.24;

      _v1.copy(hitPoint).project(this.camera);
      if (_v1.z < 1) {
        const sx = ((_v1.x + 1) / 2) * window.innerWidth;
        const sy = ((-_v1.y + 1) / 2) * window.innerHeight;
        this.callbacks.onDamageNumber({
          id: this.damageNumCounter++,
          amount: dmg,
          headshot,
          screenX: sx + (Math.random() - 0.5) * 18,
          screenY: sy - 10,
          createdAt: nowMs,
        });
      }
    }

    this.spawnImpactParticles(hitPoint, headshot ? 0xef4444 : 0xf59e0b, headshot ? 7 : 4);

    // Bot deploys defensive Gloo Wall directly between itself and the player!
    if (bot.alive && bot.dropState === 'ground' && bot.hp < 95 && bot.hp > 0 && bot.glooWalls > 0) {
      bot.glooWalls--;
      const facePlayerYaw = Math.atan2(bot.x - this.px, bot.z - this.pz);
      const gx = bot.x - Math.sin(facePlayerYaw) * 2.9;
      const gz = bot.z - Math.cos(facePlayerYaw) * 2.9;
      this.spawnGlooWallAt(gx, groundHeightAt(gx, gz), gz, facePlayerYaw);
    }

    if (bot.hp <= 0) {
      bot.alive = false;
      this.dynamicGroup.remove(bot.rig.root);
      this.spawnImpactParticles(new THREE.Vector3(bot.x, bot.y + 1, bot.z), 0xf97316, 10);

      if (bot.dropState === 'ground') {
        const dropKind = bot.weaponId ? 'weapon' : Math.random() < 0.5 ? 'gloo' : 'medkit';
        this.createLootPickup(dropKind, bot.x, groundHeightAt(bot.x, bot.z), bot.z, bot.weaponId ?? undefined);
      }

      this.addKillFeed(attackerName, bot.name, weaponName, headshot, attackerIsPlayer, false);

      if (attackerIsPlayer) {
        this.kills++;
        if (headshot) this.headshots++;
        this.hitMarker = 'kill';
        this.hitMarkerTimer = 0.4;
        soundEngine.playElimination();
        this.showAnnouncement(
          headshot ? `HEADSHOT ELIMINATION — ${bot.name}` : `ELIMINATED ${bot.name}`,
          2.1
        );
      }

      this.checkWinCondition();
    }
  }

  private damageGlooWall(glooId: string, dmg: number, hitPoint: THREE.Vector3): void {
    const idx = this.glooEntities.findIndex((g) => g.id === glooId);
    if (idx === -1) return;
    const g = this.glooEntities[idx];
    g.hp -= dmg;
    this.spawnImpactParticles(hitPoint, 0x7dd3fc, 5);

    const mat = g.hitMesh.material as THREE.MeshStandardMaterial;
    mat.opacity = Math.max(0.35, 0.35 + (g.hp / g.maxHp) * 0.55);

    if (g.hp <= 0) {
      this.dynamicGroup.remove(g.group);
      this.glooEntities.splice(idx, 1);
      this.spawnImpactParticles(new THREE.Vector3(g.x, g.y + 1.2, g.z), 0x38bdf8, 12);
    }
  }

  private damageBarrel(barrelId: string, dmg: number, attackerName: string, attackerIsPlayer: boolean): void {
    const barrel = this.world.barrels.find((b) => b.id === barrelId);
    if (!barrel || barrel.exploded) return;
    barrel.hp -= dmg;
    if (barrel.hp > 0) return;

    barrel.exploded = true;
    barrel.mesh.visible = false;
    soundEngine.playExplosion();

    const origin = new THREE.Vector3(barrel.x, barrel.y + 0.8, barrel.z);
    this.spawnImpactParticles(origin, 0xf97316, 18);
    this.spawnImpactParticles(origin, 0xfef08a, 10);

    const blastRadius = 9.5;
    for (const bot of this.bots) {
      if (!bot.alive || bot.dropState !== 'ground') continue;
      const dist = Math.hypot(bot.x - barrel.x, bot.z - barrel.z);
      if (dist < blastRadius) {
        const blastDmg = Math.round(160 * (1 - dist / blastRadius));
        this.applyDamageToBot(
          bot,
          blastDmg,
          false,
          'Barrel Blast',
          attackerName,
          attackerIsPlayer,
          new THREE.Vector3(bot.x, bot.y + 1.1, bot.z),
          performance.now()
        );
      }
    }

    const pDist = Math.hypot(this.px - barrel.x, this.pz - barrel.z);
    if (pDist < blastRadius && this.phase === 'playing') {
      const blastDmg = Math.round(125 * (1 - pDist / blastRadius));
      this.damagePlayer(blastDmg, barrel.x, barrel.z, 'Barrel Blast', 'Explosive Barrel');
    }
  }

  private damagePlayer(
    rawDmg: number,
    srcX: number,
    srcZ: number,
    weaponName: string,
    attackerName: string,
    bypassArmor = false
  ): void {
    if (this.phase !== 'playing') return;

    let dmg = rawDmg;
    if (!bypassArmor && this.vestLevel > 0 && this.vestDurability > 0) {
      const red = this.vestLevel === 3 ? 0.45 : this.vestLevel === 2 ? 0.32 : 0.18;
      dmg = Math.max(4, Math.round(rawDmg * (1 - red)));
      this.vestDurability = Math.max(0, this.vestDurability - rawDmg * 0.35);
      if (this.vestDurability <= 0) {
        this.vestLevel = 0;
        this.playerRig.setArmorVisual(0, this.helmetLevel);
      }
    }

    this.hp = Math.max(0, this.hp - dmg);
    this.damageFlash = Math.min(1, this.damageFlash + 0.65);

    const worldAngle = Math.atan2(srcX - this.px, srcZ - this.pz);
    const rel = worldAngle - this.pYaw + Math.PI;
    this.damageDirectionDeg = THREE.MathUtils.radToDeg(rel);

    if (this.hp <= 0) {
      this.addKillFeed(attackerName, 'YOU', weaponName, false, false, true);

      if (this.mode === 'clash') {
        this.clashLosses++;
        if (this.clashLosses >= 3) {
          this.finishMatch(false);
        } else {
          this.clashRound++;
          this.showAnnouncement(`ROUND LOST (${this.clashWins} - ${this.clashLosses})`, 2.2);
          this.startClashRound();
        }
        return;
      }

      this.finishMatch(false);
    }
  }

  private updatePlayerPassives(dt: number): void {
    const charDef = CHARACTERS[this.selectedChar];
    if (charDef.epRegenPerSec > 0 && this.ep < this.maxEp) {
      this.ep = Math.min(this.maxEp, this.ep + charDef.epRegenPerSec * dt);
    }
    if (this.hp < this.maxHp && this.ep > 0) {
      const convert = Math.min(this.ep, 2.8 * dt, this.maxHp - this.hp);
      this.ep -= convert;
      this.hp += convert;
    }
  }

  private updateSafeZone(dt: number): void {
    if (!this.zoneShrinking) {
      this.zoneTimer -= dt;
      if (this.zoneTimer <= 0) {
        this.zoneShrinking = true;
        this.zoneShrinkElapsed = 0;
        this.zoneShrinkDuration = this.mode === 'clash' ? 16 : 24;
        this.zoneStart = { ...this.zoneCurrent };
        this.showAnnouncement(`SAFE ZONE PHASE ${this.zonePhase} SHRINKING!`, 2.8);

        if (this.mode === 'bermuda' && (this.zonePhase === 1 || this.zonePhase === 2) && !this.planeActive) {
          this.planeActive = true;
          this.planeIsDropFlight = false;
          this.planeStart.set(this.zoneNext.x * 0.6, 98, 175);
          this.planeEnd.set(this.zoneNext.x * 0.6, 98, -175);
          this.planeHeadingYaw = 0;
          this.planeProgress = 0;
          this.airdropDropped = false;
          this.cargoPlane.visible = true;
        }
      }
    } else {
      this.zoneShrinkElapsed += dt;
      const t = Math.min(1, this.zoneShrinkElapsed / this.zoneShrinkDuration);
      this.zoneCurrent.x = THREE.MathUtils.lerp(this.zoneStart.x, this.zoneNext.x, t);
      this.zoneCurrent.z = THREE.MathUtils.lerp(this.zoneStart.z, this.zoneNext.z, t);
      this.zoneCurrent.radius = THREE.MathUtils.lerp(this.zoneStart.radius, this.zoneNext.radius, t);
      this.updateZoneVisuals();

      if (t >= 1) {
        this.zoneShrinking = false;
        this.zonePhase++;
        this.zoneTimer = this.mode === 'clash' ? 12 : Math.max(14, 24 - this.zonePhase * 3);
        const nextRadius = Math.max(6, this.zoneCurrent.radius * 0.52);
        const shift = (this.zoneCurrent.radius - nextRadius) * 0.35;
        const a = Math.random() * Math.PI * 2;
        this.zoneNext = {
          x: this.zoneCurrent.x + Math.cos(a) * shift,
          z: this.zoneCurrent.z + Math.sin(a) * shift,
          radius: nextRadius,
        };
        this.updateZoneVisuals();
      }
    }

    this.zoneDamageAccum += dt;
    if (this.zoneDamageAccum >= 1.0) {
      this.zoneDamageAccum = 0;
      const stormDmg = 4 + this.zonePhase * 3;
      if (this.phase === 'playing') {
        const pDist = Math.hypot(this.px - this.zoneCurrent.x, this.pz - this.zoneCurrent.z);
        if (pDist > this.zoneCurrent.radius) {
          this.damagePlayer(stormDmg, this.zoneCurrent.x, this.zoneCurrent.z, 'Safe Zone', 'Zone Storm', true);
        }
      }
      for (const bot of this.bots) {
        if (!bot.alive || bot.dropState !== 'ground') continue;
        const bDist = Math.hypot(bot.x - this.zoneCurrent.x, bot.z - this.zoneCurrent.z);
        if (bDist > this.zoneCurrent.radius) {
          this.applyDamageToBot(
            bot,
            stormDmg,
            false,
            'Safe Zone',
            'Zone Storm',
            false,
            new THREE.Vector3(bot.x, bot.y + 1, bot.z),
            performance.now()
          );
        }
      }
    }
  }

  private updateBots(dt: number, nowMs: number): void {
    const groundBots = this.bots.filter((b) => b.alive && b.dropState === 'ground');

    for (const bot of this.bots) {
      if (!bot.alive) continue;

      // Bots still inside the plane wait for their jumpAtProgress
      if (bot.dropState === 'in_plane') continue;

      // Bots skydiving / gliding under parachutes toward Bermuda landmarks!
      if (bot.dropState === 'freefall' || bot.dropState === 'parachute') {
        const gY = Math.max(-0.2, groundHeightAt(bot.x, bot.z));
        const alt = bot.y - gY;

        if (bot.dropState === 'freefall' && alt <= 40) {
          bot.dropState = 'parachute';
          bot.rig.parachuteGroup.visible = true;
        }

        const dx = bot.dropTarget.x - bot.x;
        const dz = bot.dropTarget.z - bot.z;
        const dist = Math.hypot(dx, dz);
        const hSpeed = bot.dropState === 'parachute' ? 15 : 22;
        const vSpeed = bot.dropState === 'parachute' ? 9.5 : 20;

        if (dist > 1.2) {
          bot.x += (dx / dist) * hSpeed * dt;
          bot.z += (dz / dist) * hSpeed * dt;
          bot.yaw = Math.atan2(-dx, -dz);
        }
        bot.y -= vSpeed * dt;

        bot.rig.root.position.set(bot.x, bot.y, bot.z);
        bot.rig.root.rotation.y = bot.yaw;
        bot.rig.bodyGroup.rotation.x = bot.dropState === 'parachute' ? -0.15 : -0.62;

        if (bot.y <= gY + 0.1) {
          bot.y = gY;
          bot.dropState = 'ground';
          bot.rig.parachuteGroup.visible = false;
          bot.rig.bodyGroup.rotation.x = 0;
        }
        continue;
      }

      // === Ground AI ===
      if (bot.muzzleFlashTimer > 0) {
        bot.muzzleFlashTimer -= dt;
        if (bot.muzzleFlashTimer <= 0) bot.rig.muzzleFlash.visible = false;
      }
      if (bot.fireCooldown > 0) bot.fireCooldown -= dt;
      bot.recoilAnim = Math.max(0, bot.recoilAnim - dt * 8);
      bot.equipAnim = Math.max(0, bot.equipAnim - dt * 3.5);
      bot.punchTimer = Math.max(0, bot.punchTimer - dt);

      // Animate bot weapon recoil/equip
      bot.rig.weaponAnimPivot.position.set(0, -bot.equipAnim * 0.2, bot.recoilAnim * 0.12);
      bot.rig.weaponAnimPivot.rotation.set(bot.recoilAnim * 0.22 - bot.equipAnim * 0.5, 0, 0);

      // If bot is UNARMED after landing, prioritize finding the nearest ground weapon!
      if (!bot.weaponId) {
        let bestLoot: LootItem | null = null;
        let bestD = 75;
        for (const item of this.lootItems) {
          if (item.collected || item.kind !== 'weapon' || !item.weaponId || item.descending) continue;
          const d = Math.hypot(item.x - bot.x, item.z - bot.z);
          if (d < bestD) {
            bestD = d;
            bestLoot = item;
          }
        }

        if (bestLoot) {
          const dx = bestLoot.x - bot.x;
          const dz = bestLoot.z - bot.z;
          const dist = Math.hypot(dx, dz);
          if (dist < 2.2) {
            bot.weaponId = bestLoot.weaponId!;
            bot.rig.setWeapon(bot.weaponId);
            bot.equipAnim = 1.0;
            this.collectLootEntity(bestLoot);
          } else {
            const nx = bot.x + (dx / Math.max(0.01, dist)) * 6.8 * dt;
            const nz = bot.z + (dz / Math.max(0.01, dist)) * 6.8 * dt;
            const resolved = this.resolveCollisions(nx, nz, bot.y, 0.48);
            bot.x = resolved.x;
            bot.z = resolved.z;
            bot.yaw = Math.atan2(-dx, -dz);
            bot.animPhase += dt * 11;
            const swing = Math.sin(bot.animPhase) * 0.52;
            bot.rig.leftLeg.rotation.x = swing;
            bot.rig.rightLeg.rotation.x = -swing;
          }
          bot.y = Math.max(-0.2, groundHeightAt(bot.x, bot.z));
          bot.rig.root.position.set(bot.x, bot.y, bot.z);
          bot.rig.root.rotation.y = bot.yaw;
          continue;
        }
      }

      // Check zone pressure
      const distToZone = Math.hypot(bot.x - this.zoneNext.x, bot.z - this.zoneNext.z);
      const outsideSafe = distToZone > this.zoneNext.radius * 0.88;

      // Nearest enemy target (player on ground or other grounded bot)
      let targetX = this.px;
      let targetY = this.py + 1.1;
      let targetZ = this.pz;
      let targetDist = this.phase === 'playing' ? Math.hypot(bot.x - this.px, bot.z - this.pz) : 999;
      let targetBot: BotEntity | null = null;

      if (this.mode === 'bermuda') {
        for (const other of groundBots) {
          if (other.id === bot.id) continue;
          const d = Math.hypot(bot.x - other.x, bot.z - other.z);
          if (d < targetDist && d < 52) {
            targetDist = d;
            targetX = other.x;
            targetY = other.y + 1.1;
            targetZ = other.z;
            targetBot = other;
          }
        }
      }

      const engageRange = bot.weaponId ? (this.mode === 'clash' ? 68 : 54) : 4;
      let moveX = 0;
      let moveZ = 0;

      if (outsideSafe && targetDist > 22) {
        const ang = Math.atan2(this.zoneNext.x - bot.x, this.zoneNext.z - bot.z);
        moveX = Math.sin(ang);
        moveZ = Math.cos(ang);
        bot.yaw = ang + Math.PI;
      } else if (targetDist < engageRange) {
        const toTargetX = targetX - bot.x;
        const toTargetZ = targetZ - bot.z;
        bot.yaw = Math.atan2(-toTargetX, -toTargetZ);

        bot.strafeTimer -= dt;
        if (bot.strafeTimer <= 0) {
          bot.strafeDir *= -1;
          bot.strafeTimer = 1.2 + Math.random() * 1.8;
        }

        const nx = toTargetX / Math.max(0.01, targetDist);
        const nz = toTargetZ / Math.max(0.01, targetDist);
        const desiredDist = bot.weaponId === 'm1887' || bot.weaponId === 'mp40' ? 12 : 24;
        const pushFactor = targetDist > desiredDist + 4 ? 0.55 : targetDist < desiredDist - 4 ? -0.45 : 0;
        moveX = nx * pushFactor - nz * bot.strafeDir * 0.72;
        moveZ = nz * pushFactor + nx * bot.strafeDir * 0.72;

        if (bot.fireCooldown <= 0 && bot.weaponId) {
          this.botAttemptFire(bot, targetX, targetY, targetZ, targetDist, targetBot, nowMs);
        } else if (!bot.weaponId && bot.fireCooldown <= 0 && targetDist < 3.0) {
          bot.fireCooldown = 0.85;
          bot.punchTimer = 0.25;
          bot.punchSide *= -1;
          if (!targetBot && this.phase === 'playing') {
            this.damagePlayer(14, bot.x, bot.z, 'Fists', bot.name);
          }
        }
      } else {
        const dGoal = Math.hypot(bot.targetPos.x - bot.x, bot.targetPos.z - bot.z);
        if (dGoal < 5) {
          const a = Math.random() * Math.PI * 2;
          const r = Math.random() * Math.min(72, this.zoneNext.radius * 0.85);
          bot.targetPos.set(
            this.zoneNext.x + Math.cos(a) * r,
            0,
            this.zoneNext.z + Math.sin(a) * r
          );
        }
        const ang = Math.atan2(bot.targetPos.x - bot.x, bot.targetPos.z - bot.z);
        moveX = Math.sin(ang);
        moveZ = Math.cos(ang);
        bot.yaw = ang + Math.PI;
      }

      const mLen = Math.hypot(moveX, moveZ);
      const botSpeed = outsideSafe ? 7.2 : 5.6;
      if (mLen > 0.01) {
        const nx = bot.x + (moveX / mLen) * botSpeed * dt;
        const nz = bot.z + (moveZ / mLen) * botSpeed * dt;
        const resolved = this.resolveCollisions(nx, nz, bot.y, 0.48);
        bot.x = resolved.x;
        bot.z = resolved.z;
        bot.animPhase += dt * 9;
        const swing = Math.sin(bot.animPhase) * 0.45;
        bot.rig.leftLeg.rotation.x = swing;
        bot.rig.rightLeg.rotation.x = -swing;
      }

      // Bot auto-picks up armor if close
      for (const item of this.lootItems) {
        if (item.collected || item.descending || (item.kind !== 'vest' && item.kind !== 'helmet')) continue;
        if (Math.hypot(item.x - bot.x, item.z - bot.z) < 2.0) {
          if (item.kind === 'vest' && (item.level ?? 1) > bot.vestLevel) {
            bot.vestLevel = item.level ?? 2;
            bot.rig.setArmorVisual(bot.vestLevel, bot.helmetLevel);
            this.collectLootEntity(item);
          } else if (item.kind === 'helmet' && (item.level ?? 1) > bot.helmetLevel) {
            bot.helmetLevel = item.level ?? 2;
            bot.rig.setArmorVisual(bot.vestLevel, bot.helmetLevel);
            this.collectLootEntity(item);
          }
        }
      }

      bot.y = Math.max(-0.2, groundHeightAt(bot.x, bot.z));
      bot.rig.root.position.set(bot.x, bot.y, bot.z);
      bot.rig.root.rotation.y = bot.yaw;
    }
  }

  private botAttemptFire(
    bot: BotEntity,
    tx: number,
    ty: number,
    tz: number,
    dist: number,
    targetBot: BotEntity | null,
    nowMs: number
  ): void {
    if (!bot.weaponId) return;
    const w = WEAPONS[bot.weaponId];
    bot.fireCooldown = Math.max(0.28, (1 / w.fireRate) * 2.1 + Math.random() * 0.35);

    _v1.set(bot.x, bot.y + 1.45, bot.z);
    _v2.set(tx, ty, tz).sub(_v1).normalize();
    _raycaster.set(_v1, _v2);
    _raycaster.far = dist - 0.5;

    const blockers: THREE.Object3D[] = [
      ...this.glooEntities.map((g) => g.hitMesh),
      ...this.world.bulletMeshes,
    ];
    const blockHits = _raycaster.intersectObjects(blockers, false);

    bot.lastFiredTime = nowMs;
    bot.recoilAnim = 0.85;
    bot.rig.muzzleFlash.visible = true;
    bot.muzzleFlashTimer = 0.06;

    const pDist = Math.hypot(bot.x - this.px, bot.z - this.pz);
    if (pDist < 75) {
      soundEngine.playGunshot(bot.weaponId, Math.max(0.08, 1 - pDist / 75) * 0.55);
    }

    if (blockHits.length > 0) {
      const hit = blockHits[0];
      this.spawnTracer(_v1.clone(), hit.point, 0xfca5a5);
      if (hit.object.userData?.glooId) {
        this.damageGlooWall(hit.object.userData.glooId, w.damage * 0.9, hit.point);
      }
      return;
    }

    const hitChance = Math.max(0.18, 0.5 - dist * 0.006);
    const hit = Math.random() < hitChance;
    const endPoint = new THREE.Vector3(
      tx + (hit ? 0 : (Math.random() - 0.5) * 2.2),
      ty + (hit ? 0 : (Math.random() - 0.5) * 1.4),
      tz + (hit ? 0 : (Math.random() - 0.5) * 2.2)
    );
    this.spawnTracer(_v1.clone(), endPoint, 0xfca5a5);

    if (!hit) return;

    const botDmg = Math.round(w.damage * 0.45);
    if (targetBot) {
      this.applyDamageToBot(
        targetBot,
        botDmg * 1.35,
        Math.random() < 0.18,
        w.name,
        bot.name,
        false,
        endPoint,
        nowMs
      );
    } else if (this.phase === 'playing') {
      this.damagePlayer(botDmg, bot.x, bot.z, w.name, bot.name);
    }
  }

  private updateLoot(dt: number, nowMs: number): void {
    let closestPrompt: NearbyLootPrompt | null = null;
    let closestRef: LootItem | null = null;
    let closestDist = 3.4;

    for (const item of this.lootItems) {
      if (item.collected) continue;

      if (item.descending) {
        const gY = groundHeightAt(item.x, item.z);
        item.y -= 9.5 * dt;
        if (item.y <= gY) {
          item.y = gY;
          item.descending = false;
        }
        item.mesh.position.y = item.y;
      } else if (!item.isAirdrop) {
        item.mesh.rotation.y += dt * 1.65;
        item.mesh.position.y = item.y + Math.sin(nowMs * 0.004 + item.x) * 0.07;
      }

      if (this.phase !== 'playing') continue;
      const dist = Math.hypot(item.x - this.px, item.z - this.pz);

      if (dist < 2.2 && !item.descending) {
        // Free Fire auto-loot: consumables, armor upgrades, AND weapons into empty slots!
        if (item.kind === 'weapon' && item.weaponId && this.slots.some((s) => s === null)) {
          this.equipLootWeapon(item);
          continue;
        }
        if (item.kind === 'medkit' && this.medkits < 6) {
          this.medkits++;
          this.collectLootEntity(item);
          soundEngine.playPickup();
          continue;
        }
        if (item.kind === 'gloo' && this.glooWalls < 8) {
          this.glooWalls = Math.min(8, this.glooWalls + 2);
          this.collectLootEntity(item);
          soundEngine.playPickup();
          continue;
        }
        if (item.kind === 'vest' && (item.level ?? 1) > this.vestLevel) {
          this.vestLevel = item.level ?? 2;
          this.vestDurability = this.vestLevel * 70;
          this.playerRig.setArmorVisual(this.vestLevel, this.helmetLevel);
          this.collectLootEntity(item);
          soundEngine.playPickup();
          this.showAnnouncement(`EQUIPPED LV.${this.vestLevel} TACTICAL VEST`, 1.4);
          continue;
        }
        if (item.kind === 'helmet' && (item.level ?? 1) > this.helmetLevel) {
          this.helmetLevel = item.level ?? 2;
          this.playerRig.setArmorVisual(this.vestLevel, this.helmetLevel);
          this.collectLootEntity(item);
          soundEngine.playPickup();
          this.showAnnouncement(`EQUIPPED LV.${this.helmetLevel} HELMET`, 1.4);
          continue;
        }
      }

      if ((item.kind === 'weapon' || item.kind === 'airdrop') && !item.descending && dist < closestDist) {
        closestDist = dist;
        closestRef = item;
        closestPrompt = {
          id: item.id,
          label: item.label,
          sublabel: item.sublabel,
          kind: item.kind,
        };
      }
    }

    this.nearbyLoot = closestPrompt;
    this.nearbyLootRef = closestRef;
  }

  private collectLootEntity(item: LootItem): void {
    item.collected = true;
    this.dynamicGroup.remove(item.mesh);
  }

  private spawnTracer(start: THREE.Vector3, end: THREE.Vector3, colorHex: number): void {
    const dist = start.distanceTo(end);
    if (dist < 0.2) return;
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.85,
    });
    const mesh = new THREE.Mesh(this.tracerGeo, mat);
    mesh.position.copy(start).lerp(end, 0.5);
    mesh.scale.set(1, dist, 1);
    mesh.lookAt(end);
    mesh.rotateX(Math.PI / 2);
    this.dynamicGroup.add(mesh);
    this.tracers.push({ mesh, life: 0.085, maxLife: 0.085 });
  }

  private spawnImpactParticles(pos: THREE.Vector3, colorHex: number, count: number): void {
    const mat = new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.95 });
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(this.particleGeo, mat);
      m.position.copy(pos);
      m.scale.setScalar(0.6 + Math.random() * 0.9);
      this.dynamicGroup.add(m);
      this.particles.push({
        mesh: m,
        vel: new THREE.Vector3(
          (Math.random() - 0.5) * 9,
          2 + Math.random() * 6,
          (Math.random() - 0.5) * 9
        ),
        life: 0.35 + Math.random() * 0.25,
        maxLife: 0.6,
        gravity: 16,
      });
    }
  }

  private updateEffects(dt: number): void {
    for (let i = this.tracers.length - 1; i >= 0; i--) {
      const t = this.tracers[i];
      t.life -= dt;
      if (t.life <= 0) {
        this.dynamicGroup.remove(t.mesh);
        (t.mesh.material as THREE.Material).dispose();
        this.tracers.splice(i, 1);
      } else {
        (t.mesh.material as THREE.MeshBasicMaterial).opacity = t.life / t.maxLife;
      }
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.dynamicGroup.remove(p.mesh);
        this.particles.splice(i, 1);
      } else {
        p.vel.y -= p.gravity * dt;
        p.mesh.position.addScaledVector(p.vel, dt);
        p.mesh.rotation.x += dt * 7;
        p.mesh.rotation.y += dt * 5;
        p.mesh.scale.setScalar(Math.max(0.05, p.life / p.maxLife));
      }
    }
  }

  private updateThirdPersonCamera(dt: number): void {
    const isAds = this.isPlayerAds();
    const isScoped = this.isPlayerScoped();
    const slot = this.slots[this.activeSlot];
    const weapon = slot ? WEAPONS[slot.weaponId] : null;

    this.playerRig.root.visible = !isScoped;

    const isSprinting =
      (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight')) &&
      this.keys.has('KeyW') &&
      !isAds &&
      this.phase === 'playing';

    const targetFov = isScoped && weapon
      ? weapon.zoomFov
      : isAds && weapon
        ? weapon.zoomFov
        : isSprinting
          ? 70
          : this.phase === 'parachute'
            ? 74
            : 64;

    this.currentFov = THREE.MathUtils.damp(this.currentFov, targetFov, 12, dt);
    if (Math.abs(this.camera.fov - this.currentFov) > 0.05) {
      this.camera.fov = this.currentFov;
      this.camera.updateProjectionMatrix();
    }

    const eyeH = this.crouchToggle ? 1.28 : 1.62;
    const pivotY = this.py + eyeH;

    const sinY = Math.sin(this.pYaw);
    const cosY = Math.cos(this.pYaw);
    const pitchEff = this.pPitch + this.recoilKick * 0.4;
    const cosP = Math.cos(pitchEff);
    const sinP = Math.sin(pitchEff);

    _v1.set(-sinY * cosP, sinP, -cosY * cosP).normalize();
    _v2.set(cosY, 0, -sinY);

    if (isScoped) {
      this.camera.position.set(this.px, pivotY + 0.08, this.pz);
      _v3.copy(this.camera.position).addScaledVector(_v1, 40);
      this.camera.lookAt(_v3);
      return;
    }

    const distBack = this.phase === 'parachute' ? 7.8 : isAds ? 2.4 : 4.6;
    const shoulderOffset = this.phase === 'parachute' ? 0 : isAds ? 0.65 : 0.85;

    const desiredPos = new THREE.Vector3(
      this.px + _v2.x * shoulderOffset - _v1.x * distBack,
      pivotY + (this.phase === 'parachute' ? 2.2 : 0.45) - _v1.y * distBack,
      this.pz + _v2.z * shoulderOffset - _v1.z * distBack
    );

    const camGround = groundHeightAt(desiredPos.x, desiredPos.z) + 0.55;
    if (desiredPos.y < camGround) desiredPos.y = camGround;

    const smoothK = 16;
    this.camPos.x = THREE.MathUtils.damp(this.camPos.x, desiredPos.x, smoothK, dt);
    this.camPos.y = THREE.MathUtils.damp(this.camPos.y, desiredPos.y, smoothK, dt);
    this.camPos.z = THREE.MathUtils.damp(this.camPos.z, desiredPos.z, smoothK, dt);

    const lookTarget = new THREE.Vector3(
      this.px + _v2.x * (shoulderOffset * 0.55) + _v1.x * 32,
      pivotY + _v1.y * 32,
      this.pz + _v2.z * (shoulderOffset * 0.55) + _v1.z * 32
    );
    this.camLook.lerp(lookTarget, 1 - Math.exp(-22 * dt));

    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camLook);
  }

  private checkWinCondition(): void {
    const aliveBotsCount = this.bots.filter((b) => b.alive).length;
    if (aliveBotsCount > 0) return;

    if (this.mode === 'clash') {
      this.clashWins++;
      if (this.clashWins >= 3) {
        this.finishMatch(true);
      } else {
        this.clashRound++;
        soundEngine.playBooyah();
        this.showAnnouncement(`ROUND VICTORY (${this.clashWins} - ${this.clashLosses})`, 2.2);
        this.startClashRound();
      }
      return;
    }

    this.finishMatch(true);
  }

  private finishMatch(victory: boolean): void {
    const aliveBotsCount = this.bots.filter((b) => b.alive).length;
    this.placement = victory ? 1 : aliveBotsCount + 1;
    this.phase = victory ? 'victory' : 'eliminated';
    this.playerRig.root.visible = true;
    this.exitPointerLockSafe();
    if (victory) soundEngine.playBooyah();

    this.emitHud();
    this.callbacks.onMatchEnd({
      victory,
      placement: this.placement,
      kills: this.kills,
      headshots: this.headshots,
      damageDealt: this.damageDealt,
      survivalTime: this.survivalTime,
      mode: this.mode,
    });
  }

  private getCurrentLandmarkName(): string {
    let best = 'Bermuda Coast';
    let bestD = Infinity;
    for (const lm of LANDMARKS) {
      const d = Math.hypot(this.px - lm.x, this.pz - lm.z);
      if (d < lm.radius * 1.45 && d < bestD) {
        bestD = d;
        best = lm.name;
      }
    }
    return best;
  }

  private emitHud(): void {
    const now = performance.now();
    const aliveBotsCount = this.bots.filter((b) => b.alive).length;
    const aliveTotal = this.phase === 'eliminated' ? aliveBotsCount : aliveBotsCount + 1;
    const botsOnPlane = this.bots.filter((b) => b.alive && b.dropState === 'in_plane').length;
    const playersOnPlane = botsOnPlane + (this.phase === 'plane' ? 1 : 0);

    const radarBlips: RadarBlip[] = [];
    for (const b of this.bots) {
      if (!b.alive || b.dropState === 'in_plane') continue;
      const dist = Math.hypot(b.x - this.px, b.z - this.pz);
      const firingRecently = now - b.lastFiredTime < 3500;
      const tagged = now < b.taggedUntil;
      if (firingRecently || tagged || dist < 30 || b.dropState !== 'ground' || this.mode === 'clash') {
        radarBlips.push({
          x: b.x,
          z: b.z,
          type: 'enemy',
          spotted: firingRecently || tagged,
        });
      }
    }
    for (const item of this.lootItems) {
      if (!item.collected && item.isAirdrop) {
        radarBlips.push({ x: item.x, z: item.z, type: 'airdrop' });
      } else if (!item.collected && item.kind === 'weapon' && !this.slots.some(Boolean)) {
        // While unarmed after landing, show nearby ground weapons softly on radar!
        const dist = Math.hypot(item.x - this.px, item.z - this.pz);
        if (dist < 42) {
          radarBlips.push({ x: item.x, z: item.z, type: 'loot' });
        }
      }
    }

    const pZoneDist = Math.hypot(this.px - this.zoneCurrent.x, this.pz - this.zoneCurrent.z);
    const groundY = groundHeightAt(this.px, this.pz);

    this.callbacks.onHudUpdate({
      phase: this.phase,
      mode: this.mode,
      hp: Math.ceil(this.hp),
      maxHp: this.maxHp,
      ep: Math.floor(this.ep),
      maxEp: this.maxEp,
      vestLevel: this.vestLevel,
      vestDurability: Math.round(this.vestDurability),
      helmetLevel: this.helmetLevel,
      aliveCount: aliveTotal,
      totalCombatants: this.totalCombatants,
      playersOnPlane,
      planeProgress: this.planeProgress,
      kills: this.kills,
      headshots: this.headshots,
      damageDealt: this.damageDealt,
      survivalTime: this.survivalTime,
      placement: this.placement,
      slots: this.slots.map((s) => (s ? { ...s } : null)),
      activeSlot: this.activeSlot,
      reloading: this.reloading,
      reloadProgress: this.reloading ? Math.min(1, this.reloadTimer / this.reloadDuration) : 0,
      glooWalls: this.glooWalls,
      medkits: this.medkits,
      healing: this.healing,
      healProgress: this.healing ? Math.min(1, this.healTimer / this.healDuration) : 0,
      isAds: this.isPlayerAds(),
      isScoped: this.isPlayerScoped(),
      isSprinting: (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight')) && this.keys.has('KeyW'),
      isCrouching: this.crouchToggle,
      altitude: Math.max(0, Math.round(this.py - groundY)),
      parachuteOpen: this.parachuteOpen,
      pointerLocked: this.pointerLocked,
      zonePhase: this.zonePhase,
      zoneTimer: Math.max(0, Math.ceil(this.zoneShrinking ? this.zoneShrinkDuration - this.zoneShrinkElapsed : this.zoneTimer)),
      zoneShrinking: this.zoneShrinking,
      inSafeZone: pZoneDist <= this.zoneCurrent.radius,
      zoneCurrent: { ...this.zoneCurrent },
      zoneNext: { ...this.zoneNext },
      playerPos: { x: this.px, z: this.pz, yaw: this.pYaw },
      radarBlips,
      nearbyLoot: this.nearbyLoot,
      killFeed: [...this.killFeed],
      announcement: this.announcement,
      hitMarker: this.hitMarker,
      damageFlash: this.damageFlash,
      damageDirectionDeg: this.damageDirectionDeg,
      currentLandmark: this.getCurrentLandmarkName(),
      clashRound: this.clashRound,
      clashWins: this.clashWins,
      clashLosses: this.clashLosses,
    });
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    window.removeEventListener('resize', this.onResizeBound);
    window.removeEventListener('orientationchange', this.onResizeBound);
    window.visualViewport?.removeEventListener('resize', this.onResizeBound);
    window.removeEventListener('keydown', this.onKeyDownBound);
    window.removeEventListener('keyup', this.onKeyUpBound);
    window.removeEventListener('mousemove', this.onMouseMoveBound);
    this.renderer.domElement.removeEventListener('mousedown', this.onMouseDownBound);
    window.removeEventListener('mouseup', this.onMouseUpBound);
    this.renderer.domElement.removeEventListener('contextmenu', this.onContextMenuBound);
    document.removeEventListener('pointerlockchange', this.onPointerLockChangeBound);
    window.removeEventListener('wheel', this.onWheelBound);
    this.exitPointerLockSafe();
    this.renderer.dispose();
  }
}
