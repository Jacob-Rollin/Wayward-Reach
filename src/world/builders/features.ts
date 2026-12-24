import * as THREE from 'three';
import {
  ARCHWAYS,
  MAP_SEED,
  ROADS,
  WILDERNESS_CENTER,
  WILDERNESS_RADIUS,
  ZONES,
} from '../../game/config';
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
  const bannerMat = new THREE.MeshStandardMaterial({
    map: texture,
    roughness: 0.82,
    metalness: 0.0,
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

export function buildFireflies(this: WorldBuilderThis): THREE.Points {
  const rng = mulberry32(MAP_SEED ^ 0x1b873593);
  const perZone = 10;
  const count = ZONES.length * perZone;
  const positions = new Float32Array(count * 3);
  this.fireflyBase = new Float32Array(count * 3);
  let index = 0;
  for (const zone of ZONES) {
    for (let i = 0; i < perZone; i++) {
      const angle = rng() * TAU;
      const radius = 4 + rng() * (zone.radius - 7);
      const x = zone.x + Math.cos(angle) * radius;
      const z = zone.z + Math.sin(angle) * radius;
      const y = 0.8 + rng() * 2.8;
      positions[index * 3] = x;
      positions[index * 3 + 1] = y;
      positions[index * 3 + 2] = z;
      this.fireflyBase[index * 3] = x;
      this.fireflyBase[index * 3 + 1] = y;
      this.fireflyBase[index * 3 + 2] = z;
      index++;
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const material = new THREE.PointsMaterial({
    color: 0xffe28a,
    size: 0.17,
    sizeAttenuation: true,
    transparent: true,
    opacity: 0.85,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
    fog: false,
  });
  const points = new THREE.Points(geometry, material);
  points.name = 'Fireflies';
  this.root.add(points);
  return points;
}
