import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { HeroTheme } from './config';
import {
  BOW_INFO,
  DEFAULT_APPEARANCE,
  GEAR_TIERS,
  HAIR_COLORS,
  PANTS_COLORS,
  SHIELD_INFO,
  SHIRT_COLORS,
  SKIN_TONES,
  sanitizeAppearance,
  type BowKind,
  type CharacterAppearance,
  type GearTier,
  type ShieldTier,
} from './progression';
import { SlashTrail } from './SlashTrail';
import { clamp, easeInOutCubic, easeOutCubic, lerp, TAU } from './math';
import { makeBlobShadow } from '../engine/ContactShadow';
import { CONTACT_SHADOW_Y } from '../world/groundLayers';
import { lowPolyGeometry } from '../engine/lowPoly';
import type { AnimState } from './types';

/** Lower-body movement states. Movement runs independently from actions. */
export const MOVE_STATE = {
  IDLE: 'idle',
  RUNNING: 'running',
} as const;
export type MoveState = (typeof MOVE_STATE)[keyof typeof MOVE_STATE];

/** Upper-body action states. Each runs its own timer without stopping movement. */
export const ACTION_STATE = {
  NONE: 'none',
  ATTACKING: 'attacking',
  BLOCKING: 'blocking',
  INTERACTING: 'interacting',
} as const;
export type ActionState = (typeof ACTION_STATE)[keyof typeof ACTION_STATE];

export type MaterialOptions = THREE.MeshLambertMaterialParameters & {
  roughness?: number;
  metalness?: number;
  bumpMap?: THREE.Texture;
  bumpScale?: number;
  envMapIntensity?: number;
};

export function gameMaterial(color: number, options: MaterialOptions = {}): THREE.MeshLambertMaterial {
  // Strip PBR-only options so the lightweight Lambert shader never emits
  // unsupported-property warnings or pays for per-pixel PBR lighting.
  const {
    roughness: _roughness,
    metalness: _metalness,
    bumpMap: _bumpMap,
    bumpScale: _bumpScale,
    envMapIntensity: _envMapIntensity,
    ...lambert
  } = options;
  void _roughness;
  void _metalness;
  void _bumpMap;
  void _bumpScale;
  void _envMapIntensity;
  return new THREE.MeshLambertMaterial({
    color,
    flatShading: true,
    ...lambert,
  });
}

export function shadowMesh(
  parent: THREE.Object3D,
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  x = 0,
  y = 0,
  z = 0,
): THREE.Mesh {
  const mesh = new THREE.Mesh(lowPolyGeometry(geometry), material);
  mesh.position.set(x, y, z);
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  parent.add(mesh);
  return mesh;
}

function makeCloakGeometry(): THREE.BufferGeometry {
  const positions = new Float32Array([
    -0.27, 0, 0,
    0.27, 0, 0,
    0.44, -0.98, 0,
    -0.44, -0.98, 0,
  ]);
  const indices = [0, 1, 2, 0, 2, 3, 2, 1, 0, 3, 2, 0];
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

const GEAR_COLOR_BY_PREFIX: Array<[string, number]> = [
  ['hardLeather', 0x7a5234],
  ['dragonhide', 0x3f7a52],
  ['leather', 0xa9744a],
  ['wooden', 0xb98a52],
  ['bronze', 0xc9854f],
  ['iron', 0xb9c4ce],
  ['steel', 0xe8f1f8],
  ['mithril', 0x7df3e6],
  ['capeRed', 0xb63a32],
  ['capeBlue', 0x3b5fa8],
  ['capeForest', 0x2f7a4d],
  ['capeGold', 0xc79a3a],
];

function gearColor(key: string): number {
  for (const [prefix, color] of GEAR_COLOR_BY_PREFIX) {
    if (key.startsWith(prefix)) return color;
  }
  return 0x9a8b76;
}

function gearTierOf(key: string): 'bronze' | 'iron' | 'steel' | 'mithril' | null {
  for (const tier of ['bronze', 'iron', 'steel', 'mithril'] as const) {
    if (key.startsWith(tier)) return tier;
  }
  return null;
}

function isHideGear(key: string): boolean {
  return key.includes('Leather') || key.includes('Dragonhide');
}

export interface WornVisuals {
  head?: string | null;
  body?: string | null;
  legs?: string | null;
  cape?: string | null;
  mainhand?: string | null;
  offhand?: string | null;
}

/**
 * Low-poly hero assembled entirely from Three.js primitives. Every animated
 * part is its own pivot group, so the rig can be posed procedurally.
 */
export class PlayerCharacter {
  readonly root = new THREE.Group();
  readonly rig = new THREE.Group();
  readonly torso = new THREE.Group();
  readonly head = new THREE.Group();
  readonly armL = new THREE.Group();
  readonly armR = new THREE.Group();
  readonly legL = new THREE.Group();
  readonly legR = new THREE.Group();
  readonly sword = new THREE.Group();
  readonly bow = new THREE.Group();
  readonly shield = new THREE.Group();
  readonly cloak = new THREE.Group();

  weaponTier: GearTier = 'none';
  bowKind: BowKind = 'none';
  shieldTier: ShieldTier = 'none';
  guarding = false;
  private bladeMat!: THREE.MeshLambertMaterial;
  private bladeEdgeMat!: THREE.MeshLambertMaterial;
  private swordGuardMat!: THREE.MeshLambertMaterial;
  private bowMat!: THREE.MeshLambertMaterial;
  private bowStringMat!: THREE.MeshLambertMaterial;
  private shieldFaceMat!: THREE.MeshLambertMaterial;
  private shieldRimMat!: THREE.MeshLambertMaterial;
  private skinMat!: THREE.MeshLambertMaterial;
  private hairMat!: THREE.MeshLambertMaterial;
  private tunicMat!: THREE.MeshLambertMaterial;
  private tunicDarkMat!: THREE.MeshLambertMaterial;
  private accentMat!: THREE.MeshLambertMaterial;
  private pantsMat!: THREE.MeshLambertMaterial;
  private cloakMat!: THREE.MeshLambertMaterial;
  private darkMat!: THREE.MeshLambertMaterial;
  private baseCloakColor = 0x1d4b43;
  private hairStyles: THREE.Group[] = [];
  private readonly skinRanges: Array<{ mesh: THREE.Mesh; color: THREE.Color; start: number; count: number }> = [];
  private appearance: CharacterAppearance = { ...DEFAULT_APPEARANCE };
  private appearanceKey = '';
  private helmetGroup = new THREE.Group();
  private helmetMat!: THREE.MeshLambertMaterial;
  private bodyArmor = new THREE.Group();
  private bodyArmorMat!: THREE.MeshLambertMaterial;
  private bodyArmorTrimMat!: THREE.MeshLambertMaterial;
  private legArmorL = new THREE.Group();
  private legArmorR = new THREE.Group();
  private legArmorMat!: THREE.MeshLambertMaterial;
  private shieldStyleTier: ShieldTier = 'none';

  /** Lower-body locomotion state, driven by movement input every frame. */
  moveState: MoveState = MOVE_STATE.IDLE;
  /** Upper-body action state, driven by independent action timers. */
  actionState: ActionState = ACTION_STATE.NONE;
  locomotion: 'idle' | 'run' = 'idle';
  attackClock = 0;
  readonly attackDuration = 0.52;
  readonly hitTime = 0.25;
  downed = false;
  private swing: 'attacking' | 'interacting' | null = null;

  get isAttacking(): boolean {
    return this.swing !== null;
  }

  readonly trail: SlashTrail;

  private time = 0;
  private runPhase = 0;
  private downedBlend = 0;
  private trailEnabled = true;

  private readonly vGuard = new THREE.Vector3();
  private readonly vTip = new THREE.Vector3();

  constructor(scene: THREE.Scene, theme: HeroTheme, appearance: CharacterAppearance = DEFAULT_APPEARANCE) {
    this.root.name = 'HeroRig';
    this.root.scale.setScalar(0.94);
    this.root.add(this.rig);

    this.trail = new SlashTrail(scene, theme.trailA, theme.trailB);

    this.tunicMat = gameMaterial(theme.tunic);
    this.tunicDarkMat = gameMaterial(theme.tunicDark);
    this.accentMat = gameMaterial(theme.accent, { roughness: 0.55, metalness: 0.25 });
    const tunicMat = this.tunicMat;
    const tunicDarkMat = this.tunicDarkMat;
    const accentMat = this.accentMat;
    const leatherMat = gameMaterial(theme.leather, { roughness: 0.9 });
    this.baseCloakColor = theme.cloak;
    this.cloakMat = gameMaterial(theme.cloak, { side: THREE.DoubleSide, roughness: 0.95 });
    const cloakMat = this.cloakMat;
    this.skinMat = gameMaterial(theme.skin, { roughness: 0.88 });
    const skinMat = this.skinMat;
    this.hairMat = gameMaterial(theme.hair, { roughness: 0.95 });
    const hairMat = this.hairMat;
    this.pantsMat = gameMaterial(theme.pants, { roughness: 0.92 });
    const pantsMat = this.pantsMat;
    const bootsMat = gameMaterial(theme.boots, { roughness: 0.9 });
    this.darkMat = gameMaterial(0x221b19, { roughness: 1 });
    const darkMat = this.darkMat;
    const noneInfo = GEAR_TIERS.none;
    this.swordGuardMat = gameMaterial(noneInfo.guard, { roughness: 0.55, metalness: 0.3 });
    this.bladeMat = gameMaterial(noneInfo.blade, {
      roughness: 0.28,
      metalness: 0.6,
      emissive: noneInfo.bladeEmissive,
      emissiveIntensity: 0.4,
    });
    this.bladeEdgeMat = gameMaterial(noneInfo.edge, {
      roughness: 0.22,
      metalness: 0.35,
      emissive: noneInfo.bladeEmissive,
      emissiveIntensity: 0.55,
    });
    const bladeMat = this.bladeMat;
    const bladeEdgeMat = this.bladeEdgeMat;

    // ---- Legs -------------------------------------------------------------
    const buildLeg = (side: -1 | 1): THREE.Group => {
      const leg = new THREE.Group();
      leg.position.set(side * 0.19, 0.86, 0);
      shadowMesh(leg, new THREE.BoxGeometry(0.24, 0.44, 0.27), pantsMat, 0, -0.22, 0);
      shadowMesh(leg, new THREE.BoxGeometry(0.21, 0.36, 0.24), pantsMat, 0, -0.56, 0.01);
      shadowMesh(leg, new THREE.BoxGeometry(0.27, 0.15, 0.31), leatherMat, 0, -0.42, 0.01);
      const boot = shadowMesh(leg, new THREE.BoxGeometry(0.26, 0.23, 0.39), bootsMat, 0, -0.75, 0.065);
      boot.rotation.x = 0.01;
      shadowMesh(leg, new THREE.BoxGeometry(0.28, 0.08, 0.42), accentMat, 0, -0.83, 0.07);
      return leg;
    };
    this.legL = buildLeg(-1);
    this.legR = buildLeg(1);
    this.legL.name = 'LegLeft';
    this.legR.name = 'LegRight';
    this.rig.add(this.legL, this.legR);

    // ---- Torso ------------------------------------------------------------
    this.torso.name = 'Torso';
    this.torso.position.set(0, 0.84, 0);
    this.rig.add(this.torso);

    const skirt = shadowMesh(this.torso, new THREE.CylinderGeometry(0.38, 0.5, 0.48, 6), tunicDarkMat, 0, 0.12, 0);
    skirt.scale.z = 0.8;
    shadowMesh(this.torso, new THREE.BoxGeometry(0.78, 0.12, 0.44), leatherMat, 0, 0.33, 0);
    shadowMesh(this.torso, new THREE.BoxGeometry(0.18, 0.15, 0.06), accentMat, 0, 0.33, 0.225);
    // Belt pouches and a buckle stud give the waist more silhouette detail.
    for (const side of [-1, 1] as const) {
      const pouch = shadowMesh(this.torso, new THREE.BoxGeometry(0.17, 0.2, 0.12), leatherMat, side * 0.3, 0.25, 0.15);
      pouch.rotation.y = side * 0.35;
      shadowMesh(this.torso, new THREE.OctahedronGeometry(0.035, 0), accentMat, side * 0.3, 0.3, 0.22);
    }
    const chest = shadowMesh(this.torso, new THREE.CylinderGeometry(0.43, 0.35, 0.56, 6), tunicMat, 0, 0.62, 0);
    chest.scale.z = 0.82;
    // Leather baldric across the chest.
    const baldric = shadowMesh(this.torso, new THREE.BoxGeometry(0.09, 0.72, 0.045), leatherMat, 0.01, 0.62, 0.33);
    baldric.rotation.z = 0.62;
    const emblem = shadowMesh(this.torso, new THREE.OctahedronGeometry(0.1, 0), accentMat, -0.02, 0.62, 0.36);
    emblem.scale.set(0.85, 1.15, 0.32);
    // Shoulder cowl.
    const cowl = shadowMesh(this.torso, new THREE.TorusGeometry(0.26, 0.075, 4, 8), cloakMat, 0, 0.885, 0);
    cowl.rotation.x = Math.PI / 2;
    cowl.scale.z = 0.92;
    // Metal-trimmed collar edge catches the light around the neck.
    const collarTrim = shadowMesh(this.torso, new THREE.TorusGeometry(0.255, 0.028, 4, 8), accentMat, 0, 0.925, 0.01);
    collarTrim.rotation.x = Math.PI / 2;
    collarTrim.scale.z = 0.92;

    // ---- Cloak ------------------------------------------------------------
    this.cloak.position.set(0, 0.85, -0.24);
    this.cloak.rotation.x = 0.08;
    const cloakMesh = shadowMesh(this.cloak, makeCloakGeometry(), cloakMat, 0, 0, 0);
    cloakMesh.receiveShadow = false;
    this.torso.add(this.cloak);
    this.cloak.visible = false;

    // ---- Head -------------------------------------------------------------
    this.head.name = 'Head';
    this.head.position.set(0, 0.86, 0.02);
    this.torso.add(this.head);
    shadowMesh(this.head, new THREE.CylinderGeometry(0.12, 0.14, 0.18, 6), skinMat, 0, 0.0, 0);

    const skull = shadowMesh(this.head, new THREE.IcosahedronGeometry(0.265, 1), skinMat, 0, 0.19, 0.01);
    skull.scale.set(0.97, 1.04, 0.95);

    // Five selectable hair styles, toggled by setAppearance().
    const buildHairStyle = (index: number): THREE.Group => {
      const g = new THREE.Group();
      g.name = `HairStyle${index}`;
      const coneGeo = new THREE.ConeGeometry(0.09, 0.2, 4);
      const addCap = () => {
        const cap = shadowMesh(g, new THREE.SphereGeometry(0.285, 7, 4, 0, TAU, 0, 1.46), hairMat, 0, 0.19, -0.015);
        cap.scale.set(1.02, 1.03, 1.02);
      };
      if (index === 0) {
        // Short crop
        addCap();
        shadowMesh(g, new THREE.BoxGeometry(0.44, 0.3, 0.16), hairMat, 0, 0.11, -0.19);
        shadowMesh(g, new THREE.BoxGeometry(0.075, 0.22, 0.1), hairMat, -0.24, 0.11, 0.045);
        shadowMesh(g, new THREE.BoxGeometry(0.075, 0.22, 0.1), hairMat, 0.24, 0.11, 0.045);
        for (const [bx, by, bz, rz, sc] of [
          [-0.13, 0.31, 0.2, 0.28, 0.95],
          [0.0, 0.335, 0.225, 0.02, 1.05],
          [0.13, 0.31, 0.2, -0.28, 0.95],
        ] as const) {
          const bang = shadowMesh(g, coneGeo, hairMat, bx, by, bz);
          bang.rotation.x = Math.PI;
          bang.rotation.z = rz;
          bang.scale.setScalar(sc);
        }
      } else if (index === 1) {
        // Side sweep
        addCap();
        shadowMesh(g, new THREE.BoxGeometry(0.42, 0.24, 0.16), hairMat, 0, 0.12, -0.19);
        const sweep = shadowMesh(g, new THREE.BoxGeometry(0.44, 0.17, 0.15), hairMat, 0.04, 0.35, 0.2);
        sweep.rotation.z = -0.22;
        const lock = shadowMesh(g, new THREE.BoxGeometry(0.12, 0.3, 0.12), hairMat, 0.24, 0.16, 0.13);
        lock.rotation.z = 0.08;
        shadowMesh(g, new THREE.BoxGeometry(0.075, 0.22, 0.1), hairMat, -0.24, 0.11, 0.045);
      } else if (index === 2) {
        // Long locks
        addCap();
        shadowMesh(g, new THREE.BoxGeometry(0.46, 0.66, 0.17), hairMat, 0, -0.08, -0.2);
        const sideL = shadowMesh(g, new THREE.BoxGeometry(0.1, 0.58, 0.14), hairMat, -0.26, -0.09, 0.03);
        sideL.rotation.z = 0.06;
        const sideR = shadowMesh(g, new THREE.BoxGeometry(0.1, 0.58, 0.14), hairMat, 0.26, -0.09, 0.03);
        sideR.rotation.z = -0.06;
        const fringe = shadowMesh(g, coneGeo, hairMat, 0, 0.33, 0.225);
        fringe.rotation.x = Math.PI;
        fringe.scale.setScalar(1.05);
      } else if (index === 3) {
        // Top knot
        addCap();
        const bun = shadowMesh(g, new THREE.IcosahedronGeometry(0.15, 1), hairMat, 0, 0.53, -0.05);
        bun.scale.set(1.05, 0.82, 1.05);
        shadowMesh(g, new THREE.BoxGeometry(0.2, 0.045, 0.2), accentMat, 0, 0.46, -0.05);
        shadowMesh(g, new THREE.BoxGeometry(0.3, 0.2, 0.14), hairMat, 0, 0.14, -0.19);
        shadowMesh(g, new THREE.BoxGeometry(0.075, 0.2, 0.1), hairMat, -0.24, 0.11, 0.045);
        shadowMesh(g, new THREE.BoxGeometry(0.075, 0.2, 0.1), hairMat, 0.24, 0.11, 0.045);
        const bang = shadowMesh(g, coneGeo, hairMat, 0.04, 0.32, 0.22);
        bang.rotation.x = Math.PI;
        bang.scale.setScalar(0.9);
      }
      // index 4: bald (no hair meshes)
      g.visible = false;
      this.head.add(g);
      return g;
    };
    for (let i = 0; i < 5; i++) this.hairStyles.push(buildHairStyle(i));

    // Ears, eyes, nose and mouth.
    for (const side of [-1, 1] as const) {
      const ear = shadowMesh(this.head, new THREE.IcosahedronGeometry(0.055, 0), skinMat, side * 0.255, 0.17, 0.0);
      ear.scale.set(0.55, 1.15, 0.7);
      shadowMesh(this.head, new THREE.BoxGeometry(0.055, 0.075, 0.03), darkMat, side * 0.095, 0.18, 0.247);
      const brow = shadowMesh(this.head, new THREE.BoxGeometry(0.095, 0.024, 0.03), hairMat, side * 0.095, 0.238, 0.245);
      brow.rotation.z = -side * 0.12;
    }
    const nose = shadowMesh(this.head, new THREE.ConeGeometry(0.05, 0.13, 4), skinMat, 0, 0.135, 0.27);
    nose.rotation.x = Math.PI / 2;
    shadowMesh(this.head, new THREE.BoxGeometry(0.11, 0.022, 0.025), darkMat, 0, 0.065, 0.25);

    // ---- Arms -------------------------------------------------------------
    const buildArm = (side: -1 | 1): THREE.Group => {
      const arm = new THREE.Group();
      arm.position.set(side * 0.47, 0.74, 0);
      const pad = shadowMesh(arm, new THREE.IcosahedronGeometry(0.175, 0), leatherMat, side * 0.01, -0.015, 0);
      pad.scale.set(1.08, 0.9, 1.08);
      // Layered shoulder plate and rivet for a stronger upper-body line.
      const plate = shadowMesh(arm, new THREE.BoxGeometry(0.26, 0.08, 0.24), tunicDarkMat, side * 0.02, 0.08, 0);
      plate.rotation.z = -side * 0.24;
      shadowMesh(arm, new THREE.OctahedronGeometry(0.04, 0), accentMat, side * 0.08, 0.12, 0);
      shadowMesh(arm, new THREE.BoxGeometry(0.2, 0.36, 0.22), tunicDarkMat, 0, -0.21, 0);
      const forearm = shadowMesh(arm, new THREE.BoxGeometry(0.18, 0.32, 0.21), leatherMat, 0, -0.53, 0.055);
      forearm.rotation.x = -0.22;
      const cuff = shadowMesh(arm, new THREE.BoxGeometry(0.2, 0.07, 0.23), accentMat, 0, -0.58, 0.085);
      cuff.rotation.x = -0.22;
      shadowMesh(arm, new THREE.IcosahedronGeometry(0.115, 1), skinMat, 0, -0.7, 0.12);
      return arm;
    };
    this.armL = buildArm(1);
    this.armR = buildArm(-1);
    this.armL.name = 'ArmLeft';
    this.armR.name = 'ArmRight';
    this.torso.add(this.armL, this.armR);

    // ---- Sword (separate pivot in the right hand) ------------------------
    this.sword.name = 'RightHandSword';
    this.sword.position.set(0, -0.7, 0.13);
    this.armR.add(this.sword);

    shadowMesh(this.sword, new THREE.CylinderGeometry(0.043, 0.05, 0.3, 6), leatherMat, 0, 0.03, 0);
    // Wrapped grip bands and a pommel ring distinguish each weapon hilt.
    for (const gy of [-0.04, 0.03, 0.1]) {
      const wrap = shadowMesh(this.sword, new THREE.TorusGeometry(0.047, 0.012, 4, 7), darkMat, 0, gy, 0);
      wrap.rotation.x = Math.PI / 2;
    }
    const pommelRing = shadowMesh(this.sword, new THREE.TorusGeometry(0.06, 0.018, 4, 8), this.swordGuardMat, 0, -0.13, 0);
    pommelRing.rotation.x = Math.PI / 2;
    shadowMesh(this.sword, new THREE.IcosahedronGeometry(0.078, 0), this.swordGuardMat, 0, -0.13, 0);
    shadowMesh(this.sword, new THREE.BoxGeometry(0.36, 0.075, 0.105), this.swordGuardMat, 0, 0.19, 0);
    const guardGem = shadowMesh(this.sword, new THREE.OctahedronGeometry(0.055, 0), bladeEdgeMat, 0, 0.19, 0.075);
    guardGem.scale.z = 0.55;
    const blade = shadowMesh(this.sword, new THREE.CylinderGeometry(0.078, 0.088, 0.96, 4), bladeMat, 0, 0.71, 0);
    blade.rotation.y = Math.PI / 4;
    blade.scale.z = 0.28;
    const tip = shadowMesh(this.sword, new THREE.ConeGeometry(0.078, 0.3, 4), bladeMat, 0, 1.34, 0);
    tip.rotation.y = Math.PI / 4;
    tip.scale.z = 0.28;
    shadowMesh(this.sword, new THREE.BoxGeometry(0.026, 0.72, 0.035), bladeEdgeMat, 0, 0.7, 0.026);

    // ---- Bow (right hand, shown while a bow is equipped) ----------------
    this.bow.name = 'RightHandBow';
    this.bow.position.set(0.0, -0.68, 0.16);
    this.bow.rotation.set(0.12, 0.2, 0);
    this.armR.add(this.bow);
    const bowInfo = BOW_INFO.wooden;
    this.bowMat = gameMaterial(bowInfo.wood, { roughness: 0.78 });
    this.bowStringMat = gameMaterial(bowInfo.string, { roughness: 0.9 });
    const bowLimbs = shadowMesh(this.bow, new THREE.TorusGeometry(0.5, 0.03, 4, 10, Math.PI), this.bowMat, 0.08, 0, 0);
    bowLimbs.rotation.z = Math.PI / 2;
    bowLimbs.scale.y = 1.5;
    const bowGrip = shadowMesh(this.bow, new THREE.CylinderGeometry(0.045, 0.05, 0.22, 5), this.bowMat, -0.42, 0, 0);
    bowGrip.rotation.x = Math.PI / 2;
    shadowMesh(this.bow, new THREE.CylinderGeometry(0.012, 0.012, 1.5, 4), this.bowStringMat, 0.08, 0, 0);
    const bowTipA = shadowMesh(this.bow, new THREE.OctahedronGeometry(0.055, 0), this.bowMat, 0.08, 0.75, 0);
    const bowTipB = shadowMesh(this.bow, new THREE.OctahedronGeometry(0.055, 0), this.bowMat, 0.08, -0.75, 0);
    bowTipA.scale.set(0.6, 1, 0.6);
    bowTipB.scale.set(0.6, 1, 0.6);
    this.bow.visible = false;

    // ---- Shield (left arm, shown while a shield is equipped) ------------
    this.shield.name = 'LeftArmShield';
    this.shield.position.set(0.02, -0.58, 0.24);
    this.shield.rotation.set(0.15, 0, 0);
    this.armL.add(this.shield);
    const shieldInfo = SHIELD_INFO.iron;
    this.shieldFaceMat = gameMaterial(shieldInfo.face, { roughness: 0.5, metalness: 0.45 });
    this.shieldRimMat = gameMaterial(shieldInfo.rim, { roughness: 0.45, metalness: 0.5 });
    const shieldFace = shadowMesh(this.shield, new THREE.CylinderGeometry(0.36, 0.32, 0.07, 10), this.shieldFaceMat, 0, 0, 0);
    shieldFace.rotation.x = Math.PI / 2;
    const shieldRim = shadowMesh(this.shield, new THREE.TorusGeometry(0.36, 0.055, 4, 10), this.shieldRimMat, 0, 0, 0.04);
    shadowMesh(this.shield, new THREE.OctahedronGeometry(0.12, 0), this.shieldRimMat, 0, 0, 0.08).scale.set(0.85, 1.1, 0.5);
    shieldRim.renderOrder = 1;
    this.shield.visible = false;

    // ---- Visible 3D armor: helmet, chestplate, leg armor -----------------
    this.helmetMat = gameMaterial(0xc9854f, { roughness: 0.42, metalness: 0.55 });
    this.helmetGroup.name = 'WornHelmet';
    const helmCap = shadowMesh(
      this.helmetGroup,
      new THREE.SphereGeometry(0.32, 8, 5, 0, TAU, 0, Math.PI * 0.62),
      this.helmetMat,
      0,
      0.19,
      0.005,
    );
    helmCap.scale.set(1.03, 1.08, 1.03);
    shadowMesh(this.helmetGroup, new THREE.BoxGeometry(0.08, 0.16, 0.54), this.helmetMat, 0, 0.46, -0.02);
    shadowMesh(this.helmetGroup, new THREE.BoxGeometry(0.085, 0.24, 0.06), this.helmetMat, 0, 0.18, 0.275);
    shadowMesh(this.helmetGroup, new THREE.BoxGeometry(0.5, 0.09, 0.11), this.helmetMat, 0, 0.06, 0.14);
    this.helmetGroup.visible = false;
    this.head.add(this.helmetGroup);

    this.bodyArmor.name = 'WornChestplate';
    this.bodyArmorMat = gameMaterial(0xc9854f, { roughness: 0.42, metalness: 0.5 });
    this.bodyArmorTrimMat = gameMaterial(0xe9c66a, { roughness: 0.4, metalness: 0.6 });
    const cuirass = shadowMesh(this.bodyArmor, new THREE.CylinderGeometry(0.47, 0.42, 0.57, 6), this.bodyArmorMat, 0, 0.62, 0);
    cuirass.scale.z = 0.85;
    shadowMesh(this.bodyArmor, new THREE.BoxGeometry(0.86, 0.1, 0.46), this.bodyArmorTrimMat, 0, 0.35, 0);
    shadowMesh(this.bodyArmor, new THREE.BoxGeometry(0.12, 0.48, 0.04), this.bodyArmorTrimMat, 0, 0.66, 0.37);
    for (const side of [-1, 1] as const) {
      const pauldron = shadowMesh(this.bodyArmor, new THREE.IcosahedronGeometry(0.2, 0), this.bodyArmorMat, side * 0.48, 0.83, 0);
      pauldron.scale.set(1.15, 0.8, 1.1);
    }
    this.bodyArmor.visible = false;
    this.torso.add(this.bodyArmor);

    this.legArmorMat = gameMaterial(0xc9854f, { roughness: 0.42, metalness: 0.5 });
    const buildLegArmor = (side: -1 | 1): THREE.Group => {
      const g = new THREE.Group();
      g.name = side < 0 ? 'WornLegArmorLeft' : 'WornLegArmorRight';
      shadowMesh(g, new THREE.BoxGeometry(0.285, 0.4, 0.31), this.legArmorMat, 0, -0.23, 0.005);
      shadowMesh(g, new THREE.BoxGeometry(0.25, 0.32, 0.28), this.legArmorMat, 0, -0.55, 0.015);
      const knee = shadowMesh(g, new THREE.IcosahedronGeometry(0.12, 0), this.legArmorMat, 0, -0.42, 0.19);
      knee.scale.set(1, 0.9, 0.7);
      g.visible = false;
      return g;
    };
    this.legArmorL = buildLegArmor(-1);
    this.legArmorR = buildLegArmor(1);
    this.legL.add(this.legArmorL);
    this.legR.add(this.legArmorR);

    this.setAppearance(appearance);
    this.setWeaponTier('none');
    this.setBowKind('none');
    this.setShieldTier('none');
    this.sword.visible = false;
    this.bow.visible = false;
    this.shield.visible = false;
    this.resetPose();
    this.mergeRigidSkins();
    // Blob contact shadow is added after skin merging so it stays unlit and
    // costs one tiny transparent quad instead of a shadow-map pass.
    this.root.add(makeBlobShadow(1.32, CONTACT_SHADOW_Y / 0.94));
  }

  /** Applies skin tone, hair style/color, shirt and pants colors. */
  setAppearance(raw: CharacterAppearance): void {
    const next = sanitizeAppearance(raw);
    const key = JSON.stringify(next);
    if (key === this.appearanceKey) return;
    this.appearanceKey = key;
    this.appearance = next;
    this.skinMat.color.setHex(SKIN_TONES[next.skin] ?? SKIN_TONES[1]);
    this.hairMat.color.setHex(HAIR_COLORS[next.hairColor] ?? HAIR_COLORS[1]);
    const shirt = SHIRT_COLORS[next.shirt] ?? SHIRT_COLORS[0];
    this.tunicMat.color.setHex(shirt);
    this.tunicDarkMat.color.setHex(new THREE.Color(shirt).multiplyScalar(0.72).getHex());
    this.pantsMat.color.setHex(PANTS_COLORS[next.pants] ?? PANTS_COLORS[0]);
    this.hairStyles.forEach((group, index) => {
      group.visible = index === next.hairStyle;
    });
    this.refreshSkinColors();
  }

  /** Re-tints the vertex-coloured skin/tunic/pants ranges after an appearance change. */
  private refreshSkinColors(): void {
    for (const range of this.skinRanges) {
      const attr = range.mesh.geometry.getAttribute('color') as THREE.BufferAttribute | undefined;
      if (!attr) continue;
      const { r, g, b } = range.color;
      for (let i = range.start; i < range.start + range.count; i++) attr.setXYZ(i, r, g, b);
      attr.needsUpdate = true;
    }
  }

  get appearanceState(): CharacterAppearance {
    return { ...this.appearance };
  }

  /** Shows or hides visible 3D armor, capes, weapons and shields. */
  setWornGear(gear: WornVisuals): void {
    // Helmet
    if (gear.head) {
      this.helmetGroup.visible = true;
      const color = gearColor(gear.head);
      this.helmetMat.color.setHex(color);
      const tier = gearTierOf(gear.head);
      const metal = tier !== null;
      this.helmetMat.emissive.setHex(metal ? 0x10161c : 0x000000);
      this.helmetMat.emissiveIntensity = metal ? 0.25 : 0;
      const sc = tier === 'mithril' ? 1.13 : tier === 'steel' ? 1.07 : tier === 'iron' ? 1.02 : 0.97;
      this.helmetGroup.scale.setScalar(sc);
    } else {
      this.helmetGroup.visible = false;
    }
    // Body armor
    if (gear.body) {
      this.bodyArmor.visible = true;
      const color = gearColor(gear.body);
      this.bodyArmorMat.color.setHex(color);
      const hide = isHideGear(gear.body);

      this.bodyArmorTrimMat.color.setHex(hide ? 0x4a3624 : 0xe9c66a);
      this.bodyArmorMat.emissive.setHex(gear.body.startsWith('mithril') ? 0x0d3d3d : 0x000000);
    } else {
      this.bodyArmor.visible = false;
    }
    // Leg armor
    if (gear.legs) {
      const color = gearColor(gear.legs);
      this.legArmorMat.color.setHex(color);
      const hide = isHideGear(gear.legs);

      this.legArmorMat.emissive.setHex(gear.legs.startsWith('mithril') ? 0x0d3d3d : 0x000000);
      this.legArmorL.visible = true;
      this.legArmorR.visible = true;
    } else {
      this.legArmorL.visible = false;
      this.legArmorR.visible = false;
    }
    // Flowing cape
    if (gear.cape) {
      this.cloak.visible = true;
      this.cloakMat.color.setHex(gearColor(gear.cape));
      this.cloakMat.emissive.setHex(gear.cape === 'capeGold' ? 0x3a2a08 : 0x000000);
      this.cloakMat.emissiveIntensity = 0.6;
      this.cloak.scale.set(gear.cape === 'capeGold' ? 1.12 : 1.03, gear.cape === 'capeGold' ? 1.12 : 1.04, 1);
    } else {
      this.cloak.visible = false;
      this.cloakMat.color.setHex(this.baseCloakColor);
      this.cloakMat.emissive.setHex(0x000000);
      this.cloak.scale.set(1, 1, 1);
    }
    // Main-hand weapon or bow
    this.setWeaponItem(gear.mainhand ?? null);
    // Off-hand shield
    const offhand = gear.offhand ?? null;
    if (offhand && offhand.endsWith('Shield')) {
      const tier = gearTierOf(offhand) ?? 'iron';
      this.setShieldTier(tier);
    } else {
      this.setShieldTier('none');
    }
  }

  /**
   * Collapses the many small rigid meshes of each body group into one
   * vertex-coloured mesh per group. Dynamically recoloured gear (weapon,
   * shield, armour, cape, hair) keeps its own material so equipping still works.
   */
  private mergeRigidSkins(): void {
    const dynamic = new Set<THREE.Material>([
      this.bladeMat,
      this.bladeEdgeMat,
      this.swordGuardMat,
      this.bowMat,
      this.bowStringMat,
      this.shieldFaceMat,
      this.shieldRimMat,
      this.helmetMat,
      this.bodyArmorMat,
      this.bodyArmorTrimMat,
      this.legArmorMat,
      this.cloakMat,
      this.hairMat,
    ]);
    const skinMat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
    const color = new THREE.Color();
    const groups: THREE.Object3D[] = [];
    this.root.traverse((object) => {
      if (object !== this.root) groups.push(object);
    });
    for (const group of groups) {
      const meshes: THREE.Mesh[] = [];
      for (const child of group.children) {
        if (!(child instanceof THREE.Mesh) || child instanceof THREE.InstancedMesh) continue;
        if (Array.isArray(child.material)) continue;
        if (dynamic.has(child.material)) continue;
        if (!(child.material as THREE.MeshLambertMaterial).color) continue;
        meshes.push(child);
      }
      if (meshes.length > 0) {
        const geometries: THREE.BufferGeometry[] = [];
        const ranges: Array<{ color: THREE.Color; start: number; count: number }> = [];
        let start = 0;
        for (const mesh of meshes) {
          const mat = mesh.material as THREE.MeshLambertMaterial;
          color.copy(mat.color);
          const source = mesh.geometry;
          const geometry = source.index ? source.toNonIndexed() : source.clone();
          for (const name of Object.keys(geometry.attributes)) {
            if (name !== 'position' && name !== 'normal') geometry.deleteAttribute(name);
          }
          if (!geometry.getAttribute('normal')) geometry.computeVertexNormals();
          const position = geometry.getAttribute('position');
          const colors = new Float32Array(position.count * 3);
          for (let i = 0; i < position.count; i++) {
            colors[i * 3] = color.r;
            colors[i * 3 + 1] = color.g;
            colors[i * 3 + 2] = color.b;
          }
          geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
          mesh.updateMatrix();
          geometry.applyMatrix4(mesh.matrix);
          geometries.push(geometry);
          ranges.push({ color: mat.color, start, count: position.count });
          start += position.count;
        }
        const mergedGeometry = mergeGeometries(geometries, false);
        for (const geometry of geometries) geometry.dispose();
        if (mergedGeometry) {
          const merged = new THREE.Mesh(mergedGeometry, skinMat);
          merged.name = 'MergedSkin';
          merged.castShadow = true;
          merged.receiveShadow = false;
          for (const range of ranges) {
            this.skinRanges.push({ mesh: merged, color: range.color, start: range.start, count: range.count });
          }
          for (const mesh of meshes) mesh.removeFromParent();
          group.add(merged);
        }
      }
      // Merge the remaining same-material dynamic meshes (hair, blade, armour).
      const matBuckets = new Map<THREE.Material, THREE.Mesh[]>();
      for (const child of group.children) {
        if (!(child instanceof THREE.Mesh) || !dynamic.has(child.material as THREE.Material)) continue;
        const mat = child.material as THREE.Material;
        const list = matBuckets.get(mat) ?? [];
        list.push(child);
        matBuckets.set(mat, list);
      }
      for (const [mat, parts] of matBuckets) {
        if (parts.length < 2) continue;
        const partGeos: THREE.BufferGeometry[] = [];
        for (const part of parts) {
          const source = part.geometry;
          const geometry = source.index ? source.toNonIndexed() : source.clone();
          for (const name of Object.keys(geometry.attributes)) {
            if (name !== 'position' && name !== 'normal') geometry.deleteAttribute(name);
          }
          part.updateMatrix();
          geometry.applyMatrix4(part.matrix);
          partGeos.push(geometry);
        }
        const mergedPart = mergeGeometries(partGeos, false);
        for (const geometry of partGeos) geometry.dispose();
        if (!mergedPart) continue;
        const partMesh = new THREE.Mesh(mergedPart, mat);
        partMesh.castShadow = true;
        partMesh.receiveShadow = false;
        for (const part of parts) part.removeFromParent();
        group.add(partMesh);
      }
    }
  }

  /** Right-hand weapon visuals: wooden sword, dagger, metal sword, bow or fists. */
  setWeaponItem(key: string | null): void {
    if (!key) {
      this.sword.visible = false;
      this.bow.visible = false;
      return;
    }
    if (key.endsWith('Bow')) {
      this.sword.visible = false;
      const kind: BowKind = key.startsWith('willow') ? 'willow' : key.startsWith('oak') ? 'oak' : 'wooden';
      this.setBowKind(kind);
      return;
    }
    this.bow.visible = false;
    this.sword.visible = true;
    if (key === 'woodenSword') {
      this.bladeMat.color.setHex(0xb98a52);
      this.bladeMat.emissive.setHex(0x3a2812);
      this.bladeMat.emissiveIntensity = 0.3;
      this.bladeEdgeMat.color.setHex(0xf0d8a8);
      this.swordGuardMat.color.setHex(0x6e4a2c);
      this.sword.scale.setScalar(0.86);
      return;
    }
    if (key === 'bronzeDagger') {
      this.setWeaponTier('bronze');
      this.sword.scale.set(0.9, 0.72, 0.9);
      return;
    }
    const tier = gearTierOf(key) ?? 'bronze';
    this.setWeaponTier(tier);
    this.sword.visible = true;
  }

  /** Shows the bow and hides the sword while a bow is equipped. */
  setBowKind(kind: BowKind): void {
    this.bowKind = kind;
    const info = BOW_INFO[kind] ?? BOW_INFO.none;
    this.bow.visible = kind !== 'none';
    if (kind !== 'none') {
      this.sword.visible = false;
      this.bowMat.color.setHex(info.wood);
      this.bowStringMat.color.setHex(info.string);
      const scale = kind === 'willow' ? 1.12 : kind === 'oak' ? 1.06 : 1.0;
      this.bow.scale.setScalar(scale);
    }
  }

  /** Shows the shield and colours it for the equipped Iron or Steel tier. */
  setShieldTier(tier: ShieldTier): void {
    this.shieldTier = tier;
    const info = SHIELD_INFO[tier] ?? SHIELD_INFO.none;
    this.shield.visible = tier !== 'none';
    if (tier !== 'none') {
      this.shieldFaceMat.color.setHex(info.face);
      this.shieldRimMat.color.setHex(info.rim);
      this.shield.scale.setScalar(tier === 'steel' ? 1.1 : 1.0);
    }
  }

  setGuarding(active: boolean): void {
    this.guarding = active;
    this.syncActionState();
  }

  /** Changes the sword's colour and size to match the equipped tier. */
  setWeaponTier(tier: GearTier): void {
    const info = GEAR_TIERS[tier] ?? GEAR_TIERS.none;
    this.weaponTier = tier;
    this.bladeMat.color.setHex(info.blade);
    this.bladeMat.emissive.setHex(info.bladeEmissive);
    this.bladeMat.emissiveIntensity = tier === 'mithril' ? 0.95 : tier === 'steel' ? 0.6 : 0.4;
    this.bladeEdgeMat.color.setHex(info.edge);
    this.bladeEdgeMat.emissive.setHex(info.bladeEmissive);
    this.bladeEdgeMat.emissiveIntensity = tier === 'mithril' ? 1.1 : 0.55;
    this.swordGuardMat.color.setHex(info.guard);
    this.sword.scale.setScalar(info.scale);
  }

  setLocomotion(anim: 'idle' | 'run'): void {
    this.locomotion = anim;
    this.moveState = anim === 'run' ? MOVE_STATE.RUNNING : MOVE_STATE.IDLE;
  }

  get animationState(): AnimState {
    return this.isAttacking ? 'attack' : this.locomotion;
  }

  /** Swing/interaction takes priority over block; otherwise block shows while guarded. */
  private syncActionState(): void {
    if (this.swing === 'attacking') this.actionState = ACTION_STATE.ATTACKING;
    else if (this.swing === 'interacting') this.actionState = ACTION_STATE.INTERACTING;
    else if (this.guarding) this.actionState = ACTION_STATE.BLOCKING;
    else this.actionState = ACTION_STATE.NONE;
  }

  setDowned(value: boolean): void {
    this.downed = value;
    if (value) {
      this.swing = null;
      this.guarding = false;
      this.trailEnabled = false;
      this.trail.clear();
      this.syncActionState();
    }
  }

  /** Starts an upper-body swing. Pass 'interacting' for gather animations. */
  attack(withTrail = true, action: 'attacking' | 'interacting' = 'attacking'): void {
    if (this.downed) return;
    this.swing = action;
    this.attackClock = 0;
    this.trailEnabled = withTrail;
    this.trail.clear();
    this.syncActionState();
  }

  /** Clears any swing/interaction timer without touching movement. */
  cancelAction(): void {
    this.swing = null;
    this.attackClock = 0;
    this.trailEnabled = false;
    this.trail.clear();
    this.syncActionState();
  }

  private resetPose(): void {
    this.rig.position.set(0, 0, 0);
    this.rig.rotation.set(0.015, 0, 0);
    this.torso.rotation.set(0.03, 0, 0);
    this.head.rotation.set(-0.02, 0, 0);
    this.legL.rotation.set(0, 0, -0.03);
    this.legR.rotation.set(0, 0, 0.03);
    this.armL.rotation.set(0.06, 0, 0.12);
    this.armR.rotation.set(-0.38, 0, -0.12);
    this.sword.rotation.set(1.12, 0, 0.14);
    this.cloak.rotation.set(0.08, 0, 0);
  }

  update(dt: number, planarSpeed: number, maxSpeed = 5.2): void {
    this.time += dt;
    const step = Math.min(dt, 0.05);

    // Lower body always follows movement, including during attack, block and interact.
    this.poseLocomotion(step, planarSpeed, maxSpeed);

    // Upper-body action layer runs on its own timer and never stops locomotion.
    if (this.swing) {
      this.attackClock += step;
      const t = clamp(this.attackClock / this.attackDuration, 0, 1);
      this.poseAttack(t);
      if (this.attackClock >= this.attackDuration) {
        this.swing = null;
        this.syncActionState();
        if (this.guarding) this.poseGuard();
      }
    } else if (this.guarding) {
      this.poseGuard();
    }

    const targetDown = this.downed ? 1 : 0;
    this.downedBlend += (targetDown - this.downedBlend) * (1 - Math.exp(-10 * step));
    if (this.downedBlend > 0.001) {
      this.rig.rotation.z = -1.35 * this.downedBlend;
      this.rig.position.y -= 0.12 * this.downedBlend;
      this.rig.rotation.x *= 1 - this.downedBlend * 0.6;
    }

    this.trail.update(step);
  }

  private poseLocomotion(dt: number, planarSpeed: number, maxSpeed: number): void {
    const speedRatio = clamp(planarSpeed / maxSpeed, 0, 1);
    const running = this.moveState === MOVE_STATE.RUNNING;
    const stride = running ? speedRatio : 0;

    if (running) {
      this.runPhase += dt * (4.8 + speedRatio * 8.2);
    } else {
      // Keep the phase moving gently so restarting a run blends cleanly.
      this.runPhase += dt * 1.2;
    }

    const sp = Math.sin(this.runPhase);
    const idleT = this.time;
    const breathe = Math.sin(idleT * 2.05);
    const idleWeight = 1 - clamp(stride * 2.2, 0, 1);

    this.rig.position.set(0, Math.abs(sp) * 0.06 * stride + breathe * 0.012 * idleWeight, 0);
    this.rig.rotation.set(0.015 + 0.09 * stride, 0, 0);

    this.torso.position.y = 0.84;
    this.torso.rotation.set(0.03 + 0.055 * stride, sp * 0.105 * stride, 0);
    this.torso.scale.set(1, 1 + breathe * 0.012 * idleWeight, 1 + breathe * 0.018 * idleWeight);

    this.head.rotation.set(
      -0.02 - 0.06 * stride,
      -sp * 0.055 * stride + Math.sin(idleT * 0.65) * 0.13 * idleWeight,
      0,
    );

    this.legL.rotation.set(-sp * 0.86 * stride, 0, -0.03);
    this.legR.rotation.set(sp * 0.86 * stride, 0, 0.03);

    this.armL.rotation.set(
      0.06 + sp * 0.78 * stride + Math.sin(idleT * 2.05 + 0.6) * 0.035 * idleWeight,
      0,
      0.12 + 0.06 * stride,
    );
    this.armR.rotation.set(
      -0.38 - sp * 0.48 * stride + Math.sin(idleT * 2.05 + 1.1) * 0.055 * idleWeight,
      -0.02,
      -0.12 - 0.07 * stride,
    );
    this.sword.rotation.set(
      1.12 + Math.sin(idleT * 1.7) * 0.045 + Math.sin(idleT * 2.05 + 1.6) * 0.025 + sp * 0.05 * stride,
      0,
      0.14 - Math.sin(idleT * 1.3 + 0.5) * 0.045,
    );

    this.cloak.rotation.set(
      0.08 + stride * (0.24 + Math.abs(sp) * 0.07) + breathe * 0.02 * idleWeight,
      0,
      sp * 0.035 * stride,
    );
  }

  /** Upper-body guard stance only; the legs keep their locomotion cycle. */
  private poseGuard(): void {
    this.armL.rotation.set(-1.22, -0.12, 0.3);
    this.armR.rotation.set(-0.72, 0.12, -0.22);
    this.sword.rotation.set(0.72, 0, 0.42);
    this.torso.rotation.x = 0.09;
  }

  private poseAttack(t: number): void {
    const wind = easeOutCubic(clamp(t / 0.16, 0, 1));
    const slash = easeInOutCubic(clamp((t - 0.15) / 0.26, 0, 1));
    const recover = easeInOutCubic(clamp((t - 0.54) / 0.46, 0, 1));

    // swing: +1 at wind-up, sweeps through 0 to -1 at follow-through.
    const swing = (wind * (1 - slash) - slash) * (1 - recover);
    const raised = wind * (1 - recover);

    // Upper-body slash only: rig bobbing and leg cycle stay on the locomotion layer.
    this.torso.position.y = 0.84;
    this.torso.rotation.set(0.03 + 0.085 * raised, -0.5 * swing, -0.025 * raised);
    this.head.rotation.set(-0.02 - 0.06 * raised, 0.36 * swing, 0);

    this.armR.rotation.set(lerp(-0.38, -1.3, raised), -1.08 * swing, lerp(-0.12, -0.26, raised));
    this.sword.rotation.set(lerp(1.12, 1.28, raised), 0, lerp(0.14, 0.06, raised));
    this.armL.rotation.set(0.06 - 0.2 * raised - 0.24 * swing, 0, 0.12 + 0.4 * raised);

    this.cloak.rotation.set(0.08 + 0.38 * raised + 0.1 * Math.max(0, -swing), 0, -0.06 * swing);

    if (this.trailEnabled && this.sword.visible && t > 0.105 && t < 0.58) {
      this.root.updateMatrixWorld(true);
      this.vGuard.set(0, 0.32, 0);
      this.vTip.set(0, 1.4, 0);
      this.sword.localToWorld(this.vGuard);
      this.sword.localToWorld(this.vTip);
      this.trail.addSample(this.vGuard, this.vTip);
    }
  }

  dispose(): void {
    this.trail.dispose();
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
    this.root.parent?.remove(this.root);
  }
}
