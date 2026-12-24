import * as THREE from 'three';
import {
  ENEMY_DEFS,
  ZONE_BY_ID,
  type EnemyKind,
  type EnemySpawnDef,
} from './config';
import { gameMaterial, shadowMesh } from './Character';
import { bakeRigidGroups } from '../engine/RigBaker';
import { makeBlobShadow } from '../engine/ContactShadow';
import { CONTACT_SHADOW_Y } from '../world/groundLayers';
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
  material: THREE.MeshStandardMaterial;
  emissive: number;
  intensity: number;
}

type ResolveCircle = (position: THREE.Vector3, radius: number) => void;

const ATTACK_DURATION = 0.92;
const ATTACK_HIT_TIME = 0.5;
const HIT_STUN = 0.24;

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
  readonly damage: number;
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

  constructor(index: number, spawn: EnemySpawnDef) {
    const def = ENEMY_DEFS[spawn.type];
    const zone = ZONE_BY_ID.get(spawn.zone) ?? { x: 0, z: 0, radius: 30 };
    this.index = index;
    this.kind = spawn.type;
    this.home = { ...spawn.home };
    this.patrols = spawn.patrol.map((point) => ({ ...point }));
    this.damage = def.damage;
    this.displayName = def.name;
    this.killXp = def.killXp;
    this.maxHp = def.maxHp;
    this.hp = this.maxHp;
    this.leash = spawn.leash;
    this.respawnTime = def.respawn;
    this.moveSpeed = def.speed;
    this.reach = spawn.type === 'rockCrab' || spawn.type === 'spider' ? 2.0 : spawn.type === 'goblinBrute' ? 2.5 : 2.25;
    this.bodyRadius = spawn.type === 'goblinBrute' || spawn.type === 'darkKnight' ? 0.56 : 0.48;
    this.bodyStyle = spawn.type === 'spider' ? 'spider' : spawn.type === 'rockCrab' ? 'crab' : 'humanoid';
    this.zoneCenter = { x: zone.x, z: zone.z };
    this.zoneRadius = zone.radius;

    this.root.name = `Enemy-${spawn.type}-${index + 1}`;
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

    // Crisp blob contact shadow on the ground under every enemy.
    const rootScale = this.root.scale.x || 1;
    const shadowDiameter = spawn.type === 'spider' ? 1.85
      : spawn.type === 'rockCrab' ? 1.7
        : spawn.type === 'goblinBrute' ? 1.5
          : spawn.type === 'darkKnight' ? 1.38
            : 1.08;
    const blob = makeBlobShadow(shadowDiameter / rootScale, CONTACT_SHADOW_Y / rootScale);
    blob.rotation.y = 0.25;
    this.root.add(blob);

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
  }

  private reg(material: THREE.MeshStandardMaterial): THREE.MeshStandardMaterial {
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
    }
  }

  // ---- Giant Spider --------------------------------------------------------
  private buildSpider(): void {
    const chitin = this.reg(gameMaterial(0x2b2320, { roughness: 0.82 }));
    const chitinLight = this.reg(gameMaterial(0x44372e, { roughness: 0.86 }));
    const belly = this.reg(gameMaterial(0x5b2c27, { roughness: 0.9 }));
    const eye = this.reg(gameMaterial(0xff4b2e, { emissive: 0xff2a12, emissiveIntensity: 2.1, roughness: 0.35 }));
    const fang = this.reg(gameMaterial(0xe8dcc0, { roughness: 0.7 }));

    this.torso.position.set(0, 0.62, 0);
    const abdomen = this.regShadow(shadowMesh(this.torso, new THREE.IcosahedronGeometry(0.62, 1), chitin, 0, 0.24, -0.48));
    abdomen.scale.set(1.0, 0.9, 1.18);
    const marking = shadowMesh(this.torso, new THREE.OctahedronGeometry(0.24, 0), belly, 0, 0.54, -0.62);
    marking.scale.set(0.9, 0.42, 1.3);
    const thorax = shadowMesh(this.torso, new THREE.IcosahedronGeometry(0.4, 1), chitinLight, 0, 0.12, 0.24);
    thorax.scale.set(1.05, 0.86, 1.05);

    this.head.position.set(0, 0.06, 0.62);
    const face = shadowMesh(this.head, new THREE.IcosahedronGeometry(0.26, 1), chitinLight, 0, 0, 0);
    face.scale.set(1.0, 0.82, 0.9);
    for (const [ex, ey, es] of [
      [-0.13, 0.08, 0.075], [0.13, 0.08, 0.075], [-0.22, 0.02, 0.05], [0.22, 0.02, 0.05],
    ] as const) {
      const eyeMesh = shadowMesh(this.head, new THREE.OctahedronGeometry(es, 0), eye, ex, ey, 0.21);
      eyeMesh.scale.z = 0.6;
    }
    for (const side of [-1, 1] as const) {
      const fangMesh = shadowMesh(this.head, new THREE.ConeGeometry(0.055, 0.28, 5), fang, side * 0.11, -0.2, 0.22);
      fangMesh.rotation.x = Math.PI + side * 0.15;
      const arm = side < 0 ? this.armL : this.armR;
      arm.position.set(side * 0.32, 0, 0.3);
      shadowMesh(arm, new THREE.CylinderGeometry(0.055, 0.085, 0.7, 5), chitin, side * 0.24, -0.1, 0.28).rotation.z = side * -1.05;
      shadowMesh(arm, new THREE.ConeGeometry(0.08, 0.3, 5), chitinLight, side * 0.52, -0.24, 0.46).rotation.z = side * -2.1;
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
      group.position.set(side * 0.3, 0.08, 0);
      this.rig.add(group);
      const baseYaw = side * (Math.PI / 2 + legSpecs[0].yaw);
      void baseYaw;
      legSpecs.forEach((spec, i) => {
        const leg = new THREE.Group();
        leg.position.set(side * 0.24, 0, spec.z);
        leg.rotation.y = side * spec.yaw * 0.35;
        const upper = shadowMesh(leg, new THREE.CylinderGeometry(0.05, 0.07, spec.len * 0.6, 5), chitin, side * 0.24, 0.12, 0);
        upper.rotation.z = side * -1.0;
        upper.rotation.x = (i - 1.5) * 0.12;
        const lower = shadowMesh(leg, new THREE.CylinderGeometry(0.035, 0.06, spec.len * 0.72, 5), chitinLight, side * 0.64, -0.24, (i - 1.5) * 0.14);
        lower.rotation.z = side * 0.32;
        lower.rotation.x = (i - 1.5) * 0.16;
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

    this.torso.position.set(0, 0.56, 0);
    const body = shadowMesh(this.torso, new THREE.DodecahedronGeometry(0.68, 0), shell, 0, 0.12, -0.04);
    body.scale.set(1.25, 0.7, 1.05);
    body.rotation.set(0.1, 0.35, 0.05);
    const ridge = shadowMesh(this.torso, new THREE.IcosahedronGeometry(0.38, 0), shellDark, -0.14, 0.45, -0.16);
    ridge.scale.set(1.3, 0.55, 1.05);
    const ridge2 = shadowMesh(this.torso, new THREE.IcosahedronGeometry(0.28, 0), shellLight, 0.35, 0.32, 0.2);
    ridge2.scale.set(1.1, 0.55, 1.0);
    for (const [cx, cy, cz, s] of [[-0.36, 0.34, 0.3, 0.1], [0.08, 0.5, 0.1, 0.12], [0.46, 0.18, -0.24, 0.09]] as const) {
      const shard = shadowMesh(this.torso, new THREE.OctahedronGeometry(s, 0), crystal, cx, cy, cz);
      shard.rotation.z = 0.3;
    }
    this.head.position.set(0, -0.04, 0.52);
    for (const side of [-1, 1] as const) {
      shadowMesh(this.head, new THREE.CylinderGeometry(0.035, 0.045, 0.22, 5), shellDark, side * 0.15, 0.08, 0.08);
      const eyeMesh = shadowMesh(this.head, new THREE.OctahedronGeometry(0.075, 0), eye, side * 0.15, 0.2, 0.12);
      eyeMesh.scale.set(1.1, 0.85, 0.55);
    }
    // Big pincer claws.
    for (const side of [-1, 1] as const) {
      const arm = side < 0 ? this.armL : this.armR;
      arm.position.set(side * 0.58, 0.02, 0.34);
      const fore = shadowMesh(arm, new THREE.CylinderGeometry(0.09, 0.13, 0.5, 5), shellDark, side * 0.16, -0.02, 0.24);
      fore.rotation.x = 1.05;
      fore.rotation.z = side * -0.35;
      const claw = shadowMesh(arm, new THREE.DodecahedronGeometry(0.25, 0), clawMat, side * 0.3, 0.02, 0.55);
      claw.scale.set(0.85, 0.72, 1.25);
      const upper = shadowMesh(arm, new THREE.ConeGeometry(0.075, 0.34, 5), shellLight, side * 0.32, 0.14, 0.78);
      upper.rotation.x = 1.4;
      const lower = shadowMesh(arm, new THREE.ConeGeometry(0.07, 0.3, 5), shellLight, side * 0.3, -0.1, 0.78);
      lower.rotation.x = 1.8;
    }
    // Three stubby walking legs per side.
    for (const side of [-1, 1] as const) {
      for (let i = 0; i < 3; i++) {
        const leg = new THREE.Group();
        leg.position.set(side * 0.55, 0.08, -0.34 + i * 0.3);
        leg.rotation.z = side * -0.72;
        shadowMesh(leg, new THREE.CylinderGeometry(0.06, 0.09, 0.56, 5), shellDark, side * 0.26, -0.14, 0);
        const tip = shadowMesh(leg, new THREE.ConeGeometry(0.06, 0.18, 4), shellLight, side * 0.54, -0.38, 0);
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
    const cloth = this.reg(gameMaterial(brute ? 0x5c3f2b : 0x6f3a2e, { roughness: 0.94 }));
    const leather = this.reg(gameMaterial(0x4a3125, { roughness: 0.95 }));
    const steel = this.reg(gameMaterial(0x6d757d, { roughness: 0.42, metalness: 0.58 }));
    const steelDark = this.reg(gameMaterial(0x4a5158, { roughness: 0.5, metalness: 0.5 }));
    const bone = this.reg(gameMaterial(0xe9dcc0, { roughness: 0.78 }));
    const darkWood = this.reg(gameMaterial(0x4f3829, { roughness: 0.95 }));
    const eye = this.reg(gameMaterial(0xffb347, { emissive: 0xff5a1a, emissiveIntensity: 2.0, roughness: 0.4 }));

    // Build the legs directly inside their animated groups.
    this.buildLegInto(this.legL, -1, brute, cloth, skinDark, leather, steelDark);
    this.buildLegInto(this.legR, 1, brute, cloth, skinDark, leather, steelDark);

    this.torso.position.set(0, brute ? 0.62 : 0.58, 0);
    const belly = shadowMesh(this.torso, new THREE.IcosahedronGeometry(brute ? 0.5 : 0.4, 1), skin, 0, brute ? 0.46 : 0.4, 0);
    belly.scale.set(brute ? 1.16 : 1.02, brute ? 1.05 : 1.0, 0.9);
    const vest = shadowMesh(this.torso, new THREE.CylinderGeometry(brute ? 0.46 : 0.36, brute ? 0.48 : 0.34, brute ? 0.56 : 0.48, 6), cloth, 0, 0.52, 0);
    vest.scale.z = 0.78;
    shadowMesh(this.torso, new THREE.BoxGeometry(brute ? 0.88 : 0.7, 0.13, 0.52), leather, 0, brute ? 0.2 : 0.16, 0);
    shadowMesh(this.torso, new THREE.OctahedronGeometry(0.11, 0), bone, 0, brute ? 0.2 : 0.16, 0.29).scale.z = 0.55;
    if (brute) {
      const plate = shadowMesh(this.torso, new THREE.IcosahedronGeometry(0.4, 1), steelDark, 0, 0.56, 0.16);
      plate.scale.set(1.14, 0.9, 0.55);
      const trim = shadowMesh(this.torso, new THREE.TorusGeometry(0.33, 0.045, 4, 8), bone, 0, 0.56, 0.37);
      trim.scale.set(1.0, 0.82, 0.6);
    } else {
      // Scout quiver strap and a small shoulder cape.
      const strap = shadowMesh(this.torso, new THREE.BoxGeometry(0.09, 0.64, 0.05), leather, 0, 0.5, 0.30);
      strap.rotation.z = 0.6;
      const cape = shadowMesh(this.torso, new THREE.BoxGeometry(0.52, 0.62, 0.06), leather, 0, 0.4, -0.28);
      cape.rotation.x = -0.12;
    }

    this.head.position.set(0, brute ? 0.86 : 0.8, 0.04);
    shadowMesh(this.head, new THREE.CylinderGeometry(0.13, 0.17, 0.16, 6), skinDark, 0, 0, 0);
    const skull = shadowMesh(this.head, new THREE.IcosahedronGeometry(brute ? 0.3 : 0.27, 1), skin, 0, 0.19, 0.02);
    skull.scale.set(1.04, 0.98, 0.96);
    shadowMesh(this.head, new THREE.BoxGeometry(0.3, 0.11, 0.16), darkWood, 0, 0.05, 0.2);
    for (const side of [-1, 1] as const) {
      const ear = shadowMesh(this.head, new THREE.ConeGeometry(0.12, brute ? 0.46 : 0.58, 4), skin, side * (brute ? 0.34 : 0.36), 0.22, -0.01);
      ear.rotation.z = side * 1.16;
      const eyeMesh = shadowMesh(this.head, new THREE.OctahedronGeometry(0.06, 0), eye, side * 0.105, 0.23, 0.26);
      eyeMesh.scale.set(1.15, 0.82, 0.55);
      if (brute) {
        const tusk = shadowMesh(this.head, new THREE.ConeGeometry(0.05, 0.22, 5), bone, side * 0.14, 0.04, 0.27);
        tusk.rotation.x = -0.25;
        tusk.rotation.z = side * -0.18;
        const horn = shadowMesh(this.head, new THREE.ConeGeometry(0.08, 0.44, 5), bone, side * 0.3, 0.46, 0.02);
        horn.rotation.z = side * -0.62;
      } else {
        const bandana = shadowMesh(this.head, new THREE.BoxGeometry(0.48, 0.1, 0.42), cloth, 0, 0.28, -0.02);
        bandana.rotation.z = 0.05;
      }
    }
    if (brute) {
      const helm = shadowMesh(this.head, new THREE.SphereGeometry(0.32, 7, 4, 0, TAU, 0, 1.35), steel, 0, 0.22, 0);
      helm.scale.set(1.03, 0.9, 1.02);
      shadowMesh(this.head, new THREE.BoxGeometry(0.09, 0.26, 0.07), steelDark, 0, 0.27, 0.3);
    } else {
      // Scout hood.
      const hood = shadowMesh(this.head, new THREE.SphereGeometry(0.3, 6, 4, 0, TAU, 0, 1.4), cloth, 0, 0.2, -0.04);
      hood.scale.set(1.04, 0.98, 1.06);
    }
    const nose = shadowMesh(this.head, new THREE.ConeGeometry(0.06, 0.16, 4), skinDark, 0, 0.17, 0.29);
    nose.rotation.x = Math.PI / 2;

    for (const side of [-1, 1] as const) {
      const arm = side < 0 ? this.armL : this.armR;
      arm.position.set(side * (brute ? 0.56 : 0.46), brute ? 0.72 : 0.66, 0);
      const pad = shadowMesh(arm, new THREE.IcosahedronGeometry(brute ? 0.24 : 0.16, 0), brute ? steel : leather, side * 0.02, 0, 0);
      pad.scale.set(1.12, 0.9, 1.06);
      if (brute) {
        const spike = shadowMesh(arm, new THREE.ConeGeometry(0.07, 0.28, 4), bone, side * 0.15, 0.16, 0);
        spike.rotation.z = side * -0.6;
      }
      shadowMesh(arm, new THREE.BoxGeometry(brute ? 0.26 : 0.2, 0.38, brute ? 0.28 : 0.22), brute ? skinDark : cloth, 0, -0.23, 0);
      shadowMesh(arm, new THREE.BoxGeometry(brute ? 0.28 : 0.21, 0.3, brute ? 0.3 : 0.23), leather, 0, -0.54, 0.04);
      shadowMesh(arm, new THREE.IcosahedronGeometry(brute ? 0.15 : 0.11, 1), skinDark, 0, -0.72, 0.1);
    }

    this.club.position.set(0, -0.72, 0.12);
    if (brute) {
      // Heavy warhammer.
      shadowMesh(this.club, new THREE.CylinderGeometry(0.07, 0.085, 1.2, 6), darkWood, 0, 0.44, 0);
      const headMesh = shadowMesh(this.club, new THREE.BoxGeometry(0.56, 0.36, 0.4), steelDark, 0, 1.06, 0);
      headMesh.rotation.y = 0.06;
      shadowMesh(this.club, new THREE.BoxGeometry(0.62, 0.1, 0.46), steel, 0, 1.16, 0);
      shadowMesh(this.club, new THREE.ConeGeometry(0.09, 0.28, 4), bone, 0, 1.32, 0);
    } else {
      // Slim dagger with a buckler on the off hand.
      shadowMesh(this.club, new THREE.CylinderGeometry(0.035, 0.045, 0.28, 5), leather, 0, 0.02, 0);
      shadowMesh(this.club, new THREE.BoxGeometry(0.22, 0.06, 0.08), steel, 0, 0.16, 0);
      const blade = shadowMesh(this.club, new THREE.BoxGeometry(0.11, 0.62, 0.045), steel, 0, 0.5, 0);
      blade.rotation.y = 0.2;
      shadowMesh(this.armL, new THREE.CylinderGeometry(0.3, 0.3, 0.07, 8), darkWood, -0.1, -0.42, 0.26).rotation.x = Math.PI / 2;
      shadowMesh(this.armL, new THREE.CylinderGeometry(0.1, 0.1, 0.09, 8), steel, -0.1, -0.42, 0.3).rotation.x = Math.PI / 2;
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
    leg.position.set(side * 0.22, brute ? 0.62 : 0.58, 0);
    shadowMesh(leg, new THREE.BoxGeometry(brute ? 0.3 : 0.24, 0.38, brute ? 0.32 : 0.26), cloth, 0, -0.19, 0);
    shadowMesh(leg, new THREE.BoxGeometry(brute ? 0.25 : 0.2, 0.26, 0.24), skinDark, 0, -0.44, 0.01);
    shadowMesh(leg, new THREE.BoxGeometry(brute ? 0.34 : 0.27, 0.2, brute ? 0.44 : 0.36), leather, 0, -0.57, 0.06);
    shadowMesh(leg, new THREE.BoxGeometry(brute ? 0.36 : 0.28, 0.08, brute ? 0.46 : 0.38), steelDark, 0, -0.66, 0.06);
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
      leg.position.set(side * 0.19, 0.6, 0);
      shadowMesh(leg, new THREE.CylinderGeometry(0.07, 0.055, 0.48, 5), bone, 0, -0.26, 0);
      shadowMesh(leg, new THREE.CylinderGeometry(0.05, 0.045, 0.4, 5), boneDark, 0, -0.68, 0.02);
      shadowMesh(leg, new THREE.BoxGeometry(0.2, 0.1, 0.34), boneDark, 0, -0.92, 0.08);
    }

    this.torso.position.set(0, 0.6, 0);
    // Pelvis and spine.
    shadowMesh(this.torso, new THREE.BoxGeometry(0.48, 0.2, 0.3), boneDark, 0, 0.06, 0);
    shadowMesh(this.torso, new THREE.CylinderGeometry(0.075, 0.09, 0.74, 5), bone, 0, 0.5, -0.02);
    // Ribcage from stacked bone bars.
    for (let i = 0; i < 4; i++) {
      const y = 0.32 + i * 0.15;
      const width = 0.6 - i * 0.055;
      const rib = shadowMesh(this.torso, new THREE.TorusGeometry(width * 0.48, 0.045, 4, 8, Math.PI * 1.2), bone, 0, y, 0.02);
      rib.rotation.set(Math.PI / 2, 0, -Math.PI * 0.1);
      rib.scale.z = 0.72;
    }
    shadowMesh(this.torso, new THREE.BoxGeometry(0.16, 0.5, 0.08), boneDark, 0, 0.55, -0.25);
    // Tattered waist cloth.
    const clothMesh = shadowMesh(this.torso, new THREE.BoxGeometry(0.5, 0.42, 0.06), cloth, 0, 0.02, 0.16);
    clothMesh.rotation.x = 0.1;
    shadowMesh(this.torso, new THREE.BoxGeometry(0.72, 0.1, 0.4), wood, 0, 0.86, 0);

    this.head.position.set(0, 0.86, 0.04);
    shadowMesh(this.head, new THREE.CylinderGeometry(0.08, 0.1, 0.16, 5), bone, 0, 0.02, 0);
    const skull = shadowMesh(this.head, new THREE.IcosahedronGeometry(0.27, 1), bone, 0, 0.26, 0.02);
    skull.scale.set(0.94, 1.0, 0.98);
    shadowMesh(this.head, new THREE.BoxGeometry(0.34, 0.12, 0.26), boneDark, 0, 0.05, 0.1);
    for (const side of [-1, 1] as const) {
      const socket = shadowMesh(this.head, new THREE.BoxGeometry(0.11, 0.1, 0.06), cloth, side * 0.09, 0.27, 0.245);
      socket.rotation.z = side * 0.08;
      const eyeMesh = shadowMesh(this.head, new THREE.OctahedronGeometry(0.036, 0), eye, side * 0.09, 0.27, 0.28);
      eyeMesh.scale.z = 0.5;
      // Cracked helm rim.
      shadowMesh(this.head, new THREE.BoxGeometry(0.16, 0.07, 0.32), rust, side * 0.22, 0.42, 0.0);
    }
    shadowMesh(this.head, new THREE.ConeGeometry(0.045, 0.1, 4), cloth, 0, 0.16, 0.26).rotation.x = Math.PI;

    for (const side of [-1, 1] as const) {
      const arm = side < 0 ? this.armL : this.armR;
      arm.position.set(side * 0.42, 0.82, 0);
      shadowMesh(arm, new THREE.IcosahedronGeometry(0.13, 0), boneDark, 0, 0, 0);
      shadowMesh(arm, new THREE.CylinderGeometry(0.055, 0.05, 0.42, 5), bone, 0, -0.26, 0);
      shadowMesh(arm, new THREE.IcosahedronGeometry(0.075, 0), boneDark, 0, -0.5, 0.02);
      shadowMesh(arm, new THREE.CylinderGeometry(0.05, 0.045, 0.4, 5), bone, 0, -0.7, 0.06);
      shadowMesh(arm, new THREE.IcosahedronGeometry(0.085, 1), bone, 0, -0.94, 0.1);
    }

    // Rusty sword and round shield.
    this.club.position.set(0, -0.94, 0.12);
    shadowMesh(this.club, new THREE.CylinderGeometry(0.035, 0.045, 0.26, 5), wood, 0, 0.02, 0);
    shadowMesh(this.club, new THREE.BoxGeometry(0.28, 0.06, 0.08), rust, 0, 0.17, 0);
    const blade = shadowMesh(this.club, new THREE.BoxGeometry(0.13, 0.86, 0.05), rust, 0, 0.64, 0);
    blade.rotation.y = 0.16;
    shadowMesh(this.armL, new THREE.CylinderGeometry(0.34, 0.34, 0.08, 9), wood, -0.12, -0.62, 0.3).rotation.x = Math.PI / 2;
    shadowMesh(this.armL, new THREE.CylinderGeometry(0.12, 0.12, 0.1, 8), rust, -0.12, -0.62, 0.34).rotation.x = Math.PI / 2;
  }

  // ---- Dark Knight ----------------------------------------------------------
  private buildDarkKnight(): void {
    const armor = this.reg(gameMaterial(0x23262f, { roughness: 0.5, metalness: 0.55 }));
    const armorEdge = this.reg(gameMaterial(0x4a5262, { roughness: 0.4, metalness: 0.62 }));
    const cloth = this.reg(gameMaterial(0x441d24, { roughness: 0.95 }));
    const leather = this.reg(gameMaterial(0x2a2222, { roughness: 0.95 }));
    const blade = this.reg(gameMaterial(0x474c58, { roughness: 0.35, metalness: 0.65, emissive: 0x3a0c08, emissiveIntensity: 0.7 }));
    const edge = this.reg(gameMaterial(0xff5a3a, { emissive: 0xd92f1a, emissiveIntensity: 1.7, roughness: 0.35 }));
    const visor = this.reg(gameMaterial(0xff3b26, { emissive: 0xff2a12, emissiveIntensity: 2.4, roughness: 0.35 }));
    const horn = this.reg(gameMaterial(0xc7bda6, { roughness: 0.8 }));

    for (const [leg, side] of [[this.legL, -1], [this.legR, 1]] as const) {
      leg.position.set(side * 0.2, 0.64, 0);
      shadowMesh(leg, new THREE.BoxGeometry(0.25, 0.42, 0.28), armor, 0, -0.2, 0);
      shadowMesh(leg, new THREE.BoxGeometry(0.22, 0.12, 0.3), armorEdge, 0, -0.08, 0.02);
      shadowMesh(leg, new THREE.BoxGeometry(0.26, 0.36, 0.3), armorEdge, 0, -0.58, 0.01);
      shadowMesh(leg, new THREE.BoxGeometry(0.3, 0.18, 0.4), armor, 0, -0.8, 0.07);
      shadowMesh(leg, new THREE.ConeGeometry(0.085, 0.22, 4), armorEdge, side * 0.12, -0.3, 0.16);
    }

    this.torso.position.set(0, 0.64, 0);
    const chest = shadowMesh(this.torso, new THREE.CylinderGeometry(0.47, 0.38, 0.62, 6), armor, 0, 0.4, 0);
    chest.scale.z = 0.8;
    const breast = shadowMesh(this.torso, new THREE.BoxGeometry(0.62, 0.34, 0.16), armorEdge, 0, 0.48, 0.24);
    breast.rotation.x = -0.05;
    shadowMesh(this.torso, new THREE.BoxGeometry(0.7, 0.13, 0.48), leather, 0, 0.1, 0);
    shadowMesh(this.torso, new THREE.OctahedronGeometry(0.12, 0), visor, 0, 0.1, 0.26).scale.z = 0.5;
    // Tattered knight cape.
    const cape = shadowMesh(this.torso, new THREE.BoxGeometry(0.72, 0.96, 0.07), cloth, 0, 0.18, -0.31);
    cape.rotation.x = 0.14;
    shadowMesh(this.torso, new THREE.ConeGeometry(0.3, 0.44, 4), cloth, 0, 0.84, -0.2).rotation.y = Math.PI / 4;

    this.head.position.set(0, 0.86, 0.03);
    shadowMesh(this.head, new THREE.CylinderGeometry(0.14, 0.18, 0.14, 6), armorEdge, 0, 0, 0);
    const helm = shadowMesh(this.head, new THREE.IcosahedronGeometry(0.29, 1), armor, 0, 0.2, 0.01);
    helm.scale.set(0.96, 1.06, 0.98);
    // Glowing visor slit and breathing grate.
    const slit = shadowMesh(this.head, new THREE.BoxGeometry(0.3, 0.055, 0.06), visor, 0, 0.2, 0.27);
    slit.rotation.z = 0.02;
    for (let i = -1; i <= 1; i++) {
      shadowMesh(this.head, new THREE.BoxGeometry(0.035, 0.14, 0.05), armorEdge, i * 0.09, 0.09, 0.27);
    }
    shadowMesh(this.head, new THREE.ConeGeometry(0.07, 0.28, 4), armorEdge, 0, 0.48, 0.08);
    for (const side of [-1, 1] as const) {
      const hornMesh = shadowMesh(this.head, new THREE.ConeGeometry(0.085, 0.54, 5), horn, side * 0.3, 0.44, 0);
      hornMesh.rotation.z = side * -0.72;
      hornMesh.rotation.x = -0.1;
      shadowMesh(this.head, new THREE.BoxGeometry(0.16, 0.05, 0.07), armorEdge, side * 0.1, 0.3, 0.25).rotation.z = side * 0.22;
    }

    for (const side of [-1, 1] as const) {
      const arm = side < 0 ? this.armL : this.armR;
      arm.position.set(side * 0.56, 0.74, 0);
      const pauldron = shadowMesh(arm, new THREE.IcosahedronGeometry(0.25, 0), armor, side * 0.03, 0, 0);
      pauldron.scale.set(1.15, 0.88, 1.08);
      shadowMesh(arm, new THREE.BoxGeometry(0.22, 0.4, 0.24), armor, 0, -0.26, 0);
      shadowMesh(arm, new THREE.BoxGeometry(0.24, 0.34, 0.26), armorEdge, 0, -0.6, 0.04);
      shadowMesh(arm, new THREE.IcosahedronGeometry(0.14, 1), armor, 0, -0.8, 0.1);
      const spike = shadowMesh(arm, new THREE.ConeGeometry(0.07, 0.28, 4), armorEdge, side * 0.18, 0.16, 0);
      spike.rotation.z = side * -0.6;
    }

    // Greatsword with a red-hot edge.
    this.club.position.set(0, -0.8, 0.12);
    shadowMesh(this.club, new THREE.CylinderGeometry(0.045, 0.055, 0.4, 6), leather, 0, 0.06, 0);
    shadowMesh(this.club, new THREE.BoxGeometry(0.46, 0.08, 0.12), armorEdge, 0, 0.28, 0);
    const mainBlade = shadowMesh(this.club, new THREE.BoxGeometry(0.2, 1.2, 0.07), blade, 0, 0.9, 0);
    mainBlade.rotation.y = 0.1;
    const tip = shadowMesh(this.club, new THREE.ConeGeometry(0.12, 0.36, 4), blade, 0, 1.66, 0);
    tip.rotation.y = Math.PI / 4;
    const strip = shadowMesh(this.club, new THREE.BoxGeometry(0.045, 1.16, 0.085), edge, 0, 0.9, 0.02);
    strip.rotation.y = 0.1;
    shadowMesh(this.club, new THREE.ConeGeometry(0.06, 0.26, 4), edge, 0, 1.66, 0.02).rotation.y = Math.PI / 4;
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
    for (const entry of this.flashMats) {
      entry.material.emissive.setHex(0xff7a2a);
      entry.material.emissiveIntensity = Math.max(entry.intensity, 0.35 + amount * 1.5);
    }
    this.warnRing.visible = true;
    const s = 0.72 + amount * 0.46;
    this.warnRing.scale.set(s, 1, s);
    (this.warnRing.material as THREE.MeshBasicMaterial).opacity = 0.35 + amount * 0.55;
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

  /** Returns true when this hit defeats the enemy. */
  takeHit(damage: number, dirX: number, dirZ: number): boolean {
    if (!this.alive) return false;
    this.hp = Math.max(0, this.hp - damage);
    this.setWindupGlow(0);
    this.flashClock = 0.17;
    this.setFlash(true);
    const dirLength = Math.hypot(dirX, dirZ) || 1;
    this.knockback.set((dirX / dirLength) * 6.4, (dirZ / dirLength) * 6.4);

    if (this.hp <= 0) {
      this.alive = false;
      this.state = 'dead';
      this.deathClock = 0;
      this.respawnClock = this.respawnTime;
      this.attackCooldown = 0.8;
      this.engaged = false;
      this.moveBlend = 0;
      this.setWindupGlow(0);
      return true;
    }

    this.state = 'hit';
    this.hitTimer = HIT_STUN;
    this.attackClock = 0;
    this.attackHitDone = false;
    return false;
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
  }

  /** Wakes an enemy that re-enters the active radius. */
  wake(): void {
    if (!this.alive && this.deathClock > 0.6) return;
    if (!this.root.visible) this.root.visible = true;
  }

  /** Fixed 10Hz simulation step: aggro, pathing, attacks, stun and respawn. */
  simulationTick(
    step: number,
    playerPosition: THREE.Vector3,
    playerAlive: boolean,
    onStrike: (enemy: Enemy) => void,
    resolve?: ResolveCircle,
  ): void {
    this.prevSimX = this.simX;
    this.prevSimZ = this.simZ;

    if (!this.alive) {
      this.deathClock += step;
      this.respawnClock -= step;
      this.integrateKnockback(step, resolve);
      if (this.respawnClock <= 0) this.respawn();
      return;
    }

    if (this.hitTimer > 0) {
      this.hitTimer = Math.max(0, this.hitTimer - step);
      this.integrateKnockback(step, resolve);
      this.moveBlend = 0;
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

    if (this.state === 'attack') {
      this.attackClock += step;
      if (!this.attackHitDone) {
        if (this.attackClock < ATTACK_HIT_TIME) {
          this.setWindupGlow(clamp(this.attackClock / ATTACK_HIT_TIME, 0, 1));
        } else {
          this.setWindupGlow(0);
          this.attackHitDone = true;
          if (playerAlive && distance < this.reach) onStrike(this);
        }
      }
      if (this.attackClock >= ATTACK_DURATION) {
        this.setWindupGlow(0);
        this.attackCooldown = 0.55;
        this.state = this.engaged ? 'chase' : 'idle';
        this.idleTimer = 0.5;
      }
    } else {
      if (this.state !== 'idle' || this.warnRing.visible) this.setWindupGlow(0);
      if (playerAlive && distance < 6.4 && homeDistance < this.leash) this.engaged = true;
      if (!playerAlive || distance > 10.5 || homeDistance > this.leash + 1.5) this.engaged = false;

      if (this.engaged) {
        this.facing = dampAngle(this.facing, Math.atan2(dx, dz), 10, step);
        if (distance > 1.75) {
          this.state = 'chase';
          this.moveToward(px, pz, this.moveSpeed, step, resolve);
        } else {
          this.state = 'idle';
          this.moveBlend = Math.max(0, this.moveBlend - step * 8);
          if (this.attackCooldown <= 0 && playerAlive) this.startAttack(px, pz);
        }
      } else {
        if (this.idleTimer > 0) {
          if (this.state !== 'idle') this.state = 'idle';
          this.idleTimer -= step;
          this.moveBlend = Math.max(0, this.moveBlend - step * 8);
          const homeYaw = Math.atan2(this.home.x - this.simX, this.home.z - this.simZ);
          this.facing = dampAngle(this.facing, homeYaw, 2.5, step);
        } else {
          const point = this.patrols[this.patrolIndex];
          this.state = 'walk';
          const remaining = this.moveToward(point.x, point.z, 1.35, step, resolve);
          if (remaining < 0.24) {
            this.patrolIndex = (this.patrolIndex + 1) % this.patrols.length;
            this.idleTimer = 1.2 + ((Math.sin(this.index * 12.9898 + this.patrolIndex * 78.233) + 1) * 0.5) * 1.5;
            this.state = 'idle';
          }
        }
      }
    }
  }

  /** Per-frame rendering: smooth position interpolation plus walk/idle/attack.
   *  Other gameplay systems read the render position, which stays within one
   *  100ms step of the authoritative simulation position. */
  updateVisual(dt: number, alpha: number): void {
    const step = Math.min(dt, 0.05);
    this.animTime += step;
    if (this.flashClock > 0) {
      this.flashClock -= step;
      if (this.flashClock <= 0) this.setFlash(false);
    }
    // Facing eases toward the 10Hz simulation facing for a smooth turn.
    const turn = this.state === 'attack' ? 1 : Math.min(1, step * 12);
    this.renderYaw += Math.atan2(Math.sin(this.facing - this.renderYaw), Math.cos(this.facing - this.renderYaw)) * turn;
    const x = this.prevSimX + (this.simX - this.prevSimX) * alpha;
    const z = this.prevSimZ + (this.simZ - this.prevSimZ) * alpha;
    this.root.position.set(x, 0, z);
    this.root.rotation.y = this.renderYaw;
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
    else if (this.state === 'walk' || this.state === 'chase') this.animateWalk(step);
    else this.animateIdle();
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
