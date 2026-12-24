import * as THREE from 'three';
import type { BossDef } from './config';
import { gameMaterial, shadowMesh } from './Character';
import { bakeRigidGroups } from '../engine/RigBaker';
import { makeBlobShadow } from '../engine/ContactShadow';
import { CONTACT_SHADOW_Y } from '../world/groundLayers';
import { clamp, dampAngle, easeInCubic, easeInOutCubic, easeOutCubic, lerp, TAU } from './math';
import type { BossAnimState, BossAttackShape, BossHitEvent, BossNetState } from './progression';
import { attackDefById, BOSS_ATTACKS, type BossAttackDef } from './bossAttacks';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

type ResolveCircle = (position: THREE.Vector3, radius: number) => void;

const HIT_STUN = 0.22;
const BOSS_RADIUS = 0.95;

interface FlashEntry {
  material: THREE.MeshStandardMaterial;
  emissive: number;
  intensity: number;
}

interface WingRig {
  group: THREE.Group;
  baseZ: number;
  baseY: number;
  side: number;
}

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
    this.bodyRadius = def.model === 'emberDragon' || def.model === 'chaosTitan' ? 1.25 : def.model === 'swampLich' ? 0.82 : BOSS_RADIUS;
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
    this.rig.scale.setScalar(def.scale);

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
    this.flashMats = [{ material: skinMat, emissive: skinMat.emissive.getHex(), intensity: skinMat.emissiveIntensity }];
    this.root.rotation.y = this.facing;

    // Broad contact blob shadow plus a pulsing ground aura tinted by the
    // boss's own magic colour (the Swamp Lich already has its own ring).
    this.root.add(makeBlobShadow(Math.max(2.3, this.bodyRadius * 3.0), CONTACT_SHADOW_Y));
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

  private reg(material: THREE.MeshStandardMaterial): THREE.MeshStandardMaterial {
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
    }
  }

  // ---- Moss Giant ----------------------------------------------------------
  private buildMossGiant(): void {
    const bark = this.reg(gameMaterial(0x5b4632, { roughness: 0.98 }));
    const barkDark = this.reg(gameMaterial(0x403125, { roughness: 1 }));
    const moss = this.reg(gameMaterial(0x5e9147, { roughness: 0.96 }));
    const mossLight = this.reg(gameMaterial(0x86b55e, { roughness: 0.95 }));
    const stone = this.reg(gameMaterial(0x81847a, { roughness: 0.98 }));
    const eye = this.reg(gameMaterial(0xb8ff6e, { emissive: 0x63c23a, emissiveIntensity: 2.1, roughness: 0.35 }));
    const flower = this.reg(gameMaterial(0xffd977, { roughness: 0.7 }));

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
      shadowMesh(leg, new THREE.CylinderGeometry(0.22, 0.3, 0.48, 6), bark, 0, -0.22, 0);
      shadowMesh(leg, new THREE.CylinderGeometry(0.28, 0.34, 0.32, 7), barkDark, 0, -0.52, 0.01);
      shadowMesh(leg, new THREE.BoxGeometry(0.42, 0.16, 0.52), stone, 0, -0.7, 0.08);
      const mossCap = shadowMesh(leg, new THREE.IcosahedronGeometry(0.25, 0), moss, side * 0.12, -0.42, -0.08);
      mossCap.scale.set(1.1, 0.5, 1.0);
      return leg;
    };
    this.placeLeg(this.legL, buildLeg(-1));
    this.placeLeg(this.legR, buildLeg(1));

    const belly = shadowMesh(this.torso, new THREE.IcosahedronGeometry(0.58, 1), bark, 0, 0.38, 0);
    belly.scale.set(1.14, 1.02, 0.9);
    const stonePlate = shadowMesh(this.torso, new THREE.DodecahedronGeometry(0.38, 0), stone, 0, 0.42, 0.24);
    stonePlate.scale.set(1.0, 0.8, 0.55);
    const chestMoss = shadowMesh(this.torso, new THREE.IcosahedronGeometry(0.42, 1), moss, -0.12, 0.66, 0.06);
    chestMoss.scale.set(1.12, 0.52, 1.04);
    const shoulderMoss = shadowMesh(this.torso, new THREE.IcosahedronGeometry(0.32, 0), mossLight, 0.34, 0.24, 0.08);
    shoulderMoss.scale.set(1.0, 0.5, 1.0);
    shadowMesh(this.torso, new THREE.BoxGeometry(0.9, 0.16, 0.5), barkDark, 0, 0.06, 0);
    for (const [fx, fy, fz] of [[-0.28, 0.78, 0.3], [0.2, 0.66, 0.36], [0.42, 0.32, 0.25]] as const) {
      shadowMesh(this.torso, new THREE.OctahedronGeometry(0.07, 0), flower, fx, fy, fz);
    }
    // Hanging moss strands.
    for (const [bx, bz] of [[-0.42, 0.18], [0.46, -0.06], [-0.18, -0.34]] as const) {
      const strand = shadowMesh(this.torso, new THREE.ConeGeometry(0.1, 0.54, 5), moss, bx, 0.14, bz);
      strand.rotation.x = Math.PI;
    }

    this.head.position.set(0, 0.86, 0.1);
    shadowMesh(this.head, new THREE.CylinderGeometry(0.15, 0.2, 0.22, 6), barkDark, 0, 0, 0);
    const skull = shadowMesh(this.head, new THREE.IcosahedronGeometry(0.32, 1), bark, 0, 0.2, 0.03);
    skull.scale.set(1.02, 0.94, 0.96);
    const cap = shadowMesh(this.head, new THREE.IcosahedronGeometry(0.34, 1), moss, 0, 0.4, -0.02);
    cap.scale.set(1.08, 0.52, 1.05);
    for (const side of [-1, 1] as const) {
      const eyeMesh = shadowMesh(this.head, new THREE.OctahedronGeometry(0.075, 0), eye, side * 0.13, 0.25, 0.29);
      eyeMesh.scale.set(1.2, 0.75, 0.5);
      const brow = shadowMesh(this.head, new THREE.BoxGeometry(0.2, 0.07, 0.08), mossLight, side * 0.13, 0.34, 0.27);
      brow.rotation.z = -side * 0.26;
      const twig = shadowMesh(this.head, new THREE.ConeGeometry(0.055, 0.5, 4), barkDark, side * 0.35, 0.48, 0);
      twig.rotation.z = side * -0.72;
      const leaf = shadowMesh(this.head, new THREE.IcosahedronGeometry(0.13, 0), mossLight, side * 0.5, 0.7, 0);
      leaf.scale.set(1.2, 0.6, 1.0);
    }
    const nose = shadowMesh(this.head, new THREE.ConeGeometry(0.075, 0.2, 4), stone, 0, 0.14, 0.32);
    nose.rotation.x = Math.PI / 2;
    shadowMesh(this.head, new THREE.BoxGeometry(0.2, 0.05, 0.05), barkDark, 0, 0.04, 0.3);

    for (const side of [-1, 1] as const) {
      const arm = side < 0 ? this.armL : this.armR;
      arm.position.set(side * 0.6, 0.72, 0);
      const shoulder = shadowMesh(arm, new THREE.DodecahedronGeometry(0.3, 0), moss, side * 0.02, 0, 0);
      shoulder.scale.set(1.1, 0.9, 1.05);
      const upper = shadowMesh(arm, new THREE.CylinderGeometry(0.17, 0.22, 0.52, 6), bark, 0, -0.26, 0);
      upper.rotation.z = side * -0.05;
      shadowMesh(arm, new THREE.CylinderGeometry(0.21, 0.26, 0.46, 6), barkDark, 0, -0.64, 0.04);
      const fist = shadowMesh(arm, new THREE.DodecahedronGeometry(0.27, 0), stone, 0, -0.9, 0.08);
      fist.scale.set(1.0, 0.9, 1.04);
      const armMoss = shadowMesh(arm, new THREE.IcosahedronGeometry(0.17, 0), mossLight, side * 0.08, -0.42, -0.06);
      armMoss.scale.set(1.1, 0.5, 1.0);
    }

    // Giant uprooted tree trunk club.
    this.club.position.set(0, -0.9, 0.12);
    shadowMesh(this.club, new THREE.CylinderGeometry(0.13, 0.16, 1.5, 6), barkDark, 0, 0.45, 0);
    const clubHead = shadowMesh(this.club, new THREE.DodecahedronGeometry(0.4, 0), bark, 0, 1.2, 0);
    clubHead.scale.set(1.0, 1.22, 1.0);
    const clubMoss = shadowMesh(this.club, new THREE.IcosahedronGeometry(0.38, 1), moss, 0.04, 1.42, 0);
    clubMoss.scale.set(1.05, 0.5, 1.05);
    for (const [sx, sy, sz, rz] of [[0.42, 1.16, 0, -Math.PI / 2], [-0.42, 1.16, 0, Math.PI / 2], [0, 1.2, 0.4, 0]] as const) {
      const thorn = shadowMesh(this.club, new THREE.ConeGeometry(0.075, 0.3, 4), barkDark, sx, sy, sz);
      thorn.rotation.z = rz;
      if (sz > 0) thorn.rotation.x = Math.PI / 2;
    }
  }

  // ---- Stone Golem ---------------------------------------------------------
  private buildStoneGolem(): void {
    const rock = this.reg(gameMaterial(0x8c8777, { roughness: 0.98 }));
    const rockDark = this.reg(gameMaterial(0x646054, { roughness: 1 }));
    const rockLight = this.reg(gameMaterial(0xb2a98e, { roughness: 0.96 }));
    const rune = this.reg(gameMaterial(0xffb347, { emissive: 0xe07a1c, emissiveIntensity: 2.0, roughness: 0.4 }));
    const moss = this.reg(gameMaterial(0x6d7d4c, { roughness: 0.97 }));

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
      shadowMesh(leg, new THREE.BoxGeometry(0.34, 0.44, 0.36), rockDark, 0, -0.2, 0);
      shadowMesh(leg, new THREE.BoxGeometry(0.4, 0.32, 0.42), rock, 0, -0.52, 0.02);
      shadowMesh(leg, new THREE.BoxGeometry(0.46, 0.18, 0.56), rockDark, 0, -0.74, 0.08);
      shadowMesh(leg, new THREE.BoxGeometry(0.26, 0.14, 0.2), rockLight, 0, -0.34, -0.2);
      return leg;
    };
    this.placeLeg(this.legL, buildLeg(-1));
    this.placeLeg(this.legR, buildLeg(1));

    // Blocky torso with a glowing rune core.
    const slab = shadowMesh(this.torso, new THREE.DodecahedronGeometry(0.56, 0), rock, 0, 0.4, 0);
    slab.scale.set(1.16, 1.02, 0.86);
    const slabTop = shadowMesh(this.torso, new THREE.BoxGeometry(0.86, 0.32, 0.56), rockDark, 0, 0.74, -0.02);
    slabTop.rotation.x = 0.06;
    const slabSide = shadowMesh(this.torso, new THREE.IcosahedronGeometry(0.34, 0), rockLight, 0.38, 0.44, 0.08);
    slabSide.scale.set(0.8, 1.0, 0.86);
    const slabSide2 = shadowMesh(this.torso, new THREE.IcosahedronGeometry(0.32, 0), rockDark, -0.4, 0.36, -0.06);
    slabSide2.scale.set(0.86, 0.9, 0.86);
    const core = shadowMesh(this.torso, new THREE.OctahedronGeometry(0.17, 0), rune, 0, 0.46, 0.42);
    core.scale.set(0.9, 1.15, 0.35);
    const coreRing = shadowMesh(this.torso, new THREE.TorusGeometry(0.24, 0.05, 4, 8), rockDark, 0, 0.46, 0.36);
    coreRing.scale.z = 0.55;
    shadowMesh(this.torso, new THREE.BoxGeometry(0.76, 0.14, 0.48), rockDark, 0, 0.08, 0);
    for (const [mx, my, mz] of [[-0.36, 0.84, -0.08], [0.16, 0.88, -0.12]] as const) {
      const patch = shadowMesh(this.torso, new THREE.IcosahedronGeometry(0.2, 0), moss, mx, my, mz);
      patch.scale.set(1.2, 0.4, 1.1);
    }

    this.head.position.set(0, 0.92, 0.08);
    const head = shadowMesh(this.head, new THREE.DodecahedronGeometry(0.29, 0), rock, 0, 0.16, 0.02);
    head.scale.set(1.06, 0.92, 0.96);
    shadowMesh(this.head, new THREE.BoxGeometry(0.42, 0.14, 0.26), rockDark, 0, -0.02, 0.1);
    for (const side of [-1, 1] as const) {
      const eyeMesh = shadowMesh(this.head, new THREE.OctahedronGeometry(0.07, 0), rune, side * 0.12, 0.2, 0.27);
      eyeMesh.scale.set(1.25, 0.7, 0.5);
      const socket = shadowMesh(this.head, new THREE.BoxGeometry(0.18, 0.12, 0.07), rockDark, side * 0.12, 0.2, 0.24);
      socket.rotation.z = side * 0.2;
    }
    shadowMesh(this.head, new THREE.BoxGeometry(0.08, 0.24, 0.08), rockLight, 0, 0.42, 0.1);

    for (const side of [-1, 1] as const) {
      const arm = side < 0 ? this.armL : this.armR;
      arm.position.set(side * 0.62, 0.74, 0);
      const pauldron = shadowMesh(arm, new THREE.DodecahedronGeometry(0.32, 0), rock, side * 0.02, 0, 0);
      pauldron.scale.set(1.1, 0.86, 1.05);
      shadowMesh(arm, new THREE.BoxGeometry(0.28, 0.44, 0.3), rockDark, 0, -0.3, 0);
      shadowMesh(arm, new THREE.BoxGeometry(0.34, 0.4, 0.36), rock, 0, -0.68, 0.04);
      const fist = shadowMesh(arm, new THREE.IcosahedronGeometry(0.3, 0), rockDark, 0, -0.98, 0.09);
      fist.scale.set(1.05, 0.9, 1.05);
      shadowMesh(arm, new THREE.ConeGeometry(0.09, 0.24, 4), rune, side * 0.2, -0.5, 0.16).rotation.x = Math.PI / 2;
    }

    // Massive stone maul fused to the right arm.
    this.club.position.set(0, -0.98, 0.12);
    shadowMesh(this.club, new THREE.CylinderGeometry(0.12, 0.15, 0.9, 6), rockDark, 0, 0.32, 0);
    const headBlock = shadowMesh(this.club, new THREE.DodecahedronGeometry(0.44, 0), rock, 0, 0.96, 0);
    headBlock.scale.set(1.12, 0.92, 0.96);
    shadowMesh(this.club, new THREE.BoxGeometry(0.7, 0.16, 0.56), rockLight, 0, 1.02, 0);
    for (const side of [-1, 1] as const) {
      shadowMesh(this.club, new THREE.ConeGeometry(0.09, 0.28, 4), rune, side * 0.38, 0.98, 0).rotation.z = side * -Math.PI / 2;
    }
    shadowMesh(this.club, new THREE.OctahedronGeometry(0.11, 0), rune, 0, 0.96, 0.43).scale.z = 0.5;
  }

  // ---- Goblin Warlord ------------------------------------------------------
  private buildGoblinWarlord(): void {
    const skin = this.reg(gameMaterial(0x648f48, { roughness: 0.9 }));
    const skinDark = this.reg(gameMaterial(0x456b32, { roughness: 0.92 }));
    const cloth = this.reg(gameMaterial(0x8d2f25, { roughness: 0.94 }));
    const clothDark = this.reg(gameMaterial(0x612019, { roughness: 0.95 }));
    const leather = this.reg(gameMaterial(0x4a3125, { roughness: 0.95 }));
    const steel = this.reg(gameMaterial(0x6d757d, { roughness: 0.42, metalness: 0.58 }));
    const steelDark = this.reg(gameMaterial(0x4a5158, { roughness: 0.5, metalness: 0.5 }));
    const bone = this.reg(gameMaterial(0xe9dcc0, { roughness: 0.78 }));
    const darkWood = this.reg(gameMaterial(0x4f3829, { roughness: 0.95 }));
    const mouth = this.reg(gameMaterial(0x241816, { roughness: 1 }));
    const eye = this.reg(gameMaterial(0xffb347, { emissive: 0xff5a1a, emissiveIntensity: 2.1, roughness: 0.4 }));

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
      shadowMesh(leg, new THREE.BoxGeometry(0.27, 0.36, 0.3), clothDark, 0, -0.18, 0);
      shadowMesh(leg, new THREE.BoxGeometry(0.24, 0.26, 0.27), skinDark, 0, -0.42, 0.01);
      shadowMesh(leg, new THREE.BoxGeometry(0.32, 0.2, 0.44), steelDark, 0, -0.55, 0.075);
      shadowMesh(leg, new THREE.BoxGeometry(0.2, 0.15, 0.1), steel, 0, -0.48, 0.24);
      return leg;
    };
    this.placeLeg(this.legL, buildLeg(-1));
    this.placeLeg(this.legR, buildLeg(1));

    const belly = shadowMesh(this.torso, new THREE.IcosahedronGeometry(0.46, 1), skin, 0, 0.4, 0);
    belly.scale.set(1.06, 1.04, 0.92);
    const plate = shadowMesh(this.torso, new THREE.IcosahedronGeometry(0.39, 1), steel, 0, 0.5, 0.15);
    plate.scale.set(1.08, 0.86, 0.55);
    const plateTrim = shadowMesh(this.torso, new THREE.TorusGeometry(0.32, 0.05, 4, 8), bone, 0, 0.5, 0.38);
    plateTrim.scale.set(1.0, 0.85, 0.6);
    shadowMesh(this.torso, new THREE.BoxGeometry(0.78, 0.13, 0.55), leather, 0, 0.14, 0);
    shadowMesh(this.torso, new THREE.OctahedronGeometry(0.12, 0), bone, 0, 0.14, 0.3).scale.z = 0.55;
    const pelt = shadowMesh(this.torso, new THREE.BoxGeometry(0.44, 0.4, 0.08), cloth, 0, -0.02, 0.31);
    pelt.rotation.z = 0.05;

    this.head.position.set(0, 0.84, 0.04);
    shadowMesh(this.head, new THREE.CylinderGeometry(0.15, 0.2, 0.18, 6), skinDark, 0, 0, 0);
    const skull = shadowMesh(this.head, new THREE.IcosahedronGeometry(0.3, 1), skin, 0, 0.19, 0.02);
    skull.scale.set(1.06, 0.96, 0.98);
    shadowMesh(this.head, new THREE.BoxGeometry(0.33, 0.13, 0.18), mouth, 0, 0.04, 0.22);
    const jaw = shadowMesh(this.head, new THREE.BoxGeometry(0.38, 0.1, 0.22), skinDark, 0, -0.01, 0.2);
    jaw.rotation.x = 0.08;
    for (const side of [-1, 1] as const) {
      const ear = shadowMesh(this.head, new THREE.ConeGeometry(0.13, 0.62, 4), skin, side * 0.38, 0.22, -0.01);
      ear.rotation.z = side * 1.14;
      const tusk = shadowMesh(this.head, new THREE.ConeGeometry(0.055, 0.24, 5), bone, side * 0.15, 0.04, 0.3);
      tusk.rotation.x = -0.25;
      tusk.rotation.z = side * -0.18;
      const eyeMesh = shadowMesh(this.head, new THREE.OctahedronGeometry(0.066, 0), eye, side * 0.115, 0.24, 0.285);
      eyeMesh.scale.set(1.15, 0.82, 0.55);
      const brow = shadowMesh(this.head, new THREE.BoxGeometry(0.17, 0.05, 0.06), steelDark, side * 0.115, 0.32, 0.275);
      brow.rotation.z = -side * 0.34;
      const horn = shadowMesh(this.head, new THREE.ConeGeometry(0.09, 0.58, 5), bone, side * 0.32, 0.5, 0.02);
      horn.rotation.z = side * -0.62;
      horn.rotation.x = -0.12;
    }
    const helm = shadowMesh(this.head, new THREE.SphereGeometry(0.33, 7, 4, 0, TAU, 0, 1.4), steel, 0, 0.22, 0);
    helm.scale.set(1.03, 0.92, 1.02);
    shadowMesh(this.head, new THREE.BoxGeometry(0.09, 0.3, 0.07), steel, 0, 0.27, 0.31);
    shadowMesh(this.head, new THREE.ConeGeometry(0.07, 0.26, 4), steelDark, 0, 0.56, 0.02);
    const nose = shadowMesh(this.head, new THREE.ConeGeometry(0.07, 0.19, 4), skinDark, 0, 0.18, 0.31);
    nose.rotation.x = Math.PI / 2;

    for (const side of [-1, 1] as const) {
      const arm = side < 0 ? this.armL : this.armR;
      arm.position.set(side * 0.52, 0.68, 0);
      const pauldron = shadowMesh(arm, new THREE.IcosahedronGeometry(0.23, 0), steel, side * 0.03, 0.0, 0);
      pauldron.scale.set(1.12, 0.85, 1.08);
      const spike = shadowMesh(arm, new THREE.ConeGeometry(0.075, 0.3, 4), bone, side * 0.16, 0.18, 0);
      spike.rotation.z = side * -0.6;
      shadowMesh(arm, new THREE.BoxGeometry(0.24, 0.4, 0.26), skin, 0, -0.24, 0);
      shadowMesh(arm, new THREE.BoxGeometry(0.27, 0.32, 0.29), leather, 0, -0.56, 0.04);
      shadowMesh(arm, new THREE.BoxGeometry(0.29, 0.1, 0.31), steel, 0, -0.52, 0.045);
      shadowMesh(arm, new THREE.IcosahedronGeometry(0.15, 1), skinDark, 0, -0.74, 0.11);
    }

    this.club.position.set(0, -0.74, 0.12);
    shadowMesh(this.club, new THREE.CylinderGeometry(0.075, 0.09, 0.95, 6), darkWood, 0, 0.28, 0);
    const clubHead = shadowMesh(this.club, new THREE.DodecahedronGeometry(0.31, 0), darkWood, 0, 0.9, 0);
    clubHead.scale.set(1.02, 1.28, 1.02);
    for (const [sx, sy, sz, rz, rx] of [
      [0.38, 0.9, 0, -Math.PI / 2, 0],
      [-0.38, 0.9, 0, Math.PI / 2, 0],
      [0, 0.9, 0.38, 0, Math.PI / 2],
      [0, 1.26, 0, 0, 0],
    ] as const) {
      const spike = shadowMesh(this.club, new THREE.ConeGeometry(0.085, 0.32, 4), bone, sx, sy, sz);
      spike.rotation.z = rz;
      spike.rotation.x = rx;
    }
    shadowMesh(this.club, new THREE.TorusGeometry(0.12, 0.035, 4, 6), bone, 0, 0.35, 0).rotation.x = Math.PI / 2;
    shadowMesh(this.club, new THREE.TorusGeometry(0.12, 0.035, 4, 6), bone, 0, 0.6, 0).rotation.x = Math.PI / 2;
  }

  // ---- Swamp Lich ----------------------------------------------------------
  private buildSwampLich(): void {
    const robe = this.reg(gameMaterial(0x2c3f3a, { roughness: 0.96 }));
    const robeDark = this.reg(gameMaterial(0x1c2a28, { roughness: 0.98 }));
    const robeTrim = this.reg(gameMaterial(0x4f7f6a, { roughness: 0.9 }));
    const bone = this.reg(gameMaterial(0xd6d2b6, { roughness: 0.85 }));
    const boneDark = this.reg(gameMaterial(0xa8a58c, { roughness: 0.9 }));
    const wood = this.reg(gameMaterial(0x3f3a2e, { roughness: 0.95 }));
    const glow = this.reg(gameMaterial(0x6dffc0, { emissive: 0x2ad89a, emissiveIntensity: 2.2, roughness: 0.35 }));
    const glowSoft = this.reg(gameMaterial(0x4bd6a8, { emissive: 0x1c8f74, emissiveIntensity: 1.2, roughness: 0.5 }));

    this.torsoY = 0.9;
    this.hover = 0.34;
    this.restTorsoX = 0.06;
    this.restHeadX = 0.02;
    this.restArmLX = 0.14;
    this.restArmLZ = -0.22;
    this.restArmRX = -0.5;
    this.restArmRZ = 0.22;
    this.restClubX = 0.02;
    this.restLegZ = 0.05;

    // Flowing tattered robe as the lower body.
    const robeBottom = shadowMesh(this.rig, new THREE.ConeGeometry(0.72, 1.15, 8, 1, true), robeDark, 0, 0.56, 0);
    robeBottom.position.y = 0.58;
    const tatterMat = new THREE.MeshStandardMaterial({ color: 0x233531, roughness: 0.98, side: THREE.DoubleSide, flatShading: true });
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * TAU;
      const strip = shadowMesh(this.rig, new THREE.ConeGeometry(0.19, 0.6 + (i % 3) * 0.14, 4), tatterMat, Math.cos(a) * 0.42, 0.12, Math.sin(a) * 0.42);
      strip.rotation.x = Math.PI;
      strip.rotation.z = Math.cos(a) * 0.28;
      strip.rotation.x += Math.sin(a) * 0.28;
    }
    const robeRim = shadowMesh(this.rig, new THREE.TorusGeometry(0.46, 0.055, 4, 10), robeTrim, 0, 0.98, 0);
    robeRim.rotation.x = Math.PI / 2;

    // Leg groups are thin robe flaps that sway while drifting.
    this.placeLeg(this.legL, this.buildLichFlap(-1, robeDark));
    this.placeLeg(this.legR, this.buildLichFlap(1, robe));

    const torsoRobe = shadowMesh(this.torso, new THREE.CylinderGeometry(0.34, 0.48, 0.62, 7), robe, 0, 0.28, 0);
    torsoRobe.scale.z = 0.88;
    const mantle = shadowMesh(this.torso, new THREE.TorusGeometry(0.33, 0.12, 5, 9), robeTrim, 0, 0.56, -0.02);
    mantle.rotation.x = Math.PI / 2;
    mantle.scale.set(1.04, 0.9, 0.85);
    // Exposed ribcage.
    for (let i = 0; i < 3; i++) {
      const rib = shadowMesh(this.torso, new THREE.TorusGeometry(0.2 - i * 0.02, 0.035, 4, 7, Math.PI * 1.2), bone, 0, 0.2 + i * 0.13, 0.22);
      rib.rotation.set(Math.PI / 2, 0, -Math.PI * 0.1);
      rib.scale.z = 0.62;
    }
    const amulet = shadowMesh(this.torso, new THREE.OctahedronGeometry(0.1, 0), glow, 0, 0.38, 0.33);
    amulet.scale.z = 0.55;
    shadowMesh(this.torso, new THREE.ConeGeometry(0.05, 0.26, 4), boneDark, -0.26, 0.24, 0.3).rotation.z = -0.4;

    this.head.position.set(0, 0.64, 0.04);
    shadowMesh(this.head, new THREE.CylinderGeometry(0.09, 0.12, 0.18, 5), bone, 0, 0, 0);
    const skull = shadowMesh(this.head, new THREE.IcosahedronGeometry(0.28, 1), bone, 0, 0.22, 0.04);
    skull.scale.set(0.94, 1.04, 0.98);
    // Deep hood framing the skull.
    const hood = shadowMesh(this.head, new THREE.ConeGeometry(0.42, 0.62, 7, 1, true), robe, 0, 0.34, -0.08);
    hood.material = robe;
    const hoodBack = shadowMesh(this.head, new THREE.IcosahedronGeometry(0.33, 1), robeDark, 0, 0.26, -0.18);
    hoodBack.scale.set(1.12, 1.02, 0.72);
    // Bone crown.
    for (let i = 0; i < 5; i++) {
      const a = -0.9 + i * 0.45;
      const spike = shadowMesh(this.head, new THREE.ConeGeometry(0.055, 0.36 + (i === 2 ? 0.18 : 0), 4), boneDark, Math.sin(a) * 0.28, 0.5, 0.04 + Math.cos(a) * 0.2);
      spike.rotation.z = -Math.sin(a) * 0.4;
    }
    for (const side of [-1, 1] as const) {
      const socket = shadowMesh(this.head, new THREE.BoxGeometry(0.11, 0.1, 0.06), robeDark, side * 0.09, 0.24, 0.29);
      shadowMesh(this.head, new THREE.OctahedronGeometry(0.045, 0), glow, side * 0.09, 0.24, 0.32).scale.z = 0.5;
    }
    shadowMesh(this.head, new THREE.ConeGeometry(0.045, 0.11, 4), robeDark, 0, 0.12, 0.3).rotation.x = Math.PI;
    const beard = shadowMesh(this.head, new THREE.ConeGeometry(0.13, 0.44, 5), glowSoft, 0, -0.1, 0.24);
    beard.rotation.x = 0.24;
    beard.scale.z = 0.6;

    for (const side of [-1, 1] as const) {
      const arm = side < 0 ? this.armL : this.armR;
      arm.position.set(side * 0.4, 0.6, 0);
      const sleeve = shadowMesh(arm, new THREE.ConeGeometry(0.17, 0.56, 5), robe, 0, -0.22, 0.02);
      sleeve.rotation.x = 0.1;
      shadowMesh(arm, new THREE.CylinderGeometry(0.06, 0.05, 0.34, 5), bone, 0, -0.48, 0.08);
      shadowMesh(arm, new THREE.IcosahedronGeometry(0.065, 1), boneDark, 0, -0.68, 0.12);
      const cuff = shadowMesh(arm, new THREE.TorusGeometry(0.14, 0.035, 4, 7), glowSoft, 0, -0.36, 0.05);
      cuff.rotation.x = Math.PI / 2;
    }

    // Tall staff with a glowing orb and bound skull.
    this.club.position.set(0, -0.68, 0.12);
    shadowMesh(this.club, new THREE.CylinderGeometry(0.045, 0.06, 1.85, 6), wood, 0, 0.62, 0);
    const orb = shadowMesh(this.club, new THREE.IcosahedronGeometry(0.18, 1), glow, 0, 1.58, 0);
    orb.scale.set(1, 1.05, 1);
    const orbCage = shadowMesh(this.club, new THREE.TorusGeometry(0.22, 0.03, 4, 8), boneDark, 0, 1.58, 0);
    orbCage.rotation.x = Math.PI / 2;
    const orbCage2 = shadowMesh(this.club, new THREE.TorusGeometry(0.22, 0.03, 4, 8), boneDark, 0, 1.58, 0);
    orbCage2.rotation.y = Math.PI / 2;
    for (const side of [-1, 1] as const) {
      const prong = shadowMesh(this.club, new THREE.ConeGeometry(0.05, 0.36, 4), wood, side * 0.13, 1.42, 0);
      prong.rotation.z = side * -0.5;
    }
    // Small lantern skull below the orb.
    const charm = shadowMesh(this.club, new THREE.IcosahedronGeometry(0.11, 1), bone, 0, 1.16, 0.04);
    charm.scale.set(0.9, 1.05, 0.86);
    for (const side of [-1, 1] as const) {
      shadowMesh(this.club, new THREE.OctahedronGeometry(0.028, 0), glow, side * 0.04, 1.17, 0.13);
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
    const flap = shadowMesh(leg, new THREE.ConeGeometry(0.2, 0.9, 5), material, 0, -0.42, 0);
    flap.rotation.x = Math.PI;
    return leg;
  }

  // ---- Ember Dragon --------------------------------------------------------
  private buildEmberDragon(): void {
    const scale = this.reg(gameMaterial(0x4b2a24, { roughness: 0.86 }));
    const scaleDark = this.reg(gameMaterial(0x2d1a18, { roughness: 0.9 }));
    const belly = this.reg(gameMaterial(0x8c4428, { roughness: 0.88 }));
    const bellyEmber = this.reg(gameMaterial(0xff8a3c, { emissive: 0xd94c16, emissiveIntensity: 1.0, roughness: 0.6 }));
    const hornMat = this.reg(gameMaterial(0xd9c6a3, { roughness: 0.78 }));
    const membrane = this.reg(gameMaterial(0x6a2d22, { roughness: 0.9, side: THREE.DoubleSide }));
    const membraneEmber = this.reg(gameMaterial(0xff7a2f, { emissive: 0xe24a12, emissiveIntensity: 1.1, roughness: 0.6, side: THREE.DoubleSide }));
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

    // Rear legs (legL / legR).
    const buildBackLeg = (side: -1 | 1): THREE.Group => {
      const leg = new THREE.Group();
      leg.position.set(side * 0.4, 0.74, -0.34);
      shadowMesh(leg, new THREE.BoxGeometry(0.28, 0.46, 0.36), scaleDark, side * 0.08, -0.2, 0);
      shadowMesh(leg, new THREE.BoxGeometry(0.22, 0.38, 0.26), scale, side * 0.12, -0.56, 0.06);
      shadowMesh(leg, new THREE.DodecahedronGeometry(0.2, 0), scaleDark, side * 0.14, -0.78, 0.14);
      for (let i = -1; i <= 1; i++) {
        const claw = shadowMesh(leg, new THREE.ConeGeometry(0.055, 0.24, 4), hornMat, side * 0.14 + i * 0.09, -0.88, 0.32);
        claw.rotation.x = Math.PI / 2.3;
      }
      const thigh = shadowMesh(leg, new THREE.IcosahedronGeometry(0.25, 0), scale, side * 0.02, -0.02, 0);
      thigh.scale.set(0.9, 1.0, 1.15);
      return leg;
    };
    this.placeLeg(this.legL, buildBackLeg(-1));
    this.placeLeg(this.legR, buildBackLeg(1));

    // Horizontal dragon body.
    const body = shadowMesh(this.torso, new THREE.IcosahedronGeometry(0.62, 1), scale, 0, 0.12, -0.12);
    body.scale.set(0.96, 0.9, 1.42);
    const bellyMesh = shadowMesh(this.torso, new THREE.IcosahedronGeometry(0.5, 1), belly, 0, -0.04, 0.08);
    bellyMesh.scale.set(0.74, 0.7, 1.25);
    // Glowing chest plates.
    for (let i = 0; i < 4; i++) {
      const plate = shadowMesh(this.torso, new THREE.BoxGeometry(0.46 - i * 0.05, 0.13, 0.5), bellyEmber, 0, -0.26 + i * 0.02, 0.38 - i * 0.26);
      plate.rotation.x = 0.1;
    }
    // Back spines.
    for (let i = 0; i < 5; i++) {
      const spine = shadowMesh(this.torso, new THREE.ConeGeometry(0.09, 0.34 - i * 0.025, 4), hornMat, 0, 0.7 - i * 0.03, 0.34 - i * 0.3);
      spine.rotation.x = -0.32;
    }

    // Tail sweeping behind.
    const tail = new THREE.Group();
    tail.position.set(0, 0.04, -0.86);
    this.torso.add(tail);
    let tailZ = 0;
    let tailY = 0;
    let tailRadius = 0.3;
    for (let i = 0; i < 5; i++) {
      const segment = shadowMesh(tail, new THREE.ConeGeometry(tailRadius, 0.62, 6), i % 2 === 0 ? scale : scaleDark, 0, tailY, tailZ - 0.28);
      segment.rotation.x = -Math.PI / 2 - 0.14 * i;
      segment.rotation.z = Math.sin(i * 1.3) * 0.08;
      tailZ -= 0.4;
      tailY += 0.03 * i;
      tailRadius *= 0.8;
    }
    const tailSpade = shadowMesh(tail, new THREE.ConeGeometry(0.26, 0.5, 4), membraneEmber, 0, tailY, tailZ - 0.2);
    tailSpade.rotation.x = -Math.PI / 2;
    tailSpade.scale.z = 0.3;

    // Neck and head.
    this.head.position.set(0, 0.28, 0.72);
    const neck = shadowMesh(this.head, new THREE.CylinderGeometry(0.24, 0.34, 0.66, 6), scale, 0, 0.14, 0.18);
    neck.rotation.x = 0.72;
    for (let i = 0; i < 3; i++) {
      const neckSpine = shadowMesh(this.head, new THREE.ConeGeometry(0.07, 0.24, 4), hornMat, 0, 0.24 + i * 0.15, 0.06 + i * 0.11);
      neckSpine.rotation.x = -0.55;
    }
    const skull = shadowMesh(this.head, new THREE.DodecahedronGeometry(0.36, 0), scale, 0, 0.42, 0.56);
    skull.scale.set(0.94, 0.82, 1.18);
    const snout = shadowMesh(this.head, new THREE.BoxGeometry(0.34, 0.22, 0.48), scaleDark, 0, 0.36, 0.92);
    snout.rotation.x = 0.06;
    const jaw = shadowMesh(this.head, new THREE.BoxGeometry(0.3, 0.11, 0.44), belly, 0, 0.23, 0.9);
    jaw.rotation.x = -0.12;
    for (const side of [-1, 1] as const) {
      const eyeMesh = shadowMesh(this.head, new THREE.OctahedronGeometry(0.075, 0), eye, side * 0.24, 0.47, 0.8);
      eyeMesh.scale.set(0.65, 0.8, 1.15);
      const brow = shadowMesh(this.head, new THREE.BoxGeometry(0.18, 0.07, 0.28), scaleDark, side * 0.24, 0.56, 0.76);
      brow.rotation.z = -side * 0.26;
      const hornMain = shadowMesh(this.head, new THREE.ConeGeometry(0.085, 0.72, 5), hornMat, side * 0.2, 0.66, 0.32);
      hornMain.rotation.x = -0.94;
      hornMain.rotation.z = side * -0.18;
      const hornSmall = shadowMesh(this.head, new THREE.ConeGeometry(0.055, 0.34, 4), hornMat, side * 0.26, 0.48, 0.34);
      hornSmall.rotation.x = -1.08;
      hornSmall.rotation.z = side * -0.3;
      // Nostril glow and teeth.
      shadowMesh(this.head, new THREE.OctahedronGeometry(0.03, 0), eye, side * 0.1, 0.4, 1.16);
      for (let i = 0; i < 3; i++) {
        const fang = shadowMesh(this.head, new THREE.ConeGeometry(0.035, 0.16, 4), tooth, side * (0.1 + i * 0.03), 0.29, 0.82 + i * 0.11);
        fang.rotation.x = Math.PI;
      }
    }
    const hornCenter = shadowMesh(this.head, new THREE.ConeGeometry(0.07, 0.4, 4), hornMat, 0, 0.7, 0.5);
    hornCenter.rotation.x = -0.62;

    // Wings.
    for (const side of [-1, 1] as const) {
      const wing = new THREE.Group();
      wing.position.set(side * 0.42, 0.46, 0.06);
      this.torso.add(wing);
      const armBone = shadowMesh(wing, new THREE.CylinderGeometry(0.075, 0.1, 1.2, 5), scaleDark, side * 0.52, 0.24, -0.08);
      armBone.rotation.z = side * -1.05;
      armBone.rotation.y = side * -0.18;
      // Membrane built from flat triangles.
      const positions = new Float32Array([
        0, 0, 0,
        side * 1.0, 0.48, -0.12,
        side * 1.48, 0.02, 0.16,
        side * 0.92, -0.46, 0.08,
        side * 0.42, -0.26, -0.05,
      ]);
      const indices = side > 0 ? [0, 1, 2, 0, 2, 3, 0, 3, 4] : [0, 2, 1, 0, 3, 2, 0, 4, 3];
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      geo.setIndex(indices);
      geo.computeVertexNormals();
      const membraneMesh = shadowMesh(wing, geo, membrane, 0, 0, 0);
      membraneMesh.receiveShadow = false;
      // Glowing tear lines on the membrane.
      const tear = shadowMesh(wing, new THREE.BoxGeometry(0.07, 0.64, 0.05), membraneEmber, side * 0.74, 0.02, 0.06);
      tear.rotation.z = side * -0.98;
      const tear2 = shadowMesh(wing, new THREE.BoxGeometry(0.06, 0.46, 0.05), membraneEmber, side * 0.44, 0.08, 0.02);
      tear2.rotation.z = side * -0.56;
      this.addWing(wing, wing.rotation.z, wing.rotation.y, side);
    }

    // Front legs / claws (armL / armR).
    for (const side of [-1, 1] as const) {
      const arm = side < 0 ? this.armL : this.armR;
      arm.position.set(side * 0.46, 0.02, 0.36);
      shadowMesh(arm, new THREE.IcosahedronGeometry(0.25, 0), scale, 0, 0, 0).scale.set(0.9, 1.0, 1.1);
      shadowMesh(arm, new THREE.BoxGeometry(0.24, 0.5, 0.3), scaleDark, side * 0.06, -0.3, 0.08);
      shadowMesh(arm, new THREE.BoxGeometry(0.2, 0.32, 0.22), scale, side * 0.1, -0.64, 0.12);
      const paw = shadowMesh(arm, new THREE.DodecahedronGeometry(0.19, 0), scaleDark, side * 0.12, -0.82, 0.22);
      paw.scale.set(1.05, 0.8, 1.2);
      for (let i = -1; i <= 1; i++) {
        const claw = shadowMesh(arm, new THREE.ConeGeometry(0.055, 0.26, 4), hornMat, side * 0.12 + i * 0.09, -0.86, 0.4);
        claw.rotation.x = Math.PI / 2.3;
      }
      // Molten shoulder spikes.
      const spike = shadowMesh(arm, new THREE.ConeGeometry(0.085, 0.34, 4), membraneEmber, side * 0.16, 0.18, -0.06);
      spike.rotation.z = side * -0.5;
    }

    // Molten ember orb clutched in the right claw (attack focus).
    this.club.position.set(0, -0.86, 0.24);
    const orb = shadowMesh(this.club, new THREE.IcosahedronGeometry(0.16, 1), bellyEmber, 0, 0.02, 0.24);
    orb.scale.set(1, 1.0, 1.0);
    for (const [fx, fy, fz] of [[0.14, 0.1, 0.34], [-0.12, 0.06, 0.36], [0.02, 0.16, 0.4]] as const) {
      shadowMesh(this.club, new THREE.TetrahedronGeometry(0.055, 0), eye, fx, fy, fz);
    }
  }

  // ---- Chaos Titan (Wilderness endgame boss) -------------------------------
  private buildChaosTitan(): void {
    const obsidian = this.reg(gameMaterial(0x241d2c, { roughness: 0.86 }));
    const armor = this.reg(gameMaterial(0x4d3550, { roughness: 0.62, metalness: 0.38 }));
    const ember = this.reg(gameMaterial(0xff4b3a, { emissive: 0xff2d1a, emissiveIntensity: 2.1, roughness: 0.38 }));
    const gold = this.reg(gameMaterial(0xffc46e, { emissive: 0x8a4d10, emissiveIntensity: 0.7, roughness: 0.48, metalness: 0.35 }));
    const voidMat = this.reg(gameMaterial(0x130e19, { roughness: 0.96 }));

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
      shadowMesh(leg, new THREE.BoxGeometry(0.34, 0.56, 0.38), obsidian, 0, -0.26, 0);
      shadowMesh(leg, new THREE.DodecahedronGeometry(0.24, 0), armor, 0, -0.5, 0.07);
      shadowMesh(leg, new THREE.BoxGeometry(0.46, 0.24, 0.64), armor, 0, -0.7, 0.1);
      shadowMesh(leg, new THREE.BoxGeometry(0.12, 0.42, 0.12), ember, side * 0.16, -0.46, 0.24);
      const toe = shadowMesh(leg, new THREE.ConeGeometry(0.11, 0.3, 4), gold, side * 0.15, -0.68, 0.46);
      toe.rotation.x = Math.PI / 2;
      return leg;
    };
    this.placeLeg(this.legL, buildLeg(-1));
    this.placeLeg(this.legR, buildLeg(1));

    // Armoured barrel chest with a cracked molten core.
    const chest = shadowMesh(this.torso, new THREE.BoxGeometry(1.02, 0.88, 0.68), armor, 0, 0.48, 0);
    chest.scale.set(1.04, 1.0, 0.94);
    shadowMesh(this.torso, new THREE.BoxGeometry(0.86, 0.26, 0.62), obsidian, 0, 0.05, 0);
    const core = shadowMesh(this.torso, new THREE.OctahedronGeometry(0.24, 0), ember, 0, 0.5, 0.36);
    core.scale.set(1.0, 1.2, 0.55);
    const coreRing = shadowMesh(this.torso, new THREE.TorusGeometry(0.3, 0.055, 4, 8), gold, 0, 0.5, 0.38);
    coreRing.rotation.x = Math.PI / 2;
    for (const side of [-1, 1] as const) {
      shadowMesh(this.torso, new THREE.BoxGeometry(0.14, 0.7, 0.06), ember, side * 0.24, 0.5, 0.38).rotation.z = side * 0.42;
      const pad = shadowMesh(this.torso, new THREE.DodecahedronGeometry(0.364, 0), armor, side * 0.64, 0.78, 0);
      pad.scale.set(1.08, 0.86, 1.0);
    }
    for (const [sx, sy, sz, s] of [[-0.78, 1.06, 0, 0.24], [-0.55, 1.02, -0.28, 0.2], [0.78, 1.06, 0, 0.24], [0.55, 1.02, -0.28, 0.2]] as const) {
      shadowMesh(this.torso, new THREE.ConeGeometry(0.16, 0.66, 4), gold, sx, sy, sz).scale.setScalar(s / 0.24 + 0.4);
    }
    // Chains hanging from the waist.
    for (const side of [-1, 1] as const) {
      for (let i = 0; i < 3; i++) shadowMesh(this.torso, new THREE.TorusGeometry(0.09, 0.026, 4, 6), voidMat, side * (0.35 + i * 0.03), 0.02 - i * 0.16, 0.34);
    }

    // Horned helm and burning eyes.
    this.head.position.set(0, 0.96, 0.08);
    shadowMesh(this.head, new THREE.BoxGeometry(0.44, 0.42, 0.46), obsidian, 0, 0.16, 0.02);
    shadowMesh(this.head, new THREE.BoxGeometry(0.36, 0.12, 0.5), armor, 0, 0.39, 0);
    shadowMesh(this.head, new THREE.BoxGeometry(0.3, 0.2, 0.08), voidMat, 0, 0.1, 0.26);
    for (const side of [-1, 1] as const) {
      const horn = shadowMesh(this.head, new THREE.ConeGeometry(0.11, 0.68, 5), gold, side * 0.3, 0.46, 0);
      horn.rotation.z = side * -0.72;
      horn.rotation.x = -0.2;
      const eye = shadowMesh(this.head, new THREE.OctahedronGeometry(0.08, 0), ember, side * 0.11, 0.14, 0.3);
      eye.scale.set(1.3, 0.8, 0.55);
    }
    for (let i = -1; i <= 1; i++) shadowMesh(this.head, new THREE.ConeGeometry(0.04, 0.16, 4), gold, i * 0.1, -0.02, 0.28).rotation.x = Math.PI;

    // Colossal gauntlets.
    for (const side of [-1, 1] as const) {
      const arm = side < 0 ? this.armL : this.armR;
      arm.position.set(side * 0.68, 0.76, 0);
      shadowMesh(arm, new THREE.DodecahedronGeometry(0.28, 0), armor, side * 0.04, 0, 0).scale.set(1.12, 0.9, 1.06);
      shadowMesh(arm, new THREE.CylinderGeometry(0.16, 0.2, 0.5, 6), obsidian, 0, -0.27, 0);
      shadowMesh(arm, new THREE.CylinderGeometry(0.2, 0.25, 0.42, 6), armor, 0, -0.62, 0.04);
      const gauntlet = shadowMesh(arm, new THREE.DodecahedronGeometry(0.28, 0), voidMat, 0, -0.88, 0.08);
      gauntlet.scale.set(1.12, 0.96, 1.12);
      shadowMesh(arm, new THREE.BoxGeometry(0.08, 0.3, 0.08), ember, side * 0.18, -0.42, 0.12);
    }

    // Molten maul in the right hand.
    this.club.position.set(0, -0.88, 0.12);
    shadowMesh(this.club, new THREE.CylinderGeometry(0.11, 0.14, 1.45, 6), obsidian, 0, 0.45, 0);
    shadowMesh(this.club, new THREE.TorusGeometry(0.13, 0.04, 4, 7), gold, 0, 0.72, 0).rotation.x = Math.PI / 2;
    const maul = shadowMesh(this.club, new THREE.DodecahedronGeometry(0.42, 0), armor, 0, 1.26, 0);
    maul.scale.set(1.15, 0.92, 1.05);
    const maulCore = shadowMesh(this.club, new THREE.OctahedronGeometry(0.22, 0), ember, 0, 1.26, 0.34);
    maulCore.scale.set(1.0, 1.1, 0.5);
    for (const side of [-1, 1] as const) {
      const spike = shadowMesh(this.club, new THREE.ConeGeometry(0.1, 0.36, 4), gold, side * 0.44, 1.26, 0);
      spike.rotation.z = side * -Math.PI * 0.5;
    }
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

  private setFlash(on: boolean): void {
    if (this.flashOn === on) return;
    this.flashOn = on;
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

  reset(): void {
    this.alive = true;
    this.hp = this.maxHp;
    this.state = 'idle';
    this.prevState = 'idle';
    this.facing = 0;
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
    this.updateTelegraphVisuals(0);
  }

  /** Host-side hit application. Returns true when the blow defeats the boss. */
  takeHit(damage: number, dirX: number, dirZ: number): boolean {
    if (!this.alive) return false;
    const mitigation = 1 - (this.def.defense ?? 0);
    const dealt = Math.max(1, Math.round(Math.max(1, Math.floor(damage)) * mitigation));
    this.hp = Math.max(0, this.hp - dealt);
    this.flashClock = 0.16;
    this.setFlash(true);
    const dirLength = Math.hypot(dirX, dirZ) || 1;
    const force = this.state === 'slam' ? 1.0 : 2.6;
    this.knockback.set((dirX / dirLength) * force, (dirZ / dirLength) * force);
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

  /** Per-frame rendering for the host simulation with interpolated movement. */
  updateVisual(dt: number, time: number, alpha: number): void {
    const step = Math.min(dt, 0.05);
    this.animTime += step;
    if (this.flashClock > 0) {
      this.flashClock -= step;
      if (this.flashClock <= 0) this.setFlash(false);
    }
    const x = this.prevSimX + (this.simX - this.prevSimX) * alpha;
    const z = this.prevSimZ + (this.simZ - this.prevSimZ) * alpha;
    this.root.position.set(x, 0, z);
    this.root.rotation.y = this.facing;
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
