import * as THREE from 'three';
import {
  BOSS_BY_ID,
  CAMPFIRE,
  CLEARING_RADIUS,
  DUNGEON_STATION_IDS,
  FACTION_BUILDINGS,
  GUILD_YARD,
  NAMED_NPCS,
  NAMED_NPC_BY_STATION,
  PASTURE,
  PLAYER_THEMES,
  SHORTCUT_GATE,
  SPAWN_POINTS,
  STATION_BY_ID,
  SUNVALE,
  STATIONS,
  VILLAGE_BUILDINGS,
  WILDERNESS_CENTER,
  WILDERNESS_RADIUS,
  ZONES,
  isInsideEnterableBuilding,
  type HeroTheme,
  type StationKind,
  type ZoneId,
} from './config';
import { DUNGEON_BY_ID, DUNGEON_DEFS, dungeonIdAtX, isRobotDungeonEntrance, type DungeonId, type DungeonRunMode } from './dungeons';
import { ROBOT_LAYOUT } from './robotLayout';
import type { GraphicsQuality } from './graphicsQuality';
import { npcSpeechPool } from './npcSpeech';
import { ACTION_STATE, PlayerCharacter, gameMaterial, type ActionState, type MoveState } from './Character';
import type { InputManager } from './Input';
import { Enemy } from './Enemy';
import { Boss } from './Boss';
import { clamp, damp, dampAngle } from './math';
import { SceneRenderer } from '../engine/SceneRenderer';
import { ArrowPool, SparkPool, type RangedShot, type Spark } from '../engine/ObjectPools';
import { CameraController } from '../engine/CameraController';
import { updateGltfActors, getNamedNpcActors } from '../engine/GltfLibrary';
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
  QUEST_BY_ID,
  LEGACY_QUEST_MAP,
  SPEED_POTION_MULT,
  STRENGTH_POTION_MULT,
  TREE_INFO,
  GEAR_SLOT_SKILL,
  GEAR_TIERS,
  SHIELD_INFO,
  SKILL_LABELS,
  MAX_SKILL_LEVEL,
  MASTERY_CAPE_BY_KEY,
  MASTERY_CAPE_LEVEL,
  hasMasteryCape,
  BOUNTY_BY_ID,
  AWAKEN_SLOTS,
  AWAKEN_DEFS,
  claimBountyReward,
  buyRenownCosmetic,
  awakenWeapon as applyAwakenWeapon,
  awakenBonus,
  SLAYER_TASKS,
  EQUIP_DEFS,
  armorSetBonus,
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
  type AwakenSlot,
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
  type QuestDef,
  type QuestMetric,
  type QuestObjectiveProgressView,
  type QuestProgressView,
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
  BUFF_ICONS,
  awakenSalvageCost,
  salvageGear as applySalvageGear,
  defaultBuffs,
  parryWindowFor,
  guardReductionFor,
  gearStats,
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
import { World, type InteractionTarget, type ResourceNode, type TiledLootChest } from './World';
import { ForageField, FORAGE_INFO, type ForageKind, type ForageNode } from './ForageField';
import { WorldEditor } from '../editor/worldEditor';
import { getActiveOverrides } from '../editor/worldOverrides';
import {
  damageSunvaleSheep,
  shearSunvaleSheep,
  spinSunvaleWheel,
  sunvaleSheepList,
  updateSunvaleFarm,
  type SunvaleSheep,
} from '../world/builders/sunvaleFarm';
import { isWaterAt, type LivestockAnimal } from './Livestock';
import type { WolfAnimal } from './Wildlife';
import { GroundLootSystem } from './GroundLoot';
import { FishingCast } from './FishingCast';
import {
  FISHING_BITE_WINDOW,
  FISHING_BONUS_XP_MULT,
  FISHING_CAST_MAX,
  FISHING_CAST_MIN,
  FISHING_HANG_DELAY,
  FISHING_REACH,
  hasFishingTool,
  rollFishingCatch,
  type FishingWaterKind,
} from './simulation/fishing';
import { getOverworldMap, tileNameAt, type TiledMap } from '../world/tiled/tiledMaps';
import { WATER_Y } from '../world/groundLayers';
import { DOCKS, distanceToWater, isOnDock, RIVER_SAMPLES, riverSignedDistance } from '../world/terrain';
import type { AmbienceSnapshot, SfxName } from '../audio/Sfx';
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
  onAmbience?: (snapshot: AmbienceSnapshot) => void;
  onChatBubble?: (id: string, text: string, persistent?: boolean) => void;
  onChatAnchor?: (id: string, x: number, y: number, visible: boolean) => void;
  onChatSend?: (text: string) => void;
  onGuard?: (state: {
    guarding: boolean;
    parryReady: boolean;
    cooldown: number;
    crit: boolean;
    stamina?: number;
    dodgeCooldown?: number;
    dodgeMax?: number;
    jet?: boolean;
  }) => void;
  onHomeTeleport?: (progress: number, active: boolean, cooldown: number) => void;
  /** Black fade overlay opacity (0..1) used by the 0.3s dungeon transitions. */
  onFade?: (opacity: number) => void;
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
const MAX_STAMINA = 100;
const SPRINT_MULT = 1.45;
const SPRINT_STAMINA_DRAIN = 16;
const CAMERA_DEFAULT_PITCH = 0.66;
const CAMERA_DEFAULT_DISTANCE = 19.5;
const CAMERA_MIN_ZOOM = 10;
const CAMERA_MAX_ZOOM = 24;
const CAMERA_MIN_PITCH = 0.42;
const CAMERA_MAX_PITCH = 1.08;
const CAMERA_TARGET_HEIGHT = 1.35;
const CAMERA_FAR = 1600;
const DODGE_STAMINA_COST = 25;
const DODGE_DISTANCE = 4.2;
const DODGE_TIME = 0.32;
const DODGE_COOLDOWN = 1.2;
const DODGE_IFRAMES = 0.28;
const JET_DISTANCE = 5.5;
const JET_COOLDOWN = 0.85;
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
  return { mossGiant: 0, stoneGolem: 0, goblinWarlord: 0, swampLich: 0, emberDragon: 0, chaosTitan: 0, arcWarden: 0, overlordPrime: 0, prototypeHarvester: 0, rogueTurretCore: 0 };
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
    renownMarks: upgrades.renownMarks,
    awakenCrystals: upgrades.awakenCrystals,
    bossKills: { ...upgrades.bossKills },
    bountyClaims: { ...upgrades.bountyClaims },
    titles: [...upgrades.titles],
    awaken: { ...upgrades.awaken },
  };
}

function isBowKindValue(value: unknown): value is BowKind {
  return value === 'none' || value === 'wooden' || value === 'oak' || value === 'willow';
}

function isShieldTierValue(value: unknown): value is ShieldTier {
  return value === 'none' || value === 'bronze' || value === 'iron' || value === 'steel' || value === 'mithril' || value === 'titanium';
}

function isGearSlot(value: unknown): value is GearSlot {
  return value === 'sword' || value === 'hatchet' || value === 'pickaxe';
}

function isGearTier(value: unknown): value is GearTier {
  return value === 'none' || value === 'bronze' || value === 'iron' || value === 'steel' || value === 'mithril' || value === 'titanium';
}

function isFoodKind(value: unknown): value is FoodKind {
  return (
    value === 'rations' ||
    value === 'cookedShrimp' ||
    value === 'cookedTrout' ||
    value === 'cookedLobster' ||
    value === 'cookedFish' ||
    value === 'cookedMeat' ||
    value === 'cookedVenison' ||
    value === 'heartyRation' ||
    value === 'roastShrimp' ||
    value === 'roastTrout' ||
    value === 'roastLobster' ||
    value === 'cookedSwordfish' ||
    value === 'berryPie' ||
    value === 'herbFishStew' ||
    value === 'spicedHuntersRoast'
  );
}

function isInventoryKeyValue(value: unknown): value is InventoryKey {
  return isInventoryKey(value);
}

function isWildlifeKind(kind: LivestockAnimal['kind']): boolean {
  return kind === 'deer' || kind === 'wolf' || kind === 'direWolf';
}

function livestockLevelFor(kind: LivestockAnimal['kind']): number {
  if (kind === 'deer') return 3;
  if (kind === 'wolf') return 6;
  if (kind === 'direWolf') return 14;
  if (kind === 'cow') return 2;
  return 1;
}

function wildlifeAimHeight(kind: LivestockAnimal['kind']): number {
  if (kind === 'deer') return 1.12;
  if (kind === 'direWolf') return 1.05;
  if (kind === 'wolf') return 0.86;
  if (kind === 'cow') return 0.95;
  return 0.5;
}

interface GuardSource {
  enemy?: Enemy;
  wolf?: WolfAnimal;
  bossId?: BossId;
  pvp?: boolean;
  remoteId?: string;
  /** Ranged projectile hit that a Deflector Shield can reflect on a Perfect Parry. */
  projectile?: boolean;
  /** Heavy boss AoE that bypasses Guard and Perfect Parry and must be dodged. */
  unblockable?: boolean;
}

const FISHING_SURFACE_Y = -0.10;
const FISHING_WAIT_MIN = 2.0;
const FISHING_WAIT_MAX = 4.0;
const FISHING_REACTION_WINDOW = 1.8;
const FISHING_RADIAL_SAMPLES = 16;
const FISHING_SAMPLE_DISTANCES = [1.5, 3.0, 4.5] as const;
const FISHING_CURSOR = "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='32' height='32' viewBox='0 0 32 32'%3E%3Cpath d='M4 28 22 4' stroke='%23d9b36c' stroke-width='3' stroke-linecap='round'/%3E%3Cpath d='M22 4c5 0 6 5 3 9' fill='none' stroke='%23eaf6ff' stroke-width='1.6'/%3E%3Ccircle cx='24' cy='15' r='2.6' fill='%23ff4438'/%3E%3C/svg%3E\") 4 28, pointer";
const HOME_CHANNEL_TIME = 5.0;
const HOME_COOLDOWN = 12.0;
const DUNGEON_FADE_TIME = 0.3;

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
  private buffs: ActiveBuffs = defaultBuffs();
  private buffEmitTimer = 0;
  private regenAccumulator = 0;
  private pendingPieBites = 0;
  private pieBiteTimer = 0;
  private questProgress: Record<string, number> = {};
  private questClaimed: Record<string, boolean> = {};
  private questAccepted: Record<string, boolean> = {};
  private questObjectives: Record<string, Record<string, number>> = {};
  /** Quest highlighted in the Quest Log; its giver is drawn on the Mini-Map and World Map. */
  trackedQuestId: string | null = null;
  private riftUnlocked = false;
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
  private hitStopRemaining = 0;
  private readonly levelUpBeams: Array<{ mesh: THREE.Mesh; age: number; life: number }> = [];
  private locationPvp = false;

  // Guard / parry, stamina and Dodge Roll state.
  private guardHeld = false;
  private blockPressClock = -1;
  private blockCooldown = 0;
  private nextCrit = false;
  private parryCounterBonus = 0;
  private stamina = MAX_STAMINA;
  private dodgeTime = 0;
  private dodgeTotal = DODGE_TIME;
  private dodgeDirX = 0;
  private dodgeDirZ = 1;
  private dodgeDistance = DODGE_DISTANCE;
  private dodgeCooldown = 0;
  private dodgeCooldownMax = DODGE_COOLDOWN;
  private dodgeInvuln = 0;
  private jetDashing = false;
  private jetTrailTimer = 0;
  private forage!: ForageField;
  private editor!: WorldEditor;
  private lastGuardKey = '';
  private parryRing: THREE.Mesh;
  private parryRingClock = 0;

  // Landing backdrop and isolated creator turntable shown while not in the world.
  private previewRig!: THREE.Group;
  private previewBackdropTex: THREE.CanvasTexture | null = null;
  private previewStage: 'auth' | 'creator' = 'auth';
  private previewMode: 'auth' | 'creator' | 'playing' | null = null;

  // Home teleport channel.
  private homeChannel = 0;
  private homeCooldown = 0;
  private lastHomeKey = '';

  // Instanced dungeon state and 0.3s fade transition.
  private dungeonId: DungeonId | null = null;
  private robotDungeonMode: DungeonRunMode = 'normal';
  private robotChestOpened = new Set<string>();
  private robotDungeonNodeReadyAt = new Map<string, number>();
  private robotNodeReadyAt = new Map<string, number>();
  private robotDataCaches = new Set<string>();
  private harvesterTimer = 0;
  private gauntletFloor = 0;
  private gauntletCharge = 0;
  private transition: { phase: 'out' | 'in'; t: number; action: () => void } | null = null;
  private fadeOpacity = 0;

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
  private weaponSwingCooldown = 0;
  private parrySeq = 0;
  private lastSafePos = { x: SPAWN_POINTS[0].x, z: SPAWN_POINTS[0].z, yaw: SPAWN_POINTS[0].yaw };
  private attackMode: 'none' | 'combat' | 'ranged' | 'gather' = 'none';
  private pendingHit = false;
  private pendingRanged: {
    enemy: Enemy | null;
    bossId: BossId | null;
    remoteId: string | null;
    livestock: LivestockAnimal | null;
    sheepIndex: number | null;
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
  // Water fishing: cast line, bobber, "!" bite window and catch reeling.
  private readonly fishingView: FishingCast;
  private fishingPhase: 'idle' | 'waiting' | 'bite' | 'hanging' = 'idle';
  private fishingTimer = 0;
  private fishingX = 0;
  private fishingZ = 0;
  private fishingKind: FishingWaterKind = 'river';
  private readonly fishingAnchor = new THREE.Vector3();
  private readonly fishingScratch = new THREE.Vector3();
  private readonly fishingCandidate = { x: 0, z: 0, kind: 'river' as FishingWaterKind };
  private fishingSearchX = NaN;
  private fishingSearchZ = NaN;
  private fishingSearchResult = false;
  private readonly fishingRaycaster = new THREE.Raycaster();
  private readonly fishingRayHit = new THREE.Vector3();
  private readonly fishingWaterPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -FISHING_SURFACE_Y);
  private fishingHoverCursor = false;
  private forceSend = false;
  private sendTimer = 0;

  // Ground loot bags and overhead chat bubbles.
  private groundLoot: GroundLootSystem;
  private groundDrops: GroundDrop[] = [];
  private dropSeq = 0;
  private readonly dropAnchor = new THREE.Vector3();
  private readonly chatScratch = new THREE.Vector3();
  private readonly chatBubbles = new Map<string, { text: string; until: number }>();
  private readonly npcBubbleAnchors = new Map<string, { x: number; z: number; y: number }>();
  private readonly npcBubbleNearby = new Set<string>();
  private readonly npcLastLine = new Map<string, string>();
  private npcWorkReturnAt = 0;
  private npcWorkStation = '';
  private unlimitedGp = false;

  private remotes = new Map<string, RemoteAvatar>();
  private readonly contactShadowScratch: Array<{ x: number; z: number; diameter: number }> = [];
  private readonly sceneRenderer: SceneRenderer;
  private readonly cameraController: CameraController;
  private readonly sparkSystem: SparkPool;
  private readonly arrowSystem: ArrowPool;
  private readonly statusClock = new FixedStepClock(0.1, 3);

  /** Number of fixed 100ms status-effect ticks run (QA helper). */
  get statusTicks(): number {
    return this.statusClock.ticks;
  }

  /** Active instanced dungeon, or null while in the overworld (QA helper). */
  get activeDungeon(): DungeonId | null {
    return this.dungeonId;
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
    this.camera.far = CAMERA_FAR;
    this.camera.updateProjectionMatrix();
    this.cameraController = new CameraController();

    this.world = new World(this.scene);
    this.world.wildlife.onPlayerHit = (damage, fromX, fromZ, wolf) => {
      this.damagePlayer(damage, fromX, fromZ, { wolf });
    };
    this.forage = new ForageField(this.scene, (x, z) => this.world.canWalk(x, z));
    this.applyInitialWorldOverrides();
    this.buildPreviewRig();
    this.sparkSystem = new SparkPool(this.scene);
    this.arrowSystem = new ArrowPool(this.scene);
    this.groundLoot = new GroundLootSystem(this.scene);
    this.fishingView = new FishingCast();
    this.scene.add(this.fishingView.root);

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
    // The sign-in landing shows the scenic village only; the hero and pedestal
    // stay hidden until the player advances to the creator stage.
    this.previewRig.visible = false;
    this.character.root.visible = false;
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
    this.input.onDodgePressed = () => this.handleDodgePressedImmediate();

    this.editor = new WorldEditor({
      canvas: this.canvas,
      camera: this.camera,
      scene: this.scene,
      world: this.world,
      forage: this.forage,
      input: this.input,
      canEnter: () => this.playing && this.alive && !this.downed && !this.dungeonId && this.zoneId !== 'robot',
      notify: (message) => this.events.onToast?.(message),
    });

    this.rafId = window.requestAnimationFrame(this.loop);
  }

  /** Compiles all world materials and uploads all textures while boot screen shows. */
  prewarmScene(): { materials: number; textures: number } {
    return this.sceneRenderer.prewarmScene();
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

  /** Applies the loaded non-destructive override patch to world resources, props and forage bushes. */
  private applyInitialWorldOverrides(): void {
    const overrides = getActiveOverrides();
    this.world.applyWorldOverrides(overrides);
    for (const item of overrides.added) {
      if (!item.prefab.startsWith('bush:')) continue;
      const kind = item.prefab.slice(5) as ForageKind;
      if (!(kind in FORAGE_INFO)) continue;
      this.forage.addPlacedBush(item.uid, kind, item.x, item.z, item.rotY);
    }
    const forageById = (id: string): ForageNode | undefined => {
      if (!id.startsWith('forage-')) return undefined;
      const index = Number(id.slice(7));
      return this.forage.editorNodes().find((node) => node.index === index && !this.forage.editorIsPlaced(node));
    };
    for (const [id, transform] of Object.entries(overrides.moved)) {
      const node = forageById(id);
      if (node) this.forage.editorMoveNode(node, transform.x, transform.z, transform.rotY);
    }
    for (const id of overrides.hidden) {
      const node = forageById(id);
      if (node) this.forage.editorSetHidden(node, true);
    }
  }

  startPlaying(profile: PlayerProfile, slot: number, resetProgress = true, savedData?: unknown): void {
    if (this.editor?.active) this.editor.deactivate();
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
      this.questAccepted = {};
      this.questObjectives = {};
      this.riftUnlocked = false;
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
    this.buffs = defaultBuffs();
    this.regenAccumulator = 0;
    this.pendingPieBites = 0;
    this.pieBiteTimer = 0;
    this.clearLock();
    this.buffEmitTimer = 0;
    this.world.setGuildGateOpen(false);
    this.world.setRiftGateOpen(this.riftUnlocked);
    this.world.setShortcutGateOpen(this.shortcutUnlocked);
    this.world.setActiveDungeon(null);
    this.sceneRenderer.setUndergroundBackdrop(false);
    this.world.setActiveRobotWorld(false);
    this.dungeonId = null;
    this.robotDungeonMode = 'normal';
    this.robotChestOpened.clear();
    this.robotDungeonNodeReadyAt.clear();
    this.robotNodeReadyAt.clear();
    this.robotDataCaches.clear();
    this.harvesterTimer = 0;
    this.gauntletFloor = 0;
    this.gauntletCharge = 0;
    this.transition = null;
    this.setFade(0);
    this.attackSeq = 0;
    this.weaponSwingCooldown = 0;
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
    this.parryCounterBonus = 0;
    this.stamina = MAX_STAMINA;
    this.dodgeTime = 0;
    this.dodgeCooldown = 0;
    this.dodgeInvuln = 0;
    this.jetDashing = false;
    this.forage.reset(this.elapsed);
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
    this.stopFishing();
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
    this.cameraPitch = CAMERA_DEFAULT_PITCH;
    this.zoomTarget = CAMERA_DEFAULT_DISTANCE;
    this.cameraZoom = CAMERA_DEFAULT_DISTANCE;
    this.follow.set(spawn.x, CAMERA_TARGET_HEIGHT, spawn.z);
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
    this.events.onHp?.(this.hp, this.maxHp());
    this.events.onDowned?.(false);
    this.updateLocation(true);
    this.updateBossBar(true);
    this.emitLocalState();
    if (resetProgress && savedData) this.applySaveData(savedData);
    this.syncNpcMarkers();
  }

  /** Current durable character snapshot sent to D1 on saves and checkpoints. */
  getSaveData(): SaveData {
    const pos = this.character.root.position;
    const safe = pos.x > 1000 || isInWilderness(pos.x, pos.z)
      ? this.lastSafePos
      : { x: pos.x, z: pos.z, yaw: this.facing };
    return {
      version: 1,
      appearance: { ...this.localProfile.appearance },
      skills: cloneSkills(this.skills),
      gp: Math.max(0, Math.min(99_999_999, Math.floor(this.inventory.coins))),
      inventory: { ...this.inventory },
      worn_equipment: { ...this.worn },
      bank: { ...this.bank },
      quests: {
        progress: { ...this.questProgress },
        claimed: { ...this.questClaimed },
        accepted: { ...this.questAccepted },
        objectives: Object.fromEntries(
          Object.entries(this.questObjectives).map(([id, objectives]) => [id, { ...objectives }]),
        ),
        riftUnlocked: this.riftUnlocked,
      },
      last_safe_pos: { ...safe },
      upgrades: cloneUpgrades(this.upgrades),
      counters: { ...this.counters },
      shortcut_unlocked: this.shortcutUnlocked,
      rift_unlocked: this.riftUnlocked,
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
    if (Number.isFinite(gp)) this.inventory.coins = clamp(Math.floor(gp), 0, 99_999_999);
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
    this.questAccepted = {};
    this.questObjectives = {};
    const questsRaw = (value.quests && typeof value.quests === 'object' ? value.quests : {}) as Record<string, unknown>;
    const progressRaw = (questsRaw.progress && typeof questsRaw.progress === 'object' ? questsRaw.progress : {}) as Record<string, unknown>;
    const claimedRaw = (questsRaw.claimed && typeof questsRaw.claimed === 'object' ? questsRaw.claimed : {}) as Record<string, unknown>;
    const acceptedRaw = (questsRaw.accepted && typeof questsRaw.accepted === 'object' ? questsRaw.accepted : {}) as Record<string, unknown>;
    const objectivesRaw = (questsRaw.objectives && typeof questsRaw.objectives === 'object' ? questsRaw.objectives : {}) as Record<string, unknown>;

    // New-format saves first, then migrate legacy quest ids without losing progress.
    for (const def of QUESTS) {
      const savedObjectives = (objectivesRaw[def.id] && typeof objectivesRaw[def.id] === 'object'
        ? objectivesRaw[def.id]
        : {}) as Record<string, unknown>;
      const objectives: Record<string, number> = {};
      for (const objective of def.objectives) {
        const rawCount = Number(savedObjectives[objective.id]);
        objectives[objective.id] = Number.isFinite(rawCount) ? clamp(Math.floor(rawCount), 0, objective.target) : 0;
      }
      const legacyProgress = Number(progressRaw[def.id]);
      if (Number.isFinite(legacyProgress) && legacyProgress > 0 && def.objectives.length === 1 && (objectives[def.objectives[0].id] ?? 0) === 0) {
        objectives[def.objectives[0].id] = clamp(Math.floor(legacyProgress), 0, def.objectives[0].target);
      }
      this.questObjectives[def.id] = objectives;
      const sum = def.objectives.reduce((total, objective) => total + (objectives[objective.id] ?? 0), 0);
      this.questProgress[def.id] = clamp(sum, 0, def.objectives.reduce((total, objective) => total + objective.target, 0));
      this.questClaimed[def.id] = Boolean(claimedRaw[def.id]);
      this.questAccepted[def.id] = Boolean(acceptedRaw[def.id]) || this.questClaimed[def.id];
    }
    let legacyRift = false;
    for (const [legacyId, newId] of Object.entries(LEGACY_QUEST_MAP)) {
      const legacyClaimed = Boolean(claimedRaw[legacyId]);
      const legacyProgress = Number(progressRaw[legacyId]);
      if (!legacyClaimed && !(Number.isFinite(legacyProgress) && legacyProgress > 0)) continue;
      const def = QUEST_BY_ID.get(newId);
      if (!def) continue;
      if (legacyClaimed) this.questClaimed[newId] = true;
      this.questAccepted[newId] = true;
      if (def.objectives.length === 1) {
        const objective = def.objectives[0];
        const target = legacyClaimed ? objective.target : clamp(Math.floor(legacyProgress), 0, objective.target);
        this.questObjectives[newId][objective.id] = Math.max(this.questObjectives[newId][objective.id] ?? 0, target);
      } else if (legacyClaimed) {
        for (const objective of def.objectives) this.questObjectives[newId][objective.id] = objective.target;
      }
      if (legacyId === 'lattice_5') legacyRift = true;
    }
    for (const def of QUESTS) {
      this.questProgress[def.id] = def.objectives.reduce(
        (total, objective) => total + clamp(this.questObjectives[def.id][objective.id] ?? 0, 0, objective.target),
        0,
      );
    }
    this.shortcutUnlocked = Boolean(value.shortcut_unlocked ?? questsRaw.shortcutUnlocked) || this.questClaimed['q4_vault_vanguard'];
    this.riftUnlocked = Boolean(value.rift_unlocked ?? questsRaw.riftUnlocked) || legacyRift || this.questClaimed['q9_opening_conduit'];
    this.world.setShortcutGateOpen(this.shortcutUnlocked);
    this.world.setRiftGateOpen(this.riftUnlocked);
    this.syncNpcMarkers();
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
    this.follow.set(this.character.root.position.x, CAMERA_TARGET_HEIGHT, this.character.root.position.z);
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
    this.weaponSwingCooldown = 0;
    this.attackMode = 'none';
    this.pendingHit = false;
    this.aimedEnemy = null;
    this.aimedBoss = null;
    this.aimedRemoteId = null;
    this.guardHeld = false;
    this.blockPressClock = -1;
    this.blockCooldown = 0;
    this.nextCrit = false;
    this.parryCounterBonus = 0;
    this.stamina = MAX_STAMINA;
    this.dodgeTime = 0;
    this.dodgeCooldown = 0;
    this.dodgeInvuln = 0;
    this.jetDashing = false;
    this.dodgeDirX = 0;
    this.dodgeDirZ = 1;
    this.homeChannel = 0;
    this.clearRangedShot();
    this.character.setGuarding(false);
    this.parryRing.visible = false;
    this.hp = MAX_HP;
    this.buffs = defaultBuffs();
    this.regenAccumulator = 0;
    this.pendingPieBites = 0;
    this.pieBiteTimer = 0;
    this.groundDrops = [];
    this.chatBubbles.clear();
    this.clearLock();
    this.buffEmitTimer = 0;
    this.world.setGuildGateOpen(false);
    this.world.setRiftGateOpen(this.riftUnlocked);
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
      this.stopFishing();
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
    const tier = (['titanium', 'mithril', 'steel', 'iron', 'bronze'] as GearTier[]).find((t) => key.startsWith(t));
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
    // Serrated Cleaver trades swing weight for a faster attack cycle.
    if (gear.mainhand === 'serratedCleaver') {
      this.character.attackDuration = 0.4;
      this.character.hitTime = 0.18;
    } else {
      this.character.attackDuration = 0.52;
      this.character.hitTime = 0.25;
    }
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
    if (shop !== 'store' && shop !== 'quartermaster' && shop !== 'provisioner' && shop !== 'fletching' && shop !== 'mastery' && shop !== 'tech') return;
    if (this.stationNear(shop === 'tech' ? 'tech_vendor' : shop === 'provisioner' ? 'dwarf_provisioner' : shop) === null) {
      const hint = shop === 'store' ? 'General Store' : shop === 'quartermaster' ? 'Dwarf Armorer' : shop === 'provisioner' ? 'Dwarven Provisioner' : shop === 'mastery' ? 'Skill Guild Yard' : shop === 'tech' ? 'Tech Vendor' : 'Ranger Bench';
      this.floatAbovePlayer(`Too far from the ${hint}`, 'info');
      this.events.onToast?.(`Walk to the ${hint} to buy or sell`);
      return;
    }
    if (direction === 'buy' && !SHOP_DEFS[shop].some((entry) => entry.key === rawKey)) return;
    if (direction === 'buy' && shop === 'mastery') {
      const cape = MASTERY_CAPE_BY_KEY[rawKey as InventoryKey];
      if (!cape) return;
      if (this.skills[cape.skill].level < MASTERY_CAPE_LEVEL) {
        const message = `Requires ${SKILL_LABELS[cape.skill]} Lv ${MASTERY_CAPE_LEVEL}`;
        this.floatAbovePlayer(message, 'info');
        this.events.onToast?.(`${cape.label} unlocks at ${SKILL_LABELS[cape.skill]} Lv ${MASTERY_CAPE_LEVEL}`);
        return;
      }
    }
    const result = applyShopTrade(direction, shop, rawKey, amount, this.inventory);
    if (result.ok) this.enforceUnlimitedGp();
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

  /** Claims one repeatable Co-Op Bounty at a Bounty Board (Emberwood Village or Scrapyard Outpost). */
  claimBounty(id: string): void {
    if (!this.playing || !this.alive || this.downed) return;
    if (this.stationNear('bounty') === null && this.stationNear('robot_bounty_board') === null) {
      this.floatAbovePlayer('Too far from a Bounty Board', 'info');
      this.events.onToast?.('Read a Co-Op Bounty Board at Emberwood Village or Scrapyard Sanctuary');
      return;
    }
    const def = BOUNTY_BY_ID.get(String(id || ''));
    if (!def) return;
    const result = claimBountyReward(def, this.upgrades, this.counters);
    if (!result.ok) {
      this.floatAbovePlayer(result.reason ?? 'Bounty not complete', 'info');
      return;
    }
    this.floatAbovePlayer(`+${result.marks} Renown Marks · +${result.crystals} Awakening Crystal${result.crystals === 1 ? '' : 's'}`, 'gold');
    if (result.title) {
      this.floatAbovePlayer(`Title unlocked: ${result.title}`, 'xp');
      this.events.onToast?.(`Bounty claimed — title unlocked: ${result.title}`);
    } else {
      this.events.onToast?.(`Bounty claimed: +${result.marks} Renown Marks, +${result.crystals} Awakening Crystals`);
    }
    this.events.onSfx?.('levelup');
    const pos = this.character.root.position;
    this.spawnSparks(this.scratchA.set(pos.x, 1.4, pos.z), 0xffd36e, 10);
    if (this.authority === 'client') this.events.onPartyAction?.({ kind: 'claim-bounty', id: def.id });
    else this.emitPartyChanged();
    this.emitProgress();
  }

  /** Buys an exclusive Renown cosmetic cape/title with Renown Marks. */
  buyRenownCosmetic(rawKey: string): void {
    if (!this.playing || !this.alive || this.downed) return;
    if (this.stationNear('bounty') === null && this.stationNear('robot_bounty_board') === null) {
      this.floatAbovePlayer('Too far from a Bounty Board', 'info');
      return;
    }
    const result = buyRenownCosmetic(String(rawKey || ''), this.upgrades, this.inventory);
    if (!result.ok) {
      this.floatAbovePlayer(result.reason ?? 'Renown reward unavailable', 'info');
      if (result.reason === 'Backpack full (28 slots)') this.events.onToast?.(result.reason);
      return;
    }
    this.floatAbovePlayer(`Renown reward unlocked${result.title ? ` · Title: ${result.title}` : ''}`, 'gold');
    this.events.onToast?.(`Renown exchange: ${itemLabel(rawKey as InventoryKey)}${result.title ? ` · Title unlocked: ${result.title}` : ''}`);
    this.events.onSfx?.('coin');
    if (this.authority === 'client') this.events.onPartyAction?.({ kind: 'buy-renown', key: rawKey });
    else this.emitPartyChanged();
    this.emitProgress();
  }

  /** Spends a Weapon Awakening Crystal at an Anvil / Cyber-Forge (+1 to +3). */
  awakenWeapon(slot: AwakenSlot): void {
    if (!this.playing || !this.alive || this.downed) return;
    if (!AWAKEN_SLOTS.includes(slot)) return;
    if (this.stationNear('anvil') === null && this.stationNear('cyber') === null) {
      this.floatAbovePlayer('Too far from an Anvil', 'info');
      this.events.onToast?.('Visit a Smithing Anvil or Cyber-Forge to awaken a weapon');
      return;
    }
    const result = applyAwakenWeapon(slot, this.upgrades, this.inventory);
    if (!result.ok) {
      this.floatAbovePlayer(result.reason ?? 'Awakening failed', 'info');
      if (result.reason?.includes('Metal Scraps') || result.reason?.includes('Aether Dust')) this.events.onToast?.(result.reason);
      return;
    }
    const level = this.upgrades.awaken[slot];
    const def = AWAKEN_DEFS[slot];
    this.floatAbovePlayer(`${def.label} awakened to +${level}`, 'xp');
    this.events.onToast?.(`${def.label} Awakened +${level} — ${def.effect}`);
    this.events.onSfx?.('levelup');
    const pos = this.character.root.position;
    this.spawnSparks(this.scratchA.set(pos.x, 1.4, pos.z), 0x7df3ff, 10);
    if (this.authority === 'client') this.events.onPartyAction?.({ kind: 'awaken-weapon', slot });
    else this.emitPartyChanged();
    this.emitProgress();
  }

  /** Dismantles one unwanted weapon, armor or shield at an Anvil / Cyber-Forge. */
  salvageGear(rawKey: string): void {
    if (!this.playing || !this.alive || this.downed) return;
    if (this.stationNear('anvil') === null && this.stationNear('cyber') === null) {
      this.floatAbovePlayer('Too far from an Anvil', 'info');
      this.events.onToast?.('Visit a Smithing Anvil or Cyber-Forge to dismantle gear');
      return;
    }
    const result = applySalvageGear(String(rawKey || ''), this.inventory);
    if (!result.ok) {
      this.floatAbovePlayer(result.reason ?? 'Cannot dismantle that item', 'info');
      if (result.reason?.includes('Backpack')) this.events.onToast?.(result.reason);
      return;
    }
    const label = itemLabel(rawKey as InventoryKey);
    const gained = `+${result.metalScraps} Metal Scraps${result.aetherDust ? ` · +${result.aetherDust} Aether Dust` : ''}`;
    this.floatAbovePlayer(`Dismantled ${label}`, 'info');
    this.events.onToast?.(`Dismantled ${label}: ${gained}`);
    this.events.onSfx?.('pick');
    const pos = this.character.root.position;
    this.spawnSparks(this.scratchA.set(pos.x, 1.2, pos.z), 0xffd36e, 6);
    if (this.authority === 'client') this.events.onPartyAction?.({ kind: 'salvage', key: rawKey });
    else this.emitPartyChanged();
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
        if (result.resource === 'ore' && result.key === 'copper') this.advanceQuest('mineCopper', result.amount);
        else if (result.resource === 'ore' && result.key === 'tin') this.advanceQuest('mineTin', result.amount);
        else if (result.resource === 'ore' && result.key === 'iron') this.advanceQuest('mineIron', result.amount);
        else if (result.resource === 'ore' && result.key === 'mithril') this.advanceQuest('mineMithril', result.amount);
        break;
      }
      case 'fish-catch': {
        const key = String(action.key || '');
        if (!isInventoryKeyValue(key)) return;
        if (addInventory(this.inventory, key, 1) <= 0) return;
        this.counters.fish += 1;
        break;
      }
      case 'station': {
        const recipe = findRecipe(String(action.recipeId));
        if (!recipe) return;
        const result = applyStationRecipe(recipe, this.inventory, this.upgrades, this.counters, null, true);
        if (!result.ok) return;
        this.trackRecipeObjectives(recipe);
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
        if (action.shop !== 'store' && action.shop !== 'quartermaster' && action.shop !== 'provisioner' && action.shop !== 'fletching' && action.shop !== 'mastery' && action.shop !== 'tech') return;
        if (action.shop === 'mastery' && action.direction === 'buy' && !MASTERY_CAPE_BY_KEY[String(action.key || '') as InventoryKey]) return;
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
        this.inventory.coins = Math.min(99_999_999, this.inventory.coins + task.coins);
        break;
      }
      case 'coins': {
        const amount = clamp(Math.floor(Number(action.amount) || 0), 0, 200);
        if (amount <= 0) return;
        this.inventory.coins = Math.min(99_999_999, this.inventory.coins + amount);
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
      case 'claim-bounty': {
        const def = BOUNTY_BY_ID.get(String(action.id || ''));
        if (def) claimBountyReward(def, this.upgrades, this.counters);
        break;
      }
      case 'buy-renown': {
        buyRenownCosmetic(String(action.key || ''), this.upgrades, this.inventory);
        break;
      }
      case 'awaken-crystals': {
        const amount = clamp(Math.floor(Number(action.amount) || 0), 1, 3);
        this.upgrades.awakenCrystals = Math.min(9999, this.upgrades.awakenCrystals + amount);
        break;
      }
      case 'awaken-weapon': {
        const slot = String(action.slot || '') as AwakenSlot;
        if (AWAKEN_SLOTS.includes(slot)) applyAwakenWeapon(slot, this.upgrades, this.inventory);
        break;
      }
      case 'salvage': {
        applySalvageGear(String(action.key || ''), this.inventory);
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
            projectile: net.hitProjectile,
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
          : recipeStation === 'anvil'
            ? station.recipe === 'anvil' || station.recipe === 'cyber' || station.id === 'cyber_forge'
            : recipeStation === 'furnace'
              ? station.recipe === 'furnace' || station.recipe === 'cyber' || station.id === 'cyber_forge'
              : recipeStation === 'cyber'
                ? station.recipe === 'cyber' || station.id === 'cyber_forge'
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
    if (this.stationNear('bank') === null && this.stationNear('iron_bank_chest') === null) {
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
      this.enforceUnlimitedGp();
      this.floatAbovePlayer(`Banked ${move} ${itemLabel(key)}`, 'info');
      this.advanceQuest('bankDeposit', 1);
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
      this.enforceUnlimitedGp();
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

  // ---------------------------------------------------------------------------
  // Developer & Testing Tools (Settings modal)
  // ---------------------------------------------------------------------------

  /** Unlimited GP: keeps the pouch topped up at 99,999,999 GP. */
  setUnlimitedGp(enabled: boolean): void {
    this.unlimitedGp = enabled;
    if (enabled) this.inventory.coins = 99_999_999;
    this.emitProgress();
    this.emitPartyChanged();
    this.events.onToast?.(enabled ? 'Unlimited GP enabled · 99,999,999 GP' : 'Unlimited GP disabled');
  }

  isUnlimitedGp(): boolean {
    return this.unlimitedGp;
  }

  /** Quick developer top-up button (+1,000,000 GP). */
  addDeveloperGp(amount = 1_000_000): void {
    if (this.unlimitedGp) {
      this.inventory.coins = 99_999_999;
    } else {
      this.inventory.coins = Math.min(99_999_999, Math.max(0, Math.floor(this.inventory.coins + amount)));
    }
    this.emitProgress();
    this.emitPartyChanged();
    this.events.onToast?.(`+${amount.toLocaleString('en-US')} GP · ${Math.floor(this.inventory.coins).toLocaleString('en-US')} GP`);
  }

  private enforceUnlimitedGp(): void {
    if (this.unlimitedGp && this.inventory.coins < 99_999_999) this.inventory.coins = 99_999_999;
  }

  /** Max All Skills · Lv 99: every skill hits 99 and combat resources refill. */
  maxAllSkillsDeveloper(): void {
    const base = createSkills();
    for (const key of Object.keys(base) as SkillName[]) {
      base[key].level = 99;
      base[key].xp = 0;
    }
    this.skills = base;
    this.hp = this.maxHp();
    this.stamina = MAX_STAMINA;
    this.buffs.prayer = PRAYER_BUFF_TIME;
    this.syncNpcMarkers();
    this.syncWeaponVisuals();
    this.forceSend = true;
    this.emitHp();
    this.emitGuard(true);
    this.emitProgress();
    this.emitPartyChanged();
    this.events.onToast?.('Developer: all skills set to Lv 99 · HP, Stamina, Mana and Prayer restored');
    this.events.onSaveCheckpoint?.('level-up');
  }

  private clearCombatState(): void {
    this.stopFishing();
    this.pendingHit = false;
    this.pendingRanged = null;
    this.attackMode = 'none';
    this.character.cancelAction();
    this.currentTarget = null;
    this.lockEnemy = null;
    this.lockBossId = null;
    this.lockLivestock = null;
    this.lockRemoteId = null;
    this.aimedEnemy = null;
    this.aimedBoss = null;
    this.aimedLivestock = null;
    if (this.guardHeld) {
      this.guardHeld = false;
      this.blockPressClock = -1;
      this.character.setGuarding(false);
      this.emitGuard(true);
    }
    for (const enemy of this.world.enemies) enemy.disengage();
  }

  /** Developer fast travel: enter The Iron Lattice entry nexus cleanly. */
  teleportToIronLatticeDeveloper(): void {
    if (!this.playing || !this.alive || this.downed || this.transition) return;
    this.clearCombatState();
    if (this.world.activeRobot) {
      this.relocatePlayer(ROBOT_LAYOUT.spawn.x, ROBOT_LAYOUT.spawn.z, ROBOT_LAYOUT.spawn.yaw);
      this.events.onToast?.('Developer teleport: The Iron Lattice entry nexus');
      return;
    }
    this.startDungeonTransition(() => {
      this.world.setActiveDungeon(null);
      this.sceneRenderer.setUndergroundBackdrop(false);
      this.world.setActiveRobotWorld(true);
      this.relocatePlayer(ROBOT_LAYOUT.spawn.x, ROBOT_LAYOUT.spawn.z, ROBOT_LAYOUT.spawn.yaw);
      this.events.onToast?.('Developer teleport: The Iron Lattice entry nexus');
    });
  }

  /** Developer fast travel: back to Emberwood Village Plaza with combat cleared. */
  teleportToEmberwoodDeveloper(): void {
    if (!this.playing || !this.alive || this.downed || this.transition) return;
    this.clearCombatState();
    const spawn = SPAWN_POINTS[0];
    const arrive = (): void => {
      if (this.world.activeRobot) this.world.setActiveRobotWorld(false);
      this.world.setActiveDungeon(null);
      this.sceneRenderer.setUndergroundBackdrop(false);
      this.relocatePlayer(spawn.x, spawn.z, spawn.yaw);
      this.events.onToast?.('Developer teleport: Emberwood Village Plaza');
    };
    if (this.dungeonId || this.world.activeRobot) {
      this.startDungeonTransition(arrive);
    } else {
      arrive();
    }
  }

  private sunvaleSheepPositions(): Array<{ x: number; z: number }> {
    return sunvaleSheepList().map((sheep) => ({ x: sheep.x, z: sheep.z }));
  }

  /** Shears the nearest living Sunvale sheep for 1 Raw Wool and +15 Crafting XP. */
  private tryShearNearbySheep(showMiss: boolean): boolean {
    const pos = this.character.root.position;
    const sheep = sunvaleSheepList();
    let nearest = -1;
    let bestDist = 2.9;
    for (let i = 0; i < sheep.length; i++) {
      if (!sheep[i].alive) continue;
      const d = Math.hypot(pos.x - sheep[i].x, pos.z - sheep[i].z);
      if (d < bestDist) {
        bestDist = d;
        nearest = i;
      }
    }
    if (nearest < 0) {
      if (showMiss) {
        this.floatAbovePlayer('Stand beside a Sheep to shear', 'info');
        this.events.onToast?.('Walk up to a Sheep in the Sunvale Homestead pasture, then use Shears');
      }
      return false;
    }
    if (this.inventory.shears <= 0) {
      this.floatAbovePlayer('Requires Shears', 'info');
      this.events.onToast?.('Requires Shears — buy them from Merchant Pip or get them from Farmer Barnaby');
      return true;
    }
    const now = performance.now();
    const target = sheep[nearest];
    if (target.shearedUntil > now) {
      const remaining = Math.max(1, Math.ceil((target.shearedUntil - now) / 1000));
      this.floatAbovePlayer(`Sheep regrowing wool (${remaining}s)`, 'info');
      return true;
    }
    if (!canAddInventory(this.inventory, 'rawWool', 1)) {
      this.backpackFullMessage();
      return true;
    }
    if (!shearSunvaleSheep(nearest, now)) return true;
    addInventory(this.inventory, 'rawWool', 1);
    this.advanceQuest('shearSheep', 1);
    this.grantSkillXp('crafting', 15);
    this.floatAbovePlayer('+1 Raw Wool · +15 Crafting XP', 'xp');
    this.events.onToast?.('Sheared a Sheep: +1 Raw Wool, +15 Crafting XP. Spin it at the Spinning Wheel inside the barn.');
    this.events.onSfx?.('shear');
    this.spawnSparks(this.scratchA.set(target.x, 0.9, target.z), 0xfff2d8, 8);
    if (this.authority !== 'client') this.emitProgress();
    return true;
  }

  /** Spins one Raw Wool into a Ball of Wool at the Sunvale Spinning Wheel. */
  private spinWoolAtWheel(): void {
    if (this.inventory.rawWool <= 0) {
      this.floatAbovePlayer('Requires Raw Wool', 'info');
      this.events.onToast?.('Requires Raw Wool — shear a Sheep in the Sunvale pasture first');
      return;
    }
    if (!canAddInventory(this.inventory, 'ballOfWool', 1)) {
      this.backpackFullMessage();
      return;
    }
    this.inventory.rawWool -= 1;
    addInventory(this.inventory, 'ballOfWool', 1);
    this.advanceQuest('spinWool', 1);
    this.grantSkillXp('crafting', 12);
    spinSunvaleWheel();
    this.floatAbovePlayer('+1 Ball of Wool', 'xp');
    this.events.onToast?.('Spun 1 Ball of Wool at the Spinning Wheel');
    const wheel = STATION_BY_ID.get('spinning_wheel');
    if (wheel) this.spawnSparks(this.scratchA.set(wheel.x, 1.1, wheel.z), 0xfff2d8, 8);
    if (this.authority !== 'client') this.emitPartyChanged();
    this.emitProgress();
  }

  /** Uses a backpack item: bury bones, drink potions or inspect gear/ammo. */
  useItem(rawKey: string): void {
    // Allowed while the drawer is open (the drawer pauses the world).
    if (!this.playing || !this.alive || this.downed) return;
    if (!isInventoryKeyValue(rawKey)) return;
    const key = rawKey;
    if (this.inventory[key] <= 0) {
      // A Fishing Rod/Net equipped in worn gear can still be used from the hotbar.
      if (!((key === 'fishingRod' || key === 'fishingNet') && this.hasFishingTool())) return;
    }
    if (isEquippableKey(key)) {
      this.equipItem(key);
      return;
    }
    if (key === 'shears') {
      this.tryShearNearbySheep(true);
      return;
    }
    if (key === 'fishingRod' || key === 'fishingNet') {
      // Auto-use the rod from the backpack, hotbar or equipped weapon: cast immediately.
      this.startFishingWithTool();
      return;
    }
    if (isToolKey(key)) {
      this.floatAbovePlayer(itemLabel(key), 'info');
      this.events.onToast?.(`${itemLabel(key)} is a tool — it works from your backpack for gathering`);
      return;
    }
    if (key === 'bones') {
      this.buryBones();
    } else if (key === 'speedPotion' || key === 'strengthPotion') {
      this.drinkPotion(key);
    } else if (
      key === 'vitalityPotion' || key === 'ironskinPotion' || key === 'regenerationDraught' ||
      key === 'aetherSurgePotion' || key === 'stoneskinElixir' || key === 'lichLeechElixir' || key === 'nanoRepairGel'
    ) {
      this.drinkPotion(key);
    } else if (key === 'berryPie' || key === 'herbFishStew' || key === 'spicedHuntersRoast') {
      this.useFood(key);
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

  private harvestForage(node: ForageNode): void {
    if (!this.playing || this.downed) return;
    const info = FORAGE_INFO[node.kind];
    const key = info.key as InventoryKey;
    if (!canAddInventory(this.inventory, key, 1)) {
      this.backpackFullMessage();
      return;
    }
    const harvested = this.forage.harvest(node, this.elapsed);
    if (!harvested) return;
    addInventory(this.inventory, key, 1);
    if (key === 'redberries') this.advanceQuest('gatherRedberries', 1);
    this.floatAt(`+${info.label}`, this.scratchB.set(node.x, 1.7, node.z), 'xp');
    this.events.onToast?.(`Gathered ${info.label}.`);
    this.spawnSparks(this.scratchA.set(node.x, 0.9, node.z), info.color, 7);
    if (this.authority === 'client') {
      this.events.onPartyAction?.({ kind: 'loot', items: { [key]: 1 } });
    } else {
      this.emitPartyChanged();
    }
    this.emitProgress();
  }

  private buryBones(): void {
    if (this.inventory.bones <= 0) return;
    this.inventory.bones -= 1;
    const prayerCape = hasMasteryCape(this.worn, 'prayer');
    const prayerDuration = PRAYER_BUFF_TIME + (prayerCape ? 30 : 0);
    const prayerXp = Math.round(BONES_PRAYER_XP * (prayerCape ? 1.5 : 1));
    this.buffs.prayer = prayerDuration;
    this.grantSkillXp('prayer', prayerXp);
    this.advanceQuest('buryBones', 1);
    const p = this.character.root.position;
    this.spawnSparks(this.scratchA.set(p.x, 0.8, p.z), 0xfff0c0, 8);
    this.floatAbovePlayer(`+${prayerXp} Prayer XP · +25% damage ${prayerDuration}s`, 'xp');
    this.events.onToast?.(`Bones buried: +${prayerXp} Prayer XP and +25% combat damage for ${prayerDuration}s`);
    if (this.authority === 'client') {
      this.events.onPartyAction?.({ kind: 'consume', key: 'bones', amount: 1 });
    } else {
      this.emitPartyChanged();
    }
    this.emitProgress();
  }

  private drinkPotion(
    kind:
      | 'speedPotion' | 'strengthPotion'
      | 'vitalityPotion' | 'ironskinPotion' | 'regenerationDraught' | 'aetherSurgePotion'
      | 'stoneskinElixir' | 'lichLeechElixir' | 'nanoRepairGel',
  ): void {
    if (this.inventory[kind] <= 0) return;
    const instantHeal = kind === 'vitalityPotion' ? 35 : kind === 'nanoRepairGel' ? 40 : 0;
    if (instantHeal > 0 && this.hp >= this.maxHp()) {
      this.floatAbovePlayer('Health is full', 'info');
      return;
    }
    this.inventory[kind] -= 1;
    let sparkColor = 0xff8760;
    let message = '';
    let toast = '';
    if (kind === 'speedPotion') {
      this.buffs.speed = POTION_TIME;
      message = 'Speed Potion · +35% move 30s';
      toast = 'Speed Potion: +35% movement speed for 30 seconds';
      sparkColor = 0x7ce8f2;
    } else if (kind === 'strengthPotion') {
      this.buffs.strength = POTION_TIME;
      message = 'Strength Potion · +50% melee 30s';
      toast = 'Strength Potion: +50% melee damage for 30 seconds';
    } else if (kind === 'vitalityPotion' || kind === 'nanoRepairGel') {
      this.hp = Math.min(this.maxHp(), this.hp + instantHeal);
      this.sinceDamage = 0;
      message = `+${instantHeal} HP · ${itemLabel(kind)}`;
      toast = `${itemLabel(kind)}: restored ${instantHeal} HP`;
      sparkColor = kind === 'nanoRepairGel' ? 0x7df3ff : 0x7dff96;
    } else if (kind === 'ironskinPotion') {
      this.buffs.ironskin = 90;
      message = 'Ironskin · +20% Defense 90s';
      toast = 'Ironskin Potion: +20% Defense for 90 seconds';
      sparkColor = 0xb9a58a;
    } else if (kind === 'stoneskinElixir') {
      this.buffs.stoneskin = 90;
      message = 'Stoneskin · +25% Defense 90s';
      toast = 'Stoneskin Elixir: +25% Defense for 90 seconds';
      sparkColor = 0xd8c9a8;
    } else if (kind === 'regenerationDraught') {
      this.buffs.regeneration = 120;
      this.regenAccumulator = 0;
      message = 'Regeneration · +3 HP / 2s 120s';
      toast = 'Regeneration Draught: +3 HP every 2 seconds for 120 seconds';
      sparkColor = 0x7dff96;
    } else if (kind === 'aetherSurgePotion') {
      this.buffs.aetherSurge = 120;
      message = 'Aether Surge · +20% dmg / +25% stamina 120s';
      toast = 'Aether Surge: +20% Attack and Ranged damage, +25% Stamina and Dodge recovery for 120 seconds';
      sparkColor = 0xc38bff;
    } else if (kind === 'lichLeechElixir') {
      this.buffs.leech = 90;
      message = "Lich's Leech · +4 HP per hit 90s";
      toast = "Lich's Leech Elixir: heals 4 HP per landed hit for 90 seconds";
      sparkColor = 0x86e86b;
    }
    this.emitHp();
    this.floatAbovePlayer(message, instantHeal > 0 ? 'heal' : 'xp');
    this.events.onToast?.(toast);
    const p = this.character.root.position;
    this.spawnSparks(this.scratchA.set(p.x, 1.3, p.z), sparkColor, 8);
    if (this.authority === 'client') {
      this.events.onPartyAction?.({ kind: 'consume', key: kind, amount: 1 });
    } else {
      this.emitPartyChanged();
    }
    this.emitProgress();
    this.emitGuard();
  }

  // ---------------------------------------------------------------------------
  // Quests, rewards and named NPC markers
  // ---------------------------------------------------------------------------

  private emitQuests(): void {
    // Robots stay dormant until the hero accepts the Iron Lattice storyline
    // from Archivist Vaelen (q5) or reaches Act III.
    this.world?.setRobotGate(Boolean(this.questAccepted['q5_whispers_quarry'] || this.questAccepted['q10_rust_reboot']));
    this.emitProgress();
    this.syncNpcMarkers();
  }

  private nearStation(stationId: string, pad = 4.2): boolean {
    const station = STATION_BY_ID.get(stationId as StationKind);
    if (!station) return false;
    const pos = this.character.root.position;
    return Math.hypot(pos.x - station.x, pos.z - station.z) <= station.radius + pad;
  }

  private objectiveCount(questId: string, objectiveId: string): number {
    return this.questObjectives[questId]?.[objectiveId] ?? 0;
  }

  private objectivesFor(def: QuestDef): QuestObjectiveProgressView[] {
    return def.objectives.map((objective) => {
      const progress = clamp(this.objectiveCount(def.id, objective.id), 0, objective.target);
      return { def: objective, progress, complete: progress >= objective.target };
    });
  }

  private allObjectivesComplete(def: QuestDef): boolean {
    return def.objectives.every((objective) => this.objectiveCount(def.id, objective.id) >= objective.target);
  }

  private isQuestAvailable(def: QuestDef): boolean {
    if (this.questClaimed[def.id] || this.questAccepted[def.id]) return false;
    if (def.requires && !this.questClaimed[def.requires]) return false;
    if (def.requiredLevel && this.skills[def.requiredLevel.skill].level < def.requiredLevel.level) return false;
    return true;
  }

  private questView(def: QuestDef): QuestProgressView {
    const objectives = this.objectivesFor(def);
    const progress = objectives.reduce((total, objective) => total + objective.progress, 0);
    const target = def.objectives.reduce((total, objective) => total + objective.target, 0);
    const accepted = Boolean(this.questAccepted[def.id]);
    const claimed = Boolean(this.questClaimed[def.id]);
    return {
      def,
      progress,
      target,
      objectives,
      accepted,
      claimed,
      available: this.isQuestAvailable(def),
      complete: accepted && !claimed && objectives.every((objective) => objective.complete),
    };
  }

  /** Advances every active quest objective tied to a game metric. */
  private advanceQuest(metric: QuestMetric, amount: number): void {
    if (amount <= 0) return;
    let changed = false;
    for (const def of QUESTS) {
      if (!this.questAccepted[def.id] || this.questClaimed[def.id]) continue;
      const objectives = this.questObjectives[def.id] ?? (this.questObjectives[def.id] = {});
      let questChanged = false;
      let becameReady = false;
      for (const objective of def.objectives) {
        if (objective.metric !== metric) continue;
        const before = clamp(objectives[objective.id] ?? 0, 0, objective.target);
        if (before >= objective.target) continue;
        const next = clamp(before + amount, 0, objective.target);
        objectives[objective.id] = next;
        questChanged = true;
        if (next >= objective.target) becameReady = true;
      }
      if (!questChanged) continue;
      changed = true;
      const view = this.questView(def);
      this.questProgress[def.id] = view.progress;
      if (becameReady) {
        if (view.complete) {
          this.events.onToast?.(`Quest ready: ${def.name} — return to ${def.giver} for your reward`);
          this.floatAbovePlayer(`Quest ready: ${def.name}`, 'xp');
        } else {
          this.floatAbovePlayer(`${def.name}: ${view.progress}/${view.target}`, 'info');
        }
      }
    }
    if (changed) this.emitQuests();
  }

  /** Grants the items listed in autoGrant without backpack slot checks. */
  private grantQuestItems(items: Partial<Record<InventoryKey, number>>): string[] {
    const labels: string[] = [];
    for (const key of Object.keys(items) as InventoryKey[]) {
      const amount = Math.max(0, Math.floor(items[key] ?? 0));
      if (amount <= 0) continue;
      this.inventory[key] = clamp(this.inventory[key] + amount, 0, 9999);
      this.upgradeToolFromKey(key);
      labels.push(`${amount}× ${itemLabel(key)}`);
    }
    return labels;
  }

  private syncAcceptedQuestObjectives(def: QuestDef): void {
    const objectives = this.questObjectives[def.id] ?? (this.questObjectives[def.id] = {});
    const tick = (objectiveId: string, amount: number): void => {
      const objective = def.objectives.find((entry) => entry.id === objectiveId);
      if (!objective || amount <= 0) return;
      objectives[objectiveId] = Math.max(objectives[objectiveId] ?? 0, clamp(amount, 0, objective.target));
    };
    if (def.id === 'q5_whispers_quarry') tick('lens', this.inventory.crackedAetherLens);
    if (def.id === 'q6_buried_blueprints') tick('schematic', this.inventory.ancientSchematic);
    if (def.id === 'q7_conductive_alloy') {
      tick('core', this.inventory.stoneGolemCore);
      tick('capacitor', this.inventory.resonanceCapacitor);
    }
    if (def.id === 'q8_scavenged_matrix') tick('matrix', this.inventory.primaryIgnitionMatrix);
    if (def.id === 'q9_opening_conduit') tick('craft', this.inventory.riftBeacon);
    if (def.id === 'q_echoes_watchtower') tick('shards', this.inventory.fallenStarShard);
    if (def.id === 'q_highland_miners_feast') {
      tick('iron', this.inventory.iron);
      tick('meal', this.inventory.cookedTrout + this.inventory.cookedMeat);
      tick('berries', this.inventory.redberries);
    }
  }

  /** Toggles the tracked quest whose giver is highlighted on the maps. */
  toggleTrackedQuest(questId: string): boolean {
    const def = QUEST_BY_ID.get(questId);
    if (!def || this.questClaimed[def.id]) return false;
    const next = this.trackedQuestId === def.id ? null : def.id;
    this.trackedQuestId = next;
    if (next) {
      this.events.onToast?.(`Tracking ${def.name} — follow the gold marker to ${def.giver}`);
    } else {
      this.events.onToast?.(`Stopped tracking ${def.name}`);
    }
    return true;
  }

  /** World target for the tracked quest: NPC when available/ready, objective zone while active. */
  get trackedQuestTarget(): { x: number; z: number; label: string; name: string; ready: boolean; started: boolean; hint: string } | null {
    if (!this.trackedQuestId) return null;
    const def = QUEST_BY_ID.get(this.trackedQuestId);
    if (!def || this.questClaimed[def.id]) return null;
    const station = STATION_BY_ID.get(def.giverStation as StationKind);
    if (!station) return null;
    const accepted = Boolean(this.questAccepted[def.id]);
    const ready = accepted && this.allObjectivesComplete(def);
    if (!accepted) {
      const landmarkByStation: Record<string, string> = {
        quests: 'the Village Tavern & Inn, Emberwood Village',
        garrick: 'the Blacksmith Armory, Emberwood Village',
        roland: 'the Grand Bank Hall, Emberwood Village',
        store: 'the General & Outfitter Store, Emberwood Village',
        mastery_vendor: 'the Skill Guild Yard (Lv 15+), east of Emberwood',
        maren: 'the Fletching & Leatherworking Lodge, Sylvan Ranger Camp',
        farmer_barnaby: 'Sunvale Homestead & Wool Farm, south valley',
        slayer: 'the eastern edge of Whispering Woods',
        thrain: 'the Dwarven Forge Hall, Highland Dwarf Outpost',
        archivist: 'the Central Stone Ruins, north of the Upper Bridge',
        tech_vendor: 'Scrapyard Sanctuary, The Iron Lattice',
        dwarf_provisioner: "Miner's Rest & Provision Hall, Highland Dwarf Outpost",
        astral_lyra: 'Starfall Sanctuary, Northern Ridge',
        fisherman_pike: 'Mistshore Pier, Angler’s Cove',
        prospector_durnik: 'Highland Deep-Vein Terraces, north of Ironridge Quarry',
      };
      const landmark = landmarkByStation[station.id] ?? station.name;
      return {
        x: station.x,
        z: station.z,
        label: `${def.giver} · ${landmark}`,
        name: def.name,
        ready: false,
        started: false,
        hint: `Speak to ${def.giver} at ${landmark} to accept and start tracking progress.`,
      };
    }
    if (ready) {
      return {
        x: station.x,
        z: station.z,
        label: def.giver,
        name: def.name,
        ready: true,
        started: true,
        hint: `Return to ${def.giver}`,
      };
    }
    const objective = this.objectivesFor(def).find((entry) => !entry.complete)?.def;
    const questStation = (id: string): { x: number; z: number } => {
      const st = STATION_BY_ID.get(id as StationKind);
      return st ? { x: st.x, z: st.z } : { x: station.x, z: station.z };
    };
    const location = (() => {
      const metric = objective?.metric;
      switch (def.id) {
        case 'q1_rations_riverbanks':
          if (metric === 'cookFish') return { ...questStation('hearth'), hint: 'Location: Tavern Cooking Range (Emberwood Village)' };
          if (metric === 'logs') return { x: -45, z: 52, hint: 'Location: West Road woodlands near Sylvan Ranger Camp' };
          return { x: 0, z: 74, hint: 'Location: South Riverbank below Emberwood Plaza' };
        case 'q2_iron_anvil':
          if (metric === 'mineCopper' || metric === 'mineTin') return { x: 82, z: -6, hint: 'Location: Copperstone Foothills (Mid-East)' };
          return { ...questStation('garrick'), hint: 'Location: Blacksmith Armory (Emberwood Village)' };
        case 'q3_hides_fletching':
          if (metric === 'craftShortbow' || metric === 'craftBronzeArrows') return { ...questStation('maren'), hint: 'Location: Fletching & Leatherworking Lodge' };
          if (metric === 'buryBones') return { x: 0, z: 66, hint: 'Location: Emberwood South Meadows' };
          return { x: PASTURE.x, z: PASTURE.z, hint: 'Location: Central Livestock Pasture (River Island)' };
        case 'q3b_shearing_season':
          if (metric === 'spinWool') return { x: SUNVALE.spinningWheel.x, z: SUNVALE.spinningWheel.z, hint: 'Location: Sunvale Spinning Wheel' };
          return { x: SUNVALE.pasture.x, z: SUNVALE.pasture.z, hint: 'Location: Sunvale Wool Pasture (South-Central Valley)' };
        case 'q4_vault_vanguard':
          if (metric === 'bankDeposit') return { ...questStation('bank'), hint: 'Location: Grand Bank Hall (Emberwood Plaza)' };
          return { x: -92, z: 34, hint: 'Location: Whispering Woods (West of Emberwood)' };
        case 'q5_whispers_quarry':
          return { x: 142, z: 12, hint: 'Location: Dwarven Deep Mine (Ironridge Quarry)' };
        case 'q6_buried_blueprints':
          return { x: 125, z: 137, hint: 'Location: Shadow Crypt (Murkwater Fen)' };
        case 'q7_conductive_alloy':
          if (metric === 'stoneGolemCore') return { x: 142, z: 12, hint: 'Location: Dwarven Deep Mine (Stone Golem)' };
          return { ...questStation('thrain'), hint: 'Location: Dwarven Forge Hall (Ironridge Quarry)' };
        case 'q8_scavenged_matrix':
          return { x: -92, z: -76, hint: 'Location: Goblin Warrens (Goblin Outpost)' };
        case 'q9_opening_conduit':
          return { x: -15, z: -52, hint: 'Location: Stone Ruins Pedestal (North of Upper Bridge)' };
        case 'q10_rust_reboot':
          return { x: 5087.5, z: 5105, hint: 'Location: Rust Wastes (The Iron Lattice)' };
        case 'q11_sublevel_blackout':
          return { x: 5065, z: 5220, hint: 'Location: Coolant Sub-Level (The Iron Lattice)' };
        case 'q12_dethroning_overlord':
          return { x: 5160, z: 5042, hint: 'Location: Reactor Citadel (The Iron Lattice)' };
        case 'q_echoes_watchtower':
          return { x: -10, z: -133, hint: 'Location: Northern Ridge Trail (between Old Watchtower Ruins and Starfall Sanctuary)' };
        case 'q_one_that_got_away':
          if (metric === 'cookMistshoreFish') return { ...questStation('pike_campfire'), hint: 'Location: Pike’s Beach Campfire (Mistshore Pier)' };
          return { x: -89, z: 119, hint: 'Location: Mistshore Pier (west shore of the SW lake)' };
        case 'q_dwarven_vein_survey':
          return { x: 144, z: -30, hint: 'Location: Upper Highland Deep-Vein Terraces (north of Ironridge Quarry)' };
        default:
          return { x: station.x, z: station.z, hint: `Location: ${station.name}` };
      }
    })();
    return {
      x: location.x,
      z: location.z,
      label: def.giver,
      name: def.name,
      ready: false,
      started: true,
      hint: location.hint,
    };
  }

  /** Accepts a quest from its named NPC. */
  acceptQuest(questId: string): boolean {
    if (!this.playing || !this.alive || this.downed) return false;
    const def = QUEST_BY_ID.get(questId);
    if (!def) return false;
    if (this.questClaimed[def.id]) {
      this.events.onToast?.(`${def.name} is already complete`);
      return false;
    }
    if (this.questAccepted[def.id]) {
      this.events.onToast?.(`${def.name} is already active — check your Quest Log`);
      return false;
    }
    if (!this.nearStation(def.giverStation)) {
      this.floatAbovePlayer(`Visit ${def.giver} to accept this quest`, 'info');
      this.events.onToast?.(`Visit ${def.giver} at the ${STATION_BY_ID.get(def.giverStation as StationKind)?.name ?? 'quest location'} to accept ${def.name}`);
      return false;
    }
    if (def.requires && !this.questClaimed[def.requires]) {
      const previous = QUEST_BY_ID.get(def.requires);
      this.floatAbovePlayer(`Complete ${previous?.name ?? 'the previous quest'} first`, 'info');
      this.events.onToast?.(`Complete ${previous?.name ?? 'the previous quest'} before accepting ${def.name}`);
      return false;
    }
    if (def.requiredLevel && this.skills[def.requiredLevel.skill].level < def.requiredLevel.level) {
      const message = `Requires ${SKILL_LABELS[def.requiredLevel.skill]} Lv ${def.requiredLevel.level}`;
      this.floatAbovePlayer(message, 'info');
      this.events.onToast?.(`${def.name}: ${message}`);
      return false;
    }
    this.questAccepted[def.id] = true;
    this.questObjectives[def.id] = {};
    for (const objective of def.objectives) this.questObjectives[def.id][objective.id] = 0;
    this.syncAcceptedQuestObjectives(def);
    // First Iron Lattice quest from Archivist Vaelen (or Act III) unlocks
    // quest-specific rogue robots; until then all robots stay dormant.
    this.world.setRobotGate(Boolean(this.questAccepted['q5_whispers_quarry'] || this.questAccepted['q10_rust_reboot']));
    this.questProgress[def.id] = this.objectivesFor(def).reduce((total, objective) => total + objective.progress, 0);
    const granted = def.autoGrant ? this.grantQuestItems(def.autoGrant) : [];
    this.floatAbovePlayer(`Quest accepted: ${def.name}`, 'xp');
    this.events.onSfx?.('quest');
    this.events.onToast?.(`Quest accepted: ${def.name}${granted.length > 0 ? ` — received ${granted.join(' + ')}` : ''}`);
    this.spawnSparks(this.scratchA.set(this.character.root.position.x, 1.5, this.character.root.position.z), 0xffd36e, 8);
    this.emitQuests();
    if (this.authority !== 'client') this.emitPartyChanged();
    return true;
  }

  /** Completes a ready quest at its named NPC and grants all rewards and unlocks. */
  completeQuest(questId: string): boolean {
    if (!this.playing || !this.alive || this.downed) return false;
    const def = QUEST_BY_ID.get(questId);
    if (!def) return false;
    if (!this.questAccepted[def.id]) {
      this.events.onToast?.(`Accept ${def.name} from ${def.giver} first`);
      return false;
    }
    if (this.questClaimed[def.id]) {
      this.events.onToast?.(`${def.name} is already complete`);
      return false;
    }
    if (!this.nearStation(def.giverStation)) {
      this.floatAbovePlayer(`Return to ${def.giver} to complete this quest`, 'info');
      this.events.onToast?.(`Return to ${def.giver} to complete ${def.name}`);
      return false;
    }
    if (!this.allObjectivesComplete(def)) {
      const view = this.questView(def);
      this.floatAbovePlayer(`Quest ${view.progress}/${view.target}`, 'info');
      this.events.onToast?.(`${def.name}: ${view.progress}/${view.target} — ${def.description}`);
      return false;
    }
    this.questClaimed[def.id] = true;
    this.questProgress[def.id] = def.objectives.reduce((total, objective) => total + objective.target, 0);
    if (def.coins > 0) this.inventory.coins = Math.min(99_999_999, this.inventory.coins + def.coins);
    this.enforceUnlimitedGp();
    const itemLabels = def.itemRewards ? this.grantQuestItems(def.itemRewards) : [];
    const xpLabels: string[] = [];
    for (const skill of Object.keys(def.xpRewards) as SkillName[]) {
      const amount = def.xpRewards[skill] ?? 0;
      if (amount > 0) {
        this.grantSkillXp(skill, amount);
        xpLabels.push(`+${amount} ${def.xpLabels?.[skill] ?? SKILL_LABELS[skill]} XP`);
      }
    }
    if (def.title) {
      if (!this.upgrades.titles.includes(def.title)) this.upgrades.titles.push(def.title);
    }
    if (def.awakeningCrystals) {
      this.upgrades.awakenCrystals = Math.min(9999, this.upgrades.awakenCrystals + def.awakeningCrystals);
    }
    const unlockLabels: string[] = [];
    if (def.unlocks?.includes('rift_gate')) {
      this.riftUnlocked = true;
      this.world.setRiftGateOpen(true);
      unlockLabels.push('Dimensional Rift Gate opened — two-way travel to The Iron Lattice');
    }
    if (def.unlocks?.includes('slayer') || def.unlocks?.includes('shortcut_gate')) {
      this.shortcutUnlocked = true;
      this.world.setShortcutGateOpen(true);
      unlockLabels.push('Slayer Tasks from Vespera unlocked', 'Goblin Outpost Shortcut Gate unlocked');
    }
    if (def.unlocks?.includes('titanium_smithing')) unlockLabels.push('Titanium Smithing recipes unlocked');
    if (def.unlocks?.includes('aether_plasma_blade')) unlockLabels.push('Aether Plasma Blade & Deflector Shield recipes unlocked');
    const rewardParts: string[] = [];
    if (def.coins > 0) rewardParts.push(`${def.coins} GP`);
    for (const label of itemLabels) rewardParts.push(label);
    for (const label of xpLabels) rewardParts.push(label);
    if (def.awakeningCrystals) rewardParts.push(`Weapon Awakening Crystal (+${def.awakeningCrystals})`);
    if (def.title) rewardParts.push(`"${def.title}" title`);
    this.syncWeaponVisuals();
    this.floatAbovePlayer(`Quest complete: ${def.name}`, 'gold');
    this.events.onSfx?.('questDone');
    this.events.onToast?.(`Quest complete: ${def.name}! ${rewardParts.join(' · ')}${unlockLabels.length > 0 ? ` — ${unlockLabels.join('; ')}` : ''}`);
    if (def.awakeningCrystals || def.title) this.events.onSfx?.('levelup');
    const pos = this.character.root.position;
    this.spawnSparks(this.scratchA.set(pos.x, 1.5, pos.z), 0xffd36e, 14);
    const checkpoint: 'boss' | 'bank' = def.id === 'q9_opening_conduit' || def.id === 'q12_dethroning_overlord' ? 'boss' : 'bank';
    this.events.onSaveCheckpoint?.(checkpoint);
    if (this.authority === 'client') {
      if (def.coins > 0) this.events.onPartyAction?.({ kind: 'coins', amount: def.coins });
    } else {
      this.emitPartyChanged();
    }
    this.emitQuests();
    return true;
  }

  /** Backwards-compatible alias for older UI/debug callers. */
  claimQuest(questId: string): void {
    this.completeQuest(questId);
  }

  /** Returns why a station recipe is locked by story progression, or null when allowed. */
  recipeLockedReason(recipeId: string): string | null {
    const titaniumRecipe =
      recipeId === 'smelt_titanium' ||
      recipeId === 'forge_shield_titanium' ||
      /^titanium_(helmet|platebody|platelegs|sword|hatchet|pickaxe)$/.test(recipeId);
    if (titaniumRecipe && !this.questClaimed['q10_rust_reboot']) {
      return 'Complete Rust & Reboot for Unit K-9 "Kestrel" to unlock Titanium Smithing';
    }
    if ((recipeId === 'hybrid_plasma_blade' || recipeId === 'hybrid_deflector_shield') && !this.questClaimed['q11_sublevel_blackout']) {
      return 'Complete Sub-Level Blackout for Unit K-9 "Kestrel" to unlock this schematic';
    }
    if (recipeId === 'resonance_capacitor') {
      if (!this.questAccepted['q7_conductive_alloy']) return 'Accept Conductive Alloy from Archivist Vaelen';
      if (!this.questClaimed['q7_conductive_alloy'] && this.stationNear('dwarf_anvil') === null) {
        return "Forge this at Thrain's Dwarven Forge Hall (Highland Dwarf Outpost)";
      }
    }
    if (recipeId === 'rift_beacon' && !this.questAccepted['q9_opening_conduit']) {
      return 'Accept Opening the Conduit from Archivist Vaelen';
    }
    return null;
  }

  /** Applies quest objective progress from a crafted recipe. */
  private trackRecipeObjectives(recipe: NonNullable<ReturnType<typeof findRecipe>>): void {
    const gain = recipe.gain ?? {};
    if (gain.bronzeBar) this.advanceQuest('smeltBronze', gain.bronzeBar);
    if (gain.mithrilBar) this.advanceQuest('smeltMithril', gain.mithrilBar);
    if (gain.bronzeSword) this.advanceQuest('smithBronzeSword', 1);
    if (gain.woodenBow) this.advanceQuest('craftShortbow', 1);
    if (gain.arrows) this.advanceQuest('craftBronzeArrows', gain.arrows);
    if (gain.resonanceCapacitor) this.advanceQuest('craftCapacitor', 1);
    if (gain.riftBeacon) this.advanceQuest('craftRiftBeacon', 1);
    if (gain.ballOfWool) this.advanceQuest('spinWool', gain.ballOfWool);
    if (recipe.station === 'hearth' || recipe.station === 'campfire') {
      const fishKeys = [
        'cookedFish', 'cookedShrimp', 'roastShrimp', 'cookedTrout', 'roastTrout',
        'cookedSalmon', 'cookedLobster', 'roastLobster', 'cookedSwordfish',
      ];
      let cooked = 0;
      for (const [key, qty] of Object.entries(gain)) {
        if (fishKeys.includes(key) && typeof qty === 'number') cooked += qty;
      }
      if (cooked > 0) this.advanceQuest('cookFish', cooked);
      if (cooked > 0 && this.stationNear('pike_campfire') !== null) this.advanceQuest('cookMistshoreFish', cooked);
    }
    const minerMeals = (gain.cookedTrout ?? 0) + (gain.cookedMeat ?? 0);
    if (minerMeals > 0) this.advanceQuest('cookMinerMeal', minerMeals);
  }

  /** Pushes quest marker states to the floating sprites above the ten named NPCs. */
  private syncNpcMarkers(): void {
    const states: Record<string, 'available' | 'inprogress' | 'ready' | 'none'> = {};
    for (const npc of NAMED_NPCS) {
      const givers = QUESTS.filter((def) => def.giverStation === npc.station);
      if (givers.length > 0) {
        let state: 'available' | 'inprogress' | 'ready' | 'none' = 'none';
        if (givers.some((def) => this.questAccepted[def.id] && !this.questClaimed[def.id] && this.allObjectivesComplete(def))) {
          state = 'ready';
        } else if (givers.some((def) => this.questAccepted[def.id] && !this.questClaimed[def.id])) {
          state = 'inprogress';
        } else if (givers.some((def) => this.isQuestAvailable(def))) {
          state = 'available';
        }
        states[npc.station] = state;
      } else {
        // No registered quest means no gold !, ever (bankers, vendors, innkeepers, smiths, keepers).
        states[npc.station] = 'none';
      }
    }
    this.world.setNpcMarkers(states);
  }

  /** Public hook for UI/main after world creation. */
  refreshNpcMarkers(): void {
    this.syncNpcMarkers();
  }

  get questState(): QuestStateView {
    return {
      quests: QUESTS.map((def) => this.questView(def)),
      shortcutUnlocked: this.shortcutUnlocked,
      ironGateUnlocked: this.ironGateUnlocked,
      riftUnlocked: this.ironGateUnlocked,
      slayerUnlocked: Boolean(this.questClaimed['q4_vault_vanguard']),
      titaniumUnlocked: Boolean(this.questClaimed['q10_rust_reboot']),
      plasmaGearUnlocked: Boolean(this.questClaimed['q11_sublevel_blackout']),
    };
  }

  get ironGateUnlocked(): boolean {
    return this.riftUnlocked || Boolean(this.questClaimed['q9_opening_conduit']);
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
        anvil: 'Smithing Anvil in Emberwood Blacksmith, the Dwarven Forge Hall or the Iron Lattice Cyber-Forge',
        furnace: 'Smelting Furnace in the Emberwood Blacksmith Armory or the Iron Lattice Cyber-Forge',
        hearth: 'Stone Cooking Range in the Village Tavern & Inn',
        alchemy: 'Alchemy Table in the Village Tavern & Inn',
        bank: 'Bank Chest in the Emberwood Grand Bank Hall or the Iron Lattice Scrapyard Sanctuary',
        store: 'General & Outfitter Store in Emberwood Village',
        campfire: 'campfire or the Village Tavern Stone Cooking Range',
        smelter: 'Advanced Smeltery at the Highland Dwarf Outpost (east quarry)',
        quartermaster: 'Dwarf Armorer at the Highland Dwarf Outpost (east quarry)',
        fletching: 'Fletching & Leatherworking Lodge at the Sylvan Ranger Camp (west across the NW bridge)',
        slayer: 'Vespera on the eastern edge of Whispering Woods near the Moss Giant clearing',
      };
      const message = `Visit the ${hints[recipe.station] ?? 'matching station'}`;
      this.floatAbovePlayer('Too far from the station', 'info');
      this.events.onToast?.(message);
      return;
    }
    const lockedReason = this.recipeLockedReason(recipeId);
    if (lockedReason) {
      this.floatAbovePlayer(lockedReason, 'info');
      this.events.onToast?.(lockedReason);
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
    this.trackRecipeObjectives(recipe);
    if (recipe.gain?.riftBeacon) {
      this.floatAbovePlayer('Rift Beacon crafted — place it on the Stone Ruins Pedestal', 'xp');
      this.events.onToast?.('Rift Beacon crafted. Go to the Stone Ruins Pedestal beside Archivist Vaelen and place it.');
    }
    this.grantSkillXp(recipe.xpSkill ?? 'crafting', recipe.xp);
    if (recipe.station === 'anvil' || recipe.station === 'furnace' || recipe.station === 'smelter') this.events.onSfx?.('anvil');
    else if (recipe.station === 'hearth' || recipe.station === 'campfire') this.events.onSfx?.('sizzle');
    else if (recipe.station === 'alchemy') this.events.onSfx?.('magic');
    else if (recipe.station === 'fletching') this.events.onSfx?.('uiClick');
    if (
      hasMasteryCape(this.worn, 'crafting') &&
      ['anvil', 'fletching', 'hearth', 'campfire', 'furnace', 'smelter', 'alchemy'].includes(recipe.station) &&
      Math.random() < 0.15
    ) {
      for (const key of Object.keys(recipe.cost) as InventoryKey[]) {
        const saved = Math.min(1, recipe.cost[key] ?? 0);
        if (saved > 0) addInventory(this.inventory, key, saved);
      }
      this.floatAbovePlayer('Artisan Mastery · materials saved', 'xp');
    }
    const primaryGain = Object.keys(recipe.gain ?? {})[0] as InventoryKey | undefined;
    if (
      this.worn.cape === 'capeMasterySmithing' &&
      ['furnace', 'smelter'].includes(recipe.station) &&
      primaryGain?.endsWith('Bar') &&
      Math.random() < 0.2
    ) {
      if (addInventory(this.inventory, primaryGain, 1) > 0) this.floatAbovePlayer('Smithing Mastery · +1 Bar', 'xp');
    }
    if (
      this.worn.cape === 'capeMasteryCooking' &&
      ['hearth', 'campfire'].includes(recipe.station) &&
      primaryGain &&
      Math.random() < 0.2
    ) {
      if (addInventory(this.inventory, primaryGain, 1) > 0) this.floatAbovePlayer('Cooking Mastery · +1 portion', 'xp');
    }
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
    if (this.hp >= this.maxHp()) {
      this.floatAbovePlayer('Health is full', 'info');
      return;
    }
    const heal = FOOD_HEAL[food];
    this.inventory[food] -= 1;
    if (food === 'berryPie') {
      // Two bites: 11 HP now and 11 HP shortly after.
      const firstBite = 11;
      this.hp = Math.min(this.maxHp(), this.hp + firstBite);
      this.sinceDamage = 0;
      this.pendingPieBites += 1;
      if (this.pieBiteTimer <= 0) this.pieBiteTimer = 1.1;
      this.emitHp();
      this.floatAbovePlayer(`+${firstBite} HP · Berry Pie (1/2)`, 'heal');
    } else {
      this.hp = Math.min(this.maxHp(), this.hp + heal);
      this.sinceDamage = 0;
      if (food === 'herbFishStew') this.buffs.staminaStew = 60;
      // Hearty cooked meals grant 5 minutes of Well-Fed (+20% Stamina Regen).
      const hearty = ['berryPie', 'roastTrout', 'roastSalmon', 'herbFishStew', 'spicedHuntersRoast'].includes(food as string);
      if (hearty) this.buffs.wellFed = 300;
      this.emitHp();
      this.floatAbovePlayer(`+${heal} HP · ${FOOD_LABELS[food]}`, 'heal');
      if (food === 'herbFishStew') this.events.onToast?.('Herb Fish Stew: +15% faster Stamina regeneration for 60 seconds');
      if (hearty) this.events.onToast?.('Well-Fed: +20% Stamina regeneration for 5 minutes');
    }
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
    // 35ms micro hit-stop freezes simulation on heavy impacts while the camera and renderer keep animating.
    const simDt = this.hitStopRemaining > 0 ? 0 : dt;
    if (this.hitStopRemaining > 0) this.hitStopRemaining = Math.max(0, this.hitStopRemaining - dt);

    this.input.update();
    const editorActive = this.editor?.active === true;

    if (editorActive) {
      // Freeze gameplay simulation while the F2 editor owns the camera/input.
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
    } else if (this.playing && !this.paused) {
      this.updatePlaying(simDt);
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
    if (this.playing && this.alive && !this.downed && !this.paused && !editorActive) {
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
    this.world.update(editorActive ? 0 : simDt, this.elapsed, {
      playerPos: worldPlayerPos,
      playerAlive: this.playing && this.alive && !this.paused && !editorActive,
      onEnemyStrike: this.handleEnemyStrike,
      onBossImpact: this.handleBossImpactEvent,
      bossTargets,
      hostBoss: this.authority !== 'client',
      playerCombatLevel: this.skills.combat.level,
      lockedEnemy: this.lockEnemy,
      cameraPos: this.camera.position,
      contactEmitters: this.contactShadowExtras(),
    });
    // Herd and wildlife move every frame with clamped dt (never on the 150ms sim tick).
    (this.world as unknown as {
      tickFauna?: (dt: number, time: number, px: number, pz: number, sneaking: boolean) => void;
    }).tickFauna?.(dt, this.elapsed, worldPlayerPos.x, worldPlayerPos.z, false);
    // Advance every GLB AnimationMixer every frame: no NPC is distance/chunk culled.
    updateGltfActors(dt, worldPlayerPos.x, worldPlayerPos.z);
    this.updateRemotes(dt);
    this.updateSparks(dt);
    this.updateLevelUpBeams(dt);
    this.groundLoot.update(this.elapsed, this.playing ? this.groundDrops : []);
    this.updateCombatFx(dt);
    if (editorActive) this.editor.update(dt);
    else this.updateCamera(dt);
    this.updateSun();
    this.emitAmbience(worldPlayerPos.x, worldPlayerPos.z);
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

  /** Live positional mix for the WebAudio ambience, fire crackles and optional music. */
  private emitAmbience(x: number, z: number): void {
    if (!this.events.onAmbience) return;
    const dungeonDef = this.dungeonId ? DUNGEON_BY_ID[this.dungeonId] : null;
    const robot = Boolean(this.world.activeRobot || dungeonDef?.world === 'robot' || this.zoneId === 'robot');
    const inDungeon = Boolean(this.dungeonId);
    const bossActive = this.world.bosses.some((boss) => {
      if (!boss.alive) return false;
      const dx = boss.root.position.x - x;
      const dz = boss.root.position.z - z;
      return dx * dx + dz * dz <= 32 * 32;
    });
    this.events.onAmbience({
      x,
      z,
      zone: this.zoneId,
      waterDist: inDungeon ? 999 : distanceToWater(x, z),
      fireDist: this.world.nearestFireDistance(x, z),
      inDungeon,
      robot,
      bossActive,
    });
  }

  /** Weighty combat feedback: 35ms hit-stop plus a 0.12s dampened camera micro-shake. */
  private triggerCombatJuice(shake = 0.12): void {
    this.hitStopRemaining = Math.max(this.hitStopRemaining, 0.035);
    this.shake = Math.max(this.shake, Math.min(0.12, shake));
  }

  /** Tier colour for the equipped weapon's crescent slash trail. */
  private applyWeaponTrailTier(): void {
    const key = (this.worn.mainhand ?? '').toLowerCase();
    const tiers: Array<[string, number, number]> = [
      ['bronze', 0xd98b4a, 0xffe0a8],
      ['iron', 0xc7ccd4, 0xf2f5fa],
      ['steel', 0x9fd7ff, 0xe8f6ff],
      ['mithril', 0x4fd6b8, 0xc8fff0],
      ['runite', 0x3f9cff, 0xb7dcff],
      ['dragon', 0xff5a3c, 0xffd0a0],
      ['titanium', 0xb48cff, 0xefe0ff],
      ['aether', 0xff6df2, 0xffe9ff],
    ];
    for (const [tier, a, b] of tiers) {
      if (key.includes(tier)) {
        this.character.setTrailColors(a, b);
        return;
      }
    }
    this.character.setTrailColors(null);
  }

  /** Rising golden beam + sparks when a skill levels up. */
  private spawnLevelUpBeam(x: number, z: number): void {
    const geo = new THREE.CylinderGeometry(0.28, 0.62, 6.5, 14, 1, true);
    const mat = new THREE.MeshBasicMaterial({
      color: 0xffe27a,
      transparent: true,
      opacity: 0.65,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, 3.1, z);
    mesh.renderOrder = 15;
    this.scene.add(mesh);
    this.levelUpBeams.push({ mesh, age: 0, life: 0.95 });
  }

  private updateLevelUpBeams(dt: number): void {
    for (let i = this.levelUpBeams.length - 1; i >= 0; i--) {
      const beam = this.levelUpBeams[i];
      beam.age += dt;
      const t = Math.min(1, beam.age / beam.life);
      const mat = beam.mesh.material as THREE.MeshBasicMaterial;
      mat.opacity = 0.65 * (1 - t) * (1 - t);
      beam.mesh.scale.set(0.85 + t * 0.45, 1 + t * 0.25, 0.85 + t * 0.45);
      beam.mesh.visible = t < 1;
      if (t >= 1) {
        this.scene.remove(beam.mesh);
        beam.mesh.geometry.dispose();
        mat.dispose();
        this.levelUpBeams.splice(i, 1);
      }
    }
  }

  private updateSun(): void {
    this.sceneRenderer.updateSun(this.character.root.position);
  }

  /** Player and remote-party contact shadow emitters for the pooled World mesh. */
  private contactShadowExtras(): Array<{ x: number; z: number; diameter: number }> {
    const list = this.contactShadowScratch;
    list.length = 0;
    const p = this.character.root.position;
    list.push({ x: p.x, z: p.z, diameter: this.downed ? 1.35 : 1.12 });
    for (const avatar of this.remotes.values()) {
      list.push({ x: avatar.x, z: avatar.z, diameter: 1.12 });
    }
    return list;
  }

  /** Fixed 10Hz status-effect tick: buffs, invulnerability and regeneration. */
  private runStatusTicks(dt: number): void {
    const steps = this.statusClock.advance(dt);
    for (let i = 0; i < steps; i++) this.stepStatus(0.1);
  }

  private stepStatus(step: number): void {
    if (this.invuln > 0) this.invuln = Math.max(0, this.invuln - step);
    this.sinceDamage += step;
    const inCombat = this.sinceDamage < 6;
    const passiveCap = Math.floor(this.maxHp() * 0.5);
    // Natural regeneration stops at 50% Max HP and pauses for 6s after combat.
    if (!inCombat && this.alive && !this.downed && this.hp < passiveCap) {
      this.hp = Math.min(passiveCap, this.hp + 8 * step);
      this.emitHp();
    }
    // Campfire Rest and Tavern rest heal +4 HP/sec all the way to 100%.
    if (!inCombat && this.alive && !this.downed && this.hp > 0 && this.hp < this.maxHp()) {
      const pos = this.character.root.position;
      if (this.nearRestSpot(pos.x, pos.z)) {
        this.hp = Math.min(this.maxHp(), this.hp + 4 * step);
        this.emitHp();
      }
    }
    let hadBuff = false;
    for (const def of BUFF_ICONS) {
      if (this.buffs[def.key] > 0) {
        hadBuff = true;
        this.buffs[def.key] = Math.max(0, this.buffs[def.key] - step);
      }
    }
    // Regeneration Draught: +3 HP every 2 seconds while active.
    if (this.buffs.regeneration > 0) {
      this.regenAccumulator += step;
      while (this.regenAccumulator >= 2) {
        this.regenAccumulator -= 2;
        if (this.hp < this.maxHp() && this.alive && !this.downed) {
          this.hp = Math.min(this.maxHp(), this.hp + 3);
          this.emitHp();
        }
      }
    } else {
      this.regenAccumulator = 0;
    }
    const stillActive = BUFF_ICONS.some((def) => this.buffs[def.key] > 0);
    this.buffEmitTimer -= step;
    if (this.buffEmitTimer <= 0 && (hadBuff || stillActive)) {
      this.buffEmitTimer = 0.5;
      this.emitProgress();
    }
  }

  /** True near any lit campfire or inside the Village Tavern & Inn. */
  private nearRestSpot(x: number, z: number): boolean {
    for (const station of STATIONS) {
      if (
        station.recipe === 'campfire' ||
        station.id === 'campfire' ||
        station.id === 'campfire_dwarf' ||
        station.id === 'campfire_ranger' ||
        (station.id as string) === 'campfire_trailhead' ||
        (station.id as string) === 'campfire_waystation'
      ) {
        if (Math.hypot(x - station.x, z - station.z) <= 5.2) return true;
      }
    }
    if (Math.hypot(x - CAMPFIRE.x, z - CAMPFIRE.z) <= 5.2) return true;
    const tavern = VILLAGE_BUILDINGS.find((b) => b.id === 'tavern');
    if (tavern && Math.hypot(x - tavern.x, z - tavern.z) <= 7.0) return true;
    // Wayfarer Inn and Crossroads Rest Hall warm hearths heal out-of-combat to 100% HP.
    for (const building of FACTION_BUILDINGS) {
      if (building.id !== 'trailhead-inn' && building.id !== 'waystation-hall') continue;
      if (Math.hypot(x - building.x, z - building.z) <= 9.5) return true;
    }
    return false;
  }

  /** Iron/Runite/Titanium heavy plate prevents stagger from weaker enemies. */
  private wearingHeavyPlate(): boolean {
    const body = this.effectiveWorn().body;
    return Boolean(body && (/^(iron|steel|mithril|runite|titanium)Platebody$/.test(body) || body === 'aetherRunitePlatebody' || body === 'dragonscalePlate'));
  }

  /** Ranger leather/hide and wool/cloth cloaks grant stamina, dodge and ranged crit perks. */
  private wearingRangerAttire(): boolean {
    const gear = this.effectiveWorn();
    const leather = gear.body === 'leatherBody' || gear.body === 'hardLeatherBody' || gear.body === 'dragonhideBody';
    const cloak = gear.cape === 'rangerCloak' || gear.cape === 'capeForest';
    return leather || cloak;
  }

  /** Stamina regenerates faster with Herb Fish Stew, Aether Surge and Ranger attire. */
  private staminaRegenRate(): number {
    const surge = this.buffs.aetherSurge > 0 ? 1.25 : 1;
    const stew = this.buffs.staminaStew > 0 ? 1.15 : 1;
    const wellFed = this.buffs.wellFed > 0 ? 1.2 : 1;
    const ranger = this.wearingRangerAttire() ? 1.2 : 1;
    return 30 * surge * stew * wellFed * ranger;
  }

  private updatePlaying(dt: number): void {
    this.enforceUnlimitedGp();
    this.runStatusTicks(dt);
    // Shift Sprint drains Stamina while moving; otherwise Stamina regenerates.
    const moveIntent = this.input.getMovement();
    const sprintIntent =
      this.input.isSprintHeld() && moveIntent.active && this.stamina > 0 &&
      !this.downed && !this.transition && !this.guardHeld && this.homeChannel <= 0;
    if (sprintIntent) this.stamina = Math.max(0, this.stamina - dt * SPRINT_STAMINA_DRAIN);
    else this.stamina = Math.min(MAX_STAMINA, this.stamina + dt * this.staminaRegenRate());
    this.dodgeCooldown = Math.max(0, this.dodgeCooldown - dt * (this.wearingRangerAttire() ? 1.2 : 1));
    this.dodgeInvuln = Math.max(0, this.dodgeInvuln - dt);
    if (this.pendingPieBites > 0) {
      this.pieBiteTimer -= dt;
      if (this.pieBiteTimer <= 0) {
        this.pendingPieBites -= 1;
        this.pieBiteTimer = this.pendingPieBites > 0 ? 1.1 : 0;
        if (this.hp < this.maxHp() && this.alive && !this.downed) {
          this.hp = Math.min(this.maxHp(), this.hp + 11);
          this.sinceDamage = 0;
          this.emitHp();
          this.floatAbovePlayer('+11 HP · Berry Pie (2/2)', 'heal');
        }
      }
    }
    this.forage.setVisible(!this.dungeonId && !this.world.activeRobot);
    this.forage.update(this.elapsed);
    updateSunvaleFarm(dt, this.elapsed, performance.now(), this.world.stepCreature);
    // Camera inputs: RuneScape-style 360° orbit, pitch tilt and 10–44 zoom.
    const orbit = this.input.consumeOrbit();
    this.cameraYaw -= orbit.dx * 0.0055;
    this.cameraPitch = clamp(this.cameraPitch + orbit.dy * 0.004, CAMERA_MIN_PITCH, CAMERA_MAX_PITCH);
    const keyOrbit = this.input.getKeyOrbit();
    if (keyOrbit !== 0) this.cameraYaw += keyOrbit * dt * 2.1;
    const wheel = this.input.consumeZoom();
    if (wheel !== 0) this.zoomTarget = clamp(this.zoomTarget + wheel * 0.016, CAMERA_MIN_ZOOM, CAMERA_MAX_ZOOM);
    this.cameraZoom = damp(this.cameraZoom, this.zoomTarget, 9, dt);
    const look = this.input.getLook();
    this.cameraYaw -= look.x * dt * 2.5;
    this.cameraPitch = clamp(this.cameraPitch + look.y * dt * 1.45, CAMERA_MIN_PITCH, CAMERA_MAX_PITCH);

    const attackPressed = this.input.consumeAttack();
    const interactPressed = this.input.consumeInteract();
    const fishKeyPressed = this.input.consumeFishKey();
    if (this.input.consumeRation()) this.useRation();
    const position = this.character.root.position;
    const blockPressed = this.input.consumeBlockPress();
    let dodgePressed = this.input.consumeDodge();
    let fishingInput = false;
    if (this.fishingPhase !== 'idle') {
      // Space reels during a cast instead of starting a dodge roll.
      if (dodgePressed) {
        dodgePressed = false;
        fishingInput = true;
      }
      // Left-click / gamepad attack reels the bite window instead of swinging.
      if (attackPressed) fishingInput = true;
    }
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

    if (this.transition) {
      this.updateDungeonTransition(dt);
      this.character.setLocomotion('idle');
      this.character.root.position.set(position.x, 0, position.z);
      this.character.root.rotation.y = this.facing;
      this.character.update(dt, 0, RUN_SPEED);
      this.updateLocation(false);
      this.tickStateSending(dt);
      return;
    }

    this.updateGuardState(dt, blockPressed);

    const move = this.input.getMovement();
    if (dodgePressed) {
      // Space beside live water starts fishing instead of a dodge roll.
      if (
        this.fishingPhase === 'idle' && !move.active &&
        !this.dungeonId && !this.world.activeRobot &&
        this.findNearbyWaterTarget(position.x, position.z)
      ) {
        dodgePressed = false;
        fishingInput = true;
      } else {
        this.startDodge(move.active, move.x, move.y);
      }
    }
    if (this.homeChannel > 0) {
      if (move.active || this.guardHeld || attackPressed || interactPressed || blockPressed || dodgePressed) {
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
    // Dodge Roll: impulse movement over a short window, split into steps so
    // walls, rivers, bridges and cliffs stop the roll cleanly.
    const rollingNow = this.dodgeTime > 0;
    // Movement always runs. Upper-body actions only apply a speed multiplier.
    const actionMoveFactor = this.actionMoveFactor();
    if (rollingNow) {
      const stepDt = Math.min(dt, this.dodgeTime);
      const speed = this.dodgeDistance / this.dodgeTotal;
      const steps = Math.max(1, Math.ceil(stepDt / 0.02));
      for (let i = 0; i < steps; i++) {
        this.world.resolveMovement(position, this.dodgeDirX * speed * (stepDt / steps), this.dodgeDirZ * speed * (stepDt / steps), PLAYER_RADIUS);
      }
      this.dodgeTime = Math.max(0, this.dodgeTime - dt);
      if (this.jetDashing) {
        this.jetTrailTimer -= dt;
        if (this.jetTrailTimer <= 0) {
          this.jetTrailTimer = 0.035;
          this.spawnSparks(this.scratchA.set(position.x, 0.45, position.z), 0x7df3ff, 1);
        }
      }
      if (this.dodgeTime <= 0) {
        this.jetDashing = false;
        this.dodgeInvuln = Math.min(this.dodgeInvuln, 0.05);
      }
    } else if (move.active) {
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
        const thruster = this.worn.legs === 'thrusterBoots' || this.worn.legs === 'aetherRunitePlatelegs' ? 1.25 : 1;
        const sprintMult = sprintIntent && !guarding && this.stamina > 0 ? SPRINT_MULT : 1;
        const moveSpeed = RUN_SPEED * clamp(move.magnitude, 0, 1) * actionMoveFactor * speedBuff * thruster * sprintMult;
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
    if (fishKeyPressed) {
      if (this.fishingPhase !== 'idle') fishingInput = true;
      else if (!this.dungeonId && !this.world.activeRobot && this.findNearbyWaterTarget(position.x, position.z)) fishingInput = true;
    }
    let waterClickHandled = false;
    if (tap && !tappedStation) {
      if (this.fishingPhase !== 'idle') fishingInput = true;
      else if (this.handleFishingClick(tap.x, tap.y)) {
        waterClickHandled = true;
        fishingInput = true;
      }
    }
    if (fishingInput) {
      if (!waterClickHandled) {
        if (this.currentTarget && this.currentTarget.kind === 'water') this.useInteraction(this.currentTarget);
        else if (this.fishingPhase === 'bite') this.reelFishingCatch(true);
        else if (this.fishingPhase === 'waiting' || this.fishingPhase === 'hanging') this.stopFishing('Line reeled in');
      }
    } else {
      if (interactPressed && this.currentTarget) this.useInteraction(this.currentTarget);
      else if (interactPressed) this.tryShearNearbySheep(false);
    }
    // [F] / Interact also attacks the nearest wildlife or enemy when no non-combat interactable is in reach.
    // Ironridge Mine: walking into the timber tunnel mouth also enters the Dwarven Deep Mine.
    if (
      this.playing && this.alive && !this.downed && !this.transition &&
      !this.dungeonId && !this.world.activeRobot &&
      position.x >= 141.25 && position.x <= 143.4 && Math.abs(position.z - 12) <= 1.7
    ) {
      this.enterDungeon('dwarvenDeepMine');
    }
    if (this.weaponSwingCooldown > 0) this.weaponSwingCooldown = Math.max(0, this.weaponSwingCooldown - dt);
    if (attackPressed && !guarding && !tappedStation && !rollingNow && !fishingInput && !waterClickHandled) this.startCombatAttack(null, null);

    const speedBuffNow = this.buffs.speed > 0 ? SPEED_POTION_MULT : 1;
    const thrusterNow = this.worn.legs === 'thrusterBoots' || this.worn.legs === 'aetherRunitePlatelegs' ? 1.25 : 1;
    const sprintNow = sprintIntent && !guarding && !rollingNow && this.stamina > 0 ? SPRINT_MULT : 1;
    const actualSpeed = rollingNow
      ? this.dodgeDistance / this.dodgeTotal
      : move.active
        ? RUN_SPEED * clamp(move.magnitude, 0, 1) * actionMoveFactor * speedBuffNow * thrusterNow * sprintNow
        : 0;
    this.character.root.position.set(position.x, 0, position.z);
    this.character.root.rotation.y = this.facing;
    this.character.setLocomotion(rollingNow || move.active ? 'run' : 'idle');
    this.character.update(dt, actualSpeed, RUN_SPEED);
    this.emitGuard();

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
    // Tiled-painted guild gate tiles unlock anywhere once the skill requirement is met.
    this.world.setTiledGatesOpen(guildEligible);

    this.updateFishing(dt, move.active && !rollingNow);
    this.updateCompanionDrone(dt);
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
    // Active cast: Interact always reels the line (or hooks the fish during the "!" splash).
    if (this.fishingPhase !== 'idle') {
      const distance = Math.hypot(position.x - this.fishingX, position.z - this.fishingZ);
      const verb = this.fishingPhase === 'bite' ? '/ Tap to Reel In!' : 'Reel In';
      const target: InteractionTarget = {
        kind: 'water',
        verb,
        anchor: this.fishingView.bobberPosition(this.fishingAnchor),
        distance,
        node: null,
        blocked: null,
        station: null,
        enemy: null,
        boss: null,
        waterX: this.fishingX,
        waterZ: this.fishingZ,
        waterKind: this.fishingKind,
      };
      target.anchor.y = FISHING_SURFACE_Y + 0.55;
      this.currentTarget = target;
      return target;
    }
    let target = this.world.findInteraction(position, this.skills, this.upgrades);
    // Non-combat interactables always win over attacking a creature in reach.
    if (target && (target.kind === 'enemy' || target.kind === 'livestock')) target = null;
    const nearbyDrop = this.findDropInteraction(position);
    if (nearbyDrop && (!target || nearbyDrop.distance <= target.distance + 0.5)) target = nearbyDrop;
    // Harvestable herbs, berries, wheat and moss (one batched InstancedMesh).
    if (!this.dungeonId && !this.world.activeRobot) {
      const node = this.forage.findNearest(position.x, position.z, 2.6);
      if (node) {
        const distance = Math.hypot(node.x - position.x, node.z - position.z);
        if (!target || distance <= target.distance + 0.2) {
          const info = FORAGE_INFO[node.kind];
          target = {
            kind: 'forage',
            verb: `Gather ${info.label}`,
            anchor: new THREE.Vector3(node.x, 0.85, node.z),
            distance,
            node: null,
            blocked: null,
            station: null,
            enemy: null,
            boss: null,
            forage: node,
          };
        }
      }
    }
    // Beside any live water (radial isWaterAt samples) or wooden dock, Interact becomes "Fish".
    if (!target && !this.dungeonId && !this.world.activeRobot && this.findNearbyWaterTarget(position.x, position.z)) {
      const distance = Math.hypot(position.x - this.fishingCandidate.x, position.z - this.fishingCandidate.z);
      target = {
        kind: 'water',
        verb: 'Fish',
        anchor: this.fishingAnchor.set(this.fishingCandidate.x, FISHING_SURFACE_Y + 0.55, this.fishingCandidate.z),
        distance,
        node: null,
        blocked: null,
        station: null,
        enemy: null,
        boss: null,
        waterX: this.fishingCandidate.x,
        waterZ: this.fishingCandidate.z,
        waterKind: this.fishingCandidate.kind,
      };
    }
    // Shearing Sheep with Shears counts as a non-combat interactable within 2.6 units.
    if (this.inventory.shears > 0 && !this.dungeonId && !this.world.activeRobot) {
      let nearestSheep: SunvaleSheep | null = null;
      let nearestDist = 2.6;
      for (const sheep of sunvaleSheepList()) {
        if (!sheep.alive) continue;
        const dist = Math.hypot(sheep.x - position.x, sheep.z - position.z);
        if (dist < nearestDist) {
          nearestDist = dist;
          nearestSheep = sheep;
        }
      }
      if (nearestSheep && (!target || nearestDist <= target.distance + 0.35)) {
        target = {
          kind: 'sheep',
          verb: 'Shear Sheep',
          anchor: new THREE.Vector3(nearestSheep.x, 1.05, nearestSheep.z),
          distance: nearestDist,
          node: null,
          blocked: null,
          station: null,
          enemy: null,
          boss: null,
          livestock: null,
          sheep: nearestSheep,
          shear: true,
        };
      }
    }
    // No non-combat interactable in reach: [F] / Interact becomes a standard Attack on the nearest creature.
    if (!target) target = this.findAttackInteraction(position);
    this.currentTarget = target;
    return target;
  }

  /** Nearest living wildlife, Sunvale sheep, enemy or boss within F/Interact attack reach. */
  private findAttackInteraction(position: THREE.Vector3): InteractionTarget | null {
    // Melee reach 3.2 units; equipped Bow/Staff reaches 12.0 units.
    const ranged = this.upgrades.bow !== 'none' || /bow|staff/i.test(this.worn.mainhand ?? '');
    const reach = ranged ? 12.0 : 3.2;
    let best: InteractionTarget | null = null;
    let bestGap = Infinity;
    const makeTarget = (
      kind: 'enemy' | 'livestock' | 'sheep',
      x: number,
      y: number,
      z: number,
      gap: number,
      dist: number,
      fill: Partial<InteractionTarget>,
    ): void => {
      if (gap > reach || gap >= bestGap) return;
      bestGap = gap;
      best = {
        kind,
        verb: 'Attack',
        anchor: new THREE.Vector3(x, y, z),
        distance: dist,
        node: null,
        blocked: null,
        station: null,
        enemy: null,
        boss: null,
        livestock: null,
        ...fill,
      } as InteractionTarget;
    };
    for (const enemy of this.world.enemies) {
      if (!enemy.alive || !enemy.root.visible) continue;
      const x = enemy.root.position.x;
      const z = enemy.root.position.z;
      const dist = Math.hypot(x - position.x, z - position.z);
      makeTarget('enemy', x, 1.75, z, dist - 0.62, dist, { enemy });
    }
    for (const boss of this.world.bosses) {
      if (!boss.alive || !boss.root.visible) continue;
      const x = boss.root.position.x;
      const z = boss.root.position.z;
      const dist = Math.hypot(x - position.x, z - position.z);
      makeTarget('enemy', x, boss.def.scale * 2.15, z, dist - boss.bodyRadius, dist, { boss });
    }
    for (const animal of [...this.world.herd.animals, ...this.world.wildlife.animals]) {
      if (!animal.alive) continue;
      const dist = Math.hypot(animal.x - position.x, animal.z - position.z);
      makeTarget('livestock', animal.x, animal.height ?? 1.2, animal.z, dist - animal.radius, dist, { livestock: animal });
    }
    for (const sheep of sunvaleSheepList()) {
      if (!sheep.alive) continue;
      const dist = Math.hypot(sheep.x - position.x, sheep.z - position.z);
      makeTarget('sheep', sheep.x, 1.05, sheep.z, dist - sheep.radius, dist, { sheep, shear: false });
    }
    return best;
  }

  // ---------------------------------------------------------------------------
  // Water fishing (fish anywhere beside river_water or dock Tiled tiles)
  // ---------------------------------------------------------------------------

  private hasFishingTool(): boolean {
    return hasFishingTool(this.inventory, this.worn);
  }

  /** Starts fishing from a Backpack / Hotbar Fishing Rod or Net click (auto-use, no equip step). */
  private startFishingWithTool(): boolean {
    if (!this.playing || !this.alive || this.downed || this.transition) return false;
    if (this.fishingPhase === 'bite') {
      this.reelFishingCatch(true);
      return true;
    }
    if (this.fishingPhase !== 'idle') {
      this.stopFishing('Line reeled in');
      return true;
    }
    if (this.dungeonId || this.world.activeRobot) return false;
    if (!this.hasFishingTool()) {
      this.floatAbovePlayer('Requires a Fishing Rod or Net', 'info');
      return false;
    }
    const position = this.character.root.position;
    if (!this.findNearbyWaterTarget(position.x, position.z)) {
      this.floatAbovePlayer('Stand beside water to Fish', 'info');
      this.events.onToast?.('Stand beside any water or wooden dock, then press F / Interact to Fish');
      return false;
    }
    this.startFishingCast(this.fishingCandidate.x, this.fishingCandidate.z, this.fishingCandidate.kind);
    return true;
  }

  /**
   * Finds live water within 4.5 units of the hero: 16 radial directions sampled
   * at 1.5, 3.0 and 4.5 units with isWaterAt, plus wooden fishing-dock proximity.
   * Never uses deleted water-node arrays.
   */
  private findNearbyWaterTarget(px: number, pz: number): boolean {
    if (this.dungeonId || this.world.activeRobot) {
      this.fishingSearchResult = false;
      return false;
    }
    const moved = !Number.isFinite(this.fishingSearchX) || Math.abs(px - this.fishingSearchX) > 0.1 || Math.abs(pz - this.fishingSearchZ) > 0.1;
    if (!moved) return this.fishingSearchResult;
    this.fishingSearchX = px;
    this.fishingSearchZ = pz;

    let bestX = 0;
    let bestZ = 0;
    let bestDistSq = Infinity;
    let found = false;
    for (let i = 0; i < FISHING_RADIAL_SAMPLES; i++) {
      const angle = (i / FISHING_RADIAL_SAMPLES) * Math.PI * 2;
      const dx = Math.cos(angle);
      const dz = Math.sin(angle);
      for (const dist of FISHING_SAMPLE_DISTANCES) {
        const sx = px + dx * dist;
        const sz = pz + dz * dist;
        if (Math.abs(sx) > 178 || Math.abs(sz) > 178) continue;
        if (!isWaterAt(sx, sz, 0)) continue;
        const distSq = dist * dist;
        if (distSq < bestDistSq) {
          bestDistSq = distSq;
          bestX = sx;
          bestZ = sz;
          found = true;
        }
      }
    }

    // Wooden fishing docks: nearby dock decks count even when the closest water
    // sample sits off the side or end of the pier.
    let nearDock = false;
    for (const dock of DOCKS) {
      const dx = px - dock.x;
      const dz = pz - dock.z;
      const cos = Math.cos(dock.angle);
      const sin = Math.sin(dock.angle);
      const lx = dx * cos - dz * sin;
      const lz = dx * sin + dz * cos;
      const clampedLx = Math.max(-dock.length, Math.min(1.8, lx));
      const clampedLz = Math.max(-dock.width / 2, Math.min(dock.width / 2, lz));
      const dockDist = Math.hypot(lx - clampedLx, lz - clampedLz);
      if (dockDist > 4.5) continue;
      nearDock = true;
      // Probe water beside the pier deck and off its far end.
      for (const along of [-dock.length * 0.55, 0, 1.2]) {
        for (const side of [-(dock.width / 2 + 1.05), dock.width / 2 + 1.05]) {
          const wx = dock.x + along * cos + side * sin;
          const wz = dock.z - along * sin + side * cos;
          if (Math.abs(wx) > 178 || Math.abs(wz) > 178) continue;
          if (!isWaterAt(wx, wz, 0)) continue;
          const distSq = (wx - px) * (wx - px) + (wz - pz) * (wz - pz);
          if (distSq <= 4.5 * 4.5 && distSq < bestDistSq) {
            bestDistSq = distSq;
            bestX = wx;
            bestZ = wz;
            found = true;
          }
        }
      }
    }

    this.fishingSearchResult = found;
    if (!found) return false;
    const snapped = this.snapBobberTarget(px, pz, bestX, bestZ);
    bestX = snapped.x;
    bestZ = snapped.z;
    this.fishingCandidate.x = bestX;
    this.fishingCandidate.z = bestZ;
    this.fishingCandidate.kind = nearDock || isOnDock(px, pz, 2.5) || isOnDock(bestX, bestZ, 2.5)
      ? 'dock'
      : 'river';
    if (this.fishingCandidate.kind !== 'dock') {
      const map = getOverworldMap();
      if (map) {
        const cx = Math.floor((bestX - map.originX) / map.unitsPerTile);
        const cy = Math.floor((bestZ - map.originZ) / map.unitsPerTile);
        if (this.isDeepWaterTile(map, cx, cy)) this.fishingCandidate.kind = 'deep';
      }
    }
    return true;
  }

  /**
   * Snaps a water target into the middle of the channel so the bobber and its
   * ripples never sit on the grassy bank:
   *  - River: project to the nearest river-spline centerline point within 8.0u.
   *  - Ponds/lakes/coasts: march forward along the cast direction from the
   *    shoreline until there is at least 2.0u of open water on every side,
   *    clamped within 7.5u of the hero.
   */
  private snapBobberTarget(px: number, pz: number, wx: number, wz: number): { x: number; z: number } {
    if (riverSignedDistance(wx, wz) <= 0) {
      let bestD = Infinity;
      let cx = wx;
      let cz = wz;
      for (let i = 0; i < RIVER_SAMPLES.length - 1; i++) {
        const a = RIVER_SAMPLES[i];
        const b = RIVER_SAMPLES[i + 1];
        if (a.branch !== b.branch) continue;
        const vx = b.x - a.x;
        const vz = b.z - a.z;
        const lenSq = vx * vx + vz * vz || 1;
        let t = ((px - a.x) * vx + (pz - a.z) * vz) / lenSq;
        t = Math.max(0, Math.min(1, t));
        const qx = a.x + vx * t;
        const qz = a.z + vz * t;
        const d = Math.hypot(px - qx, pz - qz);
        if (d < bestD) {
          bestD = d;
          cx = qx;
          cz = qz;
        }
      }
      if (bestD <= 8.0 && Math.hypot(cx - px, cz - pz) <= 8.0) return { x: cx, z: cz };
    }
    // Non-river water: step along the cast direction from the player until all
    // sides have 2.0u of open water, staying within 7.5u of the hero.
    let dirX = wx - px;
    let dirZ = wz - pz;
    const dl = Math.hypot(dirX, dirZ) || 1;
    dirX /= dl;
    dirZ /= dl;
    const openOnAllSides = (x: number, z: number): boolean => {
      if (distanceToWater(x, z) > -2.0) return false;
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2;
        if (!isWaterAt(x + Math.cos(a) * 2.0, z + Math.sin(a) * 2.0, 0)) return false;
      }
      return true;
    };
    let bestPt = { x: wx, z: wz };
    let bestDepth = -distanceToWater(wx, wz);
    const start = Math.min(7.5, dl);
    for (let dist = start; dist <= 7.5 + 1e-4; dist += 0.25) {
      const x = px + dirX * Math.min(dist, 7.5);
      const z = pz + dirZ * Math.min(dist, 7.5);
      if (!isWaterAt(x, z, 0)) continue;
      const depth = -distanceToWater(x, z);
      if (depth > bestDepth) {
        bestDepth = depth;
        bestPt = { x, z };
      }
      if (openOnAllSides(x, z)) return { x, z };
    }
    return bestPt;
  }

  /** Chooses the level-scaled catch table from the cast coordinate. */
  private classifyFishingWater(x: number, z: number): FishingWaterKind {
    if (isOnDock(x, z, 2.5)) return 'dock';
    const map = getOverworldMap();
    if (map) {
      const cx = Math.floor((x - map.originX) / map.unitsPerTile);
      const cy = Math.floor((z - map.originZ) / map.unitsPerTile);
      if (this.isDeepWaterTile(map, cx, cy)) return 'deep';
    }
    return 'river';
  }

  /** Casts a screen ray onto the live water plane at y = FISHING_SURFACE_Y. */
  private screenToWaterPoint(clientX: number, clientY: number, out: THREE.Vector3): boolean {
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return false;
    const ndcX = ((clientX - rect.left) / rect.width) * 2 - 1;
    const ndcY = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.fishingRaycaster.setFromCamera(new THREE.Vector2(ndcX, ndcY), this.camera);
    const hit = this.fishingRaycaster.ray.intersectPlane(this.fishingWaterPlane, out);
    return hit !== null;
  }

  /** Left-click / tap on water within 6.5 units casts the line at the clicked coordinate. */
  private handleFishingClick(clientX: number, clientY: number): boolean {
    if (!this.playing || this.paused || !this.alive || this.downed || this.transition) return false;
    if (this.dungeonId || this.world.activeRobot) return false;
    const position = this.character.root.position;
    let waterX = 0;
    let waterZ = 0;
    let hit = false;
    if (this.screenToWaterPoint(clientX, clientY, this.fishingRayHit)) {
      const hx = this.fishingRayHit.x;
      const hz = this.fishingRayHit.z;
      if (
        Math.abs(hx) <= 178 && Math.abs(hz) <= 178 &&
        Math.hypot(hx - position.x, hz - position.z) <= FISHING_REACH &&
        isWaterAt(hx, hz, 0)
      ) {
        waterX = hx;
        waterZ = hz;
        hit = true;
      }
    }
    if (!hit && this.findNearbyWaterTarget(position.x, position.z)) {
      const cx = this.fishingCandidate.x;
      const cz = this.fishingCandidate.z;
      if (Math.hypot(cx - position.x, cz - position.z) <= FISHING_REACH) {
        const screen = this.project(this.fishingScratch.set(cx, FISHING_SURFACE_Y, cz));
        if (screen.visible && Math.hypot(clientX - screen.x, clientY - screen.y) <= 150) {
          waterX = cx;
          waterZ = cz;
          hit = true;
        }
      }
    }
    if (!hit) return false;
    const snappedHit = this.snapBobberTarget(position.x, position.z, waterX, waterZ);
    waterX = snappedHit.x;
    waterZ = snappedHit.z;
    if (!this.hasFishingTool()) {
      this.floatAbovePlayer('Requires a Fishing Rod or Net', 'info');
      return true;
    }
    this.startFishingCast(waterX, waterZ, this.classifyFishingWater(waterX, waterZ));
    return true;
  }

  /** True when the desktop pointer hovers live water within 6.5 units of the hero. */
  private isPointerOverFishingWater(): boolean {
    if (!this.playing || this.paused || this.downed || !this.alive || this.transition) return false;
    if (this.dungeonId || this.world.activeRobot || this.isCoarse) return false;
    const pointer = this.input.getPointerScreen();
    if (!pointer.active) return false;
    if (!this.screenToWaterPoint(pointer.x, pointer.y, this.fishingRayHit)) return false;
    const hit = this.fishingRayHit;
    if (Math.abs(hit.x) > 178 || Math.abs(hit.z) > 178 || !isWaterAt(hit.x, hit.z, 0)) return false;
    const position = this.character.root.position;
    return Math.hypot(hit.x - position.x, hit.z - position.z) <= FISHING_REACH;
  }

  /** Toggles the desktop fishing-rod cursor while hovering fishable water. */
  private updateFishingCursor(): void {
    const over = this.isPointerOverFishingWater();
    if (over === this.fishingHoverCursor) return;
    this.fishingHoverCursor = over;
    if (typeof document !== 'undefined') document.body.classList.toggle('fishing-water-hover', over);
    this.canvas.style.cursor = over ? FISHING_CURSOR : '';
  }

  /** Deep water = a river_water tile whose four orthogonal neighbours are water too. */
  private isDeepWaterTile(map: TiledMap, tx: number, ty: number): boolean {
    if (tileNameAt(map, 'water', tx, ty) !== 'river_water') return false;
    return (
      tileNameAt(map, 'water', tx - 1, ty) === 'river_water' &&
      tileNameAt(map, 'water', tx + 1, ty) === 'river_water' &&
      tileNameAt(map, 'water', tx, ty - 1) === 'river_water' &&
      tileNameAt(map, 'water', tx, ty + 1) === 'river_water'
    );
  }

  private rodTipPoint(): THREE.Vector3 {
    // Anchor the line to the world-space tip of the held 3D fishing rod.
    if (this.character.getFishingRodTip(this.fishingScratch)) return this.fishingScratch;
    const p = this.character.root.position;
    return this.fishingScratch.set(p.x + Math.sin(this.facing) * 0.55, 1.42, p.z + Math.cos(this.facing) * 0.55);
  }

  private startFishingCast(x: number, z: number, kind: FishingWaterKind): void {
    const p = this.character.root.position;
    this.fishingPhase = 'waiting';
    this.fishingTimer = FISHING_WAIT_MIN + Math.random() * (FISHING_WAIT_MAX - FISHING_WAIT_MIN);
    this.fishingX = x;
    this.fishingZ = z;
    this.fishingKind = kind;
    // Face the open-water bobber point smoothly, then cast onto the water surface.
    this.facing = Math.atan2(x - p.x, z - p.z);
    this.character.root.rotation.y = this.facing;
    this.character.setGatherTool(null);
    this.character.setFishingRodActive(true);
    this.fishingView.cast(this.rodTipPoint(), this.fishingAnchor.set(x, FISHING_SURFACE_Y, z));
    this.events.onSfx?.('splash');
    this.beginSwing('gather', false, null, null);
  }

  private stopFishing(message?: string): void {
    if (this.fishingPhase === 'idle' && !this.fishingView.isActive) return;
    this.fishingPhase = 'idle';
    this.fishingTimer = 0;
    this.fishingView.stop();
    this.character.setFishingRodActive(false);
    this.currentTarget = null;
    if (message) this.floatAbovePlayer(message, 'info');
  }

  private handleFishingInteraction(target: InteractionTarget): void {
    if (target.kind !== 'water') return;
    if (this.fishingPhase === 'idle') {
      if (!this.hasFishingTool()) {
        this.floatAbovePlayer('Requires a Fishing Rod or Net', 'info');
        return;
      }
      this.startFishingCast(target.waterX, target.waterZ, target.waterKind);
      return;
    }
    if (this.fishingPhase === 'bite') {
      this.reelFishingCatch(true);
      return;
    }
    this.stopFishing('Line reeled in');
  }

  /** Ticks the idle wait, the "!" splash window and the slower automatic reels. */
  private updateFishing(dt: number, moving: boolean): void {
    const position = this.character.root.position;
    // Keep the temporary hand rod in sync with every start and stop path.
    this.character.setFishingRodActive(this.fishingPhase !== 'idle');
    if (this.fishingPhase !== 'idle') {
      const away = Math.hypot(position.x - this.fishingX, position.z - this.fishingZ);
      if (moving || !this.hasFishingTool() || this.dungeonId || this.world.activeRobot || away > FISHING_REACH + 1) {
        this.stopFishing(moving ? 'Line reeled in' : undefined);
      } else {
        this.fishingTimer -= dt;
        if (this.fishingPhase === 'waiting' && this.fishingTimer <= 0) {
          // Bite! Open the 1.8s reaction window with the bright yellow "!" cue.
          this.fishingPhase = 'bite';
          this.fishingTimer = FISHING_REACTION_WINDOW;
          this.fishingView.setBite(true);
          this.events.onSfx?.('bite');
          this.floatAt('!', this.fishingScratch.set(this.fishingX, FISHING_SURFACE_Y + 0.95, this.fishingZ), 'gold');
          this.spawnSparks(this.scratchA.set(this.fishingX, FISHING_SURFACE_Y + 0.12, this.fishingZ), 0x9ff4ff, 6);
        } else if (this.fishingPhase === 'bite' && this.fishingTimer <= 0) {
          // Missed the reaction window: no fish, no XP, reset the bobber for the next bite.
          this.fishingView.setBite(false);
          this.floatAbovePlayer('The fish got away!', 'info');
          this.events.onToast?.('The fish got away!');
          this.events.onSfx?.('splash');
          this.fishingPhase = 'waiting';
          this.fishingTimer = FISHING_WAIT_MIN + Math.random() * (FISHING_WAIT_MAX - FISHING_WAIT_MIN);
          this.fishingView.cast(this.rodTipPoint(), this.fishingAnchor.set(this.fishingX, FISHING_SURFACE_Y, this.fishingZ));
        }
      }
    }
    if (this.fishingView.isActive) this.fishingView.update(dt, this.elapsed, this.rodTipPoint());
  }

  private reelFishingCatch(bonus: boolean): void {
    const position = this.character.root.position;
    if (!this.hasFishingTool() || this.dungeonId || this.world.activeRobot || Math.hypot(position.x - this.fishingX, position.z - this.fishingZ) > FISHING_REACH + 1.5) {
      this.stopFishing();
      return;
    }
    const caught = rollFishingCatch(this.skills.fishing.level, this.fishingKind);
    if (!canAddInventory(this.inventory, caught.key, 1)) {
      this.backpackFullMessage();
      this.stopFishing();
      return;
    }
    const doubleCatch = hasMasteryCape(this.worn, 'fishing') && Math.random() < 0.2;
    const catchAmount = doubleCatch ? 2 : 1;
    addInventory(this.inventory, caught.key, catchAmount);
    this.counters.fish += catchAmount;
    this.advanceQuest('fish', catchAmount);
    if (Math.hypot(this.fishingX + 89, this.fishingZ - 119) < 24) this.advanceQuest('mistshoreFish', catchAmount);
    const xpGained = Math.round(caught.xp * (bonus ? FISHING_BONUS_XP_MULT : 1));
    this.grantSkillXp('fishing', xpGained);
    this.floatAbovePlayer(`+${itemDef(caught.key).short} ×${catchAmount}${bonus ? ' · Perfect Reel!' : ''}${doubleCatch ? ' · Mastery!' : ''}`, 'gold');
    this.events.onToast?.(`Caught ${caught.label} ×${catchAmount} · +${xpGained} Fishing XP`);
    this.spawnSparks(this.scratchA.set(this.fishingX, FISHING_SURFACE_Y + 0.15, this.fishingZ), caught.color, 10);
    this.events.onSfx?.('splash');
    this.character.setGatherTool(null);
    this.beginSwing('gather', false, null, null);
    this.emitProgress();
    if (this.authority === 'client') this.events.onPartyAction?.({ kind: 'fish-catch', key: caught.key });
    else this.emitPartyChanged();
    // Reset the bobber for the next bite while the hero stays beside the water.
    this.fishingPhase = 'waiting';
    this.fishingTimer = FISHING_WAIT_MIN + Math.random() * (FISHING_WAIT_MAX - FISHING_WAIT_MIN);
    this.fishingView.setBite(false);
    this.fishingView.cast(this.rodTipPoint(), this.fishingAnchor.set(this.fishingX, FISHING_SURFACE_Y, this.fishingZ));
  }

  private openTiledChest(chest: TiledLootChest): void {
    if (chest.opened) {
      this.floatAbovePlayer('Chest is empty', 'info');
      return;
    }
    this.world.openTiledChest(chest);
    const coins = 25 + Math.floor(Math.random() * 36);
    this.inventory.coins = Math.min(99_999_999, this.inventory.coins + coins);
    const pool: InventoryKey[] = ['rations', 'cookedTrout', 'speedPotion', 'arrows', 'ironBar', 'cookedLobster'];
    const drop = pool[Math.floor(Math.random() * pool.length)];
    const added = canAddInventory(this.inventory, drop, 1) ? addInventory(this.inventory, drop, 1) : 0;
    this.floatAbovePlayer(`+${coins} GP`, 'gold');
    if (added > 0) this.floatAt(`+${itemDef(drop).short}`, this.scratchB.set(chest.x, 1.75, chest.z), 'gold');
    if (this.dungeonId === 'shadowCrypt' && addInventory(this.inventory, 'ancientSchematic', 1) > 0) {
      this.floatAt('+Ancient Schematic', this.scratchB.set(chest.x, 2.2, chest.z), 'gold');
      this.events.onToast?.('Recovered the Ancient Schematic — return to the Archivist for Awakening II');
      this.advanceQuest('ancientSchematic', 1);
    }
    this.events.onSfx?.('coin');
    this.spawnSparks(this.scratchA.set(chest.x, 0.9, chest.z), 0xffd45e, 10);
    this.emitProgress();
    if (this.authority === 'client') {
      this.events.onPartyAction?.({ kind: 'coins', amount: Math.min(200, coins) });
      if (added > 0) this.events.onPartyAction?.({ kind: 'loot', items: { [drop]: 1 } });
    } else {
      this.emitPartyChanged();
    }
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
    if (!this.playing || this.paused || this.downed || !this.alive || this.transition) return;
    if (this.homeChannel > 0) this.interruptHomeChannel();
    const guarding = this.guardHeld && this.blockCooldown <= 0;
    if (guarding || this.character.isAttacking) return;
    this.startCombatAttack(null, null);
  }

  private handleInteractPressedImmediate(): void {
    if (!this.playing || this.paused || this.downed || !this.alive || this.transition) return;
    if (this.character.isAttacking && this.fishingPhase === 'idle') {
      // Mobile INTERACT still starts fishing beside water while a gathering swing plays.
      const pos = this.character.root.position;
      const canFishHere = !this.dungeonId && !this.world.activeRobot &&
        (this.findNearbyWaterTarget(pos.x, pos.z) || this.currentTarget?.kind === 'water');
      if (!canFishHere) return;
    }
    if (this.homeChannel > 0) this.interruptHomeChannel();
    const target = this.refreshInteractionTarget();
    if (target) this.useInteraction(target);
  }

  private handleRationPressedImmediate(): void {
    if (!this.playing || this.paused) return;
    this.useRation();
  }

  private handleBlockPressedImmediate(): void {
    if (!this.playing || this.paused || this.downed || !this.alive || this.transition) return;
    this.updateGuardState(0, true);
  }

  private handleDodgePressedImmediate(): void {
    if (!this.playing || this.paused || this.downed || !this.alive || this.transition) return;
    const move = this.input.getMovement();
    this.startDodge(move.active, move.x, move.y);
  }

  /** Starts a stamina-gated Dodge Roll (or Jet-Dash with Thruster Dash Boots). */
  private startDodge(moveActive: boolean, moveX: number, moveY: number): boolean {
    if (!this.playing || this.paused || this.downed || !this.alive || this.transition) return false;
    if (this.dodgeTime > 0) return false;
    if (this.dodgeCooldown > 0) {
      this.floatAbovePlayer(`Dodge ready in ${this.dodgeCooldown.toFixed(1)}s`, 'info');
      return false;
    }
    if (this.stamina < DODGE_STAMINA_COST) {
      this.floatAbovePlayer(`Not enough Stamina (${DODGE_STAMINA_COST})`, 'info');
      this.events.onToast?.(`Dodge Roll needs ${DODGE_STAMINA_COST} Stamina`);
      return false;
    }
    let dx = 0;
    let dz = 0;
    if (moveActive && (Math.abs(moveX) > 0.05 || Math.abs(moveY) > 0.05)) {
      const yaw = this.cameraYaw;
      const forwardX = -Math.sin(yaw);
      const forwardZ = -Math.cos(yaw);
      const rightX = Math.cos(yaw);
      const rightZ = -Math.sin(yaw);
      dx = rightX * moveX + forwardX * moveY;
      dz = rightZ * moveX + forwardZ * moveY;
    }
    const len = Math.hypot(dx, dz);
    if (len > 0.001) {
      dx /= len;
      dz /= len;
    } else {
      dx = Math.sin(this.facing);
      dz = Math.cos(this.facing);
    }
    const jet = this.worn.legs === 'thrusterBoots';
    this.stamina -= DODGE_STAMINA_COST;
    this.dodgeDirX = dx;
    this.dodgeDirZ = dz;
    this.dodgeDistance = jet ? JET_DISTANCE : DODGE_DISTANCE;
    this.dodgeTotal = DODGE_TIME;
    this.dodgeTime = DODGE_TIME;
    this.dodgeCooldownMax = jet ? JET_COOLDOWN : DODGE_COOLDOWN;
    this.dodgeCooldown = this.dodgeCooldownMax;
    this.dodgeInvuln = DODGE_IFRAMES;
    this.jetDashing = jet;
    this.jetTrailTimer = 0;
    // Rolling cancels guard, channeling and any wind-up.
    this.guardHeld = false;
    this.blockPressClock = -1;
    this.blockCooldown = Math.max(this.blockCooldown, 0.2);
    this.character.setGuarding(false);
    if (this.homeChannel > 0) this.interruptHomeChannel();
    if (this.pendingHit || this.pendingRanged) {
      this.pendingHit = false;
      this.pendingRanged = null;
      this.clearRangedShot();
    }
    const fx = Math.sin(this.facing);
    const fz = Math.cos(this.facing);
    const rx = Math.cos(this.facing);
    const rz = -Math.sin(this.facing);
    const forwardDot = dx * fx + dz * fz;
    const sideDot = dx * rx + dz * rz;
    const dir = Math.abs(forwardDot) >= Math.abs(sideDot)
      ? (forwardDot >= 0 ? 'forward' : 'backward')
      : (sideDot >= 0 ? 'right' : 'left');
    this.character.playDodge(dir, DODGE_TIME);
    const p = this.character.root.position;
    this.spawnSparks(this.scratchA.set(p.x, 0.9, p.z), jet ? 0x7df3ff : 0xdff8ff, jet ? 8 : 5);
    this.emitGuard(true);
    return true;
  }

  private tickStateSending(dt: number): void {
    if (this.alive && !this.downed) {
      const safePos = this.character.root.position;
      if (!this.dungeonId && !this.world.activeRobot && !this.isWilderness(safePos.x, safePos.z)) {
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
    if ((this.character.isAttacking && target.kind !== 'water') || !this.alive || this.downed || this.transition) return;
    if (target.kind === 'water') {
      this.handleFishingInteraction(target);
      return;
    }
    if (target.kind === 'chest') {
      this.openTiledChest(target.chest);
      return;
    }
    if (target.kind === 'forage') {
      this.harvestForage(target.forage);
      return;
    }
    if (target.kind === 'station') {
      if (target.station === 'spinning_wheel') {
        this.spinWoolAtWheel();
        return;
      }
      if (target.station === 'rift_gate') {
        if (!this.ironGateUnlocked) {
          if (this.questAccepted['q9_opening_conduit'] && this.inventory.riftBeacon > 0) {
            this.inventory.riftBeacon -= 1;
            this.advanceQuest('placeRiftBeacon', 1);
            const gate = STATIONS.find((station) => station.id === 'rift_gate');
            if (gate) {
              this.spawnSparks(this.scratchA.set(gate.x, 2.2, gate.z), 0xb48cff, 20);
              this.spawnSparks(this.scratchA.set(gate.x, 1.4, gate.z), 0x9ff4ff, 16);
            }
            this.floatAbovePlayer('Rift Beacon placed on the pedestal!', 'xp');
            this.events.onToast?.('Rift Beacon placed! Return to Archivist Vaelen to open the Dimensional Rift Gate.');
            this.events.onSaveCheckpoint?.('bank');
            this.emitQuests();
            return;
          }
          const actTwoDone = QUESTS.filter((q) => q.act === 'Act II' && this.questClaimed[q.id]).length;
          this.floatAbovePlayer(`Rift Gate locked · Awakening ${actTwoDone}/5`, 'info');
          this.events.onToast?.('Dimensional Rift Pedestal is inactive. Complete Opening the Conduit (Quest 9) for Archivist Vaelen to open the Rift Gate.');
          return;
        }
        this.enterRobotWorld();
        return;
      }
      if (target.station === 'rift_return') {
        this.leaveRobotWorld();
        return;
      }
      if (target.station === 'trial_obelisk' || target.station === 'robot_trial_obelisk') {
        this.touchTrialObelisk();
        return;
      }
      if (target.station === 'titanium_node' || target.station === 'coal_node' || target.station === 'aether_node' || target.station === 'core_node') {
        this.harvestRobotNode(target);
        return;
      }
      if (target.station === 'scrap_pile') {
        this.harvestScrapPile(target);
        return;
      }
      if (target.station === 'data_cache') {
        this.collectDataCache(target);
        return;
      }
      if (target.station === 'relic_altar') {
        if (this.inventory.ancientSchematic <= 0) {
          this.inventory.ancientSchematic = 1;
          this.floatAt('+Ancient Schematic', this.scratchB.set(target.anchor.x, 2.3, target.anchor.z), 'xp');
          this.events.onToast?.('Recovered the Ancient Schematic from the Quest Relic Altar!');
          this.events.onSfx?.('pick');
          this.spawnSparks(this.scratchA.set(target.anchor.x, 1.4, target.anchor.z), 0xb48cff, 14);
        } else {
          this.floatAbovePlayer('The relic altar hums with old power', 'info');
          this.events.onToast?.('Quest Relic Altar: you already carry the Ancient Schematic.');
        }
        this.advanceQuest('ancientSchematic', 1);
        this.emitQuests();
        return;
      }
      if (target.station === 'robot_chest') {
        this.openRobotDungeonChest(target.anchor.x, target.anchor.z);
        return;
      }
      if (target.station === 'plasma_node' || target.station === 'overclocked_node') {
        this.harvestRobotDungeonNode(target);
        return;
      }
      if (DUNGEON_STATION_IDS.has(target.station)) {
        if (isRobotDungeonEntrance(target.station)) {
          // Iron Lattice dungeons open the Normal / Heroic mode menu.
          this.events.onOpenStation?.(target.station);
        } else if (target.station.startsWith('enter_')) {
          const def = DUNGEON_DEFS.find((entry) => entry.entranceStation === target.station);
          if (def) this.enterDungeon(def.id);
        } else if (target.station.startsWith('exit_')) {
          this.leaveDungeon();
        }
        return;
      }
      if (target.station === 'altar') {
        if (!this.ironGateUnlocked && this.questAccepted['q9_opening_conduit'] && this.inventory.riftBeacon > 0) {
          this.inventory.riftBeacon -= 1;
          this.advanceQuest('placeRiftBeacon', 1);
          const altar = STATIONS.find((station) => station.id === 'altar');
          if (altar) {
            this.spawnSparks(this.scratchA.set(altar.x, 2.0, altar.z), 0xb48cff, 18);
            this.spawnSparks(this.scratchA.set(altar.x, 1.4, altar.z), 0x9ff4ff, 14);
          }
          this.floatAbovePlayer('Rift Beacon placed on the Stone Ruins Pedestal!', 'xp');
          this.events.onToast?.('Rift Beacon placed! Return to Archivist Vaelen to open the Dimensional Rift Gate.');
          this.events.onSaveCheckpoint?.('bank');
          this.emitQuests();
          this.emitPartyChanged();
          return;
        }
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
          this.floatAbovePlayer('Locked: complete Vault & Vanguard', 'info');
          this.events.onToast?.('Quest Shortcut Gate is locked. Complete Vault & Vanguard (Quest 4) for Captain Roland at the Grand Bank Hall.');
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
    if (target.kind === 'sheep') {
      if (target.shear) this.tryShearNearbySheep(true);
      else this.startCombatAttack(null, null, null, target.sheep);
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
    this.stamina = MAX_STAMINA;
    this.sinceDamage = 0;
    this.floatAbovePlayer('Prayer restored', 'heal');
    this.floatAbovePlayer('Stamina refreshed', 'info');
    let cursedXp = 0;
    if (this.inventory.bones > 0 && this.inventory.cursedDust > 0) {
      this.inventory.bones -= 1;
      this.inventory.cursedDust -= 1;
      cursedXp = BONES_PRAYER_XP * 3;
      this.grantSkillXp('prayer', cursedXp);
      this.floatAbovePlayer(`+${cursedXp} Prayer XP (3× Cursed Dust)`, 'xp');
      this.events.onToast?.(`Cursed Dust + Bones consecrated: +${cursedXp} Prayer XP (3× blessing)!`);
      if (this.authority === 'client') {
        this.events.onPartyAction?.({ kind: 'consume', key: 'bones', amount: 1 });
        this.events.onPartyAction?.({ kind: 'consume', key: 'cursedDust', amount: 1 });
      } else {
        this.emitPartyChanged();
      }
    }
    if (altar) {
      this.floatAt('+25% damage · 60s', this.scratchB.set(altar.x, 2.6, altar.z), 'gold');
      this.spawnSparks(this.scratchA.set(altar.x, 2.0, altar.z), 0xffe29a, 14);
      this.spawnSparks(this.scratchA.set(altar.x, 2.0, altar.z), 0x9fe8ff, 10);
    }
    this.events.onToast?.('Prayer Altar: Prayer buff refreshed (+25% damage for 60s) and stamina restored');
    if (cursedXp > 0) this.emitProgress();
  }

  private enterRobotWorld(): void {
    if (this.world.activeRobot) return;
    this.stopFishing();
    this.startDungeonTransition(() => {
      this.world.setActiveDungeon(null);
      this.sceneRenderer.setUndergroundBackdrop(false);
      this.world.setActiveRobotWorld(true);
      this.relocatePlayer(ROBOT_LAYOUT.spawn.x, ROBOT_LAYOUT.spawn.z, ROBOT_LAYOUT.spawn.yaw);
      this.events.onToast?.('Entering The Iron Lattice — Scrapyard Sanctuary');
    });
  }

  private leaveRobotWorld(): void {
    if (!this.world.activeRobot) return;
    this.stopFishing();
    this.startDungeonTransition(() => {
      this.world.setActiveRobotWorld(false);
      this.relocatePlayer(ROBOT_LAYOUT.surfaceReturn.x, ROBOT_LAYOUT.surfaceReturn.z, ROBOT_LAYOUT.surfaceReturn.yaw);
      this.events.onToast?.('Returned to the Stone Ruins');
    });
  }

  /** Mines a Titanium / Aether / Overclocked node in The Iron Lattice. */
  private harvestRobotNode(target: InteractionTarget): void {
    if (!this.playing || !this.alive || this.downed) return;
    const x = target.anchor.x;
    const z = target.anchor.z;
    const nodeKey = `${Math.round(x)},${Math.round(z)}`;
    if (this.elapsed < (this.robotNodeReadyAt.get(nodeKey) ?? 0)) {
      this.floatAbovePlayer('Node recharging', 'info');
      return;
    }
    const info = target.station === 'titanium_node'
      ? { req: 22, item: 'titanium' as InventoryKey, label: 'Titanium Ore', xp: 55, color: 0x8fd4ff }
      : target.station === 'coal_node'
        ? { req: 22, item: 'coal' as InventoryKey, label: 'Coal', xp: 35, color: 0x9aa4b0 }
        : target.station === 'aether_node'
          ? { req: 26, item: 'aetherCrystal' as InventoryKey, label: 'Aether Crystal', xp: 75, color: 0xd7b3ff }
          : { req: 30, item: 'overclockedCore' as InventoryKey, label: 'Overclocked Core', xp: 110, color: 0xff935c };
    if (this.skills.mining.level < info.req) {
      const message = `Requires Mining Lv ${info.req}`;
      this.floatAbovePlayer(message, 'info');
      this.events.onToast?.(message);
      return;
    }
    if (!canAddInventory(this.inventory, info.item, 1)) {
      this.backpackFullMessage();
      return;
    }
    addInventory(this.inventory, info.item, 1);
    this.counters.ores += 1;
    this.grantSkillXp('mining', info.xp);
    this.robotNodeReadyAt.set(nodeKey, this.elapsed + 120);
    this.events.onSfx?.('pick');
    this.floatAt(`+1 ${info.label}`, this.scratchB.set(x, 2.15, z), 'ore');
    if (info.item === 'titanium') this.advanceQuest('mineTitanium', 1);
    this.spawnSparks(this.scratchA.set(x, 1.0, z), info.color, 7);
    if (this.authority === 'client') this.events.onPartyAction?.({ kind: 'loot', items: { [info.item]: 1 } });
    else this.emitPartyChanged();
    this.emitProgress();
  }

  /** Salves a Rust Wastes scrap pile for Coils, Gears or Circuit Boards. */
  private harvestScrapPile(target: InteractionTarget): void {
    if (!this.playing || !this.alive || this.downed) return;
    const x = target.anchor.x;
    const z = target.anchor.z;
    const nodeKey = `scrap:${Math.round(x)},${Math.round(z)}`;
    if (this.elapsed < (this.robotNodeReadyAt.get(nodeKey) ?? 0)) {
      this.floatAbovePlayer('Scrap pile recharging', 'info');
      return;
    }
    const picks: InventoryKey[] = [Math.random() < 0.5 ? 'gear' : 'circuitBoard', Math.random() < 0.55 ? 'copperCoil' : 'scrap'];
    const granted: InventoryKey[] = [];
    for (const key of picks) {
      if (!canAddInventory(this.inventory, key, 1)) continue;
      addInventory(this.inventory, key, 1);
      granted.push(key);
    }
    if (granted.length === 0) {
      this.backpackFullMessage();
      return;
    }
    this.robotNodeReadyAt.set(nodeKey, this.elapsed + 14);
    this.advanceQuest('salvageScrap', 1);
    this.events.onSfx?.('pick');
    for (let i = 0; i < granted.length; i++) {
      this.floatAt(`+1 ${itemLabel(granted[i])}`, this.scratchB.set(x, 2.0 + i * 0.28, z), 'ore');
    }
    this.spawnSparks(this.scratchA.set(x, 1.0, z), 0xd7a25c, 8);
    if (this.authority === 'client') {
      const items: Partial<Record<InventoryKey, number>> = {};
      for (const key of granted) items[key] = (items[key] ?? 0) + 1;
      this.events.onPartyAction?.({ kind: 'loot', items });
    } else {
      this.emitPartyChanged();
    }
    this.emitProgress();
  }

  /** Recovers a Silicon Canyon quest data-cache for the Derelict Bunker side quests. */
  private collectDataCache(target: InteractionTarget): void {
    if (!this.playing || !this.alive || this.downed) return;
    const x = target.anchor.x;
    const z = target.anchor.z;
    const nodeKey = `cache:${Math.round(x)},${Math.round(z)}`;
    if (this.robotDataCaches.has(nodeKey)) {
      this.floatAbovePlayer('Data-cache already recovered', 'info');
      return;
    }
    if (this.elapsed < (this.robotNodeReadyAt.get(nodeKey) ?? 0)) return;
    this.robotDataCaches.add(nodeKey);
    this.robotNodeReadyAt.set(nodeKey, this.elapsed + 1.0);
    this.inventory.coins = Math.min(99_999_999, this.inventory.coins + 25);
    this.grantSkillXp('mining', 30);

    this.events.onSfx?.('pick');
    this.floatAt('+1 Data-Cache', this.scratchB.set(x, 2.1, z), 'xp');
    this.floatAbovePlayer('+25 GP', 'gold');
    this.spawnSparks(this.scratchA.set(x, 1.1, z), 0x7df3ff, 10);
    if (this.authority === 'client') this.events.onPartyAction?.({ kind: 'coins', amount: 25 });
    else this.emitPartyChanged();
    this.emitProgress();
  }

  /** Starts or reports the 5-floor Co-Op Aether Gauntlet at the Trial Obelisk. */
  private touchTrialObelisk(): void {
    if (!this.ironGateUnlocked) {
      this.floatAbovePlayer('Trial Obelisk dormant · unlock the Rift Gate first', 'info');
      this.events.onToast?.('Trial Obelisk: complete Awakening of the Iron Lattice to awaken the 5-Floor Aether Gauntlet.');
      return;
    }
    if (this.gauntletFloor < 1 || this.gauntletFloor > 5) {
      this.gauntletFloor = 1;
      this.gauntletCharge = 0;
      this.floatAbovePlayer('Aether Gauntlet · Floor 1/5', 'xp');
      this.events.onToast?.('Aether Gauntlet started! Floor 1/5 — defeat robot enemies in The Iron Lattice to charge each floor (Co-Op shared).');
    } else {
      const need = this.gauntletFloor * 2;
      this.floatAbovePlayer(`Floor ${this.gauntletFloor}/5 · ${Math.min(need, this.gauntletCharge)}/${need}`, 'info');
      this.events.onToast?.(`Aether Gauntlet Floor ${this.gauntletFloor}/5 — ${Math.min(need, this.gauntletCharge)}/${need} aether charge`);
    }
  }

  private chargeGauntlet(amount: number): void {
    if (this.gauntletFloor < 1 || this.gauntletFloor > 5) return;
    const need = this.gauntletFloor * 2;
    this.gauntletCharge += amount;
    if (this.gauntletCharge < need) return;
    const cleared = this.gauntletFloor;
    if (cleared >= 5) {
      this.gauntletFloor = 0;
      this.gauntletCharge = 0;
      this.inventory.coins = Math.min(99_999_999, this.inventory.coins + 600);
      this.grantSkillXp('combat', 600);
      this.floatAbovePlayer('Aether Gauntlet complete! +600 GP · +600 Combat XP', 'gold');
      this.events.onToast?.('Aether Gauntlet Floor 5 cleared! Co-Op run complete — +600 GP and +600 Combat XP');
      this.events.onSaveCheckpoint?.('boss');
      if (this.authority === 'client') this.events.onPartyAction?.({ kind: 'coins', amount: 600 });
      else this.emitPartyChanged();
      this.emitProgress();
      return;
    }
    this.gauntletFloor = cleared + 1;
    this.gauntletCharge = 0;
    this.floatAbovePlayer(`Aether Gauntlet Floor ${cleared} cleared!`, 'xp');
    this.events.onToast?.(`Aether Gauntlet Floor ${cleared}/5 cleared — Floor ${this.gauntletFloor}/5 started (${this.gauntletFloor * 2} aether charge needed)`);
    this.emitProgress();
  }

  /** Auto-Harvester Companion Drone: harvests a nearby tree or rock every 12s. */
  private updateCompanionDrone(dt: number): void {
    if (this.worn.cape !== 'harvesterDrone' || !this.playing || !this.alive || this.downed || this.transition) {
      this.harvesterTimer = 0;
      return;
    }
    this.harvesterTimer += dt;
    if (this.harvesterTimer < 12) return;
    this.harvesterTimer = 0;
    const pos = this.character.root.position;
    let best: ResourceNode | null = null;
    let bestDist = 12;
    for (const node of this.world.activeNearbyNodes) {
      if (node.depleted || node.kind === 'fish') continue;
      const d = Math.hypot(node.x - pos.x, node.z - pos.z);
      if (d < bestDist) {
        bestDist = d;
        best = node;
      }
    }
    if (!best) return;
    const domain: 'tree' | 'ore' = best.kind === 'rock' ? 'ore' : 'tree';
    const tier = domain === 'ore' ? best.oreTier : best.treeKind;
    if (tier === 'none') return;
    if (harvestCheck(domain, tier, this.skills, this.upgrades).blocked) return;
    const itemKey = this.nodeItemKey(best);
    if (!canAddInventory(this.inventory, itemKey, 1)) return;
    const result = this.world.harvest(best, performance.now());
    if (!result || result.resource === 'fish') return;
    addInventory(this.inventory, result.key, result.amount);
    if (result.resource === 'wood') {
      this.counters.logs += result.amount;
      this.advanceQuest('logs', result.amount);
    } else {
      this.counters.ores += result.amount;
    }
    this.floatAt(`Drone +1 ${itemDef(result.key).short}`, this.scratchB.set(best.x, 2.2, best.z), 'xp');
    this.grantSkillXp(result.resource === 'wood' ? 'woodcutting' : 'mining', Math.round(result.xp * 0.5));
    this.spawnSparks(this.scratchA.set(best.x, 1.1, best.z), 0x7df3ff, 5);
    if (result.resource === 'ore' && result.depleted) this.spawnOreChipBurst(best, result.tier);
    if (this.authority !== 'client') this.emitPartyChanged();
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
    // Hold the loaded GLB Axe or Pickaxe in handslot.r during the gather swing.
    if (result.resource === 'wood') this.character.setGatherTool('axe', this.upgrades.hatchet);
    else if (result.resource === 'ore') this.character.setGatherTool('pickaxe', this.upgrades.pickaxe);
    else this.character.setGatherTool(null);
    this.beginSwing('gather', false, null, null);
    const skill: SkillName = result.resource === 'wood' ? 'woodcutting' : result.resource === 'ore' ? 'mining' : 'fishing';
    const awakenChance = skill === 'woodcutting' ? (this.upgrades.awaken.hatchet ?? 0) * 0.05 : skill === 'mining' ? (this.upgrades.awaken.pickaxe ?? 0) * 0.05 : 0;
    const doubleYield = hasMasteryCape(this.worn, skill) && Math.random() < 0.2 + awakenChance;
    const totalAmount = result.amount + (doubleYield ? 1 : 0);
    addInventory(this.inventory, result.key, totalAmount);
    if (result.resource === 'wood') this.counters.logs += totalAmount;
    else if (result.resource === 'ore') this.counters.ores += totalAmount;
    else this.counters.fish += totalAmount;
    if (result.resource === 'wood') this.advanceQuest('logs', totalAmount);
    else if (result.resource === 'fish') this.advanceQuest('fish', totalAmount);
    else if (result.resource === 'ore' && result.key === 'copper') this.advanceQuest('mineCopper', totalAmount);
    else if (result.resource === 'ore' && result.key === 'tin') this.advanceQuest('mineTin', totalAmount);
    else if (result.resource === 'ore' && result.key === 'iron') this.advanceQuest('mineIron', totalAmount);
    const short = itemDef(result.key).short;
    this.floatAbovePlayer(`+${short} ×${totalAmount}${doubleYield ? ' · Mastery!' : ''}`, result.resource === 'fish' ? 'gold' : result.resource);
    this.grantSkillXp(skill, result.xp);
    this.spawnSparks(
      this.scratchA.set(node.x, 1.15, node.z),
      WEAPON_COLORS[result.tier] ?? 0xf2b14a,
      5,
    );
    if (result.resource === 'ore' && result.depleted) this.spawnOreChipBurst(node, result.tier);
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

  /** Crisp weapon swing cooldown synced to the swing animation frame. */
  private weaponCooldownDuration(): number {
    if (this.upgrades.bow !== 'none' || /bow$/i.test(this.worn.mainhand ?? '')) return 0.85;
    const key = (this.worn.mainhand ?? '').toLowerCase();
    if (/greatsword|2h|twohand|claymore|cleaver|greataxe|battleaxe|warhammer|maul|halberd/.test(key)) return 0.85;
    return 0.65;
  }

  private startCombatAttack(
    preferredEnemy: Enemy | null,
    preferredBoss: Boss | null,
    preferredLivestock: LivestockAnimal | null = null,
    preferredSheep: SunvaleSheep | null = null,
  ): void {
    if (this.weaponSwingCooldown > 0 || this.character.isAttacking || !this.alive || this.downed) return;
    if (this.upgrades.bow !== 'none') {
      this.startRangedAttack(this.upgrades.bow, preferredEnemy, preferredBoss, preferredLivestock, preferredSheep);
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
    const canSee = (x: number, z: number): boolean => this.world.hasLineOfSight(position.x, position.z, x, z);
    let enemy: Enemy | null = null;
    if (preferredEnemy && preferredEnemy.alive) {
      const d = Math.hypot(preferredEnemy.root.position.x - position.x, preferredEnemy.root.position.z - position.z);
      if (d <= 4.2 && canSee(preferredEnemy.root.position.x, preferredEnemy.root.position.z)) enemy = preferredEnemy;
    }
    if (!enemy) {
      let bestDist = 3.4;
      for (const candidate of this.world.enemies) {
        if (!candidate.alive) continue;
        const dist = Math.hypot(candidate.root.position.x - position.x, candidate.root.position.z - position.z);
        if (dist <= bestDist && inFrontCone(candidate.root.position.x, candidate.root.position.z) && canSee(candidate.root.position.x, candidate.root.position.z)) {
          enemy = candidate;
          bestDist = dist;
        }
      }
    }
    let boss: Boss | null = null;
    if (preferredBoss && preferredBoss.alive) {
      const d = Math.hypot(preferredBoss.root.position.x - position.x, preferredBoss.root.position.z - position.z);
      if (d <= 4.7 + preferredBoss.bodyRadius + 0.5 && canSee(preferredBoss.root.position.x, preferredBoss.root.position.z)) boss = preferredBoss;
    }
    if (!boss) {
      let bestGap = 4.9;
      for (const candidate of this.world.bosses) {
        if (!candidate.alive || !candidate.root.visible) continue;
        const gap = Math.hypot(candidate.root.position.x - position.x, candidate.root.position.z - position.z) - candidate.bodyRadius;
        if (gap <= bestGap && canSee(candidate.root.position.x, candidate.root.position.z) && inFrontCone(candidate.root.position.x, candidate.root.position.z)) {
          boss = candidate;
          bestGap = gap;
        }
      }
    }
    let livestock: LivestockAnimal | null = null;
    if (preferredLivestock && preferredLivestock.alive) {
      const d = Math.hypot(preferredLivestock.x - position.x, preferredLivestock.z - position.z);
      if (d <= 4.4 && canSee(preferredLivestock.x, preferredLivestock.z)) livestock = preferredLivestock;
    }
    if (!livestock) {
      let bestDist = 3.4;
      for (const candidate of this.world.herd.animals) {
        if (!candidate.alive) continue;
        const dist = Math.hypot(candidate.x - position.x, candidate.z - position.z);
        if (dist <= bestDist && inFrontCone(candidate.x, candidate.z) && canSee(candidate.x, candidate.z)) {
          livestock = candidate;
          bestDist = dist;
        }
      }
      for (const candidate of this.world.wildlife.animals) {
        if (!candidate.alive) continue;
        const dist = Math.hypot(candidate.x - position.x, candidate.z - position.z);
        if (dist <= bestDist && inFrontCone(candidate.x, candidate.z) && canSee(candidate.x, candidate.z)) {
          livestock = candidate;
          bestDist = dist;
        }
      }
    }
    let sheep: SunvaleSheep | null = null;
    if (preferredSheep && preferredSheep.alive) {
      const d = Math.hypot(preferredSheep.x - position.x, preferredSheep.z - position.z);
      if (d <= 4.4 && canSee(preferredSheep.x, preferredSheep.z)) sheep = preferredSheep;
    }
    if (!sheep) {
      let bestDist = 3.4;
      for (const candidate of sunvaleSheepList()) {
        if (!candidate.alive) continue;
        const dist = Math.hypot(candidate.x - position.x, candidate.z - position.z);
        if (dist <= bestDist && inFrontCone(candidate.x, candidate.z) && canSee(candidate.x, candidate.z)) {
          sheep = candidate;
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
    if (sheep && enemy) {
      const enemyGap = Math.hypot(enemy.root.position.x - position.x, enemy.root.position.z - position.z);
      const sheepGap = Math.hypot(sheep.x - position.x, sheep.z - position.z);
      if (sheepGap < enemyGap) enemy = null;
      else sheep = null;
    }
    if (sheep && livestock) {
      const sheepGap = Math.hypot(sheep.x - position.x, sheep.z - position.z);
      const animalGap = Math.hypot(livestock.x - position.x, livestock.z - position.z);
      if (sheepGap < animalGap) livestock = null;
      else sheep = null;
    }
    if (boss && (enemy || livestock || sheep)) {
      const bossGap = Math.hypot(boss.root.position.x - position.x, boss.root.position.z - position.z) - boss.bodyRadius;
      const otherGap = enemy
        ? Math.hypot(enemy.root.position.x - position.x, enemy.root.position.z - position.z)
        : livestock
          ? Math.hypot(livestock.x - position.x, livestock.z - position.z)
          : sheep
            ? Math.hypot(sheep.x - position.x, sheep.z - position.z)
            : Infinity;
      if (bossGap < otherGap) {
        enemy = null;
        livestock = null;
        sheep = null;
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
      if (sheep) npcGap = Math.min(npcGap, Math.hypot(sheep.x - position.x, sheep.z - position.z));
      if ((!enemy && !boss && !livestock && !sheep) || pvpCandidate.dist <= npcGap + 0.2) {
        enemy = null;
        boss = null;
        livestock = null;
        sheep = null;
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
    } else if (sheep) {
      aimX = sheep.x;
      aimZ = sheep.z;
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
    preferredSheep: SunvaleSheep | null = null,
  ): void {
    if (this.inventory.arrows <= 0) {
      this.floatAbovePlayer('No Arrows', 'info');
      this.events.onToast?.('No Arrows — fletch arrows with Logs and Feathers at the Ranger Bench');
      return;
    }
    const position = this.character.root.position;
    const bowstringRange = this.inventory.reinforcedBowstrings > 0 ? 1.2 : 1;
    const range = (BOW_INFO[bow].range > 0 ? Math.max(BOW_INFO[bow].range, 22) : 22) * bowstringRange;
    const fx = Math.sin(this.facing);
    const fz = Math.cos(this.facing);
    let bestEnemy: Enemy | null = null;
    let bestBoss: Boss | null = null;
    let bestLivestock: LivestockAnimal | null = null;
    let bestSheep: SunvaleSheep | null = null;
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
      if (!this.world.hasLineOfSight(position.x, position.z, tx, tz)) return;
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
          bestSheep = null;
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
          bestSheep = null;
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
          bestSheep = null;
          bestRemote = null;
        },
        animal === preferredLivestock,
      );
    }
    for (const animal of this.world.wildlife.animals) {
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
          bestSheep = null;
          bestRemote = null;
        },
        animal === preferredLivestock,
      );
    }
    for (const sheep of sunvaleSheepList()) {
      if (!sheep.alive) continue;
      const tx = sheep.x;
      const tz = sheep.z;
      evaluate(
        Math.hypot(tx - position.x, tz - position.z),
        tx,
        tz,
        0.8,
        () => {
          bestEnemy = null;
          bestBoss = null;
          bestLivestock = null;
          bestSheep = sheep;
          bestRemote = null;
        },
        sheep === preferredSheep,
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
          bestSheep = null;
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
    } else if (bestSheep) {
      aimX = (bestSheep as SunvaleSheep).x;
      aimZ = (bestSheep as SunvaleSheep).z;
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
      sheepIndex: bestSheep ? (bestSheep as SunvaleSheep).index : null,
    };
    this.setLock(bestEnemy, bestBoss ? (bestBoss as Boss).def.id : null, bestLivestock, bestRemote ? (bestRemote as RemoteAvatar).id : null);
    this.aimedRemoteId = null;
    this.beginSwing('ranged', false, null, null);
  }

  private beginSwing(mode: 'combat' | 'ranged' | 'gather', withTrail: boolean, aimedEnemy: Enemy | null, aimedBoss: Boss | null): void {
    this.applyWeaponTrailTier();
    this.character.attack(withTrail, mode === 'gather' ? 'interacting' : 'attacking', {
      heavy: mode !== 'gather' && this.nextCrit,
      critical: mode !== 'gather' && this.nextCrit,
    });
    if (mode === 'combat' || mode === 'ranged') this.weaponSwingCooldown = this.weaponCooldownDuration();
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
    let sheepIndex: number | null = null;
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
      targetY = wildlifeAimHeight(livestock.kind);
      targetZ = livestock.z;
    } else if (target.sheepIndex !== null) {
      const sheep = sunvaleSheepList()[target.sheepIndex];
      if (sheep && sheep.alive) {
        sheepIndex = target.sheepIndex;
        targetX = sheep.x;
        targetY = 0.72;
        targetZ = sheep.z;
      }
    } else if (target.remoteId) {
      const avatar = this.remotes.get(target.remoteId);
      if (avatar) {
        remoteId = target.remoteId;
        targetX = avatar.x;
        targetY = 1.15;
        targetZ = avatar.z;
      }
    }
    // Stop projectiles at building walls: if the line to the target crosses a
    // wall or leaves an interior, the arrow ends at the wall surface and deals
    // no damage.
    if ((enemy || bossId || livestock || sheepIndex !== null || remoteId) &&
        !this.world.hasLineOfSight(position.x, position.z, targetX, targetZ)) {
      const block = this.world.lineOfSightBlockPoint(position.x, position.z, targetX, targetZ);
      targetX = block.x;
      targetY = 1.2;
      targetZ = block.z;
      enemy = null;
      bossId = null;
      livestock = null;
      sheepIndex = null;
      remoteId = null;
    }
    const from = this.arrowFrom.set(position.x + fx * 0.55, 1.45, position.z + fz * 0.55);
    const to = this.arrowTo.set(targetX, targetY, targetZ);
    const dist = from.distanceTo(to);
    const critical = this.nextCrit || this.rollMasteryCrit('ranged');
    const parryMult = critical && this.parryCounterBonus > 0 ? 1 + this.parryCounterBonus : 1;
    if (critical) {
      this.nextCrit = false;
      this.parryCounterBonus = 0;
      this.floatAbovePlayer('CRIT ×2!', 'gold');
      this.emitGuard(true);
    }
    const freeArrow = hasMasteryCape(this.worn, 'ranged') && Math.random() < 0.25;
    if (!freeArrow) {
      this.inventory.arrows -= 1;
      if (this.authority === 'client') {
        this.events.onPartyAction?.({ kind: 'consume', key: 'arrows', amount: 1 });
      } else {
        this.emitPartyChanged();
      }
    }
    const entwood = this.worn.mainhand === 'entwoodLongbow';
    const bowDamage = (entwood ? 27 : BOW_INFO[bow].damage) + awakenBonus(this.upgrades, 'bow');
    const damage = Math.round(
      finalRangedDamage(bowDamage, 2, critical, this.buffs.prayer > 0, this.buffs.aetherSurge > 0) * parryMult,
    );
    const arrowVelocity = this.inventory.reinforcedBowstrings > 0 ? 26 * 1.2 : 26;
    const shot = this.arrowSystem.acquire();
    shot.active = true;
    shot.elapsed = 0;
    shot.duration = clamp(dist / arrowVelocity, 0.2, 0.7);
    shot.from.copy(from);
    shot.to.copy(to);
    shot.enemy = enemy;
    shot.bossId = bossId;
    shot.remoteId = remoteId;
    shot.livestock = livestock;
    shot.sheepIndex = sheepIndex;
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
    // A shot stopped at a building wall never lands damage.
    if (!this.world.hasLineOfSight(shot.from.x, shot.from.z, shot.to.x, shot.to.z)) return;
    this.events.onSfx?.('arrowHit');
    let landed = false;
    if (shot.enemy && shot.enemy.alive) {
      const dx = shot.enemy.root.position.x - position.x;
      const dz = shot.enemy.root.position.z - position.z;
      const hx = shot.enemy.root.position.x;
      const hz = shot.enemy.root.position.z;
      const dealt = Math.min(shot.damage, Math.max(0, shot.enemy.hp));
      const died = shot.enemy.takeHit(shot.damage, dx, dz, shot.critical ? 0.6 : 0);
      landed = true;
      this.grantSkillXp('ranged', 14);
      this.floatAbovePlayer('+Ranged XP ×14', 'xp');
      this.grantCombatDamageXp(dealt, false);
      this.floatAt(`${shot.damage}`, this.scratchB.set(hx, 2.05, hz), shot.critical ? 'crit' : 'splat');
      this.events.onSfx?.('hit');
      if (shot.critical || died) this.triggerCombatJuice(0.12);
      if (died) this.onEnemyDefeated(shot.enemy);
      this.spawnSparks(this.scratchA.set(hx, 1.15, hz), 0xffe29a, 7);
              this.spawnSparks(this.scratchA.set(hx, 1.15, hz), this.theme.trailA, 5);
      // Entwood Longbow roots arrows briefly, slowing the target's next action.
      if (this.worn.mainhand === 'entwoodLongbow') shot.enemy.stagger(0.3);
    } else if (shot.bossId) {
      const boss = this.world.getBoss(shot.bossId);
      if (boss && boss.alive) {
        const dx = boss.root.position.x - position.x;
        const dz = boss.root.position.z - position.z;
        const dealt = Math.min(shot.damage, Math.max(0, boss.hp));
        landed = true;
        if (this.worn.mainhand === 'entwoodLongbow' && this.authority !== 'client') boss.stagger(0.25);
        this.grantSkillXp('ranged', 14);
        this.floatAbovePlayer('+Ranged XP ×14', 'xp');
        this.grantCombatDamageXp(dealt, false);
        this.floatAt(`${shot.damage}`, this.scratchB.set(boss.root.position.x, 2.3, boss.root.position.z), shot.critical ? 'crit' : 'splat');
        this.events.onSfx?.('hit');
        if (shot.critical) this.triggerCombatJuice(0.12);
        if (this.authority === 'client') {
          this.events.onPartyAction?.({ kind: 'boss-hit', bossId: boss.def.id, damage: shot.damage, dirX: dx, dirZ: dz });
        } else {
          const died = boss.takeHit(shot.damage, dx, dz, shot.critical ? 0.6 : 0);
          if (died) this.handleBossDefeated(boss.def.id, true);
        }
        this.spawnSparks(this.scratchA.set(boss.root.position.x, 1.8, boss.root.position.z), boss.def.slamEdge ?? this.theme.trailA, 9);
        this.spawnSparks(this.scratchA.set(boss.root.position.x, 1.8, boss.root.position.z), 0xffe29a, 5);
      }
    } else if (shot.livestock && shot.livestock.alive) {
      const animal = shot.livestock;
      const dx = animal.x - position.x;
      const dz = animal.z - position.z;
      const isWildlife = isWildlifeKind(animal.kind);
      const dealt = Math.min(shot.damage, Math.max(0, animal.hp));
      const died = isWildlife
        ? this.world.wildlife.takeHit(animal, shot.damage, dx, dz)
        : this.world.herd.takeHit(animal, shot.damage, dx, dz);
      landed = true;
      this.grantSkillXp('ranged', 14);
      this.floatAbovePlayer('+Ranged XP ×14', 'xp');
      this.grantCombatDamageXp(dealt, false);
      this.floatAt(`${shot.damage}`, this.scratchB.set(animal.x, animal.height + 0.35, animal.z), 'splat');
      const sparkY = animal.kind === 'cow' ? 1.0 : isWildlife ? 0.85 : 0.55;
      this.spawnSparks(this.scratchA.set(animal.x, sparkY, animal.z), 0xffe29a, 7);
      this.spawnSparks(this.scratchA.set(animal.x, sparkY, animal.z), 0xfff1d0, 5);
      if (died) {
        if (isWildlife) this.onWildlifeDefeated(animal);
        else this.onLivestockDefeated(animal);
      }
    } else if (shot.sheepIndex !== null) {
      const sheep = sunvaleSheepList()[shot.sheepIndex];
      if (sheep && sheep.alive) {
        const dealt = Math.min(shot.damage, Math.max(0, sheep.hp));
        const died = damageSunvaleSheep(sheep.index, shot.damage, performance.now(), position.x, position.z);
        landed = true;
        this.grantSkillXp('ranged', 14);
        this.floatAbovePlayer('+Ranged XP ×14', 'xp');
        this.grantCombatDamageXp(dealt, false);
        this.floatAt(`${shot.damage}`, this.scratchB.set(sheep.x, 1.15, sheep.z), 'splat');
        this.spawnSparks(this.scratchA.set(sheep.x, 0.7, sheep.z), 0xffe29a, 7);
        this.spawnSparks(this.scratchA.set(sheep.x, 0.7, sheep.z), 0xfff1d0, 5);
        if (died) this.onSunvaleSheepDefeated(sheep);
      }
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
    if (!landed) {
      // A missed arrow near deer startles them into a 2.8 u/s Gallop away.
      this.world.wildlife.startleNear(shot.to.x, shot.to.z, 4.5);
    }
    if (landed) {
      this.sinceDamage = 0;
      this.applyLeechLifesteal();
      this.shake = Math.max(this.shake, 0.1);
      this.emitProgress();
      if (this.authority !== 'client') this.emitPartyChanged();
    }
    this.attackMode = 'none';
  }

  /** Lich's Leech Elixir: +4 HP lifesteal per landed hit. */
  private applyLeechLifesteal(): void {
    if (this.buffs.leech <= 0 || this.hp <= 0 || this.hp >= this.maxHp()) return;
    const heal = Math.min(4, this.maxHp() - this.hp);
    if (heal <= 0) return;
    this.hp += heal;
    this.sinceDamage = 0;
    this.emitHp();
    this.floatAbovePlayer(`+${heal} HP · Leech`, 'heal');
    const p = this.character.root.position;
    this.spawnSparks(this.scratchA.set(p.x, 1.2, p.z), 0x86e86b, 4);
  }

  /** Livestock drops: Bones + Raw Beef/Cowhide (cows) or Bones + Raw Chicken/Feathers (chickens). */
  private onLivestockDefeated(animal: LivestockAnimal): void {
    this.grantKillCombatXp(animal.maxHp, livestockLevelFor(animal.kind));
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
      if (applied.cowhide) this.advanceQuest('gatherCowhide', applied.cowhide);
      if (applied.feathers) this.advanceQuest('gatherFeathers', applied.feathers);
      if (this.authority === 'client') {
        this.events.onPartyAction?.({ kind: 'loot', items: applied });
      } else {
        this.emitPartyChanged();
      }
    }
    this.emitProgress();
  }

  /** Routes a slain wildlife animal to its species-specific loot and XP handler. */
  private onWildlifeDefeated(animal: LivestockAnimal): void {
    if (animal.kind === 'deer') this.onDeerDefeated(animal);
    else this.onWolfDefeated(animal);
  }

  /** Deer defeat: 1x Bones, 1x Raw Venison (Raw Meat) and 1x Deerhide (Cowhide). */
  private onDeerDefeated(animal: LivestockAnimal): void {
    this.grantKillCombatXp(animal.maxHp, livestockLevelFor(animal.kind));
    this.floatAt('Defeated', this.scratchB.set(animal.x, animal.height + 0.9, animal.z), 'info');
    const drops: Array<{ key: InventoryKey; amount: number }> = [
      { key: 'bones', amount: 1 },
      { key: 'rawMeat', amount: 1 },
      { key: 'cowhide', amount: 1 },
    ];
    const applied: Partial<PartyInventory> = {};
    let offset = 0;
    for (const drop of drops) {
      const added = addInventory(this.inventory, drop.key, drop.amount);
      if (added <= 0) {
        if (offset === 0) this.events.onToast?.('Backpack full — some Deer loot was left behind');
        continue;
      }
      applied[drop.key] = (applied[drop.key] ?? 0) + added;
      this.floatAt(`+${added} ${itemLabel(drop.key)}`, this.scratchB.set(animal.x, animal.height + 0.5 - offset * 0.4, animal.z), 'info');
      offset += 1;
    }
    if (Object.keys(applied).length > 0) {
      if (applied.cowhide) this.advanceQuest('gatherCowhide', applied.cowhide);
      if (this.authority === 'client') this.events.onPartyAction?.({ kind: 'loot', items: applied });
      else this.emitPartyChanged();
      this.events.onToast?.('Deer defeated: 1 Bones, 1 Raw Venison and 1 Deerhide. Cook Raw Venison at any campfire or range for +22 HP.');
      this.emitProgress();
    }
  }

  /** Timber Wolf / Dire Wolf defeat: 1x Bones, 1x Wolf Pelt (Cowhide) and 1x Raw Meat. */
  private onWolfDefeated(animal: LivestockAnimal): void {
    this.grantKillCombatXp(animal.maxHp, livestockLevelFor(animal.kind));
    this.floatAt('Defeated', this.scratchB.set(animal.x, animal.height + 0.9, animal.z), 'info');
    const drops: Array<{ key: InventoryKey; amount: number }> = [
      { key: 'bones', amount: 1 },
      { key: 'cowhide', amount: 1 },
      { key: 'rawMeat', amount: 1 },
    ];
    const applied: Partial<PartyInventory> = {};
    let offset = 0;
    for (const drop of drops) {
      const added = addInventory(this.inventory, drop.key, drop.amount);
      if (added <= 0) {
        if (offset === 0) this.events.onToast?.('Backpack full — some Wolf loot was left behind');
        continue;
      }
      applied[drop.key] = (applied[drop.key] ?? 0) + added;
      this.floatAt(`+${added} ${itemLabel(drop.key)}`, this.scratchB.set(animal.x, animal.height + 0.5 - offset * 0.4, animal.z), 'info');
      offset += 1;
    }
    if (Object.keys(applied).length > 0) {
      if (applied.cowhide) this.advanceQuest('gatherCowhide', applied.cowhide);
      if (this.authority === 'client') this.events.onPartyAction?.({ kind: 'loot', items: applied });
      else this.emitPartyChanged();
      const label = animal.kind === 'direWolf' ? 'Dire Wolf' : 'Timber Wolf';
      this.events.onToast?.(`${label} defeated: 1 Bones, 1 Wolf Pelt and 1 Raw Meat.`);
      this.emitProgress();
    }
  }

  /** Sunvale Sheep defeat: Bones, Raw Meat and 1 Raw Wool. */
  private onSunvaleSheepDefeated(sheep: SunvaleSheep): void {
    this.grantKillCombatXp(sheep.maxHp, sheep.level);
    this.floatAt('Defeated', this.scratchB.set(sheep.x, 1.45, sheep.z), 'info');
    const drops: Array<{ key: InventoryKey; amount: number }> = [
      { key: 'bones', amount: 1 },
      { key: 'rawMeat', amount: 1 },
      { key: 'rawWool', amount: 1 },
    ];
    let offset = 0;
    for (const drop of drops) {
      const added = addInventory(this.inventory, drop.key, drop.amount);
      if (added <= 0) {
        if (offset === 0) this.events.onToast?.('Backpack full — some Sheep loot was left behind');
        continue;
      }
      this.floatAt(`+${added} ${itemLabel(drop.key)}`, this.scratchB.set(sheep.x, 1.25 - offset * 0.32, sheep.z), 'info');
      offset += 1;
    }
    if (offset > 0) {
      this.events.onToast?.('Sheep defeated: Bones, Raw Meat and Raw Wool.');
      this.emitProgress();
    }
  }

  private onEnemyDefeated(enemy: Enemy): void {
    this.triggerCombatJuice(0.12);
    this.events.onSfx?.('hit');
    this.grantKillCombatXp(enemy.maxHp, enemy.combatLevel);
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
    if (enemy.kind === 'scoutDrone' && this.dungeonId === 'dwarvenDeepMine') {
      if (addInventory(this.inventory, 'crackedAetherLens', 1) > 0) {
        this.floatAt('+Cracked Aether Lens', this.scratchB.set(enemy.root.position.x, 2.3, enemy.root.position.z), 'gold');
        this.events.onToast?.('Looted Cracked Aether Lens — return to Archivist Vaelen for Whispers in the Quarry');
      }
      this.advanceQuest('scoutDroneLens', 1);
      this.emitProgress();
    }
    if (enemy.kind === 'dormantMech' && this.dungeonId === 'goblinWarrens') {
      if (addInventory(this.inventory, 'primaryIgnitionMatrix', 1) > 0) {
        this.floatAt('+Primary Ignition Matrix', this.scratchB.set(enemy.root.position.x, 2.3, enemy.root.position.z), 'gold');
        this.events.onToast?.('Looted Primary Ignition Matrix — return to Archivist Vaelen for Scavenged Matrix');
      }
      this.advanceQuest('dormantMechMatrix', 1);
      this.emitProgress();
    }
    if (this.world.activeRobot && (enemy.kind === 'cyberHound' || enemy.kind === 'shieldBot' || enemy.kind === 'assaultMech' || enemy.kind === 'eliteAssaultMech' || enemy.kind === 'laserDrone' || enemy.kind === 'defenseTurret')) {
      this.chargeGauntlet(1);
    }
    if (enemy.kind === 'goblinScout' || enemy.kind === 'goblinBrute') this.advanceQuest('goblins', 1);
    if (enemy.kind === 'watchtowerSkeleton') {
      const gotShard = addInventory(this.inventory, 'fallenStarShard', 1) > 0;
      this.advanceQuest('watchtowerSkeleton', 1);
      if (gotShard) {
        this.floatAt('+Fallen Star-Shard', this.scratchB.set(enemy.root.position.x, 2.3, enemy.root.position.z), 'gold');
        this.advanceQuest('fallenStarShard', 1);
        this.emitProgress();
      }
    }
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
      this.spawnLevelUpBeam(p.x, p.z);
      this.spawnSparks(this.scratchA.set(p.x, 0.9, p.z), 0xffe27a, 12);
      this.spawnSparks(this.scratchA.set(p.x, 1.5, p.z), 0xfff3b0, 10);
      this.spawnSparks(this.scratchA.set(p.x, 1.2, p.z), 0xffc44d, 8);
      this.character.playCheer();
      this.events.onSfx?.('levelup');
    }
    for (const level of levels) {
      this.events.onLevelUp?.(SKILL_LABELS[skill], level);
      this.floatAbovePlayer(`${SKILL_LABELS[skill]} Lv ${level}!`, 'xp');
    }
    if (levels.length > 0) this.events.onSaveCheckpoint?.('level-up');
  }

  /** Rolls critical chance from Mastery Capes plus +10% Ranged crit from Ranger attire. */
  private rollMasteryCrit(skill: 'combat' | 'ranged'): boolean {
    const capeChance = hasMasteryCape(this.worn, skill) ? 0.1 : 0;
    const rangerChance = skill === 'ranged' && this.wearingRangerAttire() ? 0.1 : 0;
    const setBonus = armorSetBonus(this.effectiveWorn());
    const setCrit = skill === 'ranged' ? (setBonus?.rangedCritBonus ?? 0) : 0;
    const chance = capeChance + rangerChance + setCrit;
    return chance > 0 && Math.random() < chance;
  }

  /** 2 Combat XP per point of damage dealt during combat; optional float for ranged hits. */
  private grantCombatDamageXp(damageDealt: number, showFloat = true): void {
    if (damageDealt <= 0) return;
    const xp = Math.max(1, Math.round(damageDealt * 2));
    this.grantSkillXp('combat', xp);
    if (showFloat) this.floatAbovePlayer(`+XP ×${xp}`, 'xp');
  }

  /** Kill bonus scaled by enemy Max HP and enemy Level: maxHp * 0.8 + level * 6. */
  private grantKillCombatXp(maxHp: number, level: number): void {
    const bonus = Math.max(1, Math.round(maxHp * 0.8 + level * 6));
    this.grantSkillXp('combat', bonus);
    this.floatAbovePlayer(`+XP ×${bonus}`, 'xp');
  }

  /** Boss tier kill XP scales from 450 up to 2,500+ with the boss HP tier. */
  private bossKillCombatXp(maxHp: number): number {
    return Math.max(450, Math.round(maxHp * 0.9));
  }

  /** Grants Combat XP for melee damage dealt (2 XP per point). */
  private grantMeleeCombatXp(damageDealt: number): void {
    this.grantCombatDamageXp(damageDealt, true);
  }

  private applySwordHit(): void {
    const position = this.character.root.position;
    const fx = Math.sin(this.facing);
    const fz = Math.cos(this.facing);
    // 90-degree forward-facing cone: cos(45°) on both sides of the facing vector.
    const coneDot = Math.SQRT1_2;
    const critical = this.nextCrit || this.rollMasteryCrit('combat');
    const baseDamage = meleeBaseDamage(this.worn.mainhand, this.upgrades.sword) + awakenBonus(this.upgrades, 'sword');
    const parryMult = critical && this.parryCounterBonus > 0 ? 1 + this.parryCounterBonus : 1;
    const damage = Math.round(
      finalMeleeDamage(baseDamage, critical, this.buffs.strength > 0, this.buffs.prayer > 0, this.buffs.aetherSurge > 0) * parryMult,
    );
    let landed = false;
    let damageDealtTotal = 0;

    type MeleeTarget =
      | { kind: 'enemy'; gap: number; target: Enemy; dx: number; dz: number }
      | { kind: 'boss'; gap: number; target: Boss; dx: number; dz: number }
      | { kind: 'livestock'; gap: number; target: LivestockAnimal; dx: number; dz: number }
      | { kind: 'sheep'; gap: number; target: SunvaleSheep; dx: number; dz: number }
      | { kind: 'remote'; gap: number; target: RemoteAvatar; dx: number; dz: number };
    let best: MeleeTarget | null = null;
    const consider = (candidate: MeleeTarget): void => {
      const target = candidate.target as { root?: { position: { x: number; z: number } }; x?: number; z?: number };
      const tx = target.root?.position.x ?? target.x ?? position.x;
      const tz = target.root?.position.z ?? target.z ?? position.z;
      if (!this.world.hasLineOfSight(position.x, position.z, tx, tz)) return;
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

    // Sunvale sheep are Lv 2 passive animals.
    for (const sheep of sunvaleSheepList()) {
      if (!sheep.alive) continue;
      const dx = sheep.x - position.x;
      const dz = sheep.z - position.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 3.15 + sheep.radius - 0.3 || !inCone(dx, dz, dist)) continue;
      consider({ kind: 'sheep', gap: dist - sheep.radius, target: sheep, dx, dz });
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

    // Livestock and deer in reach can be targeted too; only the closest one in the cone.
    for (const animal of this.world.herd.animals) {
      if (!animal.alive) continue;
      const dx = animal.x - position.x;
      const dz = animal.z - position.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 3.15 + animal.radius - 0.3 || !inCone(dx, dz, dist)) continue;
      consider({ kind: 'livestock', gap: dist - animal.radius, target: animal, dx, dz });
    }
    for (const animal of this.world.wildlife.animals) {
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
        const died = enemy.takeHit(damage, dx, dz, critical ? 0.6 : 0);
        landed = true;
        this.floatAt(`${damage}`, this.scratchB.set(enemy.root.position.x, 1.95, enemy.root.position.z), critical ? 'crit' : 'splat');
        this.events.onSfx?.(critical ? 'clash' : 'hit');
        if (critical || died) this.triggerCombatJuice(0.12);
        damageDealtTotal += dealt;
        if (died) this.onEnemyDefeated(enemy);
        this.spawnSparks(this.scratchA.set(enemy.root.position.x, 1.15, enemy.root.position.z), this.theme.trailA, 7);
      } else if (chosen.kind === 'boss') {
        const boss = chosen.target;
        const hitDamage = Math.max(1, Math.floor(damage));
        const dealt = Math.min(hitDamage, Math.max(0, boss.hp));
        landed = true;
        this.floatAt(`${damage}`, this.scratchB.set(boss.root.position.x, 2.3, boss.root.position.z), critical ? 'crit' : 'splat');
        this.events.onSfx?.(critical ? 'clash' : 'hit');
        if (critical) this.triggerCombatJuice(0.12);
        damageDealtTotal += dealt;
        if (this.authority === 'client') {
          this.events.onPartyAction?.({ kind: 'boss-hit', bossId: boss.def.id, damage, dirX: dx, dirZ: dz });
        } else {
          const died = boss.takeHit(damage, dx, dz, critical ? 0.6 : 0);
          if (died) this.handleBossDefeated(boss.def.id, true);
        }
        const sparkColor = boss.def.slamEdge ?? this.theme.trailA;
        this.spawnSparks(this.scratchA.set(boss.root.position.x, 1.8, boss.root.position.z), sparkColor, 9);
      } else if (chosen.kind === 'livestock') {
        const animal = chosen.target;
        const dealt = Math.min(damage, Math.max(0, animal.hp));
        const isWildlife = isWildlifeKind(animal.kind);
        const died = isWildlife
          ? this.world.wildlife.takeHit(animal, damage, dx, dz)
          : this.world.herd.takeHit(animal, damage, dx, dz);
        landed = true;
        damageDealtTotal += dealt;
        this.floatAt(`${damage}`, this.scratchB.set(animal.x, animal.height + 0.35, animal.z), 'splat');
        if (died) {
          if (isWildlife) this.onWildlifeDefeated(animal);
          else this.onLivestockDefeated(animal);
        }
        this.spawnSparks(this.scratchA.set(animal.x, animal.kind === 'cow' ? 1.0 : isWildlife ? 0.85 : 0.55, animal.z), this.theme.trailA, 7);
      } else if (chosen.kind === 'sheep') {
        const sheep = chosen.target;
        const dealt = Math.min(damage, Math.max(0, sheep.hp));
        const died = damageSunvaleSheep(sheep.index, damage, performance.now(), position.x, position.z);
        landed = true;
        damageDealtTotal += dealt;
        this.floatAt(`${damage}`, this.scratchB.set(sheep.x, 1.15, sheep.z), 'splat');
        if (died) this.onSunvaleSheepDefeated(sheep);
        this.spawnSparks(this.scratchA.set(sheep.x, 0.7, sheep.z), this.theme.trailA, 7);
      } else {
        const avatar = chosen.target;
        const hit = this.sendPvpHit(avatar, damage, critical);
        if (hit) {
          landed = true;
          this.spawnSparks(this.scratchA.set(avatar.x, 1.2, avatar.z), 0xffd36e, 8);
        }
      }
    }
    if (damageDealtTotal > 0) this.grantMeleeCombatXp(damageDealtTotal);

    if (landed) {
      this.sinceDamage = 0;
      this.applyLeechLifesteal();
      if (critical) {
        this.nextCrit = false;
        this.parryCounterBonus = 0;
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
    this.upgrades.bossKills[bossId] = (this.upgrades.bossKills[bossId] ?? 0) + 1;
    // Signature crafting material: every boss has its own unique rare drop.
    const signatureDrops: Partial<Record<BossId, InventoryKey>> = {
      mossGiant: 'livingHeartwood',
      goblinWarlord: 'warlordsWhetstone',
      stoneGolem: 'runicGeode',
      swampLich: 'necroticPhylactery',
      emberDragon: 'dragonfireScale',
      chaosTitan: 'voidSigil',
      arcWarden: 'gyroStabilizer',
      overlordPrime: 'singularityCore',
    };
    const signature = signatureDrops[bossId];
    if (signature && this.authority !== 'client' && addInventory(this.inventory, signature, 1) > 0) {
      this.floatAbovePlayer(`+${itemLabel(signature)}`, 'xp');
      this.events.onToast?.(`Signature drop: ${itemLabel(signature)} — use it in special crafting recipes.`);
    }
    if (this.authority !== 'client' && (bossId === 'arcWarden' || bossId === 'overlordPrime')) {
      const crystalDrop = bossId === 'arcWarden' ? 1 + Math.floor(Math.random() * 2) : 2 + Math.floor(Math.random() * 2);
      this.upgrades.awakenCrystals = Math.min(9999, this.upgrades.awakenCrystals + crystalDrop);
      this.floatAbovePlayer(`+${crystalDrop} Weapon Awakening Crystals`, 'xp');
      this.events.onToast?.(`${bossId === 'arcWarden' ? 'Arc Warden' : 'Overlord Prime'}: +${crystalDrop} Weapon Awakening Crystals (+1 to +3). Spend them at an Anvil or Cyber-Forge.`);
    }
    if (bossId === 'arcWarden') this.chargeGauntlet(3);
    if (bossId === 'overlordPrime') this.chargeGauntlet(5);
    if (bossId === 'prototypeHarvester' || bossId === 'rogueTurretCore') this.chargeGauntlet(2);
    if (bossId === 'stoneGolem') this.advanceQuest('stoneGolemCore', 1);
    if (bossId === 'swampLich') this.advanceQuest('ancientSchematic', 1);
    if (bossId === 'rogueTurretCore') this.advanceQuest('rogueTurretCore', 1);
    if (bossId === 'overlordPrime') this.advanceQuest('defeatOverlordPrime', 1);
    if (this.announcedTrophies.has(bossId)) {
      this.emitProgress();
      if (this.authority !== 'client') this.emitPartyChanged();
      return;
    }
    this.announcedTrophies.add(bossId);
    const def = BOSS_BY_ID.get(bossId);
    if (!def) return;
    this.upgrades.trophies[bossId] = true;
    if (this.authority !== 'client') {
      this.inventory.coins = Math.min(99_999_999, this.inventory.coins + 120);
      if (addInventory(this.inventory, 'bones', 2) > 0) this.floatAbovePlayer('+2 Bones', 'info');
      if (addInventory(this.inventory, 'hide', 1) > 0) this.floatAbovePlayer('+1 Monster Hide', 'info');
      this.floatAbovePlayer('+120 GP', 'gold');
    }
    const bossXp = this.bossKillCombatXp(def.maxHp);
    this.grantSkillXp('combat', bossXp);
    this.floatAbovePlayer(`+XP ×${bossXp}`, 'xp');
    this.floatAbovePlayer(`+${def.trophy}`, 'info');
    if (this.authority !== 'client') {
      if (bossId === 'stoneGolem') {
        if (addInventory(this.inventory, 'stoneGolemCore', 1) > 0) this.floatAbovePlayer('+Storm Core (Stone Golem Core)', 'info');
      } else if (bossId === 'swampLich') {
        if (addInventory(this.inventory, 'ancientSchematic', 1) > 0) this.floatAbovePlayer('+Ancient Schematic', 'info');
      } else if (bossId === 'arcWarden') {
        if (addInventory(this.inventory, 'overchargedCapacitor', 1) > 0) this.floatAbovePlayer('+Overcharged Capacitor', 'info');
        addInventory(this.inventory, 'aetherShard', 2);
        this.chargeGauntlet(3);
      } else if (bossId === 'overlordPrime') {
        if (addInventory(this.inventory, 'overchargedCapacitor', 2) > 0) this.floatAbovePlayer('+2 Overcharged Capacitors', 'info');
        addInventory(this.inventory, 'overclockedCore', 2);
        this.chargeGauntlet(5);
      } else if (bossId === 'prototypeHarvester') {
        const heroic = this.robotDungeonMode === 'heroic';
        if (addInventory(this.inventory, 'titanium', heroic ? 4 : 2) > 0) this.floatAbovePlayer(`+${heroic ? 4 : 2} Titanium Ore`, 'info');
        addInventory(this.inventory, 'scrap', heroic ? 4 : 2);
        addInventory(this.inventory, 'copperCoil', 2);
      } else if (bossId === 'rogueTurretCore') {
        const heroic = this.robotDungeonMode === 'heroic';
        if (addInventory(this.inventory, 'plasmaCrystal', heroic ? 4 : 2) > 0) this.floatAbovePlayer(`+${heroic ? 4 : 2} Plasma Crystals`, 'info');
        addInventory(this.inventory, 'aetherShard', heroic ? 3 : 1);
        addInventory(this.inventory, 'circuitBoard', 2);
      }
    }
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
    this.hitStopRemaining = Math.max(this.hitStopRemaining, 0.035);
    this.events.onSfx?.('bossSlam');
    if (!this.playing || !this.alive || this.downed || this.paused) return;
    const p = this.character.root.position;
    if (isInsideEnterableBuilding(p.x, p.z, 0.15)) return;
    if (!this.world.hasLineOfSight(event.x, event.z, p.x, p.z)) return;
    if (!this.bossImpactHits(event, p.x, p.z)) return;
    const source: GuardSource = { bossId, projectile: event.projectile };
    if (!event.parryable) source.unblockable = true;
    this.damagePlayer(event.damage, event.x, event.z, source);
  }

  private handleEnemyStrike = (enemy: Enemy): void => {
    const p = this.character.root.position;
    if (isInsideEnterableBuilding(p.x, p.z, 0.15)) return;
    if (!this.world.hasLineOfSight(p.x, p.z, enemy.root.position.x, enemy.root.position.z)) return;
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
    const mastery = hasMasteryCape(this.worn, 'combat') ? 1.1 : 1;
    // Bulwark Tower Shield widens the Perfect Parry window.
    const bulwark = this.worn.offhand === 'bulwarkTowerShield' ? 0.12 : 0;
    return Math.max(parryWindowFor(this.upgrades.shield) * mastery + bulwark, bulwark > 0 ? 0.28 : 0);
  }

  private guardReduction(): number {
    const awakened = this.upgrades.awaken.shield ?? 0;
    // Bulwark Tower Shield adds stronger block mitigation.
    const bulwark = this.worn.offhand === 'bulwarkTowerShield' ? 0.08 : 0;
    return Math.min(0.85, guardReductionFor(this.upgrades.shield) + awakened * 0.03 + bulwark);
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
    const stamina = Math.round(this.stamina * 10) / 10;
    const dodgeCooldown = Math.round(this.dodgeCooldown * 100) / 100;
    const jet = this.worn.legs === 'thrusterBoots';
    const key = `${guarding}|${parryReady}|${cooldown}|${this.nextCrit}|${stamina}|${dodgeCooldown > 0 ? dodgeCooldown : 0}|${jet}`;
    if (!force && key === this.lastGuardKey) return;
    this.lastGuardKey = key;
    this.events.onGuard?.({
      guarding,
      parryReady,
      cooldown,
      crit: this.nextCrit,
      stamina,
      dodgeCooldown,
      dodgeMax: this.dodgeCooldownMax,
      jet,
    });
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

  private tryParry(source: GuardSource, amount = 0): boolean {
    if (source.unblockable) return false;
    if (this.blockPressClock < 0 || this.blockPressClock > this.parryWindow()) return false;
    this.blockPressClock = -1;
    this.nextCrit = true;
    this.parryCounterBonus = this.worn.mainhand === 'serratedCleaver' ? 0.25 : 0;
    this.invuln = Math.max(this.invuln, 0.25);
    this.advanceQuest('perfectParry', 1);
    const p = this.character.root.position;
    this.spawnParryBurst(p.x, p.z);
    this.events.onSfx?.('parry');
    this.floatAt('PARRY!', this.scratchB.set(p.x, 3.0, p.z), 'parry');
    this.floatAt('0', this.scratchB.set(p.x, 2.2, p.z), 'block');
    const deflect = Boolean(source.projectile) && this.effectiveWorn().offhand === 'deflectorShield';
    const reflected = deflect ? this.reflectProjectile(source, amount) : 0;
    if (deflect) {
      this.floatAbovePlayer('DEFLECTED!', 'parry');
      this.events.onToast?.(reflected > 0
        ? `Deflector Shield reflected the projectile for ${reflected} damage! Next attack deals 2× critical damage`
        : 'Deflector Shield absorbed the projectile! Next attack deals 2× critical damage');
    } else {
      this.floatAbovePlayer('PERFECT PARRY!', 'parry');
      this.events.onToast?.('PERFECT PARRY! Next attack deals 2× critical damage');
    }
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

  /** Returns a ranged projectile to its sender when a Deflector Shield parries it. */
  private reflectProjectile(source: GuardSource, amount: number): number {
    const p = this.character.root.position;
    const damage = clamp(Math.round(Math.max(12, amount * 1.5)), 1, 30);
    this.spawnSparks(this.scratchA.set(p.x, 1.4, p.z), 0x7df3ff, 12);
    if (source.bossId) {
      const boss = this.world.getBoss(source.bossId);
      if (!boss || !boss.alive) return 0;
      const dx = boss.root.position.x - p.x;
      const dz = boss.root.position.z - p.z;
      if (this.authority === 'client') {
        this.events.onPartyAction?.({ kind: 'boss-hit', bossId: source.bossId, damage, dirX: dx, dirZ: dz });
      } else {
        const died = boss.takeHit(damage, dx, dz, 0.6);
        if (died) this.handleBossDefeated(source.bossId, true);
      }
      this.floatAt(`${damage}`, this.scratchB.set(boss.root.position.x, 2.3, boss.root.position.z), 'splat');
      this.spawnSparks(this.scratchA.set(boss.root.position.x, 1.8, boss.root.position.z), 0x9fe6ff, 10);
      return damage;
    }
    if (source.enemy) {
      const enemy = source.enemy;
      if (!enemy.alive) return 0;
      const dx = enemy.root.position.x - p.x;
      const dz = enemy.root.position.z - p.z;
      const died = enemy.takeHit(damage, dx, dz);
      this.floatAt(`${damage}`, this.scratchB.set(enemy.root.position.x, 1.95, enemy.root.position.z), 'splat');
      if (died) this.onEnemyDefeated(enemy);
      return damage;
    }
    return 0;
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
      const blockArrowAtWall = (): void => {
        const block = this.world.lineOfSightBlockPoint(shot.from.x, shot.from.z, shot.to.x, shot.to.z);
        shot.to.set(block.x, 1.15, block.z);
        shot.enemy = null;
        shot.bossId = null;
        shot.livestock = null;
        shot.sheepIndex = null;
        shot.remoteId = null;
      };
      if (shot.enemy && shot.enemy.alive) {
        shot.to.set(shot.enemy.root.position.x, 1.05, shot.enemy.root.position.z);
      } else if (shot.livestock && shot.livestock.alive) {
        shot.to.set(shot.livestock.x, wildlifeAimHeight(shot.livestock.kind), shot.livestock.z);
      } else if (shot.sheepIndex !== null) {
        const sheep = sunvaleSheepList()[shot.sheepIndex];
        if (sheep && sheep.alive) shot.to.set(sheep.x, 0.72, sheep.z);
      } else if (shot.bossId) {
        const boss = this.world.getBoss(shot.bossId);
        if (boss && boss.alive) shot.to.set(boss.root.position.x, 1.65, boss.root.position.z);
      } else if (shot.remoteId) {
        const avatar = this.remotes.get(shot.remoteId);
        if (avatar) shot.to.set(avatar.x, 1.15, avatar.z);
      }
      if (!this.world.hasLineOfSight(shot.from.x, shot.from.z, shot.to.x, shot.to.z)) {
        blockArrowAtWall();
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
        radius = this.lockLivestock.kind === 'cow' ? 1.05
          : this.lockLivestock.kind === 'deer' ? 0.7
            : this.lockLivestock.kind === 'direWolf' ? 0.84
              : this.lockLivestock.kind === 'wolf' ? 0.7
                : 0.55;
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
    const unlocked = Boolean(this.questClaimed['q4_vault_vanguard']);
    const task = SLAYER_TASKS[this.slayerIndex] ?? SLAYER_TASKS[0];
    return {
      task,
      index: this.slayerIndex,
      kills: Math.min(this.slayerKills, task.count),
      complete: this.slayerKills >= task.count,
      unlocked,
    };
  }

  claimSlayerTask(): void {
    if (!this.playing || !this.alive || this.downed) return;
    const task = SLAYER_TASKS[this.slayerIndex];
    if (!task) return;
    if (!this.questClaimed['q4_vault_vanguard']) {
      const message = 'Complete Vault & Vanguard for Captain Roland to unlock Slayer Tasks from Vespera';
      this.floatAbovePlayer('Slayer Tasks locked', 'info');
      this.events.onToast?.(message);
      return;
    }
    const station = STATION_BY_ID.get('slayer');
    const pos = this.character.root.position;
    if (!station || Math.hypot(pos.x - station.x, pos.z - station.z) > station.radius + 3.9) {
      const message = 'Visit Vespera on the eastern edge of Whispering Woods near the Moss Giant clearing';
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
    this.inventory.coins = Math.min(99_999_999, this.inventory.coins + task.coins);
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
    if (!this.playing || !this.alive || this.downed || this.paused || this.transition) return;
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

  private setFade(opacity: number): void {
    const v = Math.round(clamp(opacity, 0, 1) * 100) / 100;
    if (v === this.fadeOpacity) return;
    this.fadeOpacity = v;
    this.events.onFade?.(v);
  }

  private startDungeonTransition(action: () => void): void {
    if (this.transition) return;
    this.pendingHit = false;
    this.pendingRanged = null;
    this.attackMode = 'none';
    this.clearRangedShot();
    this.guardHeld = false;
    this.blockPressClock = -1;
    this.character.setGuarding(false);
    this.character.cancelAction();
    this.currentTarget = null;
    this.transition = { phase: 'out', t: 0, action };
  }

  private updateDungeonTransition(dt: number): void {
    const tr = this.transition;
    if (!tr) return;
    tr.t += dt;
    if (tr.phase === 'out') {
      this.setFade(tr.t / DUNGEON_FADE_TIME);
      if (tr.t >= DUNGEON_FADE_TIME) {
        tr.action();
        tr.phase = 'in';
        tr.t = 0;
        this.setFade(1);
      }
    } else {
      this.setFade(1 - tr.t / DUNGEON_FADE_TIME);
      if (tr.t >= DUNGEON_FADE_TIME) {
        this.setFade(0);
        this.transition = null;
      }
    }
  }

  private relocatePlayer(x: number, z: number, yaw: number): void {
    this.clearRangedShot();
    this.pendingHit = false;
    this.attackMode = 'none';
    this.guardHeld = false;
    this.blockPressClock = -1;
    this.character.setGuarding(false);
    this.character.cancelAction();
    this.character.root.position.set(x, 0, z);
    this.world.resolveMovement(this.character.root.position, 0, 0, PLAYER_RADIUS, true);
    this.world.updateChunks(this.character.root.position.x, this.character.root.position.z);
    this.facing = yaw;
    this.character.root.rotation.y = yaw;
    this.cameraYaw = 0;
    this.cameraPitch = CAMERA_DEFAULT_PITCH;
    this.follow.set(this.character.root.position.x, CAMERA_TARGET_HEIGHT, this.character.root.position.z);
    this.forceSend = true;
    this.currentTarget = null;
    this.updateLocation(true);
    this.updateBossBar(true);
    this.tickStateSending(0);
  }

  /** Fade out, swap the instanced dungeon scene, then fade back in. */
  private enterDungeon(id: DungeonId): void {
    if (this.transition) return;
    const def = DUNGEON_BY_ID[id];
    this.startDungeonTransition(() => {
      this.world.setActiveDungeon(id, 'normal');
      this.sceneRenderer.setUndergroundBackdrop(true);
      this.dungeonId = id;
      this.robotDungeonMode = 'normal';
      this.robotChestOpened.clear();
      this.robotDungeonNodeReadyAt.clear();
      this.relocatePlayer(def.entry.x, def.entry.z, def.entry.yaw);
      this.events.onToast?.(`Entering ${def.name}`);
    });
  }

  /** Enter an Iron Lattice dungeon in Normal or Heroic mode (co-op replayable). */
  enterRobotDungeon(id: DungeonId, mode: DungeonRunMode = 'normal'): void {
    if (this.transition || !this.playing || this.downed) return;
    const def = DUNGEON_BY_ID[id];
    if (def.world !== 'robot' || !this.world.activeRobot) return;
    this.startDungeonTransition(() => {
      this.robotDungeonMode = mode;
      this.robotChestOpened.clear();
      this.robotDungeonNodeReadyAt.clear();
      this.world.setActiveDungeon(id, mode);
      this.sceneRenderer.setUndergroundBackdrop(true);
      this.dungeonId = id;
      this.relocatePlayer(def.entry.x, def.entry.z, def.entry.yaw);
      this.events.onToast?.(`Entering ${def.name} — ${mode === 'heroic' ? 'Heroic' : 'Normal'} mode`);
    });
  }

  private leaveDungeon(): void {
    if (this.transition || !this.dungeonId) return;
    const def = DUNGEON_BY_ID[this.dungeonId];
    this.startDungeonTransition(() => {
      const robotReturn = def.world === 'robot';
      this.world.setActiveDungeon(null);
      this.sceneRenderer.setUndergroundBackdrop(false);
      this.dungeonId = null;
      if (robotReturn) {
        this.world.setActiveRobotWorld(true);
        this.relocatePlayer(def.returnPos.x, def.returnPos.z, def.returnPos.yaw);
        this.events.onToast?.(`Returned to The Iron Lattice — ${def.name} complete (${this.robotDungeonMode === 'heroic' ? 'Heroic' : 'Normal'})`);
      } else {
        this.relocatePlayer(def.returnPos.x, def.returnPos.z, def.returnPos.yaw);
        this.events.onToast?.('Back on the surface');
      }
      this.robotDungeonMode = 'normal';
      this.robotChestOpened.clear();
      this.robotDungeonNodeReadyAt.clear();
    });
  }

  /** Mines a Plasma Crystal or Overclocked Core vein inside an Iron Lattice dungeon. */
  private harvestRobotDungeonNode(target: InteractionTarget): void {
    if (!this.playing || !this.alive || this.downed) return;
    const x = target.anchor.x;
    const z = target.anchor.z;
    const plasma = target.station === 'plasma_node';
    const nodeKey = `${plasma ? 'plasma' : 'core'}:${Math.round(x)},${Math.round(z)}`;
    if (this.elapsed < (this.robotDungeonNodeReadyAt.get(nodeKey) ?? 0)) {
      this.floatAbovePlayer('Vein recharging', 'info');
      return;
    }
    const req = plasma ? 26 : 30;
    const item: InventoryKey = plasma ? 'plasmaCrystal' : 'overclockedCore';
    const label = plasma ? 'Plasma Crystal' : 'Overclocked Core';
    if (this.skills.mining.level < req) {
      const message = `Requires Mining Lv ${req}`;
      this.floatAbovePlayer(message, 'info');
      this.events.onToast?.(message);
      return;
    }
    const bonus = this.robotDungeonMode === 'heroic' ? 1 : 0;
    const amount = (plasma ? 1 : 1) + (bonus && Math.random() < 0.5 ? 1 : 0);
    const added = canAddInventory(this.inventory, item, amount) ? addInventory(this.inventory, item, amount) : 0;
    if (added <= 0) {
      this.backpackFullMessage();
      return;
    }
    this.counters.ores += added;
    this.grantSkillXp('mining', plasma ? 90 : 130);
    if (plasma) this.advanceQuest('collectPlasma', added);
    this.robotDungeonNodeReadyAt.set(nodeKey, this.elapsed + 120);
    this.events.onSfx?.('pick');
    this.floatAt(`+${added} ${label}`, this.scratchB.set(x, 2.15, z), 'ore');
    this.spawnSparks(this.scratchA.set(x, 1.0, z), plasma ? 0xc08cff : 0xff9a4a, 9);
    if (this.authority === 'client') this.events.onPartyAction?.({ kind: 'loot', items: { [item]: added } });
    else this.emitPartyChanged();
    this.emitProgress();
  }

  /** Opens a one-time Iron Lattice dungeon cache for the current run. */
  private openRobotDungeonChest(x: number, z: number): void {
    if (!this.playing || !this.alive || this.downed || !this.dungeonId) return;
    const def = DUNGEON_BY_ID[this.dungeonId];
    if (def.world !== 'robot') return;
    const key = `${Math.round(x)},${Math.round(z)}`;
    if (this.robotChestOpened.has(key)) {
      this.floatAbovePlayer('Cache is empty this run', 'info');
      return;
    }
    this.robotChestOpened.add(key);
    const heroic = this.robotDungeonMode === 'heroic';
    const items: Partial<Record<InventoryKey, number>> = {};
    const give = (item: InventoryKey, amount: number): void => {
      const added = canAddInventory(this.inventory, item, amount) ? addInventory(this.inventory, item, amount) : 0;
      if (added > 0) items[item] = (items[item] ?? 0) + added;
    };
    let coins = 0;
    let crystals = 0;
    if (def.id === 'robotBunker') {
      coins = (90 + Math.floor(Math.random() * 51)) * (heroic ? 2 : 1);
      give('titanium', 2 + Math.floor(Math.random() * 3) + (heroic ? 2 : 0));
      give('scrap', 2 + Math.floor(Math.random() * 3) + (heroic ? 1 : 0));
      give('copperCoil', 1 + (heroic ? 1 : 0));
      if (heroic) crystals = 1 + Math.floor(Math.random() * 3);
    } else if (def.id === 'robotCoolant') {
      coins = (70 + Math.floor(Math.random() * 41)) * (heroic ? 2 : 1);
      give('plasmaCrystal', 2 + Math.floor(Math.random() * 2) + (heroic ? 1 : 0));
      give('aetherShard', 1 + (heroic ? 1 : 0));
      give('circuitBoard', 1 + (heroic ? 1 : 0));
      if (heroic) crystals = 1 + Math.floor(Math.random() * 3);
    } else {
      coins = (110 + Math.floor(Math.random() * 51)) * (heroic ? 2 : 1);
      // Every Heroic cache drops +1 to +3 crystals; Core Vault Normal drops +1 to +2.
      crystals = heroic ? 1 + Math.floor(Math.random() * 3) : 1 + Math.floor(Math.random() * 2);
      give('overclockedCore', 1 + (heroic ? 1 : 0));
    }
    if (crystals > 0) this.upgrades.awakenCrystals = Math.min(9999, this.upgrades.awakenCrystals + crystals);
    this.inventory.coins = Math.min(99_999_999, this.inventory.coins + coins);
    this.floatAbovePlayer(`+${coins} GP`, 'gold');
    this.floatAt('+Cache opened', this.scratchB.set(x, 1.95, z), 'gold');
    if (crystals > 0) {
      this.floatAt(`+${crystals} Weapon Awakening Crystal${crystals === 1 ? '' : 's'}`, this.scratchB.set(x, 2.35, z), 'xp');
      this.events.onToast?.(`${heroic ? 'Heroic' : 'Core Vault'} cache: +${crystals} Weapon Awakening Crystals (+1 to +3). Spend them at an Anvil or Cyber-Forge.`);
    }
    this.events.onSfx?.('coin');
    this.spawnSparks(this.scratchA.set(x, 0.95, z), 0xffd45e, 12);
    if (this.authority === 'client') {
      if (Object.keys(items).length > 0) this.events.onPartyAction?.({ kind: 'loot', items });
      if (crystals > 0) this.events.onPartyAction?.({ kind: 'awaken-crystals', amount: crystals });
    } else {
      this.emitPartyChanged();
    }
    this.emitProgress();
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
    this.follow.set(SHORTCUT_GATE.targetX, CAMERA_TARGET_HEIGHT, SHORTCUT_GATE.targetZ);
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
    if (this.dungeonId || this.world.activeRobot) {
      this.world.setActiveDungeon(null);
      this.sceneRenderer.setUndergroundBackdrop(false);
      this.world.setActiveRobotWorld(false);
      this.dungeonId = null;
      this.setFade(0);
    }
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
    this.cameraPitch = CAMERA_DEFAULT_PITCH;
    this.follow.set(spawn.x, CAMERA_TARGET_HEIGHT, spawn.z);
    this.spawnSparks(this.scratchA.set(spawn.x, 1.4, spawn.z), 0x9ff8ff, 14);
    this.spawnSparks(this.scratchA.set(spawn.x, 1.6, spawn.z), 0xffd36e, 8);
    this.robotDungeonMode = 'normal';
    this.robotChestOpened.clear();
    this.robotDungeonNodeReadyAt.clear();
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
    // Dodge Roll i-frames: negate the hit and pop a cyan DODGED! splat.
    if (this.dodgeInvuln > 0) {
      this.floatAt('DODGED!', this.scratchB.set(position.x, 2.6, position.z), 'dodged');
      this.spawnSparks(this.scratchA.set(position.x, 1.35, position.z), 0x7df3ff, 8);
      this.spawnSparks(this.scratchA.set(position.x, 1.35, position.z), 0xd9fbff, 4);
      this.events.onSfx?.('parry');
      this.emitGuard(true);
      return;
    }
    if (this.homeChannel > 0) {
      this.homeChannel = 0;
      this.events.onToast?.('Home Teleport interrupted');
      this.emitHome(true);
    }
    if (!source.unblockable && this.tryParry(source, amount)) return;

    const guarding = source.unblockable ? false : isGuarding(this.guardHeld, this.blockCooldown, this.downed);
    const hit = resolveIncomingDamage(amount, guarding, this.upgrades.shield, this.inventory.hideArmor > 0);
    let finalDamage = hit.damage;
    // Total Defense scales all incoming damage: 100 / (100 + defense * 2.4).
    const defense = gearStats(this.effectiveWorn()).defense;
    const armorSet = armorSetBonus(this.effectiveWorn());
    const setDefense = armorSet ? defense * armorSet.defenseMult : defense;
    finalDamage = Math.max(1, Math.round(finalDamage * (100 / (100 + setDefense * 2.4))));
    // Potion / elixir defensive buffs and Dragonscale fire resistance.
    if (this.buffs.ironskin > 0) finalDamage = Math.max(1, Math.round(finalDamage * 0.8));
    if (this.buffs.stoneskin > 0) finalDamage = Math.max(1, Math.round(finalDamage * 0.75));
    const inFireBiome = source.bossId === 'emberDragon' || this.zoneId === 'summit';
    if (inFireBiome && (this.worn.body === 'dragonscalePlate' || this.worn.body === 'aetherRunitePlatebody')) {
      finalDamage = Math.max(1, Math.round(finalDamage * (this.worn.body === 'dragonscalePlate' ? 0.6 : 0.7)));
      this.floatAbovePlayer('Fire Resistance', 'guard');
    }
    if (source.unblockable) {
      this.floatAbovePlayer('UNBLOCKABLE!', 'damage');
    }
    if (hit.guarded) {
      this.floatAt('0', this.scratchB.set(position.x, 2.95, position.z), 'block');
      this.spawnSparks(this.scratchA.set(position.x, 1.3, position.z), 0x7df3e6, 6);
      this.character.playBlockHit();
    }
    if (hit.armor) {
      this.floatAt('HIDE ARMOR', this.scratchB.set(position.x, 2.7, position.z), 'guard');
    }
    const staggered = !(source.enemy && this.wearingHeavyPlate() && source.enemy.combatLevel < this.skills.combat.level);
    this.hp = Math.max(0, this.hp - finalDamage);
    this.invuln = 0.7;
    this.sinceDamage = 0;
    this.shake = staggered ? 0.24 : 0.06;
    // Brief Hit_A flinch when struck unguarded; movement is never locked.
    if (!hit.guarded) this.character.hitFlinch();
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
      this.parryCounterBonus = 0;
      this.dodgeTime = 0;
      this.dodgeInvuln = 0;
      this.dodgeCooldown = 0;
      this.pendingHit = false;
      this.pendingRanged = null;
      this.clearRangedShot();
      this.nextCrit = false;
      this.attackMode = 'none';
      this.aimedEnemy = null;
      this.aimedBoss = null;
      this.aimedRemoteId = null;
      this.currentTarget = null;
      this.stopFishing();
      this.homeChannel = 0;
      this.buffs = defaultBuffs();
    this.regenAccumulator = 0;
    this.pendingPieBites = 0;
    this.pieBiteTimer = 0;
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

    if (staggered) {
      const dx = position.x - fromX;
      const dz = position.z - fromZ;
      const dist = Math.hypot(dx, dz) || 1;
      this.world.resolveMovement(position, (dx / dist) * 0.4, (dz / dist) * 0.4, PLAYER_RADIUS);
    }
  }

  private respawnPlayer(): void {
    const spawn = SPAWN_POINTS[0];
    if (this.dungeonId || this.world.activeRobot) {
      this.world.setActiveDungeon(null);
      this.sceneRenderer.setUndergroundBackdrop(false);
      this.world.setActiveRobotWorld(false);
      this.dungeonId = null;
    }
    this.robotDungeonMode = 'normal';
    this.robotChestOpened.clear();
    this.robotDungeonNodeReadyAt.clear();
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
    this.parryCounterBonus = 0;
    this.stamina = MAX_STAMINA;
    this.dodgeTime = 0;
    this.dodgeCooldown = 0;
    this.dodgeInvuln = 0;
    this.jetDashing = false;
    this.forage.reset(this.elapsed);
    this.homeChannel = 0;
    this.character.setGuarding(false);
    this.character.setDowned(false);
    this.character.cancelAction();
    this.character.root.position.set(spawn.x, 0, spawn.z);
    this.world.resolveMovement(this.character.root.position, 0, 0, PLAYER_RADIUS, true);
    this.facing = spawn.yaw;
    this.character.root.rotation.y = spawn.yaw;
    this.cameraYaw = 0;
    this.cameraPitch = CAMERA_DEFAULT_PITCH;
    this.follow.set(spawn.x, CAMERA_TARGET_HEIGHT, spawn.z);
    this.events.onHp?.(this.hp, this.maxHp());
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
      // No boss HP bar while sheltered inside any enterable building.
      if (!isInsideEnterableBuilding(pos.x, pos.z, 0.2)) {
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

  /** Effective Max HP, including the +5% Full Armor Set bonus. */
  private maxHp(): number {
    const bonus = armorSetBonus(this.effectiveWorn());
    return Math.round(MAX_HP * (bonus?.maxHpMult ?? 1));
  }

  private emitHp(): void {
    const rounded = Math.round(this.hp);
    if (rounded === this.lastEmittedHp) return;
    this.lastEmittedHp = rounded;
    this.events.onHp?.(this.hp, this.maxHp());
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
    if (this.dungeonId) {
      const def = DUNGEON_BY_ID[this.dungeonId];
      const changed = this.locationName !== def.name;
      if (force || changed || !this.locationDanger || this.locationPvp) {
        this.zoneId = null;
        this.locationName = def.name;
        this.locationDanger = true;
        this.locationPvp = false;
        this.events.onLocation?.(def.name, true, false);
        const bannerSub = def.world === 'robot' ? `${this.robotDungeonMode === 'heroic' ? 'Heroic' : 'Normal'} mode · Co-Op replayable · ${def.subtitle}` : def.subtitle;
        if (changed || force) this.events.onZoneBanner?.(def.name, bannerSub, true);
      }
      return;
    }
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
    if (this.camera.far !== CAMERA_FAR) {
      this.camera.far = CAMERA_FAR;
      this.camera.updateProjectionMatrix();
    }
    this.cameraController.update(dt, this.camera, {
      playing: this.playing,
      characterPos: this.character.root.position,
      viewW: this.viewW,
      viewH: this.viewH,
      elapsed: this.elapsed,
      previewSpawn: SPAWN_POINTS[0],
      previewStage: this.previewStage,
      indoor: this.world.playerIndoors,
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
    this.updateFishingCursor();
    const canPrompt = this.playing && !this.paused && !this.downed && this.alive && this.currentTarget !== null;
    if (canPrompt && this.currentTarget) {
      const screen = this.project(this.currentTarget.anchor);
      const info: PromptInfo = {
        verb: this.currentTarget.verb,
        kind: this.currentTarget.kind === 'livestock' || this.currentTarget.kind === 'sheep' ? 'enemy' : this.currentTarget.kind,
        anchor: this.currentTarget.anchor,
      };
      // Water fishing is a fixed HUD prompt: show it whenever live water is in reach.
      this.events.onPrompt?.(info, screen.x, screen.y, screen.visible || this.currentTarget.kind === 'water');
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

  private showChatBubble(id: string, text: string, persistent = false): void {
    if (!this.playing) return;
    this.chatBubbles.set(id, { text, until: persistent ? 0 : performance.now() + 4000 });
    this.events.onChatBubble?.(id, text, persistent);
  }

  private updateChatBubbles(): void {
    const now = performance.now();
    // NPC ambient speech uses a one-shot proximity entry trigger: entering 7.5
    // units shows one line; walking beyond 9.5 units clears it and re-arms the NPC.
    this.npcBubbleAnchors.clear();
    const npcActors = getNamedNpcActors();
    const playerPos = this.character.root.position;
    const activeStations = new Set<string>();
    for (const actor of npcActors) {
      const station = String(actor.group.userData.npcStation ?? '');
      if (!station) continue;
      const wp = this.chatScratch.setFromMatrixPosition(actor.group.matrixWorld);
      const sx = wp.x;
      const sz = wp.z;
      const npcDef = NAMED_NPC_BY_STATION.get(station as StationKind);
      const bubbleY = npcDef ? npcDef.anchorY + 0.38 + 0.82 : 2.85;
      this.npcBubbleAnchors.set(station, { x: sx, z: sz, y: bubbleY });
      activeStations.add(station);
      if (!this.playing) continue;
      const d = Math.hypot(sx - playerPos.x, sz - playerPos.z);
      const id = `npc:${station}`;
      if (!this.npcBubbleNearby.has(station)) {
        if (d <= 7.5) {
          this.npcBubbleNearby.add(station);
          const pool = npcSpeechPool(station);
          const previous = this.npcLastLine.get(station);
          const choices = pool.length > 1 ? pool.filter((line) => line !== previous) : pool;
          const text = choices[Math.floor(Math.random() * choices.length)] ?? pool[0];
          this.npcLastLine.set(station, text);
          this.showChatBubble(id, text, true);
          if (/garrick|thrain|waystation_smith/.test(station)) {
            if (actor.play('attack', { fade: 0.12, restart: true })) {
              this.npcWorkStation = station;
              this.npcWorkReturnAt = now + 900;
            }
          }
        }
      } else if (d > 9.5) {
        this.npcBubbleNearby.delete(station);
        this.chatBubbles.delete(id);
        this.events.onChatAnchor?.(id, 0, 0, false);
      }
    }
    for (const station of Array.from(this.npcBubbleNearby)) {
      if (activeStations.has(station)) continue;
      this.npcBubbleNearby.delete(station);
      const id = `npc:${station}`;
      this.chatBubbles.delete(id);
      this.events.onChatAnchor?.(id, 0, 0, false);
    }
    if (this.npcWorkReturnAt > 0 && now >= this.npcWorkReturnAt) {
      this.npcWorkReturnAt = 0;
      const actor = npcActors.find((a) => String(a.group.userData.npcStation ?? '') === this.npcWorkStation);
      if (actor && this.playing) actor.play('idle', { fade: 0.2, restart: true });
      this.npcWorkStation = '';
    }
    if (this.chatBubbles.size === 0) return;
    for (const [id, entry] of this.chatBubbles) {
      if (entry.until > 0 && now >= entry.until) {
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
      } else if (id.startsWith('npc:')) {
        const anchor = this.npcBubbleAnchors.get(id.slice(4));
        if (!anchor) {
          this.events.onChatAnchor?.(id, 0, 0, false);
          continue;
        }
        this.chatScratch.set(anchor.x, anchor.y, anchor.z);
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

  /** Breaks a mined-out ore vein into 8-12 grey granite & tier-colored chips. */
  private spawnOreChipBurst(node: ResourceNode, tier: string): void {
    const chipColor = WEAPON_COLORS[tier] ?? 0xf2b14a;
    this.sparkSystem.spawnChips(
      this.scratchA.set(node.x, 0.95, node.z),
      0x94a3b8,
      chipColor,
      10,
    );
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
      gameMaterial(0x2a2a22, { roughness: 0.92 }),
    );
    base.position.y = -0.23;
    base.receiveShadow = true;
    rig.add(base);

    const top = new THREE.Mesh(
      new THREE.CylinderGeometry(1.16, 1.28, 0.24, 56),
      gameMaterial(0x534a3b, { roughness: 0.86 }),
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
      gradient.addColorStop(0, 'rgba(255,207,142,0.58)');
      gradient.addColorStop(0.34, 'rgba(214,146,82,0.3)');
      gradient.addColorStop(0.68, 'rgba(92,62,35,0.16)');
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

    // Warm studio spotlight on the pedestal, with a soft key and cool fill.
    // They live in the preview rig, so they switch off in the world.
    const previewSpot = new THREE.SpotLight(0xffc98a, 132, 22, 0.6, 0.72, 1.45);
    previewSpot.position.set(1.5, 6.4, 4.6);
    previewSpot.target.position.set(0, 0.95, 0);
    previewSpot.castShadow = false;
    rig.add(previewSpot, previewSpot.target);
    const previewPool = new THREE.PointLight(0xffbe78, 16, 7, 1.6);
    previewPool.position.set(0, 1.2, 2.1);
    rig.add(previewPool);
    const previewKey = new THREE.DirectionalLight(0xfff0d2, 2.6);
    previewKey.position.set(2.4, 5.6, 7.4);
    previewKey.target.position.set(0, 1.15, 0);
    rig.add(previewKey, previewKey.target);
    const previewFill = new THREE.DirectionalLight(0xcfe8ff, 1.35);
    previewFill.position.set(-3.6, 3.2, 5.4);
    previewFill.target.position.set(0, 1.05, 0);
    rig.add(previewFill, previewFill.target);

    rig.traverse((object) => {
      if (object instanceof THREE.Mesh) object.castShadow = false;
    });
    this.previewRig = rig;
    this.scene.add(rig);
  }

  /**
   * Swaps between the live scenic village backdrop (sign-in), the isolated
   * creator turntable (character select/creation) and the real world (playing).
   */
  private syncPreviewScene(): void {
    const mode: 'auth' | 'creator' | 'playing' = this.playing ? 'playing' : this.previewStage;
    if (mode === this.previewMode) return;
    this.previewMode = mode;
    const creator = mode === 'creator';
    this.world.setVisible(!creator);
    this.forage.setVisible(!creator);
    this.previewRig.visible = creator;
    this.character.root.visible = mode !== 'auth';
    if (creator) {
      this.sceneRenderer.setEnvironmentManaged(false);
      const background = this.scene.background as THREE.Color;
      background.setHex(0x07120e);
      const fog = this.scene.fog as THREE.Fog;
      fog.color.setHex(0x07120e);
      fog.near = 70;
      fog.far = 160;
    } else if (mode === 'auth') {
      // Apply the village daylight at once so the scenic backdrop never starts dark.
      this.sceneRenderer.setEnvironmentManaged(false);
      this.sceneRenderer.updateZoneEnvironment('village');
      this.sceneRenderer.setEnvironmentManaged(true);
      this.sceneRenderer.updateZoneEnvironment('village');
    } else {
      this.sceneRenderer.setEnvironmentManaged(true);
      this.sceneRenderer.updateZoneEnvironment(this.zoneId ?? 'village');
    }
  }

  /** Selects the landing backdrop: scenic village or the creator pedestal. */
  setPreviewStage(stage: 'auth' | 'creator'): void {
    if (this.playing) return;
    this.previewStage = stage;
    this.syncPreviewScene();
  }

  /** True when the start-screen turntable is shown instead of the world. */
  get creatorTurntableActive(): boolean {
    return !this.playing && this.previewStage === 'creator';
  }

  /** Current world graphics preset: Low, Medium or Ultra. */
  get graphicsQuality(): GraphicsQuality {
    return this.world.quality;
  }

  /** Switches world materials in place; player position and world state stay unchanged. */
  setGraphicsQuality(quality: GraphicsQuality): void {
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
    return this.stationNear('bank') !== null || this.stationNear('iron_bank_chest') !== null;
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
    const targetRobotDungeon = x >= 6000 && x < 7000;
    const targetRobot = x > 4900 && !targetRobotDungeon;
    const targetDungeon = (targetRobotDungeon || x > 1000) ? dungeonIdAtX(x) : null;
    if (targetRobot) {
      if (this.dungeonId) {
        this.dungeonId = null;
        this.world.setActiveDungeon(null);
        this.sceneRenderer.setUndergroundBackdrop(false);
      }
      this.world.setActiveRobotWorld(true);
    } else {
      this.world.setActiveRobotWorld(false);
      if (targetDungeon !== this.dungeonId) {
        this.dungeonId = targetDungeon;
        this.world.setActiveDungeon(targetDungeon);
        this.sceneRenderer.setUndergroundBackdrop(Boolean(targetDungeon));
      }
    }
    this.transition = null;
    this.setFade(0);
    this.character.root.position.set(x, 0, z);
    this.world.resolveMovement(this.character.root.position, 0, 0, PLAYER_RADIUS, true);
    this.facing = yaw;
    this.character.root.rotation.y = yaw;
    this.follow.set(this.character.root.position.x, CAMERA_TARGET_HEIGHT, this.character.root.position.z);
    this.forceSend = true;
    this.updateLocation(false);
  }

  /** Test hook: sets skill levels directly. */
  debugSetSkills(levels: Partial<Record<SkillName, number>>): void {
    for (const skill of ['woodcutting', 'mining', 'crafting', 'combat', 'ranged', 'fishing', 'prayer'] as SkillName[]) {
      const level = levels[skill];
      if (typeof level !== 'number' || !Number.isFinite(level)) continue;
      this.skills[skill].level = clamp(Math.floor(level), 1, MAX_SKILL_LEVEL);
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

  /** Test hook: completes the Awakening of the Iron Lattice chain and opens the Rift Gate. */
  debugUnlockIronLattice(): void {
    for (const def of QUESTS) {
      if (def.act !== 'Act II') continue;
      this.questAccepted[def.id] = true;
      this.questObjectives[def.id] = {};
      for (const objective of def.objectives) {
        this.questObjectives[def.id][objective.id] = def.id === 'q9_opening_conduit' ? objective.target : objective.target;
      }
      if (def.id !== 'q9_opening_conduit') this.questClaimed[def.id] = true;
      this.questProgress[def.id] = this.objectivesFor(def).reduce((total, objective) => total + objective.progress, 0);
    }
    this.emitQuests();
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
