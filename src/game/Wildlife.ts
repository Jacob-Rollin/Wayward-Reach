import * as THREE from 'three';
import { GltfActor, hasGltf, type GltfKey } from '../engine/GltfLibrary';
import { distanceToWater, getTerrainHeight } from '../world/terrain';
import {
  isWaterAt,
  nearestDryLand,
  probeWaterAhead,
  type CreatureStepper,
  type LivestockAnimal,
} from './Livestock';

export type WildlifeKind = 'deer' | 'wolf' | 'direWolf';

export interface DeerAnimal extends LivestockAnimal {
  kind: 'deer';
  level: number;
}

export interface WolfAnimal extends LivestockAnimal {
  kind: 'wolf' | 'direWolf';
  level: number;
  aggro: boolean;
  chasing: boolean;
  attacking: boolean;
  attackCooldown: number;
  attackWindup: number;
}

interface WildlifeNameplate {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  texture: THREE.CanvasTexture;
  sprite: THREE.Sprite;
  key: string;
}

interface WildlifeAgent {
  id: string;
  kind: WildlifeKind;
  actor: GltfActor;
  homeX: number;
  homeZ: number;
  x: number;
  z: number;
  targetX: number;
  targetZ: number;
  yaw: number;
  wait: number;
  speed: number;
  runSpeed: number;
  startled: number;
  threatX: number;
  threatZ: number;
  vx: number;
  vz: number;
  hp: number;
  maxHp: number;
  alive: boolean;
  respawn: number;
  deathClock: number;
  flash: number;
  phase: number;
  walkPhase: number;
  stride: number;
  scale: number;
  height: number;
  radius: number;
  moving: boolean;
  /** Last animation time scale pushed, so the loop avoids redundant clip writes. */
  animClock: number;
  level: number;
  displayName: string;
  attackDamage: number;
  attackRange: number;
  aggro: boolean;
  returning: boolean;
  attackCooldown: number;
  attackWindup: number;
  attackHitDone: boolean;
  attackAnimationPlaying: boolean;
  recentHit: number;
  engaged: boolean;
  /** True while the deer flees directly away from the player's current position. */
  fleeFromPlayer: boolean;
  nameplate?: WildlifeNameplate;
  huntable?: DeerAnimal;
  wolf?: WolfAnimal;
}

interface WildlifeSpawn {
  kind: WildlifeKind;
  x: number;
  z: number;
}

interface WildlifeRig {
  key: GltfKey;
  height: number;
  level: number;
  maxHp: number;
  displayName: string;
  patrolSpeed: number;
  runSpeed: number;
  respawn: number;
  attackDamage: number;
  attackRange: number;
  tint?: number;
  tintStrength?: number;
  eyes?: number;
}

const SPAWNS: WildlifeSpawn[] = [
  // Whispering Woods deer and wolf packs.
  { kind: 'deer', x: -114, z: 10 },
  { kind: 'deer', x: -138, z: 34 },
  { kind: 'deer', x: -104, z: 28 },
  { kind: 'deer', x: -126, z: 48 },
  { kind: 'wolf', x: -148, z: 6 },
  { kind: 'wolf', x: -124, z: -4 },
  { kind: 'wolf', x: -96, z: 6 },
  // Meadow and north forest edge.
  { kind: 'deer', x: -32, z: 68 },
  { kind: 'deer', x: -48, z: 84 },
  { kind: 'wolf', x: 28, z: -112 },
  { kind: 'deer', x: 34, z: -96 },
  // Ashlands Wilderness: dark charcoal dire wolves with glowing red eyes.
  { kind: 'direWolf', x: 120, z: -112 },
  { kind: 'direWolf', x: 138, z: -94 },
  { kind: 'direWolf', x: 104, z: -138 },
];

const DEER_CALM_SPEED = 1.4;
const DEER_FLEE_SPEED = 4.2;
const DEER_WALK_TIMESCALE = 0.75;
const DEER_FLEE_TIMESCALE = 1.0;
const DEER_RESPAWN_SECONDS = 35;
const DEER_MAX_HP = 14;
const DEER_LEVEL = 3;
const DEER_SPOOK_RADIUS = 5.5;
const DEER_FLEE_SECONDS = 4.0;
const DEER_CALM_HOME_RADIUS = 15;
const DEER_FLEE_HOME_RADIUS = 30;
/** Adult stag/doe proportions: 1.75x uniform scale over a 0.9u base rig (~1.55u antler height). */
const DEER_BASE_HEIGHT = 0.9;
const DEER_SCALE = 1.75;

const WOLF_PATROL_SPEED = 1.5;
const WOLF_CHASE_SPEED = 4.4;
const WOLF_WALK_TIMESCALE = 0.8;
const WOLF_RUN_TIMESCALE = 1.05;
const WOLF_AGGRO_RADIUS = 9.5;
const WOLF_LEASH_RADIUS = 22;
const WOLF_ATTACK_WINDUP = 0.45;
const WOLF_ATTACK_COOLDOWN = 1.9;
const WOLF_ATTACK_HIT_RANGE = 2.65;
const WOLF_RESPAWN_SECONDS = 30;
const WOLF_CALM_HOME_RADIUS = 10;

const WILDLIFE_WATER_CLEARANCE = 5.0;
const WILDLIFE_PUSH_THRESHOLD = 3.5;
const WILDLIFE_LOOKAHEAD = 2.2;
const WILDLIFE_WORLD_BOUND = 168;

const RIGS: Record<WildlifeKind, WildlifeRig> = {
  deer: {
    key: 'animal.deer',
    height: DEER_BASE_HEIGHT * DEER_SCALE,
    level: DEER_LEVEL,
    maxHp: DEER_MAX_HP,
    displayName: 'Deer',
    patrolSpeed: DEER_CALM_SPEED,
    runSpeed: DEER_FLEE_SPEED,
    respawn: DEER_RESPAWN_SECONDS,
    attackDamage: 0,
    attackRange: 0,
  },
  wolf: {
    key: 'animal.wolf',
    height: 1.02,
    level: 6,
    maxHp: 28,
    displayName: 'Timber Wolf',
    patrolSpeed: WOLF_PATROL_SPEED,
    runSpeed: WOLF_CHASE_SPEED,
    respawn: WOLF_RESPAWN_SECONDS,
    attackDamage: 7,
    attackRange: 1.85,
    tint: 0x7d6a55,
    tintStrength: 0.45,
  },
  direWolf: {
    key: 'animal.wolf',
    height: 1.28,
    level: 14,
    maxHp: 58,
    displayName: 'Dire Wolf',
    patrolSpeed: WOLF_PATROL_SPEED,
    runSpeed: WOLF_CHASE_SPEED,
    respawn: WOLF_RESPAWN_SECONDS,
    attackDamage: 12,
    attackRange: 1.95,
    tint: 0x24262b,
    tintStrength: 0.85,
    eyes: 0xff2a1a,
  },
};

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** Ambient forest wildlife using real rigged Quaternius animal models. */
export class WildlifeHerd {
  readonly group = new THREE.Group();
  /** Deer plus Timber Wolves / Dire Wolves, all attackable as LivestockAnimal. */
  readonly animals: Array<DeerAnimal | WolfAnimal> = [];
  readonly deer: DeerAnimal[] = [];
  readonly wolves: WolfAnimal[] = [];
  /** Optional Game hook applied when a wolf's 0.45s bite lands on the player. */
  onPlayerHit: ((damage: number, fromX: number, fromZ: number, wolf: WolfAnimal) => void) | null = null;
  private readonly agents: WildlifeAgent[] = [];
  private readonly deerAgents: WildlifeAgent[] = [];
  private readonly wolfAgents: WildlifeAgent[] = [];

  constructor() {
    this.group.name = 'Wildlife';
    let index = 0;
    for (const spawn of SPAWNS) {
      const rig = RIGS[spawn.kind];
      if (!rig || !hasGltf(rig.key)) continue;
      try {
        // Never spawn wildlife inside or next to water: snap to dry land first.
        let sx = spawn.x;
        let sz = spawn.z;
        if (distanceToWater(sx, sz) < WILDLIFE_WATER_CLEARANCE) {
          const dry = nearestDryLand(
            sx,
            sz,
            WILDLIFE_WATER_CLEARANCE,
            -WILDLIFE_WORLD_BOUND,
            WILDLIFE_WORLD_BOUND,
            -WILDLIFE_WORLD_BOUND,
            WILDLIFE_WORLD_BOUND,
          );
          sx = dry.x;
          sz = dry.z;
        }
        const actor = new GltfActor(rig.key, {
          height: rig.height,
          name: `Wildlife-${spawn.kind}`,
          tint: rig.tint,
          tintStrength: rig.tintStrength,
        });
        if (rig.eyes) {
          const eyeMat = new THREE.MeshStandardMaterial({ color: rig.eyes, emissive: rig.eyes, emissiveIntensity: 2.4, roughness: 0.3 });
          const head = actor.group.getObjectByName('Head') ?? actor.group.getObjectByName('head');
          for (const side of [-1, 1]) {
            const eye = new THREE.Mesh(new THREE.SphereGeometry(0.055, 6, 5), eyeMat);
            eye.position.set(side * 0.16, rig.height * 0.72, 0.38);
            (head ?? actor.group).add(eye);
          }
        }
        const y = getTerrainHeight(sx, sz);
        actor.group.position.set(sx, y, sz);
        this.group.add(actor.group);
        actor.play('idle', { fade: 0, restart: true });
        const phase = ((sx * 0.19 + sz * 0.43) % 1) * Math.PI * 2;
        const agent: WildlifeAgent = {
          id: `wildlife-${spawn.kind}-${index}`,
          kind: spawn.kind,
          actor,
          homeX: sx,
          homeZ: sz,
          x: sx,
          z: sz,
          targetX: sx,
          targetZ: sz,
          yaw: ((sx * 0.37 + sz * 0.71) % 1) * Math.PI * 2,
          wait: 1 + ((sx * 0.13 + sz * 0.29) % 1) * 3,
          speed: rig.patrolSpeed,
          runSpeed: rig.runSpeed,
          startled: 0,
          threatX: sx,
          threatZ: sz,
          vx: 0,
          vz: 0,
          hp: rig.maxHp,
          maxHp: rig.maxHp,
          alive: true,
          respawn: 0,
          deathClock: 0,
          flash: 0,
          phase,
          walkPhase: phase,
          stride: 0,
          scale: 1,
          height: rig.height,
          radius: spawn.kind === 'deer' ? 0.7 : 0.62,
          moving: false,
          animClock: -1,
          level: rig.level,
          displayName: rig.displayName,
          attackDamage: rig.attackDamage,
          attackRange: rig.attackRange,
          aggro: false,
          returning: false,
          attackCooldown: 0,
          attackWindup: 0,
          attackHitDone: true,
          attackAnimationPlaying: false,
          recentHit: 0,
          engaged: false,
          fleeFromPlayer: false,
        };
        this.agents.push(agent);
        const base = {
          id: agent.id,
          name: rig.displayName,
          x: agent.x,
          z: agent.z,
          homeX: agent.homeX,
          homeZ: agent.homeZ,
          yaw: agent.yaw,
          targetX: agent.targetX,
          targetZ: agent.targetZ,
          wait: agent.wait,
          speed: agent.speed,
          runSpeed: agent.runSpeed,
          startled: 0,
          threatX: agent.threatX,
          threatZ: agent.threatZ,
          vx: 0,
          vz: 0,
          hp: agent.hp,
          maxHp: agent.maxHp,
          alive: true,
          respawn: 0,
          flash: 0,
          phase: agent.phase,
          walkPhase: agent.walkPhase,
          stride: 0,
          scale: 1,
          height: agent.height,
          radius: agent.radius,
        };
        if (spawn.kind === 'deer') {
          this.deerAgents.push(agent);
          const huntable: DeerAnimal = { ...base, kind: 'deer', level: rig.level };
          agent.huntable = huntable;
          this.deer.push(huntable);
          this.animals.push(huntable);
        } else {
          this.wolfAgents.push(agent);
          const wolf: WolfAnimal = {
            ...base,
            kind: spawn.kind,
            level: rig.level,
            aggro: false,
            chasing: false,
            attacking: false,
            attackCooldown: 0,
            attackWindup: 0,
          };
          agent.wolf = wolf;
          this.wolves.push(wolf);
          this.animals.push(wolf);
          this.attachNameplate(agent);
        }
        index += 1;
      } catch {
        // The procedural world stays untouched when an animal rig is unavailable.
      }
    }
  }

  /** Builds the overhead "Timber Wolf · Lv 6" nameplate + green/red HP bar. */
  private attachNameplate(agent: WildlifeAgent): void {
    if (typeof document === 'undefined') return;
    try {
      const canvas = document.createElement('canvas');
      canvas.width = 240;
      canvas.height = 72;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      const texture = new THREE.CanvasTexture(canvas);
      texture.minFilter = THREE.LinearFilter;
      texture.magFilter = THREE.LinearFilter;
      texture.generateMipmaps = false;
      const sprite = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: texture,
          transparent: true,
          depthTest: false,
          depthWrite: false,
          toneMapped: false,
        }),
      );
      sprite.name = 'WildlifeOverheadPlate';
      sprite.position.set(0, agent.height * 1.12 + 0.62, 0);
      sprite.scale.set(3.0, 0.9, 1);
      sprite.renderOrder = 30;
      sprite.visible = false;
      agent.actor.group.add(sprite);
      agent.nameplate = { canvas, ctx, texture, sprite, key: '' };
    } catch {
      agent.nameplate = undefined;
    }
  }

  private updateNameplate(agent: WildlifeAgent): void {
    const plate = agent.nameplate;
    if (!plate) return;
    const show = agent.alive && agent.kind !== 'deer' && (agent.aggro || agent.attackWindup > 0 || agent.recentHit > 0);
    if (plate.sprite.visible !== show) plate.sprite.visible = show;
    if (!show) return;
    const key = `${agent.hp}|${agent.maxHp}|${agent.level}|${agent.displayName}`;
    if (key === plate.key) return;
    plate.key = key;
    const ctx = plate.ctx;
    ctx.clearRect(0, 0, 240, 72);
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.font = '800 21px "Avenir Next", "Segoe UI", system-ui, sans-serif';
    const nameWidth = ctx.measureText(agent.displayName).width;
    const suffix = ` · Lv ${agent.level}`;
    ctx.font = '800 18px "Avenir Next", "Segoe UI", system-ui, sans-serif';
    const suffixWidth = ctx.measureText(suffix).width;
    const startX = Math.max(4, (240 - (nameWidth + suffixWidth)) / 2);
    ctx.font = '800 21px "Avenir Next", "Segoe UI", system-ui, sans-serif';
    ctx.lineWidth = 5;
    ctx.strokeStyle = 'rgba(12, 9, 6, 0.92)';
    ctx.strokeText(agent.displayName, startX, 23);
    ctx.fillStyle = '#fff8e8';
    ctx.fillText(agent.displayName, startX, 23);
    ctx.font = '800 18px "Avenir Next", "Segoe UI", system-ui, sans-serif';
    ctx.strokeText(suffix, startX + nameWidth, 25);
    ctx.fillStyle = '#facc15';
    ctx.fillText(suffix, startX + nameWidth, 25);
    const barX = 64;
    const barY = 45;
    const barW = 112;
    const barH = 12;
    ctx.fillStyle = '#140e08';
    ctx.fillRect(barX - 3, barY - 3, barW + 6, barH + 6);
    ctx.fillStyle = '#7f1d1d';
    ctx.fillRect(barX, barY, barW, barH);
    const pct = Math.max(0, Math.min(1, agent.hp / Math.max(1, agent.maxHp)));
    if (pct > 0) {
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(barX, barY, barW, barH);
      ctx.fillStyle = '#22c55e';
      ctx.fillRect(barX, barY, Math.max(1, barW * pct), barH);
    }
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.fillRect(barX, barY, barW, 3);
    plate.texture.needsUpdate = true;
  }

  update(
    dt: number,
    time: number,
    px: number,
    pz: number,
    sneaking = false,
    stepCreature?: CreatureStepper,
    hasLineOfSight?: (ax: number, az: number, bx: number, bz: number) => boolean,
  ): void {
    if (this.agents.length === 0) return;
    const raw = Math.min(Math.max(dt, 0), 0.25);
    if (raw > 0.0501) {
      const count = Math.ceil(raw / 0.05);
      const sub = raw / count;
      for (let i = 0; i < count; i++) this.stepAgents(sub, time - raw + sub * (i + 1), px, pz, sneaking, stepCreature, hasLineOfSight);
      return;
    }
    this.stepAgents(raw, time, px, pz, sneaking, stepCreature, hasLineOfSight);
  }

  private stepAgents(
    step: number,
    time: number,
    px: number,
    pz: number,
    sneaking: boolean,
    stepCreature?: CreatureStepper,
    hasLineOfSight?: (ax: number, az: number, bx: number, bz: number) => boolean,
  ): void {
    for (const agent of this.agents) {
      const dxp = agent.x - px;
      const dzp = agent.z - pz;
      const d2 = dxp * dxp + dzp * dzp;
      const near = d2 < 85 * 85;
      const corpseSeconds = agent.kind === 'deer' ? 0.7 : 1.0;
      const showCorpse = !agent.alive && agent.deathClock < corpseSeconds;
      const visible = near && (agent.alive || showCorpse);
      if (agent.actor.group.visible !== visible) agent.actor.group.visible = visible;
      agent.actor.active = near && (agent.alive || showCorpse);
      if (!near) continue;

      if (agent.kind === 'deer') {
        this.stepDeer(agent, step, time, px, pz, sneaking, stepCreature);
      } else {
        this.stepWolf(agent, step, time, px, pz, stepCreature, hasLineOfSight);
      }
      // Push every living wild animal cleanly outside solid building/wall/fence/rock/tree colliders each frame.
      if (agent.alive && stepCreature) {
        const settled = stepCreature(agent.x, agent.z, agent.radius, 0, 0, 0);
        agent.x = settled.x;
        agent.z = settled.z;
      }
      this.syncPublic(agent);
      this.updateNameplate(agent);
    }
  }

  /** Moves an agent along dry land with ±45°/±90° steering around water and bounds. */
  private steerMove(
    agent: WildlifeAgent,
    desiredVx: number,
    desiredVz: number,
    step: number,
    clearance: number,
    maxHomeRadius: number,
    stepCreature?: CreatureStepper,
  ): { nx: number; nz: number; vx: number; vz: number } | null {
    const speed = Math.hypot(desiredVx, desiredVz);
    if (speed < 0.0001 || step <= 0) return null;
    const baseAngle = Math.atan2(desiredVx, desiredVz);
    const offsets = [0, 0.35, -0.35, 0.7, -0.7, 1.05, -1.05, 1.5, -1.5, 2.0, -2.0, 2.6, -2.6, Math.PI];
    const currentHome = Math.hypot(agent.x - agent.homeX, agent.z - agent.homeZ);
    for (const offset of offsets) {
      const angle = baseAngle + offset;
      const dx = Math.sin(angle);
      const dz = Math.cos(angle);
      let nx = clamp(agent.x + dx * speed * step, -WILDLIFE_WORLD_BOUND, WILDLIFE_WORLD_BOUND);
      let nz = clamp(agent.z + dz * speed * step, -WILDLIFE_WORLD_BOUND, WILDLIFE_WORLD_BOUND);
      let outX = dx;
      let outZ = dz;
      if (stepCreature) {
        // Shared player collider solver + ±75° obstacle-avoidance probe (1.8u forward).
        const res = stepCreature(agent.x, agent.z, agent.radius, dx, dz, speed * step);
        if (res.blocked) continue;
        nx = clamp(res.x, -WILDLIFE_WORLD_BOUND, WILDLIFE_WORLD_BOUND);
        nz = clamp(res.z, -WILDLIFE_WORLD_BOUND, WILDLIFE_WORLD_BOUND);
        outX = res.dirX;
        outZ = res.dirZ;
      }
      const nextHome = Math.hypot(nx - agent.homeX, nz - agent.homeZ);
      if (nextHome > maxHomeRadius && nextHome > currentHome + 0.001) continue;
      if (isWaterAt(nx, nz, clearance)) continue;
      if (probeWaterAhead(nx, nz, outX, outZ, clearance, WILDLIFE_LOOKAHEAD)) continue;
      return { nx, nz, vx: outX * speed, vz: outZ * speed };
    }
    return null;
  }

  /** Snaps any animal that overlaps or lingers in water straight onto dry grass. */
  private ensureDryLand(agent: WildlifeAgent): void {
    if (distanceToWater(agent.x, agent.z) >= WILDLIFE_PUSH_THRESHOLD) return;
    const dry = nearestDryLand(
      agent.x,
      agent.z,
      WILDLIFE_WATER_CLEARANCE,
      -WILDLIFE_WORLD_BOUND,
      WILDLIFE_WORLD_BOUND,
      -WILDLIFE_WORLD_BOUND,
      WILDLIFE_WORLD_BOUND,
    );
    agent.x = dry.x;
    agent.z = dry.z;
    agent.vx = 0;
    agent.vz = 0;
    agent.targetX = dry.x;
    agent.targetZ = dry.z;
    agent.wait = Math.max(agent.wait, 0.8);
  }

  /** Deer: calm 1.4 u/s Walk, spooked 4.2 u/s Gallop for 4s, dry land >= 5 and 35s respawn. */
  private stepDeer(agent: WildlifeAgent, step: number, time: number, px: number, pz: number, sneaking: boolean, stepCreature?: CreatureStepper): void {
    const h = agent.huntable;
    if (!h) return;
    if (!agent.alive) {
      agent.deathClock += step;
      agent.respawn = Math.max(0, agent.respawn - step);
      if (agent.deathClock >= 0.7 && agent.actor.group.visible) agent.actor.group.visible = false;
      if (agent.respawn <= 0) this.respawnAgent(agent);
      return;
    }
    if (agent.flash > 0) {
      agent.flash = Math.max(0, agent.flash - step);
      if (agent.flash <= 0) agent.actor.setFlash(false);
    }
    this.ensureDryLand(agent);

    // Skittish: an approaching non-sneaking player within 5.5 units spooks the deer.
    const distPlayer = Math.hypot(agent.x - px, agent.z - pz);
    if (agent.startled <= 0 && !sneaking && distPlayer <= DEER_SPOOK_RADIUS) {
      this.spookDeer(agent, px, pz, true, DEER_FLEE_SECONDS);
    }

    const prevX = agent.x;
    const prevZ = agent.z;
    let desiredVx = 0;
    let desiredVz = 0;
    const fleeing = agent.startled > 0;

    if (fleeing) {
      agent.startled = Math.max(0, agent.startled - step);
      agent.wait = 0;
      if (agent.fleeFromPlayer) {
        agent.threatX = px;
        agent.threatZ = pz;
      }
      let fx = agent.x - agent.threatX;
      let fz = agent.z - agent.threatZ;
      const fl = Math.hypot(fx, fz);
      if (fl > 0.001) {
        fx /= fl;
        fz /= fl;
      } else {
        fx = Math.sin(agent.yaw);
        fz = Math.cos(agent.yaw);
      }
      desiredVx = fx * agent.runSpeed;
      desiredVz = fz * agent.runSpeed;
      agent.targetX = agent.x + fx * 7;
      agent.targetZ = agent.z + fz * 7;
    } else if (agent.wait > 0) {
      agent.wait -= step;
    } else {
      const dx = agent.targetX - agent.x;
      const dz = agent.targetZ - agent.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 0.45) {
        this.pickDeerTarget(agent, time);
        agent.wait = 1.4 + ((Math.sin(time * 0.7 + agent.phase * 4.3 + agent.homeX * 1.7) * 43758.5453) % 1 + 1) % 1 * 3.2;
      } else {
        desiredVx = (dx / dist) * agent.speed;
        desiredVz = (dz / dist) * agent.speed;
      }
    }

    let moved = false;
    if (desiredVx !== 0 || desiredVz !== 0) {
      const maxRadius = fleeing ? DEER_FLEE_HOME_RADIUS : DEER_CALM_HOME_RADIUS;
      const move = this.steerMove(agent, desiredVx, desiredVz, step, WILDLIFE_WATER_CLEARANCE, maxRadius, stepCreature);
      if (move) {
        agent.x = move.nx;
        agent.z = move.nz;
        agent.vx = move.vx;
        agent.vz = move.vz;
        const want = Math.atan2(move.vx, move.vz);
        agent.yaw += Math.atan2(Math.sin(want - agent.yaw), Math.cos(want - agent.yaw)) * Math.min(1, step * 8);
        moved = Math.hypot(agent.x - prevX, agent.z - prevZ) > 0.002;
      } else {
        agent.vx = 0;
        agent.vz = 0;
        if (!fleeing) {
          this.pickDeerTarget(agent, time + 0.37);
          agent.wait = 0.9;
        }
      }
    } else {
      agent.vx = 0;
      agent.vz = 0;
    }
    agent.moving = moved;

    const hop = moved && fleeing ? Math.abs(Math.sin(time * 7.2 + agent.phase)) * 0.06 : 0;
    agent.actor.group.position.set(agent.x, getTerrainHeight(agent.x, agent.z) + hop, agent.z);
    agent.actor.group.rotation.y = agent.yaw;
    if (moved) {
      if (fleeing) {
        // Gallop/Run at timeScale 1.0 for the 4.2 units/sec sprint.
        agent.actor.play('run', { fade: 0.2, timeScale: DEER_FLEE_TIMESCALE });
        agent.animClock = DEER_FLEE_TIMESCALE;
      } else {
        // Calm stroll: Walk clip at 0.75x for a 1.4 units/sec pace.
        agent.actor.play('walk', { fade: 0.2, timeScale: DEER_WALK_TIMESCALE });
        agent.animClock = DEER_WALK_TIMESCALE;
      }
    } else {
      agent.actor.play('idle', { fade: 0.2 });
      agent.animClock = -1;
    }
    if (fleeing && agent.startled <= 0) agent.fleeFromPlayer = false;
    void h;
  }

  /** Starts a 4-second Gallop flee away from a threat point. */
  private spookDeer(agent: WildlifeAgent, sourceX: number, sourceZ: number, fromPlayer: boolean, duration: number): void {
    agent.startled = Math.max(agent.startled, duration);
    agent.threatX = sourceX;
    agent.threatZ = sourceZ;
    agent.fleeFromPlayer = fromPlayer;
    agent.wait = 0;
  }

  private pickDeerTarget(agent: WildlifeAgent, time: number): void {
    const seed = Math.sin(time * 0.7 + agent.phase * 4.3 + agent.homeX * 1.7) * 43758.5453;
    const base = ((seed % 1) + 1) % 1;
    for (let attempt = 0; attempt < 14; attempt++) {
      const r = ((base + attempt * 0.173) % 1);
      const angle = r * Math.PI * 2;
      const radius = 2.5 + (((r * 5.37) % 1)) * 6;
      const tx = agent.homeX + Math.cos(angle) * radius;
      const tz = agent.homeZ + Math.sin(angle) * radius;
      if (Math.abs(tx) > WILDLIFE_WORLD_BOUND || Math.abs(tz) > WILDLIFE_WORLD_BOUND) continue;
      if (isWaterAt(tx, tz, WILDLIFE_WATER_CLEARANCE + 0.25)) continue;
      agent.targetX = tx;
      agent.targetZ = tz;
      return;
    }
    agent.targetX = agent.homeX;
    agent.targetZ = agent.homeZ;
  }

  /** Wolves: patrol Walk 1.5 u/s, chase Gallop 4.4 u/s, 9.5 aggro, 22 leash, 0.45s bite wind-up. */
  private stepWolf(
    agent: WildlifeAgent,
    step: number,
    time: number,
    px: number,
    pz: number,
    stepCreature?: CreatureStepper,
    hasLineOfSight?: (ax: number, az: number, bx: number, bz: number) => boolean,
  ): void {
    const w = agent.wolf;
    if (!w) return;
    if (!agent.alive) {
      agent.deathClock += step;
      agent.respawn = Math.max(0, agent.respawn - step);
      if (agent.deathClock >= 1.0 && agent.actor.group.visible) agent.actor.group.visible = false;
      if (agent.respawn <= 0) this.respawnAgent(agent);
      return;
    }
    if (agent.flash > 0) {
      agent.flash = Math.max(0, agent.flash - step);
      if (agent.flash <= 0) agent.actor.setFlash(false);
    }
    if (agent.recentHit > 0) agent.recentHit = Math.max(0, agent.recentHit - step);
    if (agent.attackCooldown > 0) agent.attackCooldown = Math.max(0, agent.attackCooldown - step);
    this.ensureDryLand(agent);

    const dxp = px - agent.x;
    const dzp = pz - agent.z;
    const distPlayer = Math.hypot(dxp, dzp);
    const distHome = Math.hypot(agent.x - agent.homeX, agent.z - agent.homeZ);
    const canSeePlayer = !hasLineOfSight || hasLineOfSight(agent.x, agent.z, px, pz);

    if (agent.aggro) {
      if (distHome > WOLF_LEASH_RADIUS + 0.5 || distPlayer > WOLF_LEASH_RADIUS + 4 || !canSeePlayer) {
        agent.aggro = false;
        agent.returning = true;
        agent.attackWindup = 0;
        agent.attackHitDone = true;
        agent.attackAnimationPlaying = false;
      }
    } else if (!agent.returning && distPlayer <= WOLF_AGGRO_RADIUS && distHome <= WOLF_LEASH_RADIUS && canSeePlayer) {
      agent.aggro = true;
      agent.wait = 0;
    }
    if (!agent.aggro && agent.returning && distHome <= 2.0) {
      agent.returning = false;
      agent.wait = 0.8;
    }

    let desiredVx = 0;
    let desiredVz = 0;
    let mode: 'idle' | 'walk' | 'run' | 'attack' = 'idle';
    let faceAngle: number | null = null;
    let moving = false;

    if (agent.attackWindup > 0) {
      mode = 'attack';
      faceAngle = Math.atan2(dxp, dzp);
      agent.attackWindup = Math.max(0, agent.attackWindup - step);
      agent.vx = 0;
      agent.vz = 0;
      if (!agent.attackHitDone && agent.attackWindup <= 0) {
        agent.attackHitDone = true;
        if (distPlayer <= WOLF_ATTACK_HIT_RANGE && canSeePlayer) {
          this.onPlayerHit?.(agent.attackDamage, agent.x, agent.z, w);
        }
      }
    } else if (agent.aggro) {
      if (distPlayer <= agent.attackRange) {
        faceAngle = Math.atan2(dxp, dzp);
        if (agent.attackCooldown <= 0) {
          // Begin the readable 0.45s wind-up; the bite lands when it finishes.
          agent.attackWindup = WOLF_ATTACK_WINDUP;
          agent.attackHitDone = false;
          agent.attackAnimationPlaying = false;
          agent.attackCooldown = WOLF_ATTACK_COOLDOWN;
          mode = 'attack';
          agent.vx = 0;
          agent.vz = 0;
        } else {
          mode = 'idle';
        }
      } else {
        desiredVx = (dxp / Math.max(0.001, distPlayer)) * agent.runSpeed;
        desiredVz = (dzp / Math.max(0.001, distPlayer)) * agent.runSpeed;
        mode = 'run';
      }
    } else if (agent.returning) {
      const hx = agent.homeX - agent.x;
      const hz = agent.homeZ - agent.z;
      const hd = Math.hypot(hx, hz);
      if (hd > 0.7) {
        desiredVx = (hx / hd) * agent.speed;
        desiredVz = (hz / hd) * agent.speed;
        mode = 'walk';
      } else {
        agent.returning = false;
        agent.wait = 0.8;
      }
    } else if (agent.wait > 0) {
      agent.wait -= step;
    } else {
      const dx = agent.targetX - agent.x;
      const dz = agent.targetZ - agent.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 0.45) {
        this.pickWolfTarget(agent, time);
        agent.wait = 1.2 + ((Math.sin(time * 0.9 + agent.phase * 3.7 + agent.homeX * 1.3) * 43758.5453) % 1 + 1) % 1 * 3.0;
      } else {
        desiredVx = (dx / dist) * agent.speed;
        desiredVz = (dz / dist) * agent.speed;
        mode = 'walk';
      }
    }

    if (desiredVx !== 0 || desiredVz !== 0) {
      const maxRadius = agent.aggro ? WOLF_LEASH_RADIUS + 1 : WOLF_LEASH_RADIUS;
      const move = this.steerMove(agent, desiredVx, desiredVz, step, WILDLIFE_WATER_CLEARANCE, maxRadius, stepCreature);
      if (move) {
        agent.x = move.nx;
        agent.z = move.nz;
        agent.vx = move.vx;
        agent.vz = move.vz;
        moving = true;
        faceAngle = Math.atan2(move.vx, move.vz);
      } else {
        agent.vx = 0;
        agent.vz = 0;
        if (!agent.aggro && !agent.returning) {
          this.pickWolfTarget(agent, time + 0.31);
          agent.wait = 0.8;
        }
      }
    } else {
      agent.vx = 0;
      agent.vz = 0;
    }
    agent.moving = moving;

    if (faceAngle !== null) {
      const delta = Math.atan2(Math.sin(faceAngle - agent.yaw), Math.cos(faceAngle - agent.yaw));
      agent.yaw += delta * Math.min(1, step * 8);
    }

    const hop = Math.abs(Math.sin(time * (mode === 'run' ? 11 : 4.2) + agent.phase)) * (mode === 'run' ? 0.035 : 0.012);
    agent.actor.group.position.set(agent.x, getTerrainHeight(agent.x, agent.z) + hop, agent.z);
    agent.actor.group.rotation.y = agent.yaw;

    if (mode === 'attack') {
      if (!agent.attackAnimationPlaying) {
        agent.attackAnimationPlaying = true;
        // Wolf Attack / Bite clip plays during the 0.45s wind-up.
        if (!agent.actor.play('attack', { fade: 0.08, restart: true, timeScale: 1 })) {
          agent.actor.play('run', { fade: 0.1, timeScale: 1 });
        }
      }
    } else {
      agent.attackAnimationPlaying = false;
      if (mode === 'run') {
        agent.actor.play('run', { fade: 0.2, timeScale: WOLF_RUN_TIMESCALE });
        agent.animClock = WOLF_RUN_TIMESCALE;
      } else if (mode === 'walk') {
        if (!agent.actor.play('walk', { fade: 0.2, timeScale: WOLF_WALK_TIMESCALE })) {
          agent.actor.play('idle', { fade: 0.2 });
        }
        agent.animClock = WOLF_WALK_TIMESCALE;
      } else {
        agent.actor.play('idle', { fade: 0.2 });
        agent.animClock = -1;
      }
    }

    agent.engaged = agent.aggro || agent.attackWindup > 0 || agent.recentHit > 0;
    if (agent.attackWindup <= 0 && distPlayer > agent.attackRange && agent.attackCooldown > 0) {
      // Fresh cooldown after a bite; no extra state needed.
    }
  }

  private pickWolfTarget(agent: WildlifeAgent, time: number): void {
    const seed = Math.sin(time * 0.9 + agent.phase * 3.7 + agent.homeX * 1.3) * 43758.5453;
    const base = ((seed % 1) + 1) % 1;
    for (let attempt = 0; attempt < 14; attempt++) {
      const r = (base + attempt * 0.191) % 1;
      const angle = r * Math.PI * 2;
      const radius = 2.5 + ((r * 5.37) % 1) * 6;
      const tx = agent.homeX + Math.cos(angle) * radius;
      const tz = agent.homeZ + Math.sin(angle) * radius;
      if (Math.abs(tx) > WILDLIFE_WORLD_BOUND || Math.abs(tz) > WILDLIFE_WORLD_BOUND) continue;
      if (isWaterAt(tx, tz, WILDLIFE_WATER_CLEARANCE + 0.25)) continue;
      if (Math.hypot(tx - agent.homeX, tz - agent.homeZ) > WOLF_LEASH_RADIUS - 1) continue;
      agent.targetX = tx;
      agent.targetZ = tz;
      return;
    }
    agent.targetX = agent.homeX;
    agent.targetZ = agent.homeZ;
  }

  private respawnAgent(agent: WildlifeAgent): void {
    const dry = nearestDryLand(
      agent.homeX,
      agent.homeZ,
      WILDLIFE_WATER_CLEARANCE,
      -WILDLIFE_WORLD_BOUND,
      WILDLIFE_WORLD_BOUND,
      -WILDLIFE_WORLD_BOUND,
      WILDLIFE_WORLD_BOUND,
    );
    agent.homeX = dry.x;
    agent.homeZ = dry.z;
    agent.x = dry.x;
    agent.z = dry.z;
    agent.targetX = dry.x;
    agent.targetZ = dry.z;
    agent.alive = true;
    agent.hp = agent.maxHp;
    agent.respawn = 0;
    agent.deathClock = 0;
    agent.flash = 0;
    agent.startled = 0;
    agent.fleeFromPlayer = false;
    agent.vx = 0;
    agent.vz = 0;
    agent.wait = 1.2;
    agent.moving = false;
    agent.aggro = false;
    agent.returning = false;
    agent.attackCooldown = 0;
    agent.attackWindup = 0;
    agent.attackHitDone = true;
    agent.attackAnimationPlaying = false;
    agent.recentHit = 0;
    agent.engaged = false;
    agent.actor.setFlash(false);
    agent.actor.group.visible = true;
    agent.actor.active = true;
    agent.actor.group.position.set(agent.x, getTerrainHeight(agent.x, agent.z), agent.z);
    agent.actor.group.rotation.y = agent.yaw;
    agent.actor.play('idle', { fade: 0, restart: true });
    if (agent.nameplate) {
      agent.nameplate.sprite.visible = false;
      agent.nameplate.key = '';
    }
    this.syncPublic(agent);
  }

  private syncPublic(agent: WildlifeAgent): void {
    const target: LivestockAnimal | undefined = agent.huntable ?? agent.wolf;
    if (!target) return;
    target.x = agent.x;
    target.z = agent.z;
    target.yaw = agent.yaw;
    target.targetX = agent.targetX;
    target.targetZ = agent.targetZ;
    target.wait = agent.wait;
    target.speed = agent.speed;
    target.runSpeed = agent.runSpeed;
    target.startled = agent.startled;
    target.threatX = agent.threatX;
    target.threatZ = agent.threatZ;
    target.vx = agent.vx;
    target.vz = agent.vz;
    target.hp = agent.hp;
    target.maxHp = agent.maxHp;
    target.alive = agent.alive;
    target.respawn = agent.respawn;
    target.flash = agent.flash;
    if (agent.wolf) {
      const w = agent.wolf;
      w.level = agent.level;
      w.aggro = agent.aggro;
      w.chasing = agent.aggro && agent.moving && agent.attackWindup <= 0;
      w.attacking = agent.attackWindup > 0;
      w.attackCooldown = agent.attackCooldown;
      w.attackWindup = agent.attackWindup;
    }
  }

  /** Applies one hit to a deer or wolf. Returns true when it is defeated. */
  takeHit(animal: LivestockAnimal, damage: number, dirX: number, dirZ: number): boolean {
    const agent = this.agents.find((entry) => entry.huntable?.id === animal.id || entry.wolf?.id === animal.id);
    if (!agent || !agent.alive) return false;
    agent.hp = Math.max(0, agent.hp - damage);
    agent.flash = 0.2;
    agent.actor.setFlash(true, 0xffffff, 1.9);
    agent.recentHit = 5;
    agent.engaged = true;
    const len = Math.hypot(dirX, dirZ) || 1;
    const nx = dirX / len;
    const nz = dirZ / len;
    if (agent.hp <= 0) {
      agent.alive = false;
      agent.respawn = agent.kind === 'deer' ? DEER_RESPAWN_SECONDS : WOLF_RESPAWN_SECONDS;
      agent.deathClock = 0;
      agent.startled = 0;
      agent.aggro = false;
      agent.returning = false;
      agent.attackWindup = 0;
      agent.attackHitDone = true;
      agent.attackAnimationPlaying = false;
      agent.vx = 0;
      agent.vz = 0;
      agent.actor.play('die', { fade: 0.12, restart: true });
      this.syncPublic(agent);
      return true;
    }
    if (agent.kind === 'deer') {
      // A hit sends the deer bounding away on Gallop for 4 seconds.
      const px = agent.x - nx * 0.25;
      const pz = agent.z - nz * 0.25;
      if (!isWaterAt(px, pz, WILDLIFE_WATER_CLEARANCE)) {
        agent.x = px;
        agent.z = pz;
      }
      this.spookDeer(agent, agent.x - nx, agent.z - nz, false, DEER_FLEE_SECONDS);
    } else {
      // Wolves are aggressive predators: taking damage engages them immediately.
      agent.aggro = true;
      agent.returning = false;
      agent.wait = 0;
    }
    this.syncPublic(agent);
    return false;
  }

  /** Startles deer near a missed arrow impact so they bound away on Gallop for 4 seconds. */
  startleNear(x: number, z: number, radius = 8.0): void {
    const effectiveRadius = Math.max(8.0, radius);
    for (const agent of this.deerAgents) {
      if (!agent.alive) continue;
      if (Math.hypot(agent.x - x, agent.z - z) > effectiveRadius) continue;
      this.spookDeer(agent, x, z, false, DEER_FLEE_SECONDS);
    }
  }

  reset(): void {
    for (const agent of this.agents) {
      const dry = nearestDryLand(
        agent.homeX,
        agent.homeZ,
        WILDLIFE_WATER_CLEARANCE,
        -WILDLIFE_WORLD_BOUND,
        WILDLIFE_WORLD_BOUND,
        -WILDLIFE_WORLD_BOUND,
        WILDLIFE_WORLD_BOUND,
      );
      agent.x = dry.x;
      agent.z = dry.z;
      agent.targetX = dry.x;
      agent.targetZ = dry.z;
      agent.wait = 1.2;
      agent.moving = false;
      agent.alive = true;
      agent.hp = agent.maxHp;
      agent.respawn = 0;
      agent.deathClock = 0;
      agent.flash = 0;
      agent.startled = 0;
      agent.fleeFromPlayer = false;
      agent.vx = 0;
      agent.vz = 0;
      agent.aggro = false;
      agent.returning = false;
      agent.attackCooldown = 0;
      agent.attackWindup = 0;
      agent.attackHitDone = true;
      agent.attackAnimationPlaying = false;
      agent.recentHit = 0;
      agent.engaged = false;
      agent.actor.setFlash(false);
      agent.actor.group.visible = true;
      agent.actor.active = true;
      agent.actor.group.position.set(agent.x, getTerrainHeight(agent.x, agent.z), agent.z);
      agent.actor.play('idle', { fade: 0, restart: true });
      if (agent.nameplate) {
        agent.nameplate.sprite.visible = false;
        agent.nameplate.key = '';
      }
      this.syncPublic(agent);
    }
  }

  dispose(): void {
    for (const agent of this.agents) {
      if (agent.nameplate) {
        agent.nameplate.sprite.removeFromParent();
        agent.nameplate.texture.dispose();
        const material = agent.nameplate.sprite.material;
        if (Array.isArray(material)) material.forEach((m) => m.dispose());
        else material.dispose();
      }
      agent.actor.dispose();
    }
    this.agents.length = 0;
    this.deerAgents.length = 0;
    this.wolfAgents.length = 0;
    this.deer.length = 0;
    this.wolves.length = 0;
    this.animals.length = 0;
    this.group.removeFromParent();
  }
}
