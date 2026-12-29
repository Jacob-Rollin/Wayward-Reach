import * as THREE from 'three';
import {
  ARCHWAYS,
  CAMPFIRE,
  FACTION_BUILDINGS,
  MAP_SEED,
  PLAZA_RADIUS,
  ROADS,
  SPAWN_POINTS,
  VILLAGE_BUILDINGS,
  VILLAGE_CENTER,
  WILDERNESS_CENTER,
  WILDERNESS_RADIUS,
  ZONES,
} from '../../game/config';
import { distanceToWater, getTerrainHeight } from '../terrain';
import { gameMaterial, shadowMesh } from '../../game/Character';
import { TAU } from '../../game/math';
import type { WorldBuilderThis } from './context';
import { mulberry32 } from './util';

export function makeWildernessBannerTexture(this: WorldBuilderThis): THREE.CanvasTexture {
  void this;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#7d1616';
    ctx.fillRect(0, 0, 512, 256);
    ctx.strokeStyle = '#ffcf6e';
    ctx.lineWidth = 10;
    ctx.strokeRect(10, 10, 492, 236);
    ctx.fillStyle = '#fff4dc';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 72px Georgia, serif';
    ctx.fillText('WILDERNESS', 256, 88);
    ctx.fillStyle = '#ffd36e';
    ctx.font = '900 54px Georgia, serif';
    ctx.fillText('PVP ENABLED', 256, 172);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

export function buildWildernessBorder(this: WorldBuilderThis): void {
  const cx = WILDERNESS_CENTER.x;
  const cz = WILDERNESS_CENTER.z;
  const ditchMat = gameMaterial(0x1c171a, { roughness: 1 });
  const warnMat = gameMaterial(0xff4b4b, { emissive: 0xd92f2f, emissiveIntensity: 1.5, roughness: 0.5 });
  const steps = 76;
  for (let i = 0; i < steps; i++) {
    const a = (i / steps) * TAU;
    const r = WILDERNESS_RADIUS + 0.4;
    const x = cx + Math.cos(a) * r;
    const z = cz + Math.sin(a) * r;
    if (this.distanceToAnyRoad(x, z) < 6.4) continue;
    const chunk = shadowMesh(this.root, new THREE.BoxGeometry(2.55, 0.34, 1.3), ditchMat, x, 0.14, z);
    chunk.rotation.y = -a - Math.PI / 2;
    if (i % 2 === 0) {
      const edge = shadowMesh(this.root, new THREE.DodecahedronGeometry(0.38, 0), this.shared.stoneMats[i % 3], x, 0.34, z);
      edge.scale.set(1.25, 0.82, 1.0);
      edge.rotation.y = a * 3;
    }
    if (i % 6 === 3) {
      shadowMesh(this.root, new THREE.CylinderGeometry(0.15, 0.22, 1.05, 5), this.shared.stoneMats[1], x, 0.62, z);
      const ember = shadowMesh(this.root, new THREE.OctahedronGeometry(0.2, 0), warnMat, x, 1.35, z);
      ember.scale.set(0.8, 1.25, 0.8);
    }
  }
  const texture = this.makeWildernessBannerTexture();
  const bannerMat = new THREE.MeshLambertMaterial({
    map: texture,
    side: THREE.DoubleSide,
    emissive: 0x330808,
    emissiveIntensity: 0.4,
  });
  for (const road of ROADS) {
    if (road.kind !== 'ash') continue;
    const samples = this.roadSamples[ROADS.indexOf(road)];
    let idx = -1;
    for (let i = 1; i < samples.length; i++) {
      if (Math.hypot(samples[i].x - cx, samples[i].z - cz) <= WILDERNESS_RADIUS + 1.5) {
        idx = i;
        break;
      }
    }
    if (idx < 1) continue;
    const entry = samples[idx];
    const prev = samples[idx - 1];
    const tx = entry.x - prev.x;
    const tz = entry.z - prev.z;
    const tl = Math.hypot(tx, tz) || 1;
    const px = -tz / tl;
    const pz = tx / tl;
    for (const side of [-1, 1]) {
      const sx = entry.x + px * side * 5.6;
      const sz = entry.z + pz * side * 5.6;
      const group = new THREE.Group();
      group.position.set(sx, 0, sz);
      group.rotation.y = Math.atan2(px, pz);
      this.root.add(group);
      for (const poleX of [-1.85, 1.85]) {
        shadowMesh(group, new THREE.CylinderGeometry(0.1, 0.14, 4.3, 6), this.shared.barkDark, poleX, 2.15, 0);
        shadowMesh(group, new THREE.DodecahedronGeometry(0.24, 0), this.shared.stoneMats[1], poleX, 0.16, 0).scale.set(1.2, 0.62, 1.2);
        const finial = shadowMesh(group, new THREE.ConeGeometry(0.16, 0.44, 4), warnMat, poleX, 4.48, 0);
        finial.rotation.z = 0;
      }
      shadowMesh(group, new THREE.BoxGeometry(4.1, 2.05, 0.14), this.shared.stoneMats[1], 0, 3.25, 0);
      const sign = shadowMesh(group, new THREE.PlaneGeometry(3.75, 1.86), bannerMat, 0, 3.25, 0.085);
      sign.name = 'WildernessBanner';
      sign.castShadow = false;
      const signBack = shadowMesh(group, new THREE.PlaneGeometry(3.75, 1.86), bannerMat, 0, 3.25, -0.085);
      signBack.rotation.y = Math.PI;
      signBack.castShadow = false;
      this.wildernessSigns.push(sign, signBack);
    }
    this.wildernessGates.push({ x: entry.x, z: entry.z, text: 'WILDERNESS - PVP ENABLED' });
  }
}

export function buildArchways(this: WorldBuilderThis): void {
  for (const arch of ARCHWAYS) {
    const group = new THREE.Group();
    group.name = 'StoneArchway';
    group.position.set(arch.x, 0, arch.z);
    group.rotation.y = arch.rotation;
    this.root.add(group);
    for (const side of [-1, 1]) {
      const px = side * arch.span * 0.5;
      shadowMesh(group, new THREE.BoxGeometry(1.7, 0.8, 1.8), this.shared.stoneMats[1], px, 0.4, 0);
      shadowMesh(group, new THREE.CylinderGeometry(0.72, 0.86, 3.6, 7), this.shared.stoneMats[0], px, 2.55, 0);
      shadowMesh(group, new THREE.BoxGeometry(1.4, 0.28, 1.5), this.shared.stoneMats[2], px, 1.65, 0);
      shadowMesh(group, new THREE.BoxGeometry(1.5, 0.5, 1.65), this.shared.stoneMats[1], px, 4.55, 0);
      shadowMesh(group, new THREE.BoxGeometry(0.55, 1.25, 1.68), this.shared.stoneMats[2], px, 2.95, 0);
      // Glowing carved runes down the inner face.
      shadowMesh(group, new THREE.BoxGeometry(0.12, 0.5, 0.08), this.shared.glowOrange, px - side * 0.74, 3.25, 0.82);
      shadowMesh(group, new THREE.OctahedronGeometry(0.16, 0), this.shared.glowOrange, px - side * 0.74, 2.55, 0.86).scale.set(0.8, 1.1, 0.4);
      shadowMesh(group, new THREE.BoxGeometry(0.12, 0.36, 0.08), this.shared.glowOrange, px - side * 0.74, 1.95, 0.82);
      // Crowning brazier.
      shadowMesh(group, new THREE.CylinderGeometry(0.24, 0.32, 0.26, 6), this.shared.stoneMats[1], px, 4.9, 0.38);
      const ember = shadowMesh(group, new THREE.ConeGeometry(0.2, 0.5, 5), this.shared.glowOrange, px, 5.32, 0.38);
      ember.renderOrder = 5;
      // World-space collider for the pillar.
      const wx = arch.x + px * Math.cos(arch.rotation);
      const wz = arch.z - px * Math.sin(arch.rotation);
      this.colliders.push({ x: wx, z: wz, radius: 0.92, tag: 'archway-pillar' });
    }
    // Heavy lintel and stepped capstones.
    shadowMesh(group, new THREE.BoxGeometry(arch.span + 2.0, 0.95, 1.5), this.shared.stoneMats[0], 0, 5.25, 0);
    shadowMesh(group, new THREE.BoxGeometry(arch.span + 1.3, 0.36, 1.62), this.shared.stoneMats[2], 0, 5.88, 0);
    shadowMesh(group, new THREE.BoxGeometry(2.4, 0.55, 1.7), this.shared.stoneMats[1], 0, 6.3, 0);
    const keystone = shadowMesh(group, new THREE.OctahedronGeometry(0.42, 0), this.shared.glowOrange, 0, 5.25, 0.8);
    keystone.scale.set(0.85, 1.15, 0.32);
    const keystoneBack = shadowMesh(group, new THREE.OctahedronGeometry(0.42, 0), this.shared.glowOrange, 0, 5.25, -0.8);
    keystoneBack.scale.set(0.85, 1.15, 0.32);
    for (const side of [-1, 1]) {
      const horn = shadowMesh(group, new THREE.ConeGeometry(0.16, 0.7, 4), this.shared.stoneMats[2], side * 1.15, 6.4, 0);
      horn.rotation.z = side * -0.35;
    }
    // Hanging tattered banner under the arch.
    const clothMat = gameMaterial(0x7a3328, { roughness: 0.95, side: THREE.DoubleSide });
    const banner = shadowMesh(group, new THREE.BoxGeometry(0.75, 1.15, 0.06), clothMat, 0, 4.2, 0.05);
    banner.rotation.z = 0.03;
    shadowMesh(group, new THREE.OctahedronGeometry(0.16, 0), this.shared.glowOrange, 0, 4.25, 0.11).scale.set(0.9, 1.1, 0.3);
  }
}

const AMBIENT_COUNT = 120;
const AMBIENT_RADIUS = 45;

/** True when (x,z) is inside any enterable/faction building footprint. */
function insideBuilding(x: number, z: number): boolean {
  for (const b of [...VILLAGE_BUILDINGS, ...FACTION_BUILDINGS]) {
    const dx = x - b.x;
    const dz = z - b.z;
    const cos = Math.cos(b.rotation);
    const sin = Math.sin(b.rotation);
    const lx = dx * cos - dz * sin;
    const lz = dx * sin + dz * cos;
    if (Math.abs(lx) <= (b.width ?? b.radius * 2) / 2 + 0.8 && Math.abs(lz) <= (b.depth ?? b.radius * 2) / 2 + 0.8) return true;
  }
  return false;
}

/** Soft radial glow sprite used by every ambient particle. */
function makeGlowSprite(): THREE.CanvasTexture | null {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.28, 'rgba(255,255,255,0.72)');
  g.addColorStop(0.62, 'rgba(255,255,255,0.18)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** Re-drops one particle at a legal world position near the camera. */
function respawnAmbientParticle(this: WorldBuilderThis, i: number, camX: number, camZ: number, zoneId: string, robotActive: boolean, campfireNear: boolean): void {
  const pos = this.fireflyPoints.geometry.getAttribute('position').array as Float32Array;
  const vel = this.fireflyVel as Float32Array;
  const life = this.fireflyLife as Float32Array;
  const maxLife = this.fireflyMaxLife as Float32Array;
  const kind = this.fireflyKind as Uint8Array;
  const rng = this.ambientRng as () => number;
  let x = 0;
  let y = -999;
  let z = 0;
  let vx = 0;
  let vz = 0;
  let vy = 0;
  let lifetime = 0.5;
  let particleKind = 0;

  if (robotActive) {
    particleKind = 3;
    x = camX + (rng() * 2 - 1) * 22;
    z = camZ + (rng() * 2 - 1) * 22;
    y = getTerrainHeight(x, z) + 0.9 + rng() * 2.2;
    vx = (rng() - 0.5) * 0.22;
    vz = (rng() - 0.5) * 0.22;
    vy = 0.06 + rng() * 0.08;
    lifetime = 5 + rng() * 7;
  } else if (zoneId === 'woods' || zoneId === 'fen') {
    particleKind = 1;
    for (let attempt = 0; attempt < 14; attempt++) {
      const a = rng() * TAU;
      const r = 4 + Math.sqrt(rng()) * (AMBIENT_RADIUS - 5);
      const cx = camX + Math.cos(a) * r;
      const cz = camZ + Math.sin(a) * r;
      if (Math.hypot(cx - VILLAGE_CENTER.x, cz - VILLAGE_CENTER.z) < PLAZA_RADIUS + 2.5) continue;
      if (insideBuilding(cx, cz)) continue;
      if (distanceToWater(cx, cz) < 0.15) continue;
      x = cx;
      z = cz;
      y = getTerrainHeight(cx, cz) + 0.6 + rng() * 1.8;
      vx = (rng() - 0.5) * 0.26;
      vz = (rng() - 0.5) * 0.26;
      vy = 0;
      lifetime = 7 + rng() * 9;
      break;
    }
  } else if (zoneId === 'summit') {
    particleKind = 2;
    const a = rng() * TAU;
    const r = 4 + Math.sqrt(rng()) * 24;
    x = camX + Math.cos(a) * r;
    z = camZ + Math.sin(a) * r;
    y = getTerrainHeight(x, z) + 0.35 + rng() * 1.2;
    vx = (rng() - 0.5) * 0.22;
    vz = (rng() - 0.5) * 0.22;
    vy = 0.45 + rng() * 0.45;
    lifetime = 2.4 + rng() * 3.4;
  } else if (campfireNear && i < 26) {
    particleKind = 2;
    x = CAMPFIRE.x + (rng() * 2 - 1) * 0.7;
    z = CAMPFIRE.z + (rng() * 2 - 1) * 0.7;
    y = getTerrainHeight(x, z) + 0.35 + rng() * 0.7;
    vx = (rng() - 0.5) * 0.12;
    vz = (rng() - 0.5) * 0.12;
    vy = 0.5 + rng() * 0.4;
    lifetime = 1.8 + rng() * 2.2;
  }
  pos[i * 3] = x;
  pos[i * 3 + 1] = y;
  pos[i * 3 + 2] = z;
  vel[i * 3] = vx;
  vel[i * 3 + 1] = vy;
  vel[i * 3 + 2] = vz;
  life[i] = lifetime;
  maxLife[i] = lifetime;
  kind[i] = particleKind;
}

export function buildFireflies(this: WorldBuilderThis): THREE.Points {
  const count = AMBIENT_COUNT;
  const positions = new Float32Array(count * 3);
  this.fireflyVel = new Float32Array(count * 3);
  this.fireflyLife = new Float32Array(count);
  this.fireflyMaxLife = new Float32Array(count);
  this.fireflyPhase = new Float32Array(count);
  this.fireflyKind = new Uint8Array(count);
  this.ambientRng = mulberry32(MAP_SEED ^ 0x1b873593);
  for (let i = 0; i < count; i++) {
    this.fireflyPhase[i] = this.ambientRng() * TAU;
    positions[i * 3 + 1] = -999;
    this.fireflyLife[i] = 0.05 + this.ambientRng() * 4;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const map = makeGlowSprite();
  const material = new THREE.PointsMaterial({
    color: 0xfde047,
    size: 0.42,
    sizeAttenuation: true,
    map,
    transparent: true,
    opacity: 0.82,
    depthWrite: false,
    alphaTest: 0.01,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
    fog: false,
  });
  const points = new THREE.Points(geometry, material);
  points.name = 'AmbientParticles';
  // Anchored permanently at the world origin; particles live in world space.
  points.position.set(0, 0, 0);
  points.frustumCulled = false;
  points.renderOrder = 4;
  this.root.add(points);
  // Assign before seeding so respawnAmbientParticle can read the position buffer.
  this.fireflyPoints = points;
  // Seed the first frame around the starter spawn.
  const spawn = SPAWN_POINTS[0];
  const nearZone = ZONES.reduce((best, zn) => {
    const d = (zn.x - spawn.x) ** 2 + (zn.z - spawn.z) ** 2;
    const bd = (best.x - spawn.x) ** 2 + (best.z - spawn.z) ** 2;
    return d < bd ? zn : best;
  }, ZONES[0]);
  for (let i = 0; i < count; i++) {
    respawnAmbientParticle.call(this, i, spawn.x, spawn.z, nearZone.id, false, Math.hypot(CAMPFIRE.x - spawn.x, CAMPFIRE.z - spawn.z) < 38);
    // Stagger initial expiry so only a few particles respawn per frame.
    this.fireflyLife[i] *= 0.25 + this.ambientRng() * 0.75;
  }
  return points;
}

/** World-space particle motion + per-particle lifetime respawn near the camera. */
export function updateAmbientParticles(this: WorldBuilderThis, dt: number, time: number, camX: number, camZ: number, underground: boolean, robotActive: boolean): void {
  const points = this.fireflyPoints as THREE.Points | undefined;
  if (!points) return;
  points.position.set(0, 0, 0);
  points.visible = !underground;
  if (underground) return;
  const posAttr = points.geometry.getAttribute('position') as THREE.BufferAttribute;
  const pos = posAttr.array as Float32Array;
  const vel = this.fireflyVel as Float32Array;
  const life = this.fireflyLife as Float32Array;
  const maxLife = this.fireflyMaxLife as Float32Array;
  const phase = this.fireflyPhase as Float32Array;
  const kind = this.fireflyKind as Uint8Array;
  const step = Math.min(dt, 0.1);
  let nearestZone = ZONES[0];
  let nearestSq = Infinity;
  for (const zone of ZONES) {
    const dsq = (zone.x - camX) ** 2 + (zone.z - camZ) ** 2;
    if (dsq < nearestSq) {
      nearestSq = dsq;
      nearestZone = zone;
    }
  }
  const campfireNear = Math.hypot(CAMPFIRE.x - camX, CAMPFIRE.z - camZ) < 38;
  const zoneId = robotActive ? 'robot' : nearestZone.id;
  const allowedKind = robotActive ? 3
    : zoneId === 'woods' || zoneId === 'fen' ? 1
      : zoneId === 'summit' ? 2
        : campfireNear ? 2 : 0;
  const counts = [0, 0, 0, 0];
  for (let i = 0; i < AMBIENT_COUNT; i++) {
    life[i] -= step;
    // Expire old-region particles immediately so none linger on the plaza or indoors.
    if (life[i] > 0 && (allowedKind === 0 || (kind[i] !== 0 && kind[i] !== allowedKind))) life[i] = 0;
    if (life[i] <= 0) {
      respawnAmbientParticle.call(this, i, camX, camZ, zoneId, robotActive, campfireNear);
    }
    if (life[i] > 0 && pos[i * 3 + 1] > -500) {
      pos[i * 3] += vel[i * 3] * step;
      pos[i * 3 + 1] += (Math.sin(time + phase[i]) * 0.35 + vel[i * 3 + 1]) * step;
      pos[i * 3 + 2] += vel[i * 3 + 2] * step;
      counts[kind[i]] += 1;
    }
  }
  posAttr.needsUpdate = true;
  const activeKind = counts[3] >= counts[2] && counts[3] >= counts[1] ? 3 : counts[2] >= counts[1] ? 2 : 1;
  const activeCount = counts[allowedKind] ?? 0;
  const mat = points.material as THREE.PointsMaterial;
  mat.color.setHex(activeKind === 3 ? 0x5be8ff : activeKind === 2 ? 0xff9a4a : 0xfde047);
  mat.opacity = activeCount > 0 ? 0.82 : 0;
}
