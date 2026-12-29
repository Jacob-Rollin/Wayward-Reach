import * as THREE from 'three';
import {
  ENEMY_DEFS,
  ZONE_BY_ID,
  type EnemyKind,
  type EnemySpawnDef,
} from './config';
import { gameMaterial, shadowMesh } from './Character';
import { cloneGltfModel, getSharedRigClips, GltfActor, hasGltf, type GltfClipState, type GltfKey } from '../engine/GltfLibrary';
import { bakeRigidGroups } from '../engine/RigBaker';
import { distanceToWater, isOnBridge } from '../world/terrain';
import {
  clamp,
  dampAngle,
  easeInCubic,
  easeInOutCubic,
  easeOutCubic,
  lerp,
  TAU,
} from './math';

export type EnemyAnimState = 'idle' | 'walk' | 'chase' | 'attack' | 'hit' | 'dead';

interface FlashEntry {
  material: THREE.MeshLambertMaterial | THREE.MeshStandardMaterial;
  emissive: number;
  intensity: number;
}

interface GltfEnemyModel {
  key: GltfKey;
  height: number;
  yaw?: number;
  tint?: number;
  tintStrength?: number;
  clips?: Partial<Record<GltfClipState, string[]>>;
  /** Shared KayKit rig library to bind when the model GLB has no embedded clips. */
  rigClips?: 'medium';
  hideBuiltIn?: 'none' | 'handItems' | 'all';
  metalness?: number;
  roughness?: number;
}

/**
 * Real rigged humanoid models: GoBLINS and Dark Knights use the KayKit
 * character rigs (clothed/armoured, never bare Quaternius mannequins).
 * Spiders and robots use their Quaternius rigs. Rock crabs and skeletons keep
 * the procedural armoured rig as a fallback.
 */
const GLTF_ENEMY_MODELS: Partial<Record<EnemyKind, GltfEnemyModel>> = {
  spider: { key: 'spider', height: 1.0 },
  goblinScout: {
    key: 'monster.orc',
    height: 2.0,
    tint: 0x529434,
    tintStrength: 0.72,
    hideBuiltIn: 'handItems',
  },
  goblinBrute: {
    key: 'monster.orc',
    height: 2.0,
    tint: 0x4a3424,
    tintStrength: 0.74,
    hideBuiltIn: 'handItems',
  },
  skeleton: {
    key: 'char.skeleton',
    height: 1.82,
    hideBuiltIn: 'none',
    rigClips: 'medium',
    clips: {
      idle: ['Idle_A', 'Idle', 'Skeletons_Idle'],
      walk: ['Walking_A', 'Walking_B', 'Walk'],
      run: ['Running_A', 'Running_B', 'Run', 'Walking_A'],
      attack: ['Melee_1H_Attack_Slice_Diagonal', '1H_Melee_Attack_Slice_Diagonal', 'Melee_1H_Attack_Chop', 'Attack'],
      hit: ['Hit_A', 'Hit_B'],
      die: ['Death_A', 'Skeletons_Death', 'Death'],
    },
  },
  scoutDrone: { key: 'robot.cyberHound', height: 0.95, tint: 0xd6b27a, tintStrength: 0.35 },
  dormantMech: { key: 'robot.arcWarden', height: 1.75, tint: 0x7d8c99, tintStrength: 0.4 },
  cyberHound: { key: 'robot.cyberHound', height: 1.12, tint: 0x9fb6c9, tintStrength: 0.25 },
  shieldBot: { key: 'robot.shieldBot', height: 1.42, tint: 0x6fd9ff, tintStrength: 0.2 },
  assaultMech: { key: 'robot.arcWarden', height: 2.15, tint: 0xff8a5c, tintStrength: 0.25 },
  eliteAssaultMech: { key: 'robot.arcWarden', height: 2.42, tint: 0xff5a4a, tintStrength: 0.36 },
  laserDrone: { key: 'robot.arcWarden', height: 1.2, tint: 0x7df3ff, tintStrength: 0.42 },
  defenseTurret: { key: 'robot.shieldBot', height: 1.5, tint: 0xff6b5c, tintStrength: 0.36 },
  darkKnight: {
    key: 'char.knight',
    height: 1.95,
    tint: 0x1f242d,
    tintStrength: 0.84,
    hideBuiltIn: 'handItems',
    metalness: 0.65,
    roughness: 0.42,
  },
  watchtowerSkeleton: {
    key: 'char.skeleton',
    height: 1.88,
    tint: 0xaeb8ff,
    tintStrength: 0.28,
    hideBuiltIn: 'none',
    rigClips: 'medium',
    clips: {
      idle: ['Idle_A', 'Idle', 'Skeletons_Idle'],
      walk: ['Walking_A', 'Walking_B', 'Walk'],
      run: ['Running_A', 'Running_B', 'Run', 'Walking_A'],
      attack: ['Melee_1H_Attack_Slice_Diagonal', '1H_Melee_Attack_Slice_Diagonal', 'Melee_1H_Attack_Chop', 'Attack'],
      hit: ['Hit_A', 'Hit_B'],
      die: ['Death_A', 'Skeletons_Death', 'Death'],
    },
  },
  ironridgeGolem: {
    key: 'monster.golelingEvolved',
    height: 2.35,
    tint: 0x8a949e,
    tintStrength: 0.55,
  },
};

type ResolveCircle = (position: THREE.Vector3, radius: number) => void;

const ATTACK_DURATION = 0.78;
const ATTACK_HIT_TIME = 0.45;
const HIT_STUN = 0.24;
const LEASH_RADIUS = 24;
const PATROL_SPEED = 1.4;
const WALK_TIME_SCALE = 0.78;
const RUN_TIME_SCALE = 1.0;
const ANIM_CROSSFADE = 0.2;

/** OSRS-style combat level per enemy kind. */
const ENEMY_LEVELS: Record<EnemyKind, number> = {
  spider: 2,
  rockCrab: 3,
  goblinScout: 3,
  goblinBrute: 6,
  skeleton: 5,
  darkKnight: 10,
  watchtowerSkeleton: 11,
  ironridgeGolem: 14,
  scoutDrone: 8,
  dormantMech: 12,
  cyberHound: 9,
  shieldBot: 11,
  assaultMech: 16,
  eliteAssaultMech: 22,
  laserDrone: 14,
  defenseTurret: 13,
};

/** Flat faceted shard (double pyramid) sized like a plate; replaces boxy trims and panels. */
function shardMesh(
  parent: THREE.Object3D,
  w: number,
  h: number,
  d: number,
  material: THREE.Material,
  x = 0,
  y = 0,
  z = 0,
): THREE.Mesh {
  const mesh = partMesh(parent, new THREE.OctahedronGeometry(0.5, 0), material, x, y, z);
  mesh.scale.set(w, h, d);
  return mesh;
}

/** Nudges an overworld spawn/patrol point to dry land >= margin from water and bridges. */
function ensureDrySpawn(x: number, z: number, margin = 8.2): { x: number; z: number } {
  if (Math.abs(x) >= 180 || Math.abs(z) >= 180) return { x, z };
  const isDry = (cx: number, cz: number): boolean =>
    Math.abs(cx) <= 174 && Math.abs(cz) <= 174 && distanceToWater(cx, cz) >= margin && !isOnBridge(cx, cz, 3.0);
  if (isDry(x, z)) return { x, z };
  const baseAngle = Math.atan2(z, x);
  for (let radius = 2; radius <= 56; radius += 2) {
    for (let k = 0; k < 16; k++) {
      const a = baseAngle + (k / 16) * Math.PI * 2;
      const cx = x + Math.cos(a) * radius;
      const cz = z + Math.sin(a) * radius;
      if (isDry(cx, cz)) return { x: cx, z: cz };
    }
  }
  return { x, z };
}

/** Low-poly part without the generic prop clamp, so enemy limbs keep their facets. */
function partMesh(
  parent: THREE.Object3D,
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  x = 0,
  y = 0,
  z = 0,
): THREE.Mesh {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  parent.add(mesh);
  return mesh;
}

/** Steel/leather material used by the socketed enemy weapons and armour. */
function gearMat(color: number, options: { metalness?: number; roughness?: number; emissive?: number; emissiveIntensity?: number } = {}): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    metalness: options.metalness ?? 0.15,
    roughness: options.roughness ?? 0.72,
    emissive: options.emissive ?? 0x000000,
    emissiveIntensity: options.emissiveIntensity ?? 0,
  });
}

function buildGoblinClub(brute: boolean): THREE.Group {
  const group = new THREE.Group();
  group.name = brute ? 'GoblinWarClub' : 'GoblinClub';
  const wood = gearMat(0x5a3d26, { roughness: 0.95 });
  const wrap = gearMat(0x33241a, { roughness: 0.9 });
  const bone = gearMat(0xe4d7b8, { roughness: 0.8 });
  const length = brute ? 1.22 : 0.86;
  partMesh(group, new THREE.CylinderGeometry(brute ? 0.085 : 0.06, brute ? 0.045 : 0.036, length, 6), wood, 0, length * 0.45, 0);
  const head = partMesh(group, new THREE.IcosahedronGeometry(brute ? 0.23 : 0.155, 0), wood, 0, length * 0.94, 0);
  head.scale.set(0.95, 1.3, 0.9);
  partMesh(group, new THREE.CylinderGeometry(brute ? 0.14 : 0.085, brute ? 0.11 : 0.075, 0.13, 6), wrap, 0, length * 0.7, 0);
  if (brute) {
    for (const [sx, sy, rz] of [[0.2, 0.98, -1.2], [-0.19, 0.9, 1.2], [0.02, 1.15, -0.15]] as const) {
      const spike = partMesh(group, new THREE.ConeGeometry(0.05, 0.22, 4), bone, sx, sy * length * 0.82, 0);
      spike.rotation.z = rz;
    }
  }
  return group;
}

/** Pointed mossy-green goblin ears and a fur collar attached to the KayKit head bone. */
function buildGoblinEars(brute: boolean): THREE.Group {
  const group = new THREE.Group();
  group.name = 'GoblinEars';
  const skin = gearMat(0x529434, { roughness: 0.82 });
  const inner = gearMat(0x7bb354, { roughness: 0.86 });
  const leather = gearMat(0x5a3d26, { roughness: 0.94 });
  for (const side of [-1, 1] as const) {
    const ear = partMesh(group, new THREE.ConeGeometry(brute ? 0.14 : 0.125, brute ? 0.56 : 0.5, 4), skin, side * (brute ? 0.35 : 0.32), 0.14, -0.01);
    ear.rotation.z = side * -1.08;
    ear.rotation.x = 0.1;
    const inEar = partMesh(group, new THREE.ConeGeometry(brute ? 0.075 : 0.065, brute ? 0.4 : 0.34, 4), inner, side * (brute ? 0.329 : 0.3), 0.135, 0.035);
    inEar.rotation.z = side * -1.08;
    inEar.rotation.x = 0.1;
  }
  // Tattered brown leather/fur shoulder collar over the tunic.
  const collar = partMesh(group, new THREE.TorusGeometry(0.24, 0.075, 5, 9), leather, 0, -0.2, 0);
  collar.rotation.x = Math.PI / 2;
  return group;
}

function buildDarkGreatsword(): THREE.Group {
  const group = new THREE.Group();
  group.name = 'DarkGreatsword';
  const grip = gearMat(0x231a17, { roughness: 0.9 });
  const steel = gearMat(0x2a303c, { metalness: 0.7, roughness: 0.34 });
  const crimson = gearMat(0xdc2626, { metalness: 0.3, roughness: 0.35, emissive: 0xdc2626, emissiveIntensity: 1.5 });
  partMesh(group, new THREE.CylinderGeometry(0.04, 0.046, 0.34, 6), grip, 0, 0.06, 0);
  partMesh(group, new THREE.OctahedronGeometry(0.07, 0), steel, 0, -0.12, 0);
  const guard = partMesh(group, new THREE.BoxGeometry(0.5, 0.075, 0.1), steel, 0, 0.24, 0);
  guard.rotation.z = 0;
  for (const side of [-1, 1] as const) {
    const quillon = partMesh(group, new THREE.ConeGeometry(0.055, 0.2, 4), steel, side * 0.3, 0.25, 0);
    quillon.rotation.z = side * -1.1;
  }
  const blade = partMesh(group, new THREE.BoxGeometry(0.15, 1.5, 0.055), steel, 0, 1.06, 0);
  blade.castShadow = false;
  const tip = partMesh(group, new THREE.ConeGeometry(0.106, 0.32, 4), steel, 0, 1.97, 0);
  tip.rotation.y = Math.PI / 4;
  tip.scale.z = 0.38;
  partMesh(group, new THREE.BoxGeometry(0.035, 1.46, 0.065), crimson, 0.062, 1.06, 0);
  partMesh(group, new THREE.BoxGeometry(0.022, 1.3, 0.068), crimson, -0.052, 1.04, 0);
  partMesh(group, new THREE.ConeGeometry(0.028, 0.28, 4), crimson, 0, 1.96, 0.008).scale.z = 0.4;
  return group;
}

function buildKiteShield(): THREE.Group {
  const group = new THREE.Group();
  group.name = 'DarkKiteShield';
  const makeShape = (scale: number): THREE.Shape => {
    const shape = new THREE.Shape();
    const pts: Array<[number, number]> = [[0, 0.62], [0.42, 0.34], [0.4, -0.1], [0.24, -0.44], [0, -0.68], [-0.24, -0.44], [-0.4, -0.1], [-0.42, 0.34]];
    shape.moveTo(pts[0][0] * scale, pts[0][1] * scale);
    for (let i = 1; i < pts.length; i++) shape.lineTo(pts[i][0] * scale, pts[i][1] * scale);
    shape.closePath();
    return shape;
  };
  const rimMat = gearMat(0xdc2626, { metalness: 0.35, roughness: 0.4, emissive: 0xdc2626, emissiveIntensity: 1.1 });
  const faceMat = gearMat(0x1f242d, { metalness: 0.65, roughness: 0.42 });
  const rimGeo = new THREE.ExtrudeGeometry(makeShape(1.08), { depth: 0.07, bevelEnabled: false });
  rimGeo.translate(0, 0, -0.04);
  const faceGeo = new THREE.ExtrudeGeometry(makeShape(1.0), { depth: 0.09, bevelEnabled: false });
  faceGeo.translate(0, 0, -0.04);
  const rim = new THREE.Mesh(rimGeo, rimMat);
  const face = new THREE.Mesh(faceGeo, faceMat);
  face.position.z = 0.025;
  const boss = partMesh(group, new THREE.OctahedronGeometry(0.095, 0), gearMat(0x3a4150, { metalness: 0.65, roughness: 0.35 }), 0, 0.12, 0.09);
  boss.scale.z = 0.6;
  group.add(rim, face);
  return group;
}

/** A district enemy with its own low-poly model and camp-zone AI. */
export class Enemy {
  readonly root = new THREE.Group();
  readonly rig = new THREE.Group();
  readonly torso = new THREE.Group();
  readonly head = new THREE.Group();
  readonly armL = new THREE.Group();
  readonly armR = new THREE.Group();
  readonly legL = new THREE.Group();
  readonly legR = new THREE.Group();
  readonly club = new THREE.Group();

  readonly index: number;
  readonly kind: EnemyKind;
  readonly home: { x: number; z: number };
  readonly patrols: Array<{ x: number; z: number }>;
  damage: number;
  private readonly baseDamage: number;
  private readonly baseMaxHp: number;
  readonly displayName: string;
  readonly killXp: number;
  readonly reach: number;
  private readonly leash: number;
  private readonly respawnTime: number;
  private readonly moveSpeed: number;
  private readonly bodyRadius: number;
  private readonly zoneCenter: { x: number; z: number };
  private readonly zoneRadius: number;
  private readonly bodyStyle: 'humanoid' | 'spider' | 'crab';
  private readonly extraLegs: Array<{ group: THREE.Group; baseX: number; baseZ: number; phase: number }> = [];

  maxHp: number;
  hp: number;
  alive = true;
  state: EnemyAnimState = 'idle';
  facing = 0;
  attackClock = 0;

  private attackHitDone = false;
  private attackCooldown = 0;
  private engaged = false;
  private patrolIndex = 0;
  private idleTimer = 0.6;
  private hitTimer = 0;
  private flashClock = 0;
  private deathClock = 0;
  private respawnClock = 0;
  private moveBlend = 0;
  private walkPhase = 0;
  private animTime = 0;
  private renderYaw = 0;
  private knockback = new THREE.Vector2();
  // Authoritative simulation position (10Hz) and interpolated render position.
  private simX = 0;
  private simZ = 0;
  private prevSimX = 0;
  private prevSimZ = 0;
  private readonly simPoint = new THREE.Vector3();

  private flashMats: FlashEntry[] = [];
  private flashOn = false;
  private windupActive = false;
  private warnRing: THREE.Mesh;
  private gltf?: GltfActor;
  private gltfAttackClock = -1;

  // Overhead OSRS nameplate + HP bar (cached CanvasTexture sprite).
  readonly combatLevel: number;
  private playerCombatLevel = 1;
  private targeted = false;
  private recentHitTimer = 0;
  private overheadKey = '';
  private readonly overheadCanvas: HTMLCanvasElement;
  private readonly overheadCtx: CanvasRenderingContext2D;
  private readonly overheadTexture: THREE.CanvasTexture;
  private readonly overheadSprite: THREE.Sprite;

  // Movement / AI state.
  private actualSpeed = 0;
  private returning = false;
  private blockedTimer = 0;
  private returnStuck = 0;
  private readonly probePoint = new THREE.Vector3();

  constructor(index: number, spawn: EnemySpawnDef) {
    const def = ENEMY_DEFS[spawn.type];
    const safeHome = ensureDrySpawn(spawn.home.x, spawn.home.z);
    const configZone = ZONE_BY_ID.get(spawn.zone) ?? { x: safeHome.x, z: safeHome.z, radius: 30 };
    const zone = Math.hypot(safeHome.x - configZone.x, safeHome.z - configZone.z) > 150
      ? { x: safeHome.x, z: safeHome.z, radius: Math.max(18, spawn.leash + 8) }
      : configZone;
    this.index = index;
    this.kind = spawn.type;
    this.home = safeHome;
    this.patrols = spawn.patrol.map((point) => ensureDrySpawn(point.x, point.z, 4.5));
    this.damage = def.damage;
    this.baseDamage = def.damage;
    this.displayName = def.name;
    this.killXp = def.killXp;
    this.baseMaxHp = def.maxHp;
    this.maxHp = def.maxHp;
    this.hp = this.maxHp;
    this.leash = spawn.leash;
    this.respawnTime = def.respawn;
    // Orc-rig Goblins patrol at 1.4 u/s and lunge at 3.8 u/s while aggroed.
    this.moveSpeed = spawn.type === 'goblinScout' || spawn.type === 'goblinBrute' ? 3.8 : def.speed;
    this.reach = spawn.type === 'rockCrab' || spawn.type === 'spider' ? 2.0 : spawn.type === 'goblinBrute' ? 2.5 : 2.25;
    this.bodyRadius = spawn.type === 'goblinBrute' || spawn.type === 'darkKnight' ? 0.56 : 0.48;
    this.bodyStyle = spawn.type === 'spider' ? 'spider' : spawn.type === 'rockCrab' ? 'crab' : 'humanoid';
    this.zoneCenter = { x: zone.x, z: zone.z };
    this.zoneRadius = zone.radius;

    this.root.name = `Enemy-${spawn.type}-${index + 1}`;
    this.combatLevel = ENEMY_LEVELS[spawn.type] ?? 1;
    this.simX = this.prevSimX = this.home.x;
    this.simZ = this.prevSimZ = this.home.z;
    this.root.position.set(this.home.x, 0, this.home.z);
    this.root.scale.setScalar(def.scale);
    this.root.add(this.rig);
    this.rig.add(this.legL, this.legR);
    this.rig.add(this.torso);
    this.torso.add(this.head, this.armL, this.armR);
    this.armR.add(this.club);

    this.buildRig();
    this.resetRig();
    // Bake each rigid limb/body group into one vertex-coloured mesh (7 draws
    // instead of 44) and flash that single skin material on hits.
    const skinMat = bakeRigidGroups(this.root);
    this.flashMats = [{ material: skinMat, emissive: skinMat.emissive.getHex(), intensity: skinMat.emissiveIntensity }];
    this.root.rotation.y = this.facing;
    this.attachGltfModel();

    // Ground contact shadows come from the single pooled World InstancedMesh.

    // Amber ground ring plus a warm glow warn the player 0.5s before a strike.
    const ringGeo = new THREE.RingGeometry(1.15, 1.45, 28);
    ringGeo.rotateX(-Math.PI / 2);
    this.warnRing = new THREE.Mesh(
      ringGeo,
      new THREE.MeshBasicMaterial({
        color: 0xffb347,
        transparent: true,
        opacity: 0.6,
        depthWrite: false,
        toneMapped: false,
        fog: false,
        side: THREE.DoubleSide,
      }),
    );
    this.warnRing.position.y = 0.075;
    this.warnRing.renderOrder = 3;
    this.warnRing.visible = false;
    this.root.add(this.warnRing);

    // Overhead nameplate + green/red HP bar on a cached canvas sprite.
    this.overheadCanvas = document.createElement('canvas');
    this.overheadCanvas.width = 240;
    this.overheadCanvas.height = 72;
    const octx = this.overheadCanvas.getContext('2d');
    if (!octx) throw new Error('2D canvas unavailable for enemy nameplate');
    this.overheadCtx = octx;
    this.overheadTexture = new THREE.CanvasTexture(this.overheadCanvas);
    this.overheadTexture.minFilter = THREE.LinearFilter;
    this.overheadTexture.magFilter = THREE.LinearFilter;
    this.overheadTexture.generateMipmaps = false;
    this.overheadSprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: this.overheadTexture,
        transparent: true,
        depthTest: false,
        depthWrite: false,
        fog: false,
        toneMapped: false,
      }),
    );
    this.overheadSprite.name = 'EnemyOverheadPlate';
    const rootScale = this.root.scale.x || 1;
    const modelHeight = GLTF_ENEMY_MODELS[spawn.type]?.height ?? (this.bodyStyle === 'humanoid' ? 2.0 : 1.25);
    this.overheadSprite.position.set(0, (modelHeight * 0.95 + 0.62) / rootScale, 0);
    this.overheadSprite.scale.set(3.0 / rootScale, 0.9 / rootScale, 1);
    this.overheadSprite.renderOrder = 30;
    this.overheadSprite.visible = false;
    this.root.add(this.overheadSprite);
  }

  /** Sets the hero's Combat Lv for green/yellow/red overhead level badges. */
  setOverheadPlayerLevel(level: number): void {
    const next = Math.max(1, Math.round(level || 1));
    if (next !== this.playerCombatLevel) {
      this.playerCombatLevel = next;
      this.overheadKey = '';
    }
  }

  /** Drops aggro immediately (used by developer teleports that clear combat). */
  disengage(): void {
    this.engaged = false;
    this.targeted = false;
    if (this.alive) this.state = 'idle';
    this.windupActive = false;
    this.recentHitTimer = 0;
  }

  /** Marks this enemy as the player's current target so its overhead bar stays visible. */
  setTargeted(value: boolean): void {
    this.targeted = value;
  }

  /** Convenience hook for World/Game integration. */
  setOverheadContext(playerCombatLevel: number, isTargeted = false): void {
    this.setOverheadPlayerLevel(playerCombatLevel);
    this.setTargeted(isTargeted);
  }

  private updateOverhead(): void {
    const show = this.alive && (this.engaged || this.recentHitTimer > 0 || this.targeted);
    if (this.overheadSprite.visible !== show) this.overheadSprite.visible = show;
    if (!show) return;
    const key = `${this.hp}|${this.maxHp}|${this.playerCombatLevel}|${this.combatLevel}|${this.displayName}`;
    if (key === this.overheadKey) return;
    this.overheadKey = key;
    const ctx = this.overheadCtx;
    ctx.clearRect(0, 0, 240, 72);
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.font = '800 21px "Avenir Next", "Segoe UI", system-ui, sans-serif';
    const levelColor = this.playerCombatLevel > this.combatLevel ? '#4ade80' : this.playerCombatLevel === this.combatLevel ? '#facc15' : '#fb923c';
    const suffix = ` · Lv ${this.combatLevel}`;
    const nameWidth = ctx.measureText(this.displayName).width;
    ctx.font = '800 18px "Avenir Next", "Segoe UI", system-ui, sans-serif';
    const suffixWidth = ctx.measureText(suffix).width;
    const startX = Math.max(4, (240 - (nameWidth + suffixWidth)) / 2);
    ctx.font = '800 21px "Avenir Next", "Segoe UI", system-ui, sans-serif';
    ctx.lineWidth = 5;
    ctx.strokeStyle = 'rgba(12, 9, 6, 0.92)';
    ctx.strokeText(this.displayName, startX, 23);
    ctx.fillStyle = '#fff8e8';
    ctx.fillText(this.displayName, startX, 23);
    ctx.font = '800 18px "Avenir Next", "Segoe UI", system-ui, sans-serif';
    ctx.strokeText(suffix, startX + nameWidth, 25);
    ctx.fillStyle = levelColor;
    ctx.fillText(suffix, startX + nameWidth, 25);
    // 56px CSS-equivalent HP bar (112 canvas px at 2x), 6px tall (12 px at 2x).
    const barX = 64;
    const barY = 45;
    const barW = 112;
    const barH = 12;
    ctx.fillStyle = '#140e08';
    ctx.fillRect(barX - 3, barY - 3, barW + 6, barH + 6);
    ctx.fillStyle = '#7f1d1d';
    ctx.fillRect(barX, barY, barW, barH);
    const pct = Math.max(0, Math.min(1, this.hp / Math.max(1, this.maxHp)));
    if (pct > 0) {
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(barX, barY, barW, barH);
      ctx.fillStyle = '#22c55e';
      ctx.fillRect(barX, barY, Math.max(1, barW * pct), barH);
    }
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.fillRect(barX, barY, barW, 3);
    this.overheadTexture.needsUpdate = true;
  }

  /** True when the tile is water, outside the world, or inside the Emberwood safe zone. */
  private isBlockedAt(x: number, z: number, resolve?: ResolveCircle): boolean {
    const overworld = Math.abs(this.home.x) < 180;
    if (overworld) {
      if (Math.abs(x) > 176 || Math.abs(z) > 176) return true;
      if (!isOnBridge(x, z, 0.2) && distanceToWater(x, z) < 0.55) return true;
      // Keep enemies out of the protected Emberwood village plaza border.
      const vx = x;
      const vz = z - 45;
      if (vx * vx + vz * vz < 25 * 25) return true;
    }
    if (resolve) {
      this.probePoint.set(x, 0, z);
      resolve(this.probePoint, this.bodyRadius);
      if (Math.hypot(this.probePoint.x - x, this.probePoint.z - z) > 0.06) return true;
    }
    return false;
  }

  /** Moves with ±45°/±90° steering around bad terrain/colliders. Returns remaining distance. */
  private steerMove(targetX: number, targetZ: number, speed: number, step: number, resolve?: ResolveCircle): number {
    const dx = targetX - this.simX;
    const dz = targetZ - this.simZ;
    const distance = Math.hypot(dx, dz);
    if (distance < 0.001) return 0;
    const move = Math.min(distance, speed * step);
    const baseAngle = Math.atan2(dx, dz);
    const probeDist = Math.min(2.2, Math.max(0.7, distance));
    const offsets = [0, Math.PI / 4, -Math.PI / 4, Math.PI / 2, -Math.PI / 2];
    for (const offset of offsets) {
      const a = baseAngle + offset;
      const dirX = Math.sin(a);
      const dirZ = Math.cos(a);
      const nextX = this.simX + dirX * move;
      const nextZ = this.simZ + dirZ * move;
      const probeX = this.simX + dirX * probeDist;
      const probeZ = this.simZ + dirZ * probeDist;
      if (this.isBlockedAt(nextX, nextZ, resolve)) continue;
      if (this.isBlockedAt(probeX, probeZ, resolve)) continue;
      this.simX = nextX;
      this.simZ = nextZ;
      this.facing = dampAngle(this.facing, a, 11, step);
      this.resolveSim(resolve);
      this.moveBlend = Math.min(1, this.moveBlend + step * 8);
      this.blockedTimer = 0;
      return distance;
    }
    this.blockedTimer += step;
    this.moveBlend = Math.max(0, this.moveBlend - step * 8);
    return distance;
  }

  /** Layers a real rigged GLB over the procedural rig when the asset exists. */
  private attachGltfModel(): void {
    const config = GLTF_ENEMY_MODELS[this.kind];
    if (!config || !hasGltf(config.key)) return;
    try {
      const actor = new GltfActor(config.key, {
        height: config.height,
        yaw: config.yaw ?? 0,
        tint: config.tint,
        tintStrength: config.tintStrength,
        clips: config.clips,
        extraAnimations: config.rigClips ? getSharedRigClips(config.rigClips) : undefined,
        hideBuiltIn: config.hideBuiltIn,
        metalness: config.metalness,
        roughness: config.roughness,
        name: `EnemyGltf-${this.kind}-${this.index + 1}`,
      });
      this.root.add(actor.group);
      if (this.kind === 'goblinScout' || this.kind === 'goblinBrute') {
        // Goblins are 0.78x the Orc rig; Orc Brutes are 1.15x the same rig.
        const rigScale = this.kind === 'goblinScout' ? 0.78 : 1.15;
        actor.group.scale.multiplyScalar(rigScale);
        actor.group.rotation.x = this.kind === 'goblinScout' ? 0.14 : 0.08;
      }
      this.rig.visible = false;
      this.gltf = actor;
      // Hit flash and the amber wind-up glow drive the cloned GLB materials too.
      for (const material of actor.materials) {
        if (!material.emissive) continue;
        this.flashMats.push({ material, emissive: material.emissive.getHex(), intensity: material.emissiveIntensity });
      }
      this.decorateGltfActor(actor);
      actor.play('idle', { fade: 0, restart: true });
    } catch {
      this.gltf = undefined;
      this.rig.visible = true;
    }
  }

  /** Adds weapons and armour to the KayKit humanoid sockets and registers hit-flash materials. */
  private decorateGltfActor(actor: GltfActor): void {
    const attached: THREE.Object3D[] = [];
    if (this.kind === 'goblinScout' || this.kind === 'goblinBrute') {
      const brute = this.kind === 'goblinBrute';
      // Tattered leather harness over the mossy/green-brown Orc rig.
      const leather = new THREE.Group();
      leather.name = brute ? 'OrcBruteLeatherHarness' : 'GoblinTatteredLeather';
      const hideMat = gearMat(brute ? 0x4a2f1d : 0x5b3b22, { roughness: 0.94 });
      const ropeMat = gearMat(0x8a6a42, { roughness: 0.96 });
      partMesh(leather, new THREE.CylinderGeometry(0.42, 0.36, 0.34, 7, 1, true), hideMat, 0, 1.02, 0);
      partMesh(leather, new THREE.BoxGeometry(0.16, 0.52, 0.09), hideMat, 0, 1.24, 0.26).rotation.z = 0.34;
      partMesh(leather, new THREE.TorusGeometry(0.4, 0.035, 4, 10), ropeMat, 0, 1.06, 0).rotation.x = Math.PI / 2;
      partMesh(leather, new THREE.BoxGeometry(0.3, 0.42, 0.07), hideMat, 0, 0.78, 0.33).rotation.z = -0.18;
      if (actor.attachGear(['spine', 'chest', 'Spine2'], leather, { fit: 1.0 })) attached.push(leather);
      const club = buildGoblinClub(brute);
      if (actor.attachGear(['handslot.r', 'hand.r', 'Palm.R'], club, { fit: brute ? 1.42 : 1.0 })) attached.push(club);
      if (actor.assetKey !== 'monster.orc') {
        const ears = buildGoblinEars(brute);
        if (actor.attachGear(['head', 'Head'], ears, { fit: brute ? 1.08 : 1.0, seat: true })) attached.push(ears);
      }
    } else if (this.kind === 'darkKnight') {
      const sword = buildDarkGreatsword();
      if (actor.attachGear(['handslot.r', 'hand.r', 'Palm.R'], sword, { fit: 2.05 })) attached.push(sword);
      const shield = buildKiteShield();
      if (actor.attachGear(['handslot.l', 'hand.l', 'Palm.L'], shield, { fit: 1.08, rotation: [0, 0, 0] })) attached.push(shield);
      const plume = new THREE.Group();
      plume.name = 'DarkCrimsonCrest';
      const crimson = gearMat(0xdc2626, { metalness: 0.35, roughness: 0.38, emissive: 0xdc2626, emissiveIntensity: 1.6 });
      partMesh(plume, new THREE.ConeGeometry(0.075, 0.52, 5), crimson, 0, 0.28, -0.02).rotation.x = -0.3;
      partMesh(plume, new THREE.BoxGeometry(0.05, 0.34, 0.12), crimson, 0, 0.14, -0.16).rotation.x = -0.45;
      if (actor.attachGear(['head', 'Head'], plume, { fit: 0.58, seat: true })) attached.push(plume);
    } else if (this.kind === 'skeleton') {
      // Notched rusty iron sword and wooden buckler on the KayKit hand sockets.
      const sword = cloneGltfModel('gear.swordRusty');
      if (sword) {
        sword.name = 'SkeletonRustySword';
        if (actor.attachGear(['handslot.r', 'hand.r', 'Palm.R'], sword, { fit: 1.02, rotation: [0, 0, 0] })) attached.push(sword);
      }
      const shield = cloneGltfModel('gear.shieldBuckler');
      if (shield) {
        shield.name = 'SkeletonWoodenBuckler';
        if (actor.attachGear(['handslot.l', 'hand.l', 'Palm.L'], shield, { fit: 0.86, rotation: [0, 0, 0] })) attached.push(shield);
      }
    }
    for (const root of attached) {
      root.traverse((object) => {
        const mesh = object as THREE.Mesh;
        if (!mesh.isMesh) return;
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        for (const material of mats) {
          const standard = material as THREE.MeshStandardMaterial;
          if (!standard?.emissive) continue;
          this.flashMats.push({
            material: standard,
            emissive: standard.emissive.getHex(),
            intensity: standard.emissiveIntensity,
          });
        }
      });
    }
  }

  private reg(material: THREE.MeshLambertMaterial): THREE.MeshLambertMaterial {
    this.flashMats.push({
      material,
      emissive: material.emissive.getHex(),
      intensity: material.emissiveIntensity,
    });
    return material;
  }

  private buildRig(): void {
    switch (this.kind) {
      case 'spider':
        this.buildSpider();
        break;
      case 'rockCrab':
        this.buildCrab();
        break;
      case 'goblinScout':
        this.buildGoblin(false);
        break;
      case 'goblinBrute':
        this.buildGoblin(true);
        break;
      case 'skeleton':
        this.buildSkeleton();
        break;
      case 'darkKnight':
        this.buildDarkKnight();
        break;
      case 'watchtowerSkeleton':
        this.buildSkeleton();
        break;
      case 'ironridgeGolem':
        this.buildDarkKnight();
        break;
    }
  }

  // ---- Giant Spider --------------------------------------------------------
  private buildSpider(): void {
    const chitin = this.reg(gameMaterial(0x2b2320, { roughness: 0.82 }));
    const chitinLight = this.reg(gameMaterial(0x44372e, { roughness: 0.86 }));
    const belly = this.reg(gameMaterial(0x7a2f27, { roughness: 0.9 }));
    const eye = this.reg(gameMaterial(0xff4b2e, { emissive: 0xff2a12, emissiveIntensity: 2.1, roughness: 0.35 }));
    const fang = this.reg(gameMaterial(0xe8dcc0, { roughness: 0.7 }));

    this.torso.position.set(0, 0.62, 0);
    const abdomen = this.regShadow(partMesh(this.torso, new THREE.IcosahedronGeometry(0.62, 1), chitin, 0, 0.24, -0.48));
    abdomen.scale.set(1.0, 0.9, 1.18);
    const marking = partMesh(this.torso, new THREE.OctahedronGeometry(0.24, 0), belly, 0, 0.54, -0.62);
    marking.scale.set(0.9, 0.42, 1.3);
    // Segmented abdomen plates, warning stripes and spinnerets.
    for (let i = 0; i < 3; i++) {
      const plate = partMesh(
        this.torso,
        new THREE.IcosahedronGeometry(0.5 - i * 0.045, 0),
        i % 2 === 0 ? belly : chitinLight,
        0,
        0.4 - i * 0.035,
        -0.26 - i * 0.3,
      );
      plate.scale.set(0.94 - i * 0.05, 0.68, 0.6);
    }
    for (const [sx, sz] of [[0, -0.42], [-0.2, -0.66], [0.2, -0.66]] as const) {
      const stripe = partMesh(this.torso, new THREE.OctahedronGeometry(0.13, 0), belly, sx, 0.64, sz);
      stripe.scale.set(0.8, 0.3, 1.35);
    }
    const spinneret = partMesh(this.torso, new THREE.ConeGeometry(0.15, 0.3, 5), chitin, 0, 0.14, -1.04);
    spinneret.rotation.x = -1.4;
    const thorax = partMesh(this.torso, new THREE.IcosahedronGeometry(0.4, 1), chitinLight, 0, 0.12, 0.24);
    thorax.scale.set(1.05, 0.86, 1.05);
    const carapace = partMesh(this.torso, new THREE.IcosahedronGeometry(0.34, 0), chitin, 0, 0.35, 0.26);
    carapace.scale.set(1.06, 0.46, 1.02);
    for (const side of [-1, 1] as const) {
      const spineSpike = partMesh(this.torso, new THREE.ConeGeometry(0.07, 0.22, 4), chitinLight, side * 0.22, 0.58, -0.54);
      spineSpike.rotation.z = side * 0.4;
    }

    this.head.position.set(0, 0.06, 0.62);
    const face = partMesh(this.head, new THREE.IcosahedronGeometry(0.26, 1), chitinLight, 0, 0, 0);
    face.scale.set(1.0, 0.82, 0.9);
    for (const [ex, ey, es] of [
      [-0.13, 0.08, 0.075], [0.13, 0.08, 0.075], [-0.22, 0.02, 0.05], [0.22, 0.02, 0.05],
    ] as const) {
      const eyeMesh = partMesh(this.head, new THREE.OctahedronGeometry(es, 0), eye, ex, ey, 0.21);
      eyeMesh.scale.z = 0.6;
    }
    for (const side of [-1, 1] as const) {
      const fangMesh = partMesh(this.head, new THREE.ConeGeometry(0.055, 0.28, 5), fang, side * 0.11, -0.2, 0.22);
      fangMesh.rotation.x = Math.PI + side * 0.15;
      const arm = side < 0 ? this.armL : this.armR;
      arm.position.set(side * 0.32, 0, 0.3);
      partMesh(arm, new THREE.CylinderGeometry(0.055, 0.085, 0.7, 5), chitin, side * 0.24, -0.1, 0.28).rotation.z = side * -1.05;
      partMesh(arm, new THREE.ConeGeometry(0.08, 0.3, 5), chitinLight, side * 0.52, -0.24, 0.46).rotation.z = side * -2.1;
    }
    // Four legs per side.
    const legSpecs = [
      { x: 0.28, z: 0.3, yaw: 0.55, len: 0.95 },
      { x: 0.36, z: 0.13, yaw: 0.12, len: 1.05 },
      { x: 0.36, z: -0.08, yaw: -0.28, len: 1.05 },
      { x: 0.28, z: -0.28, yaw: -0.72, len: 0.92 },
    ];
    for (const side of [-1, 1] as const) {
      const group = new THREE.Group();
      group.position.set(side * 0.3, 0.56, 0);
      this.rig.add(group);
      const baseYaw = side * (Math.PI / 2 + legSpecs[0].yaw);
      void baseYaw;
      legSpecs.forEach((spec, i) => {
        const leg = new THREE.Group();
        leg.position.set(side * 0.24, 0, spec.z);
        leg.rotation.y = side * spec.yaw * 0.35;
        const upper = partMesh(leg, new THREE.CylinderGeometry(0.05, 0.075, spec.len * 0.6, 5), chitin, side * 0.24, 0.12, 0);
        upper.rotation.z = side * -1.0;
        upper.rotation.x = (i - 1.5) * 0.12;
        const knee = partMesh(leg, new THREE.OctahedronGeometry(0.085, 0), chitin, side * 0.43, 0.015, (i - 1.5) * 0.06);
        knee.scale.set(1, 0.8, 1);
        const lower = partMesh(leg, new THREE.CylinderGeometry(0.035, 0.062, spec.len * 0.72, 5), chitinLight, side * 0.68, -0.08, (i - 1.5) * 0.14);
        lower.rotation.z = side * 0.32;
        lower.rotation.x = (i - 1.5) * 0.16;
        const foot = partMesh(leg, new THREE.ConeGeometry(0.05, 0.16, 4), chitin, side * 0.86, -0.44, (i - 1.5) * 0.2);
        foot.rotation.z = side * 0.35;
        group.add(leg);
        this.extraLegs.push({ group: leg, baseX: leg.rotation.x, baseZ: leg.rotation.z, phase: i * 1.35 + (side > 0 ? Math.PI : 0) });
      });
    }
  }

  // ---- Rock Crab -----------------------------------------------------------
  private buildCrab(): void {
    const shell = this.reg(gameMaterial(0x7d7a6a, { roughness: 0.98 }));
    const shellDark = this.reg(gameMaterial(0x5f5c50, { roughness: 1 }));
    const shellLight = this.reg(gameMaterial(0xa39c82, { roughness: 0.95 }));
    const clawMat = this.reg(gameMaterial(0x8c8672, { roughness: 0.92 }));
    const eye = this.reg(gameMaterial(0xffc14d, { emissive: 0xff8a1f, emissiveIntensity: 2.0, roughness: 0.4 }));
    const crystal = this.reg(gameMaterial(0xf2b14a, { roughness: 0.4, metalness: 0.2, emissive: 0x9a5515, emissiveIntensity: 0.45 }));
    const moss = this.reg(gameMaterial(0x5f7f3a, { roughness: 0.98 }));

    this.torso.position.set(0, 0.56, 0);
    const body = partMesh(this.torso, new THREE.DodecahedronGeometry(0.68, 0), shell, 0, 0.12, -0.04);
    body.scale.set(1.25, 0.7, 1.05);
    body.rotation.set(0.1, 0.35, 0.05);
    const ridge = partMesh(this.torso, new THREE.IcosahedronGeometry(0.38, 0), shellDark, -0.14, 0.45, -0.16);
    ridge.scale.set(1.3, 0.55, 1.05);
    const ridge2 = partMesh(this.torso, new THREE.IcosahedronGeometry(0.28, 0), shellLight, 0.35, 0.32, 0.2);
    ridge2.scale.set(1.1, 0.55, 1.0);
    // Layered stone shell plates and a plated brow ridge.
    for (let i = 0; i < 3; i++) {
      const layer = partMesh(
        this.torso,
        new THREE.IcosahedronGeometry(0.54 - i * 0.09, 0),
        i % 2 === 0 ? shellDark : shell,
        0.02 + (i - 1) * 0.04,
        0.28 + i * 0.075,
        -0.1 - i * 0.05,
      );
      layer.scale.set(1.32 - i * 0.08, 0.32, 1.02 - i * 0.06);
    }
    const brow = partMesh(this.torso, new THREE.OctahedronGeometry(0.24, 0), shellDark, 0, 0.3, 0.42);
    brow.scale.set(1.45, 0.55, 0.5);
    // Mossy patches clinging to the top of the granite shell.
    for (const [mx, my, mz, ms] of [[-0.3, 0.52, -0.22, 0.2], [0.16, 0.57, -0.02, 0.17], [0.42, 0.42, -0.36, 0.13]] as const) {
      const clump = partMesh(this.torso, new THREE.IcosahedronGeometry(ms, 0), moss, mx, my, mz);
      clump.scale.set(1.2, 0.45, 1.1);
    }
    for (const [cx, cy, cz, s] of [[-0.36, 0.34, 0.3, 0.1], [0.08, 0.5, 0.1, 0.12], [0.46, 0.18, -0.24, 0.09]] as const) {
      const shard = partMesh(this.torso, new THREE.OctahedronGeometry(s, 0), crystal, cx, cy, cz);
      shard.rotation.z = 0.3;
    }
    this.head.position.set(0, -0.04, 0.52);
    for (const side of [-1, 1] as const) {
      partMesh(this.head, new THREE.CylinderGeometry(0.035, 0.045, 0.22, 5), shellDark, side * 0.15, 0.08, 0.08);
      const eyeMesh = partMesh(this.head, new THREE.OctahedronGeometry(0.075, 0), eye, side * 0.15, 0.2, 0.12);
      eyeMesh.scale.set(1.1, 0.85, 0.55);
    }
    // Big pincer claws.
    for (const side of [-1, 1] as const) {
      const arm = side < 0 ? this.armL : this.armR;
      arm.position.set(side * 0.58, 0.02, 0.34);
      const fore = partMesh(arm, new THREE.CylinderGeometry(0.09, 0.13, 0.5, 5), shellDark, side * 0.16, -0.02, 0.24);
      fore.rotation.x = 1.05;
      fore.rotation.z = side * -0.35;
      const claw = partMesh(arm, new THREE.DodecahedronGeometry(0.25, 0), clawMat, side * 0.3, 0.02, 0.55);
      claw.scale.set(0.85, 0.72, 1.25);
      const upper = partMesh(arm, new THREE.ConeGeometry(0.075, 0.34, 5), shellLight, side * 0.32, 0.14, 0.78);
      upper.rotation.x = 1.4;
      const lower = partMesh(arm, new THREE.ConeGeometry(0.07, 0.3, 5), shellLight, side * 0.3, -0.1, 0.78);
      lower.rotation.x = 1.8;
      // Serrated teeth along both pincer blades.
      for (let t = 0; t < 3; t++) {
        const topTooth = partMesh(arm, new THREE.ConeGeometry(0.036, 0.12, 4), shellDark, side * 0.31, 0.09, 0.64 + t * 0.09);
        topTooth.rotation.x = 1.57;
        const lowTooth = partMesh(arm, new THREE.ConeGeometry(0.036, 0.12, 4), shellDark, side * 0.3, -0.02, 0.63 + t * 0.09);
        lowTooth.rotation.x = -1.57;
      }
      const knuckle = partMesh(arm, new THREE.OctahedronGeometry(0.14, 0), shellDark, side * 0.14, 0.0, 0.16);
      knuckle.scale.set(0.9, 0.8, 1.0);
    }
    // Three stubby walking legs per side.
    for (const side of [-1, 1] as const) {
      for (let i = 0; i < 3; i++) {
        const leg = new THREE.Group();
        leg.position.set(side * 0.55, 0.36, -0.34 + i * 0.3);
        leg.rotation.z = side * -0.72;
        partMesh(leg, new THREE.CylinderGeometry(0.06, 0.09, 0.56, 5), shellDark, side * 0.26, -0.14, 0);
        const joint = partMesh(leg, new THREE.OctahedronGeometry(0.085, 0), shellLight, side * 0.24, 0.02, 0);
        joint.scale.set(1, 0.8, 1);
        const tip = partMesh(leg, new THREE.ConeGeometry(0.06, 0.18, 4), shellLight, side * 0.54, -0.38, 0);
        tip.rotation.z = side * 0.72;
        this.rig.add(leg);
        this.extraLegs.push({ group: leg, baseX: leg.rotation.x, baseZ: leg.rotation.z, phase: i * 1.9 + (side > 0 ? Math.PI : 0) });
      }
    }
  }

  // ---- Goblin Scout / Brute -------------------------------------------------
  private buildGoblin(brute: boolean): void {
    const skin = this.reg(gameMaterial(brute ? 0x4f7a3c : 0x77a850, { roughness: 0.9 }));
    const skinDark = this.reg(gameMaterial(brute ? 0x395a2c : 0x557d3c, { roughness: 0.92 }));
    const cloth = this.reg(gameMaterial(brute ? 0x5a3d28 : 0x6b4a2e, { roughness: 0.94 }));
    const leather = this.reg(gameMaterial(0x4a3125, { roughness: 0.95 }));
    const steel = this.reg(gameMaterial(0x6d757d, { roughness: 0.42, metalness: 0.58 }));
    const steelDark = this.reg(gameMaterial(0x4a5158, { roughness: 0.5, metalness: 0.5 }));
    const bone = this.reg(gameMaterial(0xe9dcc0, { roughness: 0.78 }));
    const darkWood = this.reg(gameMaterial(0x4f3829, { roughness: 0.95 }));
    const eye = this.reg(gameMaterial(0xffb347, { emissive: 0xff5a1a, emissiveIntensity: 2.0, roughness: 0.4 }));

    // Build the legs directly inside their animated groups.
    this.buildLegInto(this.legL, -1, brute, cloth, skinDark, leather, steelDark);
    this.buildLegInto(this.legR, 1, brute, cloth, skinDark, leather, steelDark);

    this.torso.position.set(0, brute ? 0.72 : 0.66, 0);
    const belly = partMesh(this.torso, new THREE.IcosahedronGeometry(brute ? 0.5 : 0.4, 0), skin, 0, brute ? 0.46 : 0.4, 0);
    belly.scale.set(brute ? 0.9 : 0.82, brute ? 1.02 : 1.0, 0.56);
    const vest = partMesh(this.torso, new THREE.CylinderGeometry(brute ? 0.46 : 0.36, brute ? 0.48 : 0.34, brute ? 0.56 : 0.48, 6), cloth, 0, 0.52, 0);
    vest.scale.z = 0.78;
    const belt = partMesh(this.torso, new THREE.CylinderGeometry(brute ? 0.45 : 0.38, brute ? 0.48 : 0.4, 0.13, 6), leather, 0, brute ? 0.2 : 0.16, 0);
    belt.scale.z = 0.68;
    partMesh(this.torso, new THREE.OctahedronGeometry(0.11, 0), bone, 0, brute ? 0.2 : 0.16, 0.29).scale.z = 0.55;
    if (brute) {
      const plate = partMesh(this.torso, new THREE.IcosahedronGeometry(0.4, 0), steelDark, 0, 0.56, 0.16);
      plate.scale.set(1.14, 0.9, 0.55);
      const trim = partMesh(this.torso, new THREE.TorusGeometry(0.33, 0.045, 4, 8), bone, 0, 0.56, 0.37);
      trim.scale.set(1.0, 0.82, 0.6);
    } else {
      // Scout quiver strap and a small shoulder cape.
      const strap = partMesh(this.torso, new THREE.CylinderGeometry(0.035, 0.045, 0.64, 4), leather, 0, 0.5, 0.3);
      strap.rotation.z = 0.6;
      strap.scale.z = 0.6;
      const cape = partMesh(this.torso, new THREE.CylinderGeometry(0.2, 0.32, 0.62, 4), leather, 0, 0.4, -0.28);
      cape.rotation.x = -0.12;
      cape.scale.z = 0.2;
    }
    // Hunched shoulder hump and ragged cloth strips hanging from the belt.
    const hump = partMesh(this.torso, new THREE.IcosahedronGeometry(brute ? 0.42 : 0.31, 0), brute ? steelDark : cloth, 0, brute ? 0.82 : 0.73, -0.17);
    hump.scale.set(1.16, 0.82, 0.86);
    for (const [tx, tlen, tw] of [[-0.3, 0.3, 0.16], [-0.08, 0.4, 0.14], [0.16, 0.27, 0.15], [0.34, 0.34, 0.13]] as const) {
      const tatter = partMesh(this.torso, new THREE.CylinderGeometry(tw * 0.62, tw * 0.42, tlen, 4), cloth, tx, (brute ? 0.18 : 0.14) - tlen * 0.5, 0.24);
      tatter.rotation.z = tx * 0.45;
      tatter.rotation.x = 0.09;
      tatter.scale.z = 0.5;
    }

    this.head.position.set(0, brute ? 0.78 : 0.72, 0.04);
    partMesh(this.head, new THREE.CylinderGeometry(0.13, 0.17, 0.16, 6), skinDark, 0, 0, 0);
    const skull = partMesh(this.head, new THREE.IcosahedronGeometry(brute ? 0.3 : 0.27, 1), skin, 0, 0.19, 0.02);
    skull.scale.set(1.04, 0.98, 0.96);
    partMesh(this.head, new THREE.OctahedronGeometry(0.15, 0), darkWood, 0, 0.05, 0.21).scale.set(1.0, 0.38, 0.55);
    for (const side of [-1, 1] as const) {
      const ear = partMesh(this.head, new THREE.ConeGeometry(0.13, brute ? 0.44 : 0.54, 4), skin, side * (brute ? 0.34 : 0.36), 0.24, -0.01);
      ear.rotation.z = side * -0.98;
      const innerEar = partMesh(this.head, new THREE.ConeGeometry(0.07, brute ? 0.3 : 0.38, 4), skinDark, side * (brute ? 0.33 : 0.35), 0.23, 0.035);
      innerEar.rotation.z = side * -0.98;
      const eyeMesh = partMesh(this.head, new THREE.OctahedronGeometry(0.06, 0), eye, side * 0.105, 0.23, 0.26);
      eyeMesh.scale.set(1.15, 0.82, 0.55);
      if (brute) {
        const tusk = partMesh(this.head, new THREE.ConeGeometry(0.05, 0.22, 5), bone, side * 0.14, 0.04, 0.27);
        tusk.rotation.x = -0.25;
        tusk.rotation.z = side * -0.18;
        const horn = partMesh(this.head, new THREE.ConeGeometry(0.08, 0.44, 5), bone, side * 0.3, 0.46, 0.02);
        horn.rotation.z = side * -0.62;
      }
    }
    if (brute) {
      const helm = partMesh(this.head, new THREE.SphereGeometry(0.32, 7, 4, 0, TAU, 0, 1.35), steel, 0, 0.22, 0);
      helm.scale.set(1.03, 0.9, 1.02);
      partMesh(this.head, new THREE.OctahedronGeometry(0.07, 0), steelDark, 0, 0.27, 0.3).scale.set(0.7, 1.9, 0.55);
    } else {
      // Scout: leather headband with a bone bead, leaving the pointed ears bare.
      const band = partMesh(this.head, new THREE.CylinderGeometry(0.285, 0.285, 0.085, 8), leather, 0, 0.275, -0.01);
      band.rotation.z = 0.06;
      partMesh(this.head, new THREE.OctahedronGeometry(0.06, 0), bone, 0.15, 0.29, 0.21);
    }
    // Large hooked goblin nose.
    const nose = partMesh(this.head, new THREE.ConeGeometry(0.085, 0.24, 5), skinDark, 0, 0.155, 0.3);
    nose.rotation.x = Math.PI / 2 - 0.14;

    for (const side of [-1, 1] as const) {
      const arm = side < 0 ? this.armL : this.armR;
      const k = brute ? 1.25 : 1;
      arm.position.set(side * (brute ? 0.42 : 0.335), brute ? 0.6 : 0.54, 0);
      const pad = partMesh(arm, new THREE.IcosahedronGeometry(brute ? 0.17 : 0.12, 0), brute ? steel : leather, side * 0.02, 0, 0);
      pad.scale.set(1.14, 0.88, 1.08);
      // Raised shoulder guard leaning forward for a hunched posture.
      const guard = shardMesh(arm, brute ? 0.22 : 0.16, 0.06, brute ? 0.24 : 0.18, brute ? steelDark : cloth, side * 0.045, 0.075, 0.03);
      guard.rotation.z = side * -0.3;
      guard.rotation.x = -0.18;
      if (brute) {
        const spike = partMesh(arm, new THREE.ConeGeometry(0.06, 0.24, 4), bone, side * 0.135, 0.135, 0);
        spike.rotation.z = side * -0.62;
        const spike2 = partMesh(arm, new THREE.ConeGeometry(0.045, 0.15, 4), bone, side * 0.02, 0.14, 0.1);
        spike2.rotation.x = -0.5;
      }
      // Slender tapered upper arm, elbow, wrapped forearm and hand.
      partMesh(arm, new THREE.CylinderGeometry(0.068 * k, 0.056 * k, 0.3, 6), brute ? skinDark : cloth, 0, -0.16, 0).scale.z = 1.05;
      partMesh(arm, new THREE.IcosahedronGeometry(0.06 * k, 0), leather, 0, -0.315, 0.008);
      partMesh(arm, new THREE.CylinderGeometry(0.058 * k, 0.048 * k, 0.28, 6), leather, 0, -0.46, 0.03).scale.z = 1.04;
      partMesh(arm, new THREE.CylinderGeometry(0.067 * k, 0.062 * k, 0.055, 6), leather, 0, -0.565, 0.042);
      partMesh(arm, new THREE.IcosahedronGeometry(0.062 * k, 0), skinDark, 0, -0.635, 0.065);
    }

    this.club.position.set(0, brute ? -0.66 : -0.635, 0.1);
    if (brute) {
      // Heavy knotted tree-trunk club with leather binding and bone spikes.
      partMesh(this.club, new THREE.CylinderGeometry(0.085, 0.05, 1.1, 6), darkWood, 0, 0.42, 0);
      const clubHead = partMesh(this.club, new THREE.IcosahedronGeometry(0.26, 0), darkWood, 0, 1.0, 0);
      clubHead.scale.set(0.95, 1.35, 0.9);
      const knot = partMesh(this.club, new THREE.CylinderGeometry(0.21, 0.16, 0.14, 6), leather, 0, 0.74, 0);
      knot.rotation.z = 0.05;
      for (const [sx, sy, sz, rx, rz] of [[0.26, 1.02, 0, 0, -1.2], [-0.24, 0.92, 0, 0, 1.2], [0.02, 1.12, 0.22, 1.15, 0], [-0.08, 1.03, -0.22, -1.15, 0]] as const) {
        const spike = partMesh(this.club, new THREE.ConeGeometry(0.062, 0.26, 5), bone, sx, sy, sz);
        spike.rotation.x = rx;
        spike.rotation.z = rz;
      }
    } else {
      // Short wooden club with iron studs and a round buckler on the off hand.
      partMesh(this.club, new THREE.CylinderGeometry(0.055, 0.034, 0.62, 6), darkWood, 0, 0.3, 0);
      const clubHead = partMesh(this.club, new THREE.IcosahedronGeometry(0.14, 0), darkWood, 0, 0.64, 0);
      clubHead.scale.set(1.0, 1.25, 0.95);
      for (const [jx, jy, rz] of [[0.12, 0.66, -1.1], [-0.12, 0.62, 1.1], [0.02, 0.76, -0.2]] as const) {
        const stud = partMesh(this.club, new THREE.ConeGeometry(0.04, 0.15, 4), steelDark, jx, jy, 0);
        stud.rotation.z = rz;
      }
      partMesh(this.club, new THREE.CylinderGeometry(0.055, 0.048, 0.07, 6), leather, 0, 0.06, 0);
      partMesh(this.armL, new THREE.CylinderGeometry(0.21, 0.21, 0.055, 8), darkWood, -0.06, -0.42, 0.2).rotation.x = Math.PI / 2;
      partMesh(this.armL, new THREE.CylinderGeometry(0.075, 0.075, 0.075, 8), steel, -0.06, -0.42, 0.24).rotation.x = Math.PI / 2;
    }
  }

  private buildLegInto(
    leg: THREE.Group,
    side: -1 | 1,
    brute: boolean,
    cloth: THREE.Material,
    skinDark: THREE.Material,
    leather: THREE.Material,
    steelDark: THREE.Material,
  ): void {
    const L = brute ? 0.74 : 0.66;
    const k = brute ? 1.25 : 1;
    leg.position.set(side * (brute ? 0.17 : 0.145), L, 0);
    // Tapered thigh, knee, wrapped shin and iron-shod foot.
    partMesh(leg, new THREE.CylinderGeometry(0.082 * k, 0.068 * k, 0.42 * L, 6), cloth, 0, -0.21 * L, 0);
    partMesh(leg, new THREE.IcosahedronGeometry(0.068 * k, 0), skinDark, 0, -0.44 * L, 0.006);
    partMesh(leg, new THREE.CylinderGeometry(0.068 * k, 0.055 * k, 0.36 * L, 6), skinDark, 0, -0.64 * L, 0.008);
    partMesh(leg, new THREE.CylinderGeometry(0.085 * k, 0.078 * k, 0.09 * L, 6), leather, 0, -0.87 * L, 0.008);
    const foot = partMesh(leg, new THREE.CylinderGeometry(0.06 * k, 0.042 * k, 0.21 * k, 6), leather, 0, -0.9625 * L, 0.04);
    foot.rotation.x = Math.PI / 2;
    const sole = partMesh(leg, new THREE.CylinderGeometry(0.068 * k, 0.068 * k, 0.24 * k, 6), steelDark, 0, -0.9925 * L, 0.04);
    sole.rotation.x = Math.PI / 2;
    sole.scale.z = 0.45;
  }

  // ---- Skeleton -------------------------------------------------------------
  private buildSkeleton(): void {
    const bone = this.reg(gameMaterial(0xe6dcc2, { roughness: 0.86 }));
    const boneDark = this.reg(gameMaterial(0xb9ae93, { roughness: 0.9 }));
    const rust = this.reg(gameMaterial(0x8b5a3c, { roughness: 0.7, metalness: 0.3 }));
    const wood = this.reg(gameMaterial(0x4a3629, { roughness: 0.95 }));
    const cloth = this.reg(gameMaterial(0x3d4c44, { roughness: 0.94 }));
    const eye = this.reg(gameMaterial(0x7fe8ff, { emissive: 0x39b9e8, emissiveIntensity: 2.2, roughness: 0.35 }));

    for (const [leg, side] of [[this.legL, -1], [this.legR, 1]] as const) {
      leg.position.set(side * 0.125, 0.8, 0);
      partMesh(leg, new THREE.CylinderGeometry(0.07, 0.055, 0.38, 6), bone, 0, -0.2, 0);
      partMesh(leg, new THREE.IcosahedronGeometry(0.062, 0), boneDark, 0, -0.405, 0.01);
      partMesh(leg, new THREE.CylinderGeometry(0.055, 0.045, 0.32, 6), bone, 0, -0.57, 0.012);
      partMesh(leg, new THREE.CylinderGeometry(0.062, 0.056, 0.05, 6), boneDark, 0, -0.72, 0.012);
      const foot = partMesh(leg, new THREE.CylinderGeometry(0.045, 0.07, 0.27, 6), boneDark, 0, -0.765, 0.055);
      foot.rotation.x = Math.PI / 2;
    }

    this.torso.position.set(0, 0.8, 0);
    // Pelvis and spine.
    const pelvis = partMesh(this.torso, new THREE.CylinderGeometry(0.2, 0.24, 0.2, 6), boneDark, 0, 0.06, 0);
    pelvis.scale.z = 0.62;
    partMesh(this.torso, new THREE.CylinderGeometry(0.075, 0.09, 0.74, 5), bone, 0, 0.5, -0.02);
    // Ribcage from stacked bone bars with a sternum and linked spine vertebrae.
    for (let i = 0; i < 3; i++) {
      const y = 0.34 + i * 0.15;
      const width = 0.62 - i * 0.06;
      const rib = partMesh(this.torso, new THREE.TorusGeometry(width * 0.46, 0.05, 4, 6, Math.PI * 1.25), i % 2 === 0 ? bone : boneDark, 0, y, 0.02);
      rib.rotation.set(Math.PI / 2, 0, -Math.PI * 0.11);
      rib.scale.z = 0.72;
      const ribTip = partMesh(this.torso, new THREE.OctahedronGeometry(0.05, 0), bone, width * 0.27, y, 0.19);
      ribTip.scale.set(0.8, 1.2, 0.6);
    }
    shardMesh(this.torso, 0.09, 0.54, 0.06, bone, 0, 0.54, 0.25);
    for (let i = 0; i < 4; i++) {
      const vertebra = partMesh(this.torso, new THREE.OctahedronGeometry(0.075, 0), boneDark, 0, 0.26 + i * 0.16, -0.23);
      vertebra.scale.set(1.1, 0.75, 0.9);
    }
    // Tattered waist cloth and hanging strips.
    const clothMesh = partMesh(this.torso, new THREE.CylinderGeometry(0.25, 0.2, 0.42, 4), cloth, 0, 0.02, 0.16);
    clothMesh.rotation.x = 0.1;
    clothMesh.scale.z = 0.2;
    for (const [tx, tlen] of [[-0.2, 0.36], [0.02, 0.44], [0.22, 0.32]] as const) {
      const rag = partMesh(this.torso, new THREE.ConeGeometry(0.085, tlen, 4), cloth, tx, -0.08 - tlen * 0.34, 0.14);
      rag.rotation.x = Math.PI;
      rag.rotation.z = tx * 0.5;
      rag.scale.z = 0.5;
    }
    const yoke = partMesh(this.torso, new THREE.CylinderGeometry(0.16, 0.16, 0.68, 6), wood, 0, 0.86, 0);
    yoke.rotation.z = Math.PI / 2;
    yoke.scale.z = 0.9;

    this.head.position.set(0, 0.82, 0.04);
    this.head.scale.setScalar(0.8);
    partMesh(this.head, new THREE.CylinderGeometry(0.08, 0.1, 0.16, 5), bone, 0, 0.02, 0);
    const skull = partMesh(this.head, new THREE.IcosahedronGeometry(0.27, 1), bone, 0, 0.26, 0.02);
    skull.scale.set(0.94, 1.0, 0.98);
    // Upper jaw, hinged lower jaw and a row of jagged teeth.
    partMesh(this.head, new THREE.CylinderGeometry(0.19, 0.15, 0.13, 6), boneDark, 0, 0.05, 0.1).scale.z = 1.1;
    const jaw = partMesh(this.head, new THREE.CylinderGeometry(0.165, 0.125, 0.12, 6), bone, 0, -0.05, 0.135);
    jaw.rotation.x = 0.14;
    jaw.scale.z = 1.15;
    for (let t = -1; t <= 1; t++) {
      const upperTooth = partMesh(this.head, new THREE.ConeGeometry(0.026, 0.09, 4), bone, t * 0.055, 0.0, 0.235);
      upperTooth.rotation.x = Math.PI;
      partMesh(this.head, new THREE.ConeGeometry(0.024, 0.075, 4), boneDark, t * 0.055, -0.075, 0.235);
    }
    for (const side of [-1, 1] as const) {
      const cheek = partMesh(this.head, new THREE.OctahedronGeometry(0.07, 0), boneDark, side * 0.17, 0.12, 0.12);
      cheek.rotation.z = side * 0.2;
      cheek.scale.set(0.6, 0.95, 1.5);
      const socket = partMesh(this.head, new THREE.OctahedronGeometry(0.075, 0), cloth, side * 0.09, 0.27, 0.245);
      socket.rotation.z = side * 0.08;
      socket.scale.set(1.0, 0.95, 0.6);
      const eyeMesh = partMesh(this.head, new THREE.OctahedronGeometry(0.042, 0), eye, side * 0.09, 0.27, 0.285);
      eyeMesh.scale.z = 0.5;
      const glow = partMesh(this.head, new THREE.IcosahedronGeometry(0.065, 0), eye, side * 0.09, 0.27, 0.25);
      glow.scale.set(1.2, 1.0, 0.35);
      // Brow ridge above the eye socket.
      const browBone = partMesh(this.head, new THREE.OctahedronGeometry(0.05, 0), boneDark, side * 0.09, 0.345, 0.255);
      browBone.rotation.z = side * 0.2;
      browBone.scale.set(1.4, 0.45, 0.8);
    }
    partMesh(this.head, new THREE.ConeGeometry(0.045, 0.1, 4), cloth, 0, 0.16, 0.26).rotation.x = Math.PI;

    for (const side of [-1, 1] as const) {
      const arm = side < 0 ? this.armL : this.armR;
      arm.position.set(side * 0.335, 0.84, 0);
      partMesh(arm, new THREE.IcosahedronGeometry(0.11, 0), boneDark, 0, 0, 0);
      partMesh(arm, new THREE.CylinderGeometry(0.046, 0.04, 0.4, 5), bone, 0, -0.24, 0);
      partMesh(arm, new THREE.IcosahedronGeometry(0.06, 0), boneDark, 0, -0.46, 0.015);
      partMesh(arm, new THREE.CylinderGeometry(0.042, 0.038, 0.38, 5), bone, 0, -0.65, 0.05);
      partMesh(arm, new THREE.IcosahedronGeometry(0.07, 0), bone, 0, -0.87, 0.085);
    }

    // Curved rusty scimitar: three swept blade segments ending in a hooked point.
    this.club.position.set(0, -0.87, 0.1);
    partMesh(this.club, new THREE.CylinderGeometry(0.036, 0.046, 0.26, 6), wood, 0, 0.02, 0);
    const guard = partMesh(this.club, new THREE.CylinderGeometry(0.036, 0.036, 0.26, 6), rust, 0, 0.17, 0);
    guard.rotation.z = Math.PI / 2;
    const seg1 = partMesh(this.club, new THREE.CylinderGeometry(0.075, 0.088, 0.4, 4), rust, 0.04, 0.39, 0);
    seg1.rotation.z = -0.18;
    seg1.scale.z = 0.45;
    const seg2 = partMesh(this.club, new THREE.CylinderGeometry(0.062, 0.075, 0.36, 4), rust, 0.2, 0.72, 0);
    seg2.rotation.z = -0.42;
    seg2.scale.z = 0.45;
    const tip = partMesh(this.club, new THREE.ConeGeometry(0.062, 0.34, 4), rust, 0.46, 0.96, 0);
    tip.rotation.z = -0.95;
    tip.scale.z = 0.45;
    partMesh(this.club, new THREE.OctahedronGeometry(0.05, 0), bone, 0, -0.12, 0);
    // Round shield: iron rim, wooden face and rusted central boss.
    partMesh(this.armL, new THREE.CylinderGeometry(0.37, 0.37, 0.05, 10), rust, -0.12, -0.62, 0.275).rotation.x = Math.PI / 2;
    partMesh(this.armL, new THREE.CylinderGeometry(0.33, 0.33, 0.08, 10), wood, -0.12, -0.62, 0.3).rotation.x = Math.PI / 2;
    partMesh(this.armL, new THREE.CylinderGeometry(0.12, 0.12, 0.1, 8), rust, -0.12, -0.62, 0.35).rotation.x = Math.PI / 2;
  }

  // ---- Dark Knight (slender OSRS-style plate, horns and tattered cape) -------
  private buildDarkKnight(): void {
    const armor = this.reg(gameMaterial(0x23262f, { roughness: 0.5, metalness: 0.55 }));
    const armorEdge = this.reg(gameMaterial(0x4a5262, { roughness: 0.4, metalness: 0.62 }));
    const cloth = this.reg(gameMaterial(0x441d24, { roughness: 0.95 }));
    const leather = this.reg(gameMaterial(0x2a2222, { roughness: 0.95 }));
    const blade = this.reg(gameMaterial(0x474c58, { roughness: 0.35, metalness: 0.65, emissive: 0x3a0c08, emissiveIntensity: 0.7 }));
    const edge = this.reg(gameMaterial(0xff5a3a, { emissive: 0xd92f1a, emissiveIntensity: 1.7, roughness: 0.35 }));
    const visor = this.reg(gameMaterial(0xff3b26, { emissive: 0xff2a12, emissiveIntensity: 2.4, roughness: 0.35 }));
    const horn = this.reg(gameMaterial(0xc7bda6, { roughness: 0.8 }));

    // Slender legs: tapered cuisse, knee poleyn, greave and trimmed sabaton.
    for (const [leg, side] of [[this.legL, -1], [this.legR, 1]] as const) {
      leg.position.set(side * 0.14, 0.86, 0);
      partMesh(leg, new THREE.CylinderGeometry(0.115, 0.092, 0.42, 6), armor, 0, -0.21, 0).scale.z = 1.02;
      partMesh(leg, new THREE.IcosahedronGeometry(0.095, 0), armorEdge, 0, -0.43, 0.07).scale.set(1.05, 1.0, 0.85);
      partMesh(leg, new THREE.ConeGeometry(0.05, 0.14, 4), armorEdge, 0, -0.44, 0.16).rotation.x = 0.9;
      partMesh(leg, new THREE.ConeGeometry(0.055, 0.16, 4), armorEdge, side * 0.115, -0.3, 0.03).rotation.z = side * -0.9;
      partMesh(leg, new THREE.CylinderGeometry(0.098, 0.086, 0.34, 6), armor, 0, -0.61, 0.01).scale.z = 1.04;
      partMesh(leg, new THREE.CylinderGeometry(0.102, 0.1, 0.045, 6), armorEdge, 0, -0.47, 0.012);
      const sabaton = partMesh(leg, new THREE.CylinderGeometry(0.065, 0.082, 0.27, 6), armor, 0, -0.815, 0.05);
      sabaton.rotation.x = Math.PI / 2;
      const toeCap = partMesh(leg, new THREE.ConeGeometry(0.07, 0.14, 5), armorEdge, 0, -0.815, 0.21);
      toeCap.rotation.x = Math.PI / 2;
      const sole = partMesh(leg, new THREE.CylinderGeometry(0.078, 0.078, 0.29, 6), armorEdge, 0, -0.84, 0.05);
      sole.rotation.x = Math.PI / 2;
      sole.scale.z = 0.26;
    }

    // Torso: contoured cuirass over a trim waist with layered trim and tassets.
    this.torso.position.set(0, 0.82, 0);
    partMesh(this.torso, new THREE.CylinderGeometry(0.345, 0.255, 0.48, 6), armor, 0, 0.33, 0).scale.z = 0.8;
    partMesh(this.torso, new THREE.CylinderGeometry(0.355, 0.34, 0.12, 6), armorEdge, 0, 0.54, 0).scale.z = 0.8;
    partMesh(this.torso, new THREE.CylinderGeometry(0.21, 0.28, 0.11, 6), armor, 0, 0.625, 0).scale.z = 0.82;
    shardMesh(this.torso, 0.34, 0.045, 0.035, armorEdge, 0, 0.565, 0.266);
    shardMesh(this.torso, 0.06, 0.3, 0.04, armor, 0, 0.36, 0.242).rotation.x = -0.1;
    for (const side of [-1, 1] as const) {
      const chevron = shardMesh(this.torso, 0.2, 0.035, 0.035, armorEdge, side * 0.1, 0.34, 0.245);
      chevron.rotation.z = side * 0.62;
      chevron.rotation.x = -0.1;
      const tasset = shardMesh(this.torso, 0.165, 0.2, 0.05, armorEdge, side * 0.15, -0.02, 0.135);
      tasset.rotation.x = 0.1;
      tasset.rotation.y = side * 0.28;
      shardMesh(this.torso, 0.145, 0.035, 0.045, armor, side * 0.157, -0.115, 0.153).rotation.y = side * 0.28;
      // Shoulder clasps for the cape.
      partMesh(this.torso, new THREE.OctahedronGeometry(0.055, 0), armorEdge, side * 0.2, 0.555, -0.24).scale.z = 0.6;
    }
    partMesh(this.torso, new THREE.OctahedronGeometry(0.055, 0), visor, 0, 0.42, 0.262).scale.z = 0.5;
    const backPlate = shardMesh(this.torso, 0.36, 0.3, 0.045, armorEdge, 0, 0.36, -0.252);
    backPlate.rotation.x = 0.115;
    const kbelt = partMesh(this.torso, new THREE.CylinderGeometry(0.235, 0.245, 0.09, 6), leather, 0, 0.1, 0);
    kbelt.scale.z = 0.7;
    partMesh(this.torso, new THREE.OctahedronGeometry(0.05, 0), visor, 0, 0.1, 0.182).scale.z = 0.5;

    // Tattered cape from a shoulder bar: stepped panels widening down the back.
    const capeBar = partMesh(this.torso, new THREE.CylinderGeometry(0.035, 0.035, 0.4, 6), armorEdge, 0, 0.56, -0.245);
    capeBar.rotation.z = Math.PI / 2;
    const capeTop = partMesh(this.torso, new THREE.CylinderGeometry(0.22, 0.24, 0.3, 4), cloth, 0, 0.42, -0.275);
    capeTop.rotation.x = 0.14;
    capeTop.scale.z = 0.08;
    const capeMid = partMesh(this.torso, new THREE.CylinderGeometry(0.24, 0.29, 0.34, 4), cloth, 0, 0.12, -0.33);
    capeMid.rotation.x = 0.12;
    capeMid.scale.z = 0.07;
    const capeLow = partMesh(this.torso, new THREE.CylinderGeometry(0.29, 0.34, 0.26, 4), cloth, 0, -0.17, -0.365);
    capeLow.rotation.x = 0.1;
    capeLow.scale.z = 0.065;
    const hem = partMesh(this.torso, new THREE.CylinderGeometry(0.035, 0.035, 0.58, 6), armorEdge, 0, -0.29, -0.375);
    hem.rotation.z = Math.PI / 2;
    for (const [sx, sl] of [[-0.22, 0.26], [-0.08, 0.18], [0.08, 0.28], [0.22, 0.2]] as const) {
      const shred = partMesh(this.torso, new THREE.ConeGeometry(0.062, sl, 4), cloth, sx, -0.3 - sl * 0.32, -0.4);
      shred.rotation.x = Math.PI - 0.1;
      shred.rotation.z = sx * 0.25;
    }

    // Head: octagonal horned helm with glowing visor slit and breathing grate.
    this.head.position.set(0, 0.8, 0.03);
    partMesh(this.head, new THREE.CylinderGeometry(0.085, 0.1, 0.14, 6), armorEdge, 0, 0.0, 0);
    partMesh(this.head, new THREE.SphereGeometry(0.21, 8, 6), armor, 0, 0.17, 0.01).scale.set(0.96, 1.1, 0.98);
    shardMesh(this.head, 0.25, 0.045, 0.05, visor, 0, 0.185, 0.188);
    const brow = shardMesh(this.head, 0.31, 0.075, 0.09, armorEdge, 0, 0.255, 0.155);
    brow.rotation.x = -0.2;
    shardMesh(this.head, 0.055, 0.2, 0.065, armorEdge, 0, 0.105, 0.188);
    for (let i = -1; i <= 1; i++) {
      shardMesh(this.head, 0.03, 0.12, 0.04, armorEdge, i * 0.07, 0.07, 0.19);
    }
    for (const side of [-1, 1] as const) {
      shardMesh(this.head, 0.07, 0.18, 0.21, armor, side * 0.172, 0.085, 0.05);
      const hornMesh = partMesh(this.head, new THREE.ConeGeometry(0.07, 0.44, 6), horn, side * 0.225, 0.36, 0.0);
      hornMesh.rotation.z = side * -0.75;
      hornMesh.rotation.x = -0.1;
      shardMesh(this.head, 0.1, 0.04, 0.06, armorEdge, side * 0.085, 0.29, 0.172).rotation.z = side * 0.22;
    }
    partMesh(this.head, new THREE.ConeGeometry(0.05, 0.2, 4), armorEdge, 0, 0.4, 0.05);

    // Arms: layered pauldrons, tapered rerebrace, elbow couter, vambrace and gauntlet.
    for (const side of [-1, 1] as const) {
      const arm = side < 0 ? this.armL : this.armR;
      arm.position.set(side * 0.36, 0.5, 0);
      partMesh(arm, new THREE.IcosahedronGeometry(0.165, 0), armor, side * 0.035, 0.015, 0).scale.set(1.12, 0.82, 1.08);
      shardMesh(arm, 0.22, 0.055, 0.21, armorEdge, side * 0.06, 0.115, 0).rotation.z = side * -0.38;
      shardMesh(arm, 0.2, 0.06, 0.2, armorEdge, side * 0.075, -0.045, 0).rotation.z = side * -0.3;
      partMesh(arm, new THREE.ConeGeometry(0.06, 0.24, 4), armorEdge, side * 0.175, 0.16, 0).rotation.z = side * -0.6;
      partMesh(arm, new THREE.CylinderGeometry(0.098, 0.09, 0.28, 6), armor, 0, -0.17, 0).scale.z = 1.04;
      partMesh(arm, new THREE.IcosahedronGeometry(0.09, 0), armor, 0, -0.32, 0.012).scale.set(1.05, 0.95, 1.05);
      partMesh(arm, new THREE.ConeGeometry(0.05, 0.12, 4), armorEdge, 0, -0.33, 0.09).rotation.x = 1.3;
      partMesh(arm, new THREE.CylinderGeometry(0.094, 0.082, 0.26, 6), armorEdge, 0, -0.47, 0.03).scale.z = 1.05;
      partMesh(arm, new THREE.CylinderGeometry(0.09, 0.084, 0.045, 6), armor, 0, -0.585, 0.045);
      partMesh(arm, new THREE.IcosahedronGeometry(0.07, 0), armor, 0, -0.655, 0.065);
    }

    // Greatsword with a red-hot edge and tapered blade.
    this.club.position.set(0, -0.655, 0.085);
    partMesh(this.club, new THREE.CylinderGeometry(0.036, 0.042, 0.3, 6), leather, 0, 0.04, 0);
    partMesh(this.club, new THREE.OctahedronGeometry(0.055, 0), armorEdge, 0, -0.12, 0);
    shardMesh(this.club, 0.26, 0.06, 0.085, armorEdge, 0, 0.2, 0);
    for (const side of [-1, 1] as const) {
      shardMesh(this.club, 0.13, 0.05, 0.07, armorEdge, side * 0.17, 0.215, 0).rotation.z = side * 0.4;
    }
    const mainBlade = partMesh(this.club, new THREE.CylinderGeometry(0.075, 0.092, 1.1, 4), blade, 0, 0.76, 0);
    mainBlade.rotation.y = Math.PI / 4;
    mainBlade.scale.z = 0.3;
    const tip = partMesh(this.club, new THREE.ConeGeometry(0.075, 0.3, 4), blade, 0, 1.46, 0);
    tip.rotation.y = Math.PI / 4;
    tip.scale.z = 0.3;
    shardMesh(this.club, 0.026, 1.04, 0.03, edge, 0, 0.76, 0.026);
    shardMesh(this.club, 0.016, 0.94, 0.04, edge, 0, 0.74, 0);
    const tipGlow = partMesh(this.club, new THREE.ConeGeometry(0.05, 0.24, 4), edge, 0, 1.44, 0.02);
    tipGlow.rotation.y = Math.PI / 4;
    tipGlow.scale.z = 0.35;
  }

  private regShadow(mesh: THREE.Mesh): THREE.Mesh {
    mesh.castShadow = true;
    return mesh;
  }

  private resetRig(): void {
    this.rig.position.set(0, 0, 0);
    this.rig.rotation.set(0, 0, 0);
    this.torso.rotation.set(this.bodyStyle === 'humanoid' ? 0.15 : 0, 0, 0);
    this.head.rotation.set(0, 0, 0);
    this.armL.rotation.set(this.bodyStyle === 'humanoid' ? 0.1 : 0, 0, this.bodyStyle === 'humanoid' ? -0.16 : 0);
    this.armR.rotation.set(this.bodyStyle === 'humanoid' ? -0.4 : 0, 0, this.bodyStyle === 'humanoid' ? 0.16 : 0);
    this.club.rotation.set(this.bodyStyle === 'humanoid' ? 1.0 : 0, 0, 0);
    this.legL.rotation.set(0, 0, 0);
    this.legR.rotation.set(0, 0, 0);
  }

  private setFlash(on: boolean): void {
    if (this.flashOn === on) return;
    this.flashOn = on;
    for (const entry of this.flashMats) {
      if (on) {
        entry.material.emissive.setHex(0xffffff);
        entry.material.emissiveIntensity = 2.3;
      } else if (this.windupActive) {
        // Keep the amber tell readable if a hit flash ends mid wind-up.
        entry.material.emissive.setHex(0xffb347);
        entry.material.emissiveIntensity = Math.max(entry.intensity, 0.42);
      } else {
        entry.material.emissive.setHex(entry.emissive);
        entry.material.emissiveIntensity = entry.intensity;
      }
    }
  }

  /** Displays the 0.5s wind-up glow and ground ring before a strike lands. */
  private setWindupGlow(amount: number): void {
    if (amount <= 0) {
      if (this.windupActive) {
        this.windupActive = false;
        for (const entry of this.flashMats) {
          entry.material.emissive.setHex(entry.emissive);
          entry.material.emissiveIntensity = entry.intensity;
        }
      }
      this.warnRing.visible = false;
      return;
    }
    this.windupActive = true;
    if (this.flashClock <= 0) {
      for (const entry of this.flashMats) {
        entry.material.emissive.setHex(0xffb347);
        entry.material.emissiveIntensity = Math.max(entry.intensity, 0.12 + amount * 0.52);
      }
    }
    this.warnRing.visible = true;
    const s = 0.72 + amount * 0.46;
    this.warnRing.scale.set(s, 1, s);
    (this.warnRing.material as THREE.MeshBasicMaterial).opacity = 0.16 + amount * 0.34;
  }

  /** Perfect parry stagger: interrupts the wind-up and holds the enemy briefly. */
  stagger(seconds = 1.1): void {
    if (!this.alive) return;
    this.state = 'hit';
    this.hitTimer = Math.max(this.hitTimer, seconds);
    this.attackClock = 0;
    this.attackHitDone = true;
    this.attackCooldown = Math.max(this.attackCooldown, 0.8);
    this.setWindupGlow(0);
  }

  /** Returns true when this hit defeats the enemy. Standard hits apply zero
   *  knockback; pass pushback > 0 only for Perfect Parry / 2x crit counters. */
  takeHit(damage: number, dirX: number, dirZ: number, pushback = 0): boolean {
    if (!this.alive) return false;
    this.hp = Math.max(0, this.hp - damage);
    // Damage only flashes and splats: never reset wind-up or attack cooldown.
    this.flashClock = 0.15;
    this.recentHitTimer = 5;
    this.setFlash(true);
    if (pushback > 0) {
      const dirLength = Math.hypot(dirX, dirZ) || 1;
      // The knockback impulse decays exponentially; ~10x the target distance
      // lands the enemy the requested 0.6 units away, stopped by colliders.
      const force = Math.min(8, pushback * 10);
      this.knockback.set((dirX / dirLength) * force, (dirZ / dirLength) * force);
    } else {
      this.knockback.set(0, 0);
    }

    if (this.hp <= 0) {
      this.alive = false;
      this.state = 'dead';
      this.deathClock = 0;
      this.respawnClock = this.respawnTime;
      this.attackCooldown = 0.8;
      this.engaged = false;
      this.returning = false;
      this.targeted = false;
      this.moveBlend = 0;
      this.overheadSprite.visible = false;
      this.setWindupGlow(0);
      return true;
    }

    return false;
  }

  /** Applies Normal/Heroic scaling and resets the enemy for a fresh run. */
  setDifficulty(hpMult: number, damageMult = 1): void {
    this.maxHp = Math.max(1, Math.round(this.baseMaxHp * hpMult));
    this.damage = Math.max(1, Math.round(this.baseDamage * damageMult));
    this.reset();
  }

  reset(): void {
    this.respawn();
  }

  private respawn(): void {
    this.alive = true;
    this.hp = this.maxHp;
    this.state = 'idle';
    this.deathClock = 0;
    this.respawnClock = 0;
    this.hitTimer = 0;
    this.flashClock = 0;
    this.engaged = false;
    this.attackCooldown = 0.9;
    this.patrolIndex = 0;
    this.idleTimer = 1.1;
    this.moveBlend = 0;
    this.engaged = false;
    this.returning = false;
    this.blockedTimer = 0;
    this.returnStuck = 0;
    this.recentHitTimer = 0;
    this.actualSpeed = 0;
    this.overheadKey = '';
    this.overheadSprite.visible = false;
    this.knockback.set(0, 0);
    this.root.visible = true;
    this.simX = this.prevSimX = this.home.x;
    this.simZ = this.prevSimZ = this.home.z;
    this.root.position.set(this.home.x, 0, this.home.z);
    this.facing = 0;
    this.renderYaw = 0;
    this.root.rotation.y = 0;
    this.attackHitDone = false;
    this.setWindupGlow(0);
    this.setFlash(false);
    this.resetRig();
    if (this.gltf) {
      this.gltf.active = true;
      this.gltfAttackClock = -1;
      this.gltf.play('idle', { fade: 0, restart: true });
    }
  }

  private resolveSim(resolve?: ResolveCircle): void {
    if (!resolve) return;
    this.simPoint.set(this.simX, 0, this.simZ);
    resolve(this.simPoint, this.bodyRadius);
    this.simX = this.simPoint.x;
    this.simZ = this.simPoint.z;
  }

  private integrateKnockback(step: number, resolve?: ResolveCircle): void {
    if (this.knockback.lengthSq() < 0.01) return;
    this.simX += this.knockback.x * step;
    this.simZ += this.knockback.y * step;
    this.knockback.multiplyScalar(Math.exp(-10 * step));
    this.resolveSim(resolve);
    if (this.alive) {
      const margin = this.zoneRadius - 2.2;
      const dx = this.simX - this.zoneCenter.x;
      const dz = this.simZ - this.zoneCenter.z;
      const d = Math.hypot(dx, dz);
      if (d > margin) {
        const k = margin / d;
        this.simX = this.zoneCenter.x + dx * k;
        this.simZ = this.zoneCenter.z + dz * k;
      }
    }
  }

  private startAttack(playerX: number, playerZ: number): void {
    const dx = playerX - this.simX;
    const dz = playerZ - this.simZ;
    this.facing = Math.atan2(dx, dz);
    this.state = 'attack';
    this.attackClock = 0;
    this.attackHitDone = false;
    this.moveBlend = 0;
  }

  private moveToward(
    targetX: number,
    targetZ: number,
    speed: number,
    step: number,
    resolve?: ResolveCircle,
  ): number {
    const dx = targetX - this.simX;
    const dz = targetZ - this.simZ;
    const distance = Math.hypot(dx, dz);
    if (distance < 0.001) return 0;
    const move = Math.min(distance, speed * step);
    this.simX += (dx / distance) * move;
    this.simZ += (dz / distance) * move;
    this.facing = dampAngle(this.facing, Math.atan2(dx, dz), 11, step);
    this.resolveSim(resolve);
    this.moveBlend = Math.min(1, this.moveBlend + step * 8);
    return distance;
  }

  /** Pauses AI and animation when the enemy is far from the local hero. */
  sleep(): void {
    if (this.root.visible) this.root.visible = false;
    if (this.gltf) this.gltf.active = false;
  }

  /** Wakes an enemy that re-enters the active radius. */
  wake(): void {
    if (!this.alive && this.deathClock > 0.6) return;
    if (!this.root.visible) this.root.visible = true;
    if (this.gltf) this.gltf.active = true;
  }

  /** Fixed 10Hz simulation step: aggro, pathing, attacks, stun and respawn. */
  simulationTick(
    step: number,
    playerPosition: THREE.Vector3,
    playerAlive: boolean,
    onStrike: (enemy: Enemy) => void,
    resolve?: ResolveCircle,
    hasLineOfSight?: (ax: number, az: number, bx: number, bz: number) => boolean,
  ): void {
    this.prevSimX = this.simX;
    this.prevSimZ = this.simZ;
    const startX = this.simX;
    const startZ = this.simZ;
    if (this.recentHitTimer > 0) this.recentHitTimer = Math.max(0, this.recentHitTimer - step);

    if (!this.alive) {
      this.deathClock += step;
      this.respawnClock -= step;
      this.integrateKnockback(step, resolve);
      this.actualSpeed = 0;
      if (this.respawnClock <= 0) this.respawn();
      return;
    }

    if (this.hitTimer > 0) {
      this.hitTimer = Math.max(0, this.hitTimer - step);
      this.integrateKnockback(step, resolve);
      this.moveBlend = 0;
      this.actualSpeed = 0;
      this.setWindupGlow(0);
      if (this.hitTimer <= 0) {
        this.state = 'idle';
        this.idleTimer = 0.3;
      }
      return;
    }

    this.integrateKnockback(step, resolve);
    if (this.attackCooldown > 0) this.attackCooldown -= step;

    const px = playerPosition.x;
    const pz = playerPosition.z;
    const dx = px - this.simX;
    const dz = pz - this.simZ;
    const distance = Math.hypot(dx, dz);
    const homeDistance = Math.hypot(this.simX - this.home.x, this.simZ - this.home.z);
    const canSeePlayer = !hasLineOfSight || hasLineOfSight(this.simX, this.simZ, px, pz);

    if (this.state === 'attack') {
      this.attackClock += step;
      if (!this.attackHitDone) {
        if (this.attackClock < ATTACK_HIT_TIME) {
          this.setWindupGlow(clamp(this.attackClock / ATTACK_HIT_TIME, 0, 1));
        } else {
          this.setWindupGlow(0);
          this.attackHitDone = true;
          if (playerAlive && distance < this.reach && canSeePlayer) onStrike(this);
        }
      }
      if (this.attackClock >= ATTACK_DURATION) {
        this.setWindupGlow(0);
        // 1.8s-2.2s rhythm between enemy swings leaves room to block, parry or dodge.
        this.attackCooldown = 1.8 + (this.index % 5) * 0.1;
        this.state = this.engaged ? 'chase' : 'idle';
        this.idleTimer = 0.5;
      }
    } else if (this.returning) {
      // Smoothly walk back to the spawn point and regenerate HP.
      this.engaged = false;
      this.hp = Math.min(this.maxHp, this.hp + this.maxHp * 0.14 * step);
      if (homeDistance < 0.55) {
        this.simX = this.home.x;
        this.simZ = this.home.z;
        this.resolveSim(resolve);
        this.returning = false;
        this.returnStuck = 0;
        this.state = 'idle';
        this.idleTimer = 1.2;
        this.moveBlend = 0;
      } else {
        this.state = 'walk';
        this.steerMove(this.home.x, this.home.z, this.moveSpeed * 1.15, step, resolve);
        const movedThisStep = Math.hypot(this.simX - startX, this.simZ - startZ);
        if (movedThisStep < this.moveSpeed * step * 0.3) {
          this.returnStuck += step;
          if (this.returnStuck > 0.9) {
            // Uncrossable river/fence: snap back to the spawn side cleanly.
            this.simX = this.home.x;
            this.simZ = this.home.z;
            this.resolveSim(resolve);
            this.returning = false;
            this.returnStuck = 0;
            this.blockedTimer = 0;
            this.state = 'idle';
            this.moveBlend = 0;
          }
        } else {
          this.returnStuck = 0;
        }
      }
    } else {
      if (this.state !== 'idle' || this.warnRing.visible) this.setWindupGlow(0);
      if (playerAlive && distance < 6.4 && homeDistance < LEASH_RADIUS && canSeePlayer) this.engaged = true;
      if (!playerAlive || distance > 10.5 || (this.engaged && !canSeePlayer)) {
        if (this.engaged) {
          this.engaged = false;
          this.returning = homeDistance > 2.5;
        }
      }
      if (this.engaged && homeDistance >= LEASH_RADIUS) {
        this.engaged = false;
        this.returning = true;
        this.blockedTimer = 0;
      }

      if (this.engaged) {
        if (distance > 1.75) {
          this.state = 'chase';
          const before = Math.hypot(px - this.simX, pz - this.simZ);
          const after = this.steerMove(px, pz, this.moveSpeed, step, resolve);
          if (after >= before - 0.002) {
            // Blocked by a river/fence for more than 1.5s: disengage and leash home.
            if (this.blockedTimer > 1.5) {
              this.engaged = false;
              this.returning = homeDistance > 1.2;
              this.blockedTimer = 0;
              this.state = this.returning ? 'walk' : 'idle';
              this.idleTimer = 0.8;
            }
          }
        } else {
          this.state = 'idle';
          this.moveBlend = Math.max(0, this.moveBlend - step * 8);
          this.facing = dampAngle(this.facing, Math.atan2(dx, dz), 10, step);
          if (this.attackCooldown <= 0 && playerAlive) this.startAttack(px, pz);
        }
      } else {
        // Slowly regenerate HP while safely out of combat.
        this.hp = Math.min(this.maxHp, this.hp + this.maxHp * 0.05 * step);
        if (this.idleTimer > 0) {
          if (this.state !== 'idle') this.state = 'idle';
          this.idleTimer -= step;
          this.moveBlend = Math.max(0, this.moveBlend - step * 8);
          const homeYaw = Math.atan2(this.home.x - this.simX, this.home.z - this.simZ);
          this.facing = dampAngle(this.facing, homeYaw, 2.5, step);
        } else {
          const points = this.patrols.length > 0 ? this.patrols : [this.home];
          const point = points[this.patrolIndex % points.length];
          // If the waypoint itself (or its look-ahead path) is water/solid, pause and pick another.
          if (this.isBlockedAt(point.x, point.z, resolve)) {
            this.patrolIndex = (this.patrolIndex + 1) % points.length;
            this.idleTimer = 1.5 + ((Math.sin(this.index * 12.9898 + this.patrolIndex * 78.233) + 1) * 0.5) * 1.5;
            this.state = 'idle';
          } else {
            this.state = 'walk';
            const remaining = this.steerMove(point.x, point.z, PATROL_SPEED, step, resolve);
            if (remaining < 0.24) {
              this.patrolIndex = (this.patrolIndex + 1) % points.length;
              this.idleTimer = 1.2 + ((Math.sin(this.index * 12.9898 + this.patrolIndex * 78.233) + 1) * 0.5) * 1.5;
              this.state = 'idle';
            } else if (this.blockedTimer > 0.35) {
              // Look-ahead hit an obstacle during wander: pause in Idle and choose a new waypoint.
              this.patrolIndex = (this.patrolIndex + 1) % points.length;
              this.idleTimer = 1.5 + ((Math.sin(this.index * 12.9898 + this.patrolIndex * 78.233) + 1) * 0.5) * 1.5;
              this.blockedTimer = 0;
              this.state = 'idle';
              this.moveBlend = 0;
            }
          }
        }
      }
    }
    // Gentle dry-land pushback: no enemy lingers at the waterline or in a river.
    if (this.alive && Math.abs(this.home.x) < 180 && Math.abs(this.home.z) < 180) {
      const waterGap = distanceToWater(this.simX, this.simZ);
      if (!isOnBridge(this.simX, this.simZ, 0.2) && waterGap < 4.5) {
        const hx = this.home.x - this.simX;
        const hz = this.home.z - this.simZ;
        const hlen = Math.hypot(hx, hz);
        let dirX: number;
        let dirZ: number;
        if (hlen > 0.05) {
          dirX = hx / hlen;
          dirZ = hz / hlen;
        } else {
          const eps = 0.7;
          dirX = distanceToWater(this.simX + eps, this.simZ) - distanceToWater(this.simX - eps, this.simZ);
          dirZ = distanceToWater(this.simX, this.simZ + eps) - distanceToWater(this.simX, this.simZ - eps);
          const dl = Math.hypot(dirX, dirZ) || 1;
          dirX /= dl;
          dirZ /= dl;
        }
        const push = Math.min(2.4 * step, 4.6 - Math.max(0, waterGap));
        if (push > 0) {
          this.simX += dirX * push;
          this.simZ += dirZ * push;
          this.resolveSim(resolve);
        }
      }
    }
    // Actual displacement speed keeps the animation mixer honest (Idle when stationary).
    this.actualSpeed = step > 1e-5 ? Math.hypot(this.simX - startX, this.simZ - startZ) / step : 0;
  }

  /** Per-frame rendering: smooth position interpolation plus walk/idle/attack.
   *  Other gameplay systems read the render position, which stays within one
   *  100ms step of the authoritative simulation position. */
  updateVisual(dt: number, alpha: number): void {
    // Clamped frame delta keeps motion stable at 144 FPS and during hitches.
    const step = Math.min(Math.max(dt, 0), 0.05);
    this.animTime += step;
    if (this.flashClock > 0) {
      this.flashClock -= step;
      if (this.flashClock <= 0) this.setFlash(false);
    }
    // Facing eases toward the simulation facing using shortest-angle lerp.
    const turn = Math.min(1, step * 8);
    const yawDelta = Math.atan2(Math.sin(this.facing - this.renderYaw), Math.cos(this.facing - this.renderYaw));
    this.renderYaw += yawDelta * turn;
    // Smooth frame-rate-independent lerp toward the authoritative position.
    // Snap only on deliberate respawn/teleport jumps.
    const x = this.prevSimX + (this.simX - this.prevSimX) * alpha;
    const z = this.prevSimZ + (this.simZ - this.prevSimZ) * alpha;
    const px = this.root.position.x;
    const pz = this.root.position.z;
    if (Math.hypot(x - px, z - pz) > 7) {
      this.root.position.set(x, 0, z);
    } else {
      const k = Math.min(1, 18 * step);
      this.root.position.x = px + (x - px) * k;
      this.root.position.z = pz + (z - pz) * k;
      this.root.position.y = 0;
    }
    this.root.rotation.y = this.renderYaw;
    this.updateOverhead();
    if (this.gltf) {
      this.updateGltfVisual();
      return;
    }
    if (!this.alive) {
      if (this.deathClock > 0.6) this.root.visible = false;
      this.animateDead();
      return;
    }
    if (this.hitTimer > 0) {
      this.animateHit();
      return;
    }
    if (this.state === 'attack') this.animateAttack();
    else if ((this.state === 'walk' || this.state === 'chase') && this.actualSpeed >= 0.15) this.animateWalk(step);
    else this.animateIdle();
  }

  /** Drives the GLB mixer states: Idle / Walk (patrol) / Run (chase) / Attack / Hit / Die. */
  private updateGltfVisual(): void {
    const actor = this.gltf;
    if (!actor) return;
    if (!this.alive) {
      if (this.deathClock > 0.6) {
        this.root.visible = false;
        actor.active = false;
      }
      actor.play('die', { fade: 0.14 });
      return;
    }
    if (this.hitTimer > 0) {
      actor.play('hit', { fade: 0.1 });
      return;
    }
    if (this.state === 'attack') {
      const restart = actor.state !== 'attack' || this.attackClock < this.gltfAttackClock;
      actor.play('attack', { fade: 0.1, restart });
      this.gltfAttackClock = this.attackClock;
      return;
    }
    const moving = this.actualSpeed >= 0.15;
    if (this.state === 'chase' && moving) {
      // Aggro chase: brisk Run cycle at 1.0x.
      if (!actor.play('run', { fade: ANIM_CROSSFADE, timeScale: RUN_TIME_SCALE })) {
        actor.play('walk', { fade: ANIM_CROSSFADE, timeScale: WALK_TIME_SCALE });
      }
    } else if (this.state === 'walk' && moving) {
      // Patrol / return: calm Walk cycle at 0.78x, never Run at strolling speed.
      if (!actor.play('walk', { fade: ANIM_CROSSFADE, timeScale: WALK_TIME_SCALE })) {
        actor.play('run', { fade: ANIM_CROSSFADE, timeScale: WALK_TIME_SCALE });
      }
    } else {
      // Stationary (blocked/turning/idling) always plays Idle so enemies
      // never treadmill-run or walk in place against water, walls or fences.
      actor.play('idle', { fade: ANIM_CROSSFADE });
    }
  }

  private animateWalk(step: number): void {
    this.walkPhase += step * (this.bodyStyle === 'spider' ? 10.5 : 7.8);
    const sp = Math.sin(this.walkPhase);
    const amp = this.moveBlend;
    this.rig.position.set(0, Math.abs(sp) * (this.bodyStyle === 'humanoid' ? 0.045 : 0.025) * amp, 0);
    this.rig.rotation.set(0, 0, 0);
    if (this.bodyStyle === 'humanoid') {
      this.torso.rotation.set(0.15 + 0.05 * amp, sp * 0.1 * amp, sp * 0.03 * amp);
      this.head.rotation.set(-0.06, -sp * 0.07 * amp, 0);
      this.legL.rotation.set(-sp * 0.66 * amp, 0, 0);
      this.legR.rotation.set(sp * 0.66 * amp, 0, 0);
      this.armL.rotation.set(0.1 + sp * 0.45 * amp, 0, -0.16 - 0.06 * amp);
      this.armR.rotation.set(-0.4 - sp * 0.22 * amp, 0, 0.16 + 0.06 * amp);
      this.club.rotation.set(1.0 + sp * 0.06 * amp, 0, -0.08);
    } else {
      for (const leg of this.extraLegs) {
        leg.group.rotation.x = leg.baseX + Math.sin(this.walkPhase + leg.phase) * 0.34 * amp;
        leg.group.rotation.z = leg.baseZ + Math.sin(this.walkPhase + leg.phase + 0.9) * 0.1 * amp;
      }
      this.torso.rotation.x = Math.sin(this.walkPhase * 2) * 0.025 * amp;
      this.armR.rotation.x = Math.sin(this.walkPhase) * 0.16 * amp;
      this.armL.rotation.x = -Math.sin(this.walkPhase) * 0.16 * amp;
    }
  }

  private animateIdle(): void {
    const t = this.animTime;
    const amp = this.moveBlend;
    const bob = Math.sin(t * 2.0 + this.index) * 0.015;
    this.rig.position.set(0, bob, 0);
    this.rig.rotation.set(0, 0, 0);
    if (this.bodyStyle === 'humanoid') {
      this.torso.rotation.set(0.15 + Math.sin(t * 2.0 + 0.8) * 0.024 * (1 - amp), 0, 0);
      this.head.rotation.set(-0.06, Math.sin(t * 0.55 + this.index) * 0.26 * (1 - amp), 0);
      this.legL.rotation.set(0, 0, 0);
      this.legR.rotation.set(0, 0, 0);
      this.armL.rotation.set(0.1 + Math.sin(t * 2.0 + 1.4) * 0.05, 0, -0.16);
      this.armR.rotation.set(-0.4 + Math.sin(t * 2.0 + 2.0) * 0.06, 0, 0.16);
      this.club.rotation.set(1.0 + Math.sin(t * 1.5) * 0.07, 0, -0.08 + Math.sin(t * 1.2) * 0.04);
    } else {
      for (const leg of this.extraLegs) {
        leg.group.rotation.x = leg.baseX + Math.sin(t * 1.7 + leg.phase) * 0.04;
        leg.group.rotation.z = leg.baseZ;
      }
      this.torso.rotation.x = Math.sin(t * 1.6 + this.index) * 0.03;
      this.armR.rotation.x = Math.sin(t * 1.4) * 0.05;
      this.armL.rotation.x = -Math.sin(t * 1.4) * 0.05;
    }
  }

  private animateAttack(): void {
    const t = clamp(this.attackClock / ATTACK_DURATION, 0, 1);
    const hitFrac = ATTACK_HIT_TIME / ATTACK_DURATION;
    const wind = easeOutCubic(clamp(t / (hitFrac * 0.94), 0, 1));
    const strike = easeInCubic(clamp((t - hitFrac * 0.92) / 0.11, 0, 1));
    const recover = easeInOutCubic(clamp((t - hitFrac - 0.06) / (1 - hitFrac - 0.06), 0, 1));
    const raised = wind * (1 - strike) * (1 - recover);
    const hit = strike * (1 - recover);
    this.rig.position.set(0, -0.03 * raised, 0.04 * hit);
    this.rig.rotation.set(this.bodyStyle === 'humanoid' ? 0.1 * raised : 0.04 * raised + 0.1 * hit, 0, 0);
    this.torso.rotation.set(0.15 - 0.18 * raised + 0.34 * hit, 0.2 * raised - 0.18 * hit, 0);
    this.armR.rotation.set(lerp(-0.4, -2.2, raised) + 2.8 * hit, 0.5 * raised - 0.6 * hit, 0.16 + 0.2 * raised);
    this.armL.rotation.set(0.1 - 0.6 * raised + 0.3 * hit, 0, -0.16 - 0.3 * raised);
    if (this.bodyStyle === 'humanoid') {
      this.club.rotation.set(lerp(1.0, 2.0, raised) - 2.7 * hit, 0, -0.08);
      this.legL.rotation.set(-0.24 * raised, 0, 0);
      this.legR.rotation.set(0.22 * raised, 0, 0);
      this.head.rotation.set(-0.06 - 0.12 * raised + 0.16 * hit, 0, 0);
    } else {
      this.head.rotation.set(0.16 * hit, 0, 0);
    }
  }

  private animateHit(): void {
    const progress = clamp(this.hitTimer > 0 ? 1 - this.hitTimer / HIT_STUN : 1, 0, 1);
    const bump = Math.sin(progress * Math.PI);
    this.rig.position.set(0, 0.02 * bump, -0.06 * bump);
    this.rig.rotation.set(-0.1 * bump, 0, 0.035 * bump);
    this.torso.rotation.set(0.15 - 0.25 * bump, 0.1 * bump, 0);
    this.head.rotation.set(-0.2 * bump, -0.14 * bump, 0.08 * bump);
    this.armR.rotation.set(-0.4 + 0.5 * bump, 0, 0.16 + 0.3 * bump);
    this.armL.rotation.set(0.1 - 0.6 * bump, 0, -0.16 - 0.3 * bump);
    this.club.rotation.set(1.0 + 0.25 * bump, 0, -0.08);
  }

  private animateDead(): void {
    const t = easeOutCubic(clamp(this.deathClock / 0.6, 0, 1));
    this.rig.rotation.x = 1.3 * t;
    this.rig.rotation.z = 0.08 * t;
    this.rig.position.set(0, 0.05 * t, 0.16 * t);
    this.armL.rotation.x = 0.1 - 0.5 * t;
    this.armR.rotation.x = -0.4 + 0.4 * t;
  }
}
