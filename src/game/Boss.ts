import * as THREE from 'three';
import type { BossDef, BossModel } from './config';
import { gameMaterial } from './Character';
import { GltfActor, getSharedRigClips, hasGltf, type GltfClipState, type GltfKey } from '../engine/GltfLibrary';
import { bakeRigidGroups } from '../engine/RigBaker';
import { clamp, dampAngle, easeInCubic, easeInOutCubic, easeOutCubic, lerp, TAU } from './math';
import type { BossAnimState, BossAttackShape, BossHitEvent, BossNetState } from './progression';
import { attackDefById, BOSS_ATTACKS, type BossAttackDef } from './bossAttacks';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { CONTACT_SHADOW_Y } from '../world/groundLayers';

type ResolveCircle = (position: THREE.Vector3, radius: number) => void;

const HIT_STUN = 0.22;
const BOSS_RADIUS = 0.95;

/** Adds a low-poly boss part without the generic prop geometry clamp, so deliberate facets survive. */
function bossPart(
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

interface FlashEntry {
  material: THREE.MeshLambertMaterial;
  emissive: number;
  intensity: number;
}

interface WingRig {
  group: THREE.Group;
  baseZ: number;
  baseY: number;
  side: number;
}

interface BossGltfSpec {
  keys: GltfKey[];
  baseHeight: number;
  tint?: number;
  tintStrength?: number;
  yaw?: number;
  hideBuiltIn?: 'none' | 'handItems' | 'all';
  clips?: Partial<Record<GltfClipState, string[]>>;
}

/** Exact visual scale multipliers for the ten bosses. */
const BOSS_SCALES: Record<BossModel, number> = {
  mossGiant: 2.4,
  stoneGolem: 2.3,
  goblinWarlord: 1.65,
  swampLich: 1.7,
  emberDragon: 1.43,
  chaosTitan: 1.85,
  arcWarden: 2.2,
  overlordPrime: 2.8,
  prototypeHarvester: 2.4,
  rogueTurretCore: 2.2,
};

/**
 * Rigged GLB bases for the humanoid bosses. Cute Ghost sheets, the floating
 * Flying/Dragon head and Blob-style models are deliberately never used here.
 */
const BOSS_GLTF_MODELS: Partial<Record<BossModel, BossGltfSpec>> = {
  mossGiant: { keys: ['char.barbarian'], baseHeight: 1.85, tint: 0x3b5e36, tintStrength: 0.58, hideBuiltIn: 'handItems' },
  stoneGolem: { keys: ['monster.goleling'], baseHeight: 1.85, tint: 0x6b747d, tintStrength: 0.5 },
  // KayKit Rig_Medium Warlord: full armor/helm hides the built-in head and hair.
  goblinWarlord: {
    keys: ['char.barbarian', 'char.skeleton'],
    baseHeight: 1.85,
    tint: 0x4d6126,
    tintStrength: 0.86,
    hideBuiltIn: 'all',
    clips: { attack: ['2H_Melee_Attack_Chop', '1H_Melee_Attack_Chop', 'Attack'] },
  },
  swampLich: { keys: ['char.skeletonMage' as GltfKey, 'char.skeleton'], baseHeight: 1.85, tint: 0x607565, tintStrength: 0.3, hideBuiltIn: 'handItems' },
  chaosTitan: { keys: ['char.knight'], baseHeight: 1.85, tint: 0x241c38, tintStrength: 0.62, hideBuiltIn: 'handItems' },
};

interface TelegraphSpec {
  id: string;
  shape: BossAttackShape;
  x: number;
  z: number;
  yaw: number;
  radius: number;
  inner: number;
  length: number;
  halfAngle: number;
  width: number;
  spread: number;
  count: number;
  parryable: boolean;
  projectile: boolean;
  step: number;
}

const emptyHit = (x: number, z: number): BossHitEvent => ({
  shape: 'circle',
  x,
  z,
  yaw: 0,
  radius: 0,
  inner: 0,
  length: 0,
  halfAngle: 0,
  width: 0,
  spread: 0,
  count: 1,
  damage: 0,
  parryable: false,
  projectile: false,
  seq: 0,
});

/**
 * Region bosses. Each definition gets a distinct low-poly rig, its own
 * telegraphed ground AoE and a unique trophy. The host runs the AI; clients
 * replay synced snapshots.
 */
export class Boss {
  readonly def: BossDef;
  readonly root = new THREE.Group();
  readonly rig = new THREE.Group();
  readonly torso = new THREE.Group();
  readonly head = new THREE.Group();
  readonly armL = new THREE.Group();
  readonly armR = new THREE.Group();
  readonly legL = new THREE.Group();
  readonly legR = new THREE.Group();
  readonly club = new THREE.Group();

  readonly home: { x: number; z: number };
  readonly arena: { x: number; z: number; radius: number };
  readonly bodyRadius: number;

  private readonly baseMaxHp: number;
  maxHp: number;
  hp: number;
  alive = true;
  state: BossAnimState = 'idle';
  facing = 0;

  slamSeq = 0;
  defeatedSeq = 0;
  staggerSeq = 0;
  telegraph = false;
  slamX: number;
  slamZ: number;

  private staggerTimer = 0;
  private slamClock = 0;
  private slamHitDone = false;
  private attackCooldown = 0;
  private hitTimer = 0;
  private hitVisualClock = 0;
  private visualSlamClock = 0;
  private prevState: BossAnimState = 'idle';
  private flashClock = 0;
  private deathClock = 0;
  private moveBlend = 0;
  private renderYaw = 0;
  private walkPhase = 0;
  private wingPhase = 0;
  private animTime = 0;
  private knockback = new THREE.Vector2();
  private simX = 0;
  private simZ = 0;
  private prevSimX = 0;
  private prevSimZ = 0;
  private readonly simPoint = new THREE.Vector3();

  private torsoY = 0.6;
  private restTorsoX = 0.16;
  private restHeadX = -0.08;
  private restArmLX = 0.12;
  private restArmLZ = -0.18;
  private restArmRX = -0.42;
  private restArmRZ = 0.18;
  private restClubX = 1.0;
  private restLegZ = 0.05;
  private hover = 0;
  private wings: WingRig[] = [];
  private flashMats: FlashEntry[] = [];
  private flashOn = false;
  private gltf?: GltfActor;
  private gltfState: 'idle' | 'run' | 'attack' | 'hit' | 'die' = 'idle';

  private readonly telegraphGroup = new THREE.Group();
  private readonly telegraphFillMat: THREE.MeshBasicMaterial;
  private readonly telegraphEdgeMat: THREE.MeshBasicMaterial;
  private telegraphKey = '';

  private readonly attackDefs: BossAttackDef[];
  private attackIndex = 0;
  private currentAttack: BossAttackDef | null = null;
  private castClock = 0;
  private castHitDone = false;
  private castStep = 0;
  private castX = 0;
  private castZ = 0;
  private castYaw = 0;
  private lastHit: BossHitEvent;

  private blinkSeq = 0;
  private blinkCooldown = 0;
  private lungeTimer = 0;
  private lungeCooldown = 0;
  private lungeDirX = 0;
  private lungeDirZ = 0;
  private lungeSpeed = 0;
  private lungeAngle = 0;
  private burstTimer = 0;
  private burstCooldown = 0;

  private animWindup = 0.5;
  private animTotal = 1.0;
  private remoteCastClock = 0;
  private remoteAttackKey = '';

  private remote: BossNetState | null = null;
  private auraMat: THREE.MeshBasicMaterial | null = null;

  constructor(def: BossDef) {
    this.def = def;
    this.home = { x: def.x, z: def.z };
    this.arena = { x: def.x, z: def.z, radius: def.arenaRadius };
    this.bodyRadius = def.model === 'overlordPrime' ? 1.38 : def.model === 'arcWarden' ? 1.08 : def.model === 'prototypeHarvester' ? 1.2 : def.model === 'rogueTurretCore' ? 1.12 : def.model === 'emberDragon' || def.model === 'chaosTitan' ? 1.25 : def.model === 'swampLich' ? 0.82 : BOSS_RADIUS;
    this.baseMaxHp = def.maxHp;
    this.maxHp = def.maxHp;
    this.hp = def.maxHp;
    this.slamX = def.x;
    this.slamZ = def.z;

    this.root.name = `Boss-${def.id}`;
    this.simX = this.prevSimX = this.home.x;
    this.simZ = this.prevSimZ = this.home.z;
    this.root.position.set(this.home.x, 0, this.home.z);
    this.root.add(this.rig);
    this.rig.add(this.legL, this.legR, this.torso);
    this.torso.add(this.head, this.armL, this.armR);
    this.armR.add(this.club);
    this.rig.scale.setScalar(BOSS_SCALES[def.model] ?? def.scale);

    this.attackDefs = BOSS_ATTACKS[def.id] ?? [];
    this.lastHit = emptyHit(def.x, def.z);
    this.telegraphGroup.name = 'BossTelegraph';
    this.root.add(this.telegraphGroup);
    this.telegraphFillMat = new THREE.MeshBasicMaterial({
      color: 0xffb43a,
      transparent: true,
      opacity: 0.2,
      depthWrite: false,
      toneMapped: false,
      fog: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -10,
    });
    this.telegraphEdgeMat = new THREE.MeshBasicMaterial({
      color: 0xffe9a8,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      toneMapped: false,
      fog: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -11,
    });

    this.buildModel();
    this.resetRig();
    // Bake every rigid limb/body group into one vertex-coloured mesh and flash
    // the single skin material on hits.
    const skinMat = bakeRigidGroups(this.root);
    // Ground every procedural boss exactly on the arena floor (box.min.y = 0).
    this.root.updateMatrixWorld(true);
    const restBounds = new THREE.Box3().setFromObject(this.rig);
    if (!restBounds.isEmpty()) {
      this.hover -= restBounds.min.y;
      this.rig.position.y = this.hover;
    }
    this.flashMats = [{ material: skinMat, emissive: skinMat.emissive.getHex(), intensity: skinMat.emissiveIntensity }];
    this.attachGltfModel();
    this.root.rotation.y = this.facing;

    // Ground contact shadows come from the single pooled World InstancedMesh;
    // the pulsing ground aura stays a separate ring effect.

    if (def.model !== 'swampLich') {
      const auraGeo = new THREE.RingGeometry(0.78, 1.0, 30);
      auraGeo.rotateX(-Math.PI / 2);
      this.auraMat = new THREE.MeshBasicMaterial({
        color: def.slamColor,
        transparent: true,
        opacity: 0.16,
        depthWrite: false,
        toneMapped: false,
        fog: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      });
      const aura = new THREE.Mesh(auraGeo, this.auraMat);
      aura.name = 'BossAura';
      aura.position.y = CONTACT_SHADOW_Y - 0.02;
      aura.scale.setScalar(this.bodyRadius * 2.15);
      aura.renderOrder = 2;
      this.root.add(aura);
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

  private addWing(group: THREE.Group, baseZ: number, baseY: number, side: number): void {
    this.wings.push({ group, baseZ, baseY, side });
  }

  private buildModel(): void {
    switch (this.def.model) {
      case 'mossGiant':
        this.buildMossGiant();
        break;
      case 'stoneGolem':
        this.buildStoneGolem();
        break;
      case 'goblinWarlord':
        this.buildGoblinWarlord();
        break;
      case 'swampLich':
        this.buildSwampLich();
        break;
      case 'emberDragon':
        this.buildEmberDragon();
        break;
      case 'chaosTitan':
        this.buildChaosTitan();
        break;
      case 'arcWarden':
        this.buildArcWarden();
        break;
      case 'overlordPrime':
        this.buildCorePrime();
        break;
      case 'prototypeHarvester':
        this.buildAssemblyOverseer();
        break;
      case 'rogueTurretCore':
        this.buildRobotBoss(0x45d8ff, 0x1f3038, 0xc8f7ff);
        break;
    }
  }

  // ---- Iron Lattice robot bosses (Arc Warden / Overlord Prime) -------------
  private buildRobotBoss(glowColor: number, armorColor: number, edgeColor: number): void {
    const armor = this.reg(gameMaterial(armorColor, { roughness: 0.55 }));
    const armorDark = this.reg(gameMaterial(0x1d232b, { roughness: 0.68 }));
    const armorLight = this.reg(gameMaterial(edgeColor, { roughness: 0.45 }));
    const glow = this.reg(gameMaterial(glowColor, { emissive: glowColor, emissiveIntensity: 1.9, roughness: 0.35 }));
    const steel = this.reg(gameMaterial(0x55616d, { roughness: 0.5 }));
    this.restTorsoX = 0.08;
    this.restHeadX = -0.02;
    this.restArmLX = 0.14;
    this.restArmLZ = -0.24;
    this.restArmRX = -0.44;
    this.restArmRZ = 0.22;
    this.restClubX = 1.05;
    this.restLegZ = 0.07;
    this.torsoY = 0.76;
    for (const side of [-1, 1] as const) {
      const leg = new THREE.Group();
      leg.position.set(side * 0.3, 0.78, 0);
      bossPart(leg, new THREE.BoxGeometry(0.34, 0.52, 0.38), armorDark, 0, -0.28, 0);
      bossPart(leg, new THREE.BoxGeometry(0.42, 0.22, 0.52), armor, 0, -0.56, 0.08);
      bossPart(leg, new THREE.BoxGeometry(0.26, 0.12, 0.2), glow, 0, -0.3, 0.22);
      bossPart(leg, new THREE.ConeGeometry(0.09, 0.26, 4), armorLight, side * 0.22, -0.18, 0.02).rotation.z = side * -0.6;
      this.placeLeg(side < 0 ? this.legL : this.legR, leg);
    }
    bossPart(this.torso, new THREE.BoxGeometry(0.95, 0.82, 0.66), armor, 0, 0.42, 0);
    bossPart(this.torso, new THREE.BoxGeometry(1.15, 0.22, 0.72), armorDark, 0, 0.8, 0);
    bossPart(this.torso, new THREE.OctahedronGeometry(0.2, 0), glow, 0, 0.42, 0.38).scale.set(1, 1.2, 0.6);
    bossPart(this.torso, new THREE.BoxGeometry(0.7, 0.12, 0.08), glow, 0, 0.64, 0.35);
    bossPart(this.torso, new THREE.BoxGeometry(0.8, 0.16, 0.7), armorDark, 0, 0.02, 0);
    for (const side of [-1, 1] as const) {
      bossPart(this.torso, new THREE.BoxGeometry(0.24, 0.24, 0.52), steel, side * 0.55, 0.86, -0.08);
      bossPart(this.torso, new THREE.CylinderGeometry(0.07, 0.07, 0.34, 6), glow, side * 0.55, 0.86, 0.3).rotation.x = Math.PI / 2;
    }
    this.head.position.set(0, 0.92, 0.06);
    bossPart(this.head, new THREE.BoxGeometry(0.46, 0.4, 0.42), armor, 0, 0.14, 0);
    bossPart(this.head, new THREE.BoxGeometry(0.34, 0.1, 0.06), glow, 0, 0.18, 0.22);
    bossPart(this.head, new THREE.ConeGeometry(0.05, 0.36, 4), armorLight, -0.24, 0.4, 0).rotation.z = 0.35;
    bossPart(this.head, new THREE.ConeGeometry(0.05, 0.36, 4), armorLight, 0.24, 0.4, 0).rotation.z = -0.35;
    for (const side of [-1, 1] as const) {
      const arm = side < 0 ? this.armL : this.armR;
      arm.position.set(side * 0.66, 0.68, 0);
      bossPart(arm, new THREE.DodecahedronGeometry(0.24, 0), armor, 0, 0, 0).scale.set(1.1, 0.9, 1.0);
      bossPart(arm, new THREE.BoxGeometry(0.28, 0.62, 0.3), armorDark, 0, -0.38, 0);
      bossPart(arm, new THREE.BoxGeometry(0.36, 0.32, 0.38), steel, 0, -0.76, 0.04);
      bossPart(arm, new THREE.OctahedronGeometry(0.09, 0), glow, 0, -0.76, 0.24);
      bossPart(arm, new THREE.CylinderGeometry(0.08, 0.1, 0.46, 6), armorLight, side * 0.04, 0.22, -0.12).rotation.x = 1.1;
    }
    this.club.position.set(0, -0.82, 0.08);
    bossPart(this.club, new THREE.BoxGeometry(0.16, 1.2, 0.34), armorLight, 0, 0.5, 0);
    bossPart(this.club, new THREE.BoxGeometry(0.08, 1.4, 0.2), glow, 0, 0.62, 0.08);
  }

  // ---- Arc Warden (Silicon Canyon security battle-mech) --------------------
  private buildArcWarden(): void {
    const steel = this.reg(gameMaterial(0x9aa6b2, { roughness: 0.46, metalness: 0.55 }));
    const cobalt = this.reg(gameMaterial(0x244a86, { roughness: 0.5, metalness: 0.45 }));
    const cobaltDark = this.reg(gameMaterial(0x162947, { roughness: 0.6, metalness: 0.4 }));
    const dark = this.reg(gameMaterial(0x1b242e, { roughness: 0.72 }));
    const glow = this.reg(gameMaterial(0x38bdf8, { emissive: 0x38bdf8, emissiveIntensity: 2.1, roughness: 0.3 }));
    const edge = this.reg(gameMaterial(0xcbd5e1, { roughness: 0.35, metalness: 0.55 }));
    this.restTorsoX = 0.07;
    this.restHeadX = -0.02;
    this.restArmLX = 0.14;
    this.restArmLZ = -0.24;
    this.restArmRX = -0.44;
    this.restArmRZ = 0.22;
    this.restClubX = 1.05;
    this.restLegZ = 0.07;
    this.torsoY = 0.8;
    for (const side of [-1, 1] as const) {
      const leg = new THREE.Group();
      leg.position.set(side * 0.3, 0.82, 0);
      bossPart(leg, new THREE.BoxGeometry(0.36, 0.42, 0.42), dark, 0, -0.22, 0);
      bossPart(leg, new THREE.BoxGeometry(0.44, 0.24, 0.56), cobalt, 0, -0.48, 0.07);
      bossPart(leg, new THREE.BoxGeometry(0.5, 0.14, 0.68), steel, 0, -0.63, 0.1);
      bossPart(leg, new THREE.BoxGeometry(0.26, 0.1, 0.14), glow, 0, -0.3, 0.24);
      bossPart(leg, new THREE.BoxGeometry(0.12, 0.3, 0.34), cobaltDark, side * 0.25, -0.2, 0);
      this.placeLeg(side < 0 ? this.legL : this.legR, leg);
    }
    // Cobalt chest chassis with brushed steel ribs and cyan reactor slit.
    bossPart(this.torso, new THREE.BoxGeometry(1.02, 0.74, 0.68), cobalt, 0, 0.4, 0);
    bossPart(this.torso, new THREE.BoxGeometry(0.84, 0.3, 0.76), steel, 0, 0.62, 0.02);
    bossPart(this.torso, new THREE.BoxGeometry(0.7, 0.44, 0.1), cobaltDark, 0, 0.34, 0.36);
    bossPart(this.torso, new THREE.BoxGeometry(0.42, 0.12, 0.08), glow, 0, 0.46, 0.42);
    bossPart(this.torso, new THREE.BoxGeometry(0.8, 0.18, 0.62), dark, 0, 0.02, 0);
    for (const side of [-1, 1] as const) {
      bossPart(this.torso, new THREE.BoxGeometry(0.16, 0.5, 0.56), cobaltDark, side * 0.54, 0.38, 0);
      // Twin shoulder arc-coils: stacked copper/cyan rings on steel pylons.
      bossPart(this.torso, new THREE.CylinderGeometry(0.13, 0.16, 0.48, 8), steel, side * 0.68, 0.86, -0.04);
      for (let i = 0; i < 4; i++) {
        const coil = bossPart(this.torso, new THREE.TorusGeometry(0.2, 0.045, 6, 12), i % 2 === 0 ? glow : edge, side * 0.68, 0.7 + i * 0.13, -0.04);
        coil.rotation.x = Math.PI / 2;
      }
      bossPart(this.torso, new THREE.OctahedronGeometry(0.11, 0), glow, side * 0.68, 1.17, -0.04).scale.set(0.8, 1.7, 0.8);
    }
    this.head.position.set(0, 0.94, 0.06);
    bossPart(this.head, new THREE.BoxGeometry(0.5, 0.42, 0.46), cobaltDark, 0, 0.14, 0);
    bossPart(this.head, new THREE.BoxGeometry(0.54, 0.14, 0.5), steel, 0, 0.32, 0);
    bossPart(this.head, new THREE.BoxGeometry(0.4, 0.11, 0.06), glow, 0, 0.16, 0.25);
    bossPart(this.head, new THREE.BoxGeometry(0.12, 0.2, 0.3), cobalt, -0.29, 0.2, 0);
    bossPart(this.head, new THREE.BoxGeometry(0.12, 0.2, 0.3), cobalt, 0.29, 0.2, 0);
    bossPart(this.head, new THREE.ConeGeometry(0.05, 0.36, 4), edge, 0.24, 0.5, -0.04).rotation.z = -0.28;
    for (const side of [-1, 1] as const) {
      const arm = side < 0 ? this.armL : this.armR;
      arm.position.set(side * 0.7, 0.72, 0);
      bossPart(arm, new THREE.DodecahedronGeometry(0.3, 0), cobalt, side * 0.03, 0.02, 0).scale.set(1.1, 0.9, 1.05);
      bossPart(arm, new THREE.BoxGeometry(0.28, 0.5, 0.32), dark, 0, -0.32, 0);
      bossPart(arm, new THREE.BoxGeometry(0.36, 0.34, 0.4), steel, 0, -0.62, 0.02);
      bossPart(arm, new THREE.BoxGeometry(0.2, 0.1, 0.16), glow, 0, -0.62, 0.24);
      bossPart(arm, new THREE.CylinderGeometry(0.07, 0.08, 0.28, 6), edge, side * 0.08, -0.86, 0.04);
    }
    // Long energy lance in the right hand.
    this.club.position.set(0, -0.86, 0.1);
    bossPart(this.club, new THREE.CylinderGeometry(0.07, 0.085, 1.75, 7), dark, 0, 0.74, 0);
    for (let i = 0; i < 4; i++) {
      bossPart(this.club, new THREE.CylinderGeometry(0.1, 0.1, 0.055, 7, 1, true), edge, 0, 0.1 + i * 0.36, 0);
    }
    bossPart(this.club, new THREE.DodecahedronGeometry(0.16, 0), cobalt, 0, 1.62, 0).scale.set(1.2, 0.8, 0.8);
    bossPart(this.club, new THREE.OctahedronGeometry(0.13, 0), glow, 0, 2.05, 0).scale.set(0.7, 3.4, 0.45);
    bossPart(this.club, new THREE.ConeGeometry(0.14, 0.65, 5), glow, 0, 2.48, 0).scale.z = 0.55;
    for (const side of [-1, 1] as const) {
      const prong = bossPart(this.club, new THREE.ConeGeometry(0.06, 0.42, 4), edge, side * 0.16, 1.96, 0);
      prong.rotation.z = side * -0.35;
    }
  }

  // ---- Core Prime (Reactor Citadel final cyber-titan) ----------------------
  private buildCorePrime(): void {
    const obsidian = this.reg(gameMaterial(0x1c192b, { roughness: 0.72, metalness: 0.35 }));
    const royal = this.reg(gameMaterial(0x4a3d9e, { roughness: 0.5, metalness: 0.45 }));
    const titanium = this.reg(gameMaterial(0xc7ccdd, { roughness: 0.36, metalness: 0.58 }));
    const dark = this.reg(gameMaterial(0x14121f, { roughness: 0.8 }));
    const violet = this.reg(gameMaterial(0x8b5cf6, { emissive: 0x7c3aed, emissiveIntensity: 2.2, roughness: 0.32 }));
    const cyan = this.reg(gameMaterial(0x67e8f9, { emissive: 0x22d3ee, emissiveIntensity: 2.3, roughness: 0.3 }));
    const shieldMat = new THREE.MeshBasicMaterial({ color: 0x8b5cf6, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false, side: THREE.DoubleSide });
    this.restTorsoX = 0.06;
    this.restHeadX = -0.02;
    this.restArmLX = 0.14;
    this.restArmLZ = -0.28;
    this.restArmRX = -0.44;
    this.restArmRZ = 0.24;
    this.restClubX = 1.05;
    this.restLegZ = 0.08;
    this.torsoY = 0.86;
    for (const side of [-1, 1] as const) {
      const leg = new THREE.Group();
      leg.position.set(side * 0.34, 0.88, 0);
      bossPart(leg, new THREE.BoxGeometry(0.42, 0.46, 0.46), dark, 0, -0.24, 0);
      bossPart(leg, new THREE.BoxGeometry(0.5, 0.3, 0.6), royal, 0, -0.52, 0.08);
      bossPart(leg, new THREE.BoxGeometry(0.58, 0.16, 0.74), titanium, 0, -0.68, 0.12);
      bossPart(leg, new THREE.BoxGeometry(0.24, 0.12, 0.16), violet, 0, -0.33, 0.27);
      bossPart(leg, new THREE.ConeGeometry(0.1, 0.28, 4), titanium, side * 0.28, -0.2, 0.02).rotation.z = side * -0.7;
      this.placeLeg(side < 0 ? this.legL : this.legR, leg);
    }
    // Royal-titanium chest block with a glowing violet-cyan Aether reactor.
    bossPart(this.torso, new THREE.BoxGeometry(1.14, 0.86, 0.78), obsidian, 0, 0.44, 0);
    bossPart(this.torso, new THREE.BoxGeometry(1.32, 0.28, 0.86), royal, 0, 0.82, 0);
    bossPart(this.torso, new THREE.BoxGeometry(0.86, 0.62, 0.12), royal, 0, 0.42, 0.42);
    bossPart(this.torso, new THREE.BoxGeometry(0.98, 0.12, 0.14), titanium, 0, 0.76, 0.42);
    bossPart(this.torso, new THREE.BoxGeometry(0.9, 0.2, 0.72), dark, 0, 0.02, 0);
    const coreRing = bossPart(this.torso, new THREE.TorusGeometry(0.28, 0.07, 7, 14), titanium, 0, 0.44, 0.47);
    coreRing.rotation.x = 0;
    bossPart(this.torso, new THREE.OctahedronGeometry(0.22, 0), violet, 0, 0.44, 0.5).scale.set(1, 1.15, 0.55);
    bossPart(this.torso, new THREE.OctahedronGeometry(0.11, 0), cyan, 0, 0.44, 0.58).scale.set(1, 1.15, 0.55);
    for (const side of [-1, 1] as const) {
      // Broad pauldrons hover clear of the shoulders on energy-shield collars.
      const pauldron = new THREE.Group();
      pauldron.position.set(side * 1.02, 1.0, 0);
      this.torso.add(pauldron);
      bossPart(pauldron, new THREE.DodecahedronGeometry(0.48, 0), royal, 0, 0, 0).scale.set(1.2, 0.78, 1.1);
      bossPart(pauldron, new THREE.IcosahedronGeometry(0.38, 0), titanium, 0, 0.2, 0).scale.set(1.2, 0.55, 1.05);
      for (let i = 0; i < 3; i++) {
        const spike = bossPart(pauldron, new THREE.ConeGeometry(0.1, 0.46, 5), i === 1 ? cyan : violet, side * (0.26 + i * 0.14), 0.3 - i * 0.08, (i - 1) * 0.24);
        spike.rotation.z = side * -(0.45 + i * 0.18);
      }
      const shield = bossPart(pauldron, new THREE.TorusGeometry(0.62, 0.045, 6, 18), shieldMat, 0, 0, 0);
      shield.rotation.y = Math.PI / 2;
      const shell = bossPart(pauldron, new THREE.SphereGeometry(0.66, 10, 6), shieldMat, 0, 0, 0);
      shell.scale.set(0.6, 0.9, 1.0);
    }
    this.head.position.set(0, 1.04, 0.06);
    bossPart(this.head, new THREE.BoxGeometry(0.54, 0.46, 0.5), obsidian, 0, 0.14, 0);
    bossPart(this.head, new THREE.BoxGeometry(0.58, 0.14, 0.54), titanium, 0, 0.34, 0);
    bossPart(this.head, new THREE.BoxGeometry(0.4, 0.1, 0.06), cyan, 0, 0.16, 0.27);
    bossPart(this.head, new THREE.OctahedronGeometry(0.09, 0), violet, 0, 0.3, 0.28);
    for (const side of [-1, 1] as const) {
      const crown = bossPart(this.head, new THREE.ConeGeometry(0.07, 0.44, 4), titanium, side * 0.24, 0.55, 0);
      crown.rotation.z = side * -0.3;
      const ear = bossPart(this.head, new THREE.ConeGeometry(0.08, 0.32, 4), royal, side * 0.34, 0.2, 0);
      ear.rotation.z = side * -1.05;
    }
    for (const side of [-1, 1] as const) {
      const arm = side < 0 ? this.armL : this.armR;
      arm.position.set(side * 0.74, 0.78, 0);
      bossPart(arm, new THREE.DodecahedronGeometry(0.32, 0), royal, 0, 0, 0).scale.set(1.1, 0.9, 1.05);
      bossPart(arm, new THREE.BoxGeometry(0.3, 0.5, 0.34), dark, 0, -0.32, 0);
      bossPart(arm, new THREE.BoxGeometry(0.4, 0.38, 0.42), royal, 0, -0.62, 0.02);
      bossPart(arm, new THREE.BoxGeometry(0.46, 0.14, 0.46), titanium, 0, -0.84, 0.04);
      bossPart(arm, new THREE.OctahedronGeometry(0.07, 0), violet, 0, -0.62, 0.26).scale.set(0.6, 2.0, 0.4);
    }
    // Massive plasma halberd.
    this.club.position.set(0, -0.86, 0.12);
    bossPart(this.club, new THREE.CylinderGeometry(0.075, 0.095, 1.9, 7), dark, 0, 0.82, 0);
    for (const gy of [0.05, 0.42, 0.8]) bossPart(this.club, new THREE.CylinderGeometry(0.11, 0.11, 0.06, 7, 1, true), titanium, 0, gy, 0);
    const halberdHead = bossPart(this.club, new THREE.DodecahedronGeometry(0.5, 0), violet, 0.2, 1.92, 0);
    halberdHead.scale.set(0.95, 1.15, 0.18);
    bossPart(this.club, new THREE.DodecahedronGeometry(0.36, 0), cyan, 0.24, 1.96, 0.02).scale.set(0.7, 0.95, 0.18);
    bossPart(this.club, new THREE.ConeGeometry(0.18, 0.8, 4), violet, 0, 2.52, 0).scale.z = 0.4;
    const backHook = bossPart(this.club, new THREE.ConeGeometry(0.16, 0.6, 4), titanium, -0.34, 1.86, 0);
    backHook.rotation.z = 0.85;
    backHook.scale.z = 0.5;
    for (let i = 0; i < 3; i++) bossPart(this.club, new THREE.OctahedronGeometry(0.08, 0), cyan, 0, 1.2 + i * 0.3, 0.1).scale.set(0.5, 1.8, 0.35);
  }

  // ---- Assembly Overseer (Coolant Sub-Level gantry-walker) -----------------
  private buildAssemblyOverseer(): void {
    const hazard = this.reg(gameMaterial(0xeab308, { roughness: 0.6 }));
    const hazardDark = this.reg(gameMaterial(0x8a6a08, { roughness: 0.7 }));
    const titanium = this.reg(gameMaterial(0x343b45, { roughness: 0.62, metalness: 0.4 }));
    const steel = this.reg(gameMaterial(0x8a96a3, { roughness: 0.48, metalness: 0.45 }));
    const dark = this.reg(gameMaterial(0x1c2127, { roughness: 0.8 }));
    const orange = this.reg(gameMaterial(0xf97316, { emissive: 0xf97316, emissiveIntensity: 2.2, roughness: 0.32 }));
    const hot = this.reg(gameMaterial(0xffd08a, { emissive: 0xff8a3c, emissiveIntensity: 2.4, roughness: 0.3 }));
    this.restTorsoX = 0.08;
    this.restHeadX = -0.02;
    this.restArmLX = 0.2;
    this.restArmLZ = -0.32;
    this.restArmRX = -0.42;
    this.restArmRZ = 0.3;
    this.restClubX = 1.05;
    this.restLegZ = 0.08;
    this.torsoY = 0.82;
    for (const side of [-1, 1] as const) {
      const leg = new THREE.Group();
      leg.position.set(side * 0.34, 0.82, 0);
      bossPart(leg, new THREE.CylinderGeometry(0.14, 0.17, 0.46, 6), dark, 0, -0.22, 0);
      bossPart(leg, new THREE.CylinderGeometry(0.19, 0.2, 0.36, 6), hazard, 0, -0.5, 0.02);
      bossPart(leg, new THREE.BoxGeometry(0.42, 0.18, 0.58), titanium, 0, -0.7, 0.08);
      bossPart(leg, new THREE.CylinderGeometry(0.06, 0.06, 0.34, 5), steel, side * 0.16, -0.42, -0.12).rotation.x = 0.25;
      bossPart(leg, new THREE.BoxGeometry(0.14, 0.16, 0.4), hazardDark, side * 0.2, -0.56, 0);
      this.placeLeg(side < 0 ? this.legL : this.legR, leg);
    }
    // Overhead gantry beam, hydraulic frame and hazard-yellow chassis.
    bossPart(this.torso, new THREE.BoxGeometry(1.0, 0.6, 0.62), titanium, 0, 0.38, 0);
    bossPart(this.torso, new THREE.BoxGeometry(1.36, 0.18, 0.52), hazard, 0, 0.72, 0);
    bossPart(this.torso, new THREE.BoxGeometry(1.5, 0.14, 0.36), steel, 0, 0.88, -0.04);
    bossPart(this.torso, new THREE.BoxGeometry(0.7, 0.12, 0.68), hazardDark, 0, 0.04, 0);
    for (const side of [-1, 1] as const) {
      bossPart(this.torso, new THREE.CylinderGeometry(0.08, 0.08, 0.62, 6), hazard, side * 0.56, 0.78, -0.1);
      bossPart(this.torso, new THREE.TorusGeometry(0.17, 0.045, 6, 12), steel, side * 0.56, 1.1, -0.04).rotation.x = Math.PI / 2;
      // Two auxiliary gantry stabilizer limbs reaching down beside the hips.
      const strut = bossPart(this.torso, new THREE.CylinderGeometry(0.06, 0.07, 0.66, 5), steel, side * 0.68, 0.04, -0.12);
      strut.rotation.z = side * 0.26;
      strut.rotation.x = -0.18;
      bossPart(this.torso, new THREE.BoxGeometry(0.24, 0.2, 0.3), titanium, side * 0.78, -0.28, -0.18);
      bossPart(this.torso, new THREE.BoxGeometry(0.34, 0.08, 0.42), hazard, side * 0.78, -0.4, -0.18);
    }
    // Orange-red plasma core behind a protective titanium cage.
    bossPart(this.torso, new THREE.TorusGeometry(0.2, 0.055, 6, 14), steel, 0, 0.4, 0.36);
    bossPart(this.torso, new THREE.OctahedronGeometry(0.16, 0), orange, 0, 0.4, 0.38).scale.set(1, 1.15, 0.55);
    bossPart(this.torso, new THREE.OctahedronGeometry(0.08, 0), hot, 0, 0.4, 0.43).scale.set(1, 1.15, 0.55);
    // Sensor head pod with single orange eye and antennae.
    this.head.position.set(0, 0.96, 0.18);
    bossPart(this.head, new THREE.BoxGeometry(0.46, 0.34, 0.4), steel, 0, 0.12, 0);
    bossPart(this.head, new THREE.BoxGeometry(0.5, 0.12, 0.44), hazard, 0, 0.28, 0);
    bossPart(this.head, new THREE.BoxGeometry(0.32, 0.13, 0.06), orange, 0, 0.14, 0.22);
    bossPart(this.head, new THREE.BoxGeometry(0.12, 0.08, 0.06), hot, 0, 0.14, 0.25);
    bossPart(this.head, new THREE.CylinderGeometry(0.025, 0.03, 0.42, 5), steel, 0.18, 0.5, -0.04);
    bossPart(this.head, new THREE.OctahedronGeometry(0.05, 0), orange, 0.18, 0.72, -0.04);
    for (const side of [-1, 1] as const) {
      const arm = side < 0 ? this.armL : this.armR;
      arm.position.set(side * 0.72, 0.68, 0);
      bossPart(arm, new THREE.CylinderGeometry(0.18, 0.2, 0.3, 6), hazard, 0, 0.02, 0).rotation.x = Math.PI / 2;
      bossPart(arm, new THREE.CylinderGeometry(0.09, 0.11, 0.42, 6), dark, 0, -0.28, 0);
      bossPart(arm, new THREE.CylinderGeometry(0.065, 0.075, 0.34, 6), steel, 0, -0.52, 0.03);
      bossPart(arm, new THREE.BoxGeometry(0.34, 0.3, 0.36), titanium, 0, -0.72, 0.06);
      for (let k = -1; k <= 1; k++) {
        const prong = bossPart(arm, new THREE.BoxGeometry(0.09, 0.36, 0.12), steel, k * 0.14, -0.96, 0.14);
        prong.rotation.x = 0.2;
        prong.rotation.z = k * -0.16;
        bossPart(arm, new THREE.BoxGeometry(0.055, 0.14, 0.06), hot, k * 0.14, -1.14, 0.2);
      }
      bossPart(arm, new THREE.CylinderGeometry(0.035, 0.035, 0.4, 5), steel, side * 0.16, -0.42, -0.14).rotation.x = -0.4;
    }
    // Plasma welding lance mounted on the right arm (attack weapon pivot).
    this.club.position.set(0, -0.84, 0.12);
    bossPart(this.club, new THREE.CylinderGeometry(0.09, 0.11, 1.05, 6), dark, 0, 0.42, 0);
    bossPart(this.club, new THREE.CylinderGeometry(0.13, 0.13, 0.08, 6, 1, true), hazard, 0, 0.86, 0);
    bossPart(this.club, new THREE.ConeGeometry(0.1, 0.62, 5), orange, 0, 1.2, 0);
    bossPart(this.club, new THREE.ConeGeometry(0.055, 0.46, 5), hot, 0, 1.36, 0);
  }

  // ---- Moss Giant ----------------------------------------------------------
  private buildMossGiant(): void {
    const bark = this.reg(gameMaterial(0x5c4732, { roughness: 0.98 }));
    const barkDark = this.reg(gameMaterial(0x3d2f23, { roughness: 1 }));
    const barkLight = this.reg(gameMaterial(0x74593c, { roughness: 0.96 }));
    const moss = this.reg(gameMaterial(0x3b5e36, { roughness: 0.96 }));
    const mossLight = this.reg(gameMaterial(0x4f7a45, { roughness: 0.95 }));
    const stone = this.reg(gameMaterial(0x707770, { roughness: 0.98 }));
    const eye = this.reg(gameMaterial(0x6ee7b7, { emissive: 0x10b981, emissiveIntensity: 2.3, roughness: 0.35 }));
    const heart = this.reg(gameMaterial(0x34d399, { emissive: 0x10b981, emissiveIntensity: 2.4, roughness: 0.4 }));
    const flower = this.reg(gameMaterial(0x10b981, { emissive: 0x10b981, emissiveIntensity: 1.5, roughness: 0.4 }));

    this.restTorsoX = 0.12;
    this.restHeadX = -0.05;
    this.restArmLX = 0.1;
    this.restArmLZ = -0.24;
    this.restArmRX = -0.36;
    this.restArmRZ = 0.24;
    this.restClubX = 1.0;
    this.restLegZ = 0.06;
    this.torsoY = 0.68;

    const buildLeg = (side: -1 | 1): THREE.Group => {
      const leg = new THREE.Group();
      leg.position.set(side * 0.27, 0.68, 0);
      bossPart(leg, new THREE.CylinderGeometry(0.22, 0.3, 0.48, 7), bark, 0, -0.22, 0);
      bossPart(leg, new THREE.CylinderGeometry(0.28, 0.34, 0.32, 7), barkDark, 0, -0.52, 0.01);
      bossPart(leg, new THREE.IcosahedronGeometry(0.28, 0), stone, 0, -0.7, 0.08).scale.set(0.95, 0.55, 1.15);
      for (let i = -1; i <= 1; i++) {
        bossPart(leg, new THREE.ConeGeometry(0.075, 0.22, 5), barkDark, i * 0.13, -0.72, 0.34).rotation.x = Math.PI / 2.2;
      }
      bossPart(leg, new THREE.IcosahedronGeometry(0.22, 0), moss, side * 0.12, -0.42, -0.08).scale.set(1.1, 0.5, 1.0);
      bossPart(leg, new THREE.IcosahedronGeometry(0.17, 0), stone, 0, -0.44, 0.2).scale.set(0.9, 0.85, 0.65);
      const kneeVine = bossPart(leg, new THREE.ConeGeometry(0.06, 0.32, 4), mossLight, side * 0.2, -0.56, 0.08);
      kneeVine.rotation.x = Math.PI;
      return leg;
    };
    this.placeLeg(this.legL, buildLeg(-1));
    this.placeLeg(this.legR, buildLeg(1));

    // Bark trunk body with a stone heart plate and leafy mantle.
    bossPart(this.torso, new THREE.IcosahedronGeometry(0.58, 1), bark, 0, 0.38, 0).scale.set(1.12, 1.0, 0.9);
    bossPart(this.torso, new THREE.DodecahedronGeometry(0.38, 0), stone, 0, 0.42, 0.24).scale.set(1.0, 0.8, 0.55);
    bossPart(this.torso, new THREE.IcosahedronGeometry(0.42, 0), moss, -0.1, 0.66, 0.06).scale.set(1.15, 0.55, 1.05);
    for (const side of [-1, 1] as const) {
      bossPart(this.torso, new THREE.ConeGeometry(0.065, 0.5, 5), barkDark, side * 0.16, 0.34, 0.43).rotation.z = side * 0.35;
      bossPart(this.torso, new THREE.OctahedronGeometry(0.055, 0), flower, side * 0.28, 0.76, 0.3);
    }
    bossPart(this.torso, new THREE.ConeGeometry(0.065, 0.44, 5), barkDark, 0, 0.3, 0.46);
    bossPart(this.torso, new THREE.OctahedronGeometry(0.065, 0), flower, 0.2, 0.66, 0.36);
    // Leafy shoulder clusters across the collar and at both shoulders.
    const mantle: Array<[number, number, number, THREE.Material]> = [
      [-0.54, 0.68, -0.02, moss], [-0.34, 0.76, 0.02, mossLight], [-0.1, 0.8, 0.04, moss],
      [0.14, 0.79, 0.04, mossLight], [0.36, 0.74, 0.02, moss], [0.56, 0.67, -0.02, mossLight],
    ];
    for (const [mx, my, mz, mat] of mantle) {
      bossPart(this.torso, new THREE.IcosahedronGeometry(0.23, 0), mat, mx, my, mz).scale.set(1.2, 0.52, 1.05);
    }
    for (const side of [-1, 1] as const) {
      bossPart(this.torso, new THREE.IcosahedronGeometry(0.2, 0), mossLight, side * 0.62, 0.6, 0.06).scale.set(1.0, 0.72, 1.0);
      const strand = bossPart(this.torso, new THREE.ConeGeometry(0.09, 0.52, 5), moss, side * 0.42, 0.06, 0.16);
      strand.rotation.x = Math.PI;
      const sideStrand = bossPart(this.torso, new THREE.ConeGeometry(0.08, 0.42, 4), mossLight, side * 0.2, 0.02, -0.3);
      sideStrand.rotation.x = Math.PI;
    }
    // Glowing heart knot framed by four bark claws.
    bossPart(this.torso, new THREE.OctahedronGeometry(0.13, 0), heart, 0, 0.46, 0.46).scale.set(0.9, 1.15, 0.5);
    for (let i = 0; i < 4; i++) {
      const a = i * (TAU / 4) + Math.PI / 4;
      bossPart(this.torso, new THREE.ConeGeometry(0.05, 0.2, 4), barkDark, Math.cos(a) * 0.17, 0.46 + Math.sin(a) * 0.17, 0.44).rotation.z = -a + Math.PI / 2;
    }

    this.head.position.set(0, 0.86, 0.1);
    bossPart(this.head, new THREE.CylinderGeometry(0.15, 0.2, 0.22, 6), barkDark, 0, 0, 0);
    bossPart(this.head, new THREE.IcosahedronGeometry(0.32, 1), bark, 0, 0.2, 0.03).scale.set(1.02, 0.94, 0.96);
    bossPart(this.head, new THREE.IcosahedronGeometry(0.34, 0), moss, 0, 0.4, -0.02).scale.set(1.08, 0.52, 1.05);
    bossPart(this.head, new THREE.ConeGeometry(0.06, 0.3, 5), mossLight, 0, 0.55, 0.02).rotation.x = -0.2;
    for (const side of [-1, 1] as const) {
      bossPart(this.head, new THREE.IcosahedronGeometry(0.12, 0), mossLight, side * 0.14, 0.48, -0.02).scale.set(1.2, 0.6, 1.0);
      bossPart(this.head, new THREE.OctahedronGeometry(0.075, 0), eye, side * 0.13, 0.25, 0.29).scale.set(1.2, 0.75, 0.5);
      const rotPart1 = bossPart(this.head, new THREE.OctahedronGeometry(0.1, 0), mossLight, side * 0.13, 0.34, 0.27);
      rotPart1.scale.set(1.25, 0.35, 0.5);
      rotPart1.rotation.z = -side * 0.26;
      bossPart(this.head, new THREE.ConeGeometry(0.07, 0.34, 5), moss, side * 0.13, -0.05, 0.25).rotation.x = Math.PI;
      // Twig antlers: one main beam with three tapering tines.
      const beam = bossPart(this.head, new THREE.CylinderGeometry(0.045, 0.065, 0.62, 5), barkDark, side * 0.36, 0.52, 0);
      beam.rotation.z = side * -0.62;
      bossPart(this.head, new THREE.ConeGeometry(0.05, 0.46, 5), barkLight, side * 0.52, 0.76, 0.04).rotation.z = side * -0.26;
      bossPart(this.head, new THREE.ConeGeometry(0.045, 0.4, 5), barkLight, side * 0.7, 0.6, -0.04).rotation.z = side * -1.05;
      const tineC = bossPart(this.head, new THREE.ConeGeometry(0.038, 0.32, 5), barkDark, side * 0.32, 0.74, 0.12);
      tineC.rotation.x = -0.55;
      tineC.rotation.z = side * -0.2;
    }
    const nose = bossPart(this.head, new THREE.ConeGeometry(0.075, 0.2, 5), stone, 0, 0.14, 0.32);
    nose.rotation.x = Math.PI / 2;
    bossPart(this.head, new THREE.OctahedronGeometry(0.06, 0), barkDark, 0, 0.04, 0.3).scale.set(1.7, 0.28, 0.4);

    for (const side of [-1, 1] as const) {
      const arm = side < 0 ? this.armL : this.armR;
      arm.position.set(side * 0.6, 0.72, 0);
      bossPart(arm, new THREE.IcosahedronGeometry(0.3, 0), moss, side * 0.02, 0, 0).scale.set(1.1, 0.9, 1.05);
      const cap = bossPart(arm, new THREE.ConeGeometry(0.24, 0.26, 6), barkDark, side * 0.04, 0.15, 0);
      cap.rotation.z = side * -0.3;
      bossPart(arm, new THREE.ConeGeometry(0.065, 0.3, 5), barkLight, side * 0.2, 0.28, 0).rotation.z = side * -0.7;
      bossPart(arm, new THREE.IcosahedronGeometry(0.14, 0), mossLight, side * 0.14, 0.12, -0.12).scale.set(1.1, 0.65, 1.0);
      const upper = bossPart(arm, new THREE.CylinderGeometry(0.17, 0.22, 0.52, 6), bark, 0, -0.26, 0);
      upper.rotation.z = side * -0.05;
      bossPart(arm, new THREE.CylinderGeometry(0.21, 0.26, 0.46, 6), barkDark, 0, -0.64, 0.04);
      bossPart(arm, new THREE.ConeGeometry(0.08, 0.32, 4), barkLight, 0, -0.62, 0.26).rotation.x = -0.1;
      bossPart(arm, new THREE.IcosahedronGeometry(0.17, 0), mossLight, side * 0.08, -0.42, -0.06).scale.set(1.1, 0.5, 1.0);
      bossPart(arm, new THREE.DodecahedronGeometry(0.27, 0), stone, 0, -0.9, 0.08).scale.set(1.0, 0.9, 1.04);
      for (let k = -1; k <= 1; k++) {
        bossPart(arm, new THREE.DodecahedronGeometry(0.09, 0), barkDark, k * 0.13, -0.98, 0.26);
      }
    }

    // Giant uprooted tree-trunk club with glowing rune knots.
    this.club.position.set(0, -0.9, 0.12);
    bossPart(this.club, new THREE.CylinderGeometry(0.13, 0.16, 1.5, 7), barkDark, 0, 0.45, 0);
    bossPart(this.club, new THREE.DodecahedronGeometry(0.4, 0), bark, 0, 1.2, 0).scale.set(1.0, 1.22, 1.0);
    bossPart(this.club, new THREE.IcosahedronGeometry(0.38, 0), moss, 0.04, 1.42, 0).scale.set(1.05, 0.5, 1.05);
    const thorns: Array<[number, number, number, number, number]> = [
      [0.42, 1.16, 0, 0, -Math.PI / 2], [-0.42, 1.16, 0, 0, Math.PI / 2],
      [0, 1.2, 0.4, Math.PI / 2, 0], [0, 1.2, -0.4, -Math.PI / 2, 0],
    ];
    for (const [sx, sy, sz, rx, rz] of thorns) {
      const thorn = bossPart(this.club, new THREE.ConeGeometry(0.075, 0.3, 5), barkDark, sx, sy, sz);
      thorn.rotation.set(rx, 0, rz);
    }
    for (const side of [-1, 1] as const) {
      const barb = bossPart(this.club, new THREE.ConeGeometry(0.085, 0.34, 5), barkLight, side * 0.3, 1.42, 0.24);
      barb.rotation.x = 0.4;
      barb.rotation.z = side * -0.8;
      bossPart(this.club, new THREE.OctahedronGeometry(0.09, 0), heart, side * 0.17, 1.2, 0.39).scale.set(0.9, 1.5, 0.4);
    }
    const binding = bossPart(this.club, new THREE.TorusGeometry(0.16, 0.045, 4, 6), stone, 0, 0.42, 0);
    binding.rotation.x = Math.PI / 2;
  }

  // ---- Stone Golem ---------------------------------------------------------
  private buildStoneGolem(): void {
    const rock = this.reg(gameMaterial(0x69717a, { roughness: 0.98 }));
    const rockDark = this.reg(gameMaterial(0x454c55, { roughness: 1 }));
    const rockLight = this.reg(gameMaterial(0x87909a, { roughness: 0.96 }));
    const rune = this.reg(gameMaterial(0xf59e0b, { emissive: 0xf59e0b, emissiveIntensity: 2.2, roughness: 0.4 }));
    const runeBright = this.reg(gameMaterial(0xfde68a, { emissive: 0xfbbf24, emissiveIntensity: 2.5, roughness: 0.35 }));
    const socketMat = this.reg(gameMaterial(0x14130f, { roughness: 1 }));
    const moss = this.reg(gameMaterial(0x55634b, { roughness: 0.97 }));

    this.restTorsoX = 0.08;
    this.restHeadX = -0.02;
    this.restArmLX = 0.04;
    this.restArmLZ = -0.16;
    this.restArmRX = -0.28;
    this.restArmRZ = 0.16;
    this.restClubX = 0.8;
    this.restLegZ = 0.05;
    this.torsoY = 0.64;

    const buildLeg = (side: -1 | 1): THREE.Group => {
      const leg = new THREE.Group();
      leg.position.set(side * 0.29, 0.64, 0);
      bossPart(leg, new THREE.CylinderGeometry(0.19, 0.24, 0.42, 6), rockDark, 0, -0.2, 0);
      bossPart(leg, new THREE.CylinderGeometry(0.22, 0.27, 0.34, 6), rock, 0, -0.53, 0.02);
      bossPart(leg, new THREE.IcosahedronGeometry(0.17, 0), rockLight, 0, -0.42, 0.2).scale.set(0.95, 0.85, 0.7);
      bossPart(leg, new THREE.IcosahedronGeometry(0.26, 0), rockDark, 0, -0.72, 0.08).scale.set(1.0, 0.62, 1.2);
      for (let i = -1; i <= 1; i++) {
        bossPart(leg, new THREE.OctahedronGeometry(0.075, 0), rock, i * 0.14, -0.74, 0.34);
      }
      bossPart(leg, new THREE.OctahedronGeometry(0.06, 0), rune, 0, -0.54, 0.26).scale.set(0.5, 2.0, 0.4);
      return leg;
    };
    this.placeLeg(this.legL, buildLeg(-1));
    this.placeLeg(this.legR, buildLeg(1));

    // Faceted boulder torso with glowing cyan rune cracks on the chest.
    bossPart(this.torso, new THREE.DodecahedronGeometry(0.56, 0), rock, 0, 0.4, 0).scale.set(1.16, 1.02, 0.9);
    bossPart(this.torso, new THREE.DodecahedronGeometry(0.42, 0), rockDark, 0, 0.74, -0.02).scale.set(1.1, 0.62, 0.85);
    bossPart(this.torso, new THREE.IcosahedronGeometry(0.34, 0), rockLight, 0.4, 0.44, 0.08).scale.set(0.8, 1.0, 0.86);
    bossPart(this.torso, new THREE.IcosahedronGeometry(0.32, 0), rockDark, -0.42, 0.36, -0.06).scale.set(0.86, 0.9, 0.86);
    bossPart(this.torso, new THREE.CylinderGeometry(0.42, 0.36, 0.24, 6), rockDark, 0, 0.08, 0).scale.z = 0.8;
    for (const side of [-1, 1] as const) {
      bossPart(this.torso, new THREE.IcosahedronGeometry(0.22, 0), rockLight, side * 0.23, 0.56, 0.3).scale.set(0.95, 1.0, 0.5);
    }
    bossPart(this.torso, new THREE.IcosahedronGeometry(0.26, 0), rock, 0, 0.16, -0.28);
    // Rune core and radiating cracks.
    bossPart(this.torso, new THREE.OctahedronGeometry(0.16, 0), rune, 0, 0.46, 0.44).scale.set(0.9, 1.2, 0.5);
    bossPart(this.torso, new THREE.OctahedronGeometry(0.085, 0), runeBright, 0, 0.46, 0.49).scale.set(0.8, 1.2, 0.5);
    const cracks: Array<[number, number, number, number]> = [
      [0.19, 0.6, 0.44, 0.72], [-0.19, 0.6, 0.44, -0.72], [0.25, 0.42, 0.43, -0.62],
      [-0.25, 0.42, 0.43, 0.62], [0.12, 0.31, 0.43, 0.5], [-0.12, 0.31, 0.43, -0.5],
    ];
    for (const [cx, cy, cz, rz] of cracks) {
      const rotPart2 = bossPart(this.torso, new THREE.OctahedronGeometry(0.055, 0), rune, cx, cy, cz);
      rotPart2.scale.set(0.5, 2.2, 0.35);
      rotPart2.rotation.z = rz;
    }
    for (const [mx, my, mz] of [[-0.36, 0.86, -0.08], [0.16, 0.9, -0.12]] as const) {
      bossPart(this.torso, new THREE.IcosahedronGeometry(0.2, 0), moss, mx, my, mz).scale.set(1.2, 0.4, 1.1);
    }
    for (const [cx, cy, cz, s, rz] of [[0.3, 0.84, -0.3, 0.15, -0.5], [-0.24, 0.88, -0.32, 0.13, 0.4]] as const) {
      const shard = bossPart(this.torso, new THREE.OctahedronGeometry(s, 0), cy > 0.86 ? runeBright : rune, cx, cy, cz);
      shard.scale.set(0.8, 1.9, 0.8);
      shard.rotation.z = rz;
    }
    bossPart(this.torso, new THREE.OctahedronGeometry(0.07, 0), runeBright, 0, 0.72, 0.3).scale.set(0.8, 1.5, 0.4);

    this.head.position.set(0, 0.92, 0.08);
    bossPart(this.head, new THREE.DodecahedronGeometry(0.29, 0), rock, 0, 0.16, 0.02).scale.set(1.06, 0.92, 0.96);
    bossPart(this.head, new THREE.IcosahedronGeometry(0.2, 0), rockLight, 0, 0.28, 0.12).scale.set(1.35, 0.38, 0.7);
    bossPart(this.head, new THREE.IcosahedronGeometry(0.2, 0), rockDark, 0, 0.02, 0.12).scale.set(1.2, 0.6, 0.85);
    for (const side of [-1, 1] as const) {
      bossPart(this.head, new THREE.OctahedronGeometry(0.09, 0), socketMat, side * 0.12, 0.2, 0.25).scale.set(1.3, 0.85, 0.4);
      bossPart(this.head, new THREE.OctahedronGeometry(0.062, 0), rune, side * 0.12, 0.2, 0.285).scale.set(1.25, 0.7, 0.5);
    }
    bossPart(this.head, new THREE.OctahedronGeometry(0.07, 0), rune, 0, 0.33, 0.24).scale.set(0.7, 1.4, 0.4);
    bossPart(this.head, new THREE.OctahedronGeometry(0.08, 0), runeBright, 0, 0.5, 0.05).scale.set(0.8, 1.4, 0.8);
    for (const side of [-1, 1] as const) {
      bossPart(this.head, new THREE.ConeGeometry(0.07, 0.22, 5), rockLight, side * 0.13, 0.4, 0.04).rotation.z = side * -0.35;
    }

    for (const side of [-1, 1] as const) {
      const arm = side < 0 ? this.armL : this.armR;
      arm.position.set(side * 0.62, 0.74, 0);
      bossPart(arm, new THREE.DodecahedronGeometry(0.32, 0), rock, side * 0.02, 0, 0).scale.set(1.1, 0.86, 1.05);
      bossPart(arm, new THREE.IcosahedronGeometry(0.24, 0), rockDark, side * 0.06, 0.2, 0).scale.set(1.1, 0.75, 1.05);
      const shard = bossPart(arm, new THREE.OctahedronGeometry(0.1, 0), rune, side * 0.16, 0.34, 0);
      shard.scale.set(0.7, 1.8, 0.7);
      shard.rotation.z = side * -0.4;
      bossPart(arm, new THREE.CylinderGeometry(0.16, 0.21, 0.44, 6), rockDark, 0, -0.3, 0);
      bossPart(arm, new THREE.CylinderGeometry(0.22, 0.27, 0.4, 6), rock, 0, -0.68, 0.04);
      bossPart(arm, new THREE.OctahedronGeometry(0.06, 0), rune, 0, -0.66, 0.32).scale.set(0.6, 2.2, 0.4);
      const elbowCrystal = bossPart(arm, new THREE.OctahedronGeometry(0.12, 0), rune, side * 0.2, -0.2, -0.14);
      elbowCrystal.scale.set(0.8, 1.6, 0.8);
      elbowCrystal.rotation.z = side * -0.5;
      bossPart(arm, new THREE.IcosahedronGeometry(0.31, 0), rockDark, 0, -0.98, 0.09).scale.set(1.1, 0.95, 1.1);
      for (let k = -1; k <= 1; k++) {
        const knuckle = bossPart(arm, new THREE.OctahedronGeometry(0.1, 0), rockLight, k * 0.15, -1.02, 0.3);
        knuckle.rotation.x = 0.2;
      }
      bossPart(arm, new THREE.OctahedronGeometry(0.1, 0), rock, -side * 0.24, -0.94, 0.16);
      if (side > 0) {
        for (let k = -1; k <= 1; k++) {
          bossPart(arm, new THREE.OctahedronGeometry(0.05, 0), rune, k * 0.15, -0.96, 0.35).scale.set(0.9, 1.5, 0.5);
        }
      }
    }
  }

  // ---- Goblin Warlord ------------------------------------------------------
  private buildGoblinWarlord(): void {
    const skin = this.reg(gameMaterial(0x4d6126, { roughness: 0.9 }));
    const skinDark = this.reg(gameMaterial(0x37471b, { roughness: 0.92 }));
    const cloth = this.reg(gameMaterial(0x7a4a2c, { roughness: 0.94 }));
    const clothDark = this.reg(gameMaterial(0x54321f, { roughness: 0.95 }));
    const leather = this.reg(gameMaterial(0x4a3125, { roughness: 0.95 }));
    const bronze = this.reg(gameMaterial(0xc08048, { roughness: 0.45, metalness: 0.55 }));
    const bronzeDark = this.reg(gameMaterial(0x86552e, { roughness: 0.5, metalness: 0.5 }));
    const steel = this.reg(gameMaterial(0x9aa1a8, { roughness: 0.4, metalness: 0.55 }));
    const steelDark = this.reg(gameMaterial(0x5f666d, { roughness: 0.48, metalness: 0.5 }));
    const edge = this.reg(gameMaterial(0xe2e8ee, { roughness: 0.32, metalness: 0.5 }));
    const bone = this.reg(gameMaterial(0xe9dcc0, { roughness: 0.78 }));
    const feather = this.reg(gameMaterial(0xefe3c8, { roughness: 0.9 }));
    const darkWood = this.reg(gameMaterial(0x4f3829, { roughness: 0.95 }));
    const mouth = this.reg(gameMaterial(0x241816, { roughness: 1 }));
    const eye = this.reg(gameMaterial(0xffb347, { emissive: 0xff5a1a, emissiveIntensity: 2.1, roughness: 0.4 }));
    const emberRune = this.reg(gameMaterial(0xff7a3a, { emissive: 0xd13a1a, emissiveIntensity: 1.8, roughness: 0.4 }));

    this.restTorsoX = 0.16;
    this.restHeadX = -0.08;
    this.restArmLX = 0.12;
    this.restArmLZ = -0.18;
    this.restArmRX = -0.42;
    this.restArmRZ = 0.18;
    this.restClubX = 1.0;
    this.restLegZ = 0.05;
    this.torsoY = 0.6;

    const buildLeg = (side: -1 | 1): THREE.Group => {
      const leg = new THREE.Group();
      leg.position.set(side * 0.22, 0.6, 0);
      bossPart(leg, new THREE.CylinderGeometry(0.135, 0.115, 0.34, 6), clothDark, 0, -0.17, 0);
      bossPart(leg, new THREE.IcosahedronGeometry(0.1, 0), skinDark, 0, -0.35, 0.01);
      bossPart(leg, new THREE.CylinderGeometry(0.11, 0.095, 0.24, 6), skinDark, 0, -0.46, 0.01);
      bossPart(leg, new THREE.CylinderGeometry(0.12, 0.11, 0.1, 6), leather, 0, -0.55, 0.03);
      bossPart(leg, new THREE.IcosahedronGeometry(0.15, 0), leather, 0, -0.565, 0.08).scale.set(0.95, 0.52, 1.35);
      bossPart(leg, new THREE.OctahedronGeometry(0.08, 0), bronze, 0, -0.575, 0.24).scale.set(1.0, 0.6, 0.6);
      const kneeSpike = bossPart(leg, new THREE.ConeGeometry(0.05, 0.12, 5), bone, 0, -0.35, 0.12);
      kneeSpike.rotation.x = Math.PI / 2.2;
      return leg;
    };
    this.placeLeg(this.legL, buildLeg(-1));
    this.placeLeg(this.legR, buildLeg(1));

    // Broad muscular green torso with leather harness and brown loincloth.
    bossPart(this.torso, new THREE.IcosahedronGeometry(0.46, 1), skin, 0, 0.42, 0).scale.set(1.12, 1.05, 0.9);
    for (const side of [-1, 1] as const) {
      bossPart(this.torso, new THREE.IcosahedronGeometry(0.22, 0), skin, side * 0.2, 0.56, 0.3).scale.set(1.0, 0.75, 0.5);
      bossPart(this.torso, new THREE.CylinderGeometry(0.05, 0.055, 0.72, 5), leather, 0, 0.42, 0.41).rotation.z = side * 0.75;
      const tatter = bossPart(this.torso, new THREE.ConeGeometry(0.15, 0.46, 4), side > 0 ? cloth : clothDark, side * 0.22, -0.06, 0.25);
      tatter.rotation.x = Math.PI - 0.12;
      tatter.rotation.z = side * 0.2;
    }
    bossPart(this.torso, new THREE.IcosahedronGeometry(0.26, 0), skinDark, 0, 0.26, 0.3).scale.set(1.15, 0.7, 0.4);
    const belt = bossPart(this.torso, new THREE.CylinderGeometry(0.45, 0.47, 0.14, 8), leather, 0, 0.12, 0);
    belt.scale.z = 0.72;
    bossPart(this.torso, new THREE.OctahedronGeometry(0.12, 0), bronze, 0, 0.12, 0.36).scale.set(1.0, 1.0, 0.45);
    bossPart(this.torso, new THREE.OctahedronGeometry(0.05, 0), emberRune, 0, 0.12, 0.39).scale.z = 0.5;
    const loin = bossPart(this.torso, new THREE.ConeGeometry(0.17, 0.48, 4), cloth, 0, -0.08, 0.3);
    loin.rotation.x = Math.PI - 0.1;
    loin.scale.z = 0.35;
    const loinBack = bossPart(this.torso, new THREE.ConeGeometry(0.16, 0.44, 4), clothDark, 0, -0.06, -0.28);
    loinBack.rotation.x = Math.PI + 0.1;
    loinBack.scale.z = 0.35;
    const gorget = bossPart(this.torso, new THREE.TorusGeometry(0.3, 0.06, 4, 7), leather, 0, 0.82, 0.02);
    gorget.rotation.x = Math.PI / 2;
    bossPart(this.torso, new THREE.OctahedronGeometry(0.085, 0), bone, 0, 0.68, 0.36).scale.set(0.9, 1.3, 0.5);
    for (const side of [-1, 1] as const) {
      bossPart(this.torso, new THREE.OctahedronGeometry(0.07, 0), bronzeDark, side * 0.36, 0.5, 0.29).scale.z = 0.6;
    }

    this.head.position.set(0, 0.84, 0.04);
    bossPart(this.head, new THREE.CylinderGeometry(0.15, 0.2, 0.18, 6), skinDark, 0, 0, 0);
    bossPart(this.head, new THREE.IcosahedronGeometry(0.3, 1), skin, 0, 0.19, 0.02).scale.set(1.08, 0.98, 1.0);
    bossPart(this.head, new THREE.IcosahedronGeometry(0.2, 0), skinDark, 0, 0.03, 0.14).scale.set(1.25, 0.62, 1.0);
    bossPart(this.head, new THREE.OctahedronGeometry(0.1, 0), mouth, 0, 0.06, 0.26).scale.set(1.4, 0.4, 0.35);
    // Large goblin nose bridge and tip.
    bossPart(this.head, new THREE.IcosahedronGeometry(0.09, 0), skinDark, 0, 0.26, 0.28).scale.set(0.9, 0.8, 0.8);
    const nose = bossPart(this.head, new THREE.ConeGeometry(0.09, 0.3, 5), skinDark, 0, 0.2, 0.34);
    nose.rotation.x = Math.PI / 2;
    for (const side of [-1, 1] as const) {
      // Big pointed ears with inner cartilage.
      const ear = bossPart(this.head, new THREE.ConeGeometry(0.14, 0.66, 5), skin, side * 0.4, 0.24, -0.01);
      ear.rotation.z = side * 1.12;
      const innerEar = bossPart(this.head, new THREE.ConeGeometry(0.072, 0.44, 4), skinDark, side * 0.37, 0.23, 0.04);
      innerEar.rotation.z = side * 1.12;
      const tusk = bossPart(this.head, new THREE.ConeGeometry(0.055, 0.26, 5), bone, side * 0.15, 0.05, 0.3);
      tusk.rotation.x = -0.3;
      tusk.rotation.z = side * -0.18;
      bossPart(this.head, new THREE.OctahedronGeometry(0.062, 0), eye, side * 0.12, 0.25, 0.285).scale.set(1.15, 0.82, 0.55);
      const rotPart3 = bossPart(this.head, new THREE.OctahedronGeometry(0.09, 0), skinDark, side * 0.12, 0.325, 0.275);
      rotPart3.scale.set(1.4, 0.4, 0.5);
      rotPart3.rotation.z = -side * 0.34;
      // Bronze war-helm cheek guards with spikes.
      bossPart(this.head, new THREE.IcosahedronGeometry(0.1, 0), bronzeDark, side * 0.3, 0.14, 0.1).scale.set(0.8, 1.2, 1.4);
      bossPart(this.head, new THREE.ConeGeometry(0.05, 0.18, 4), bronze, side * 0.34, 0.16, 0.16).rotation.z = side * -0.9;
      // Curved war horns.
      const horn = bossPart(this.head, new THREE.ConeGeometry(0.075, 0.4, 5), bone, side * 0.38, 0.5, 0.02);
      horn.rotation.z = side * -0.62;
      horn.rotation.x = -0.12;
      const hornTip = bossPart(this.head, new THREE.ConeGeometry(0.05, 0.28, 5), bone, side * 0.58, 0.72, 0.0);
      hornTip.rotation.z = side * -0.2;
    }
    // Bronze war-helm dome, band and nasal bar.
    bossPart(this.head, new THREE.SphereGeometry(0.33, 8, 4, 0, TAU, 0, 1.45), bronze, 0, 0.23, 0).scale.set(1.04, 0.92, 1.04);
    bossPart(this.head, new THREE.CylinderGeometry(0.335, 0.345, 0.07, 8, 1, true), bronzeDark, 0, 0.255, 0);
    bossPart(this.head, new THREE.CylinderGeometry(0.035, 0.05, 0.26, 4), bronze, 0, 0.27, 0.31);
    bossPart(this.head, new THREE.ConeGeometry(0.07, 0.3, 5), bronzeDark, 0, 0.58, 0.02);
    // Feathered crest: a tall fan of pale feathers over the helm crest.
    const feathers: Array<[number, number, number, number, number, THREE.Material]> = [
      [0, 0.66, -0.08, -0.35, 0, feather], [-0.12, 0.6, -0.06, -0.35, 0.36, feather],
      [0.12, 0.6, -0.06, -0.35, -0.36, feather], [-0.22, 0.52, -0.04, -0.35, 0.66, cloth], [0.22, 0.52, -0.04, -0.35, -0.66, cloth],
    ];
    for (const [fx, fy, fz, rx, rz, mat] of feathers) {
      bossPart(this.head, new THREE.ConeGeometry(0.058, 0.6, 4), mat, fx, fy, fz).rotation.set(rx, 0, rz);
    }
    bossPart(this.head, new THREE.OctahedronGeometry(0.075, 0), bronzeDark, 0, 0.4, 0.03);

    for (const side of [-1, 1] as const) {
      const arm = side < 0 ? this.armL : this.armR;
      arm.position.set(side * 0.52, 0.68, 0);
      // Spiked bronze pauldrons: three stacked lames and bone spikes.
      bossPart(arm, new THREE.DodecahedronGeometry(0.28, 0), bronze, side * 0.03, 0.02, 0).scale.set(1.15, 0.9, 1.1);
      bossPart(arm, new THREE.IcosahedronGeometry(0.2, 0), bronzeDark, side * 0.07, 0.17, 0).scale.set(1.2, 0.6, 1.1);
      bossPart(arm, new THREE.CylinderGeometry(0.27, 0.3, 0.07, 8, 1, true), bronzeDark, side * 0.04, 0.06, 0);
      const spikes: Array<[number, number, number, number, number]> = [
        [side * 0.2, 0.22, 0, -side * 0.6, 0], [side * 0.12, 0.2, -0.14, 0, -0.6], [side * 0.12, 0.2, 0.14, 0, 0.6],
      ];
      for (const [sx, sy, sz, rz, rx] of spikes) {
        bossPart(arm, new THREE.ConeGeometry(0.07, 0.34, 5), bone, sx, sy, sz).rotation.set(rx, 0, rz);
      }
      // Muscular green arm with wrapped bracer and clawed hand.
      bossPart(arm, new THREE.IcosahedronGeometry(0.19, 0), skin, 0, -0.18, 0.02).scale.set(1.0, 1.15, 1.0);
      bossPart(arm, new THREE.CylinderGeometry(0.13, 0.11, 0.34, 6), skin, 0, -0.26, 0);
      bossPart(arm, new THREE.IcosahedronGeometry(0.1, 0), skinDark, 0, -0.44, 0.01);
      bossPart(arm, new THREE.CylinderGeometry(0.13, 0.105, 0.28, 6), leather, 0, -0.57, 0.03);
      bossPart(arm, new THREE.CylinderGeometry(0.13, 0.14, 0.075, 6, 1, true), bronze, 0, -0.52, 0.03);
      bossPart(arm, new THREE.ConeGeometry(0.055, 0.2, 4), bone, side * 0.16, -0.58, 0.04).rotation.z = side * -1.3;
      for (let k = -1; k <= 1; k++) {
        bossPart(arm, new THREE.ConeGeometry(0.035, 0.11, 4), bone, k * 0.065, -0.72, 0.2).rotation.x = 1.9;
      }
      bossPart(arm, new THREE.IcosahedronGeometry(0.15, 0), skinDark, 0, -0.74, 0.1).scale.set(1.05, 0.9, 1.05);
    }

    // Oversized jagged bronze cleaver with rune strip.
    this.club.position.set(0, -0.74, 0.12);
    bossPart(this.club, new THREE.CylinderGeometry(0.07, 0.085, 0.8, 6), darkWood, 0, 0.22, 0);
    for (const gy of [0.06, 0.24]) {
      bossPart(this.club, new THREE.CylinderGeometry(0.085, 0.095, 0.055, 6, 1, true), leather, 0, gy, 0);
    }
    bossPart(this.club, new THREE.IcosahedronGeometry(0.11, 0), bronze, 0, -0.18, 0);
    const guard = bossPart(this.club, new THREE.CylinderGeometry(0.06, 0.06, 0.48, 6), bronzeDark, 0, 0.6, 0);
    guard.rotation.z = Math.PI / 2;
    for (const side of [-1, 1] as const) {
      bossPart(this.club, new THREE.ConeGeometry(0.065, 0.24, 5), bone, side * 0.3, 0.64, 0).rotation.z = side * -0.7;
    }
    bossPart(this.club, new THREE.OctahedronGeometry(0.08, 0), emberRune, 0, 0.62, 0.1).scale.z = 0.5;
    bossPart(this.club, new THREE.IcosahedronGeometry(0.17, 0), bronzeDark, 0.05, 0.76, 0).scale.set(1.25, 0.8, 0.55);
    // Broad faceted cleaver plate, hooked top and a row of jagged teeth.
    bossPart(this.club, new THREE.DodecahedronGeometry(0.5, 0), steel, 0.13, 1.2, 0).scale.set(0.62, 1.32, 0.14);
    bossPart(this.club, new THREE.DodecahedronGeometry(0.34, 0), steel, 0.34, 1.5, 0).scale.set(0.5, 1.1, 0.15);
    const tip = bossPart(this.club, new THREE.ConeGeometry(0.22, 0.5, 4), steel, 0.14, 1.92, 0);
    tip.rotation.y = Math.PI / 4;
    tip.rotation.z = -0.14;
    const bevel = bossPart(this.club, new THREE.OctahedronGeometry(0.09, 0), edge, 0.36, 1.22, 0.02);
    bevel.scale.set(0.42, 4.2, 0.32);
    bevel.rotation.z = -0.05;
    const topBevel = bossPart(this.club, new THREE.OctahedronGeometry(0.07, 0), edge, 0.46, 1.56, 0.02);
    topBevel.scale.set(0.42, 2.2, 0.32);
    topBevel.rotation.z = -0.5;
    for (let i = 0; i < 4; i++) {
      bossPart(this.club, new THREE.ConeGeometry(0.075, 0.24, 4), steelDark, 0.46, 0.92 + i * 0.24, 0).rotation.z = -Math.PI / 2 * 0.95;
    }
    for (let i = 0; i < 3; i++) {
      bossPart(this.club, new THREE.ConeGeometry(0.07, 0.2, 4), steelDark, -0.2, 0.96 + i * 0.3, 0).rotation.z = Math.PI / 2 * 0.95;
    }
    for (const [ry, rz] of [[1.04, 0.14], [1.32, -0.08], [1.6, 0.16]] as const) {
      const rotPart4 = bossPart(this.club, new THREE.OctahedronGeometry(0.075, 0), emberRune, 0.1, ry, 0.075);
      rotPart4.scale.set(0.55, 1.5, 0.35);
      rotPart4.rotation.z = rz;
    }
  }

  // ---- Swamp Lich ----------------------------------------------------------
  private buildSwampLich(): void {
    const robe = this.reg(gameMaterial(0x173f35, { roughness: 0.96 }));
    const robeDark = this.reg(gameMaterial(0x1b2422, { roughness: 0.98 }));
    const robeTrim = this.reg(gameMaterial(0x2f6b58, { roughness: 0.9 }));
    const bone = this.reg(gameMaterial(0xcfd2bd, { roughness: 0.85 }));
    const boneDark = this.reg(gameMaterial(0x969b88, { roughness: 0.9 }));
    const wood = this.reg(gameMaterial(0x2b2925, { roughness: 0.95 }));
    const glow = this.reg(gameMaterial(0x4ade80, { emissive: 0x22c55e, emissiveIntensity: 2.4, roughness: 0.35 }));
    const glowSoft = this.reg(gameMaterial(0x34d399, { emissive: 0x16a34a, emissiveIntensity: 1.3, roughness: 0.5 }));
    const tatterMat = this.reg(gameMaterial(0x1f302c, { roughness: 0.98, side: THREE.DoubleSide }));

    this.torsoY = 0.9;
    this.hover = 0;
    this.restTorsoX = 0.06;
    this.restHeadX = 0.02;
    this.restArmLX = 0.14;
    this.restArmLZ = -0.22;
    this.restArmRX = -0.5;
    this.restArmRZ = 0.22;
    this.restClubX = 0.02;
    this.restLegZ = 0.05;

    // Floating tattered robe: layered open cones over a dark faceted core.
    bossPart(this.rig, new THREE.ConeGeometry(0.72, 1.15, 8, 1, true), robeDark, 0, 0.58, 0);
    bossPart(this.rig, new THREE.ConeGeometry(0.6, 0.8, 7, 1, true), robe, 0, 0.72, 0);
    bossPart(this.rig, new THREE.ConeGeometry(0.48, 0.86, 6), robeDark, 0, 0.52, 0).scale.z = 0.85;
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU + 0.3;
      const strip = bossPart(this.rig, new THREE.ConeGeometry(0.17, 0.56 + (i % 3) * 0.12, 4), tatterMat, Math.cos(a) * 0.46, 0.1, Math.sin(a) * 0.46);
      strip.rotation.x = Math.PI + Math.sin(a) * 0.24;
      strip.rotation.z = Math.cos(a) * 0.24;
    }
    bossPart(this.rig, new THREE.CylinderGeometry(0.47, 0.5, 0.08, 8, 1, true), robeTrim, 0, 1.0, 0);
    for (const [wx, wy, wz] of [[-0.56, 0.66, 0.18], [0.6, 0.54, -0.1]] as const) {
      bossPart(this.rig, new THREE.OctahedronGeometry(0.07, 0), glow, wx, wy, wz).scale.set(0.85, 1.5, 0.85);
    }

    // Leg groups are thin robe flaps that sway while drifting.
    this.placeLeg(this.legL, this.buildLichFlap(-1, robeDark));
    this.placeLeg(this.legR, this.buildLichFlap(1, robe));

    // Robed torso with exposed ribcage and amulet.
    const torsoRobe = bossPart(this.torso, new THREE.CylinderGeometry(0.34, 0.48, 0.62, 8), robe, 0, 0.28, 0);
    torsoRobe.scale.z = 0.88;
    bossPart(this.torso, new THREE.ConeGeometry(0.44, 0.3, 8, 1, true), robeTrim, 0, 0.58, 0);
    for (const side of [-1, 1] as const) {
      bossPart(this.torso, new THREE.IcosahedronGeometry(0.16, 0), robeTrim, side * 0.34, 0.56, 0).scale.set(1.1, 0.7, 1.0);
      const rag = bossPart(this.torso, new THREE.ConeGeometry(0.13, 0.5, 4), tatterMat, side * 0.36, 0.28, 0.05);
      rag.rotation.x = Math.PI;
      rag.rotation.z = side * 0.25;
    }
    const ragBack = bossPart(this.torso, new THREE.ConeGeometry(0.13, 0.5, 4), tatterMat, 0, 0.26, -0.28);
    ragBack.rotation.x = Math.PI;
    for (let i = 0; i < 3; i++) {
      const rib = bossPart(this.torso, new THREE.TorusGeometry(0.2 - i * 0.02, 0.032, 4, 5, Math.PI * 1.2), bone, 0, 0.2 + i * 0.13, 0.22);
      rib.rotation.set(Math.PI / 2, 0, -Math.PI * 0.1);
      rib.scale.z = 0.62;
    }
    bossPart(this.torso, new THREE.CylinderGeometry(0.035, 0.045, 0.42, 5), bone, 0, 0.36, 0.28);
    bossPart(this.torso, new THREE.OctahedronGeometry(0.1, 0), glow, 0, 0.42, 0.37).scale.z = 0.55;
    for (let i = 0; i < 4; i++) {
      bossPart(this.torso, new THREE.OctahedronGeometry(0.07, 0), boneDark, 0, 0.05 + i * 0.16, -0.31).scale.set(1.1, 0.75, 0.9);
    }

    this.head.position.set(0, 0.64, 0.04);
    bossPart(this.head, new THREE.CylinderGeometry(0.09, 0.12, 0.18, 6), bone, 0, 0, 0);
    bossPart(this.head, new THREE.IcosahedronGeometry(0.28, 1), bone, 0, 0.22, 0.04).scale.set(0.94, 1.04, 0.98);
    bossPart(this.head, new THREE.IcosahedronGeometry(0.16, 0), boneDark, 0, 0.06, 0.14).scale.set(1.05, 0.6, 0.9);
    for (let i = -1; i <= 1; i++) {
      bossPart(this.head, new THREE.ConeGeometry(0.02, 0.08, 4), bone, i * 0.05, 0.12, 0.26);
    }
    // Deep hood framing the skull, with a ragged peak and purple trim.
    bossPart(this.head, new THREE.ConeGeometry(0.46, 0.66, 8, 1, true), robe, 0, 0.34, -0.08);
    bossPart(this.head, new THREE.IcosahedronGeometry(0.33, 1), robeDark, 0, 0.26, -0.18).scale.set(1.12, 1.02, 0.72);
    const hoodPeak = bossPart(this.head, new THREE.ConeGeometry(0.2, 0.5, 6), robe, 0, 0.62, -0.16);
    hoodPeak.rotation.x = -0.5;
    const hoodRim = bossPart(this.head, new THREE.CylinderGeometry(0.33, 0.4, 0.14, 8, 1, true), robeTrim, 0, 0.3, 0.03);
    hoodRim.rotation.x = 0.2;
    for (const side of [-1, 1] as const) {
      bossPart(this.head, new THREE.OctahedronGeometry(0.1, 0), robeDark, side * 0.095, 0.24, 0.27).scale.set(1.15, 0.95, 0.4);
      bossPart(this.head, new THREE.OctahedronGeometry(0.048, 0), glow, side * 0.095, 0.24, 0.3).scale.z = 0.5;
    }
    const noseCavity = bossPart(this.head, new THREE.ConeGeometry(0.045, 0.11, 4), robeDark, 0, 0.12, 0.3);
    noseCavity.rotation.x = Math.PI;
    const beard = bossPart(this.head, new THREE.ConeGeometry(0.13, 0.44, 5), glowSoft, 0, -0.1, 0.24);
    beard.rotation.x = 0.24;
    beard.scale.z = 0.6;
    for (let i = 0; i < 5; i++) {
      const a = -0.9 + i * 0.45;
      const spike = bossPart(this.head, new THREE.ConeGeometry(0.055, 0.36 + (i === 2 ? 0.18 : 0), 4), boneDark, Math.sin(a) * 0.28, 0.5, 0.04 + Math.cos(a) * 0.2);
      spike.rotation.z = -Math.sin(a) * 0.4;
    }
    bossPart(this.head, new THREE.OctahedronGeometry(0.065, 0), glow, 0, 0.48, 0.3).scale.set(0.8, 1.2, 0.6);

    for (const side of [-1, 1] as const) {
      const arm = side < 0 ? this.armL : this.armR;
      arm.position.set(side * 0.4, 0.6, 0);
      const sleeve = bossPart(arm, new THREE.ConeGeometry(0.17, 0.56, 6), robe, 0, -0.22, 0.02);
      sleeve.rotation.x = 0.1;
      bossPart(arm, new THREE.IcosahedronGeometry(0.15, 0), robeTrim, 0, 0.02, 0).scale.set(1.2, 0.7, 1.1);
      const sleeve2 = bossPart(arm, new THREE.ConeGeometry(0.13, 0.36, 5), robeDark, 0, -0.36, 0.06);
      sleeve2.rotation.x = 0.1;
      bossPart(arm, new THREE.CylinderGeometry(0.13, 0.15, 0.055, 6, 1, true), glowSoft, 0, -0.37, 0.05);
      bossPart(arm, new THREE.CylinderGeometry(0.055, 0.045, 0.34, 5), bone, 0, -0.48, 0.08);
      bossPart(arm, new THREE.IcosahedronGeometry(0.08, 0), boneDark, 0, -0.7, 0.12).scale.set(1.1, 0.8, 1.0);
      for (let k = -1; k <= 1; k++) {
        const finger = bossPart(arm, new THREE.ConeGeometry(0.026, 0.2, 4), bone, k * 0.055, -0.8, 0.16);
        finger.rotation.x = 0.5 + k * 0.1;
        finger.rotation.z = k * 0.2;
      }
      const thumb = bossPart(arm, new THREE.ConeGeometry(0.026, 0.15, 4), bone, side * 0.09, -0.72, 0.16);
      thumb.rotation.z = side * -0.7;
    }

    // Gnarled staff crowned with a skull, green orb and clawing prongs.
    this.club.position.set(0, -0.68, 0.12);
    bossPart(this.club, new THREE.CylinderGeometry(0.045, 0.06, 1.85, 6), wood, 0, 0.62, 0);
    for (let i = 0; i < 3; i++) {
      bossPart(this.club, new THREE.OctahedronGeometry(0.06, 0), wood, i % 2 === 0 ? 0.045 : -0.045, 0.3 + i * 0.5, 0).scale.set(0.8, 1.3, 0.8);
    }
    bossPart(this.club, new THREE.CylinderGeometry(0.06, 0.07, 0.06, 6, 1, true), robeTrim, 0, 0.94, 0);
    for (const side of [-1, 1] as const) {
      const prong = bossPart(this.club, new THREE.ConeGeometry(0.05, 0.36, 5), wood, side * 0.14, 1.44, 0);
      prong.rotation.z = side * -0.55;
    }
    // Skull finial.
    bossPart(this.club, new THREE.IcosahedronGeometry(0.18, 1), bone, 0, 1.62, 0.04).scale.set(0.95, 1.05, 0.95);
    bossPart(this.club, new THREE.IcosahedronGeometry(0.1, 0), boneDark, 0, 1.5, 0.12).scale.set(1.0, 0.6, 0.9);
    for (const side of [-1, 1] as const) {
      bossPart(this.club, new THREE.OctahedronGeometry(0.045, 0), glow, side * 0.065, 1.66, 0.19).scale.z = 0.5;
      const wisp = bossPart(this.club, new THREE.OctahedronGeometry(0.05, 0), glow, side * 0.21, 1.76, 0.1);
      wisp.scale.set(0.85, 1.5, 0.85);
    }
    // Glowing orb cradled above the skull in four bone claws.
    bossPart(this.club, new THREE.IcosahedronGeometry(0.13, 0), glow, 0, 1.9, 0.02);
    bossPart(this.club, new THREE.ConeGeometry(0.1, 0.34, 5), glowSoft, 0, 2.06, 0);
    for (let i = 0; i < 4; i++) {
      const a = i * (TAU / 4) + Math.PI / 4;
      const claw = bossPart(this.club, new THREE.ConeGeometry(0.035, 0.24, 4), boneDark, Math.cos(a) * 0.15, 1.9, 0.02 + Math.sin(a) * 0.15);
      claw.rotation.set(Math.sin(a) * 0.55, 0, -Math.cos(a) * 0.55);
    }

    // Green ground aura.
    const aura = new THREE.Mesh(
      new THREE.RingGeometry(0.66, 0.86, 26),
      new THREE.MeshBasicMaterial({ color: 0x55ffb0, transparent: true, opacity: 0.3, depthWrite: false, toneMapped: false, fog: false, side: THREE.DoubleSide }),
    );
    aura.rotation.x = -Math.PI / 2;
    aura.position.y = 0.07;
    this.root.add(aura);
  }

  private buildLichFlap(side: -1 | 1, material: THREE.Material): THREE.Group {
    const leg = new THREE.Group();
    leg.position.set(side * 0.24, 0.98, -0.02);
    const flap = bossPart(leg, new THREE.ConeGeometry(0.2, 0.9, 5), material, 0, -0.42, 0);
    flap.rotation.x = Math.PI;
    bossPart(leg, new THREE.ConeGeometry(0.12, 0.6, 4), material, side * 0.12, -0.32, 0.06).rotation.x = Math.PI;
    return leg;
  }

  // ---- Ember Dragon --------------------------------------------------------
  private buildEmberDragon(): void {
    const scale = this.reg(gameMaterial(0x2b2729, { roughness: 0.88 }));
    const scaleHot = this.reg(gameMaterial(0x4a3d38, { roughness: 0.84 }));
    const scaleDark = this.reg(gameMaterial(0x1a181a, { roughness: 0.92 }));
    const belly = this.reg(gameMaterial(0x3a2f2b, { roughness: 0.88 }));
    const bellyEmber = this.reg(gameMaterial(0xea580c, { emissive: 0xea580c, emissiveIntensity: 1.5, roughness: 0.55 }));
    const coreGlow = this.reg(gameMaterial(0xfb923c, { emissive: 0xf97316, emissiveIntensity: 2.5, roughness: 0.35 }));
    const hornMat = this.reg(gameMaterial(0xb9a98f, { roughness: 0.78 }));
    const hornDark = this.reg(gameMaterial(0x3a332f, { roughness: 0.82 }));
    const membrane = this.reg(gameMaterial(0x332420, { roughness: 0.9, side: THREE.DoubleSide }));
    const membraneEmber = this.reg(gameMaterial(0xf97316, { emissive: 0xea580c, emissiveIntensity: 1.3, roughness: 0.6, side: THREE.DoubleSide }));
    const eye = this.reg(gameMaterial(0xffd35a, { emissive: 0xff7a1a, emissiveIntensity: 2.6, roughness: 0.35 }));
    const tooth = this.reg(gameMaterial(0xf2e6cc, { roughness: 0.8 }));

    this.torsoY = 0.82;
    this.restTorsoX = -0.08;
    this.restHeadX = 0.12;
    this.restArmLX = 0.12;
    this.restArmLZ = -0.14;
    this.restArmRX = -0.28;
    this.restArmRZ = 0.14;
    this.restClubX = 0.3;
    this.restLegZ = 0.04;

    // Rear legs: faceted thigh, charcoal shin, clawed foot with spur.
    const buildBackLeg = (side: -1 | 1): THREE.Group => {
      const leg = new THREE.Group();
      leg.position.set(side * 0.4, 0.74, -0.34);
      bossPart(leg, new THREE.IcosahedronGeometry(0.27, 0), scale, side * 0.02, -0.02, 0).scale.set(0.9, 1.0, 1.15);
      bossPart(leg, new THREE.CylinderGeometry(0.16, 0.13, 0.42, 6), scaleDark, side * 0.1, -0.38, 0.04);
      bossPart(leg, new THREE.IcosahedronGeometry(0.2, 0), scaleDark, side * 0.14, -0.72, 0.12).scale.set(1.0, 0.85, 1.15);
      for (let i = -1; i <= 1; i++) {
        const claw = bossPart(leg, new THREE.ConeGeometry(0.055, 0.24, 5), hornMat, side * 0.14 + i * 0.09, -0.86, 0.32);
        claw.rotation.x = Math.PI / 2.3;
      }
      const spur = bossPart(leg, new THREE.ConeGeometry(0.07, 0.24, 5), hornDark, side * 0.22, -0.34, -0.14);
      spur.rotation.x = -0.8;
      bossPart(leg, new THREE.OctahedronGeometry(0.1, 0), scaleHot, side * 0.1, -0.48, 0.2).scale.set(1.1, 1.4, 0.4);
      return leg;
    };
    this.placeLeg(this.legL, buildBackLeg(-1));
    this.placeLeg(this.legR, buildBackLeg(1));

    // Horizontal dragon body: crimson back, charcoal belly, glowing magma plates.
    bossPart(this.torso, new THREE.IcosahedronGeometry(0.62, 1), scale, 0, 0.12, -0.12).scale.set(0.96, 0.9, 1.42);
    bossPart(this.torso, new THREE.IcosahedronGeometry(0.5, 0), belly, 0, -0.04, 0.08).scale.set(0.74, 0.7, 1.25);
    for (let i = 0; i < 5; i++) {
      bossPart(this.torso, new THREE.OctahedronGeometry(0.2 - i * 0.02, 0), i % 2 === 0 ? bellyEmber : coreGlow, 0, -0.26 + i * 0.03, 0.44 - i * 0.24).scale.set(1.25, 0.5, 0.8);
    }
    bossPart(this.torso, new THREE.IcosahedronGeometry(0.17, 0), coreGlow, 0, 0.2, 0.36).scale.set(1.1, 0.95, 0.7);
    for (const [hx, hy, hz] of [[-0.26, 0.14, 0.34], [0.26, 0.14, 0.34], [-0.18, 0.3, 0.32], [0.18, 0.3, 0.32]] as const) {
      const rotPart5 = bossPart(this.torso, new THREE.OctahedronGeometry(0.085, 0), scaleDark, hx, hy, hz);
      rotPart5.scale.set(1.6, 0.5, 0.6);
      rotPart5.rotation.z = hx < 0 ? -0.35 : 0.35;
    }
    for (let i = 0; i < 6; i++) {
      const spine = bossPart(this.torso, new THREE.ConeGeometry(0.09, 0.34 - i * 0.02, 5), i < 2 ? hornMat : scaleDark, 0, 0.68 - i * 0.03, 0.5 - i * 0.26);
      spine.rotation.x = -0.32;
    }
    for (let i = 0; i < 2; i++) {
      const tip = bossPart(this.torso, new THREE.ConeGeometry(0.05, 0.2, 4), membraneEmber, 0, 0.92 - i * 0.03, 0.47 - i * 0.28);
      tip.rotation.x = -0.5;
    }
    // Flank scale rows along both sides.
    for (let i = 0; i < 4; i++) {
      const z = 0.34 - i * 0.3;
      for (const side of [-1, 1] as const) {
        const flank = bossPart(this.torso, new THREE.ConeGeometry(0.14, 0.24, 4), i % 2 === 0 ? scaleHot : scaleDark, side * 0.54, 0.22 - i * 0.02, z);
        flank.rotation.z = side * -1.15;
        flank.rotation.x = 0.2;
      }
    }

    // Tail sweeping behind with dorsal spikes and an ember spade.
    const tail = new THREE.Group();
    tail.position.set(0, 0.04, -0.86);
    this.torso.add(tail);
    let tailZ = 0;
    let tailY = 0;
    let tailRadius = 0.3;
    for (let i = 0; i < 4; i++) {
      const segment = bossPart(tail, new THREE.ConeGeometry(tailRadius, 0.62, 6), i % 2 === 0 ? scale : scaleDark, 0, tailY, tailZ - 0.28);
      segment.rotation.x = -Math.PI / 2 - 0.14 * i;
      segment.rotation.z = Math.sin(i * 1.3) * 0.08;
      tailZ -= 0.28;
      tailY += 0.03 * i;
      tailRadius *= 0.8;
    }
    const tailSpade = bossPart(tail, new THREE.OctahedronGeometry(0.22, 0), membraneEmber, 0, tailY, tailZ - 0.2);
    tailSpade.scale.set(1.1, 0.25, 1.5);
    const tailTip = bossPart(tail, new THREE.ConeGeometry(0.14, 0.4, 5), membraneEmber, 0, tailY, tailZ - 0.42);
    tailTip.rotation.x = -Math.PI / 2;
    for (let i = 0; i < 4; i++) {
      const tSpine = bossPart(tail, new THREE.ConeGeometry(0.075 - i * 0.01, 0.26 - i * 0.025, 4), hornMat, 0, 0.28 - i * 0.03, -0.2 - i * 0.38);
      tSpine.rotation.x = -0.72;
    }
    for (const side of [-1, 1] as const) {
      const barb = bossPart(tail, new THREE.ConeGeometry(0.05, 0.18, 4), membraneEmber, side * 0.1, tailY + 0.02, -0.5);
      barb.rotation.z = side * 1.2;
    }

    // Neck and head.
    this.head.position.set(0, 0.28, 0.72);
    const neck = bossPart(this.head, new THREE.CylinderGeometry(0.24, 0.34, 0.66, 7), scale, 0, 0.14, 0.18);
    neck.rotation.x = 0.72;
    for (let i = 0; i < 3; i++) {
      const neckSpine = bossPart(this.head, new THREE.ConeGeometry(0.07, 0.24, 5), hornMat, 0, 0.24 + i * 0.15, 0.06 + i * 0.11);
      neckSpine.rotation.x = -0.55;
    }
    for (let i = 0; i < 2; i++) {
      const rotPart6 = bossPart(this.head, new THREE.OctahedronGeometry(0.12, 0), bellyEmber, 0, 0.02 + i * 0.14, 0.38 + i * 0.12);
      rotPart6.scale.set(1.1, 0.7, 0.5);
      rotPart6.rotation.x = 0.72;
    }
    bossPart(this.head, new THREE.DodecahedronGeometry(0.36, 0), scale, 0, 0.42, 0.56).scale.set(0.94, 0.82, 1.18);
    const snout = bossPart(this.head, new THREE.CylinderGeometry(0.17, 0.23, 0.5, 6), scaleDark, 0, 0.36, 0.9);
    snout.rotation.x = Math.PI / 2;
    bossPart(this.head, new THREE.OctahedronGeometry(0.1, 0), scaleHot, 0, 0.48, 0.9).scale.set(0.8, 0.5, 2.2);
    bossPart(this.head, new THREE.IcosahedronGeometry(0.17, 0), belly, 0, 0.24, 0.88).scale.set(0.85, 0.42, 1.4);
    for (const side of [-1, 1] as const) {
      bossPart(this.head, new THREE.OctahedronGeometry(0.075, 0), eye, side * 0.24, 0.47, 0.8).scale.set(0.65, 0.8, 1.15);
      const rotPart7 = bossPart(this.head, new THREE.OctahedronGeometry(0.1, 0), scaleDark, side * 0.24, 0.56, 0.76);
      rotPart7.scale.set(1.6, 0.5, 1.4);
      rotPart7.rotation.z = -side * 0.26;
      // Swept-back horns: main cone, dark tip, smaller secondary horn and cheek spur.
      const hornMain = bossPart(this.head, new THREE.CylinderGeometry(0.05, 0.085, 0.44, 5), hornMat, side * 0.22, 0.68, 0.36);
      hornMain.rotation.x = -0.94;
      hornMain.rotation.z = side * -0.18;
      const hornTip = bossPart(this.head, new THREE.ConeGeometry(0.05, 0.46, 5), hornDark, side * 0.28, 0.86, 0.06);
      hornTip.rotation.x = -1.5;
      hornTip.rotation.z = side * -0.4;
      const hornSmall = bossPart(this.head, new THREE.ConeGeometry(0.055, 0.34, 5), hornMat, side * 0.26, 0.48, 0.34);
      hornSmall.rotation.x = -1.08;
      hornSmall.rotation.z = side * -0.3;
      const cheek = bossPart(this.head, new THREE.ConeGeometry(0.07, 0.26, 5), hornDark, side * 0.3, 0.36, 0.64);
      cheek.rotation.z = side * -1.2;
      bossPart(this.head, new THREE.OctahedronGeometry(0.03, 0), eye, side * 0.1, 0.4, 1.16);
      for (let i = 0; i < 2; i++) {
        const fang = bossPart(this.head, new THREE.ConeGeometry(0.035, 0.16, 4), tooth, side * (0.1 + i * 0.035), 0.29, 0.84 + i * 0.13);
        fang.rotation.x = Math.PI;
      }
    }
    bossPart(this.head, new THREE.ConeGeometry(0.07, 0.4, 5), hornMat, 0, 0.7, 0.5).rotation.x = -0.62;
    const centerTip = bossPart(this.head, new THREE.ConeGeometry(0.05, 0.3, 4), hornDark, 0, 0.94, 0.32);
    centerTip.rotation.x = -1.05;
    bossPart(this.head, new THREE.OctahedronGeometry(0.12, 0), scaleHot, 0, 0.64, 0.66).scale.set(0.7, 0.5, 1.8);

    // Spread leathery wings: arm bone, triangular membrane, finger ribs and glowing tears.
    for (const side of [-1, 1] as const) {
      const wing = new THREE.Group();
      wing.position.set(side * 0.42, 0.46, 0.06);
      this.torso.add(wing);
      const armBone = bossPart(wing, new THREE.CylinderGeometry(0.075, 0.1, 1.78, 5), scaleDark, side * 0.77, 0.24, -0.08);
      armBone.rotation.z = side * -1.05;
      armBone.rotation.y = side * -0.18;
      const positions = new Float32Array([
        0, 0, 0,
        side * 1.49, 0.48, -0.12,
        side * 2.2, 0.02, 0.16,
        side * 1.37, -0.46, 0.08,
        side * 0.62, -0.26, -0.05,
      ]);
      // Double-sided triangle fan: the baked skin material is single-sided.
      const indices = [0, 1, 2, 0, 2, 3, 0, 3, 4, 0, 2, 1, 0, 3, 2, 0, 4, 3];
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      geo.setIndex(indices);
      geo.computeVertexNormals();
      bossPart(wing, geo, membrane, 0, 0, 0);
      const tear = bossPart(wing, new THREE.OctahedronGeometry(0.07, 0), membraneEmber, side * 1.1, 0.02, 0.06);
      tear.scale.set(0.35, 3.2, 0.3);
      tear.rotation.z = side * -0.98;
      const tear2 = bossPart(wing, new THREE.OctahedronGeometry(0.07, 0), membraneEmber, side * 0.66, 0.08, 0.02);
      tear2.scale.set(0.3, 2.4, 0.3);
      tear2.rotation.z = side * -0.56;
      const bar = bossPart(wing, new THREE.CylinderGeometry(0.04, 0.055, 1.05, 4), scaleDark, side * 1.31, -0.1, 0.08);
      bar.rotation.z = side * 0.6;
      bar.rotation.y = side * -0.2;
      const barTip = bossPart(wing, new THREE.ConeGeometry(0.055, 0.2, 4), hornDark, side * 1.57, 0.2, 0.06);
      barTip.rotation.z = side * 0.2;
      const thumbClaw = bossPart(wing, new THREE.ConeGeometry(0.05, 0.22, 5), hornMat, side * 0.14, 0.36, 0.02);
      thumbClaw.rotation.x = -0.6;
      this.addWing(wing, wing.rotation.z, wing.rotation.y, side);
    }

    // Front legs / arms with claws and molten shoulder spikes.
    for (const side of [-1, 1] as const) {
      const arm = side < 0 ? this.armL : this.armR;
      arm.position.set(side * 0.46, 0.02, 0.36);
      bossPart(arm, new THREE.IcosahedronGeometry(0.25, 0), scale, 0, 0, 0).scale.set(0.9, 1.0, 1.1);
      bossPart(arm, new THREE.CylinderGeometry(0.14, 0.17, 0.44, 6), scaleDark, side * 0.06, -0.28, 0.06);
      bossPart(arm, new THREE.CylinderGeometry(0.13, 0.15, 0.32, 6), scale, side * 0.1, -0.58, 0.1);
      bossPart(arm, new THREE.IcosahedronGeometry(0.19, 0), scaleDark, side * 0.12, -0.78, 0.2).scale.set(1.05, 0.8, 1.2);
      for (let i = -1; i <= 1; i++) {
        const claw = bossPart(arm, new THREE.ConeGeometry(0.055, 0.26, 5), hornMat, side * 0.12 + i * 0.09, -0.84, 0.38);
        claw.rotation.x = Math.PI / 2.3;
      }
      const spike = bossPart(arm, new THREE.ConeGeometry(0.085, 0.34, 5), membraneEmber, side * 0.16, 0.2, -0.06);
      spike.rotation.z = side * -0.5;
      const elbowSpur = bossPart(arm, new THREE.ConeGeometry(0.055, 0.22, 4), hornDark, side * 0.14, -0.44, -0.08);
      elbowSpur.rotation.z = side * -1.2;
      const rotPart8 = bossPart(arm, new THREE.OctahedronGeometry(0.065, 0), membraneEmber, side * 0.08, 0.12, 0.12);
      rotPart8.scale.set(0.8, 1.4, 0.8);
      rotPart8.rotation.x = 0.6;
    }

    // Molten ember orb clutched in the right claw (attack focus).
    this.club.position.set(0, -0.86, 0.24);
    bossPart(this.club, new THREE.IcosahedronGeometry(0.16, 1), bellyEmber, 0, 0.02, 0.24);
    bossPart(this.club, new THREE.IcosahedronGeometry(0.09, 0), coreGlow, 0, 0.02, 0.27);
    for (const [fx, fy, fz] of [[0.14, 0.1, 0.34], [-0.12, 0.06, 0.36], [0.02, 0.16, 0.4]] as const) {
      bossPart(this.club, new THREE.TetrahedronGeometry(0.055, 0), eye, fx, fy, fz);
    }
  }

  // ---- Chaos Titan (Wilderness endgame boss) -------------------------------
  private buildChaosTitan(): void {
    const obsidian = this.reg(gameMaterial(0x1d1824, { roughness: 0.86 }));
    const armor = this.reg(gameMaterial(0x3a2c44, { roughness: 0.62, metalness: 0.38 }));
    const armorEdge = this.reg(gameMaterial(0x5a4468, { roughness: 0.5, metalness: 0.45 }));
    const ember = this.reg(gameMaterial(0xb46bff, { emissive: 0x7a2ff0, emissiveIntensity: 2.1, roughness: 0.38 }));
    const emberBright = this.reg(gameMaterial(0xe0b3ff, { emissive: 0x9b4dff, emissiveIntensity: 2.4, roughness: 0.35 }));
    const gold = this.reg(gameMaterial(0xa892c4, { roughness: 0.48, metalness: 0.35 }));
    const crimson = this.reg(gameMaterial(0x2a1d45, { roughness: 0.94 }));
    const crimsonDark = this.reg(gameMaterial(0x171026, { roughness: 0.95 }));
    const voidMat = this.reg(gameMaterial(0x0d0a12, { roughness: 0.96 }));

    this.restTorsoX = 0.14;
    this.restHeadX = -0.08;
    this.restArmLX = 0.14;
    this.restArmLZ = -0.24;
    this.restArmRX = -0.44;
    this.restArmRZ = 0.22;
    this.restClubX = 1.05;
    this.restLegZ = 0.07;
    this.torsoY = 0.74;

    const buildLeg = (side: -1 | 1): THREE.Group => {
      const leg = new THREE.Group();
      leg.position.set(side * 0.29, 0.72, 0);
      bossPart(leg, new THREE.CylinderGeometry(0.17, 0.21, 0.44, 6), obsidian, 0, -0.24, 0);
      bossPart(leg, new THREE.OctahedronGeometry(0.16, 0), armor, 0, -0.14, 0.19).scale.set(1.15, 1.5, 0.5);
      bossPart(leg, new THREE.ConeGeometry(0.06, 0.2, 4), armorEdge, side * 0.2, -0.26, 0.02).rotation.z = side * -0.9;
      bossPart(leg, new THREE.IcosahedronGeometry(0.2, 0), armor, 0, -0.46, 0.08).scale.set(1.05, 1.0, 0.82);
      const kneeSpike = bossPart(leg, new THREE.ConeGeometry(0.085, 0.28, 5), gold, 0, -0.46, 0.34);
      kneeSpike.rotation.x = Math.PI / 2;
      bossPart(leg, new THREE.CylinderGeometry(0.17, 0.14, 0.4, 6), armor, 0, -0.66, 0.03);
      bossPart(leg, new THREE.OctahedronGeometry(0.06, 0), emberBright, 0, -0.64, 0.2).scale.set(0.6, 2.6, 0.4);
      bossPart(leg, new THREE.IcosahedronGeometry(0.22, 0), obsidian, 0, -0.88, 0.1).scale.set(1.05, 0.6, 1.4);
      const toe = bossPart(leg, new THREE.ConeGeometry(0.1, 0.3, 5), armorEdge, 0, -0.9, 0.4);
      toe.rotation.x = Math.PI / 2;
      const tasset = bossPart(leg, new THREE.ConeGeometry(0.14, 0.36, 4), crimson, side * 0.22, -0.2, 0.12);
      tasset.rotation.x = Math.PI;
      tasset.rotation.z = side * 0.15;
      bossPart(leg, new THREE.OctahedronGeometry(0.14, 0), armor, side * 0.26, -0.12, 0.02).scale.set(0.5, 1.6, 1.0);
      return leg;
    };
    this.placeLeg(this.legL, buildLeg(-1));
    this.placeLeg(this.legR, buildLeg(1));

    // Obsidian-and-crimson cuirass with a glowing violet core and rune cracks.
    bossPart(this.torso, new THREE.DodecahedronGeometry(0.56, 0), armor, 0, 0.46, 0).scale.set(1.08, 1.0, 0.82);
    for (const side of [-1, 1] as const) {
      bossPart(this.torso, new THREE.IcosahedronGeometry(0.26, 0), armor, side * 0.25, 0.64, 0.26).scale.set(1.05, 0.9, 0.5);
    }
    bossPart(this.torso, new THREE.OctahedronGeometry(0.22, 0), ember, 0, 0.5, 0.4).scale.set(1.0, 1.25, 0.5);
    bossPart(this.torso, new THREE.OctahedronGeometry(0.12, 0), emberBright, 0, 0.5, 0.46);
    const cracks: Array<[number, number, number, number]> = [
      [0.2, 0.64, 0.42, 0.6], [-0.2, 0.64, 0.42, -0.6], [0.26, 0.44, 0.4, -0.5],
      [-0.26, 0.44, 0.4, 0.5], [0.14, 0.32, 0.38, 0.45], [-0.14, 0.32, 0.38, -0.45],
    ];
    for (const [cx, cy, cz, rz] of cracks) {
      const rotPart9 = bossPart(this.torso, new THREE.OctahedronGeometry(0.055, 0), ember, cx, cy, cz);
      rotPart9.scale.set(0.5, 2.0, 0.35);
      rotPart9.rotation.z = rz;
    }
    // Flared obsidian collar and armored gorget.
    bossPart(this.torso, new THREE.ConeGeometry(0.42, 0.26, 8, 1, true), obsidian, 0, 0.86, 0).rotation.x = Math.PI;
    bossPart(this.torso, new THREE.CylinderGeometry(0.3, 0.36, 0.1, 8, 1, true), armorEdge, 0, 0.92, 0.02);
    bossPart(this.torso, new THREE.CylinderGeometry(0.4, 0.34, 0.22, 8), obsidian, 0, 0.08, 0).scale.z = 0.8;
    bossPart(this.torso, new THREE.CylinderGeometry(0.42, 0.44, 0.09, 8, 1, true), armorEdge, 0, 0.1, 0);
    bossPart(this.torso, new THREE.OctahedronGeometry(0.12, 0), gold, 0, 0.1, 0.34).scale.set(1.2, 1.0, 0.5);
    bossPart(this.torso, new THREE.OctahedronGeometry(0.06, 0), ember, 0, 0.1, 0.37);
    // Tattered crimson waist cloth front and back.
    const frontCloth = bossPart(this.torso, new THREE.ConeGeometry(0.18, 0.62, 4), crimson, 0, -0.2, 0.3);
    frontCloth.rotation.x = Math.PI;
    frontCloth.scale.z = 0.3;
    const backCloth = bossPart(this.torso, new THREE.ConeGeometry(0.24, 0.68, 4), crimsonDark, 0, -0.22, -0.32);
    backCloth.rotation.x = Math.PI;
    backCloth.scale.z = 0.3;
    bossPart(this.torso, new THREE.ConeGeometry(0.28, 0.5, 4), armor, 0, -0.16, -0.34).rotation.x = Math.PI;
    for (const side of [-1, 1] as const) {
      const sideCloth = bossPart(this.torso, new THREE.ConeGeometry(0.15, 0.52, 4), side > 0 ? crimson : crimsonDark, side * 0.24, -0.16, 0.22);
      sideCloth.rotation.x = Math.PI;
      sideCloth.rotation.z = side * 0.12;
      // Massive spiked pauldrons (torso mounted).
      bossPart(this.torso, new THREE.DodecahedronGeometry(0.36, 0), armor, side * 0.66, 0.82, 0).scale.set(1.1, 0.88, 1.02);
      bossPart(this.torso, new THREE.IcosahedronGeometry(0.26, 0), armorEdge, side * 0.68, 1.0, 0).scale.set(1.15, 0.6, 1.0);
      const spikes: Array<[number, number, number, number, number]> = [
        [side * 0.86, 1.16, 0, -side * 0.5, 0], [side * 0.74, 1.28, -0.22, -side * 0.34, -0.35],
        [side * 0.76, 1.22, 0.24, -side * 0.8, 0.35],
      ];
      for (const [px, py, pz, rz, rx] of spikes) {
        bossPart(this.torso, new THREE.ConeGeometry(0.11, 0.5, 5), gold, px, py, pz).rotation.set(rx, 0, rz);
      }
      bossPart(this.torso, new THREE.OctahedronGeometry(0.08, 0), ember, side * 0.66, 0.78, 0.34).scale.set(1.0, 1.4, 0.5);
      const rotPart10 = bossPart(this.torso, new THREE.OctahedronGeometry(0.07, 0), emberBright, side * 0.42, 0.46, 0.36);
      rotPart10.scale.set(0.8, 1.8, 0.4);
      rotPart10.rotation.z = side * 0.2;
    }
    for (const side of [-1, 1] as const) {
      const collarSpike = bossPart(this.torso, new THREE.ConeGeometry(0.08, 0.34, 4), gold, side * 0.2, 0.92, -0.2);
      collarSpike.rotation.x = -0.5;
      collarSpike.rotation.z = side * -0.3;
    }

    // Horned helm with a void face plate, violet eyes and crown spikes.
    this.head.position.set(0, 0.96, 0.08);
    bossPart(this.head, new THREE.CylinderGeometry(0.16, 0.2, 0.2, 6), obsidian, 0, 0, 0);
    bossPart(this.head, new THREE.DodecahedronGeometry(0.3, 0), obsidian, 0, 0.18, 0.02).scale.set(1.0, 0.95, 0.98);
    bossPart(this.head, new THREE.IcosahedronGeometry(0.28, 0), armor, 0, 0.34, 0).scale.set(1.08, 0.55, 1.02);
    bossPart(this.head, new THREE.CylinderGeometry(0.31, 0.34, 0.08, 8, 1, true), armorEdge, 0, 0.3, 0.01);
    bossPart(this.head, new THREE.IcosahedronGeometry(0.24, 0), voidMat, 0, 0.12, 0.2).scale.set(0.95, 0.75, 0.5);
    for (const side of [-1, 1] as const) {
      bossPart(this.head, new THREE.OctahedronGeometry(0.08, 0), ember, side * 0.11, 0.16, 0.3).scale.set(1.35, 0.75, 0.5);
      bossPart(this.head, new THREE.OctahedronGeometry(0.045, 0), emberBright, side * 0.11, 0.16, 0.33);
      // Large curved horns: obsidian base and pale-violet tip, plus a smaller cheek horn.
      const horn = bossPart(this.head, new THREE.ConeGeometry(0.12, 0.5, 6), obsidian, side * 0.3, 0.44, 0);
      horn.rotation.z = side * -0.72;
      horn.rotation.x = -0.2;
      const hornTip = bossPart(this.head, new THREE.ConeGeometry(0.07, 0.42, 5), armorEdge, side * 0.54, 0.72, -0.04);
      hornTip.rotation.z = side * -0.2;
      hornTip.rotation.x = -0.3;
      const sideHorn = bossPart(this.head, new THREE.ConeGeometry(0.08, 0.34, 5), ember, side * 0.24, 0.3, 0.16);
      sideHorn.rotation.z = side * -0.5;
    }
    bossPart(this.head, new THREE.ConeGeometry(0.065, 0.3, 5), gold, 0, 0.6, 0.02);
    for (const side of [-1, 1] as const) {
      bossPart(this.head, new THREE.ConeGeometry(0.055, 0.24, 5), gold, side * 0.12, 0.56, 0).rotation.z = side * -0.3;
    }
    for (let i = -1; i <= 1; i++) {
      bossPart(this.head, new THREE.ConeGeometry(0.035, 0.14, 4), gold, i * 0.075, -0.03, 0.28).rotation.x = Math.PI;
    }
    bossPart(this.head, new THREE.OctahedronGeometry(0.08, 0), ember, 0, 0.42, 0.3).scale.set(0.85, 1.25, 0.6);

    // Colossal gauntlets with violet rune veins and knuckle spikes.
    const runeBlade = (parent: THREE.Object3D, bladeScale: number): void => {
      bossPart(parent, new THREE.CylinderGeometry(0.075, 0.09, 0.62, 6), obsidian, 0, 0.14, 0);
      for (const gy of [0.04, 0.2]) {
        bossPart(parent, new THREE.CylinderGeometry(0.095, 0.1, 0.05, 6, 1, true), gold, 0, gy, 0);
      }
      bossPart(parent, new THREE.OctahedronGeometry(0.15, 0), gold, 0, -0.2, 0).scale.set(0.9, 1.2, 0.9);
      bossPart(parent, new THREE.OctahedronGeometry(0.075, 0), emberBright, 0, -0.2, 0.1).scale.z = 0.5;
      const cross = bossPart(parent, new THREE.CylinderGeometry(0.075, 0.075, 0.86, 6), gold, 0, 0.46, 0);
      cross.rotation.z = Math.PI / 2;
      for (const side of [-1, 1] as const) {
        bossPart(parent, new THREE.ConeGeometry(0.09, 0.34, 5), gold, side * 0.52, 0.5, 0).rotation.z = side * -0.7;
        bossPart(parent, new THREE.ConeGeometry(0.07, 0.3, 4), ember, side * 0.38, 0.62, 0).rotation.z = side * -0.25;
        // Glowing rune edge strips along both blade edges.
        const edgeStrip = bossPart(parent, new THREE.OctahedronGeometry(0.07, 0), ember, side * 0.145, 1.24, 0.03);
        edgeStrip.scale.set(0.4, 8.5 * bladeScale, 0.4);
        edgeStrip.rotation.z = side * 0.015;
        for (let i = 0; i < 2; i++) {
          bossPart(parent, new THREE.ConeGeometry(0.05, 0.16, 4), gold, side * 0.2, 0.76 + i * 0.3, 0).rotation.z = side * -Math.PI / 2 * 0.95;
        }
      }
      bossPart(parent, new THREE.OctahedronGeometry(0.13, 0), ember, 0, 0.46, 0.19).scale.set(1.1, 0.9, 0.5);
      const mainBlade = bossPart(parent, new THREE.CylinderGeometry(0.1, 0.17, 1.5 * bladeScale, 4), obsidian, 0, 1.26, 0);
      mainBlade.rotation.y = Math.PI / 4;
      mainBlade.scale.z = 0.3;
      const innerBlade = bossPart(parent, new THREE.CylinderGeometry(0.06, 0.12, 1.44 * bladeScale, 4), armorEdge, 0, 1.26, 0.01);
      innerBlade.rotation.y = Math.PI / 4;
      innerBlade.scale.z = 0.36;
      const bladeTip = bossPart(parent, new THREE.ConeGeometry(0.17, 0.5, 4), obsidian, 0, 2.26 * bladeScale, 0);
      bladeTip.rotation.y = Math.PI / 4;
      bladeTip.scale.z = 0.3;
      const glowTip = bossPart(parent, new THREE.ConeGeometry(0.07, 0.34, 4), emberBright, 0, 2.3 * bladeScale, 0.02);
      glowTip.rotation.y = Math.PI / 4;
      glowTip.scale.z = 0.3;
      for (let i = 0; i < 3; i++) {
        bossPart(parent, new THREE.OctahedronGeometry(0.05, 0), emberBright, 0, 0.86 + i * 0.38, 0.07).scale.set(1.1, 1.4, 0.35);
      }
    };

    for (const side of [-1, 1] as const) {
      const arm = side < 0 ? this.armL : this.armR;
      arm.position.set(side * 0.68, 0.76, 0);
      bossPart(arm, new THREE.IcosahedronGeometry(0.3, 0), armor, side * 0.04, 0, 0).scale.set(1.16, 0.92, 1.08);
      bossPart(arm, new THREE.IcosahedronGeometry(0.22, 0), armorEdge, side * 0.08, 0.16, 0).scale.set(1.2, 0.6, 1.1);
      bossPart(arm, new THREE.ConeGeometry(0.085, 0.32, 5), gold, side * 0.26, 0.26, 0).rotation.z = side * -0.7;
      bossPart(arm, new THREE.ConeGeometry(0.08, 0.3, 4), gold, side * 0.2, -0.32, -0.12).rotation.z = side * -1.15;
      bossPart(arm, new THREE.CylinderGeometry(0.16, 0.2, 0.46, 6), obsidian, 0, -0.27, 0);
      bossPart(arm, new THREE.CylinderGeometry(0.2, 0.25, 0.4, 6), armor, 0, -0.62, 0.04);
      bossPart(arm, new THREE.CylinderGeometry(0.21, 0.23, 0.06, 6, 1, true), ember, 0, -0.5, 0.03);
      bossPart(arm, new THREE.OctahedronGeometry(0.06, 0), emberBright, 0, -0.62, 0.28).scale.set(0.6, 2.6, 0.35);
      bossPart(arm, new THREE.IcosahedronGeometry(0.28, 0), voidMat, 0, -0.88, 0.08).scale.set(1.12, 0.96, 1.12);
      for (let k = -1; k <= 1; k++) {
        bossPart(arm, new THREE.ConeGeometry(0.06, 0.2, 4), gold, k * 0.14, -0.98, 0.3).rotation.x = 1.9;
      }
      if (side < 0) {
        // Left-hand twin rune blade, carried in the off hand.
        const bladeL = new THREE.Group();
        bladeL.position.set(0, -0.88, 0.12);
        arm.add(bladeL);
        runeBlade(bladeL, 0.92);
      }
    }

    // Right-hand rune greatsword (attack weapon pivot).
    this.club.position.set(0, -0.88, 0.12);
    runeBlade(this.club, 1.0);
  }

  private placeLeg(target: THREE.Group, built: THREE.Group): void {
    target.position.copy(built.position);
    for (const child of [...built.children]) {
      target.add(child);
    }
  }

  private resetRig(): void {
    this.rig.position.set(0, this.hover, 0);
    this.rig.rotation.set(0, 0, 0);
    this.torso.position.set(0, this.torsoY, 0);
    this.torso.rotation.set(this.restTorsoX, 0, 0);
    this.head.rotation.set(this.restHeadX, 0, 0);
    this.legL.rotation.set(0, 0, -this.restLegZ);
    this.legR.rotation.set(0, 0, this.restLegZ);
    this.armL.rotation.set(this.restArmLX, 0, this.restArmLZ);
    this.armR.rotation.set(this.restArmRX, 0, this.restArmRZ);
    this.club.rotation.set(this.restClubX, 0, 0);
    for (const wing of this.wings) {
      wing.group.rotation.z = wing.baseZ;
      wing.group.rotation.y = wing.baseY;
    }
  }

  /** Layers a real rigged GLB over the procedural fallback body. */
  private attachGltfModel(): void {
    const spec = BOSS_GLTF_MODELS[this.def.model];
    if (!spec) return;
    const key = spec.keys.find((candidate) => hasGltf(candidate));
    if (!key) return;
    try {
      const scale = BOSS_SCALES[this.def.model] ?? this.def.scale;
      const actor = new GltfActor(key, {
        height: spec.baseHeight * scale,
        yaw: spec.yaw ?? 0,
        tint: spec.tint,
        tintStrength: spec.tintStrength,
        hideBuiltIn: spec.hideBuiltIn,
        clips: spec.clips,
        // Skeleton Mage/Warrior ship no embedded clips; reuse KayKit Rig_Medium.
        extraAnimations: getSharedRigClips('medium'),
        name: `BossGltf-${this.def.id}`,
      });
      // GltfActor grounds every rig on y = 0; the fallback rig is hidden.
      actor.group.position.y = 0;
      this.root.add(actor.group);
      this.rig.visible = false;
      this.gltf = actor;
      this.gltfState = 'idle';
      if (this.def.model === 'mossGiant') this.decorateMossGiant(actor);
      if (this.def.model === 'stoneGolem') this.decorateStoneGolem(actor);
      if (this.def.model === 'goblinWarlord') this.decorateGoblinWarlord(actor);
      if (this.def.model === 'swampLich') this.decorateSwampLich(actor);
      if (this.def.model === 'chaosTitan') this.decorateVoidHerald(actor);
      // Eliminate any stray built-in hair crests (e.g. the Orc blue mohawk) under a helm.
      if (this.def.model === 'goblinWarlord') {
        actor.model.traverse((object) => {
          if (object instanceof THREE.Mesh && /mohawk|hair|crest|plume/i.test(object.name)) object.visible = false;
        });
      }
      actor.play('idle', { fade: 0, restart: true });
    } catch {
      this.gltf = undefined;
      this.rig.visible = true;
    }
  }

  /** Weathered mossy forest-stone and bark armor, emerald runes and an oak war-club. */
  private decorateMossGiant(actor: GltfActor): void {
    const bark = gameMaterial(0x5c4732, { roughness: 0.98 });
    const barkDark = gameMaterial(0x3d2f23, { roughness: 1 });
    const moss = gameMaterial(0x3b5e36, { roughness: 0.96 });
    const mossLight = gameMaterial(0x4f7a45, { roughness: 0.95 });
    const stone = gameMaterial(0x69717a, { roughness: 0.98 });
    const rune = gameMaterial(0x10b981, { emissive: 0x10b981, emissiveIntensity: 1.9, roughness: 0.35 });
    const runeBright = gameMaterial(0x6ee7b7, { emissive: 0x34d399, emissiveIntensity: 2.3, roughness: 0.32 });

    const armor = new THREE.Group();
    armor.name = 'MossGiantBarkArmor';
    bossPart(armor, new THREE.DodecahedronGeometry(0.75, 0), bark, 0, 0, 0).scale.set(1.45, 1.05, 0.72);
    bossPart(armor, new THREE.DodecahedronGeometry(0.6, 0), stone, 0, 0.08, 0.38).scale.set(1.15, 0.9, 0.55);
    bossPart(armor, new THREE.IcosahedronGeometry(0.55, 0), moss, 0, 0.62, -0.14).scale.set(1.75, 0.6, 1.05);
    for (const side of [-1, 1] as const) {
      bossPart(armor, new THREE.DodecahedronGeometry(0.46, 0), barkDark, side * 0.96, 0.5, 0).scale.set(1.2, 0.88, 1.1);
      bossPart(armor, new THREE.IcosahedronGeometry(0.38, 0), mossLight, side * 0.98, 0.8, -0.04).scale.set(1.25, 0.48, 1.05);
      bossPart(armor, new THREE.ConeGeometry(0.11, 0.55, 5), barkDark, side * 1.18, 0.78, 0).rotation.z = side * -0.55;
      const runeShard = bossPart(armor, new THREE.OctahedronGeometry(0.13, 0), side < 0 ? rune : runeBright, side * 0.38, 0.1, 0.62);
      runeShard.scale.set(0.8, 1.75, 0.35);
      bossPart(armor, new THREE.OctahedronGeometry(0.1, 0), mossLight, side * 0.22, 0.6, 0.55).scale.set(1.6, 0.5, 0.5);
    }
    // Glowing emerald heart-rune framed by bark claws.
    bossPart(armor, new THREE.OctahedronGeometry(0.24, 0), rune, 0, 0.16, 0.64).scale.set(0.9, 1.25, 0.45);
    bossPart(armor, new THREE.OctahedronGeometry(0.11, 0), runeBright, 0, 0.16, 0.72).scale.set(0.8, 1.2, 0.4);
    actor.attachGear(['spine', 'chest', 'Spine2', 'Torso'], armor, { fit: 2.55 });

    const club = new THREE.Group();
    club.name = 'MossGiantOakClub';
    bossPart(club, new THREE.CylinderGeometry(0.12, 0.16, 2.2, 7), barkDark, 0, 1.0, 0);
    for (const gy of [0.3, 0.75, 1.25]) bossPart(club, new THREE.CylinderGeometry(0.17, 0.17, 0.1, 7, 1, true), bark, 0, gy, 0);
    bossPart(club, new THREE.DodecahedronGeometry(0.68, 0), bark, 0, 2.35, 0).scale.set(1.18, 1.42, 1.05);
    bossPart(club, new THREE.IcosahedronGeometry(0.58, 0), moss, 0.06, 2.82, 0).scale.set(1.15, 0.52, 1.05);
    for (const side of [-1, 1] as const) {
      bossPart(club, new THREE.ConeGeometry(0.12, 0.46, 5), barkDark, side * 0.58, 2.45, 0).rotation.z = side * -1.05;
      bossPart(club, new THREE.ConeGeometry(0.08, 0.32, 4), barkDark, side * 0.2, 3.08, 0.12).rotation.x = 0.4;
      const runeStrip = bossPart(club, new THREE.OctahedronGeometry(0.11, 0), runeBright, side * 0.34, 2.38, 0.62);
      runeStrip.scale.set(0.65, 1.9, 0.35);
    }
    bossPart(club, new THREE.OctahedronGeometry(0.18, 0), rune, 0, 2.48, 0.71).scale.set(0.85, 1.25, 0.42);
    actor.attachGear(['handslot.r', 'hand.r', 'LowerArm.R', 'Palm.R'], club, { fit: 3.9 });
  }

  /** Broad granite shoulders, craggy slate plates and a glowing amber mineral core. */
  private decorateStoneGolem(actor: GltfActor): void {
    const rock = gameMaterial(0x69717a, { roughness: 0.98 });
    const rockDark = gameMaterial(0x3f454d, { roughness: 1 });
    const rockLight = gameMaterial(0x8a939d, { roughness: 0.96 });
    const amber = gameMaterial(0xf59e0b, { emissive: 0xf59e0b, emissiveIntensity: 2.3, roughness: 0.35 });
    const amberBright = gameMaterial(0xfde68a, { emissive: 0xfbbf24, emissiveIntensity: 2.6, roughness: 0.3 });
    const armor = new THREE.Group();
    armor.name = 'StoneGolemGraniteArmor';
    bossPart(armor, new THREE.DodecahedronGeometry(0.72, 0), rock, 0, 0, 0).scale.set(1.35, 1.0, 0.72);
    bossPart(armor, new THREE.IcosahedronGeometry(0.56, 0), rockDark, 0, 0.48, -0.06).scale.set(1.55, 0.64, 0.9);
    for (const side of [-1, 1] as const) {
      bossPart(armor, new THREE.DodecahedronGeometry(0.52, 0), rockLight, side * 0.98, 0.52, 0).scale.set(1.15, 0.92, 1.15);
      bossPart(armor, new THREE.IcosahedronGeometry(0.38, 0), rockDark, side * 1.06, 0.82, -0.02).scale.set(1.12, 0.5, 1.05);
      const spike = bossPart(armor, new THREE.OctahedronGeometry(0.12, 0), rock, side * 1.12, 1.12, 0);
      spike.scale.set(0.75, 2.1, 0.75);
      spike.rotation.z = side * -0.42;
      // Heavy stone fist armor on the outer arm sockets.
      bossPart(armor, new THREE.DodecahedronGeometry(0.42, 0), rockDark, side * 1.34, -0.42, 0.08).scale.set(1.05, 1.0, 1.08);
      bossPart(armor, new THREE.IcosahedronGeometry(0.3, 0), rock, side * 1.38, -0.78, 0.16);
    }
    // Amber-gold mineral core with radiating cracks.
    bossPart(armor, new THREE.TorusGeometry(0.26, 0.075, 6, 12), rockDark, 0, 0.02, 0.58);
    bossPart(armor, new THREE.OctahedronGeometry(0.25, 0), amber, 0, 0.02, 0.62).scale.set(0.9, 1.2, 0.5);
    bossPart(armor, new THREE.OctahedronGeometry(0.12, 0), amberBright, 0, 0.02, 0.68).scale.set(0.8, 1.2, 0.45);
    for (const [cx, cy, rz] of [[0.32, 0.28, 0.72], [-0.32, 0.28, -0.72], [0.28, -0.26, -0.62], [-0.28, -0.26, 0.62], [0, 0.44, 0.05]] as const) {
      const crack = bossPart(armor, new THREE.OctahedronGeometry(0.07, 0), amber, cx, cy, 0.61);
      crack.scale.set(0.5, 2.4, 0.35);
      crack.rotation.z = rz;
    }
    actor.attachGear(['Torso', 'Body1', 'spine', 'chest', 'Spine2'], armor, { fit: 3.15 });
  }

  /** Heavy dark-iron and bronze plate, horned gold-edged helm and spiked battleaxe. */
  private decorateGoblinWarlord(actor: GltfActor): void {
    const iron = gameMaterial(0x3f454d, { roughness: 0.46, metalness: 0.55 });
    const ironDark = gameMaterial(0x23272d, { roughness: 0.56, metalness: 0.5 });
    const bronze = gameMaterial(0x9a6a34, { roughness: 0.44, metalness: 0.55 });
    const gold = gameMaterial(0xd4a63c, { roughness: 0.38, metalness: 0.6 });
    const leather = gameMaterial(0x2f1f16, { roughness: 0.92 });
    const bone = gameMaterial(0xd9c9a3, { roughness: 0.72 });
    const ember = gameMaterial(0xf97316, { emissive: 0xf97316, emissiveIntensity: 1.8, roughness: 0.35 });
    const armor = new THREE.Group();
    armor.name = 'GoblinWarlordArmor';
    bossPart(armor, new THREE.DodecahedronGeometry(0.62, 0), iron, 0, 0, 0).scale.set(1.42, 1.12, 0.72);
    bossPart(armor, new THREE.DodecahedronGeometry(0.45, 0), bronze, 0, 0.02, 0.36).scale.set(1.25, 0.92, 0.42);
    bossPart(armor, new THREE.CylinderGeometry(0.5, 0.55, 0.24, 8), leather, 0, -0.48, 0).scale.z = 0.72;
    for (let i = 0; i < 3; i++) {
      bossPart(armor, new THREE.BoxGeometry(0.5, 0.08, 0.14), i % 2 === 0 ? bronze : ironDark, 0, 0.26 - i * 0.22, 0.54);
    }
    bossPart(armor, new THREE.OctahedronGeometry(0.14, 0), gold, 0, 0.12, 0.58).scale.set(1.0, 1.25, 0.45);
    bossPart(armor, new THREE.OctahedronGeometry(0.07, 0), ember, 0, 0.12, 0.63).scale.set(0.8, 1.1, 0.4);
    for (const side of [-1, 1] as const) {
      // Layered iron/bronze pauldrons with spikes.
      bossPart(armor, new THREE.DodecahedronGeometry(0.48, 0), ironDark, side * 0.98, 0.46, 0).scale.set(1.18, 0.86, 1.08);
      bossPart(armor, new THREE.IcosahedronGeometry(0.38, 0), bronze, side * 1.0, 0.76, 0).scale.set(1.15, 0.6, 1.02);
      bossPart(armor, new THREE.BoxGeometry(0.34, 0.14, 0.56), iron, side * 1.1, 0.94, 0);
      for (let i = 0; i < 3; i++) {
        const spike = bossPart(armor, new THREE.ConeGeometry(0.1, 0.5, 5), i === 1 ? bronze : iron, side * (1.06 + i * 0.14), 1.2 - i * 0.08, (i - 1) * 0.26);
        spike.rotation.z = side * -(0.32 + i * 0.2);
      }
      bossPart(armor, new THREE.OctahedronGeometry(0.1, 0), ember, side * 0.42, 0.02, 0.58).scale.set(0.6, 2.0, 0.35);
    }
    actor.attachGear(['spine', 'chest', 'Spine2', 'Torso'], armor, { fit: 2.55 });

    const helm = new THREE.Group();
    helm.name = 'GoblinWarlordHornedHelm';
    bossPart(helm, new THREE.IcosahedronGeometry(0.5, 1), ironDark, 0, 0.12, 0).scale.set(1.05, 0.94, 1.04);
    bossPart(helm, new THREE.CylinderGeometry(0.51, 0.54, 0.16, 10, 1, true), bronze, 0, 0.04, 0);
    bossPart(helm, new THREE.BoxGeometry(0.22, 0.46, 0.1), iron, 0, 0.06, 0.46);
    bossPart(helm, new THREE.BoxGeometry(0.7, 0.1, 0.14), gold, 0, 0.38, 0.38);
    bossPart(helm, new THREE.OctahedronGeometry(0.13, 0), gold, 0, 0.46, 0.42).scale.set(0.85, 1.35, 0.45);
    for (const side of [-1, 1] as const) {
      bossPart(helm, new THREE.IcosahedronGeometry(0.2, 0), bronze, side * 0.42, -0.02, 0.18).scale.set(0.65, 1.1, 1.0);
      const horn = bossPart(helm, new THREE.CylinderGeometry(0.07, 0.13, 0.62, 6), bone, side * 0.52, 0.42, 0);
      horn.rotation.z = side * -0.72;
      horn.rotation.x = -0.14;
      bossPart(helm, new THREE.CylinderGeometry(0.085, 0.085, 0.12, 6, 1, true), gold, side * 0.48, 0.3, 0);
      const hornTip = bossPart(helm, new THREE.ConeGeometry(0.075, 0.48, 6), bone, side * 0.8, 0.68, -0.04);
      hornTip.rotation.z = side * -0.32;
      hornTip.rotation.x = -0.12;
      bossPart(helm, new THREE.ConeGeometry(0.07, 0.34, 5), iron, side * 0.26, 0.42, 0.12).rotation.z = side * -0.5;
    }
    actor.attachGear(['head', 'Head'], helm, { fit: 1.58, seat: true });

    const axe = new THREE.Group();
    axe.name = 'GoblinWarlordBattleaxe';
    bossPart(axe, new THREE.CylinderGeometry(0.06, 0.08, 2.5, 7), leather, 0, 0.9, 0);
    for (const gy of [0.1, 0.75, 1.45]) bossPart(axe, new THREE.CylinderGeometry(0.095, 0.095, 0.1, 7, 1, true), bronze, 0, gy, 0);
    bossPart(axe, new THREE.OctahedronGeometry(0.14, 0), bronze, 0, 0.02, 0);
    bossPart(axe, new THREE.ConeGeometry(0.09, 0.34, 5), gold, 0, 2.25, 0);
    bossPart(axe, new THREE.DodecahedronGeometry(0.72, 0), iron, 0.24, 1.85, 0).scale.set(0.9, 1.15, 0.17);
    bossPart(axe, new THREE.DodecahedronGeometry(0.46, 0), bronze, 0.42, 1.9, 0.01).scale.set(0.65, 0.95, 0.17);
    bossPart(axe, new THREE.DodecahedronGeometry(0.52, 0), ironDark, -0.18, 1.85, 0).scale.set(0.72, 1.1, 0.16);
    const axeTip = bossPart(axe, new THREE.ConeGeometry(0.26, 0.62, 4), iron, 0.24, 2.56, 0);
    axeTip.rotation.z = -0.1;
    axeTip.scale.z = 0.32;
    for (let i = 0; i < 4; i++) {
      const spike = bossPart(axe, new THREE.ConeGeometry(0.08, 0.3, 4), bone, 0.72, 1.4 + i * 0.3, 0);
      spike.rotation.z = -Math.PI / 2;
    }
    for (let i = 0; i < 3; i++) {
      const rune = bossPart(axe, new THREE.OctahedronGeometry(0.08, 0), ember, 0.18 + (i - 1) * 0.16, 1.9, 0.12);
      rune.scale.set(0.55, 1.8, 0.32);
      rune.rotation.z = (i - 1) * 0.32;
    }
    actor.attachGear(['handslot.r', 'LowerArm.R', 'Palm.R', 'hand.r'], axe, { fit: 3.35 });
  }

  /** Dark-emerald and charcoal hooded necromancer robes, toxic-green eyes and skull staff. */
  private decorateSwampLich(actor: GltfActor): void {
    const robe = gameMaterial(0x173f35, { roughness: 0.96 });
    const charcoal = gameMaterial(0x1b2422, { roughness: 0.98 });
    const trim = gameMaterial(0x2f6b58, { roughness: 0.9 });
    const bone = gameMaterial(0xcfd2bd, { roughness: 0.84 });
    const darkWood = gameMaterial(0x2b2925, { roughness: 0.95 });
    const toxic = gameMaterial(0x22c55e, { emissive: 0x22c55e, emissiveIntensity: 2.4, roughness: 0.32 });
    const toxicBright = gameMaterial(0x86efac, { emissive: 0x4ade80, emissiveIntensity: 2.6, roughness: 0.3 });
    const armor = new THREE.Group();
    armor.name = 'SwampLichRobes';
    bossPart(armor, new THREE.CylinderGeometry(0.38, 0.62, 1.2, 9), charcoal, 0, -0.12, 0).scale.z = 0.88;
    bossPart(armor, new THREE.ConeGeometry(0.62, 1.2, 9, 1, true), robe, 0, -0.42, 0);
    bossPart(armor, new THREE.CylinderGeometry(0.48, 0.58, 0.22, 9, 1, true), trim, 0, 0.28, 0);
    bossPart(armor, new THREE.ConeGeometry(0.46, 0.36, 8, 1, true), robe, 0, 0.62, 0);
    bossPart(armor, new THREE.BoxGeometry(0.22, 0.9, 0.08), trim, 0, -0.36, 0.5);
    for (const side of [-1, 1] as const) {
      const mantle = bossPart(armor, new THREE.IcosahedronGeometry(0.32, 0), charcoal, side * 0.52, 0.42, 0);
      mantle.scale.set(1.15, 0.72, 1.05);
      mantle.rotation.z = side * -0.2;
      const tatter = bossPart(armor, new THREE.ConeGeometry(0.18, 0.85, 4), side < 0 ? robe : charcoal, side * 0.38, -0.34, 0.16);
      tatter.rotation.x = Math.PI + side * 0.12;
      const back = bossPart(armor, new THREE.ConeGeometry(0.22, 0.98, 4), charcoal, side * 0.26, -0.36, -0.34);
      back.rotation.x = Math.PI;
      const rune = bossPart(armor, new THREE.OctahedronGeometry(0.08, 0), toxic, side * 0.42, 0.12, 0.42);
      rune.scale.set(0.7, 1.8, 0.35);
    }
    actor.attachGear(['spine', 'chest', 'Spine2', 'Torso'], armor, { fit: 2.25 });

    const hood = new THREE.Group();
    hood.name = 'SwampLichHood';
    bossPart(hood, new THREE.SphereGeometry(0.48, 10, 7, 0, TAU, 0, Math.PI * 0.68), robe, 0, 0.16, -0.06).scale.set(1.08, 1.06, 1.08);
    bossPart(hood, new THREE.IcosahedronGeometry(0.42, 1), charcoal, 0, 0.14, -0.2).scale.set(1.05, 0.96, 0.72);
    bossPart(hood, new THREE.CylinderGeometry(0.43, 0.52, 0.18, 9, 1, true), trim, 0, 0.0, 0.02);
    const peak = bossPart(hood, new THREE.ConeGeometry(0.24, 0.62, 7), robe, 0, 0.62, -0.2);
    peak.rotation.x = -0.5;
    for (const side of [-1, 1] as const) {
      bossPart(hood, new THREE.OctahedronGeometry(0.085, 0), toxic, side * 0.14, 0.18, 0.39).scale.set(1.25, 0.8, 0.45);
      bossPart(hood, new THREE.OctahedronGeometry(0.04, 0), toxicBright, side * 0.14, 0.18, 0.43).scale.set(1.1, 0.75, 0.4);
      bossPart(hood, new THREE.ConeGeometry(0.07, 0.3, 4), charcoal, side * 0.45, 0.2, 0.12).rotation.z = side * -1.2;
    }
    bossPart(hood, new THREE.OctahedronGeometry(0.075, 0), toxic, 0, 0.48, 0.2).scale.set(0.6, 1.5, 0.4);
    actor.attachGear(['head', 'Head'], hood, { fit: 1.18, seat: true });

    const staff = new THREE.Group();
    staff.name = 'SwampLichSkullStaff';
    bossPart(staff, new THREE.CylinderGeometry(0.055, 0.075, 2.7, 6), darkWood, 0, 1.05, 0);
    for (let i = 0; i < 4; i++) {
      bossPart(staff, new THREE.OctahedronGeometry(0.07, 0), darkWood, i % 2 === 0 ? 0.055 : -0.055, 0.35 + i * 0.55, 0).scale.set(0.8, 1.35, 0.8);
    }
    bossPart(staff, new THREE.CylinderGeometry(0.08, 0.09, 0.08, 6, 1, true), trim, 0, 1.85, 0);
    for (const side of [-1, 1] as const) {
      const prong = bossPart(staff, new THREE.ConeGeometry(0.07, 0.52, 5), darkWood, side * 0.2, 2.48, 0);
      prong.rotation.z = side * -0.55;
    }
    // Skull finial with toxic-green eye sockets and cradled orb.
    bossPart(staff, new THREE.IcosahedronGeometry(0.27, 1), bone, 0, 2.66, 0.05).scale.set(0.95, 1.05, 0.95);
    bossPart(staff, new THREE.IcosahedronGeometry(0.15, 0), bone, 0, 2.52, 0.16).scale.set(1.0, 0.62, 0.9);
    for (const side of [-1, 1] as const) {
      bossPart(staff, new THREE.OctahedronGeometry(0.06, 0), toxic, side * 0.1, 2.72, 0.27).scale.set(1.2, 0.8, 0.5);
      bossPart(staff, new THREE.OctahedronGeometry(0.03, 0), toxicBright, side * 0.1, 2.72, 0.31).scale.set(1.1, 0.7, 0.45);
    }
    bossPart(staff, new THREE.IcosahedronGeometry(0.19, 0), toxic, 0, 2.96, 0.02);
    bossPart(staff, new THREE.OctahedronGeometry(0.1, 0), toxicBright, 0, 2.96, 0.14).scale.set(0.8, 1.4, 0.5);
    actor.attachGear(['handslot.r', 'hand.r', 'LowerArm.R', 'Palm.R'], staff, { fit: 3.5 });
  }

  /** Black-and-violet paladin rune plate, flowing shadow cape and void greatsword. */
  private decorateVoidHerald(actor: GltfActor): void {
    const obsidian = gameMaterial(0x171222, { roughness: 0.62, metalness: 0.38 });
    const plate = gameMaterial(0x2e2252, { roughness: 0.52, metalness: 0.42 });
    const plateEdge = gameMaterial(0x6d4bd8, { roughness: 0.42, metalness: 0.42 });
    const gold = gameMaterial(0xb9a1ff, { roughness: 0.42, metalness: 0.5 });
    const voidGlow = gameMaterial(0x8b5cf6, { emissive: 0x8b5cf6, emissiveIntensity: 2.4, roughness: 0.32 });
    const voidBright = gameMaterial(0xc4b5fd, { emissive: 0xa78bfa, emissiveIntensity: 2.6, roughness: 0.3 });
    const armor = new THREE.Group();
    armor.name = 'VoidHeraldRunePlate';
    bossPart(armor, new THREE.DodecahedronGeometry(0.62, 0), plate, 0, 0, 0).scale.set(1.4, 1.08, 0.74);
    bossPart(armor, new THREE.DodecahedronGeometry(0.48, 0), obsidian, 0, 0.04, 0.38).scale.set(1.15, 0.95, 0.48);
    bossPart(armor, new THREE.CylinderGeometry(0.46, 0.52, 0.2, 8), obsidian, 0, -0.46, 0).scale.z = 0.78;
    bossPart(armor, new THREE.OctahedronGeometry(0.17, 0), voidGlow, 0, 0.1, 0.6).scale.set(0.9, 1.25, 0.45);
    bossPart(armor, new THREE.OctahedronGeometry(0.09, 0), voidBright, 0, 0.1, 0.66).scale.set(0.8, 1.15, 0.4);
    for (const side of [-1, 1] as const) {
      bossPart(armor, new THREE.DodecahedronGeometry(0.46, 0), plate, side * 0.96, 0.5, 0).scale.set(1.18, 0.86, 1.08);
      bossPart(armor, new THREE.DodecahedronGeometry(0.36, 0), plateEdge, side * 1.0, 0.8, 0).scale.set(1.12, 0.6, 1.02);
      for (let i = 0; i < 3; i++) {
        const spike = bossPart(armor, new THREE.ConeGeometry(0.1, 0.56, 5), i === 1 ? voidBright : gold, side * (1.06 + i * 0.14), 1.12 - i * 0.08, (i - 1) * 0.24);
        spike.rotation.z = side * -(0.48 + i * 0.2);
      }
      for (let i = 0; i < 3; i++) {
        const rune = bossPart(armor, new THREE.OctahedronGeometry(0.09, 0), voidBright, side * 0.42, 0.3 - i * 0.24, 0.58);
        rune.scale.set(0.55, 1.9, 0.35);
        rune.rotation.z = side * 0.3;
      }
    }
    actor.attachGear(['spine', 'chest', 'Spine2', 'Torso'], armor, { fit: 2.5 });

    // Crowned rune helm over the Knight helm.
    const crown = new THREE.Group();
    crown.name = 'VoidHeraldCrown';
    bossPart(crown, new THREE.CylinderGeometry(0.46, 0.5, 0.16, 9, 1, true), obsidian, 0, 0, 0);
    bossPart(crown, new THREE.BoxGeometry(0.68, 0.1, 0.16), voidBright, 0, 0.08, 0.38);
    for (let i = -2; i <= 2; i++) {
      const height = 0.86 - Math.abs(i) * 0.14;
      const prong = bossPart(crown, new THREE.ConeGeometry(0.085, height, 4), i === 0 ? voidBright : obsidian, i * 0.18, 0.08 + height / 2, -0.02);
      prong.rotation.z = i * -0.1;
      bossPart(crown, new THREE.OctahedronGeometry(0.06, 0), voidGlow, i * 0.18, 0.28, 0.22);
    }
    actor.attachGear(['head', 'Head'], crown, { fit: 1.05, seat: true });

    // Flowing shadow cape with violet rune trim.
    const cape = new THREE.Group();
    cape.name = 'VoidHeraldShadowCape';
    const capeMat = gameMaterial(0x120d1c, { roughness: 0.9, side: THREE.DoubleSide });
    const trimMat = gameMaterial(0x5b3fc4, { emissive: 0x4c1d95, emissiveIntensity: 0.9, roughness: 0.55, side: THREE.DoubleSide });
    const rows: Array<[number, number, number]> = [[0, 0.48, -0.02], [-0.45, 0.62, -0.1], [-1.0, 0.58, -0.18], [-1.5, 0.52, -0.24], [-2.05, 0.46, -0.3], [-2.4, 0.3, -0.34]];
    const cols = [-1, -0.5, 0, 0.5, 1];
    const pos: number[] = [];
    const idx: number[] = [];
    for (const [y, half, z] of rows) {
      for (const u of cols) pos.push(u * half, y, z + (1 - Math.abs(u)) * -0.06);
    }
    for (let r = 0; r < rows.length - 1; r++) {
      for (let c = 0; c < cols.length - 1; c++) {
        const a = r * cols.length + c;
        idx.push(a, a + cols.length, a + 1, a + 1, a + cols.length, a + cols.length + 1);
      }
    }
    const capeGeo = new THREE.BufferGeometry();
    capeGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    capeGeo.setIndex(idx);
    capeGeo.computeVertexNormals();
    bossPart(cape, capeGeo, capeMat, 0, 0, 0);
    for (const side of [-1, 1] as const) {
      const trimStrip = bossPart(cape, new THREE.BoxGeometry(0.06, 2.3, 0.04), trimMat, side * 0.5, -1.15, -0.23);
      trimStrip.rotation.x = -0.08;
    }
    bossPart(cape, new THREE.BoxGeometry(0.9, 0.07, 0.06), trimMat, 0, -2.32, -0.33);
    for (const side of [-1, 1] as const) bossPart(cape, new THREE.OctahedronGeometry(0.12, 0), gold, side * 0.48, 0.0, 0.02).scale.set(1.3, 1.3, 0.6);
    actor.attachGear(['chest', 'spine', 'Spine2', 'Torso'], cape, { fit: 2.55, position: [0, 0.18, 0], rotation: [0.08, 0, 0] });

    const sword = new THREE.Group();
    sword.name = 'VoidHeraldGreatsword';
    bossPart(sword, new THREE.CylinderGeometry(0.07, 0.085, 1.25, 7), obsidian, 0, 0.42, 0);
    bossPart(sword, new THREE.OctahedronGeometry(0.15, 0), gold, 0, -0.18, 0);
    bossPart(sword, new THREE.BoxGeometry(0.95, 0.14, 0.18), gold, 0, 1.05, 0);
    for (const side of [-1, 1] as const) {
      const quillon = bossPart(sword, new THREE.ConeGeometry(0.1, 0.4, 4), voidBright, side * 0.56, 1.12, 0);
      quillon.rotation.z = side * -0.85;
    }
    const blade = bossPart(sword, new THREE.DodecahedronGeometry(0.28, 0), obsidian, 0, 2.02, 0);
    blade.scale.set(0.72, 3.65, 0.2);
    bossPart(sword, new THREE.OctahedronGeometry(0.15, 0), voidGlow, 0, 2.08, 0.08).scale.set(0.55, 4.0, 0.34);
    bossPart(sword, new THREE.ConeGeometry(0.2, 0.7, 4), voidBright, 0, 3.18, 0).scale.z = 0.3;
    for (let i = 0; i < 4; i++) {
      bossPart(sword, new THREE.OctahedronGeometry(0.065, 0), voidBright, 0, 1.42 + i * 0.4, 0.16).scale.set(0.8, 1.6, 0.3);
    }
    actor.attachGear(['handslot.r', 'hand.r', 'LowerArm.R', 'Palm.R'], sword, { fit: 3.9 });
  }

  private syncGltfVisual(): void {
    const actor = this.gltf;
    if (!actor) return;
    let state: 'idle' | 'run' | 'attack' | 'hit' | 'die';
    if (!this.alive || this.state === 'dead') state = 'die';
    else if (this.state === 'hit' || this.hitTimer > 0 || this.staggerTimer > 0) state = 'hit';
    else if (this.state === 'slam') state = 'attack';
    else if (this.state === 'chase') state = 'run';
    else state = 'idle';
    if (state === this.gltfState) return;
    this.gltfState = state;
    if (state === 'die') {
      actor.play('die', { fade: 0.14 });
      return;
    }
    if (state === 'hit') {
      if (!actor.play('hit', { fade: 0.08 })) actor.play('idle', { fade: 0.1 });
      return;
    }
    if (state === 'attack') {
      if (!actor.play('attack', { fade: 0.08, restart: true })) actor.play('idle', { fade: 0.1 });
      return;
    }
    if (state === 'run') {
      // The Goblin Warlord sprints with Rig_Medium Run/Walk; other heavy bosses lumber with Walk.
      if (this.def.model === 'goblinWarlord') {
        if (!actor.play('run', { fade: 0.18, timeScale: 1.15 })) actor.play('walk', { fade: 0.2 });
      } else if (!actor.play('walk', { fade: 0.2 })) actor.play('idle', { fade: 0.2 });
      return;
    }
    actor.play('idle', { fade: 0.22 });
  }

  private setFlash(on: boolean): void {
    if (this.flashOn === on) return;
    this.flashOn = on;
    this.gltf?.setFlash(on, 0xffffff, 2.4);
    for (const entry of this.flashMats) {
      if (on) {
        entry.material.emissive.setHex(0xffffff);
        entry.material.emissiveIntensity = 2.4;
      } else {
        entry.material.emissive.setHex(entry.emissive);
        entry.material.emissiveIntensity = entry.intensity;
      }
    }
  }

  private specFromLocal(def: BossAttackDef): TelegraphSpec {
    const halfAngle = (def.halfAngleDeg ?? 35) * (Math.PI / 180);
    const spread = (def.spreadDeg ?? 32) * (Math.PI / 180);
    const count = def.shape === 'fan' ? def.count ?? 3 : 1;
    return {
      id: def.id,
      shape: def.shape,
      x: this.castX,
      z: this.castZ,
      yaw: this.castYaw,
      radius: def.radius ?? 0,
      inner: def.inner ?? 0,
      length: def.length ?? 0,
      halfAngle,
      width: def.width ?? 0,
      spread,
      count,
      parryable: def.parryable,
      projectile: Boolean(def.projectile),
      step: this.castStep,
    };
  }

  private specFromRemote(net: BossNetState): TelegraphSpec {
    return {
      id: net.attackId,
      shape: net.attackShape,
      x: net.attackX,
      z: net.attackZ,
      yaw: net.attackYaw,
      radius: net.attackRadius,
      inner: net.attackInner,
      length: net.attackLength,
      halfAngle: net.attackHalfAngle,
      width: net.attackWidth,
      spread: net.attackSpread,
      count: net.attackCount,
      parryable: net.attackParryable,
      projectile: net.attackProjectile,
      step: net.attackStep,
    };
  }

  /** Keeps the telegraph group in world space while it is parented to the rotating root. */
  private updateTelegraphGroupFrame(): void {
    const f = this.root.rotation.y;
    const c = Math.cos(f);
    const s = Math.sin(f);
    const px = this.root.position.x;
    const pz = this.root.position.z;
    this.telegraphGroup.position.set(-px * c + pz * s, 0, -px * s - pz * c);
    this.telegraphGroup.rotation.y = -f;
  }

  private buildTelegraph(spec: TelegraphSpec): void {
    const round = (n: number): number => Math.round(n * 100) / 100;
    const key = [
      spec.id, spec.shape, spec.step, round(spec.x), round(spec.z), round(spec.yaw),
      round(spec.radius), round(spec.inner), round(spec.length), round(spec.halfAngle),
      round(spec.width), round(spec.spread), spec.count, spec.parryable ? 1 : 0,
    ].join('|');
    if (key === this.telegraphKey) return;
    this.telegraphKey = key;
    for (const child of [...this.telegraphGroup.children]) {
      if (child instanceof THREE.Mesh) child.geometry.dispose();
      this.telegraphGroup.remove(child);
    }
    const magical = /void|necrotic|poison/.test(spec.id);
    this.telegraphFillMat.color.setHex(spec.parryable ? 0xffb43a : magical ? 0x6a1fae : 0xa8183e);
    this.telegraphEdgeMat.color.setHex(spec.parryable ? 0xffe9a8 : magical ? 0xd27bff : 0xff4d6d);

    const fills: THREE.BufferGeometry[] = [];
    const edges: THREE.BufferGeometry[] = [];
    const thick = 0.16;
    const panel = (w: number, l: number): THREE.BufferGeometry =>
      new THREE.PlaneGeometry(w, l).rotateX(-Math.PI / 2);
    const circleFill = (x: number, z: number, radius: number): void => {
      fills.push(new THREE.CircleGeometry(radius, 44).rotateX(-Math.PI / 2).translate(x, 0, z));
      edges.push(new THREE.RingGeometry(Math.max(0.05, radius - thick), radius, 50).rotateX(-Math.PI / 2).translate(x, 0, z));
    };
    const ringFill = (x: number, z: number, inner: number, outer: number): void => {
      fills.push(new THREE.RingGeometry(inner, outer, 56).rotateX(-Math.PI / 2).translate(x, 0, z));
      edges.push(new THREE.RingGeometry(Math.max(inner + 0.05, outer - thick), outer, 60).rotateX(-Math.PI / 2).translate(x, 0, z));
      edges.push(new THREE.RingGeometry(inner, inner + thick * 0.85, 50).rotateX(-Math.PI / 2).translate(x, 0, z));
    };
    const wedgeFill = (x: number, z: number, len: number, ha: number, theta: number): void => {
      const g = new THREE.CircleGeometry(1, 26, -Math.PI / 2 - ha, ha * 2);
      g.rotateX(-Math.PI / 2);
      g.scale(len, 1, len);
      g.rotateY(theta);
      g.translate(x, 0, z);
      fills.push(g);
    };
    const wedgeEdge = (x: number, z: number, len: number, ha: number, theta: number): void => {
      const arc = new THREE.RingGeometry(Math.max(0.04, 1 - thick / Math.max(0.5, len)), 1, 26, 1, -Math.PI / 2 - ha, ha * 2);
      arc.rotateX(-Math.PI / 2);
      arc.scale(len, 1, len);
      arc.rotateY(theta);
      arc.translate(x, 0, z);
      edges.push(arc);
      for (const side of [-1, 1]) {
        const ray = panel(thick, len).translate(0, 0, len / 2).rotateY(theta + side * ha).translate(x, 0, z);
        edges.push(ray);
      }
    };
    const lineStrip = (x: number, z: number, yaw: number, len: number, halfW: number): void => {
      fills.push(panel(halfW * 2, len).translate(0, 0, len / 2).rotateY(yaw).translate(x, 0, z));
      for (const side of [-1, 1]) {
        edges.push(panel(thick, len).translate(side * (halfW - thick / 2), 0, len / 2).rotateY(yaw).translate(x, 0, z));
      }
      edges.push(panel(halfW * 2, thick).translate(0, 0, thick / 2).rotateY(yaw).translate(x, 0, z));
      edges.push(panel(halfW * 2, thick).translate(0, 0, len - thick / 2).rotateY(yaw).translate(x, 0, z));
    };
    const crossStrip = (x: number, z: number, len: number, halfW: number): void => {
      fills.push(panel(len * 2, halfW * 2).translate(x, 0, z));
      fills.push(panel(halfW * 2, len * 2).translate(x, 0, z));
      for (const side of [-1, 1]) {
        edges.push(panel(len * 2, thick).translate(x, 0, z + side * (halfW - thick / 2)));
        edges.push(panel(thick, halfW * 2).translate(x + side * (len - thick / 2), 0, z));
        edges.push(panel(thick, len * 2).translate(x + side * (halfW - thick / 2), 0, z));
        edges.push(panel(halfW * 2, thick).translate(x, 0, z + side * (len - thick / 2)));
      }
    };

    if (spec.shape === 'circle') {
      circleFill(spec.x, spec.z, spec.radius);
    } else if (spec.shape === 'ring') {
      ringFill(spec.x, spec.z, spec.inner, spec.radius);
    } else if (spec.shape === 'cone') {
      wedgeFill(spec.x, spec.z, spec.length, spec.halfAngle, spec.yaw);
      wedgeEdge(spec.x, spec.z, spec.length, spec.halfAngle, spec.yaw);
    } else if (spec.shape === 'fan') {
      const count = Math.max(1, spec.count);
      for (let i = 0; i < count; i++) {
        const theta = spec.yaw + (i - (count - 1) / 2) * spec.spread;
        wedgeFill(spec.x, spec.z, spec.length, spec.halfAngle, theta);
        wedgeEdge(spec.x, spec.z, spec.length, spec.halfAngle, theta);
      }
    } else if (spec.shape === 'line') {
      lineStrip(spec.x, spec.z, spec.yaw, spec.length, spec.width);
    } else if (spec.shape === 'cross') {
      crossStrip(spec.x, spec.z, spec.length, spec.width);
    }

    const mergeFlat = (list: THREE.BufferGeometry[]): THREE.BufferGeometry | null => {
      if (list.length === 0) return null;
      const prepped: THREE.BufferGeometry[] = [];
      for (const raw of list) {
        const g = raw.index ? raw.toNonIndexed() : raw;
        for (const attr of Object.keys(g.attributes)) {
          if (attr !== 'position') g.deleteAttribute(attr);
        }
        prepped.push(g);
      }
      const merged = mergeGeometries(prepped, false);
      for (const g of prepped) g.dispose();
      return merged;
    };
    const fillGeo = mergeFlat(fills);
    const edgeGeo = mergeFlat(edges);
    if (fillGeo) {
      const mesh = new THREE.Mesh(fillGeo, this.telegraphFillMat);
      mesh.position.y = 0.085;
      mesh.renderOrder = 6;
      mesh.frustumCulled = false;
      this.telegraphGroup.add(mesh);
    }
    if (edgeGeo) {
      const mesh = new THREE.Mesh(edgeGeo, this.telegraphEdgeMat);
      mesh.position.y = 0.095;
      mesh.renderOrder = 7;
      mesh.frustumCulled = false;
      this.telegraphGroup.add(mesh);
    }
  }

  private updateTelegraphVisuals(time: number): void {
    this.updateTelegraphGroupFrame();
    const net = this.remote;
    let show = false;
    let spec: TelegraphSpec | null = null;
    let progress = 0;
    if (net) {
      show = net.alive && net.telegraph && net.state === 'slam' && net.attackId !== '';
      if (show) {
        spec = this.specFromRemote(net);
        progress = clamp(this.remoteCastClock / Math.max(0.05, net.castWindup), 0, 1);
      }
    } else if (this.alive && this.telegraph && this.currentAttack) {
      show = true;
      spec = this.specFromLocal(this.currentAttack);
      progress = clamp(this.castClock / Math.max(0.05, this.currentAttack.windup), 0, 1);
    }
    if (!show || !spec) {
      this.telegraphGroup.visible = false;
      return;
    }
    this.buildTelegraph(spec);
    this.telegraphGroup.visible = true;
    const pulse = 0.5 + 0.5 * Math.sin(time * 14);
    this.telegraphFillMat.opacity = 0.14 + 0.18 * progress + 0.04 * pulse;
    this.telegraphEdgeMat.opacity = 0.62 + 0.3 * pulse;
  }

  private setTelegraphVisible(show: boolean): void {
    this.telegraphGroup.visible = show;
  }

  /** Applies Normal/Heroic health scaling and resets the boss for a fresh run. */
  setDifficulty(hpMult: number): void {
    this.maxHp = Math.max(1, Math.round(this.baseMaxHp * hpMult));
    this.reset();
  }

  reset(): void {
    this.alive = true;
    this.hp = this.maxHp;
    this.state = 'idle';
    this.prevState = 'idle';
    this.facing = 0;
    this.renderYaw = 0;
    this.slamSeq = 0;
    this.defeatedSeq = 0;
    this.staggerSeq = 0;
    this.staggerTimer = 0;
    this.telegraph = false;
    this.slamClock = 0;
    this.slamHitDone = false;
    this.attackCooldown = 0;
    this.hitTimer = 0;
    this.hitVisualClock = 0;
    this.visualSlamClock = 0;
    this.deathClock = 0;
    this.flashClock = 0;
    this.moveBlend = 0;
    this.knockback.set(0, 0);
    this.remote = null;
    this.root.visible = true;
    this.simX = this.prevSimX = this.home.x;
    this.simZ = this.prevSimZ = this.home.z;
    this.root.position.set(this.home.x, 0, this.home.z);
    this.root.rotation.y = 0;
    this.slamX = this.home.x;
    this.slamZ = this.home.z;
    this.attackIndex = 0;
    this.currentAttack = null;
    this.castClock = 0;
    this.castHitDone = false;
    this.castStep = 0;
    this.castX = this.home.x;
    this.castZ = this.home.z;
    this.castYaw = 0;
    this.lastHit = emptyHit(this.home.x, this.home.z);
    this.blinkSeq = 0;
    this.blinkCooldown = 0;
    this.lungeTimer = 0;
    this.lungeCooldown = 0;
    this.burstTimer = 0;
    this.burstCooldown = 0;
    this.remoteCastClock = 0;
    this.remoteAttackKey = '';
    this.telegraphKey = '';
    for (const child of [...this.telegraphGroup.children]) {
      if (child instanceof THREE.Mesh) child.geometry.dispose();
      this.telegraphGroup.remove(child);
    }
    this.setTelegraphVisible(false);
    this.setFlash(false);
    this.resetRig();
    this.gltfState = 'idle';
    this.gltf?.play('idle', { fade: 0, restart: true });
    this.updateTelegraphVisuals(0);
  }

  /** Host-side hit application. Returns true when the blow defeats the boss.
   *  Standard hits apply zero knockback; pushback > 0 is for crit/parry counters. */
  takeHit(damage: number, dirX: number, dirZ: number, pushback = 0): boolean {
    if (!this.alive) return false;
    const mitigation = 1 - (this.def.defense ?? 0);
    const dealt = Math.max(1, Math.round(Math.max(1, Math.floor(damage)) * mitigation));
    this.hp = Math.max(0, this.hp - dealt);
    this.flashClock = 0.16;
    this.setFlash(true);
    if (pushback > 0) {
      const dirLength = Math.hypot(dirX, dirZ) || 1;
      const force = Math.min(8, pushback * 10);
      this.knockback.set((dirX / dirLength) * force, (dirZ / dirLength) * force);
    } else {
      this.knockback.set(0, 0);
    }
    if (this.hp <= 0) {
      this.alive = false;
      this.state = 'dead';
      this.telegraph = false;
      this.currentAttack = null;
      this.deathClock = 0;
      this.defeatedSeq += 1;
      return true;
    }
    if (this.state !== 'slam') {
      this.hitTimer = HIT_STUN;
      this.hitVisualClock = 0;
      this.state = 'hit';
    }
    return false;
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
    this.knockback.multiplyScalar(Math.exp(-11 * step));
    this.resolveSim(resolve);
    this.clampToArena();
  }

  private clampToArena(): void {
    const dx = this.simX - this.arena.x;
    const dz = this.simZ - this.arena.z;
    const d = Math.hypot(dx, dz);
    if (d > this.arena.radius) {
      const k = this.arena.radius / d;
      this.simX = this.arena.x + dx * k;
      this.simZ = this.arena.z + dz * k;
    }
  }

  /** Perfect parry stagger: interrupts the current cast and briefly holds the boss. */
  stagger(seconds = 1.1): void {
    if (!this.alive) return;
    this.staggerTimer = Math.max(this.staggerTimer, seconds);
    this.staggerSeq += 1;
    this.state = 'hit';
    this.hitTimer = Math.max(this.hitTimer, 0.24);
    this.hitVisualClock = 0;
    this.telegraph = false;
    this.currentAttack = null;
    this.castClock = 0;
    this.castHitDone = true;
    this.lungeTimer = 0;
    this.burstTimer = 0;
    this.attackCooldown = Math.max(this.attackCooldown, seconds);
    this.moveBlend = 0;
    this.setTelegraphVisible(false);
    this.setFlash(false);
  }

  private startAttack(def: BossAttackDef, target: { x: number; z: number } | null): void {
    // Rear tail swipes and arena-wide crosses keep the boss's current facing.
    if (target && def.center !== 'arena' && def.center !== 'behind') {
      this.facing = Math.atan2(target.x - this.simX, target.z - this.simZ);
    }
    this.currentAttack = def;
    this.state = 'slam';
    this.castClock = 0;
    this.castHitDone = false;
    this.castStep = 0;
    this.telegraph = true;
    this.moveBlend = 0;
    this.lungeTimer = 0;
    this.burstTimer = 0;
    let cx = this.simX;
    let cz = this.simZ;
    let yaw = this.facing;
    const center = def.center ?? (def.targetPlayer ? 'target' : 'boss');
    if (center === 'arena') {
      cx = this.arena.x;
      cz = this.arena.z;
      yaw = 0;
    } else if (center === 'target' || def.targetPlayer) {
      if (target) {
        cx = target.x;
        cz = target.z;
      }
    } else if (center === 'behind') {
      const off = def.behindOffset ?? 2.6;
      cx = this.simX - Math.sin(this.facing) * off;
      cz = this.simZ - Math.cos(this.facing) * off;
    }
    this.castX = cx;
    this.castZ = cz;
    this.castYaw = yaw;
    this.slamX = cx;
    this.slamZ = cz;
  }

  private buildHitEvent(def: BossAttackDef): BossHitEvent {
    const ha = (def.halfAngleDeg ?? 35) * (Math.PI / 180);
    const spread = (def.spreadDeg ?? 32) * (Math.PI / 180);
    const count = def.shape === 'fan' ? def.count ?? 3 : 1;
    return {
      shape: def.shape,
      x: this.castX,
      z: this.castZ,
      yaw: this.castYaw,
      radius: def.radius ?? 0,
      inner: def.inner ?? 0,
      length: def.length ?? 0,
      halfAngle: ha,
      width: def.width ?? 0,
      spread,
      count,
      damage: def.damage,
      parryable: def.parryable,
      projectile: Boolean(def.projectile),
      seq: this.slamSeq,
    };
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
    this.facing = dampAngle(this.facing, Math.atan2(dx, dz), 9, step);
    this.resolveSim(resolve);
    this.clampToArena();
    this.moveBlend = Math.min(1, this.moveBlend + step * 6);
    return distance;
  }

  private updateWings(step: number): void {
    if (this.wings.length === 0) return;
    const flapSpeed = this.state === 'chase' ? 5.4 : this.state === 'slam' ? 7.4 : 2.1;
    this.wingPhase += step * flapSpeed;
    const amp = this.state === 'slam' ? 0.34 : 0.2;
    for (const wing of this.wings) {
      wing.group.rotation.z = wing.baseZ + wing.side * Math.sin(this.wingPhase) * amp;
      wing.group.rotation.y = wing.baseY + wing.side * Math.cos(this.wingPhase * 0.8) * 0.08;
    }
  }

  /** Pauses AI and animation when the boss is beyond the active radius. */
  sleep(): void {
    if (this.root.visible) this.root.visible = false;
  }

  /** Wakes a boss that re-enters the active radius. */
  wake(): void {
    if (!this.alive && this.deathClock > 1.4) return;
    if (!this.root.visible) this.root.visible = true;
  }

  /** Fixed 10Hz host simulation: aggro, movement styles, telegraph casts and chained hits. */
  simulationTick(
    step: number,
    targets: Array<{ x: number; z: number }>,
    resolve: ResolveCircle | undefined,
    onImpact: (event: BossHitEvent) => void,
  ): void {
    this.prevSimX = this.simX;
    this.prevSimZ = this.simZ;
    if (!this.alive) {
      this.deathClock += step;
      this.integrateKnockback(step, resolve);
      return;
    }

    if (this.staggerTimer > 0) {
      this.staggerTimer = Math.max(0, this.staggerTimer - step);
      if (this.hitTimer > 0) this.hitTimer = Math.max(0, this.hitTimer - step);
      this.integrateKnockback(step, resolve);
      this.moveBlend = 0;
      if (this.staggerTimer <= 0) {
        this.state = 'idle';
        this.hitTimer = 0;
      }
      return;
    }

    if (this.hitTimer > 0) {
      this.hitTimer = Math.max(0, this.hitTimer - step);
      this.integrateKnockback(step, resolve);
      this.moveBlend = 0;
      if (this.hitTimer <= 0) this.state = 'idle';
      return;
    }

    this.integrateKnockback(step, resolve);
    if (this.attackCooldown > 0) this.attackCooldown -= step;
    if (this.blinkCooldown > 0) this.blinkCooldown -= step;
    if (this.lungeCooldown > 0) this.lungeCooldown -= step;
    if (this.burstCooldown > 0) this.burstCooldown -= step;
    if (this.burstTimer > 0) this.burstTimer = Math.max(0, this.burstTimer - step);

    let nearest: { x: number; z: number } | null = null;
    let nearestDist = Infinity;
    for (const target of targets) {
      const d = Math.hypot(target.x - this.simX, target.z - this.simZ);
      if (d < nearestDist) {
        nearestDist = d;
        nearest = target;
      }
    }

    // No valid target (e.g. player stepped inside a building) cancels any wind-up.
    if (!nearest && this.currentAttack) {
      this.currentAttack = null;
      this.telegraph = false;
      this.castClock = 0;
      this.castHitDone = true;
      this.state = 'idle';
    }
    const casting = this.currentAttack;
    if (casting) {
      this.state = 'slam';
      this.castClock += step;
      this.facing = this.castYaw;
      if (casting.lunge && !this.castHitDone && this.castClock <= casting.windup) {
        const lungeStep = (casting.lunge / Math.max(0.1, casting.windup)) * step;
        this.simX += Math.sin(this.castYaw) * lungeStep;
        this.simZ += Math.cos(this.castYaw) * lungeStep;
        this.resolveSim(resolve);
        this.clampToArena();
      }
      if (!this.castHitDone && this.castClock >= casting.windup) {
        this.castHitDone = true;
        this.telegraph = false;
        this.slamSeq += 1;
        const event = this.buildHitEvent(casting);
        this.lastHit = event;
        this.slamX = event.x;
        this.slamZ = event.z;
        onImpact(event);
      }
      if (this.castClock >= casting.total) {
        const meteorTotal = casting.shape === 'circle' ? (casting.count ?? 1) : 1;
        if (meteorTotal > 1 && this.castStep < meteorTotal - 1) {
          this.castStep += 1;
          this.castClock = 0;
          this.castHitDone = false;
          this.telegraph = true;
          this.castX = nearest ? nearest.x : this.castX;
          this.castZ = nearest ? nearest.z : this.castZ;
          this.slamX = this.castX;
          this.slamZ = this.castZ;
          return;
        }
        if (casting.chainNext) {
          const next = attackDefById(this.def.id, casting.chainNext);
          if (next) {
            this.startAttack(next, nearest);
            return;
          }
        }
        this.attackCooldown = casting.cooldown;
        this.currentAttack = null;
        this.telegraph = false;
        this.castClock = 0;
        const idx = this.attackDefs.findIndex((def) => def.id === casting.id);
        this.attackIndex = (idx + 1) % Math.max(1, this.attackDefs.length);
        this.state = 'idle';
      }
      return;
    }

    const homeDist = Math.hypot(this.simX - this.home.x, this.simZ - this.home.z);
    const engaged = nearest !== null && nearestDist < this.def.aggroRadius && homeDist < this.arena.radius + 3.5;
    const style = this.def.moveStyle ?? 'steady';
    const engageRange = this.def.engageRange ?? 3.4;

    if (engaged && nearest) {
      const dx = nearest.x - this.simX;
      const dz = nearest.z - this.simZ;
      const targetYaw = Math.atan2(dx, dz);
      this.facing = dampAngle(this.facing, targetYaw, style === 'steady' ? 7 : 11, step);
      if (nearestDist > engageRange || this.lungeTimer > 0) {
        this.state = 'chase';
        if (this.lungeTimer > 0) {
          this.lungeTimer = Math.max(0, this.lungeTimer - step);
          this.facing = this.lungeAngle;
          this.simX += this.lungeDirX * this.lungeSpeed * step;
          this.simZ += this.lungeDirZ * this.lungeSpeed * step;
          this.resolveSim(resolve);
          this.clampToArena();
          this.moveBlend = Math.min(1, this.moveBlend + step * 8);
          return;
        }
        if (style === 'blink' && this.blinkCooldown <= 0 && (this.def.blinkDistance ?? 0) > 0 && nearestDist > 3.2) {
          const hop = Math.min(this.def.blinkDistance ?? 4.5, Math.max(1.4, nearestDist - 2.8));
          this.simX += (dx / nearestDist) * hop;
          this.simZ += (dz / nearestDist) * hop;
          this.resolveSim(resolve);
          this.clampToArena();
          this.blinkSeq += 1;
          this.blinkCooldown = this.def.blinkCooldown ?? 3.0;
          this.facing = targetYaw;
          this.moveBlend = Math.max(this.moveBlend, 0.65);
          return;
        }
        if (
          style === 'lunge' &&
          this.lungeCooldown <= 0 &&
          (this.def.lungeDistance ?? 0) > 0 &&
          nearestDist > 3.2 &&
          nearestDist < 15
        ) {
          this.lungeTimer = 0.26;
          this.lungeDirX = dx / nearestDist;
          this.lungeDirZ = dz / nearestDist;
          this.lungeAngle = targetYaw;
          this.lungeSpeed = (this.def.lungeDistance ?? 3.4) / 0.26;
          this.lungeCooldown = this.def.lungeCooldown ?? 2.6;
        }
        let speed = this.def.chaseSpeed;
        if (style === 'burst') {
          if (this.burstCooldown <= 0) {
            this.burstTimer = 0.65;
            this.burstCooldown = 2.5;
          }
          if (this.burstTimer > 0) speed *= 2.0;
        }
        this.moveToward(nearest.x, nearest.z, speed, step, resolve);
      } else {
        this.state = 'idle';
        this.moveBlend = Math.max(0, this.moveBlend - step * 7);
        if (this.attackCooldown <= 0 && this.attackDefs.length > 0) {
          const def = this.attackDefs[this.attackIndex % this.attackDefs.length];
          this.facing = targetYaw;
          this.startAttack(def, nearest);
        }
      }
    } else {
      this.state = 'idle';
      if (homeDist > 0.7) {
        this.moveToward(this.home.x, this.home.z, 1.5, step, resolve);
      } else {
        this.facing = dampAngle(this.facing, 0, 3, step);
        this.moveBlend = Math.max(0, this.moveBlend - step * 7);
      }
    }
  }

  /** Per-frame rendering for the host simulation with smooth interpolation. */
  updateVisual(dt: number, time: number, alpha: number): void {
    const step = Math.min(Math.max(dt, 0), 0.05);
    this.animTime += step;
    if (this.flashClock > 0) {
      this.flashClock -= step;
      if (this.flashClock <= 0) this.setFlash(false);
    }
    const x = this.prevSimX + (this.simX - this.prevSimX) * alpha;
    const z = this.prevSimZ + (this.simZ - this.prevSimZ) * alpha;
    if (Math.hypot(x - this.root.position.x, z - this.root.position.z) > 7) {
      this.root.position.set(x, 0, z);
    } else {
      const k = Math.min(1, 18 * step);
      this.root.position.x += (x - this.root.position.x) * k;
      this.root.position.z += (z - this.root.position.z) * k;
      this.root.position.y = 0;
    }
    const yawDelta = Math.atan2(Math.sin(this.facing - this.renderYaw), Math.cos(this.facing - this.renderYaw));
    this.renderYaw += yawDelta * Math.min(1, 14 * step);
    this.root.rotation.y = this.renderYaw;
    this.syncGltfVisual();
    if (!this.alive) {
      if (this.deathClock > 1.4) this.root.visible = false;
      this.animateDead();
      this.updateTelegraphVisuals(time);
      return;
    }
    this.telegraph = !!this.currentAttack && !this.castHitDone && this.alive;
    if (this.staggerTimer > 0 || this.hitTimer > 0) {
      this.hitVisualClock += step;
      this.animateHit();
    } else if (this.state === 'slam' && this.currentAttack) {
      this.animWindup = this.currentAttack.windup;
      this.animTotal = this.currentAttack.total;
      this.animateSlam(this.castClock, this.animWindup, this.animTotal);
    } else if (this.state === 'chase') {
      this.animateWalk(step);
    } else {
      this.animateIdle();
    }
    this.updateWings(step);
    this.updateTelegraphVisuals(time);
    if (this.auraMat) this.auraMat.opacity = 0.12 + 0.05 * (0.5 + 0.5 * Math.sin(time * 2.2));
  }

  setRemoteNet(net: BossNetState): void {
    this.remote = net;
  }

  /** Client playback of host snapshots. */
  updateRemote(dt: number, time: number): void {
    const net = this.remote;
    if (!net) {
      this.animateIdle();
      this.updateTelegraphVisuals(time);
      return;
    }
    const step = Math.min(dt, 0.05);
    this.animTime += step;

    if (net.blinkSeq !== this.blinkSeq) {
      this.blinkSeq = net.blinkSeq;
      this.root.position.x = net.x;
      this.root.position.z = net.z;
    }
    const k = 1 - Math.exp(-11 * step);
    this.root.position.x += (net.x - this.root.position.x) * k;
    this.root.position.z += (net.z - this.root.position.z) * k;
    this.facing = dampAngle(this.facing, net.yaw, 12, step);
    this.renderYaw = this.facing;
    this.root.rotation.y = this.facing;

    this.hp = net.hp;
    this.maxHp = net.maxHp;
    this.alive = net.alive;
    this.slamSeq = net.slamSeq;
    this.defeatedSeq = net.defeatedSeq;
    this.staggerSeq = net.staggerSeq;
    this.slamX = net.slamX;
    this.slamZ = net.slamZ;
    this.state = net.alive ? net.state : 'dead';
    this.telegraph = net.alive && net.telegraph;
    this.lastHit = {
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
    };

    const attackKey = `${net.attackId}|${net.attackStep}`;
    if (attackKey !== this.remoteAttackKey) {
      this.remoteAttackKey = attackKey;
      this.visualSlamClock = net.castT;
      this.remoteCastClock = net.castT;
    } else {
      this.visualSlamClock += step;
      this.remoteCastClock += step;
    }

    if (this.state !== this.prevState) {
      if (this.state === 'slam') this.visualSlamClock = net.castT;
      if (this.state === 'hit') this.hitVisualClock = 0;
      if (this.state === 'dead') this.deathClock = 0;
      this.prevState = this.state;
    }

    if (this.flashClock > 0) {
      this.flashClock -= step;
      if (this.flashClock <= 0) this.setFlash(false);
    }

    if (this.state === 'dead') {
      this.deathClock += step;
      this.animateDead();
    } else if (this.state === 'hit') {
      this.hitVisualClock += step;
      this.animateHit();
    } else if (this.state === 'slam') {
      const def = attackDefById(this.def.id, net.attackId);
      const windup = def?.windup ?? net.castWindup;
      const total = def?.total ?? net.castWindup + 0.5;
      this.animWindup = windup;
      this.animTotal = total;
      this.animateSlam(this.visualSlamClock, windup, total);
    } else if (this.state === 'chase') {
      this.animateWalk(step);
    } else {
      this.animateIdle();
    }
    this.syncGltfVisual();
    this.updateWings(step);
    this.updateTelegraphVisuals(time);
    if (this.auraMat) this.auraMat.opacity = 0.12 + 0.05 * (0.5 + 0.5 * Math.sin(time * 2.2));
  }

  getNetState(): BossNetState {
    const spec = this.currentAttack ? this.specFromLocal(this.currentAttack) : null;
    const hit = this.lastHit;
    return {
      x: this.simX,
      z: this.simZ,
      yaw: this.facing,
      hp: this.hp,
      maxHp: this.maxHp,
      alive: this.alive,
      state: this.alive ? this.state : 'dead',
      slamSeq: this.slamSeq,
      slamX: this.slamX,
      slamZ: this.slamZ,
      telegraph: this.telegraph && this.alive && !!this.currentAttack && !this.castHitDone,
      defeatedSeq: this.defeatedSeq,
      staggerSeq: this.staggerSeq,
      attackId: this.currentAttack?.id ?? '',
      attackShape: spec?.shape ?? 'circle',
      attackX: spec?.x ?? this.simX,
      attackZ: spec?.z ?? this.simZ,
      attackYaw: spec?.yaw ?? this.facing,
      attackRadius: spec?.radius ?? 0,
      attackInner: spec?.inner ?? 0,
      attackLength: spec?.length ?? 0,
      attackHalfAngle: spec?.halfAngle ?? 0,
      attackWidth: spec?.width ?? 0,
      attackSpread: spec?.spread ?? 0,
      attackCount: spec?.count ?? 1,
      attackParryable: spec?.parryable ?? false,
      attackProjectile: spec?.projectile ?? Boolean(this.currentAttack?.projectile),
      attackStep: this.castStep,
      castT: this.castClock,
      castWindup: this.currentAttack?.windup ?? 0.5,
      hitShape: hit.shape,
      hitX: hit.x,
      hitZ: hit.z,
      hitYaw: hit.yaw,
      hitRadius: hit.radius,
      hitInner: hit.inner,
      hitLength: hit.length,
      hitHalfAngle: hit.halfAngle,
      hitWidth: hit.width,
      hitSpread: hit.spread,
      hitCount: hit.count,
      hitDamage: hit.damage,
      hitParryable: hit.parryable,
      hitProjectile: hit.projectile,
      blinkSeq: this.blinkSeq,
    };
  }

  private animateWalk(step: number): void {
    this.walkPhase += step * (this.def.model === 'stoneGolem' ? 4.6 : 6.0);
    const sp = Math.sin(this.walkPhase);
    const amp = this.moveBlend;
    this.rig.position.set(0, this.hover + Math.abs(sp) * 0.05 * amp, 0);
    this.rig.rotation.set(0, 0, 0);
    this.torso.position.set(0, this.torsoY, 0);
    this.torso.rotation.set(this.restTorsoX + 0.05 * amp, sp * 0.1 * amp, sp * 0.03 * amp);
    this.head.rotation.set(this.restHeadX - 0.02, -sp * 0.07 * amp, 0);
    this.legL.rotation.set(-sp * 0.6 * amp, 0, -this.restLegZ);
    this.legR.rotation.set(sp * 0.6 * amp, 0, this.restLegZ);
    this.armL.rotation.set(this.restArmLX + sp * 0.45 * amp, 0, this.restArmLZ - 0.06 * amp);
    this.armR.rotation.set(this.restArmRX - sp * 0.22 * amp, 0, this.restArmRZ + 0.06 * amp);
    this.club.rotation.set(this.restClubX + sp * 0.06 * amp, 0, 0);
  }

  private animateIdle(): void {
    const t = this.animTime;
    const amp = this.moveBlend;
    const bob = Math.sin(t * 2.0 + 0.8) * 0.016;
    this.rig.position.set(0, this.hover + bob, 0);
    this.rig.rotation.set(0, 0, 0);
    this.torso.position.set(0, this.torsoY, 0);
    this.torso.rotation.set(this.restTorsoX + Math.sin(t * 2.0 + 0.8) * 0.024 * (1 - amp), 0, 0);
    this.head.rotation.set(this.restHeadX, Math.sin(t * 0.55) * 0.24 * (1 - amp), 0);
    this.legL.rotation.set(0, 0, -this.restLegZ);
    this.legR.rotation.set(0, 0, this.restLegZ);
    this.armL.rotation.set(this.restArmLX + Math.sin(t * 2.0 + 1.4) * 0.05, 0, this.restArmLZ);
    this.armR.rotation.set(this.restArmRX + Math.sin(t * 2.0 + 2.0) * 0.06, 0, this.restArmRZ);
    this.club.rotation.set(this.restClubX + Math.sin(t * 1.5) * 0.07, 0, Math.sin(t * 1.2) * 0.04);
  }

  private animateSlam(clock: number, tel: number, total: number): void {
    const wind = easeOutCubic(clamp(clock / (tel * 0.82), 0, 1));
    const smash = easeInCubic(clamp((clock - tel * 0.82) / 0.16, 0, 1));
    const recover = easeInOutCubic(clamp((clock - tel - 0.22) / Math.max(0.1, total - tel - 0.22), 0, 1));
    const hold = 1 - recover;
    const raised = wind * (1 - smash) * hold;
    const hit = smash * hold;

    this.rig.position.set(0, this.hover + 0.1 * raised - 0.16 * hit, 0.04 * hit);
    this.rig.rotation.set(0.08 * raised + 0.12 * hit, 0, 0);
    this.torso.position.set(0, this.torsoY, 0);
    this.torso.rotation.set(this.restTorsoX - 0.3 * raised + 0.52 * hit, 0.22 * raised - 0.1 * hit, 0);
    this.head.rotation.set(this.restHeadX - 0.18 * raised + 0.24 * hit, 0, 0);
    this.legL.rotation.set(-0.28 * raised - 0.1 * hit, 0, -this.restLegZ);
    this.legR.rotation.set(0.26 * raised + 0.1 * hit, 0, this.restLegZ);
    this.armR.rotation.set(
      lerp(this.restArmRX, this.restArmRX - 2.13, wind) + (smash * 3.0 + this.restArmRX * smash),
      0,
      this.restArmRZ + 0.2 * raised,
    );
    this.club.rotation.set(
      lerp(this.restClubX, this.restClubX + 1.2, raised) - 3.1 * smash * hold,
      0,
      0,
    );
    this.armL.rotation.set(this.restArmLX - 1.0 * raised + 0.5 * hit, 0, this.restArmLZ - 0.38 * raised);
  }

  private animateHit(): void {
    const progress = clamp(this.hitVisualClock / HIT_STUN, 0, 1);
    const bump = Math.sin(progress * Math.PI);
    this.rig.position.set(0, this.hover + 0.02 * bump, -0.06 * bump);
    this.rig.rotation.set(-0.1 * bump, 0, 0.035 * bump);
    this.torso.position.set(0, this.torsoY, 0);
    this.torso.rotation.set(this.restTorsoX - 0.3 * bump, 0.1 * bump, 0);
    this.head.rotation.set(this.restHeadX - 0.26 * bump, -0.14 * bump, 0.08 * bump);
    this.legL.rotation.set(-0.12 * bump, 0, -this.restLegZ);
    this.legR.rotation.set(0.13 * bump, 0, this.restLegZ);
    this.armL.rotation.set(this.restArmLX - 0.7 * bump, 0, this.restArmLZ - 0.38 * bump);
    this.armR.rotation.set(this.restArmRX + 0.55 * bump, 0, this.restArmRZ + 0.36 * bump);
    this.club.rotation.set(this.restClubX + 0.3 * bump, 0, 0);
  }

  private animateDead(): void {
    const t = easeOutCubic(clamp(this.deathClock / 0.8, 0, 1));
    this.rig.rotation.x = 1.32 * t;
    this.rig.rotation.z = 0.1 * t;
    this.rig.position.set(0, this.hover + 0.06 * t, 0.2 * t);
    this.torso.rotation.x = this.restTorsoX + 0.15 * t;
    this.head.rotation.x = this.restHeadX - 0.25 * t;
    this.armL.rotation.set(this.restArmLX - 0.5 * t, 0, this.restArmLZ - 0.7 * t);
    this.armR.rotation.set(this.restArmRX + 0.4 * t, 0, this.restArmRZ + 0.6 * t);
    this.club.rotation.set(this.restClubX + 0.3 * t, 0, 0);
    this.setTelegraphVisible(false);
    if (this.deathClock > 1.4) this.root.visible = false;
  }

  dispose(): void {
    this.gltf?.dispose();
    const geometries = new Set<THREE.BufferGeometry>();
    const materials = new Set<THREE.Material>();
    this.root.traverse((object) => {
      if (object instanceof THREE.Mesh) {
        geometries.add(object.geometry);
        if (Array.isArray(object.material)) object.material.forEach((m) => materials.add(m));
        else materials.add(object.material);
      }
    });
    geometries.forEach((geometry) => geometry.dispose());
    materials.forEach((material) => material.dispose());
    this.telegraphFillMat.dispose();
    this.telegraphEdgeMat.dispose();
    this.root.parent?.remove(this.root);
  }
}
