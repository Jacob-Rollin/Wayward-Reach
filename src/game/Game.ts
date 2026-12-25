import * as THREE from 'three';
import {
  BOSS_BY_ID,
  CLEARING_RADIUS,
  GUILD_YARD,
  PLAYER_THEMES,
  SHORTCUT_GATE,
  SPAWN_POINTS,
  STATION_BY_ID,
  STATIONS,
  WILDERNESS_CENTER,
  WILDERNESS_RADIUS,
  ZONES,
  type HeroTheme,
  type StationKind,
  type ZoneId,
} from './config';
import { ACTION_STATE, PlayerCharacter, gameMaterial, type ActionState, type MoveState } from './Character';
import type { InputManager } from './Input';
import { Enemy } from './Enemy';
import { Boss } from './Boss';
import { clamp, damp, dampAngle } from './math';
import { SceneRenderer } from '../engine/SceneRenderer';
import { ArrowPool, SparkPool, type RangedShot, type Spark } from '../engine/ObjectPools';
import { CameraController } from '../engine/CameraController';
import {
  BACKPACK_SLOTS,
  BONES_PRAYER_XP,
  BOSS_IDS,
  BOW_INFO,
  FISH_INFO,
  FOOD_HEAL,
  FOOD_LABELS,
  HIDE_ARMOR_REDUCTION,
  ORE_INFO,
  POTION_TIME,
  PRAYER_BUFF_MULT,
  PRAYER_BUFF_TIME,
  QUESTS,
  SPEED_POTION_MULT,
  STRENGTH_POTION_MULT,
  TREE_INFO,
  GEAR_SLOT_SKILL,
  GEAR_TIERS,
  SHIELD_INFO,
  SKILL_LABELS,
  SLAYER_TASKS,
  EQUIP_DEFS,
  SHOP_DEFS,
  UNARMED_DAMAGE,
  addInventory,
  addSkillXp,
  allTrophies,
  applyShopTrade,
  applyStationRecipe,
  backpackUsed,
  canAddInventory,
  rollEnemyLoot,
  bestFood,
  bowEquipBlocked,
  bowName,
  cloneSkills,
  createSkills,
  defaultCounters,
  defaultInventory,
  defaultUpgrades,
  defaultWorn,
  isEquippableKey,
  isInventoryKey,
  isToolKey,
  sanitizeAppearance,
  sanitizeChatText,
  sanitizeCounters,
  sanitizeInventory,
  sanitizeUpgrades,
  sanitizeWorn,
  starterInventory,
  starterUpgrades,
  findRecipe,
  gearEquipBlocked,
  gearName,
  gearTierRank,
  bowRank,
  shieldRank,
  harvestCheck,
  itemDef,
  itemLabel,
  recipeState,
  sanitizePartySnapshot,
  shieldEquipBlocked,
  shieldName,
  type ActiveBuffs,
  type BossHitEvent,
  type BossId,
  type BowKind,
  type CharacterAppearance,
  type EquipDef,
  type FoodKind,
  type GearSlot,
  type GearTier,
  type GroundDrop,
  type InventoryKey,
  type PartyAction,
  type PartyCounters,
  type PartyInventory,
  type PartySnapshot,
  type ProgressView,
  type PvpNetEvent,
  type QuestStateView,
  type ShieldTier,
  type ShopId,
  type SkillName,
  type SkillsState,
  type SlayerTask,
  type Upgrades,
  type WornEquipment,
  type WornSlot,
} from './progression';
import {
  FixedStepClock,
  BLOCK_COOLDOWN,
  GUARD_MOVE_FACTOR,
  ATTACK_MOVE_FACTOR,
  INTERACT_MOVE_FACTOR,
  parryWindowFor,
  guardReductionFor,
  isParryReady,
  isGuarding,
  meleeBaseDamage,
  finalMeleeDamage,
  finalRangedDamage,
  resolveIncomingDamage,
  isInWilderness,
  canPvpHit,
  clampPvpHitDamage,
  dropHalfPvpLoot,
} from './progression';
import type {
  AnimState,
  FloatKind,
  GameStats,
  NetPlayerState,
  PlayerProfile,
  PromptInfo,
  ScreenPoint,
} from './types';
import { World, type InteractionTarget, type ResourceNode } from './World';
import type { LivestockAnimal } from './Livestock';
import { GroundLootSystem } from './GroundLoot';
import type { SfxName } from '../audio/Sfx';
import type { SaveData } from './SaveManager';

export interface GameEvents {
  onStats?: (stats: GameStats) => void;
  onHp?: (hp: number, maxHp: number) => void;
  onPrompt?: (info: PromptInfo | null, x: number, y: number, visible: boolean) => void;
  onFloat?: (text: string, x: number, y: number, kind: FloatKind) => void;
  onDowned?: (downed: boolean) => void;
  onHurt?: () => void;
  onRemoteTag?: (id: string, x: number, y: number, visible: boolean, name: string, color: number) => void;
  onRemoteRemoved?: (id: string) => void;
  onLocalState?: (state: NetPlayerState) => void;
  onProgress?: (view: ProgressView) => void;
  onZoneBanner?: (name: string, subtitle: string, danger: boolean) => void;
  onBoss?: (bar: { visible: boolean; id: BossId | null; name: string; hp: number; maxHp: number }) => void;
  onOpenStation?: (station: StationKind) => void;
  onToast?: (message: string) => void;
  onLevelUp?: (label: string, level: number) => void;
  onBossDefeated?: (bossId: BossId, trophy: string, allDone: boolean) => void;
  onPartyChanged?: (snapshot: PartySnapshot) => void;
  onPartyAction?: (action: PartyAction) => void;
  onSfx?: (name: SfxName) => void;
  onChatBubble?: (id: string, text: string) => void;
  onChatAnchor?: (id: string, x: number, y: number, visible: boolean) => void;
  onChatSend?: (text: string) => void;
  onGuard?: (state: { guarding: boolean; parryReady: boolean; cooldown: number; crit: boolean }) => void;
  onHomeTeleport?: (progress: number, active: boolean, cooldown: number) => void;
  onLocation?: (name: string, danger: boolean, pvp?: boolean) => void;
  onSaveCheckpoint?: (reason: 'bank' | 'level-up' | 'boss' | 'pvp-death') => void;
  onPerf?: (fps: number, frameMs: number, calls: number, triangles: number, visible: boolean) => void;
}

interface RemoteAvatar {
  id: string;
  name: string;
  color: number;
  character: PlayerCharacter;
  x: number;
  z: number;
  yaw: number;
  targetX: number;
  targetZ: number;
  targetYaw: number;
  attackSeq: number;
  parrySeq: number;
  stateAnim: AnimState;
  speed: number;
  netSpeed: number;
  lastPacketAt: number;
}

const MAX_HP = 100;
const RUN_SPEED = 5.2;
const PLAYER_RADIUS = 0.42;
const SEND_INTERVAL = 0.09;
const PARTY_SEND_INTERVAL = 0.2;
const BOSS_BAR_RANGE = 30;
const WEAPON_COLORS: Record<string, number> = {
  wood: 0xd9bb84,
  copper: 0xf2a45a,
  tin: 0xe2e8ec,
  iron: 0xa9c2d6,
  mithril: 0x63e5dc,
  magic: 0x8fe9ff,
  runite: 0xff8a6b,
  fish: 0x6fe6e0,
  coin: 0xffd75e,
};

function zeroBossNumbers(): Record<BossId, number> {
  return { mossGiant: 0, stoneGolem: 0, goblinWarlord: 0, swampLich: 0, emberDragon: 0, chaosTitan: 0 };
}

function cloneUpgrades(upgrades: Upgrades): Upgrades {
  return {
    sword: upgrades.sword,
    hatchet: upgrades.hatchet,
    pickaxe: upgrades.pickaxe,
    bow: upgrades.bow,
    shield: upgrades.shield,
    owned: {
      sword: [...upgrades.owned.sword],
      hatchet: [...upgrades.owned.hatchet],
      pickaxe: [...upgrades.owned.pickaxe],
    },
    ownedBow: [...upgrades.ownedBow],
    ownedShield: [...upgrades.ownedShield],
    trophies: { ...upgrades.trophies },
  };
}

function isBowKindValue(value: unknown): value is BowKind {
  return value === 'none' || value === 'wooden' || value === 'oak' || value === 'willow';
}

function isShieldTierValue(value: unknown): value is ShieldTier {
  return value === 'none' || value === 'iron' || value === 'steel';
}

function isGearSlot(value: unknown): value is GearSlot {
  return value === 'sword' || value === 'hatchet' || value === 'pickaxe';
}

function isGearTier(value: unknown): value is GearTier {
  return value === 'none' || value === 'bronze' || value === 'iron' || value === 'steel' || value === 'mithril';
}

function isFoodKind(value: unknown): value is FoodKind {
  return (
    value === 'rations' ||
    value === 'cookedShrimp' ||
    value === 'cookedTrout' ||
    value === 'cookedLobster' ||
    value === 'cookedFish' ||
    value === 'cookedMeat' ||
    value === 'heartyRation' ||
    value === 'roastShrimp' ||
    value === 'roastTrout' ||
    value === 'roastLobster'
  );
}

function isInventoryKeyValue(value: unknown): value is InventoryKey {
  return isInventoryKey(value);
}

interface GuardSource {
  enemy?: Enemy;
  bossId?: BossId;
  pvp?: boolean;
  remoteId?: string;
  /** Heavy boss AoE that bypasses Guard and Perfect Parry and must be dodged. */
  unblockable?: boolean;
}

const HOME_CHANNEL_TIME = 5.0;
const HOME_COOLDOWN = 12.0;

const MAX_GROUND_DROPS = 20;

export class Game {
  readonly renderer: THREE.WebGLRenderer;
  readonly camera: THREE.PerspectiveCamera;
  readonly scene: THREE.Scene;
  readonly world: World;

  private readonly input: InputManager;
  private readonly events: GameEvents;
  private readonly canvas: HTMLCanvasElement;
  private readonly isCoarse: boolean;

  private character: PlayerCharacter;
  private localColor = 0;
  private localProfile: PlayerProfile = { name: 'Wanderer', color: 0, appearance: sanitizeAppearance(undefined) };
  private playing = false;
  private paused = false;
  private alive = false;
  private downed = false;
  private hp = MAX_HP;
  private facing = 0;

  // Progression and shared party state.
  private authority: 'solo' | 'host' | 'client' = 'solo';
  private skills: SkillsState = createSkills();
  private inventory: PartyInventory = defaultInventory();
  private bank: PartyInventory = defaultInventory();
  private buffs: ActiveBuffs = { prayer: 0, strength: 0, speed: 0 };
  private buffEmitTimer = 0;
  private questProgress: Record<string, number> = {};
  private questClaimed: Record<string, boolean> = {};
  private shortcutUnlocked = false;
  private upgrades: Upgrades = defaultUpgrades();
  private worn: WornEquipment = defaultWorn();
  private counters: PartyCounters = defaultCounters();
  private partySyncTimer = 0;
  private lastSlamSeqByBoss: Record<BossId, number> = zeroBossNumbers();
  private lastDefeatedSeqByBoss: Record<BossId, number> = zeroBossNumbers();
  private announcedTrophies = new Set<BossId>();
  private hasPartySnapshot = false;
  private lastWeaponTier: GearTier = 'none';
  private lastBowTier: BowKind | null = null;
  private lastShieldTier: ShieldTier | null = null;
  private bossBarKey = '';
  private zoneId: ZoneId | null = null;
  private locationPvp = false;

  // Guard / parry state.
  private guardHeld = false;
  private blockPressClock = -1;
  private blockCooldown = 0;
  private nextCrit = false;
  private lastGuardKey = '';
  private parryRing: THREE.Mesh;
  private parryRingClock = 0;

  // Isolated creator turntable shown while the player is not in the world.
  private previewRig!: THREE.Group;
  private previewBackdropTex: THREE.CanvasTexture | null = null;
  private previewActive: boolean | null = null;

  // Home teleport channel.
  private homeChannel = 0;
  private homeCooldown = 0;
  private lastHomeKey = '';

  // Co-op identity, PvP and Slayer.
  private localId = '';
  private pvpSeq = 0;
  private lastPvpEvent: PvpNetEvent | null = null;
  private lastAppliedPvpSeq = 0;
  private slayerIndex = 0;
  private slayerKills = 0;
  private rangedShot: RangedShot | null = null;
  private aimedRemoteId: string | null = null;

  private invuln = 0;
  private sinceDamage = 99;
  private respawnTimer = 0;
  private lastEmittedHp = MAX_HP;

  private attackSeq = 0;
  private parrySeq = 0;
  private lastSafePos = { x: SPAWN_POINTS[0].x, z: SPAWN_POINTS[0].z, yaw: SPAWN_POINTS[0].yaw };
  private attackMode: 'none' | 'combat' | 'ranged' | 'gather' = 'none';
  private pendingHit = false;
  private pendingRanged: {
    enemy: Enemy | null;
    bossId: BossId | null;
    remoteId: string | null;
    livestock: LivestockAnimal | null;
  } | null = null;
  private aimedEnemy: Enemy | null = null;
  private aimedBoss: Boss | null = null;
  private aimedLivestock: LivestockAnimal | null = null;
  private targetRing!: THREE.Mesh;
  private targetRingClock = 0;
  private targetRingPulse = 0;
  private lockEnemy: Enemy | null = null;
  private lockBossId: BossId | null = null;
  private lockLivestock: LivestockAnimal | null = null;
  private lockRemoteId: string | null = null;
  private currentTarget: InteractionTarget | null = null;
  private forceSend = false;
  private sendTimer = 0;

  // Ground loot bags and overhead chat bubbles.
  private groundLoot: GroundLootSystem;
  private groundDrops: GroundDrop[] = [];
  private dropSeq = 0;
  private readonly dropAnchor = new THREE.Vector3();
  private readonly chatScratch = new THREE.Vector3();
  private readonly chatBubbles = new Map<string, { text: string; until: number }>();

  private remotes = new Map<string, RemoteAvatar>();
  private readonly sceneRenderer: SceneRenderer;
  private readonly cameraController: CameraController;
  private readonly sparkSystem: SparkPool;
  private readonly arrowSystem: ArrowPool;
  private readonly statusClock = new FixedStepClock(0.1, 3);

  /** Number of fixed 100ms status-effect ticks run (QA helper). */
  get statusTicks(): number {
    return this.statusClock.ticks;
  }

  // Viewport/projection state.
  private viewW = 1;
  private viewH = 1;
  private locationName = '';
  private locationDanger = false;

  private elapsed = 0;
  private lastMillis = 0;
  private rafId = 0;
  private disposed = false;
  private perfTime = 0;
  private perfFpsFrames = 0;
  private perfFpsClock = 0;
  private perfFrameMsTotal = 0;
  private perfFrameMsCount = 0;

  private scratchA = new THREE.Vector3();
  private scratchB = new THREE.Vector3();
  private scratchC = new THREE.Vector3();
  private arrowFrom = new THREE.Vector3();
  private arrowTo = new THREE.Vector3();
  private readonly bossTargetPool = [
    { x: 0, z: 0 },
    { x: 0, z: 0 },
    { x: 0, z: 0 },
    { x: 0, z: 0 },
    { x: 0, z: 0 },
  ];
  private readonly bossTargetScratch: Array<{ x: number; z: number }> = [];
  constructor(canvas: HTMLCanvasElement, input: InputManager, events: GameEvents) {
    this.canvas = canvas;
    this.input = input;
    this.events = events;
    this.isCoarse = typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;

    this.sceneRenderer = new SceneRenderer(canvas);
    this.renderer = this.sceneRenderer.renderer;
    this.scene = this.sceneRenderer.scene;
    this.camera = this.sceneRenderer.camera;
    this.cameraController = new CameraController();

    this.world = new World(this.scene);
    this.buildPreviewRig();
    this.sparkSystem = new SparkPool(this.scene);
    this.arrowSystem = new ArrowPool(this.scene);
    this.groundLoot = new GroundLootSystem(this.scene);

    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x9ff8ff,
      transparent: true,
      opacity: 0.95,
      side: THREE.DoubleSide,
      toneMapped: false,
      fog: false,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.parryRing = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.8, 30), ringMat);
    this.parryRing.visible = false;
    this.parryRing.renderOrder = 8;
    this.scene.add(this.parryRing);

    const lockMat = new THREE.MeshBasicMaterial({
      color: 0xffe29a,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      toneMapped: false,
      fog: false,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.targetRing = new THREE.Mesh(new THREE.RingGeometry(0.7, 0.98, 26), lockMat);
    this.targetRing.rotation.x = -Math.PI / 2;
    this.targetRing.position.y = 0.09;
    this.targetRing.visible = false;
    this.targetRing.renderOrder = 7;
    this.scene.add(this.targetRing);

    this.character = new PlayerCharacter(this.scene, PLAYER_THEMES[0]);
    this.scene.add(this.character.root);
    this.character.root.position.set(SPAWN_POINTS[0].x, 0, SPAWN_POINTS[0].z);
    // Three.js renders transparent double-sided materials in two passes by
    // default. A single pass keeps rings, trails and glows at half the draws.
    this.scene.traverse((object) => {
      if (!(object instanceof THREE.Mesh) && !(object instanceof THREE.Points)) return;
      const materials = Array.isArray(object.material) ? object.material : [object.material];
      for (const material of materials) {
        if (material.transparent && material.side === THREE.DoubleSide) material.forceSinglePass = true;
      }
    });

    window.addEventListener('resize', () => this.resize());
    this.resize();

    // Touch action buttons fire inside the pointerdown handler instead of
    // waiting for the next animation frame.
    this.input.onAttackPressed = () => this.handleAttackPressedImmediate();
    this.input.onInteractPressed = () => this.handleInteractPressedImmediate();
    this.input.onRationPressed = () => this.handleRationPressedImmediate();
    this.input.onBlockPressed = () => this.handleBlockPressedImmediate();

    this.rafId = window.requestAnimationFrame(this.loop);
  }

  /** Single strict rAF loop: one pending id, cleared on dispose. */
  private readonly loop = (millis: number): void => {
    this.rafId = 0;
    if (this.disposed) return;
    this.frame(millis);
    if (!this.disposed && this.rafId === 0) {
      this.rafId = window.requestAnimationFrame(this.loop);
    }
  };

  // ---------------------------------------------------------------------------
  // Compatibility accessors for engine-owned state (also used by QA hooks)
  // ---------------------------------------------------------------------------

  private get sparkPool(): Spark[] {
    return this.sparkSystem.sparks;
  }

  private get arrowPool(): RangedShot[] {
    return this.arrowSystem.shots;
  }

  private get sparkGeo(): THREE.TetrahedronGeometry {
    return this.sparkSystem.geo;
  }

  private get arrowMat(): THREE.MeshLambertMaterial {
    return this.arrowSystem.material;
  }

  private get sun(): THREE.DirectionalLight {
    return this.sceneRenderer.sun;
  }

  private get lowPower(): boolean {
    return this.sceneRenderer.lowPower;
  }

  private set lowPower(value: boolean) {
    this.sceneRenderer.lowPower = value;
  }

  private get resolutionScale(): number {
    return this.sceneRenderer.resolutionScale;
  }

  private set resolutionScale(value: number) {
    this.sceneRenderer.resolutionScale = value;
  }

  private get fpsGuardActive(): boolean {
    return this.sceneRenderer.fpsGuardActive;
  }

  private set fpsGuardActive(value: boolean) {
    this.sceneRenderer.fpsGuardActive = value;
  }

  private get basePixelRatio(): number {
    return this.sceneRenderer.basePixelRatio;
  }

  private set basePixelRatio(value: number) {
    this.sceneRenderer.basePixelRatio = value;
  }

  private get perfClock(): number {
    return this.sceneRenderer.perfClock;
  }

  private set perfClock(value: number) {
    this.sceneRenderer.perfClock = value;
  }

  private get perfFrames(): number {
    return this.sceneRenderer.perfFrames;
  }

  private set perfFrames(value: number) {
    this.sceneRenderer.perfFrames = value;
  }

  private get perfStable(): number {
    return this.sceneRenderer.perfStable;
  }

  private set perfStable(value: number) {
    this.sceneRenderer.perfStable = value;
  }

  private get shadowTick(): number {
    return this.sceneRenderer.shadowTick;
  }

  private set shadowTick(value: number) {
    this.sceneRenderer.shadowTick = value;
  }

  // Gameplay camera state lives in CameraController; keep the original names.
  private get cameraYaw(): number {
    return this.cameraController.yaw;
  }

  private set cameraYaw(value: number) {
    this.cameraController.yaw = value;
  }

  private get cameraPitch(): number {
    return this.cameraController.pitch;
  }

  private set cameraPitch(value: number) {
    this.cameraController.pitch = value;
  }

  private get zoomTarget(): number {
    return this.cameraController.zoomTarget;
  }

  private set zoomTarget(value: number) {
    this.cameraController.zoomTarget = value;
  }

  private get cameraZoom(): number {
    return this.cameraController.cameraZoom;
  }

  private set cameraZoom(value: number) {
    this.cameraController.cameraZoom = value;
  }

  private get aspectZoom(): number {
    return this.cameraController.aspectZoom;
  }

  private set aspectZoom(value: number) {
    this.cameraController.aspectZoom = value;
  }

  private get follow(): THREE.Vector3 {
    return this.cameraController.follow;
  }

  private get menuTime(): number {
    return this.cameraController.menuTime;
  }

  private set menuTime(value: number) {
    this.cameraController.menuTime = value;
  }

  private get shake(): number {
    return this.cameraController.shake;
  }

  private set shake(value: number) {
    this.cameraController.shake = value;
  }

  private get previewSpin(): number {
    return this.cameraController.previewSpin;
  }

  private set previewSpin(value: number) {
    this.cameraController.previewSpin = value;
  }

  private get previewAnchorX(): number {
    return this.cameraController.previewAnchorX;
  }

  private set previewAnchorX(value: number) {
    this.cameraController.previewAnchorX = value;
  }

  private get previewAnchorY(): number {
    return this.cameraController.previewAnchorY;
  }

  private set previewAnchorY(value: number) {
    this.cameraController.previewAnchorY = value;
  }

  // ---------------------------------------------------------------------------
  // Engine delegation
  // ---------------------------------------------------------------------------

  private applyPixelRatio(): void {
    this.sceneRenderer.applyPixelRatio();
  }

  resize(): void {
    const width = Math.max(1, this.canvas.clientWidth || window.innerWidth || 1);
    const height = Math.max(1, this.canvas.clientHeight || window.innerHeight || 1);
    this.viewW = width;
    this.viewH = height;
    this.sceneRenderer.resize(width, height);
    const aspect = width / height;
    this.aspectZoom = aspect < 0.85 ? clamp(0.82 / aspect, 1, 1.68) : 1;
  }

  // ---------------------------------------------------------------------------
  // Session control
  // ---------------------------------------------------------------------------

  startPlaying(profile: PlayerProfile, slot: number, resetProgress = true, savedData?: unknown): void {
    const color = ((Math.floor(profile.color) % PLAYER_THEMES.length) + PLAYER_THEMES.length) % PLAYER_THEMES.length;
    const appearance = sanitizeAppearance(profile.appearance);
    this.localProfile = { name: profile.name, color, appearance };
    this.createLocalCharacter(color, appearance);

    const spawn = SPAWN_POINTS[((slot % SPAWN_POINTS.length) + SPAWN_POINTS.length) % SPAWN_POINTS.length];
    this.character.setDowned(false);
    this.character.cancelAction();
    this.character.root.visible = true;
    this.character.root.position.set(spawn.x, 0, spawn.z);
    this.character.root.rotation.y = spawn.yaw;
    this.character.setLocomotion('idle');
    this.facing = spawn.yaw;

    this.worn = defaultWorn();
    if (resetProgress) {
      this.skills = createSkills();
      this.inventory = starterInventory();
      this.bank = defaultInventory();
      this.questProgress = {};
      this.questClaimed = {};
      this.shortcutUnlocked = false;
      this.upgrades = starterUpgrades();
      this.counters = defaultCounters();
      this.lastSlamSeqByBoss = zeroBossNumbers();
      this.lastDefeatedSeqByBoss = zeroBossNumbers();
      this.announcedTrophies.clear();
      this.hasPartySnapshot = false;
      this.zoneId = null;
      this.parrySeq = 0;
      this.lastSafePos = { x: spawn.x, z: spawn.z, yaw: spawn.yaw };
      this.world.resetAll();
      this.groundDrops = [];
    }
    if (!this.hasPartySnapshot) this.groundDrops = [];
    this.chatBubbles.clear();
    this.buffs = { prayer: 0, strength: 0, speed: 0 };
    this.clearLock();
    this.buffEmitTimer = 0;
    this.world.setGuildGateOpen(false);
    this.world.setShortcutGateOpen(this.shortcutUnlocked);
    this.attackSeq = 0;
    this.attackMode = 'none';
    this.pendingHit = false;
    this.aimedEnemy = null;
    this.aimedBoss = null;
    this.aimedRemoteId = null;
    this.currentTarget = null;
    this.guardHeld = false;
    this.blockPressClock = -1;
    this.blockCooldown = 0;
    this.nextCrit = false;
    this.lastGuardKey = '';
    this.parryRingClock = 0;
    this.parryRing.visible = false;
    this.homeChannel = 0;
    this.homeCooldown = 0;
    this.lastHomeKey = '';
    this.pvpSeq = 0;
    this.lastPvpEvent = null;
    this.lastAppliedPvpSeq = 0;
    this.slayerIndex = 0;
    this.slayerKills = 0;
    this.clearRangedShot();
    this.alive = true;
    this.downed = false;
    this.paused = false;
    this.hp = MAX_HP;
    this.lastEmittedHp = MAX_HP;
    this.invuln = 0;
    this.sinceDamage = 99;
    this.respawnTimer = 0;
    this.statusClock.reset();

    this.playing = true;
    this.cameraYaw = 0;
    this.cameraPitch = 0.83;
    this.zoomTarget = 13.8;
    this.cameraZoom = 13.8;
    this.follow.set(spawn.x, 1.2, spawn.z);
    this.shake = 0;
    this.menuTime = 0;
    this.input.clearQueues();
    this.forceSend = true;
    this.sendTimer = 0;
    this.partySyncTimer = 0;
    this.bossBarKey = '';
    this.lastWeaponTier = 'none';
    this.lastBowTier = null;
    this.lastShieldTier = null;

    this.syncWeaponVisuals();
    this.character.setGuarding(false);
    this.emitGuard(true);
    this.emitHome(true);
    this.emitProgress();
    this.emitPartyChanged();
    this.events.onHp?.(this.hp, MAX_HP);
    this.events.onDowned?.(false);
    this.updateLocation(true);
    this.updateBossBar(true);
    this.emitLocalState();
    if (resetProgress && savedData) this.applySaveData(savedData);
  }

  /** Current durable character snapshot sent to D1 on saves and checkpoints. */
  getSaveData(): SaveData {
    const pos = this.character.root.position;
    const safe = isInWilderness(pos.x, pos.z)
      ? this.lastSafePos
      : { x: pos.x, z: pos.z, yaw: this.facing };
    return {
      version: 1,
      appearance: { ...this.localProfile.appearance },
      skills: cloneSkills(this.skills),
      gp: Math.max(0, Math.min(999999, Math.floor(this.inventory.coins))),
      inventory: { ...this.inventory },
      worn_equipment: { ...this.worn },
      bank: { ...this.bank },
      quests: {
        progress: { ...this.questProgress },
        claimed: { ...this.questClaimed },
      },
      last_safe_pos: { ...safe },
      upgrades: cloneUpgrades(this.upgrades),
      counters: { ...this.counters },
      shortcut_unlocked: this.shortcutUnlocked,
    };
  }

  /** Restores a character snapshot loaded from D1 into the live world. */
  applySaveData(raw: unknown): boolean {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return false;
    const value = raw as Record<string, unknown>;
    const skillsRaw = (value.skills && typeof value.skills === 'object' ? value.skills : {}) as Record<string, unknown>;
    const baseSkills = createSkills();
    for (const key of Object.keys(baseSkills) as SkillName[]) {
      const entry = skillsRaw[key];
      if (!entry || typeof entry !== 'object') continue;
      const record = entry as Record<string, unknown>;
      const level = Number(record.level);
      const xp = Number(record.xp);
      baseSkills[key].level = Number.isFinite(level) ? clamp(Math.floor(level), 1, 99) : baseSkills[key].level;
      baseSkills[key].xp = Number.isFinite(xp) ? clamp(Math.floor(xp), 0, 50_000_000) : 0;
    }
    this.skills = baseSkills;
    this.inventory = sanitizeInventory(value.inventory);
    const gp = Number(value.gp);
    if (Number.isFinite(gp)) this.inventory.coins = clamp(Math.floor(gp), 0, 999999);
    this.bank = sanitizeInventory(value.bank);
    this.worn = sanitizeWorn(value.worn_equipment);
    if (value.upgrades && typeof value.upgrades === 'object') {
      this.upgrades = sanitizeUpgrades(value.upgrades);
    } else {
      this.deriveUpgradesFromWorn();
    }
    this.counters = sanitizeCounters(value.counters);
    this.questProgress = {};
    this.questClaimed = {};
    const questsRaw = (value.quests && typeof value.quests === 'object' ? value.quests : {}) as Record<string, unknown>;
    const progressRaw = (questsRaw.progress && typeof questsRaw.progress === 'object' ? questsRaw.progress : {}) as Record<string, unknown>;
    const claimedRaw = (questsRaw.claimed && typeof questsRaw.claimed === 'object' ? questsRaw.claimed : {}) as Record<string, unknown>;
    for (const def of QUESTS) {
      const p = Number(progressRaw[def.id]);
      this.questProgress[def.id] = Number.isFinite(p) ? clamp(Math.floor(p), 0, def.target) : 0;
      this.questClaimed[def.id] = Boolean(claimedRaw[def.id]);
    }
    this.shortcutUnlocked = Boolean(value.shortcut_unlocked ?? questsRaw.shortcutUnlocked);
    this.world.setShortcutGateOpen(this.shortcutUnlocked);
    const safeRaw = (value.last_safe_pos && typeof value.last_safe_pos === 'object' ? value.last_safe_pos : {}) as Record<string, unknown>;
    let sx = Number(safeRaw.x);
    let sz = Number(safeRaw.z);
    if (!Number.isFinite(sx) || !Number.isFinite(sz) || isInWilderness(sx, sz)) {
      sx = SPAWN_POINTS[0].x;
      sz = SPAWN_POINTS[0].z;
    }
    const syaw = Number.isFinite(Number(safeRaw.yaw)) ? Number(safeRaw.yaw) : SPAWN_POINTS[0].yaw;
    sx = clamp(sx, -135, 135);
    sz = clamp(sz, -135, 135);
    this.character.root.position.set(sx, 0, sz);
    this.world.resolveMovement(this.character.root.position, 0, 0, PLAYER_RADIUS, true);
    this.facing = syaw;
    this.character.root.rotation.y = syaw;
    this.follow.set(this.character.root.position.x, 1.2, this.character.root.position.z);
    this.lastSafePos = { x: this.character.root.position.x, z: this.character.root.position.z, yaw: syaw };
    this.lastSlamSeqByBoss = zeroBossNumbers();
    this.lastDefeatedSeqByBoss = zeroBossNumbers();
    this.announcedTrophies.clear();
    for (const id of BOSS_IDS) {
      if (this.upgrades.trophies[id]) this.announcedTrophies.add(id);
      const boss = this.world.getBoss(id);
      const net = boss ? this.world.getBossNetStates()[id] : null;
      if (net) this.lastDefeatedSeqByBoss[id] = net.defeatedSeq;
      if (net) this.lastSlamSeqByBoss[id] = net.slamSeq;
    }
    this.hasPartySnapshot = false;
    this.syncWeaponVisuals();
    this.forceSend = true;
    this.emitProgress();
    this.updateLocation(true);
    this.updateBossBar(true);
    this.emitLocalState();
    return true;
  }

  stopPlaying(): void {
    this.playing = false;
    this.paused = false;
    this.alive = false;
    this.downed = false;
    this.character.setDowned(false);
    this.character.cancelAction();
    this.character.root.position.set(SPAWN_POINTS[0].x, 0, SPAWN_POINTS[0].z);
    this.character.root.rotation.y = 0;
    this.character.setLocomotion('idle');
    this.facing = 0;
    this.currentTarget = null;
    this.attackMode = 'none';
    this.pendingHit = false;
    this.aimedEnemy = null;
    this.aimedBoss = null;
    this.aimedRemoteId = null;
    this.guardHeld = false;
    this.blockPressClock = -1;
    this.blockCooldown = 0;
    this.nextCrit = false;
    this.homeChannel = 0;
    this.clearRangedShot();
    this.character.setGuarding(false);
    this.parryRing.visible = false;
    this.hp = MAX_HP;
    this.buffs = { prayer: 0, strength: 0, speed: 0 };
    this.groundDrops = [];
    this.chatBubbles.clear();
    this.clearLock();
    this.buffEmitTimer = 0;
    this.world.setGuildGateOpen(false);
    this.world.setShortcutGateOpen(false);
    this.emitGuard(true);
    this.emitHome(true);
    this.events.onPrompt?.(null, 0, 0, false);
    this.events.onDowned?.(false);
    this.menuTime = 0;
    this.paused = false;
    this.zoneId = null;
    this.bossBarKey = '';
    this.updateBossBar(true);
  }

  setAuthority(role: 'solo' | 'host' | 'client'): void {
    this.authority = role;
  }

  /** Forces a fresh shared-world snapshot (used after host election). */
  syncPartyNow(): void {
    this.emitPartyChanged();
  }

  /** Sets this player's network id (used by PvP and Slayer room actions). */
  setLocalId(id: string): void {
    this.localId = typeof id === 'string' ? id.slice(0, 80) : '';
  }

  get localPlayerId(): string {
    return this.localId;
  }

  setPaused(paused: boolean): void {
    if (this.paused === paused) return;
    this.paused = paused;
    this.input.clearQueues();
    if (paused) {
      this.currentTarget = null;
      this.pendingHit = false;
      this.attackMode = 'none';
      this.aimedEnemy = null;
      this.aimedBoss = null;
      this.aimedRemoteId = null;
      this.guardHeld = false;
      this.blockPressClock = -1;
      this.character.setGuarding(false);
      this.character.setLocomotion('idle');
      this.clearRangedShot();
      if (this.homeChannel > 0) {
        this.homeChannel = 0;
        this.emitHome(true);
      }
      this.emitGuard(true);
    }
  }

  // ---------------------------------------------------------------------------
  // Shared party state: inventory, gear, resources and bosses
  // ---------------------------------------------------------------------------

  getPartySnapshot(): PartySnapshot {
    return {
      inventory: { ...this.inventory },
      bank: { ...this.bank },
      upgrades: cloneUpgrades(this.upgrades),
      worn: { ...this.worn },
      counters: { ...this.counters },
      resources: this.world.getResourceStates(performance.now()),
      bosses: this.world.getBossNetStates(),
      pvp: this.lastPvpEvent ? { ...this.lastPvpEvent } : null,
      drops: this.groundDrops.map((drop) => ({ ...drop })),
    };
  }

  private emitPartyChanged(): void {
    if (this.authority === 'client') return;
    this.events.onPartyChanged?.(this.getPartySnapshot());
  }

  /** Worn gear, with legacy tier upgrades as a visual fallback. */
  private effectiveWorn(): WornEquipment {
    const gear: WornEquipment = { ...this.worn };
    if (!gear.mainhand) {
      if (this.upgrades.bow !== 'none') gear.mainhand = `${this.upgrades.bow}Bow` as InventoryKey;
      else if (this.upgrades.sword !== 'none') gear.mainhand = `${this.upgrades.sword}Sword` as InventoryKey;
    }
    if (!gear.offhand && this.upgrades.shield !== 'none') {
      gear.offhand = `${this.upgrades.shield}Shield` as InventoryKey;
    }
    return gear;
  }

  private deriveUpgradesFromWorn(): void {
    const mainhand = this.worn.mainhand;
    const def = mainhand ? EQUIP_DEFS[mainhand] : undefined;
    if (def?.weaponStyle === 'bow' && def.bowKind) {
      this.upgrades.bow = def.bowKind;
      this.upgrades.sword = 'none';
    } else {
      this.upgrades.bow = 'none';
      this.upgrades.sword = def?.swordTier ?? 'none';
    }
    const offhand = this.worn.offhand;
    this.upgrades.shield = offhand ? EQUIP_DEFS[offhand]?.shieldTier ?? 'none' : 'none';
  }

  /** A better hatchet or pickaxe in the backpack works for gathering right away. */
  private upgradeToolFromKey(rawKey: string): void {
    const key = rawKey;
    const tier = (['mithril', 'steel', 'iron', 'bronze'] as GearTier[]).find((t) => key.startsWith(t));
    if (!tier) return;
    if (key.endsWith('Hatchet') && gearTierRank(tier) > gearTierRank(this.upgrades.hatchet)) {
      this.upgrades.hatchet = tier;
      if (!this.upgrades.owned.hatchet.includes(tier)) this.upgrades.owned.hatchet.push(tier);
      this.upgrades.owned.hatchet.sort((a, b) => gearTierRank(a) - gearTierRank(b));
    } else if (key.endsWith('Pickaxe') && gearTierRank(tier) > gearTierRank(this.upgrades.pickaxe)) {
      this.upgrades.pickaxe = tier;
      if (!this.upgrades.owned.pickaxe.includes(tier)) this.upgrades.owned.pickaxe.push(tier);
      this.upgrades.owned.pickaxe.sort((a, b) => gearTierRank(a) - gearTierRank(b));
    }
  }

  private syncWeaponVisuals(): void {
    const gear = this.effectiveWorn();
    this.character.setWornGear(gear);
    this.lastWeaponTier = this.upgrades.sword;
    this.lastBowTier = this.upgrades.bow;
    this.lastShieldTier = this.upgrades.shield;
  }

  // ---------------------------------------------------------------------------
  // Worn Equipment and two-way shops
  // ---------------------------------------------------------------------------

  private equipInternal(rawKey: string): { ok: boolean; reason?: string; def?: EquipDef; previous?: InventoryKey | null } {
    if (!isEquippableKey(rawKey)) return { ok: false, reason: 'This item cannot be worn' };
    const def = EQUIP_DEFS[rawKey];
    if (!def) return { ok: false, reason: 'This item cannot be worn' };
    if (this.inventory[rawKey] <= 0) return { ok: false, reason: 'Not in backpack' };
    const slot = def.slot;
    const previous = this.worn[slot];
    if (previous === rawKey) return { ok: false, reason: 'Already equipped' };
    this.inventory[rawKey] -= 1;
    if (previous) {
      if (!canAddInventory(this.inventory, previous, 1)) {
        this.inventory[rawKey] += 1;
        return { ok: false, reason: 'Backpack full (28 slots)' };
      }
      this.inventory[previous] += 1;
    }
    this.worn[slot] = rawKey;
    this.deriveUpgradesFromWorn();
    return { ok: true, def, previous };
  }

  /** Tapping an equippable item in the 28-slot backpack wears it. */
  equipItem(rawKey: string): void {
    if (!this.playing || !this.alive || this.downed) return;
    const result = this.equipInternal(rawKey);
    if (!result.ok || !result.def) {
      if (result.reason) {
        this.floatAbovePlayer(result.reason, 'info');
        if (result.reason.includes('Backpack')) this.events.onToast?.(result.reason);
      }
      return;
    }
    this.syncWeaponVisuals();
    const def = result.def;
    this.floatAbovePlayer(`Equipped ${def.label}`, 'xp');
    this.events.onToast?.(
      result.previous
        ? `Equipped ${def.label} — ${itemLabel(result.previous)} returned to backpack`
        : `Equipped ${def.label}`,
    );
    const pos = this.character.root.position;
    this.spawnSparks(this.scratchA.set(pos.x, 1.25, pos.z), 0xffd36e, 6);
    if (this.authority === 'client') {
      this.events.onPartyAction?.({ kind: 'equip-item', key: rawKey });
    } else {
      this.emitPartyChanged();
    }
    this.emitProgress();
  }

  private unequipInternal(rawSlot: string): { ok: boolean; reason?: string; previous?: InventoryKey } {
    if (!['head', 'body', 'legs', 'mainhand', 'offhand', 'cape'].includes(rawSlot)) return { ok: false, reason: 'Unknown slot' };
    const slot = rawSlot as WornSlot;
    const previous = this.worn[slot];
    if (!previous) return { ok: false, reason: 'Slot is empty' };
    if (!canAddInventory(this.inventory, previous, 1)) return { ok: false, reason: 'Backpack full (28 slots)' };
    this.inventory[previous] += 1;
    this.worn[slot] = null;
    this.deriveUpgradesFromWorn();
    return { ok: true, previous };
  }

  /** Moves a worn item back to the backpack. */
  unequipSlot(rawSlot: string): void {
    if (!this.playing || !this.alive || this.downed) return;
    const result = this.unequipInternal(rawSlot);
    if (!result.ok || !result.previous) {
      if (result.reason) {
        this.floatAbovePlayer(result.reason, 'info');
        if (result.reason.includes('Backpack')) this.events.onToast?.(result.reason);
      }
      return;
    }
    this.syncWeaponVisuals();
    this.floatAbovePlayer(`Unequipped ${itemLabel(result.previous)}`, 'info');
    this.events.onToast?.(`${itemLabel(result.previous)} returned to backpack`);
    if (this.authority === 'client') {
      this.events.onPartyAction?.({ kind: 'unequip-slot', slot: rawSlot as WornSlot });
    } else {
      this.emitPartyChanged();
    }
    this.emitProgress();
  }

  /** Buys one bundle or sells backpack items at a Buy & Sell shop. */
  shopAction(direction: 'buy' | 'sell', shop: ShopId, rawKey: string, amount: number): void {
    if (!this.playing || !this.alive || this.downed) return;
    if (shop !== 'store' && shop !== 'quartermaster' && shop !== 'fletching') return;
    if (this.stationNear(shop) === null) {
      const hint = shop === 'store' ? 'General Store' : shop === 'quartermaster' ? 'Dwarf Armorer' : 'Ranger Bench';
      this.floatAbovePlayer(`Too far from the ${hint}`, 'info');
      this.events.onToast?.(`Walk to the ${hint} to buy or sell`);
      return;
    }
    if (direction === 'buy' && !SHOP_DEFS[shop].some((entry) => entry.key === rawKey)) return;
    const result = applyShopTrade(direction, shop, rawKey, amount, this.inventory);
    if (result.ok) this.upgradeToolFromKey(rawKey);
    if (result.ok) this.events.onSfx?.('coin');
    if (!result.ok) {
      this.floatAbovePlayer(result.reason ?? 'Trade failed', 'info');
      if (result.reason === 'Backpack full (28 slots)' || result.reason === 'Not enough GP') this.events.onToast?.(result.reason);
      return;
    }
    if (direction === 'buy') {
      const entry = SHOP_DEFS[shop].find((item) => item.key === rawKey);
      const qty = result.gained ?? 0;
      const name = entry && entry.amount > 1 ? `${itemLabel(rawKey as InventoryKey)} ×${qty}` : itemLabel(rawKey as InventoryKey);
      this.floatAbovePlayer(`Bought ${name} · −${result.cost} GP`, 'gold');
      this.events.onToast?.(`Bought ${name} for ${result.cost} GP`);
    } else {
      this.floatAbovePlayer(`Sold ${rawKey === 'coins' ? 'GP' : itemLabel(rawKey as InventoryKey)} · +${result.gained} GP`, 'gold');
      this.events.onToast?.(`Sold for +${result.gained} GP`);
    }
    const pos = this.character.root.position;
    this.spawnSparks(this.scratchA.set(pos.x, 1.2, pos.z), 0xffd36e, 6);
    if (this.authority === 'client') {
      this.events.onPartyAction?.({ kind: 'shop', shop, direction, key: rawKey, amount });
    } else {
      this.emitPartyChanged();
    }
    this.emitProgress();
  }

  /** Host-side handler for an action sent by a client. */
  handleRemoteAction(action: PartyAction): void {
    if (this.authority === 'client' || !action || typeof action !== 'object') return;
    switch (action.kind) {
      case 'gather': {
        const node = this.world.findNode(String(action.nodeId));
        if (!node || node.depleted) return;
        const key = this.nodeItemKey(node);
        if (!canAddInventory(this.inventory, key, 1)) return;
        const result = this.world.harvest(node, performance.now());
        if (!result) return;
        if (!addInventory(this.inventory, result.key, result.amount)) return;
        if (result.resource === 'wood') this.counters.logs += result.amount;
        else if (result.resource === 'ore') this.counters.ores += result.amount;
        else this.counters.fish += result.amount;
        break;
      }
      case 'station': {
        const recipe = findRecipe(String(action.recipeId));
        if (!recipe) return;
        const result = applyStationRecipe(recipe, this.inventory, this.upgrades, this.counters, null, true);
        if (!result.ok) return;
        if (recipe.gain) for (const key of Object.keys(recipe.gain)) this.upgradeToolFromKey(key);
        this.syncWeaponVisuals();
        break;
      }
      case 'equip': {
        if (!isGearSlot(action.slot) || !isGearTier(action.tier) || action.tier === 'none') return;
        if (!this.upgrades.owned[action.slot].includes(action.tier)) return;
        this.upgrades[action.slot] = action.tier;
        this.syncWeaponVisuals();
        break;
      }
      case 'equip-bow': {
        if (!isBowKindValue(action.tier)) return;
        if (action.tier !== 'none' && !this.upgrades.ownedBow.includes(action.tier)) return;
        this.upgrades.bow = action.tier;
        this.syncWeaponVisuals();
        break;
      }
      case 'equip-shield': {
        if (!isShieldTierValue(action.tier)) return;
        if (action.tier !== 'none' && !this.upgrades.ownedShield.includes(action.tier)) return;
        this.upgrades.shield = action.tier;
        this.syncWeaponVisuals();
        break;
      }
      case 'equip-item': {
        const key = String(action.key || '');
        const result = this.equipInternal(key);
        if (result.ok) this.syncWeaponVisuals();
        else return;
        break;
      }
      case 'unequip-slot': {
        const result = this.unequipInternal(String(action.slot || ''));
        if (result.ok) this.syncWeaponVisuals();
        else return;
        break;
      }
      case 'shop': {
        if (action.direction !== 'buy' && action.direction !== 'sell') return;
        if (action.shop !== 'store' && action.shop !== 'quartermaster' && action.shop !== 'fletching') return;
        const result = applyShopTrade(action.direction, action.shop, String(action.key || ''), action.amount, this.inventory);
        if (!result.ok) return;
        this.upgradeToolFromKey(String(action.key || ''));
        break;
      }
      case 'boss-stagger': {
        const boss = this.world.getBoss(action.bossId);
        if (boss && boss.alive) boss.stagger(1.15);
        break;
      }
      case 'claim-slayer': {
        const task = SLAYER_TASKS[Math.floor(Number(action.taskIndex))];
        if (!task) return;
        this.inventory.coins = Math.min(999999, this.inventory.coins + task.coins);
        break;
      }
      case 'coins': {
        const amount = clamp(Math.floor(Number(action.amount) || 0), 0, 200);
        if (amount <= 0) return;
        this.inventory.coins = Math.min(999999, this.inventory.coins + amount);
        break;
      }
      case 'pvp-attack': {
        const targetId = String(action.targetId || '').slice(0, 80);
        const fromId = String(action.fromId || '').slice(0, 80) || 'peer';
        if (!targetId || fromId === targetId) return;
        const attackerPos = this.actorPosition(fromId);
        const targetPos = this.actorPosition(targetId);
        if (!attackerPos || !targetPos) return;
        if (!this.isWilderness(attackerPos.x, attackerPos.z) || !this.isWilderness(targetPos.x, targetPos.z)) return;
        if (Math.hypot(attackerPos.x - targetPos.x, attackerPos.z - targetPos.z) > 17) return;
        const damage = clamp(Math.floor(Number(action.damage) || 1), 1, 80);
        const event: PvpNetEvent = {
          seq: this.pvpSeq + 1,
          fromId,
          targetId,
          damage,
          critical: Boolean(action.critical),
        };
        this.pvpSeq = event.seq;
        this.lastPvpEvent = event;
        if (targetId === this.localId) this.applyIncomingPvp(event);
        break;
      }
      case 'pvp-death-drop': {
        const targetId = String(action.targetId || '').slice(0, 80);
        if (!targetId) return;
        this.dropPvpLoot();
        break;
      }
      case 'drop-item': {
        const key = String(action.key || '');
        if (!isInventoryKey(key)) return;
        const qty = clamp(Math.floor(Number(action.amount) || 0), 1, 999);
        const x = Number(action.x);
        const z = Number(action.z);
        if (!Number.isFinite(x) || !Number.isFinite(z)) return;
        if (!this.createGroundDrop(key, qty, x, z)) return;
        break;
      }
      case 'pickup-drop': {
        const dropId = String(action.dropId || '').slice(0, 64);
        if (!dropId) return;
        const index = this.groundDrops.findIndex((drop) => drop.id === dropId);
        if (index < 0) return;
        if (this.collectDropAt(index) <= 0) return;
        break;
      }
      case 'use-food': {
        if (!isFoodKind(action.food)) return;
        if (this.inventory[action.food] <= 0) return;
        this.inventory[action.food] -= 1;
        break;
      }
      case 'loot': {
        if (!action.items || typeof action.items !== 'object') return;
        for (const rawKey of Object.keys(action.items)) {
          if (!isInventoryKeyValue(rawKey)) continue;
          const amount = clamp(Math.floor(Number(action.items[rawKey]) || 0), 0, 200);
          if (amount > 0) addInventory(this.inventory, rawKey, amount);
        }
        break;
      }
      case 'consume': {
        const key = String(action.key || '');
        if (!isInventoryKeyValue(key) || key === 'coins') return;
        const amount = clamp(Math.floor(Number(action.amount) || 0), 1, 100);
        this.inventory[key] = Math.max(0, this.inventory[key] - amount);
        break;
      }
      case 'bank-deposit': {
        const key = String(action.key || '');
        if (!isInventoryKeyValue(key)) return;
        const amount = clamp(Math.floor(Number(action.amount) || 0), 1, 9999);
        const move = Math.min(amount, this.inventory[key], 9999 - this.bank[key]);
        if (move <= 0) return;
        this.inventory[key] -= move;
        this.bank[key] += move;
        break;
      }
      case 'bank-withdraw': {
        const key = String(action.key || '');
        if (!isInventoryKeyValue(key)) return;
        const amount = clamp(Math.floor(Number(action.amount) || 0), 1, 9999);
        const move = Math.min(amount, this.bank[key]);
        if (move <= 0) return;
        if (!canAddInventory(this.inventory, key, move)) return;
        this.bank[key] -= move;
        this.inventory[key] += move;
        break;
      }
      case 'boss-hit': {
        const boss = this.world.getBoss(action.bossId);
        if (!boss || !boss.alive) return;
        const damage = clamp(Math.floor(Number(action.damage) || 1), 1, 30);
        const died = boss.takeHit(damage, Number(action.dirX) || 0, Number(action.dirZ) || 0);
        if (died) this.handleBossDefeated(action.bossId, true);
        this.spawnSparks(this.scratchA.set(boss.root.position.x, 1.8, boss.root.position.z), 0xffb24a, 6);
        break;
      }
      default:
        return;
    }
    this.emitProgress();
    this.emitPartyChanged();
  }

  /** Client-side application of the host's authoritative snapshot. */
  applyPartySnapshot(raw: PartySnapshot): void {
    const snapshot = sanitizePartySnapshot(raw);
    if (!snapshot) return;
    const first = !this.hasPartySnapshot;
    this.inventory = snapshot.inventory;
    this.bank = snapshot.bank;
    this.upgrades = snapshot.upgrades;
    this.worn = snapshot.worn;
    this.counters = snapshot.counters;
    this.groundDrops = snapshot.drops.map((drop) => ({ ...drop }));
    this.syncWeaponVisuals();
    this.world.applyResourceStates(snapshot.resources, performance.now());
    for (const id of BOSS_IDS) {
      const net = snapshot.bosses[id];
      const boss = this.world.getBoss(id);
      if (!net || !boss) continue;
      this.world.applyBossNetState(id, net);
      if (first) {
        this.lastSlamSeqByBoss[id] = net.slamSeq;
        this.lastDefeatedSeqByBoss[id] = net.defeatedSeq;
        if (snapshot.upgrades.trophies[id]) this.announcedTrophies.add(id);
      } else {
        if (net.slamSeq > this.lastSlamSeqByBoss[id]) {
          this.lastSlamSeqByBoss[id] = net.slamSeq;
          this.spawnSparks(this.scratchA.set(net.slamX, 0.6, net.slamZ), boss.def.slamColor, 12);
          this.applyBossImpactDamage({
            shape: net.hitShape,
            x: net.hitX,
            z: net.hitZ,
            yaw: net.hitYaw,
            radius: net.hitRadius,
            inner: net.hitInner,
            length: net.hitLength,
            halfAngle: net.hitHalfAngle,
            width: net.hitWidth,
            spread: net.hitSpread,
            count: net.hitCount,
            damage: net.hitDamage,
            parryable: net.hitParryable,
            seq: net.slamSeq,
          }, id);
        }
        if (net.defeatedSeq > this.lastDefeatedSeqByBoss[id]) {
          this.lastDefeatedSeqByBoss[id] = net.defeatedSeq;
          this.handleBossDefeated(id, false);
        }
      }
    }
    const pvp = snapshot.pvp;
    if (pvp) {
      if (first) {
        this.lastAppliedPvpSeq = Math.max(this.lastAppliedPvpSeq, pvp.seq);
      } else if (pvp.seq > this.lastAppliedPvpSeq) {
        this.lastAppliedPvpSeq = pvp.seq;
        if (pvp.targetId === this.localId && pvp.fromId !== this.localId) this.applyIncomingPvp(pvp);
      }
    }
    this.hasPartySnapshot = true;
    this.emitProgress();
    this.updateBossBar(true);
  }

  private stationNear(recipeStation: string): (typeof STATIONS)[number] | null {
    const pos = this.character.root.position;
    let best: (typeof STATIONS)[number] | null = null;
    let bestGap = Infinity;
    for (const station of STATIONS) {
      const match =
        recipeStation === 'campfire'
          ? station.recipe === 'campfire' || station.recipe === 'hearth'
          : station.recipe === recipeStation || station.id === recipeStation;
      if (!match) continue;
      const gap = Math.hypot(pos.x - station.x, pos.z - station.z) - (station.radius + 3.6);
      if (gap <= 0 && gap < bestGap) {
        bestGap = gap;
        best = station;
      }
    }
    return best;
  }

  private stationBlocked(recipeStation: string): boolean {
    return this.stationNear(recipeStation) === null;
  }

  private nodeItemKey(node: ResourceNode): InventoryKey {
    if (node.kind === 'rock') return ORE_INFO[node.oreTier === 'none' ? 'copper' : node.oreTier].ore;
    if (node.kind === 'fish') return FISH_INFO[node.fishKind === 'none' ? 'shrimp' : node.fishKind].item;
    return TREE_INFO[node.treeKind === 'none' ? 'normal' : node.treeKind].log;
  }

  private backpackFullMessage(): void {
    const message = `Backpack full (${BACKPACK_SLOTS} slots) — bank or sell items`;
    this.floatAbovePlayer('Backpack full', 'info');
    this.events.onToast?.(message);
  }

  /** Deposits or withdraws items at a Bank Chest (Emberwood Bank or Dwarf Outpost). */
  bankAction(direction: 'deposit' | 'withdraw', rawKey: string, amount: number): void {
    if (!this.playing || !this.alive || this.downed) return;
    if (this.stationNear('bank') === null) {
      this.floatAbovePlayer('Too far from a Bank Chest', 'info');
      this.events.onToast?.('Visit a Bank Chest at the Emberwood Bank or Highland Dwarf Outpost');
      return;
    }
    if (!isInventoryKeyValue(rawKey)) return;
    const key = rawKey;
    const want = clamp(Math.floor(Number(amount) || 0), 1, 9999);
    if (direction === 'deposit') {
      const move = Math.min(want, this.inventory[key], 9999 - this.bank[key]);
      if (move <= 0) {
        this.floatAbovePlayer('Nothing to deposit', 'info');
        return;
      }
      this.inventory[key] -= move;
      this.bank[key] += move;
      this.floatAbovePlayer(`Banked ${move} ${itemLabel(key)}`, 'info');
      if (this.authority === 'client') {
        this.events.onPartyAction?.({ kind: 'bank-deposit', key, amount: move });
      } else {
        this.emitPartyChanged();
      }
    } else {
      const available = this.bank[key];
      if (available <= 0) {
        this.floatAbovePlayer('Not in the bank', 'info');
        return;
      }
      if (!canAddInventory(this.inventory, key, 1) && this.inventory[key] <= 0) {
        this.backpackFullMessage();
        return;
      }
      const move = Math.min(want, available);
      this.bank[key] -= move;
      this.inventory[key] += move;
      this.floatAbovePlayer(`Withdrew ${move} ${itemLabel(key)}`, 'info');
      if (this.authority === 'client') {
        this.events.onPartyAction?.({ kind: 'bank-withdraw', key, amount: move });
      } else {
        this.emitPartyChanged();
      }
    }
    this.emitProgress();
    this.events.onSaveCheckpoint?.('bank');
  }

  /** Uses a backpack item: bury bones, drink potions or inspect gear/ammo. */
  useItem(rawKey: string): void {
    // Allowed while the drawer is open (the drawer pauses the world).
    if (!this.playing || !this.alive || this.downed) return;
    if (!isInventoryKeyValue(rawKey)) return;
    const key = rawKey;
    if (this.inventory[key] <= 0) return;
    if (isEquippableKey(key)) {
      this.equipItem(key);
      return;
    }
    if (isToolKey(key)) {
      const msg = `${itemLabel(key)} is a tool — it works from your backpack for gathering`;
      this.floatAbovePlayer(itemLabel(key), 'info');
      this.events.onToast?.(msg);
      return;
    }
    if (key === 'bones') {
      this.buryBones();
    } else if (key === 'speedPotion') {
      this.drinkPotion('speedPotion');
    } else if (key === 'strengthPotion') {
      this.drinkPotion('strengthPotion');
    } else if (key === 'hideArmor') {
      const msg = 'Monster-Hide Armor worn: incoming damage reduced by 15%';
      this.floatAbovePlayer('Hide Armor −15% damage', 'info');
      this.events.onToast?.(msg);
    } else if (key === 'arrows') {
      this.events.onToast?.('Arrows: each bow shot uses 1 arrow for +2 damage');
    } else if (key === 'coins') {
      this.events.onToast?.(`Gold Coins: ${this.inventory.coins} GP`);
    }
  }

  /** Drops one or more items from the backpack as a glowing loot bag. */
  dropItem(rawKey: string, requestedAmount = 1): void {
    if (!this.playing || !this.alive || this.downed) return;
    if (!isInventoryKey(rawKey)) return;
    const key = rawKey;
    const available = Math.floor(this.inventory[key]);
    if (available <= 0) return;
    const amount = clamp(Math.floor(Number(requestedAmount) || 1), 1, Math.min(999, available));
    if (this.groundDrops.length >= MAX_GROUND_DROPS) {
      this.floatAbovePlayer('Too many loot bags nearby', 'info');
      this.events.onToast?.('Too many loot bags on the ground — pick some up first');
      return;
    }
    const p = this.character.root.position;
    let x = p.x + Math.sin(this.facing) * 0.95;
    let z = p.z + Math.cos(this.facing) * 0.95;
    if (!this.world.canWalk(x, z)) {
      x = p.x;
      z = p.z;
    }
    const label = key === 'coins' ? 'GP' : itemLabel(key);
    const amountText = key === 'coins' ? `${amount} GP` : `${label}${amount > 1 ? ` ×${amount}` : ''}`;
    if (this.authority === 'client') {
      this.events.onPartyAction?.({ kind: 'drop-item', key, amount, x, z });
    } else if (!this.createGroundDrop(key, amount, x, z)) {
      return;
    }
    this.floatAbovePlayer(`Dropped ${amountText}`, 'gold');
    this.events.onToast?.(`Dropped ${amountText} — a loot bag is on the ground`);
    this.spawnSparks(this.scratchA.set(x, 0.5, z), 0xffd36e, 6);
    if (this.authority !== 'client') {
      this.emitProgress();
      this.emitPartyChanged();
    }
  }

  /** Picks up a nearby loot bag into the shared party backpack. */
  pickupDrop(dropId: string): void {
    if (!this.playing || !this.alive || this.downed) return;
    const id = String(dropId || '').slice(0, 64);
    const drop = this.groundDrops.find((entry) => entry.id === id);
    if (!drop) return;
    const p = this.character.root.position;
    if (Math.hypot(drop.x - p.x, drop.z - p.z) > 2.4) {
      this.floatAbovePlayer('Walk closer to the loot bag', 'info');
      return;
    }
    if (drop.key !== 'coins' && !canAddInventory(this.inventory, drop.key, 1)) {
      this.backpackFullMessage();
      return;
    }
    if (this.authority === 'client') {
      this.events.onPartyAction?.({ kind: 'pickup-drop', dropId: id });
      return;
    }
    const index = this.groundDrops.findIndex((entry) => entry.id === id);
    if (index < 0) return;
    const moved = this.collectDropAt(index);
    if (moved <= 0) return;
    const label = drop.key === 'coins' ? 'GP' : itemLabel(drop.key);
    this.floatAbovePlayer(`+${moved} ${label}`, drop.key === 'coins' ? 'gold' : 'info');
    this.spawnSparks(this.scratchA.set(p.x, 1.0, p.z), 0xffe29a, 8);
    this.emitProgress();
    this.emitPartyChanged();
  }

  private createGroundDrop(key: InventoryKey, requested: number, x: number, z: number): boolean {
    if (this.groundDrops.length >= MAX_GROUND_DROPS) return false;
    const available = Math.floor(this.inventory[key]);
    const amount = Math.min(available, clamp(Math.floor(Number(requested) || 0), 1, 999));
    if (amount <= 0) return false;
    this.inventory[key] -= amount;
    this.dropSeq += 1;
    const id = `${Date.now().toString(36)}-${this.dropSeq.toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    this.groundDrops.push({
      id,
      key,
      amount,
      x: clamp(Number.isFinite(x) ? x : 0, -200, 200),
      z: clamp(Number.isFinite(z) ? z : 0, -200, 200),
    });
    return true;
  }

  /** Moves a bag's contents into the shared inventory. Returns the amount moved. */
  private collectDropAt(index: number): number {
    const drop = this.groundDrops[index];
    if (!drop) return 0;
    let moved = 0;
    if (drop.key === 'coins') {
      moved = Math.min(drop.amount, Math.max(0, 999999 - this.inventory.coins));
      if (moved <= 0) return 0;
      this.inventory.coins += moved;
    } else {
      if (!canAddInventory(this.inventory, drop.key, 1)) return 0;
      const before = this.inventory[drop.key];
      addInventory(this.inventory, drop.key, drop.amount);
      moved = Math.max(0, this.inventory[drop.key] - before);
      if (moved <= 0) return 0;
    }
    drop.amount -= moved;
    if (drop.amount <= 0) this.groundDrops.splice(index, 1);
    return moved;
  }

  private findDropInteraction(position: THREE.Vector3): InteractionTarget | null {
    let best: GroundDrop | null = null;
    let bestDist = Infinity;
    for (const drop of this.groundDrops) {
      const dist = Math.hypot(drop.x - position.x, drop.z - position.z);
      if (dist > 1.55 || dist >= bestDist) continue;
      bestDist = dist;
      best = drop;
    }
    if (!best) return null;
    const label = best.key === 'coins' ? 'GP' : itemLabel(best.key);
    const amountText = best.key === 'coins' ? `${best.amount} GP` : best.amount > 1 ? `${label} ×${best.amount}` : label;
    return {
      kind: 'drop',
      verb: `Pick up ${amountText}`,
      anchor: this.dropAnchor.set(best.x, 0.72, best.z),
      distance: bestDist,
      node: null,
      blocked: null,
      station: null,
      enemy: null,
      boss: null,
      livestock: null,
      dropId: best.id,
    };
  }

  private buryBones(): void {
    if (this.inventory.bones <= 0) return;
    this.inventory.bones -= 1;
    this.buffs.prayer = PRAYER_BUFF_TIME;
    this.grantSkillXp('prayer', BONES_PRAYER_XP);
    const p = this.character.root.position;
    this.spawnSparks(this.scratchA.set(p.x, 0.8, p.z), 0xfff0c0, 8);
    this.floatAbovePlayer(`+${BONES_PRAYER_XP} Prayer XP · +25% damage ${PRAYER_BUFF_TIME}s`, 'xp');
    this.events.onToast?.(`Bones buried: +${BONES_PRAYER_XP} Prayer XP and +25% combat damage for ${PRAYER_BUFF_TIME}s`);
    if (this.authority === 'client') {
      this.events.onPartyAction?.({ kind: 'consume', key: 'bones', amount: 1 });
    } else {
      this.emitPartyChanged();
    }
    this.emitProgress();
  }

  private drinkPotion(kind: 'speedPotion' | 'strengthPotion'): void {
    if (this.inventory[kind] <= 0) return;
    this.inventory[kind] -= 1;
    if (kind === 'speedPotion') {
      this.buffs.speed = POTION_TIME;
      this.floatAbovePlayer('Speed Potion · +35% move 30s', 'xp');
      this.events.onToast?.('Speed Potion: +35% movement speed for 30 seconds');
    } else {
      this.buffs.strength = POTION_TIME;
      this.floatAbovePlayer('Strength Potion · +50% melee 30s', 'xp');
      this.events.onToast?.('Strength Potion: +50% melee damage for 30 seconds');
    }
    const p = this.character.root.position;
    this.spawnSparks(this.scratchA.set(p.x, 1.3, p.z), kind === 'speedPotion' ? 0x7ce8f2 : 0xff8760, 8);
    if (this.authority === 'client') {
      this.events.onPartyAction?.({ kind: 'consume', key: kind, amount: 1 });
    } else {
      this.emitPartyChanged();
    }
    this.emitProgress();
  }

  // ---------------------------------------------------------------------------
  // Mini-quests
  // ---------------------------------------------------------------------------

  private emitQuests(): void {
    this.emitProgress();
  }

  private advanceQuest(metric: 'logs' | 'fish' | 'goblins', amount: number): void {
    if (amount <= 0) return;
    let changed = false;
    for (const def of QUESTS) {
      if (def.metric !== metric) continue;
      if (this.questClaimed[def.id]) continue;
      const before = this.questProgress[def.id] ?? 0;
      if (before >= def.target) continue;
      const next = Math.min(def.target, before + amount);
      this.questProgress[def.id] = next;
      changed = true;
      if (next >= def.target && before < def.target) {
        this.events.onToast?.(`Mini-quest ready: ${def.name} — claim at the Quest Giver in Emberwood`);
        this.floatAbovePlayer(`Quest ready: ${def.name}`, 'xp');
      }
    }
    if (changed) this.emitQuests();
  }

  get questState(): QuestStateView {
    return {
      quests: QUESTS.map((def) => {
        const progress = Math.min(def.target, this.questProgress[def.id] ?? 0);
        return {
          def,
          progress,
          complete: progress >= def.target,
          claimed: Boolean(this.questClaimed[def.id]),
        };
      }),
      shortcutUnlocked: this.shortcutUnlocked,
    };
  }

  claimQuest(questId: string): void {
    if (!this.playing || !this.alive || this.downed) return;
    const def = QUESTS.find((quest) => quest.id === questId);
    if (!def) return;
    const station = STATION_BY_ID.get('quests');
    const pos = this.character.root.position;
    if (!station || Math.hypot(pos.x - station.x, pos.z - station.z) > station.radius + 3.9) {
      this.floatAbovePlayer('Too far from the Quest Giver', 'info');
      this.events.onToast?.('Visit the Quest Giver near the Emberwood plaza south side');
      return;
    }
    if (this.questClaimed[def.id]) {
      this.events.onToast?.('Quest already claimed');
      return;
    }
    const progress = this.questProgress[def.id] ?? 0;
    if (progress < def.target) {
      this.floatAbovePlayer(`Quest ${progress}/${def.target}`, 'info');
      this.events.onToast?.(`${def.name}: ${progress}/${def.target} — ${def.description}`);
      return;
    }
    this.questClaimed[def.id] = true;
    this.inventory.coins = Math.min(999999, this.inventory.coins + def.coins);
    this.grantSkillXp(def.xpSkill, def.xp);
    if (def.unlocks === 'shortcut_gate') {
      this.shortcutUnlocked = true;
      this.world.setShortcutGateOpen(true);
    }
    this.floatAbovePlayer(`+${def.coins} GP · +XP ×${def.xp}`, 'gold');
    this.events.onToast?.(`Quest complete: ${def.name}! +${def.coins} GP, +${def.xp} ${SKILL_LABELS[def.xpSkill]} XP`);
    this.spawnSparks(this.scratchA.set(pos.x, 1.5, pos.z), 0xffd36e, 12);
    if (this.authority === 'client') {
      this.events.onPartyAction?.({ kind: 'coins', amount: def.coins });
    } else {
      this.emitPartyChanged();
    }
    this.emitProgress();
  }

  /** Runs a station recipe near any matching station (village or faction). */
  stationAction(recipeId: string): void {
    if (!this.playing || !this.alive || this.downed) return;
    const recipe = findRecipe(recipeId);
    if (!recipe) return;
    if (recipe.gear && this.upgrades.owned[recipe.gear.slot].includes(recipe.gear.tier)) {
      this.equipGear(recipe.gear.slot, recipe.gear.tier);
      return;
    }
    if (recipe.bow && this.upgrades.ownedBow.includes(recipe.bow)) {
      this.equipBow(recipe.bow);
      return;
    }
    if (recipe.shield && this.upgrades.ownedShield.includes(recipe.shield)) {
      this.equipShield(recipe.shield);
      return;
    }
    if (this.stationBlocked(recipe.station)) {
      const hints: Record<string, string> = {
        anvil: 'Smithing Anvil in the Emberwood Blacksmith Building or Dwarf Outpost',
        furnace: 'Smelting Furnace in the Emberwood Blacksmith Building',
        hearth: 'Stone Cooking Range in the Village Tavern',
        alchemy: 'Alchemy Table in the Village Tavern',
        bank: 'Bank Chest in the Emberwood Bank Building or Dwarf Outpost',
        store: 'General Store in Emberwood Village',
        campfire: 'campfire or the Village Tavern Stone Cooking Range',
        smelter: 'Advanced Smeltery at the Highland Dwarf Outpost (east quarry)',
        quartermaster: 'Dwarf Armorer at the Highland Dwarf Outpost (east quarry)',
        fletching: 'Fletching & Leather Bench at the Sylvan Ranger Camp (west woods)',
        slayer: 'Slayer Master at the Sylvan Ranger Camp (west woods)',
      };
      const message = `Visit the ${hints[recipe.station] ?? 'matching station'}`;
      this.floatAbovePlayer('Too far from the station', 'info');
      this.events.onToast?.(message);
      return;
    }
    if (recipe.gear) {
      const { slot, tier } = recipe.gear;
      const skill = GEAR_SLOT_SKILL[slot];
      if (this.skills[skill].level < GEAR_TIERS[tier].level) {
        const message = `Requires ${SKILL_LABELS[skill]} Lv ${GEAR_TIERS[tier].level}`;
        this.floatAbovePlayer(message, 'info');
        this.events.onToast?.(message);
        return;
      }
    }
    if (recipe.bow && this.skills.combat.level < BOW_INFO[recipe.bow].level) {
      const message = `Requires Combat Lv ${BOW_INFO[recipe.bow].level}`;
      this.floatAbovePlayer(message, 'info');
      this.events.onToast?.(message);
      return;
    }
    if (recipe.shield && this.skills.combat.level < SHIELD_INFO[recipe.shield].level) {
      const message = `Requires Combat Lv ${SHIELD_INFO[recipe.shield].level}`;
      this.floatAbovePlayer(message, 'info');
      this.events.onToast?.(message);
      return;
    }
    const state = recipeState(recipe, this.skills, this.inventory, this.upgrades);
    if (!state.ready && !state.equipped) {
      if (state.owned) {
        if (recipe.bow) this.equipBow(recipe.bow);
        else if (recipe.shield) this.equipShield(recipe.shield);
        else if (recipe.gear) this.equipGear(recipe.gear.slot, recipe.gear.tier);
        return;
      }
      this.floatAbovePlayer(state.reason, 'info');
      if (state.levelLocked) this.events.onToast?.(state.reason);
      return;
    }
    const result = applyStationRecipe(recipe, this.inventory, this.upgrades, this.counters, this.skills, false);
    if (!result.ok) {
      if (result.reason) {
        this.floatAbovePlayer(result.reason, 'info');
        if (result.reason.includes('Backpack')) this.events.onToast?.(result.reason);
      }
      return;
    }
    this.grantSkillXp(recipe.xpSkill ?? 'crafting', recipe.xp);
    if (recipe.gain) for (const key of Object.keys(recipe.gain)) this.upgradeToolFromKey(key);
    this.syncWeaponVisuals();
    if (recipe.gear) {
      const { slot, tier } = recipe.gear;
      if (result.equippedTier === tier) {
        this.floatAbovePlayer(`Forged & equipped ${recipe.name}`, 'xp');
        this.events.onToast?.(`${recipe.name} forged and equipped`);
      } else {
        this.floatAbovePlayer(`Forged ${recipe.name}`, 'xp');
        this.events.onToast?.(`${recipe.name} forged`);
      }
      if (slot === 'sword') this.floatAbovePlayer(`Melee damage ${GEAR_TIERS[tier].swordDamage}`, 'info');
    } else if (recipe.bow) {
      const tier = recipe.bow;
      if (result.equippedBow === tier) {
        this.floatAbovePlayer(`Fletched & equipped ${bowName(tier)}`, 'xp');
        this.events.onToast?.(`${bowName(tier)} fletched and equipped — ranged damage ${BOW_INFO[tier].damage}`);
      } else {
        this.floatAbovePlayer(`Fletched ${bowName(tier)}`, 'xp');
        this.events.onToast?.(`${bowName(tier)} fletched`);
      }
    } else if (recipe.shield) {
      const tier = recipe.shield;
      const info = SHIELD_INFO[tier];
      if (result.equippedShield === tier) {
        this.floatAbovePlayer(`Forged & equipped ${shieldName(tier)}`, 'xp');
        this.events.onToast?.(`${shieldName(tier)} forged and equipped — Guard ${Math.round(info.guardReduction * 100)}% DR`);
      } else {
        this.floatAbovePlayer(`Forged ${shieldName(tier)}`, 'xp');
        this.events.onToast?.(`${shieldName(tier)} forged`);
      }
    } else {
      const gainText = recipe.gain
        ? Object.entries(recipe.gain)
            .map(([key, amount]) => (key === 'coins' ? `+${amount} GP` : `+${amount} ${itemLabel(key as keyof PartyInventory)}`))
            .join(' · ')
        : recipe.name;
      this.floatAbovePlayer(gainText, 'info');
      this.events.onToast?.(`${recipe.actionLabel}: ${recipe.name}`);
    }
    const pos = this.character.root.position;
    this.spawnSparks(this.scratchA.set(pos.x, 1.2, pos.z), 0xffb24a, 6);
    if (this.authority === 'client') {
      this.events.onPartyAction?.({ kind: 'station', recipeId });
    } else {
      this.emitPartyChanged();
    }
    this.emitProgress();
  }

  equipBow(tier: BowKind): void {
    if (!this.playing || !this.alive || this.downed) return;
    const blocked = bowEquipBlocked(tier, this.skills, this.upgrades);
    if (blocked) {
      this.floatAbovePlayer(blocked, 'info');
      this.events.onToast?.(blocked);
      return;
    }
    if (this.upgrades.bow === tier) return;
    this.upgrades.bow = tier;
    this.syncWeaponVisuals();
    if (tier === 'none') {
      this.events.onToast?.('Bow stowed — sword ready');
      this.floatAbovePlayer('Sword ready', 'info');
    } else {
      const info = BOW_INFO[tier];
      this.events.onToast?.(`Equipped ${info.label} — ranged ${info.damage} dmg`);
      this.floatAbovePlayer(`${info.label} · ${info.damage} ranged`, 'info');
    }
    if (this.authority === 'client') {
      this.events.onPartyAction?.({ kind: 'equip-bow', tier });
    } else {
      this.emitPartyChanged();
    }
    this.emitProgress();
  }

  equipShield(tier: ShieldTier): void {
    if (!this.playing || !this.alive || this.downed) return;
    const blocked = shieldEquipBlocked(tier, this.skills, this.upgrades);
    if (blocked) {
      this.floatAbovePlayer(blocked, 'info');
      this.events.onToast?.(blocked);
      return;
    }
    if (this.upgrades.shield === tier) return;
    this.upgrades.shield = tier;
    this.syncWeaponVisuals();
    if (tier === 'none') {
      this.events.onToast?.('Shield removed');
      this.floatAbovePlayer('Shield removed', 'info');
    } else {
      const info = SHIELD_INFO[tier];
      this.events.onToast?.(`Equipped ${info.label} — Guard ${Math.round(info.guardReduction * 100)}% DR, Parry +${info.parryBonus.toFixed(2)}s`);
      this.floatAbovePlayer(`${info.label} · Guard ${Math.round(info.guardReduction * 100)}%`, 'info');
    }
    if (this.authority === 'client') {
      this.events.onPartyAction?.({ kind: 'equip-shield', tier });
    } else {
      this.emitPartyChanged();
    }
    this.emitProgress();
  }

  equipGear(slot: GearSlot, tier: GearTier): void {
    if (!this.playing || !this.alive || this.downed) return;
    const blocked = gearEquipBlocked(slot, tier, this.skills, this.upgrades);
    if (blocked) {
      this.floatAbovePlayer(blocked, 'info');
      this.events.onToast?.(blocked);
      return;
    }
    if (this.upgrades[slot] === tier) return;
    this.upgrades[slot] = tier;
    this.syncWeaponVisuals();
    this.events.onToast?.(`Equipped ${gearName(slot, tier)}`);
    if (slot === 'sword') this.floatAbovePlayer(`Melee damage ${GEAR_TIERS[tier].swordDamage}`, 'info');
    else this.floatAbovePlayer(`Equipped ${gearName(slot, tier)}`, 'info');
    if (this.authority === 'client') {
      this.events.onPartyAction?.({ kind: 'equip', slot, tier });
    } else {
      this.emitPartyChanged();
    }
    this.emitProgress();
  }

  /** Quick heal: eats the strongest meal in the party pack. */
  useRation(): void {
    if (!this.playing || !this.alive || this.downed || this.paused) return;
    if (this.hp >= MAX_HP) {
      this.floatAbovePlayer('Health is full', 'info');
      return;
    }
    const food = bestFood(this.inventory);
    if (!food) {
      this.floatAbovePlayer('No food in the pack', 'info');
      return;
    }
    this.useFood(food);
  }

  useFood(food: FoodKind): void {
    if (!this.playing || !this.alive || this.downed || this.paused) return;
    if (this.inventory[food] <= 0) {
      this.floatAbovePlayer(`No ${FOOD_LABELS[food]}`, 'info');
      return;
    }
    if (this.hp >= MAX_HP) {
      this.floatAbovePlayer('Health is full', 'info');
      return;
    }
    const heal = FOOD_HEAL[food];
    this.inventory[food] -= 1;
    this.hp = Math.min(MAX_HP, this.hp + heal);
    this.sinceDamage = 0;
    this.emitHp();
    this.floatAbovePlayer(`+${heal} HP · ${FOOD_LABELS[food]}`, 'heal');
    if (this.authority === 'client') {
      this.events.onPartyAction?.({ kind: 'use-food', food });
    } else {
      this.emitPartyChanged();
    }
    this.emitProgress();
  }

  private createLocalCharacter(colorIndex: number, appearance: CharacterAppearance): void {
    this.character.dispose();
    this.localColor = colorIndex;
    this.character = new PlayerCharacter(this.scene, PLAYER_THEMES[colorIndex], appearance);
    this.character.setWornGear(this.effectiveWorn());
    this.character.setGuarding(false);
    this.lastBowTier = this.upgrades.bow;
    this.lastShieldTier = this.upgrades.shield;
    this.scene.add(this.character.root);
  }

  private get theme(): HeroTheme {
    return PLAYER_THEMES[this.localColor];
  }

  // ---------------------------------------------------------------------------
  // Remote players
  // ---------------------------------------------------------------------------

  setRemoteState(state: NetPlayerState): void {
    let avatar = this.remotes.get(state.id);
    const now = performance.now() / 1000;
    const remoteWorn = sanitizeWorn(state.worn);

    if (!avatar) {
      const color = ((Math.floor(state.color) % PLAYER_THEMES.length) + PLAYER_THEMES.length) % PLAYER_THEMES.length;
      const character = new PlayerCharacter(this.scene, PLAYER_THEMES[color], sanitizeAppearance(state.appearance));
      character.setWornGear(remoteWorn);
      character.root.position.set(state.x, 0, state.z);
      character.root.rotation.y = state.yaw;
      character.setLocomotion(state.anim === 'run' ? 'run' : 'idle');
      this.scene.add(character.root);
      avatar = {
        id: state.id,
        name: state.name,
        color,
        character,
        x: state.x,
        z: state.z,
        yaw: state.yaw,
        targetX: state.x,
        targetZ: state.z,
        targetYaw: state.yaw,
        attackSeq: state.anim === 'attack' ? -1 : state.attackSeq,
        parrySeq: state.parrySeq,
        stateAnim: state.anim,
        speed: 0,
        netSpeed: 0,
        lastPacketAt: now,
      };
      this.remotes.set(state.id, avatar);
    }

    const elapsed = Math.max(0.02, Math.min(0.6, now - avatar.lastPacketAt));
    const moved = Math.hypot(state.x - avatar.targetX, state.z - avatar.targetZ);
    avatar.netSpeed = clamp(moved / elapsed, 0, 6.2);
    avatar.lastPacketAt = now;
    avatar.name = state.name;
    avatar.character.setAppearance(sanitizeAppearance(state.appearance));
    avatar.character.setWornGear(remoteWorn);
    avatar.targetX = state.x;
    avatar.targetZ = state.z;
    avatar.targetYaw = state.yaw;
    const wasParry = avatar.stateAnim === 'parry';
    avatar.stateAnim = state.anim;

    if (state.attackSeq > avatar.attackSeq) {
      avatar.attackSeq = state.attackSeq;
      avatar.character.attack(true);
    }
    if (state.parrySeq > avatar.parrySeq) {
      avatar.parrySeq = state.parrySeq;
      if (!wasParry || state.anim === 'parry') {
        this.spawnParryBurst(state.x, state.z);
        this.floatAt('PARRY', this.scratchB.set(state.x, 2.45, state.z), 'parry');
      }
    }
  }

  removeRemote(id: string): void {
    const avatar = this.remotes.get(id);
    if (!avatar) return;
    avatar.character.dispose();
    this.remotes.delete(id);
    this.chatBubbles.delete(id);
    this.events.onChatAnchor?.(id, 0, 0, false);
    this.events.onRemoteRemoved?.(id);
  }

  clearRemotes(): void {
    for (const id of Array.from(this.remotes.keys())) this.removeRemote(id);
  }

  private updateRemotes(dt: number): void {
    const positionK = 1 - Math.exp(-12 * dt);
    for (const avatar of this.remotes.values()) {
      avatar.x += (avatar.targetX - avatar.x) * positionK;
      avatar.z += (avatar.targetZ - avatar.z) * positionK;
      avatar.yaw = dampAngle(avatar.yaw, avatar.targetYaw, 13, dt);

      const running = avatar.stateAnim === 'run';
      const moving = Math.hypot(avatar.targetX - avatar.x, avatar.targetZ - avatar.z) > 0.03;
      let targetSpeed = 0;
      if (running) targetSpeed = avatar.netSpeed > 1.2 && moving ? Math.min(RUN_SPEED, avatar.netSpeed) : moving ? 3.2 : 0;
      else if (avatar.stateAnim === 'attack') targetSpeed = avatar.netSpeed > 0.8 && moving ? Math.min(2.4, avatar.netSpeed) : 0;
      avatar.speed = damp(avatar.speed, targetSpeed, 9, dt);

      const wantsRun = running && (moving || avatar.speed > 0.6);
      avatar.character.setLocomotion(wantsRun ? 'run' : 'idle');
      avatar.character.setGuarding(avatar.stateAnim === 'block' || avatar.stateAnim === 'parry');
      avatar.character.root.position.set(avatar.x, 0, avatar.z);
      avatar.character.root.rotation.y = avatar.yaw;
      avatar.character.update(dt, avatar.speed, RUN_SPEED);
    }
  }

  // ---------------------------------------------------------------------------
  // Local state for the network
  // ---------------------------------------------------------------------------

  getLocalState(): NetPlayerState {
    const guarding = this.guardHeld && this.blockCooldown <= 0 && !this.downed;
    const parryReady = this.blockPressClock >= 0 && this.blockPressClock <= this.parryWindow();
    const anim: AnimState = this.character.isAttacking
      ? 'attack'
      : parryReady
        ? 'parry'
        : guarding
          ? 'block'
          : this.character.locomotion;
    return {
      id: '',
      name: this.localProfile.name,
      color: this.localColor,
      appearance: { ...this.localProfile.appearance },
      worn: { ...this.worn },
      x: this.character.root.position.x,
      z: this.character.root.position.z,
      yaw: this.facing,
      anim,
      attackSeq: this.attackSeq,
      parrySeq: this.parrySeq,
    };
  }

  private emitLocalState(): void {
    this.events.onLocalState?.(this.getLocalState());
  }

  // ---------------------------------------------------------------------------
  // Frame loop
  // ---------------------------------------------------------------------------

  private frame(millis: number): void {
    // Measures the real JS work for this frame: update logic plus render submit.
    const frameStart = performance.now();
    const now = millis / 1000;
    let dt = this.lastMillis === 0 ? 0.016 : now - this.lastMillis;
    this.lastMillis = now;
    dt = clamp(dt, 0.001, 0.05);
    this.elapsed += dt;

    this.input.update();

    if (this.playing && !this.paused) {
      this.updatePlaying(dt);
    } else {
      this.input.consumeAttack();
      this.input.consumeInteract();
      this.input.consumeTap();
      this.input.consumeRation();
      this.input.consumeBlockPress();
      this.input.consumeHome();
      this.input.consumeOrbit();
      this.input.consumeZoom();
      this.currentTarget = null;
      this.character.setLocomotion('idle');
      this.character.update(dt, 0, RUN_SPEED);
      if (this.playing && this.paused) {
        this.pendingHit = false;
        this.attackMode = 'none';
      }
      if (!this.playing) {
        this.character.root.position.set(SPAWN_POINTS[0].x, 0, SPAWN_POINTS[0].z);
        // Creator preview faces the camera by default. It only turns when the
        // player drags the turntable, so it never drifts into a back view.
        this.character.root.rotation.y = this.previewSpin;
      }
    }

    const worldPlayerPos = this.character.root.position;
    const bossTargets = this.bossTargetScratch;
    bossTargets.length = 0;
    let targetCount = 0;
    if (this.playing && this.alive && !this.downed && !this.paused) {
      const slot = this.bossTargetPool[targetCount++];
      slot.x = worldPlayerPos.x;
      slot.z = worldPlayerPos.z;
      bossTargets.push(slot);
    }
    if (this.playing) {
      for (const avatar of this.remotes.values()) {
        if (targetCount >= this.bossTargetPool.length) break;
        const slot = this.bossTargetPool[targetCount++];
        slot.x = avatar.x;
        slot.z = avatar.z;
        bossTargets.push(slot);
      }
    }
    this.world.update(dt, this.elapsed, {
      playerPos: worldPlayerPos,
      playerAlive: this.playing && this.alive && !this.paused,
      onEnemyStrike: this.handleEnemyStrike,
      onBossImpact: this.handleBossImpactEvent,
      bossTargets,
      hostBoss: this.authority !== 'client',
    });
    this.updateRemotes(dt);
    this.updateSparks(dt);
    this.groundLoot.update(this.elapsed, this.playing ? this.groundDrops : []);
    this.updateCombatFx(dt);
    this.updateCamera(dt);
    this.updateSun();
    this.syncPreviewScene();
    this.updatePromptAndTags();
    this.updateBossBar();

    this.sceneRenderer.render(dt);
    this.perfFrameMsTotal += performance.now() - frameStart;
    this.perfFrameMsCount += 1;

    // Debug readout: sample FPS, frame time, draw calls and triangles at 4 Hz.
    const perfNow = millis / 1000;
    if (this.perfFpsClock === 0) this.perfFpsClock = perfNow;
    this.perfFpsFrames += 1;
    const perfElapsed = perfNow - this.perfFpsClock;
    if (perfElapsed >= 0.25) {
      const fps = this.perfFpsFrames / perfElapsed;
      const frameMs = this.perfFrameMsCount > 0 ? this.perfFrameMsTotal / this.perfFrameMsCount : 0;
      this.perfFpsFrames = 0;
      this.perfFpsClock = perfNow;
      this.perfFrameMsTotal = 0;
      this.perfFrameMsCount = 0;
      const info = this.renderer.info.render;
      this.events.onPerf?.(fps, frameMs, info.calls, info.triangles, this.playing);
    }
  }

  /** The adaptive resolution guard was removed; kept for QA compatibility. */
  get fpsGuardEngaged(): boolean {
    return false;
  }

  get simulationTicks(): number {
    return this.world.simTicks;
  }

  private updateSun(): void {
    this.sceneRenderer.updateSun(this.character.root.position);
  }

  /** Fixed 10Hz status-effect tick: buffs, invulnerability and regeneration. */
  private runStatusTicks(dt: number): void {
    const steps = this.statusClock.advance(dt);
    for (let i = 0; i < steps; i++) this.stepStatus(0.1);
  }

  private stepStatus(step: number): void {
    if (this.invuln > 0) this.invuln = Math.max(0, this.invuln - step);
    this.sinceDamage += step;
    if (this.sinceDamage > 5 && this.hp < MAX_HP) {
      this.hp = Math.min(MAX_HP, this.hp + 8 * step);
      this.emitHp();
    }
    const hadBuff = this.buffs.prayer > 0 || this.buffs.strength > 0 || this.buffs.speed > 0;
    if (this.buffs.prayer > 0) this.buffs.prayer = Math.max(0, this.buffs.prayer - step);
    if (this.buffs.strength > 0) this.buffs.strength = Math.max(0, this.buffs.strength - step);
    if (this.buffs.speed > 0) this.buffs.speed = Math.max(0, this.buffs.speed - step);
    this.buffEmitTimer -= step;
    if (this.buffEmitTimer <= 0 && (hadBuff || this.buffs.prayer > 0 || this.buffs.strength > 0 || this.buffs.speed > 0)) {
      this.buffEmitTimer = 0.5;
      this.emitProgress();
    }
  }

  private updatePlaying(dt: number): void {
    this.runStatusTicks(dt);
    // Camera inputs.
    const orbit = this.input.consumeOrbit();
    this.cameraYaw -= orbit.dx * 0.0055;
    this.cameraPitch = clamp(this.cameraPitch + orbit.dy * 0.004, 0.42, 1.16);
    const keyOrbit = this.input.getKeyOrbit();
    if (keyOrbit !== 0) this.cameraYaw += keyOrbit * dt * 2.1;
    const wheel = this.input.consumeZoom();
    if (wheel !== 0) this.zoomTarget = clamp(this.zoomTarget + wheel * 0.011, 9.2, 18.4);
    this.cameraZoom = damp(this.cameraZoom, this.zoomTarget, 9, dt);
    const look = this.input.getLook();
    this.cameraYaw -= look.x * dt * 2.5;
    this.cameraPitch = clamp(this.cameraPitch + look.y * dt * 1.45, 0.42, 1.16);

    const attackPressed = this.input.consumeAttack();
    const interactPressed = this.input.consumeInteract();
    if (this.input.consumeRation()) this.useRation();
    const position = this.character.root.position;
    const blockPressed = this.input.consumeBlockPress();
    if (this.input.consumeHome()) this.startHomeTeleport();

    if (this.downed) {
      this.guardHeld = false;
      this.blockPressClock = -1;
      this.blockCooldown = 0;
      this.character.setGuarding(false);
      this.emitGuard();
      this.currentTarget = null;
      this.character.setLocomotion('idle');
      this.character.root.position.set(position.x, 0, position.z);
      this.character.root.rotation.y = this.facing;
      this.character.update(dt, 0, RUN_SPEED);
      this.respawnTimer -= dt;
      if (this.respawnTimer <= 0) this.respawnPlayer();
      this.tickStateSending(dt);
      return;
    }

    this.updateGuardState(dt, blockPressed);

    const move = this.input.getMovement();
    if (this.homeChannel > 0) {
      if (move.active || this.guardHeld || attackPressed || interactPressed || blockPressed) {
        this.interruptHomeChannel();
      } else {
        this.homeChannel -= dt;
        this.emitHome();
        if (this.homeChannel <= 0) this.completeHomeTeleport();
        this.character.setLocomotion('idle');
        this.character.root.position.set(position.x, 0, position.z);
        this.character.root.rotation.y = this.facing;
        this.character.update(dt, 0, RUN_SPEED);
        this.updateLocation(false);
        this.tickStateSending(dt);
        return;
      }
    }
    if (this.homeCooldown > 0) {
      this.homeCooldown = Math.max(0, this.homeCooldown - dt);
      this.emitHome();
    }

    const guarding = this.guardHeld && this.blockCooldown <= 0;
    // Movement always runs. Upper-body actions only apply a speed multiplier.
    const actionMoveFactor = this.actionMoveFactor();
    if (move.active) {
      const yaw = this.cameraYaw;
      const forwardX = -Math.sin(yaw);
      const forwardZ = -Math.cos(yaw);
      const rightX = Math.cos(yaw);
      const rightZ = -Math.sin(yaw);
      let dx = rightX * move.x + forwardX * move.y;
      let dz = rightZ * move.x + forwardZ * move.y;
      const length = Math.hypot(dx, dz);
      if (length > 0.001) {
        dx /= length;
        dz /= length;
        const speedBuff = this.buffs.speed > 0 ? SPEED_POTION_MULT : 1;
        const moveSpeed = RUN_SPEED * clamp(move.magnitude, 0, 1) * actionMoveFactor * speedBuff;
        if (!this.character.isAttacking) {
          this.facing = dampAngle(this.facing, Math.atan2(dx, dz), 15, dt);
        }
        this.world.resolveMovement(position, dx * moveSpeed * dt, dz * moveSpeed * dt, PLAYER_RADIUS);
      }
    }

    // Keep the hero out of living enemies and bosses.
    const validX = position.x;
    const validZ = position.z;
    for (const enemy of this.world.enemies) {
      if (!enemy.alive || !enemy.root.visible) continue;
      const dx = position.x - enemy.root.position.x;
      const dz = position.z - enemy.root.position.z;
      const minDist = PLAYER_RADIUS + 0.52;
      const distSq = dx * dx + dz * dz;
      if (distSq < minDist * minDist) {
        const dist = Math.sqrt(distSq) || 0.001;
        position.x = enemy.root.position.x + (dx / dist) * minDist;
        position.z = enemy.root.position.z + (dz / dist) * minDist;
      }
    }
    for (const boss of this.world.bosses) {
      if (!boss.alive || !boss.root.visible) continue;
      const dx = position.x - boss.root.position.x;
      const dz = position.z - boss.root.position.z;
      const minDist = PLAYER_RADIUS + boss.bodyRadius + 0.05;
      const distSq = dx * dx + dz * dz;
      if (distSq < minDist * minDist) {
        const dist = Math.sqrt(distSq) || 0.001;
        position.x = boss.root.position.x + (dx / dist) * minDist;
        position.z = boss.root.position.z + (dz / dist) * minDist;
      }
    }
    if (!this.world.canWalk(position.x, position.z)) {
      position.x = validX;
      position.z = validZ;
    }
    this.world.resolveMovement(position, 0, 0, PLAYER_RADIUS);

    this.refreshInteractionTarget(position);
    // Tapping a station in the world opens it only when the hero is next to it.
    const tap = this.input.consumeTap();
    let tappedStation = false;
    if (tap && this.currentTarget && this.currentTarget.kind === 'station') {
      const screen = this.project(this.currentTarget.anchor);
      if (screen.visible && Math.hypot(tap.x - screen.x, tap.y - screen.y) <= 130) {
        this.useInteraction(this.currentTarget);
        tappedStation = true;
      }
    }
    if (interactPressed && this.currentTarget) this.useInteraction(this.currentTarget);
    if (attackPressed && !guarding && !tappedStation) this.startCombatAttack(null, null);

    const speedBuffNow = this.buffs.speed > 0 ? SPEED_POTION_MULT : 1;
    const actualSpeed = move.active ? RUN_SPEED * clamp(move.magnitude, 0, 1) * actionMoveFactor * speedBuffNow : 0;
    this.character.root.position.set(position.x, 0, position.z);
    this.character.root.rotation.y = this.facing;
    this.character.setLocomotion(move.active ? 'run' : 'idle');
    this.character.update(dt, actualSpeed, RUN_SPEED);

    if (this.pendingHit && this.character.attackClock >= this.character.hitTime) {
      this.pendingHit = false;
      this.applySwordHit();
    }
    if (this.pendingRanged && this.character.attackClock >= this.character.hitTime) {
      this.fireArrow();
    }


    // Skill Guild Yard gate opens near the gate for Woodcutting or Mining Lv 15+.
    const guildEligible = this.skills.woodcutting.level >= 15 || this.skills.mining.level >= 15;
    const guildDist = Math.hypot(position.x - GUILD_YARD.gateX, position.z - GUILD_YARD.gateZ);
    this.world.setGuildGateOpen(guildEligible && guildDist < 5.4);

    this.updateLocation(false);
    this.tickStateSending(dt);
  }

  /** Lower-body speed multiplier while an upper-body action is active. */
  private actionMoveFactor(): number {
    if (this.character.actionState === ACTION_STATE.BLOCKING) return GUARD_MOVE_FACTOR;
    if (this.character.actionState === ACTION_STATE.ATTACKING) return ATTACK_MOVE_FACTOR;
    if (this.character.actionState === ACTION_STATE.INTERACTING) return INTERACT_MOVE_FACTOR;
    return 1;
  }

  /** Recomputes the nearest interaction target for the hero's current position. */
  private refreshInteractionTarget(position = this.character.root.position): InteractionTarget | null {
    let target = this.world.findInteraction(position, this.skills, this.upgrades);
    const nearbyDrop = this.findDropInteraction(position);
    if (nearbyDrop && (!target || nearbyDrop.distance <= target.distance + 0.5)) target = nearbyDrop;
    this.currentTarget = target;
    return target;
  }

  private interruptHomeChannel(): void {
    this.homeChannel = 0;
    this.events.onToast?.('Home Teleport interrupted');
    this.floatAbovePlayer('Teleport cancelled', 'info');
    this.emitHome(true);
  }

  // Immediate touch-button handlers: called synchronously from pointerdown.
  // They do not depend on the frame loop, so running never delays them.
  private handleAttackPressedImmediate(): void {
    if (!this.playing || this.paused || this.downed || !this.alive) return;
    if (this.homeChannel > 0) this.interruptHomeChannel();
    const guarding = this.guardHeld && this.blockCooldown <= 0;
    if (guarding || this.character.isAttacking) return;
    this.startCombatAttack(null, null);
  }

  private handleInteractPressedImmediate(): void {
    if (!this.playing || this.paused || this.downed || !this.alive || this.character.isAttacking) return;
    if (this.homeChannel > 0) this.interruptHomeChannel();
    const target = this.refreshInteractionTarget();
    if (target) this.useInteraction(target);
  }

  private handleRationPressedImmediate(): void {
    if (!this.playing || this.paused) return;
    this.useRation();
  }

  private handleBlockPressedImmediate(): void {
    if (!this.playing || this.paused || this.downed || !this.alive) return;
    this.updateGuardState(0, true);
  }

  private tickStateSending(dt: number): void {
    if (this.alive && !this.downed) {
      const safePos = this.character.root.position;
      if (!this.isWilderness(safePos.x, safePos.z)) {
        this.lastSafePos.x = safePos.x;
        this.lastSafePos.z = safePos.z;
        this.lastSafePos.yaw = this.facing;
      }
    }
    this.sendTimer -= dt;
    if (this.forceSend || this.sendTimer <= 0) {
      this.forceSend = false;
      this.sendTimer = SEND_INTERVAL;
      this.emitLocalState();
    }
    // Host and solo keep the shared world in sync (resources, bosses, upgrades).
    if (this.authority !== 'client') {
      this.partySyncTimer -= dt;
      if (this.partySyncTimer <= 0) {
        this.partySyncTimer = PARTY_SEND_INTERVAL;
        this.emitPartyChanged();
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Actions: stations, gathering, attacks, boss and damage handling
  // ---------------------------------------------------------------------------

  private useInteraction(target: InteractionTarget): void {
    if (this.character.isAttacking || !this.alive || this.downed) return;
    if (target.kind === 'station') {
      if (target.station === 'altar') {
        this.prayAtAltar();
        return;
      }
      if (target.station === 'guild_gate') {
        const eligible = this.skills.woodcutting.level >= 15 || this.skills.mining.level >= 15;
        if (eligible) {
          this.world.setGuildGateOpen(true);
          this.floatAbovePlayer('Skill Guild gate opens', 'info');
          this.events.onToast?.('Welcome to the Skill Guild Yard — dense yew trees and mithril veins');
        } else {
          this.floatAbovePlayer('Requires Woodcutting Lv 15 or Mining Lv 15', 'info');
          this.events.onToast?.('Skill Guild Gate: reach Woodcutting Lv 15 or Mining Lv 15 to enter');
        }
        return;
      }
      if (target.station === 'shortcut_gate') {
        if (!this.shortcutUnlocked) {
          this.floatAbovePlayer('Locked: complete Goblin Menace', 'info');
          this.events.onToast?.('Quest Shortcut Gate is locked. Complete the Goblin Menace mini-quest at the Quest Giver.');
          return;
        }
        this.teleportThroughShortcut();
        return;
      }
      this.events.onOpenStation?.(target.station);
      return;
    }
    if (target.kind === 'drop') {
      this.pickupDrop(target.dropId);
      return;
    }
    if (target.kind === 'livestock') {
      this.startCombatAttack(null, null, target.livestock);
      return;
    }
    if (target.kind === 'enemy') {
      this.startCombatAttack(target.enemy, target.boss, null);
      return;
    }
    if (target.blocked) {
      this.floatAbovePlayer(target.blocked, 'info');
      this.events.onToast?.(target.blocked);
      return;
    }
    if (target.node) this.gatherNode(target.node);
  }

  /** Praying at the old stone altar restores stamina and refreshes the Prayer damage buff. */
  private prayAtAltar(): void {
    const altar = STATIONS.find((station) => station.id === 'altar');
    this.buffs.prayer = Math.max(this.buffs.prayer, 60);
    this.buffs.speed = Math.max(this.buffs.speed, 20);
    this.sinceDamage = 0;
    this.floatAbovePlayer('Prayer restored', 'heal');
    this.floatAbovePlayer('Stamina refreshed', 'info');
    if (altar) {
      this.floatAt('+25% damage · 60s', this.scratchB.set(altar.x, 2.6, altar.z), 'gold');
      this.spawnSparks(this.scratchA.set(altar.x, 2.0, altar.z), 0xffe29a, 14);
      this.spawnSparks(this.scratchA.set(altar.x, 2.0, altar.z), 0x9fe8ff, 10);
    }
    this.events.onToast?.('Prayer Altar: Prayer buff refreshed (+25% damage for 60s) and stamina restored');
    this.emitProgress();
  }

  private gatherNode(node: ResourceNode): void {
    if (this.character.isAttacking || node.depleted) return;
    const domain: 'tree' | 'ore' | 'fish' = node.kind === 'rock' ? 'ore' : node.kind === 'fish' ? 'fish' : 'tree';
    const tier = domain === 'fish' ? node.fishKind : node.kind === 'rock' ? node.oreTier : node.treeKind;
    if (tier === 'none') return;
    const check = harvestCheck(domain, tier, this.skills, this.upgrades);
    if (check.blocked) {
      this.floatAbovePlayer(check.blocked, 'info');
      this.events.onToast?.(check.blocked);
      return;
    }
    const neededKey = this.nodeItemKey(node);
    if (!canAddInventory(this.inventory, neededKey, 1)) {
      this.backpackFullMessage();
      return;
    }
    const result = this.world.harvest(node, performance.now());
    if (!result) return;
    this.events.onSfx?.(result.resource === 'wood' ? 'chop' : result.resource === 'ore' ? 'pick' : 'splash');
    this.beginSwing('gather', false, null, null);
    addInventory(this.inventory, result.key, result.amount);
    if (result.resource === 'wood') this.counters.logs += result.amount;
    else if (result.resource === 'ore') this.counters.ores += result.amount;
    else this.counters.fish += result.amount;
    if (result.resource === 'wood') this.advanceQuest('logs', result.amount);
    else if (result.resource === 'fish') this.advanceQuest('fish', result.amount);
    const short = itemDef(result.key).short;
    this.floatAbovePlayer(`+${short} ×${result.amount}`, result.resource === 'fish' ? 'gold' : result.resource);
    const skill: SkillName = result.resource === 'wood' ? 'woodcutting' : result.resource === 'ore' ? 'mining' : 'fishing';
    this.grantSkillXp(skill, result.xp);
    this.spawnSparks(
      this.scratchA.set(node.x, 1.15, node.z),
      WEAPON_COLORS[result.tier] ?? 0xf2b14a,
      5,
    );
    if (this.authority === 'client') {
      this.events.onPartyAction?.({ kind: 'gather', nodeId: node.id });
    } else {
      this.emitPartyChanged();
    }
    this.emitProgress();
  }

  private nearestWildernessRemote(maxDist: number): { avatar: RemoteAvatar; dist: number } | null {
    const position = this.character.root.position;
    if (!this.isWilderness(position.x, position.z)) return null;
    let best: { avatar: RemoteAvatar; dist: number } | null = null;
    for (const avatar of this.remotes.values()) {
      if (!this.isWilderness(avatar.x, avatar.z)) continue;
      const dist = Math.hypot(avatar.x - position.x, avatar.z - position.z);
      if (dist <= maxDist && (!best || dist < best.dist)) best = { avatar, dist };
    }
    return best;
  }

  /** Clears the melee/ranged lock-on indicators. */
  private clearLock(): void {
    this.lockEnemy = null;
    this.lockBossId = null;
    this.lockLivestock = null;
    this.lockRemoteId = null;
    this.targetRingClock = 0;
    this.targetRing.visible = false;
  }

  private setLock(enemy: Enemy | null, bossId: BossId | null, livestock: LivestockAnimal | null, remoteId: string | null): void {
    this.lockEnemy = enemy;
    this.lockBossId = bossId;
    this.lockLivestock = livestock;
    this.lockRemoteId = remoteId;
    this.targetRingClock = enemy || bossId || livestock || remoteId ? 1.5 : 0;
  }

  private startCombatAttack(preferredEnemy: Enemy | null, preferredBoss: Boss | null, preferredLivestock: LivestockAnimal | null = null): void {
    if (this.character.isAttacking || !this.alive || this.downed) return;
    if (this.upgrades.bow !== 'none') {
      this.startRangedAttack(this.upgrades.bow, preferredEnemy, preferredBoss, preferredLivestock);
      return;
    }
    const position = this.character.root.position;
    // Untargeted swings only auto-aim at things inside the forward 90° cone.
    const coneFx = Math.sin(this.facing);
    const coneFz = Math.cos(this.facing);
    const inFrontCone = (x: number, z: number): boolean => {
      const dx = x - position.x;
      const dz = z - position.z;
      const dist = Math.hypot(dx, dz);
      if (dist <= 0.45) return true;
      return (dx * coneFx + dz * coneFz) / dist >= Math.SQRT1_2;
    };
    let enemy: Enemy | null = null;
    if (preferredEnemy && preferredEnemy.alive) {
      const d = Math.hypot(preferredEnemy.root.position.x - position.x, preferredEnemy.root.position.z - position.z);
      if (d <= 4.2) enemy = preferredEnemy;
    }
    if (!enemy) {
      let bestDist = 3.4;
      for (const candidate of this.world.enemies) {
        if (!candidate.alive) continue;
        const dist = Math.hypot(candidate.root.position.x - position.x, candidate.root.position.z - position.z);
        if (dist <= bestDist && inFrontCone(candidate.root.position.x, candidate.root.position.z)) {
          enemy = candidate;
          bestDist = dist;
        }
      }
    }
    let boss: Boss | null = null;
    if (preferredBoss && preferredBoss.alive) {
      const d = Math.hypot(preferredBoss.root.position.x - position.x, preferredBoss.root.position.z - position.z);
      if (d <= 4.7 + preferredBoss.bodyRadius + 0.5) boss = preferredBoss;
    }
    if (!boss) {
      let bestGap = 4.9;
      for (const candidate of this.world.bosses) {
        if (!candidate.alive || !candidate.root.visible) continue;
        const gap = Math.hypot(candidate.root.position.x - position.x, candidate.root.position.z - position.z) - candidate.bodyRadius;
        if (gap <= bestGap && inFrontCone(candidate.root.position.x, candidate.root.position.z)) {
          boss = candidate;
          bestGap = gap;
        }
      }
    }
    let livestock: LivestockAnimal | null = null;
    if (preferredLivestock && preferredLivestock.alive) {
      const d = Math.hypot(preferredLivestock.x - position.x, preferredLivestock.z - position.z);
      if (d <= 4.4) livestock = preferredLivestock;
    }
    if (!livestock) {
      let bestDist = 3.4;
      for (const candidate of this.world.herd.animals) {
        if (!candidate.alive) continue;
        const dist = Math.hypot(candidate.x - position.x, candidate.z - position.z);
        if (dist <= bestDist && inFrontCone(candidate.x, candidate.z)) {
          livestock = candidate;
          bestDist = dist;
        }
      }
    }
    if (enemy && livestock) {
      const enemyGap = Math.hypot(enemy.root.position.x - position.x, enemy.root.position.z - position.z);
      const animalGap = Math.hypot(livestock.x - position.x, livestock.z - position.z);
      if (animalGap < enemyGap) enemy = null;
      else livestock = null;
    }
    if (boss && (enemy || livestock)) {
      const bossGap = Math.hypot(boss.root.position.x - position.x, boss.root.position.z - position.z) - boss.bodyRadius;
      const otherGap = enemy
        ? Math.hypot(enemy.root.position.x - position.x, enemy.root.position.z - position.z)
        : livestock
          ? Math.hypot(livestock.x - position.x, livestock.z - position.z)
          : Infinity;
      if (bossGap < otherGap) {
        enemy = null;
        livestock = null;
      } else boss = null;
    }
    let aimedRemoteId: string | null = null;
    const remoteRaw = this.nearestWildernessRemote(3.4);
    const pvpCandidate = remoteRaw && inFrontCone(remoteRaw.avatar.x, remoteRaw.avatar.z) ? remoteRaw : null;
    if (pvpCandidate) {
      let npcGap = Infinity;
      if (enemy) npcGap = Math.min(npcGap, Math.hypot(enemy.root.position.x - position.x, enemy.root.position.z - position.z));
      if (boss) npcGap = Math.min(npcGap, Math.hypot(boss.root.position.x - position.x, boss.root.position.z - position.z) - boss.bodyRadius);
      if (livestock) npcGap = Math.min(npcGap, Math.hypot(livestock.x - position.x, livestock.z - position.z));
      if ((!enemy && !boss && !livestock) || pvpCandidate.dist <= npcGap + 0.2) {
        enemy = null;
        boss = null;
        livestock = null;
        aimedRemoteId = pvpCandidate.avatar.id;
      }
    }
    let aimX = 0;
    let aimZ = 0;
    let hasAim = false;
    if (enemy) {
      aimX = enemy.root.position.x;
      aimZ = enemy.root.position.z;
      hasAim = true;
    } else if (boss) {
      aimX = boss.root.position.x;
      aimZ = boss.root.position.z;
      hasAim = true;
    } else if (livestock) {
      aimX = livestock.x;
      aimZ = livestock.z;
      hasAim = true;
    } else if (aimedRemoteId) {
      const avatar = this.remotes.get(aimedRemoteId);
      if (avatar) {
        aimX = avatar.x;
        aimZ = avatar.z;
        hasAim = true;
      }
    }
    if (hasAim) {
      this.facing = Math.atan2(aimX - position.x, aimZ - position.z);
      this.character.root.rotation.y = this.facing;
    }
    this.aimedRemoteId = aimedRemoteId;
    this.aimedLivestock = livestock;
    this.setLock(enemy, boss ? boss.def.id : null, livestock, aimedRemoteId);
    this.beginSwing('combat', true, enemy, boss);
    this.events.onSfx?.('swing');
  }

  /**
   * Fires one arrow. Auto-aims the nearest living enemy/boss/livestock within
   * 22 units in front of the hero; with no target the arrow still flies forward.
   */
  private startRangedAttack(
    bow: BowKind,
    preferredEnemy: Enemy | null,
    preferredBoss: Boss | null,
    preferredLivestock: LivestockAnimal | null = null,
  ): void {
    if (this.inventory.arrows <= 0) {
      this.floatAbovePlayer('No Arrows', 'info');
      this.events.onToast?.('No Arrows — fletch arrows with Logs and Feathers at the Ranger Bench');
      return;
    }
    const position = this.character.root.position;
    const range = BOW_INFO[bow].range > 0 ? Math.max(BOW_INFO[bow].range, 22) : 22;
    const fx = Math.sin(this.facing);
    const fz = Math.cos(this.facing);
    let bestEnemy: Enemy | null = null;
    let bestBoss: Boss | null = null;
    let bestLivestock: LivestockAnimal | null = null;
    let bestRemote: RemoteAvatar | null = null;
    let bestDist = Infinity;

    const evaluate = (
      dist: number,
      tx: number,
      tz: number,
      gap: number,
      accept: () => void,
      preferred: boolean,
    ): void => {
      if (dist > range + gap || dist < 0.001) return;
      const dot = ((tx - position.x) * fx + (tz - position.z) * fz) / dist;
      if (!preferred && dot < 0.12 && dist > 2.4) return;
      const score = dist - (preferred ? 3 : 0) - Math.max(0, dot) * 1.5;
      if (score < bestDist) {
        bestDist = score;
        accept();
      }
    };

    for (const enemy of this.world.enemies) {
      if (!enemy.alive || !enemy.root.visible) continue;
      const tx = enemy.root.position.x;
      const tz = enemy.root.position.z;
      evaluate(
        Math.hypot(tx - position.x, tz - position.z),
        tx,
        tz,
        0.8,
        () => {
          bestEnemy = enemy;
          bestBoss = null;
          bestLivestock = null;
          bestRemote = null;
        },
        enemy === preferredEnemy,
      );
    }
    for (const boss of this.world.bosses) {
      if (!boss.alive || !boss.root.visible) continue;
      const tx = boss.root.position.x;
      const tz = boss.root.position.z;
      evaluate(
        Math.hypot(tx - position.x, tz - position.z) - boss.bodyRadius * 0.6,
        tx,
        tz,
        1.2,
        () => {
          bestEnemy = null;
          bestBoss = boss;
          bestLivestock = null;
          bestRemote = null;
        },
        boss === preferredBoss,
      );
    }
    for (const animal of this.world.herd.animals) {
      if (!animal.alive) continue;
      const tx = animal.x;
      const tz = animal.z;
      evaluate(
        Math.hypot(tx - position.x, tz - position.z),
        tx,
        tz,
        0.8,
        () => {
          bestEnemy = null;
          bestBoss = null;
          bestLivestock = animal;
          bestRemote = null;
        },
        animal === preferredLivestock,
      );
    }
    const pvpCandidate = this.nearestWildernessRemote(range + 0.8);
    if (pvpCandidate) {
      const avatar = pvpCandidate.avatar;
      evaluate(
        pvpCandidate.dist,
        avatar.x,
        avatar.z,
        0.6,
        () => {
          bestEnemy = null;
          bestBoss = null;
          bestLivestock = null;
          bestRemote = avatar;
        },
        false,
      );
    }

    let aimX = 0;
    let aimZ = 0;
    let hasAim = false;
    if (bestEnemy) {
      aimX = (bestEnemy as Enemy).root.position.x;
      aimZ = (bestEnemy as Enemy).root.position.z;
      hasAim = true;
    } else if (bestBoss) {
      aimX = (bestBoss as Boss).root.position.x;
      aimZ = (bestBoss as Boss).root.position.z;
      hasAim = true;
    } else if (bestLivestock) {
      aimX = (bestLivestock as LivestockAnimal).x;
      aimZ = (bestLivestock as LivestockAnimal).z;
      hasAim = true;
    } else if (bestRemote) {
      aimX = (bestRemote as RemoteAvatar).x;
      aimZ = (bestRemote as RemoteAvatar).z;
      hasAim = true;
    }
    if (hasAim) {
      this.facing = Math.atan2(aimX - position.x, aimZ - position.z);
      this.character.root.rotation.y = this.facing;
    }
    this.pendingRanged = {
      enemy: bestEnemy,
      bossId: bestBoss ? (bestBoss as Boss).def.id : null,
      remoteId: bestRemote ? (bestRemote as RemoteAvatar).id : null,
      livestock: bestLivestock,
    };
    this.setLock(bestEnemy, bestBoss ? (bestBoss as Boss).def.id : null, bestLivestock, bestRemote ? (bestRemote as RemoteAvatar).id : null);
    this.aimedRemoteId = null;
    this.beginSwing('ranged', false, null, null);
  }

  private beginSwing(mode: 'combat' | 'ranged' | 'gather', withTrail: boolean, aimedEnemy: Enemy | null, aimedBoss: Boss | null): void {
    this.character.attack(withTrail, mode === 'gather' ? 'interacting' : 'attacking');
    this.attackMode = mode;
    this.pendingHit = mode === 'combat';
    this.aimedEnemy = aimedEnemy;
    this.aimedBoss = aimedBoss;
    this.attackSeq += 1;
    this.forceSend = true;
    this.tickStateSending(0);
  }

  private fireArrow(): void {
    const target = this.pendingRanged;
    this.pendingRanged = null;
    if (!target) return;
    const bow = this.upgrades.bow;
    if (bow === 'none') return;
    if (this.inventory.arrows <= 0) {
      this.floatAbovePlayer('No Arrows', 'info');
      return;
    }
    const position = this.character.root.position;
    const fx = Math.sin(this.facing);
    const fz = Math.cos(this.facing);
    let targetX = position.x + fx * 13;
    let targetY = 1.15;
    let targetZ = position.z + fz * 13;
    let enemy: Enemy | null = null;
    let bossId: BossId | null = null;
    let remoteId: string | null = null;
    let livestock: LivestockAnimal | null = null;
    if (target.enemy && target.enemy.alive) {
      enemy = target.enemy;
      targetX = enemy.root.position.x;
      targetY = 1.05;
      targetZ = enemy.root.position.z;
    } else if (target.bossId) {
      const boss = this.world.getBoss(target.bossId);
      if (boss && boss.alive) {
        bossId = target.bossId;
        targetX = boss.root.position.x;
        targetY = 1.65;
        targetZ = boss.root.position.z;
      }
    } else if (target.livestock && target.livestock.alive) {
      livestock = target.livestock;
      targetX = livestock.x;
      targetY = livestock.kind === 'cow' ? 0.95 : 0.5;
      targetZ = livestock.z;
    } else if (target.remoteId) {
      const avatar = this.remotes.get(target.remoteId);
      if (avatar) {
        remoteId = target.remoteId;
        targetX = avatar.x;
        targetY = 1.15;
        targetZ = avatar.z;
      }
    }
    const from = this.arrowFrom.set(position.x + fx * 0.55, 1.45, position.z + fz * 0.55);
    const to = this.arrowTo.set(targetX, targetY, targetZ);
    const dist = from.distanceTo(to);
    const critical = this.nextCrit;
    if (critical) {
      this.nextCrit = false;
      this.floatAbovePlayer('CRIT ×2!', 'gold');
      this.emitGuard(true);
    }
    this.inventory.arrows -= 1;
    if (this.authority === 'client') {
      this.events.onPartyAction?.({ kind: 'consume', key: 'arrows', amount: 1 });
    } else {
      this.emitPartyChanged();
    }
    const damage = finalRangedDamage(BOW_INFO[bow].damage, 2, critical, this.buffs.prayer > 0);
    const shot = this.arrowSystem.acquire();
    shot.active = true;
    shot.elapsed = 0;
    shot.duration = clamp(dist / 26, 0.22, 0.7);
    shot.from.copy(from);
    shot.to.copy(to);
    shot.enemy = enemy;
    shot.bossId = bossId;
    shot.remoteId = remoteId;
    shot.livestock = livestock;
    shot.damage = damage;
    shot.critical = critical;
    shot.group.position.copy(shot.from);
    shot.group.lookAt(shot.to);
    shot.group.visible = true;
    this.rangedShot = shot;
    this.spawnSparks(this.scratchA.set(from.x, from.y, from.z), 0xffe29a, 4);
    this.spawnSparks(this.scratchA.set(from.x, from.y, from.z), 0xf2c65c, 2);
    this.events.onSfx?.('bow');
  }

  private clearRangedShot(): void {
    for (const shot of this.arrowSystem.shots) {
      if (shot.active) this.arrowSystem.release(shot);
    }
    this.rangedShot = null;
    this.pendingRanged = null;
  }

  private resolveRangedHit(shot: RangedShot): void {
    const position = this.character.root.position;
    this.events.onSfx?.('arrowHit');
    let landed = false;
    if (shot.enemy && shot.enemy.alive) {
      const dx = shot.enemy.root.position.x - position.x;
      const dz = shot.enemy.root.position.z - position.z;
      const hx = shot.enemy.root.position.x;
      const hz = shot.enemy.root.position.z;
      const died = shot.enemy.takeHit(shot.damage, dx, dz);
      landed = true;
      this.grantSkillXp('ranged', 14);
      this.floatAbovePlayer('+Ranged XP ×14', 'xp');
      this.floatAt(`${shot.damage}`, this.scratchB.set(hx, 2.05, hz), 'splat');
      if (died) this.onEnemyDefeated(shot.enemy);
      this.spawnSparks(this.scratchA.set(hx, 1.15, hz), 0xffe29a, 7);
      this.spawnSparks(this.scratchA.set(hx, 1.15, hz), this.theme.trailA, 5);
    } else if (shot.bossId) {
      const boss = this.world.getBoss(shot.bossId);
      if (boss && boss.alive) {
        const dx = boss.root.position.x - position.x;
        const dz = boss.root.position.z - position.z;
        landed = true;
        this.grantSkillXp('ranged', 14);
        this.floatAbovePlayer('+Ranged XP ×14', 'xp');
        this.floatAt(`${shot.damage}`, this.scratchB.set(boss.root.position.x, 2.3, boss.root.position.z), 'splat');
        if (this.authority === 'client') {
          this.events.onPartyAction?.({ kind: 'boss-hit', bossId: boss.def.id, damage: shot.damage, dirX: dx, dirZ: dz });
        } else {
          const died = boss.takeHit(shot.damage, dx, dz);
          if (died) this.handleBossDefeated(boss.def.id, true);
        }
        this.spawnSparks(this.scratchA.set(boss.root.position.x, 1.8, boss.root.position.z), boss.def.slamEdge ?? this.theme.trailA, 9);
        this.spawnSparks(this.scratchA.set(boss.root.position.x, 1.8, boss.root.position.z), 0xffe29a, 5);
      }
    } else if (shot.livestock && shot.livestock.alive) {
      const animal = shot.livestock;
      const dx = animal.x - position.x;
      const dz = animal.z - position.z;
      const died = this.world.herd.takeHit(animal, shot.damage, dx, dz);
      landed = true;
      this.grantSkillXp('ranged', 14);
      this.floatAbovePlayer('+Ranged XP ×14', 'xp');
      this.floatAt(`${shot.damage}`, this.scratchB.set(animal.x, animal.height + 0.35, animal.z), 'splat');
      const sparkY = animal.kind === 'cow' ? 1.0 : 0.55;
      this.spawnSparks(this.scratchA.set(animal.x, sparkY, animal.z), 0xffe29a, 7);
      this.spawnSparks(this.scratchA.set(animal.x, sparkY, animal.z), 0xfff1d0, 5);
      if (died) this.onLivestockDefeated(animal);
    } else if (shot.remoteId) {
      const avatar = this.remotes.get(shot.remoteId);
      if (avatar) {
        const hit = this.sendPvpHit(avatar, shot.damage, shot.critical);
        if (hit) {
          landed = true;
          this.grantSkillXp('ranged', 14);
          this.spawnSparks(this.scratchA.set(avatar.x, 1.2, avatar.z), 0xffd36e, 8);
        }
      }
    }
    if (landed) {
      this.shake = Math.max(this.shake, 0.1);
      this.emitProgress();
      if (this.authority !== 'client') this.emitPartyChanged();
    }
    this.attackMode = 'none';
  }

  /** Livestock drops: Bones + Raw Beef/Cowhide (cows) or Bones + Raw Chicken/Feathers (chickens). */
  private onLivestockDefeated(animal: LivestockAnimal): void {
    const killXp = animal.kind === 'cow' ? 25 : 12;
    this.grantSkillXp('combat', killXp);
    this.floatAt('Defeated', this.scratchB.set(animal.x, animal.height + 0.9, animal.z), 'info');
    const drops: Array<{ key: InventoryKey; amount: number }> =
      animal.kind === 'cow'
        ? [
            { key: 'bones', amount: 1 },
            { key: 'rawBeef', amount: 1 + (Math.random() < 0.5 ? 1 : 0) },
            { key: 'cowhide', amount: 1 },
          ]
        : [
            { key: 'bones', amount: 1 },
            { key: 'rawChicken', amount: 1 },
            { key: 'feathers', amount: 2 + (Math.random() < 0.5 ? 1 : 0) },
          ];
    const applied: Partial<PartyInventory> = {};
    let fullWarned = false;
    let offset = 0;
    for (const drop of drops) {
      const added = addInventory(this.inventory, drop.key, drop.amount);
      if (added <= 0) {
        if (!fullWarned) {
          fullWarned = true;
          this.events.onToast?.(`Backpack full (${BACKPACK_SLOTS} slots) — some loot was left behind`);
        }
        continue;
      }
      applied[drop.key] = (applied[drop.key] ?? 0) + added;
      this.floatAt(`+${added} ${itemLabel(drop.key)}`, this.scratchB.set(animal.x, animal.height + 0.5 - offset * 0.4, animal.z), 'info');
      offset += 1;
    }
    if (Object.keys(applied).length > 0) {
      if (this.authority === 'client') {
        this.events.onPartyAction?.({ kind: 'loot', items: applied });
      } else {
        this.emitPartyChanged();
      }
    }
    this.emitProgress();
  }

  private onEnemyDefeated(enemy: Enemy): void {
    const killXp = enemy.killXp;
    this.grantSkillXp('combat', killXp);
    this.floatAbovePlayer(`+XP ×${killXp}`, 'xp');
    this.floatAt('Defeated', this.scratchB.set(enemy.root.position.x, 2.45, enemy.root.position.z), 'info');
    // Loot table: guaranteed Bones plus one weighted roll of coins, hide or raw food.
    const drops = rollEnemyLoot(enemy.kind);
    const applied: Partial<PartyInventory> = {};
    let fullWarned = false;
    let bonusOffset = 0;
    for (const drop of drops) {
      const added = addInventory(this.inventory, drop.key, drop.amount);
      if (added <= 0) {
        if (!fullWarned) {
          fullWarned = true;
          this.events.onToast?.(`Backpack full (${BACKPACK_SLOTS} slots) — some loot was left behind`);
        }
        continue;
      }
      applied[drop.key] = (applied[drop.key] ?? 0) + added;
      const text = drop.key === 'coins' ? `+${added} GP` : `+${added} ${itemLabel(drop.key)}`;
      this.floatAt(text, this.scratchB.set(enemy.root.position.x, 1.95 - bonusOffset * 0.42, enemy.root.position.z), drop.key === 'coins' ? 'gold' : 'info');
      bonusOffset += 1;
    }
    if (Object.keys(applied).length > 0) {
      if (this.authority === 'client') {
        this.events.onPartyAction?.({ kind: 'loot', items: applied });
      } else {
        this.emitPartyChanged();
      }
    }
    if (enemy.kind === 'goblinScout' || enemy.kind === 'goblinBrute') this.advanceQuest('goblins', 1);
    this.registerSlayerKill(enemy.kind);
  }

  private floatAbovePlayer(text: string, kind: FloatKind): void {
    const p = this.character.root.position;
    this.floatAt(text, this.scratchB.set(p.x, 2.6, p.z), kind);
  }

  private grantSkillXp(skill: SkillName, amount: number): void {
    const levels = addSkillXp(this.skills, skill, amount);
    if (levels.length > 0) {
      const p = this.character.root.position;
      this.spawnSparks(this.scratchA.set(p.x, 0.9, p.z), 0xffe27a, 12);
      this.spawnSparks(this.scratchA.set(p.x, 1.5, p.z), 0xfff3b0, 10);
      this.spawnSparks(this.scratchA.set(p.x, 1.2, p.z), 0xffc44d, 8);
      this.events.onSfx?.('levelup');
    }
    for (const level of levels) {
      this.events.onLevelUp?.(SKILL_LABELS[skill], level);
      this.floatAbovePlayer(`${SKILL_LABELS[skill]} Lv ${level}!`, 'xp');
    }
    if (levels.length > 0) this.events.onSaveCheckpoint?.('level-up');
  }

  /** Grants Combat XP at RuneScape-style pacing: 4 XP for every point of damage dealt. */
  private grantMeleeCombatXp(damageDealt: number): void {
    const xp = Math.max(1, Math.round(damageDealt * 4));
    this.grantSkillXp('combat', xp);
    this.floatAbovePlayer(`+XP ×${xp}`, 'xp');
  }

  private applySwordHit(): void {
    const position = this.character.root.position;
    const fx = Math.sin(this.facing);
    const fz = Math.cos(this.facing);
    // 90-degree forward-facing cone: cos(45°) on both sides of the facing vector.
    const coneDot = Math.SQRT1_2;
    const critical = this.nextCrit;
    const baseDamage = meleeBaseDamage(this.worn.mainhand, this.upgrades.sword);
    const damage = finalMeleeDamage(baseDamage, critical, this.buffs.strength > 0, this.buffs.prayer > 0);
    let landed = false;

    type MeleeTarget =
      | { kind: 'enemy'; gap: number; target: Enemy; dx: number; dz: number }
      | { kind: 'boss'; gap: number; target: Boss; dx: number; dz: number }
      | { kind: 'livestock'; gap: number; target: LivestockAnimal; dx: number; dz: number }
      | { kind: 'remote'; gap: number; target: RemoteAvatar; dx: number; dz: number };
    let best: MeleeTarget | null = null;
    const consider = (candidate: MeleeTarget): void => {
      if (!best || candidate.gap < best.gap) best = candidate;
    };
    const inCone = (dx: number, dz: number, dist: number): boolean => {
      if (dist <= 0.001) return true;
      return (dx * fx + dz * fz) / dist >= coneDot;
    };

    for (const enemy of this.world.enemies) {
      if (!enemy.alive || !enemy.root.visible) continue;
      const dx = enemy.root.position.x - position.x;
      const dz = enemy.root.position.z - position.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 3.15 || !inCone(dx, dz, dist)) continue;
      consider({ kind: 'enemy', gap: dist - 0.55, target: enemy, dx, dz });
    }

    // Bosses use shared HP: clients send hits to the host.
    for (const boss of this.world.bosses) {
      if (!boss.alive || !boss.root.visible) continue;
      const dx = boss.root.position.x - position.x;
      const dz = boss.root.position.z - position.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 4.7 + boss.bodyRadius || !inCone(dx, dz, dist)) continue;
      consider({ kind: 'boss', gap: dist - boss.bodyRadius, target: boss, dx, dz });
    }

    // Livestock in the pasture can be targeted too, but only the closest one in the cone.
    for (const animal of this.world.herd.animals) {
      if (!animal.alive) continue;
      const dx = animal.x - position.x;
      const dz = animal.z - position.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 3.15 + animal.radius - 0.3 || !inCone(dx, dz, dist)) continue;
      consider({ kind: 'livestock', gap: dist - animal.radius, target: animal, dx, dz });
    }

    // PvP: attack a nearby player inside the Wilderness when locked on.
    if (this.aimedRemoteId) {
      const avatar = this.remotes.get(this.aimedRemoteId);
      if (avatar) {
        const dx = avatar.x - position.x;
        const dz = avatar.z - position.z;
        const dist = Math.hypot(dx, dz);
        if (dist <= 3.5 && inCone(dx, dz, dist)) {
          consider({ kind: 'remote', gap: dist - 0.45, target: avatar, dx, dz });
        }
      }
    }

    const chosen = best as MeleeTarget | null;
    if (chosen) {
      const { dx, dz } = chosen;
      if (chosen.kind === 'enemy') {
        const enemy = chosen.target;
        const dealt = Math.min(damage, Math.max(0, enemy.hp));
        const died = enemy.takeHit(damage, dx, dz);
        landed = true;
        this.floatAt(`${damage}`, this.scratchB.set(enemy.root.position.x, 1.95, enemy.root.position.z), 'splat');
        this.grantMeleeCombatXp(dealt);
        if (died) this.onEnemyDefeated(enemy);
        this.spawnSparks(this.scratchA.set(enemy.root.position.x, 1.15, enemy.root.position.z), this.theme.trailA, 7);
      } else if (chosen.kind === 'boss') {
        const boss = chosen.target;
        const hitDamage = Math.max(1, Math.floor(damage));
        const dealt = Math.min(hitDamage, Math.max(0, boss.hp));
        landed = true;
        this.floatAt(`${damage}`, this.scratchB.set(boss.root.position.x, 2.3, boss.root.position.z), 'splat');
        this.grantMeleeCombatXp(dealt);
        if (this.authority === 'client') {
          this.events.onPartyAction?.({ kind: 'boss-hit', bossId: boss.def.id, damage, dirX: dx, dirZ: dz });
        } else {
          const died = boss.takeHit(damage, dx, dz);
          if (died) this.handleBossDefeated(boss.def.id, true);
        }
        const sparkColor = boss.def.slamEdge ?? this.theme.trailA;
        this.spawnSparks(this.scratchA.set(boss.root.position.x, 1.8, boss.root.position.z), sparkColor, 9);
      } else if (chosen.kind === 'livestock') {
        const animal = chosen.target;
        const dealt = Math.min(damage, Math.max(0, animal.hp));
        const died = this.world.herd.takeHit(animal, damage, dx, dz);
        landed = true;
        this.grantMeleeCombatXp(dealt);
        this.floatAt(`${damage}`, this.scratchB.set(animal.x, animal.height + 0.35, animal.z), 'splat');
        if (died) this.onLivestockDefeated(animal);
        this.spawnSparks(this.scratchA.set(animal.x, animal.kind === 'cow' ? 1.0 : 0.55, animal.z), this.theme.trailA, 7);
      } else {
        const avatar = chosen.target;
        const hit = this.sendPvpHit(avatar, damage, critical);
        if (hit) {
          landed = true;
          this.spawnSparks(this.scratchA.set(avatar.x, 1.2, avatar.z), 0xffd36e, 8);
        }
      }
    }

    if (landed) {
      if (critical) {
        this.nextCrit = false;
        this.floatAbovePlayer('CRIT ×2!', 'gold');
        this.emitGuard(true);
      }
      this.shake = Math.max(this.shake, 0.1);
      this.emitProgress();
      if (this.authority !== 'client') this.emitPartyChanged();
    }
    this.aimedEnemy = null;
    this.aimedBoss = null;
    this.aimedLivestock = null;
    this.aimedRemoteId = null;
    this.attackMode = 'none';
  }

  private handleBossDefeated(bossId: BossId, byHost: boolean): void {
    if (this.announcedTrophies.has(bossId)) return;
    this.announcedTrophies.add(bossId);
    const def = BOSS_BY_ID.get(bossId);
    if (!def) return;
    this.upgrades.trophies[bossId] = true;
    if (this.authority !== 'client') {
      this.inventory.coins = Math.min(999999, this.inventory.coins + 120);
      if (addInventory(this.inventory, 'bones', 2) > 0) this.floatAbovePlayer('+2 Bones', 'info');
      if (addInventory(this.inventory, 'hide', 1) > 0) this.floatAbovePlayer('+1 Monster Hide', 'info');
      this.floatAbovePlayer('+120 GP', 'gold');
    }
    this.grantSkillXp('combat', 100);
    this.floatAbovePlayer('+XP ×100', 'xp');
    this.floatAbovePlayer(`+${def.trophy}`, 'info');
    this.spawnSparks(this.scratchA.set(this.character.root.position.x, 2.0, this.character.root.position.z), def.slamColor, 14);
    const allDone = allTrophies(this.upgrades);
    this.events.onBossDefeated?.(bossId, def.trophy, allDone);
    this.emitProgress();
    if (this.authority !== 'client') this.emitPartyChanged();
    this.updateBossBar(true);
    this.events.onSaveCheckpoint?.('boss');
    void byHost;
  }

  private handleBossImpactEvent = (bossId: BossId, event: BossHitEvent): void => {
    this.lastSlamSeqByBoss[bossId] = Math.max(this.lastSlamSeqByBoss[bossId], event.seq);
    this.applyBossImpactDamage(event, bossId);
    if (this.authority !== 'client') this.emitPartyChanged();
  };

  /** True when a point is inside the resolved boss attack footprint (with a small body pad). */
  private bossImpactHits(event: BossHitEvent, px: number, pz: number): boolean {
    const pad = 0.35;
    if (event.shape === 'circle') {
      return Math.hypot(px - event.x, pz - event.z) <= event.radius + pad;
    }
    if (event.shape === 'ring') {
      const d = Math.hypot(px - event.x, pz - event.z);
      return d >= Math.max(0, event.inner - pad) && d <= event.radius + pad;
    }
    if (event.shape === 'cone') {
      return this.pointInBossCone(event.x, event.z, event.yaw, event.length, event.halfAngle, px, pz, pad);
    }
    if (event.shape === 'fan') {
      const count = Math.max(1, event.count);
      for (let i = 0; i < count; i++) {
        const yaw = event.yaw + (i - (count - 1) / 2) * event.spread;
        if (this.pointInBossCone(event.x, event.z, yaw, event.length, event.halfAngle, px, pz, pad)) return true;
      }
      return false;
    }
    if (event.shape === 'line') {
      return this.pointInBossLine(event.x, event.z, event.yaw, event.length, event.width, px, pz, pad);
    }
    if (event.shape === 'cross') {
      const dx = Math.abs(px - event.x);
      const dz = Math.abs(pz - event.z);
      const armX = dx <= event.length + pad && dz <= event.width + pad;
      const armZ = dz <= event.length + pad && dx <= event.width + pad;
      return armX || armZ;
    }
    return false;
  }

  private pointInBossCone(ox: number, oz: number, yaw: number, length: number, halfAngle: number, px: number, pz: number, pad: number): boolean {
    const dx = px - ox;
    const dz = pz - oz;
    const dist = Math.hypot(dx, dz);
    if (dist > length + pad) return false;
    if (dist <= 0.5) return true;
    const fx = Math.sin(yaw);
    const fz = Math.cos(yaw);
    const limit = Math.min(Math.PI, halfAngle + Math.min(0.35, pad / Math.max(1, dist)));
    return (dx * fx + dz * fz) / dist >= Math.cos(limit);
  }

  private pointInBossLine(ox: number, oz: number, yaw: number, length: number, halfWidth: number, px: number, pz: number, pad: number): boolean {
    const dx = px - ox;
    const dz = pz - oz;
    const fx = Math.sin(yaw);
    const fz = Math.cos(yaw);
    const along = dx * fx + dz * fz;
    const across = Math.abs(dx * fz - dz * fx);
    return along >= -pad && along <= length + pad && across <= halfWidth + pad;
  }

  private applyBossImpactDamage(event: BossHitEvent, bossId?: BossId): void {
    this.shake = Math.max(this.shake, event.parryable ? 0.18 : 0.3);
    if (!this.playing || !this.alive || this.downed || this.paused) return;
    const p = this.character.root.position;
    if (!this.bossImpactHits(event, p.x, p.z)) return;
    const source: GuardSource = { bossId };
    if (!event.parryable) source.unblockable = true;
    this.damagePlayer(event.damage, event.x, event.z, source);
  }

  private handleEnemyStrike = (enemy: Enemy): void => {
    this.damagePlayer(enemy.damage, enemy.root.position.x, enemy.root.position.z, { enemy });
  };

  private isWilderness(x: number, z: number): boolean {
    return isInWilderness(x, z);
  }

  private actorPosition(id: string): { x: number; z: number } | null {
    if (!id) return null;
    if (this.localId && id === this.localId) {
      const p = this.character.root.position;
      return { x: p.x, z: p.z };
    }
    const avatar = this.remotes.get(id);
    if (avatar) return { x: avatar.x, z: avatar.z };
    if (!this.localId && id === 'host') {
      const p = this.character.root.position;
      return { x: p.x, z: p.z };
    }
    return null;
  }

  // ---------------------------------------------------------------------------
  // Guard, parry and shield burst
  // ---------------------------------------------------------------------------

  private parryWindow(): number {
    return parryWindowFor(this.upgrades.shield);
  }

  private guardReduction(): number {
    return guardReductionFor(this.upgrades.shield);
  }

  private updateGuardState(dt: number, pressed: boolean): void {
    const held = this.input.isBlockHeld();
    if (pressed && this.blockCooldown <= 0 && !this.guardHeld) {
      this.guardHeld = true;
      this.blockPressClock = 0;
      this.parrySeq += 1;
    }
    if (this.guardHeld && !held) {
      this.guardHeld = false;
      this.blockCooldown = BLOCK_COOLDOWN;
    }
    if (this.blockPressClock >= 0) {
      this.blockPressClock += dt;
      if (this.blockPressClock > this.parryWindow()) this.blockPressClock = -1;
    }
    if (this.blockCooldown > 0) this.blockCooldown = Math.max(0, this.blockCooldown - dt);
    const guarding = this.guardHeld && this.blockCooldown <= 0 && !this.downed;
    this.character.setGuarding(guarding);
    this.emitGuard();
  }

  private emitGuard(force = false): void {
    const guarding = this.guardHeld && this.blockCooldown <= 0 && !this.downed;
    const parryReady = this.blockPressClock >= 0 && this.blockPressClock <= this.parryWindow();
    const cooldown = Math.round(this.blockCooldown * 100) / 100;
    const key = `${guarding}|${parryReady}|${cooldown}|${this.nextCrit}`;
    if (!force && key === this.lastGuardKey) return;
    this.lastGuardKey = key;
    this.events.onGuard?.({ guarding, parryReady, cooldown, crit: this.nextCrit });
  }

  private spawnParryBurst(x: number, z: number): void {
    this.spawnSparks(this.scratchA.set(x, 1.3, z), 0xffd36e, 10);
    this.spawnSparks(this.scratchA.set(x, 1.3, z), 0x7df3e6, 8);
    this.parryRing.position.set(x, 1.25, z);
    this.parryRing.quaternion.copy(this.camera.quaternion);
    this.parryRing.scale.setScalar(0.7);
    (this.parryRing.material as THREE.MeshBasicMaterial).opacity = 0.95;
    this.parryRing.visible = true;
    this.parryRingClock = 0.45;
  }

  private tryParry(source: GuardSource): boolean {
    if (source.unblockable) return false;
    if (!isParryReady(this.blockPressClock, this.upgrades.shield)) return false;
    this.blockPressClock = -1;
    this.nextCrit = true;
    this.invuln = Math.max(this.invuln, 0.25);
    const p = this.character.root.position;
    this.spawnParryBurst(p.x, p.z);
    this.events.onSfx?.('parry');
    this.floatAt('PARRY!', this.scratchB.set(p.x, 3.0, p.z), 'parry');
    this.floatAt('0', this.scratchB.set(p.x, 2.2, p.z), 'block');
    this.floatAbovePlayer('PERFECT PARRY!', 'parry');
    this.events.onToast?.('PERFECT PARRY! Next attack deals 2× critical damage');
    if (source.enemy) source.enemy.stagger(1.2);
    if (source.bossId) {
      if (this.authority === 'client') {
        this.events.onPartyAction?.({ kind: 'boss-stagger', bossId: source.bossId });
      } else {
        const boss = this.world.getBoss(source.bossId);
        if (boss && boss.alive) boss.stagger(1.2);
      }
    }
    this.emitGuard(true);
    this.emitProgress();
    return true;
  }

  private updateCombatFx(dt: number): void {
    if (this.parryRingClock > 0) {
      this.parryRingClock = Math.max(0, this.parryRingClock - dt);
      const t = 1 - this.parryRingClock / 0.45;
      this.parryRing.quaternion.copy(this.camera.quaternion);
      this.parryRing.scale.setScalar(0.7 + t * 2.8);
      (this.parryRing.material as THREE.MeshBasicMaterial).opacity = 0.95 * (1 - t);
      if (this.parryRingClock <= 0) this.parryRing.visible = false;
    }
    // Animate every active arrow (homing slightly onto moving targets).
    for (const shot of this.arrowSystem.shots) {
      if (!shot.active) continue;
      if (shot.enemy && shot.enemy.alive) {
        shot.to.set(shot.enemy.root.position.x, 1.05, shot.enemy.root.position.z);
      } else if (shot.livestock && shot.livestock.alive) {
        shot.to.set(shot.livestock.x, shot.livestock.kind === 'cow' ? 0.95 : 0.5, shot.livestock.z);
      } else if (shot.bossId) {
        const boss = this.world.getBoss(shot.bossId);
        if (boss && boss.alive) shot.to.set(boss.root.position.x, 1.65, boss.root.position.z);
      } else if (shot.remoteId) {
        const avatar = this.remotes.get(shot.remoteId);
        if (avatar) shot.to.set(avatar.x, 1.15, avatar.z);
      }
      shot.elapsed += dt;
      const t = clamp(shot.elapsed / shot.duration, 0, 1);
      shot.group.position.lerpVectors(shot.from, shot.to, t);
      const arc = Math.min(1.4, shot.from.distanceTo(shot.to) * 0.075 + 0.28);
      shot.group.position.y += Math.sin(Math.PI * t) * arc;
      shot.group.lookAt(shot.to.x, shot.to.y + Math.sin(Math.PI * Math.min(1, t + 0.08)) * arc, shot.to.z);
      if (t >= 1) {
        this.arrowSystem.release(shot);
        if (this.rangedShot === shot) this.rangedShot = null;
        this.resolveRangedHit(shot);
      }
    }
    // Subtle lock-on ring under the current target.
    if (this.targetRingClock > 0) {
      this.targetRingClock = Math.max(0, this.targetRingClock - dt);
      let x = 0;
      let z = 0;
      let y = 0.09;
      let radius = 1;
      let alive = false;
      if (this.lockEnemy && this.lockEnemy.alive) {
        x = this.lockEnemy.root.position.x;
        z = this.lockEnemy.root.position.z;
        alive = true;
      } else if (this.lockLivestock && this.lockLivestock.alive) {
        x = this.lockLivestock.x;
        z = this.lockLivestock.z;
        radius = this.lockLivestock.kind === 'cow' ? 1.05 : 0.55;
        alive = true;
      } else if (this.lockBossId) {
        const boss = this.world.getBoss(this.lockBossId);
        if (boss && boss.alive) {
          x = boss.root.position.x;
          z = boss.root.position.z;
          radius = Math.max(1.3, boss.bodyRadius * 1.5);
          alive = true;
        }
      } else if (this.lockRemoteId) {
        const avatar = this.remotes.get(this.lockRemoteId);
        if (avatar) {
          x = avatar.x;
          z = avatar.z;
          radius = 0.8;
          alive = true;
        }
      }
      if (alive) {
        this.targetRingPulse += dt;
        const fade = Math.min(1, this.targetRingClock / 0.35);
        this.targetRing.visible = true;
        this.targetRing.position.set(x, y, z);
        const pulse = 1 + 0.08 * Math.sin(this.targetRingPulse * 9);
        this.targetRing.scale.set(radius * pulse, radius * pulse, 1);
        (this.targetRing.material as THREE.MeshBasicMaterial).opacity = (0.62 + 0.18 * Math.sin(this.targetRingPulse * 6)) * fade;
      } else {
        this.targetRing.visible = false;
      }
    } else if (this.targetRing.visible) {
      this.targetRing.visible = false;
    }
  }

  // ---------------------------------------------------------------------------
  // PvP hits and loot drops
  // ---------------------------------------------------------------------------

  private sendPvpHit(avatar: RemoteAvatar, damage: number, critical: boolean): boolean {
    const position = this.character.root.position;
    if (!canPvpHit(position.x, position.z, avatar.x, avatar.z)) return false;
    const fromId = this.localId || (this.authority === 'host' ? 'host' : 'solo');
    const hitDamage = clampPvpHitDamage(damage);
    this.floatAt(`${hitDamage}`, this.scratchB.set(avatar.x, 2.05, avatar.z), 'splat');
    if (this.authority === 'client') {
      this.events.onPartyAction?.({
        kind: 'pvp-attack',
        targetId: avatar.id,
        damage: hitDamage,
        critical,
        fromId,
        fromX: position.x,
        fromZ: position.z,
      });
    } else {
      const event: PvpNetEvent = {
        seq: this.pvpSeq + 1,
        fromId,
        targetId: avatar.id,
        damage: hitDamage,
        critical,
      };
      this.pvpSeq = event.seq;
      this.lastPvpEvent = event;
      this.emitPartyChanged();
    }
    this.floatAbovePlayer(`PvP ${hitDamage}${critical ? ' CRIT ×2!' : ''}`, critical ? 'gold' : 'info');
    return true;
  }

  private applyIncomingPvp(event: PvpNetEvent): void {
    if (!this.playing || !this.alive || this.downed || this.paused) return;
    const position = this.character.root.position;
    if (!this.isWilderness(position.x, position.z)) return;
    const attacker = this.remotes.get(event.fromId);
    const fromX = attacker ? attacker.x : position.x + 1;
    const fromZ = attacker ? attacker.z : position.z + 1;
    this.damagePlayer(event.damage, fromX, fromZ, { pvp: true, remoteId: event.fromId });
  }

  private dropPvpLoot(): { logs: number; ores: number; coins: number } {
    return dropHalfPvpLoot(this.inventory);
  }

  // ---------------------------------------------------------------------------
  // Slayer tasks
  // ---------------------------------------------------------------------------

  private registerSlayerKill(kind: string): void {
    const task = SLAYER_TASKS[this.slayerIndex];
    if (!task || String(kind) !== task.enemy) return;
    if (this.slayerKills >= task.count) return;
    this.slayerKills += 1;
    this.floatAbovePlayer(`Slayer ${this.slayerKills}/${task.count} ${task.enemyName}`, 'info');
    if (this.slayerKills >= task.count) {
      this.events.onToast?.(`Slayer task complete! Claim +${task.coins} GP & +${task.xp} XP at the Slayer Master`);
    }
    this.emitProgress();
  }

  get slayerState(): { task: SlayerTask; index: number; kills: number; complete: boolean; unlocked: boolean } {
    const task = SLAYER_TASKS[this.slayerIndex] ?? SLAYER_TASKS[0];
    return {
      task,
      index: this.slayerIndex,
      kills: Math.min(this.slayerKills, task.count),
      complete: this.slayerKills >= task.count,
      unlocked: true,
    };
  }

  claimSlayerTask(): void {
    if (!this.playing || !this.alive || this.downed) return;
    const task = SLAYER_TASKS[this.slayerIndex];
    if (!task) return;
    const station = STATION_BY_ID.get('slayer');
    const pos = this.character.root.position;
    if (!station || Math.hypot(pos.x - station.x, pos.z - station.z) > station.radius + 3.9) {
      const message = 'Visit the Slayer Master at the Sylvan Ranger Camp (west woods)';
      this.floatAbovePlayer('Too far from the Slayer Master', 'info');
      this.events.onToast?.(message);
      return;
    }
    if (this.slayerKills < task.count) {
      const message = `Slayer task: defeat ${task.count - this.slayerKills} more ${task.enemyName}`;
      this.floatAbovePlayer(`${this.slayerKills}/${task.count} ${task.enemyName}`, 'info');
      this.events.onToast?.(message);
      return;
    }
    const claimedIndex = this.slayerIndex;
    this.inventory.coins = Math.min(999999, this.inventory.coins + task.coins);
    this.grantSkillXp('combat', task.xp);
    this.floatAbovePlayer(`+${task.coins} GP · +XP ×${task.xp}`, 'gold');
    this.events.onToast?.(`Slayer task complete! +${task.coins} GP, +${task.xp} Combat XP`);
    this.slayerIndex = (this.slayerIndex + 1) % SLAYER_TASKS.length;
    this.slayerKills = 0;
    this.spawnSparks(this.scratchA.set(pos.x, 1.4, pos.z), 0xffd36e, 10);
    if (this.authority === 'client') {
      this.events.onPartyAction?.({ kind: 'claim-slayer', taskIndex: claimedIndex });
    } else {
      this.emitPartyChanged();
    }
    this.emitProgress();
  }

  // ---------------------------------------------------------------------------
  // Home Teleport
  // ---------------------------------------------------------------------------

  startHomeTeleport(): void {
    if (!this.playing || !this.alive || this.downed || this.paused) return;
    if (this.homeChannel > 0) return;
    if (this.homeCooldown > 0) {
      const message = `Home Teleport ready in ${Math.ceil(this.homeCooldown)}s`;
      this.floatAbovePlayer(message, 'info');
      this.events.onToast?.(message);
      return;
    }
    if (this.guardHeld) {
      this.guardHeld = false;
      this.blockPressClock = -1;
      this.character.setGuarding(false);
      this.emitGuard(true);
    }
    this.pendingHit = false;
    this.pendingRanged = null;
    this.attackMode = 'none';
    this.homeChannel = HOME_CHANNEL_TIME;
    this.events.onToast?.('Channeling Home Teleport… stand still for 5 seconds');
    this.floatAbovePlayer('Home Teleport…', 'info');
    this.emitHome(true);
  }

  private teleportThroughShortcut(): void {
    const pos = this.character.root.position;
    this.clearRangedShot();
    this.pendingHit = false;
    this.attackMode = 'none';
    this.guardHeld = false;
    this.blockPressClock = -1;
    this.character.setGuarding(false);
    this.character.root.position.set(SHORTCUT_GATE.targetX, 0, SHORTCUT_GATE.targetZ);
    this.world.resolveMovement(this.character.root.position, 0, 0, PLAYER_RADIUS, true);
    this.follow.set(SHORTCUT_GATE.targetX, 1.2, SHORTCUT_GATE.targetZ);
    this.spawnSparks(this.scratchA.set(SHORTCUT_GATE.x, 1.6, SHORTCUT_GATE.z), 0x62e6ff, 14);
    this.spawnSparks(this.scratchA.set(SHORTCUT_GATE.targetX, 1.4, SHORTCUT_GATE.targetZ), 0x62e6ff, 14);
    this.spawnSparks(this.scratchA.set(pos.x, 1.4, pos.z), 0xd9fbff, 8);
    this.floatAt('Shortcut gate!', this.scratchB.set(SHORTCUT_GATE.targetX, 2.6, SHORTCUT_GATE.targetZ), 'xp');
    this.events.onToast?.('Quest Shortcut Gate: crossed to the Scorched Summit approach');
    this.forceSend = true;
    this.tickStateSending(0);
    this.updateLocation(true);
    this.emitGuard(true);
    this.emitHome(true);
  }

  private completeHomeTeleport(): void {
    const spawn = SPAWN_POINTS[0];
    this.homeChannel = 0;
    this.homeCooldown = HOME_COOLDOWN;
    this.guardHeld = false;
    this.blockPressClock = -1;
    this.blockCooldown = 0;
    this.nextCrit = false;
    this.character.setGuarding(false);
    this.character.root.position.set(spawn.x, 0, spawn.z);
    this.world.resolveMovement(this.character.root.position, 0, 0, PLAYER_RADIUS, true);
    this.facing = spawn.yaw;
    this.character.root.rotation.y = spawn.yaw;
    this.cameraYaw = 0;
    this.cameraPitch = 0.83;
    this.follow.set(spawn.x, 1.2, spawn.z);
    this.spawnSparks(this.scratchA.set(spawn.x, 1.4, spawn.z), 0x9ff8ff, 14);
    this.spawnSparks(this.scratchA.set(spawn.x, 1.6, spawn.z), 0xffd36e, 8);
    this.floatAt('Home Teleport complete', this.scratchB.set(spawn.x, 2.5, spawn.z), 'xp');
    this.events.onToast?.('Home Teleport complete — back in Emberwood Village');
    this.forceSend = true;
    this.tickStateSending(0);
    this.updateLocation(true);
    this.emitGuard(true);
    this.emitHome(true);
  }

  private emitHome(force = false): void {
    const active = this.homeChannel > 0;
    const progress = active ? clamp(1 - this.homeChannel / HOME_CHANNEL_TIME, 0, 1) : 0;
    const key = `${active}|${Math.round(progress * 100)}|${Math.ceil(this.homeCooldown)}`;
    if (!force && key === this.lastHomeKey) return;
    this.lastHomeKey = key;
    this.events.onHomeTeleport?.(progress, active, this.homeCooldown);
  }

  private damagePlayer(amount: number, fromX: number, fromZ: number, source: GuardSource = {}): void {
    if (!this.playing || !this.alive || this.downed || this.paused || this.invuln > 0) return;
    const position = this.character.root.position;
    if (source.pvp && !this.isWilderness(position.x, position.z)) return;
    if (this.homeChannel > 0) {
      this.homeChannel = 0;
      this.events.onToast?.('Home Teleport interrupted');
      this.emitHome(true);
    }
    if (!source.unblockable && this.tryParry(source)) return;

    const guarding = source.unblockable ? false : isGuarding(this.guardHeld, this.blockCooldown, this.downed);
    const hit = resolveIncomingDamage(amount, guarding, this.upgrades.shield, this.inventory.hideArmor > 0);
    const finalDamage = hit.damage;
    if (source.unblockable) {
      this.floatAbovePlayer('UNBLOCKABLE!', 'damage');
    }
    if (hit.guarded) {
      this.floatAt('0', this.scratchB.set(position.x, 2.95, position.z), 'block');
      this.spawnSparks(this.scratchA.set(position.x, 1.3, position.z), 0x7df3e6, 6);
    }
    if (hit.armor) {
      this.floatAt('HIDE ARMOR', this.scratchB.set(position.x, 2.7, position.z), 'guard');
    }
    this.hp = Math.max(0, this.hp - finalDamage);
    this.invuln = 0.7;
    this.sinceDamage = 0;
    this.shake = 0.24;
    this.emitHp();
    this.floatAt(`${finalDamage}`, this.scratchB.set(position.x, 2.25, position.z), 'splat');
    this.events.onHurt?.();

    if (this.hp <= 0) {
      this.alive = false;
      this.downed = true;
      this.respawnTimer = 2.2;
      this.character.setDowned(true);
      this.character.setGuarding(false);
      this.guardHeld = false;
      this.blockPressClock = -1;
      this.blockCooldown = 0;
      this.pendingHit = false;
      this.pendingRanged = null;
      this.clearRangedShot();
      this.nextCrit = false;
      this.attackMode = 'none';
      this.aimedEnemy = null;
      this.aimedBoss = null;
      this.aimedRemoteId = null;
      this.currentTarget = null;
      this.homeChannel = 0;
      this.buffs = { prayer: 0, strength: 0, speed: 0 };
    this.clearLock();
      this.emitGuard(true);
      this.emitHome(true);
      if (source.pvp) {
        const dropped = this.dropPvpLoot();
        const message = `Defeated in the Wilderness! Dropped ${dropped.logs} logs, ${dropped.ores} ores and ${dropped.coins} GP. Respawning in Emberwood Village.`;
        this.events.onToast?.(message);
        this.floatAt('Half your loot dropped!', this.scratchB.set(position.x, 2.7, position.z), 'damage');
        if (this.authority === 'client') {
          this.events.onPartyAction?.({ kind: 'pvp-death-drop', targetId: this.localId, fromId: source.remoteId });
        } else {
          this.emitPartyChanged();
        }
        this.emitProgress();
        this.events.onSaveCheckpoint?.('pvp-death');
      }
      this.events.onPrompt?.(null, 0, 0, false);
      this.events.onDowned?.(true);
      this.input.clearQueues();
      this.forceSend = true;
      this.tickStateSending(0);
      return;
    }

    const dx = position.x - fromX;
    const dz = position.z - fromZ;
    const dist = Math.hypot(dx, dz) || 1;
    this.world.resolveMovement(position, (dx / dist) * 0.4, (dz / dist) * 0.4, PLAYER_RADIUS);
  }

  private respawnPlayer(): void {
    const spawn = SPAWN_POINTS[0];
    this.alive = true;
    this.downed = false;
    this.hp = MAX_HP;
    this.lastEmittedHp = MAX_HP;
    this.invuln = 1.8;
    this.sinceDamage = 0;
    this.guardHeld = false;
    this.blockPressClock = -1;
    this.blockCooldown = 0;
    this.nextCrit = false;
    this.homeChannel = 0;
    this.character.setGuarding(false);
    this.character.setDowned(false);
    this.character.cancelAction();
    this.character.root.position.set(spawn.x, 0, spawn.z);
    this.world.resolveMovement(this.character.root.position, 0, 0, PLAYER_RADIUS, true);
    this.facing = spawn.yaw;
    this.character.root.rotation.y = spawn.yaw;
    this.cameraYaw = 0;
    this.cameraPitch = 0.83;
    this.follow.set(spawn.x, 1.2, spawn.z);
    this.events.onHp?.(this.hp, MAX_HP);
    this.events.onDowned?.(false);
    this.emitGuard(true);
    this.emitHome(true);
    this.floatAt('Back at Emberwood Village', this.scratchB.set(spawn.x, 2.35, spawn.z), 'info');
    this.forceSend = true;
    this.tickStateSending(0);
    this.updateLocation(false);
  }

  // ---------------------------------------------------------------------------
  // HUD data helpers
  // ---------------------------------------------------------------------------

  private emitStats(): void {
    this.events.onStats?.(this.localStats);
  }

  private emitProgress(): void {
    this.emitStats();
    this.events.onProgress?.({
      skills: cloneSkills(this.skills),
      inventory: { ...this.inventory },
      bank: { ...this.bank },
      upgrades: cloneUpgrades(this.upgrades),
      worn: { ...this.worn },
      counters: { ...this.counters },
      buffs: { ...this.buffs },
      quests: this.questState,
    });
  }

  private updateBossBar(force = false): void {
    let target: Boss | null = null;
    if (this.playing) {
      const pos = this.character.root.position;
      let bestDist = BOSS_BAR_RANGE;
      for (const boss of this.world.bosses) {
        if (!boss.alive || !boss.root.visible) continue;
        const dist = Math.hypot(pos.x - boss.root.position.x, pos.z - boss.root.position.z);
        if (dist < bestDist) {
          bestDist = dist;
          target = boss;
        }
      }
    }
    if (!target) {
      if (force || this.bossBarKey !== 'hidden') {
        this.bossBarKey = 'hidden';
        this.events.onBoss?.({ visible: false, id: null, name: '', hp: 0, maxHp: 0 });
      }
      return;
    }
    const hp = Math.max(0, Math.ceil(target.hp));
    const maxHp = target.maxHp;
    const key = `${target.def.id}|${hp}|${maxHp}`;
    if (!force && key === this.bossBarKey) return;
    this.bossBarKey = key;
    this.events.onBoss?.({ visible: true, id: target.def.id, name: target.def.name, hp, maxHp });
  }

  private emitHp(): void {
    const rounded = Math.round(this.hp);
    if (rounded === this.lastEmittedHp) return;
    this.lastEmittedHp = rounded;
    this.events.onHp?.(this.hp, MAX_HP);
  }

  private zoneAt(x: number, z: number): ZoneId {
    for (const zone of ZONES) {
      if (Math.hypot(x - zone.x, z - zone.z) <= zone.radius) return zone.id;
    }
    let best = ZONES[0];
    let bestGap = Infinity;
    for (const zone of ZONES) {
      const gap = Math.hypot(x - zone.x, z - zone.z) - zone.radius;
      if (gap < bestGap) {
        bestGap = gap;
        best = zone;
      }
    }
    return best.id;
  }

  private updateLocation(force: boolean): void {
    const pos = this.character.root.position;
    let zoneId = this.zoneAt(pos.x, pos.z);
    // Stay in the current zone until clearly past its border, so walking along
    // a biome edge does not flip the title, banner and sky back and forth.
    if (!force && this.zoneId) {
      const current = ZONES.find((zone) => zone.id === this.zoneId);
      if (current && Math.hypot(pos.x - current.x, pos.z - current.z) <= current.radius + 7) {
        zoneId = this.zoneId;
      }
    }
    const def = ZONES.find((zone) => zone.id === zoneId) ?? ZONES[0];
    const zoneChanged = zoneId !== this.zoneId;
    const pvp = this.isWilderness(pos.x, pos.z);
    if (force || zoneChanged || def.name !== this.locationName || def.danger !== this.locationDanger || pvp !== this.locationPvp) {
      this.zoneId = zoneId;
      this.locationName = def.name;
      this.locationDanger = def.danger;
      this.locationPvp = pvp;
      this.events.onLocation?.(def.name, def.danger, pvp);
      if (zoneChanged || force) {
        this.updateZoneEnvironment(zoneId);
        this.events.onZoneBanner?.(def.name, def.subtitle, def.danger);
      }
    }
  }

  private updateZoneEnvironment(zoneId: ZoneId): void {
    this.sceneRenderer.updateZoneEnvironment(zoneId);
  }

  // ---------------------------------------------------------------------------
  // Camera and projection
  // ---------------------------------------------------------------------------

  private updateCamera(dt: number): void {
    this.cameraController.update(dt, this.camera, {
      playing: this.playing,
      characterPos: this.character.root.position,
      viewW: this.viewW,
      viewH: this.viewH,
      elapsed: this.elapsed,
      previewSpawn: SPAWN_POINTS[0],
    });
  }

  project(worldPoint: THREE.Vector3): ScreenPoint {
    return this.cameraController.project(worldPoint, this.camera, this.viewW, this.viewH, this.scratchC);
  }

  private floatAt(text: string, worldPoint: THREE.Vector3, kind: FloatKind): void {
    const screen = this.project(worldPoint);
    if (!screen.visible) return;
    this.events.onFloat?.(text, screen.x, screen.y, kind);
  }

  private updatePromptAndTags(): void {
    const canPrompt = this.playing && !this.paused && !this.downed && this.alive && this.currentTarget !== null;
    if (canPrompt && this.currentTarget) {
      const screen = this.project(this.currentTarget.anchor);
      const info: PromptInfo = {
        verb: this.currentTarget.verb,
        kind: this.currentTarget.kind === 'livestock' ? 'enemy' : this.currentTarget.kind,
        anchor: this.currentTarget.anchor,
      };
      this.events.onPrompt?.(info, screen.x, screen.y, screen.visible);
    } else {
      this.events.onPrompt?.(null, 0, 0, false);
    }

    for (const avatar of this.remotes.values()) {
      if (!this.playing) {
        this.events.onRemoteTag?.(avatar.id, 0, 0, false, avatar.name, avatar.color);
        continue;
      }
      const screen = this.project(this.scratchA.set(avatar.x, 2.5, avatar.z));
      const onScreen = screen.visible && screen.x > -80 && screen.x < this.viewW + 80 && screen.y > -40 && screen.y < this.viewH + 80;
      this.events.onRemoteTag?.(avatar.id, screen.x, screen.y, onScreen, avatar.name, avatar.color);
    }
    this.updateChatBubbles();
  }

  /** Shows a local or teammate chat line as a yellow overhead bubble for 4 seconds. */
  sendChat(raw: string): boolean {
    const text = sanitizeChatText(raw);
    if (!text) return false;
    this.showChatBubble('local', text);
    this.events.onChatSend?.(text);
    return true;
  }

  /** Called when the network relays a teammate's chat line. */
  receiveRemoteChat(id: unknown, raw: unknown): void {
    if (typeof id !== 'string') return;
    const speaker = id.slice(0, 80);
    const text = sanitizeChatText(raw);
    if (!speaker || !text) return;
    this.showChatBubble(speaker, text);
  }

  private showChatBubble(id: string, text: string): void {
    if (!this.playing) return;
    this.chatBubbles.set(id, { text, until: performance.now() + 4000 });
    this.events.onChatBubble?.(id, text);
  }

  private updateChatBubbles(): void {
    if (this.chatBubbles.size === 0) return;
    const now = performance.now();
    for (const [id, entry] of this.chatBubbles) {
      if (now >= entry.until) {
        this.chatBubbles.delete(id);
        this.events.onChatAnchor?.(id, 0, 0, false);
        continue;
      }
      if (!this.playing) {
        this.events.onChatAnchor?.(id, 0, 0, false);
        continue;
      }
      if (id === 'local') {
        const p = this.character.root.position;
        this.chatScratch.set(p.x, 2.95, p.z);
      } else {
        const avatar = this.remotes.get(id);
        if (!avatar) {
          this.events.onChatAnchor?.(id, 0, 0, false);
          continue;
        }
        this.chatScratch.set(avatar.x, 2.95, avatar.z);
      }
      const screen = this.project(this.chatScratch);
      const onScreen =
        screen.visible &&
        screen.x > -100 &&
        screen.x < this.viewW + 100 &&
        screen.y > -70 &&
        screen.y < this.viewH + 90;
      this.events.onChatAnchor?.(id, screen.x, screen.y, onScreen);
    }
  }

  // ---------------------------------------------------------------------------
  // Hit / gather particles
  // ---------------------------------------------------------------------------

  private spawnSparks(origin: THREE.Vector3, color: number, count: number): void {
    this.sparkSystem.spawn(origin, color, count);
  }

  private updateSparks(dt: number): void {
    this.sparkSystem.update(dt);
  }

  // ---------------------------------------------------------------------------
  // Public read-only helpers, debug hooks and cleanup
  // ---------------------------------------------------------------------------

  /**
   * Builds the clean turntable used on the start screen: a shadow-catching
   * floor, a round stone pedestal with warm trim and a soft radial glow.
   * The real world is hidden while this rig is visible, so no trees, posts or
   * shadows can clip through the preview character.
   */
  private buildPreviewRig(): void {
    const rig = new THREE.Group();
    rig.name = 'CreatorTurntable';
    const { x, z } = SPAWN_POINTS[0];
    rig.position.set(x, 0, z);

    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(9, 56),
      gameMaterial(0x12231c, { roughness: 1 }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.3;
    floor.receiveShadow = true;
    rig.add(floor);

    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(1.42, 1.56, 0.14, 56),
      gameMaterial(0x1b2f26, { roughness: 0.92 }),
    );
    base.position.y = -0.23;
    base.receiveShadow = true;
    rig.add(base);

    const top = new THREE.Mesh(
      new THREE.CylinderGeometry(1.16, 1.28, 0.24, 56),
      gameMaterial(0x3d5344, { roughness: 0.88 }),
    );
    top.position.y = -0.12;
    top.receiveShadow = true;
    rig.add(top);

    const trimMat = gameMaterial(0xd6a04e, {
      roughness: 0.42,
      metalness: 0.45,
      emissive: 0x3a2308,
      emissiveIntensity: 0.55,
    });
    const trim = new THREE.Mesh(new THREE.TorusGeometry(1.02, 0.03, 8, 56), trimMat);
    trim.rotation.x = Math.PI / 2;
    trim.position.y = 0.012;
    rig.add(trim);
    const inner = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.013, 6, 40), trimMat);
    inner.rotation.x = Math.PI / 2;
    inner.position.y = 0.008;
    rig.add(inner);

    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const gradient = ctx.createRadialGradient(128, 120, 6, 128, 120, 128);
      gradient.addColorStop(0, 'rgba(122,168,134,0.72)');
      gradient.addColorStop(0.34, 'rgba(72,112,88,0.46)');
      gradient.addColorStop(0.68, 'rgba(28,52,41,0.24)');
      gradient.addColorStop(1, 'rgba(8,18,14,0)');
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, 256, 256);
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    this.previewBackdropTex = texture;
    const glow = new THREE.Mesh(
      new THREE.PlaneGeometry(34, 19),
      new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false, fog: false, toneMapped: false }),
    );
    glow.position.set(0, 2.6, -5.5);
    glow.renderOrder = -2;
    rig.add(glow);

    // Bright studio key and cool fill lights keep the creator hero clearly
    // readable. They live in the preview rig, so they switch off in the world.
    const previewKey = new THREE.DirectionalLight(0xfff2da, 3.6);
    previewKey.position.set(2.4, 5.6, 7.4);
    previewKey.target.position.set(0, 1.15, 0);
    rig.add(previewKey, previewKey.target);
    const previewFill = new THREE.DirectionalLight(0xcfe8ff, 1.8);
    previewFill.position.set(-3.6, 3.2, 5.4);
    previewFill.target.position.set(0, 1.05, 0);
    rig.add(previewFill, previewFill.target);

    rig.traverse((object) => {
      if (object instanceof THREE.Mesh) object.castShadow = false;
    });
    this.previewRig = rig;
    this.scene.add(rig);
  }

  /** Swaps between the real world (playing) and the isolated creator turntable. */
  private syncPreviewScene(): void {
    const preview = !this.playing;
    if (preview === this.previewActive) return;
    this.previewActive = preview;
    this.world.setVisible(!preview);
    this.previewRig.visible = preview;
    if (preview) {
      this.sceneRenderer.setEnvironmentManaged(false);
      const background = this.scene.background as THREE.Color;
      background.setHex(0x07120e);
      const fog = this.scene.fog as THREE.Fog;
      fog.color.setHex(0x07120e);
      fog.near = 70;
      fog.far = 160;
    } else {
      this.sceneRenderer.setEnvironmentManaged(true);
      this.sceneRenderer.updateZoneEnvironment(this.zoneId ?? 'village');
    }
  }

  /** True when the start-screen turntable is shown instead of the world. */
  get creatorTurntableActive(): boolean {
    return this.previewActive === true;
  }

  /** Current world graphics quality: clean Low or textured High. */
  get graphicsQuality(): 'low' | 'high' {
    return this.world.quality;
  }

  /** Switches world materials in place; player position and world state stay unchanged. */
  setGraphicsQuality(quality: 'low' | 'high'): void {
    this.world.setGraphicsQuality(quality);
  }

  /** Updates the live 3D creator preview before the player enters the world. */
  setPreviewAppearance(raw: CharacterAppearance): void {
    const appearance = sanitizeAppearance(raw);
    this.localProfile.appearance = appearance;
    this.character.setAppearance(appearance);
  }

  /** Spins the turntable preview from a horizontal pointer drag. */
  spinPreview(deltaX: number): void {
    this.previewSpin -= deltaX * 0.012;
  }

  /** Moves the close-up preview character to a screen anchor (fractions of the viewport). */
  setPreviewAnchor(x: number, y: number): void {
    this.previewAnchorX = Math.max(0.1, Math.min(0.9, x));
    this.previewAnchorY = Math.max(0.1, Math.min(0.9, y));
  }

  get previewYaw(): number {
    return this.cameraController.previewYaw;
  }

  get isPlaying(): boolean {
    return this.playing;
  }

  get isPaused(): boolean {
    return this.paused;
  }

  get localStats(): GameStats {
    return {
      wood: this.inventory.wood + this.inventory.oak + this.inventory.willow + this.inventory.yew + this.inventory.magic,
      ore: this.inventory.copper + this.inventory.tin + this.inventory.iron + this.inventory.mithril + this.inventory.runite,
      combatXp: this.skills.combat.xp,
    };
  }

  get currentZone(): ZoneId | null {
    return this.zoneId;
  }

  get partyInventory(): PartyInventory {
    return { ...this.inventory };
  }

  get partyUpgrades(): Upgrades {
    return cloneUpgrades(this.upgrades);
  }

  get wornState(): WornEquipment {
    return { ...this.worn };
  }

  get localAppearance(): CharacterAppearance {
    return { ...this.localProfile.appearance };
  }

  get partyCounters(): PartyCounters {
    return { ...this.counters };
  }

  get skillStates(): SkillsState {
    return cloneSkills(this.skills);
  }

  get weaponTier(): GearTier {
    return this.upgrades.sword;
  }

  get localHp(): number {
    return this.hp;
  }

  get localDowned(): boolean {
    return this.downed;
  }

  get remoteCount(): number {
    return this.remotes.size;
  }

  get remoteSnapshots(): Array<{ id: string; name: string; color: number; x: number; z: number; inWilderness: boolean }> {
    const list: Array<{ id: string; name: string; color: number; x: number; z: number; inWilderness: boolean }> = [];
    for (const avatar of this.remotes.values()) {
      list.push({
        id: avatar.id,
        name: avatar.name,
        color: avatar.color,
        x: avatar.x,
        z: avatar.z,
        inWilderness: this.isWilderness(avatar.x, avatar.z),
      });
    }
    return list;
  }

  get guardInfo(): { guarding: boolean; parryReady: boolean; cooldown: number; crit: boolean; window: number; reduction: number } {
    return {
      guarding: this.guardHeld && this.blockCooldown <= 0 && !this.downed,
      parryReady: this.blockPressClock >= 0 && this.blockPressClock <= this.parryWindow(),
      cooldown: this.blockCooldown,
      crit: this.nextCrit,
      window: this.parryWindow(),
      reduction: this.guardReduction(),
    };
  }

  get homeInfo(): { channeling: boolean; progress: number; cooldown: number } {
    return {
      channeling: this.homeChannel > 0,
      progress: this.homeChannel > 0 ? clamp(1 - this.homeChannel / HOME_CHANNEL_TIME, 0, 1) : 0,
      cooldown: this.homeCooldown,
    };
  }

  get inWilderness(): boolean {
    const p = this.character.root.position;
    return this.isWilderness(p.x, p.z);
  }

  get localPlayerName(): string {
    return this.localProfile.name;
  }

  get playerPosition(): THREE.Vector3 {
    return this.character.root.position.clone();
  }

  get playerFacing(): number {
    return this.facing;
  }

  /** Lower-body movement state (idle / running), independent from actions. */
  get moveState(): MoveState {
    return this.character.moveState;
  }

  /** Upper-body action state (none / attacking / blocking / interacting). */
  get actionState(): ActionState {
    return this.character.actionState;
  }

  get cameraInfo(): { yaw: number; pitch: number; distance: number } {
    return { yaw: this.cameraYaw, pitch: this.cameraPitch, distance: this.zoomTarget };
  }

  get currentPromptVerb(): string | null {
    return this.currentTarget?.verb ?? null;
  }

  get localAnimation(): AnimState {
    return this.character.animationState;
  }

  get localThemeCss(): string {
    return this.theme.css;
  }

  get maxRadius(): number {
    return CLEARING_RADIUS;
  }

  get bankState(): PartyInventory {
    return { ...this.bank };
  }

  /** True while the hero stands at a Bank Chest. */
  get nearBank(): boolean {
    return this.stationNear('bank') !== null;
  }

  get buffInfo(): ActiveBuffs {
    return { ...this.buffs };
  }

  get gateInfo(): { guildOpen: boolean; shortcutUnlocked: boolean; backpackUsed: number; backpackMax: number } {
    return {
      guildOpen: this.world.isGuildGateOpen(),
      shortcutUnlocked: this.shortcutUnlocked,
      backpackUsed: backpackUsed(this.inventory),
      backpackMax: BACKPACK_SLOTS,
    };
  }

  /** QA helper: live ranged combat state (arrows, lock ring, Ranged XP). */
  get rangedInfo(): {
    activeShots: number;
    targetRing: boolean;
    lockKind: string | null;
    arrows: number;
    bow: BowKind;
    rangedXp: number;
    rangedLevel: number;
    shotProgress: number;
    shotDistance: number;
    shotTarget: string | null;
  } {
    const active = this.arrowSystem.shots.filter((shot) => shot.active);
    const first = active[0] ?? null;
    return {
      activeShots: active.length,
      targetRing: this.targetRing.visible,
      lockKind: this.lockLivestock ? 'livestock' : this.lockEnemy ? 'enemy' : this.lockBossId ? 'boss' : this.lockRemoteId ? 'remote' : null,
      arrows: this.inventory.arrows,
      bow: this.upgrades.bow,
      rangedXp: this.skills.ranged.xp,
      rangedLevel: this.skills.ranged.level,
      shotProgress: first ? Math.min(1, first.elapsed / first.duration) : 0,
      shotDistance: first ? first.from.distanceTo(first.to) : 0,
      shotTarget: first
        ? first.livestock
          ? first.livestock.id
          : first.enemy
            ? first.enemy.kind
            : (first.bossId ?? first.remoteId ?? 'forward')
        : null,
    };
  }

  /** QA helper: pasture herd state. */
  get livestockInfo(): {
    visible: boolean;
    animals: Array<{ id: string; kind: string; x: number; z: number; hp: number; alive: boolean }>;
  } {
    return {
      visible: this.world.herd.group.visible,
      animals: this.world.herd.animals.map((animal) => ({
        id: animal.id,
        kind: animal.kind,
        x: Math.round(animal.x * 100) / 100,
        z: Math.round(animal.z * 100) / 100,
        hp: animal.hp,
        alive: animal.alive,
      })),
    };
  }

  /** Test hook: places the local hero at a world position (only while playing). */
  debugTeleport(x: number, z: number, yaw = this.facing): void {
    if (!this.playing || this.downed) return;
    this.character.root.position.set(x, 0, z);
    this.world.resolveMovement(this.character.root.position, 0, 0, PLAYER_RADIUS, true);
    this.facing = yaw;
    this.character.root.rotation.y = yaw;
    this.follow.set(this.character.root.position.x, 1.2, this.character.root.position.z);
    this.forceSend = true;
    this.updateLocation(false);
  }

  /** Test hook: sets skill levels directly. */
  debugSetSkills(levels: Partial<Record<SkillName, number>>): void {
    for (const skill of ['woodcutting', 'mining', 'crafting', 'combat', 'ranged', 'fishing', 'prayer'] as SkillName[]) {
      const level = levels[skill];
      if (typeof level !== 'number' || !Number.isFinite(level)) continue;
      this.skills[skill].level = clamp(Math.floor(level), 1, 99);
      this.skills[skill].xp = 0;
    }
    this.emitProgress();
  }

  /** Test hook: adds items to the shared pack. */
  debugGrant(items: Partial<PartyInventory>): void {
    for (const key of Object.keys(this.inventory) as Array<keyof PartyInventory>) {
      const amount = items[key];
      if (typeof amount !== 'number' || !Number.isFinite(amount)) continue;
      this.inventory[key] = clamp(this.inventory[key] + Math.floor(amount), 0, 9999);
    }
    this.emitProgress();
    this.emitPartyChanged();
  }

  /** Test hook: grants and equips a gear tier. */
  debugSetGear(slot: GearSlot, tier: GearTier): void {
    if (tier !== 'none' && !this.upgrades.owned[slot].includes(tier)) {
      this.upgrades.owned[slot].push(tier);
      this.upgrades.owned[slot].sort((a, b) => gearTierRank(a) - gearTierRank(b));
    }
    this.upgrades[slot] = tier;
    if (slot === 'sword') {
      this.worn.mainhand = tier === 'none' ? null : (`${tier}Sword` as InventoryKey);
      this.deriveUpgradesFromWorn();
      if (tier !== 'none') this.upgrades.sword = tier;
    }
    this.syncWeaponVisuals();
    this.emitProgress();
    this.emitPartyChanged();
  }

  /** Test hook: grants and equips a bow. */
  debugSetBow(tier: BowKind): void {
    if (tier !== 'none' && !this.upgrades.ownedBow.includes(tier)) {
      this.upgrades.ownedBow.push(tier);
      this.upgrades.ownedBow.sort((a, b) => bowRank(a) - bowRank(b));
    }
    this.worn.mainhand = tier === 'none' ? null : (`${tier}Bow` as InventoryKey);
    this.deriveUpgradesFromWorn();
    this.syncWeaponVisuals();
    this.emitProgress();
    this.emitPartyChanged();
  }

  /** Test hook: grants and equips a shield. */
  debugSetShield(tier: ShieldTier): void {
    if (tier !== 'none' && !this.upgrades.ownedShield.includes(tier)) {
      this.upgrades.ownedShield.push(tier);
      this.upgrades.ownedShield.sort((a, b) => shieldRank(a) - shieldRank(b));
    }
    this.worn.offhand = tier === 'none' ? null : (`${tier}Shield` as InventoryKey);
    this.deriveUpgradesFromWorn();
    this.syncWeaponVisuals();
    this.emitProgress();
    this.emitPartyChanged();
  }

  /** Test hook: damages a boss (host authority). */
  debugHitBoss(bossId: BossId, damage = 9999): boolean {
    const boss = this.world.getBoss(bossId);
    if (!boss || !boss.alive) return false;
    const died = boss.takeHit(clamp(Math.floor(damage), 1, 9999), 0, 1);
    if (died) this.handleBossDefeated(bossId, true);
    this.emitProgress();
    if (this.authority !== 'client') this.emitPartyChanged();
    this.updateBossBar(true);
    return died;
  }

  /** Test hook: restores every resource node, enemy and boss. */
  debugResetWorld(): void {
    this.world.resetAll();
    this.lastSlamSeqByBoss = zeroBossNumbers();
    this.lastDefeatedSeqByBoss = zeroBossNumbers();
    this.announcedTrophies.clear();
    this.hasPartySnapshot = false;
    this.groundDrops = [];
    this.chatBubbles.clear();
    this.updateBossBar(true);
    this.emitPartyChanged();
  }

  /** QA helpers for loot bags, chat bubbles and level-up tests. */
  get lootInfo(): { drops: GroundDrop[] } {
    return { drops: this.groundDrops.map((drop) => ({ ...drop })) };
  }

  get chatInfo(): Array<{ id: string; text: string; remainingMs: number }> {
    const now = performance.now();
    return Array.from(this.chatBubbles.entries()).map(([id, entry]) => ({
      id,
      text: entry.text,
      remainingMs: Math.max(0, Math.round(entry.until - now)),
    }));
  }

  debugGrantXp(skill: SkillName, amount: number): void {
    this.grantSkillXp(skill, amount);
    this.emitProgress();
  }

  dispose(): void {
    this.disposed = true;
    if (this.rafId !== 0) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
    this.clearRemotes();
    this.character.dispose();
    this.world.dispose();
    this.sparkSystem.dispose();
    this.arrowSystem.dispose();
    this.groundLoot.dispose();
    this.renderer.dispose();
  }
}
