// The Iron Lattice: live 280 x 280 Robot World at x = 5000..5280, z = 5000..5280.
// One static group, hidden unless the hero travels through the Rift Gate.

import * as THREE from 'three';
import {
  COOLANT_BRIDGES,
  COOLANT_RIVER_HALF_WIDTH,
  COOLANT_RIVER_SAMPLES,
  ROBOT_BOUNDS,
  ROBOT_CENTER,
  ROBOT_HALF,
  ROBOT_HUB,
  ROBOT_LAYOUT,
  ROBOT_ROADS,
  ROBOT_ZONES,
  type RobotPoint,
} from './robotLayout';
import { composePaintedGeometry, paintedPropMaterial } from '../world/propKit';
import { assetPropGeometry, type AssetPropFamily } from '../world/builders/assetPropKit';
import { pbrStandardMaterial } from '../world/pbrTextures';

export interface RobotCollider {
  x: number;
  z: number;
  x2?: number;
  z2?: number;
  radius: number;
  tag: string;
}

export interface RobotScene {
  group: THREE.Group;
  colliders: RobotCollider[];
  glowMats: THREE.MeshLambertMaterial[];
}

function makeGroundTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.fillStyle = '#1c232b';
  ctx.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      const px = x * 64;
      const py = y * 64;
      ctx.fillStyle = (x + y) % 2 === 0 ? '#222b35' : '#1f2831';
      ctx.fillRect(px + 1, py + 1, 62, 62);
      ctx.strokeStyle = 'rgba(108, 150, 170, 0.16)';
      ctx.lineWidth = 1;
      ctx.strokeRect(px + 1.5, py + 1.5, 61, 61);
      ctx.fillStyle = 'rgba(120, 190, 210, 0.22)';
      for (const [rx, ry] of [[7, 7], [57, 7], [7, 57], [57, 57]] as const) {
        ctx.fillRect(px + rx - 1.5, py + ry - 1.5, 3, 3);
      }
    }
  }
  ctx.strokeStyle = 'rgba(96, 220, 240, 0.22)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 10; i++) {
    const y = 24 + i * 50;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(150 + (i % 3) * 90, y);
    ctx.lineTo(170 + (i % 3) * 90, y + 18);
    ctx.lineTo(512, y + 18);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(255, 150, 80, 0.16)';
  for (let i = 0; i < 7; i++) {
    const x = 40 + i * 68;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 140 + (i % 2) * 120);
    ctx.lineTo(x + 16, 158 + (i % 2) * 120);
    ctx.lineTo(x + 16, 512);
    ctx.stroke();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(5, 5);
  texture.anisotropy = 2;
  return texture;
}

function polylineDistance(x: number, z: number, points: RobotPoint[]): number {
  let best = Infinity;
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i];
    const b = points[i + 1];
    const vx = b.x - a.x;
    const vz = b.z - a.z;
    const l2 = vx * vx + vz * vz || 1;
    const t = Math.max(0, Math.min(1, ((x - a.x) * vx + (z - a.z) * vz) / l2));
    best = Math.min(best, Math.hypot(x - (a.x + vx * t), z - (a.z + vz * t)));
  }
  return best;
}

export function createRobotWorldScene(): RobotScene {
  const group = new THREE.Group();
  group.name = 'RobotWorld';
  const colliders: RobotCollider[] = [];
  const glowMats: THREE.MeshLambertMaterial[] = [];
  const dummy = new THREE.Object3D();

  const mat = (color: number, emissive = 0x000000, emissiveIntensity = 1): THREE.MeshLambertMaterial =>
    new THREE.MeshLambertMaterial({ color, emissive, emissiveIntensity });
  const glow = (color: number, intensity = 1.4): THREE.MeshLambertMaterial => {
    const material = mat(color, color, intensity);
    glowMats.push(material);
    return material;
  };

  // The Iron Lattice metal structures share the 1K brushed-metal PBR set.
  const steel = pbrStandardMaterial({ color: 'metal040Color', normal: 'metal040Normal', rough: 'metal040Rough', repeatX: 1.2, repeatY: 1.2, tint: 0x56636f, metalness: 0.72, roughness: 0.46 });
  const steelDark = pbrStandardMaterial({ color: 'metal055dColor', normal: 'metal055dNormal', rough: 'metal055dRough', repeatX: 1.2, repeatY: 1.2, tint: 0x39434f, metalness: 0.72, roughness: 0.48 });
  const steelLight = pbrStandardMaterial({ color: 'metal043Color', normal: 'metal043Normal', rough: 'metal043Rough', repeatX: 1.2, repeatY: 1.2, tint: 0x76838f, metalness: 0.72, roughness: 0.44 });
  const onyx = pbrStandardMaterial({ color: 'onyx012Color', normal: 'onyx012Normal', rough: 'onyx012Rough', repeatX: 1.2, repeatY: 1.2, tint: 0x40394f, metalness: 0.36, roughness: 0.38 });
  const onyx008 = pbrStandardMaterial({ color: 'onyx008Color', normal: 'onyx008Normal', rough: 'onyx008Rough', repeatX: 1.2, repeatY: 1.2, tint: 0x373247, metalness: 0.34, roughness: 0.4 });
  const rust = mat(0x7a4a33);
  const brass = mat(0xa8834a);
  const rock = mat(0x4c535c);
  const cyan = glow(0x62e6ff, 1.7);
  const orange = glow(0xff9a4a, 1.6);
  const violet = glow(0xb48cff, 1.5);
  const purple = glow(0xa66bff, 2.0);
  const red = glow(0xff5a4a, 1.6);
  const green = glow(0x62e6a0, 1.4);

  const add = (
    parent: THREE.Object3D,
    geometry: THREE.BufferGeometry,
    material: THREE.Material,
    x: number,
    y: number,
    z: number,
    rx = 0,
    ry = 0,
    rz = 0,
  ): THREE.Mesh => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.rotation.set(rx, ry, rz);
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();
    parent.add(mesh);
    return mesh;
  };

  const instanced = (
    geometry: THREE.BufferGeometry,
    material: THREE.Material,
    transforms: Array<{ x: number; y: number; z: number; rx?: number; ry?: number; rz?: number; sx?: number; sy?: number; sz?: number }>,
    name: string,
  ): THREE.InstancedMesh => {
    const mesh = new THREE.InstancedMesh(geometry, material, Math.max(1, transforms.length));
    mesh.name = name;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    for (let i = 0; i < transforms.length; i++) {
      const t = transforms[i];
      dummy.position.set(t.x, t.y, t.z);
      dummy.rotation.set(t.rx ?? 0, t.ry ?? 0, t.rz ?? 0);
      dummy.scale.set(t.sx ?? 1, t.sy ?? 1, t.sz ?? 1);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.count = transforms.length;
    mesh.instanceMatrix.needsUpdate = true;
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();
    group.add(mesh);
    return mesh;
  };

  const ribbon = (points: RobotPoint[], halfWidth: number, y: number, material: THREE.Material, name: string): THREE.Mesh => {
    const positions: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];
    let run = 0;
    for (let i = 0; i < points.length; i++) {
      const prev = points[Math.max(0, i - 1)];
      const next = points[Math.min(points.length - 1, i + 1)];
      const tx = next.x - prev.x;
      const tz = next.z - prev.z;
      const len = Math.hypot(tx, tz) || 1;
      const nx = -tz / len;
      const nz = tx / len;
      if (i > 0) run += Math.hypot(points[i].x - points[i - 1].x, points[i].z - points[i - 1].z);
      positions.push(points[i].x + nx * halfWidth, y, points[i].z + nz * halfWidth);
      positions.push(points[i].x - nx * halfWidth, y, points[i].z - nz * halfWidth);
      uvs.push(0, run / 4, 1, run / 4);
      if (i > 0) {
        const a = (i - 1) * 2;
        indices.push(a, a + 1, a + 2, a + 2, a + 1, a + 3);
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    const sideMat = material.clone();
    (sideMat as THREE.MeshLambertMaterial).side = THREE.DoubleSide;
    const mesh = new THREE.Mesh(geometry, sideMat);
    mesh.name = name;
    mesh.receiveShadow = true;
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();
    group.add(mesh);
    return mesh;
  };

  const cx = ROBOT_CENTER.x;
  const cz = ROBOT_CENTER.z;

  // ── Ground plane and perimeter rim ─────────────────────────────────────────
  const groundTex = makeGroundTexture();
  const groundMat = groundTex ? new THREE.MeshLambertMaterial({ map: groundTex }) : mat(0x26303a);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(ROBOT_HALF * 2, ROBOT_HALF * 2), groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(cx, 0.01, cz);
  ground.receiveShadow = true;
  ground.matrixAutoUpdate = false;
  ground.updateMatrix();
  group.add(ground);

  const wallLen = ROBOT_HALF * 2 + 4;
  const rim = new THREE.BoxGeometry(wallLen, 3.4, 2.2);
  add(group, rim, steelDark, cx, 1.7, ROBOT_BOUNDS.minZ - 1);
  add(group, rim, steelDark, cx, 1.7, ROBOT_BOUNDS.maxZ + 1);
  const rimSide = new THREE.BoxGeometry(2.2, 3.4, wallLen);
  add(group, rimSide, steelDark, ROBOT_BOUNDS.minX - 1, 1.7, cz);
  add(group, rimSide, steelDark, ROBOT_BOUNDS.maxX + 1, 1.7, cz);
  const strip = new THREE.BoxGeometry(wallLen - 6, 0.24, 0.12);
  add(group, strip, cyan, cx, 2.5, ROBOT_BOUNDS.minZ + 0.15);
  add(group, strip, orange, cx, 2.5, ROBOT_BOUNDS.maxZ - 0.15);
  const stripSide = new THREE.BoxGeometry(0.12, 0.24, wallLen - 6);
  add(group, stripSide, cyan, ROBOT_BOUNDS.minX + 0.15, 2.5, cz);
  add(group, stripSide, orange, ROBOT_BOUNDS.maxX - 0.15, 2.5, cz);

  const rimPosts: Array<{ x: number; y: number; z: number }> = [];
  for (let i = 0; i <= 28; i++) {
    const t = i / 28;
    rimPosts.push({ x: ROBOT_BOUNDS.minX + t * 280, y: 2.1, z: ROBOT_BOUNDS.minZ + 0.6 });
    rimPosts.push({ x: ROBOT_BOUNDS.minX + t * 280, y: 2.1, z: ROBOT_BOUNDS.maxZ - 0.6 });
    rimPosts.push({ x: ROBOT_BOUNDS.minX + 0.6, y: 2.1, z: ROBOT_BOUNDS.minZ + t * 280 });
    rimPosts.push({ x: ROBOT_BOUNDS.maxX - 0.6, y: 2.1, z: ROBOT_BOUNDS.minZ + t * 280 });
  }
  instanced(new THREE.BoxGeometry(0.55, 3.6, 0.55), steelLight, rimPosts, 'RobotRimInstances');

  // ── Deep glowing plasma/cloud abyss, towering outer walls and cyber-spires ──
  const plasmaTex = (() => {
    if (typeof document === 'undefined') return null;
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.fillStyle = '#080a1c';
    ctx.fillRect(0, 0, 256, 256);
    const blobs: Array<[number, number, number, string]> = [
      [48, 62, 58, 'rgba(96, 62, 226, 0.55)'],
      [170, 48, 52, 'rgba(44, 122, 196, 0.48)'],
      [118, 150, 68, 'rgba(142, 74, 236, 0.44)'],
      [214, 186, 54, 'rgba(62, 190, 214, 0.34)'],
      [28, 198, 50, 'rgba(84, 52, 180, 0.42)'],
    ];
    for (const [x, y, r, color] of blobs) {
      const grad = ctx.createRadialGradient(x, y, 4, x, y, r);
      grad.addColorStop(0, color);
      grad.addColorStop(1, 'rgba(8, 10, 28, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
    ctx.strokeStyle = 'rgba(126, 236, 255, 0.2)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 6; i++) {
      const y = 26 + i * 42;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(70, y - 18, 150, y + 22, 256, y - 6);
      ctx.stroke();
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(7, 7);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  })();
  const abyssMat = new THREE.MeshBasicMaterial({
    color: plasmaTex ? 0xffffff : 0x161438,
    map: plasmaTex,
  });
  const abyss = add(group, new THREE.PlaneGeometry(1600, 1600), abyssMat, cx, -9.5, cz, -Math.PI / 2, 0, 0);
  abyss.name = 'RobotPlasmaAbyss';
  abyss.receiveShadow = false;
  abyss.renderOrder = -5;
  const plasmaGlowMat = new THREE.MeshBasicMaterial({
    color: 0x6c58ff,
    transparent: true,
    opacity: 0.34,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fog: false,
  });
  const plasmaCyanMat = new THREE.MeshBasicMaterial({
    color: 0x48d8ff,
    transparent: true,
    opacity: 0.24,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fog: false,
  });
  for (const [ringR, ringMat] of [[188, plasmaGlowMat], [245, plasmaCyanMat]] as const) {
    const ring = add(group, new THREE.TorusGeometry(ringR, 3.4, 5, 56), ringMat, cx, -8.6, cz, Math.PI / 2, 0, 0);
    ring.name = 'RobotPlasmaRing';
    ring.castShadow = false;
    ring.receiveShadow = false;
  }

  // Towering stepped industrial perimeter wall panels with conduit strips.
  const outerWalls: Array<{ x: number; y: number; z: number; sy: number; sx: number; sz: number }> = [];
  const cyanStrips: Array<{ x: number; y: number; z: number; sx: number; sy: number; sz: number }> = [];
  const orangeStrips: Array<{ x: number; y: number; z: number; sx: number; sy: number; sz: number }> = [];
  const panelCount = 34;
  const wallSpan = ROBOT_HALF * 2 + 12;
  for (let i = 0; i < panelCount; i++) {
    const t = (i + 0.5) / panelCount;
    const along = -wallSpan / 2 + t * wallSpan;
    const top = 10.5 + ((i * 7) % 5) * 1.35;
    const panelH = top + 6;
    const centerY = (top - 6) / 2;
    for (const side of [-1, 1]) {
      outerWalls.push({ x: cx + along, y: centerY, z: cz + side * (ROBOT_HALF + 5.5), sy: panelH, sx: 8.5, sz: 3.4 });
      outerWalls.push({ x: cx + side * (ROBOT_HALF + 5.5), y: centerY, z: cz + along, sy: panelH, sx: 3.4, sz: 8.5 });
      const stripY = 6.2 + ((i * 3) % 4) * 1.1;
      const stripTarget = side < 0 ? cyanStrips : orangeStrips;
      stripTarget.push({ x: cx + along, y: stripY, z: cz + side * (ROBOT_HALF + 3.75), sx: 6.6, sy: 0.38, sz: 0.18 });
      stripTarget.push({ x: cx + side * (ROBOT_HALF + 3.75), y: stripY, z: cz + along, sx: 0.18, sy: 0.38, sz: 6.6 });
    }
  }
  instanced(new THREE.BoxGeometry(1, 1, 1), steelDark, outerWalls, 'RobotOuterWalls');
  instanced(new THREE.BoxGeometry(1, 1, 1), cyan, cyanStrips, 'RobotOuterWallCyanStrips');
  instanced(new THREE.BoxGeometry(1, 1, 1), orange, orangeStrips, 'RobotOuterWallOrangeStrips');

  // Distant cyber-spires beyond the walls, with glowing antenna caps.
  const spireBodies: Array<{ x: number; y: number; z: number; sx: number; sy: number; sz: number; ry?: number }> = [];
  const spireCapsCyan: Array<{ x: number; y: number; z: number; sx: number; sy: number; sz: number }> = [];
  const spireCapsViolet: Array<{ x: number; y: number; z: number; sx: number; sy: number; sz: number }> = [];
  for (let i = 0; i < 52; i++) {
    const a = (i / 52) * Math.PI * 2 + ((i * 37) % 11) * 0.014;
    const radius = 178 + ((i * 23) % 7) * 12;
    const x = cx + Math.cos(a) * radius;
    const z = cz + Math.sin(a) * radius;
    const width = 4.2 + (i % 4) * 1.9;
    const top = 34 + ((i * 19) % 61);
    const bodyH = top + 9;
    spireBodies.push({ x, y: -9 + bodyH / 2, z, sx: width, sy: bodyH, sz: width * (0.8 + (i % 3) * 0.12), ry: a * 0.4 });
    // Stepped crown and antenna mast on taller spires.
    spireBodies.push({ x, y: top + 3.2, z, sx: width * 0.62, sy: 6.4, sz: width * 0.62 });
    const cap = { x, y: top + 8.6, z, sx: width * 0.34, sy: 3.2, sz: width * 0.34 };
    if (i % 3 === 0) spireCapsCyan.push(cap);
    else if (i % 3 === 1) spireCapsViolet.push(cap);
    else spireCapsCyan.push({ ...cap, y: top + 2.6, sy: 0.6, sx: width * 0.9, sz: width * 0.9 });
  }
  instanced(new THREE.BoxGeometry(1, 1, 1), steelDark, spireBodies, 'RobotOuterSpires');
  instanced(new THREE.OctahedronGeometry(1, 0), cyan, spireCapsCyan, 'RobotSpireBeaconCyan');
  instanced(new THREE.OctahedronGeometry(1, 0), violet, spireCapsViolet, 'RobotSpireBeaconViolet');

  // ── Biome ground tints and plateau / fortress terraces ─────────────────────
  const flatDisc = (x: number, z: number, rx: number, rz: number, y: number, material: THREE.Material, name: string): THREE.Mesh => {
    const mesh = new THREE.Mesh(new THREE.CircleGeometry(1, 48), material);
    mesh.name = name;
    mesh.rotation.x = -Math.PI / 2;
    mesh.scale.set(rx, rz, 1);
    mesh.position.set(x, y, z);
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();
    group.add(mesh);
    return mesh;
  };
  const zoneTint = (color: number, opacity: number): THREE.MeshBasicMaterial =>
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
  for (const zone of ROBOT_ZONES) {
    const colors: Record<string, number> = { silicon: 0x59646f, rust: 0x6a4634, aether: 0x3d3a6b, citadel: 0x5c2f32 };
    flatDisc(zone.x, zone.z, zone.rx, zone.rz, 0.022, zoneTint(colors[zone.id], 0.42), `RobotZone-${zone.id}`);
  }

  // Steel roads.
  for (const road of ROBOT_ROADS) {
    const pts: RobotPoint[] = [];
    for (let i = 0; i < road.points.length - 1; i++) {
      const a = road.points[i];
      const b = road.points[i + 1];
      const steps = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 2.5));
      for (let s = 0; s < steps; s++) pts.push({ x: a.x + ((b.x - a.x) * s) / steps, z: a.z + ((b.z - a.z) * s) / steps });
    }
    pts.push(road.points[road.points.length - 1]);
    ribbon(pts, road.width / 2, 0.03, steelDark, `RobotRoad-${road.id}`);
  }

  // ── Scrapyard Sanctuary circular plaza (5235, 5235, r 22) ──────────────────
  const hub = ROBOT_HUB;
  const plaza = add(group, new THREE.CylinderGeometry(hub.radius + 0.35, hub.radius + 0.7, 0.16, 56), steel, hub.x, 0.07, hub.z);
  plaza.receiveShadow = true;
  add(group, new THREE.CylinderGeometry(hub.radius - 2.2, hub.radius - 2.2, 0.05, 48), steelLight, hub.x, 0.16, hub.z);
  for (const [radius, material, tube] of [
    [hub.radius, cyan, 0.13],
    [hub.radius - 3.1, purple, 0.09],
    [8.5, steelDark, 0.12],
  ] as const) {
    const ring = add(group, new THREE.TorusGeometry(radius, tube, 6, 64), material, hub.x, 0.19, hub.z, Math.PI / 2, 0, 0);
    ring.castShadow = false;
  }
  // Spawn pad.
  add(group, new THREE.CylinderGeometry(3.1, 3.3, 0.1, 24), steelLight, ROBOT_LAYOUT.spawn.x, 0.2, ROBOT_LAYOUT.spawn.z);
  add(group, new THREE.TorusGeometry(2.8, 0.1, 6, 30), cyan, ROBOT_LAYOUT.spawn.x, 0.26, ROBOT_LAYOUT.spawn.z, Math.PI / 2, 0, 0);

  // Hub bollards (skip the north and west exits).
  const bollards: Array<{ x: number; y: number; z: number }> = [];
  const lampCaps: Array<{ x: number; y: number; z: number }> = [];
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    const bx = hub.x + Math.cos(a) * (hub.radius - 1.0);
    const bz = hub.z + Math.sin(a) * (hub.radius - 1.0);
    if (Math.abs(bx - 5214) < 4 && Math.abs(bz - 5235) < 5) continue;
    if (Math.abs(bx - 5235) < 4 && Math.abs(bz - 5214) < 5) continue;
    bollards.push({ x: bx, y: 0.65, z: bz });
    lampCaps.push({ x: bx, y: 1.32, z: bz });
  }
  instanced(new THREE.CylinderGeometry(0.18, 0.24, 1.1, 6), steelLight, bollards, 'RobotHubBollards');
  instanced(new THREE.OctahedronGeometry(0.22, 0), cyan, lampCaps, 'RobotHubLampCaps');

  // Purple Dimensional Rift Gate (return portal).
  {
    const p = ROBOT_LAYOUT.returnPortal;
    const portal = new THREE.Group();
    portal.position.set(p.x, 0, p.z);
    add(portal, new THREE.CylinderGeometry(2.4, 2.8, 0.3, 16), onyx, 0, 0.25, 0);
    add(portal, new THREE.TorusGeometry(2.05, 0.26, 8, 28), purple, 0, 2.55, 0);
    add(portal, new THREE.TorusGeometry(1.72, 0.1, 6, 24), violet, 0, 2.55, 0);
    const core = add(portal, new THREE.CylinderGeometry(1.7, 1.7, 0.14, 26), glow(0xc9a6ff, 2.2), 0, 2.55, 0, Math.PI / 2, 0, 0);
    core.name = 'RobotReturnPortalCore';
    add(portal, new THREE.BoxGeometry(0.72, 1.1, 0.72), onyx, -2.35, 0.75, 0);
    add(portal, new THREE.BoxGeometry(0.72, 1.1, 0.72), onyx, 2.35, 0.75, 0);
    add(portal, new THREE.BoxGeometry(0.42, 0.42, 0.42), cyan, -2.35, 1.48, 0);
    add(portal, new THREE.BoxGeometry(0.42, 0.42, 0.42), cyan, 2.35, 1.48, 0);
    portal.matrixAutoUpdate = false;
    portal.updateMatrix();
    group.add(portal);
    colliders.push({ x: p.x - 2.35, z: p.z, radius: 0.55, tag: 'robot-portal' });
    colliders.push({ x: p.x + 2.35, z: p.z, radius: 0.55, tag: 'robot-portal' });
  }

  // Cyber-Forge: furnace + anvil.
  {
    const f = ROBOT_LAYOUT.cyberForge;
    const forge = new THREE.Group();
    forge.position.set(f.x, 0, f.z);
    // Furnace.
    add(forge, new THREE.BoxGeometry(2.6, 2.6, 2.4), steelDark, -1.6, 1.3, -0.4);
    add(forge, new THREE.CylinderGeometry(0.5, 0.7, 1.6, 8), rust, -1.6, 3.35, -0.4);
    add(forge, new THREE.BoxGeometry(1.25, 0.85, 0.18), glow(0xff8a3a, 2.0), -1.6, 1.2, 0.84);
    add(forge, new THREE.BoxGeometry(2.9, 0.25, 2.7), steelLight, -1.6, 0.2, -0.4);
    add(forge, new THREE.BoxGeometry(0.4, 1.7, 0.4), steel, -0.2, 0.95, -0.4);
    // Anvil.
    add(forge, new THREE.BoxGeometry(1.0, 0.72, 0.7), steelDark, 1.9, 0.52, 1.0);
    add(forge, new THREE.BoxGeometry(1.5, 0.34, 0.8), steelLight, 1.9, 1.08, 1.0);
    add(forge, new THREE.ConeGeometry(0.32, 0.75, 5), steelLight, 2.72, 1.08, 1.0, 0, 0, -Math.PI / 2);
    add(forge, new THREE.BoxGeometry(0.42, 0.4, 0.42), orange, 1.3, 1.42, 1.0);
    forge.matrixAutoUpdate = false;
    forge.updateMatrix();
    group.add(forge);
    colliders.push({ x: f.x - 1.6, z: f.z - 0.4, radius: 1.5, tag: 'robot-forge' });
    colliders.push({ x: f.x + 1.9, z: f.z + 1.0, radius: 0.9, tag: 'robot-forge' });
  }

  // Bank Terminal.
  {
    const b = ROBOT_LAYOUT.bank;
    const bank = new THREE.Group();
    bank.position.set(b.x, 0, b.z);
    add(bank, new THREE.BoxGeometry(2.3, 0.28, 1.5), steelDark, 0, 0.14, 0);
    add(bank, new THREE.BoxGeometry(2.0, 2.1, 0.8), steel, 0, 1.3, -0.1);
    add(bank, new THREE.BoxGeometry(1.4, 1.05, 0.12), glow(0x7df3ff, 1.7), 0, 1.55, 0.34);
    add(bank, new THREE.BoxGeometry(0.42, 0.42, 0.42), cyan, -0.75, 2.55, -0.1);
    add(bank, new THREE.BoxGeometry(0.42, 0.42, 0.42), cyan, 0.75, 2.55, -0.1);
    bank.matrixAutoUpdate = false;
    bank.updateMatrix();
    group.add(bank);
    colliders.push({ x: b.x, z: b.z - 0.1, radius: 1.1, tag: 'robot-bank' });
  }

  // Unit K-9 (Tech Vendor) robot stall.
  {
    const v = ROBOT_LAYOUT.unitK9;
    const stall = new THREE.Group();
    stall.position.set(v.x, 0, v.z);
    add(stall, new THREE.BoxGeometry(2.8, 0.85, 1.3), brass, 0, 0.55, 0.1);
    add(stall, new THREE.BoxGeometry(3.1, 0.18, 1.6), steelDark, 0, 2.55, 0.1);
    for (const sx of [-1.35, 1.35]) {
      add(stall, new THREE.BoxGeometry(0.16, 2.6, 0.16), steelLight, sx, 1.45, -0.55);
      add(stall, new THREE.BoxGeometry(0.16, 0.45, 1.5), steelLight, sx, 2.35, 0.2);
    }
    // Unit K-9's real Quaternius CyberHound rig and cyan visor are spawned
    // dynamically by World.buildRobotWorld() behind this counter.
    add(stall, new THREE.BoxGeometry(0.85, 0.75, 0.14), green, -0.85, 1.55, 0.76);
    stall.matrixAutoUpdate = false;
    stall.updateMatrix();
    group.add(stall);
    colliders.push({ x: v.x, z: v.z + 0.1, radius: 1.35, tag: 'robot-vendor' });
  }

  // Bounty Board.
  {
    const b = ROBOT_LAYOUT.bountyBoard;
    const board = new THREE.Group();
    board.position.set(b.x, 0, b.z);
    for (const sx of [-1.15, 1.15]) add(board, new THREE.BoxGeometry(0.22, 2.55, 0.22), steelDark, sx, 1.25, 0);
    add(board, new THREE.BoxGeometry(2.8, 1.5, 0.16), mat(0x5b3a24), 0, 1.75, 0);
    add(board, new THREE.BoxGeometry(2.9, 0.2, 0.3), brass, 0, 2.58, 0);
    add(board, new THREE.BoxGeometry(1.2, 0.72, 0.06), glow(0xffd58a, 0.9), -0.5, 1.82, 0.12);
    add(board, new THREE.BoxGeometry(0.72, 0.85, 0.06), cyan, 0.72, 1.75, 0.12);
    board.matrixAutoUpdate = false;
    board.updateMatrix();
    group.add(board);
    colliders.push({ x: b.x, z: b.z, radius: 1.15, tag: 'robot-bounty' });
  }

  // Trial Obelisk (5-Floor Co-Op Aether Gauntlet).
  {
    const o = ROBOT_LAYOUT.trialObelisk;
    const obelisk = new THREE.Group();
    obelisk.position.set(o.x, 0, o.z);
    add(obelisk, new THREE.CylinderGeometry(1.5, 1.8, 0.35, 8), onyx008, 0, 0.18, 0);
    add(obelisk, new THREE.CylinderGeometry(0.5, 0.78, 3.4, 4), onyx008, 0, 1.9, 0, 0, Math.PI / 4, 0);
    add(obelisk, new THREE.OctahedronGeometry(0.5, 0), glow(0xb89bff, 2.1), 0, 4.0, 0);
    add(obelisk, new THREE.TorusGeometry(0.95, 0.08, 6, 22), cyan, 0, 3.35, 0, Math.PI / 2, 0, 0);
    obelisk.matrixAutoUpdate = false;
    obelisk.updateMatrix();
    group.add(obelisk);
    colliders.push({ x: o.x, z: o.z, radius: 1.0, tag: 'robot-obelisk' });
  }

  // ── Coolant River ribbon, colliders and two steel bridges ──────────────────
  const river = COOLANT_RIVER_SAMPLES;
  ribbon(river, COOLANT_RIVER_HALF_WIDTH + 1.2, 0.026, mat(0x143a44, 0x08222a, 0.7), 'RobotCoolantBanks');
  const riverWaterMat = glow(0x39d8ff, 2.0);
  riverWaterMat.transparent = true;
  riverWaterMat.opacity = 0.94;
  ribbon(river, COOLANT_RIVER_HALF_WIDTH, 0.04, riverWaterMat, 'RobotCoolantRiver');
  const riverGlintMat = glow(0xc8fbff, 2.4);
  riverGlintMat.transparent = true;
  riverGlintMat.opacity = 0.7;
  ribbon(river, COOLANT_RIVER_HALF_WIDTH * 0.34, 0.05, riverGlintMat, 'RobotCoolantGlint');

  for (let i = 0; i < river.length; i += 2) {
    const p = river[i];
    let skip = false;
    for (const bridge of COOLANT_BRIDGES) {
      if (Math.hypot(p.x - bridge.x, p.z - bridge.z) < bridge.length / 2 - 1.2) skip = true;
    }
    if (!skip) colliders.push({ x: p.x, z: p.z, radius: COOLANT_RIVER_HALF_WIDTH + 0.55, tag: 'robot-coolant' });
  }

  for (const bridge of COOLANT_BRIDGES) {
    const g = new THREE.Group();
    g.name = `RobotBridge-${bridge.id}`;
    g.position.set(bridge.x, 0, bridge.z);
    g.rotation.y = bridge.angle;
    g.matrixAutoUpdate = false;
    g.updateMatrix();
    group.add(g);
    const halfLen = bridge.length / 2;
    const halfW = bridge.width / 2;
    // Deck and approach plates.
    add(g, new THREE.BoxGeometry(bridge.width, 0.22, bridge.length), steelDark, 0, 0.17, 0);
    add(g, new THREE.BoxGeometry(bridge.width - 0.7, 0.04, bridge.length - 0.3), steelLight, 0, 0.30, 0);
    for (const end of [-1, 1]) {
      add(g, new THREE.BoxGeometry(bridge.width + 0.5, 0.16, 1.4), steel, 0, 0.09, end * (halfLen + 0.55));
      add(g, new THREE.BoxGeometry(bridge.width + 0.5, 0.05, 1.4), cyan, 0, 0.18, end * (halfLen + 0.55));
    }
    // Tread strips (instanced).
    const treads: Array<{ x: number; y: number; z: number }> = [];
    for (let i = 0; i < 10; i++) {
      treads.push({ x: 0, y: 0.33, z: -halfLen + 0.8 + (i / 9) * (bridge.length - 1.6) });
    }
    // Railings: top, mid rails and posts on both sides.
    for (const side of [-1, 1]) {
      add(g, new THREE.BoxGeometry(0.18, 0.16, bridge.length), steelLight, side * (halfW - 0.12), 1.18, 0);
      add(g, new THREE.BoxGeometry(0.12, 0.12, bridge.length), steelLight, side * (halfW - 0.12), 0.72, 0);
      const postGeo = new THREE.BoxGeometry(0.2, 1.12, 0.2);
      const postList: Array<{ x: number; y: number; z: number }> = [];
      for (let i = 0; i <= 7; i++) {
        postList.push({ x: side * (halfW - 0.12), y: 0.74, z: -halfLen + (i / 7) * bridge.length });
      }
      const posts = new THREE.InstancedMesh(postGeo, steel, postList.length);
      posts.name = `RobotBridgePosts-${bridge.id}-${side}`;
      postList.forEach((t, idx) => {
        dummy.position.set(t.x, t.y, t.z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        posts.setMatrixAt(idx, dummy.matrix);
      });
      posts.instanceMatrix.needsUpdate = true;
      posts.matrixAutoUpdate = false;
      posts.updateMatrix();
      g.add(posts);
      // End lamp beacons.
      for (const end of [-1, 1]) {
        add(g, new THREE.BoxGeometry(0.36, 0.36, 0.36), cyan, side * (halfW - 0.12), 1.42, end * (halfLen - 0.15));
      }
      // Solid rail capsule collider along each side.
      const dirX = Math.sin(bridge.angle);
      const dirZ = Math.cos(bridge.angle);
      const normX = Math.cos(bridge.angle);
      const normZ = -Math.sin(bridge.angle);
      const ox = bridge.x + normX * side * (halfW - 0.05);
      const oz = bridge.z + normZ * side * (halfW - 0.05);
      colliders.push({
        x: ox - dirX * halfLen,
        z: oz - dirZ * halfLen,
        x2: ox + dirX * halfLen,
        z2: oz + dirZ * halfLen,
        radius: 0.22,
        tag: 'robot-bridge-rail',
      });
    }
    // Deck treads are built in local bridge space; approximate with a single detailed slab instead.
    add(g, new THREE.BoxGeometry(bridge.width - 1.0, 0.05, bridge.length - 0.8), steel, 0, 0.325, 0);
    void treads;
  }

  // ── Silicon Canyon (5020..5155, 5165..5265) ────────────────────────────────
  const clearPoints: Array<{ x: number; z: number; r: number }> = [
    { x: hub.x, z: hub.z, r: hub.radius + 2.2 },
    { x: ROBOT_LAYOUT.bunker.x, z: ROBOT_LAYOUT.bunker.z, r: 6 },
    { x: ROBOT_LAYOUT.coolantSubLevel.x, z: ROBOT_LAYOUT.coolantSubLevel.z, r: 5 },
    { x: ROBOT_LAYOUT.coreVault.x, z: ROBOT_LAYOUT.coreVault.z, r: 5 },
    { x: ROBOT_LAYOUT.arcWarden.x, z: ROBOT_LAYOUT.arcWarden.z, r: 12.5 },
    { x: ROBOT_LAYOUT.overlordPrime.x, z: ROBOT_LAYOUT.overlordPrime.z, r: 13.5 },
  ];
  const allNodes: RobotPoint[] = [
    ...ROBOT_LAYOUT.titaniumNodes,
    ...ROBOT_LAYOUT.coalNodes,
    ...ROBOT_LAYOUT.aetherNodes,
    ...ROBOT_LAYOUT.coreNodes,
    ...ROBOT_LAYOUT.scrapPiles,
    ...ROBOT_LAYOUT.dataCaches,
  ];
  for (const n of allNodes) clearPoints.push({ x: n.x, z: n.z, r: 2.8 });
  for (const s of [...ROBOT_SPAWNS_FOR_CLEAR()]) clearPoints.push(s);
  const clearOf = (x: number, z: number, pad = 0): boolean => {
    if (x < ROBOT_BOUNDS.minX + 5 || x > ROBOT_BOUNDS.maxX - 5 || z < ROBOT_BOUNDS.minZ + 5 || z > ROBOT_BOUNDS.maxZ - 5) return false;
    if (Math.abs(x - hub.x) < hub.radius + pad || Math.abs(z - hub.z) < hub.radius + pad) {
      if (Math.hypot(x - hub.x, z - hub.z) < hub.radius + 2 + pad) return false;
    }
    for (const p of clearPoints) if (Math.hypot(x - p.x, z - p.z) < p.r + pad) return false;
    for (const road of ROBOT_ROADS) if (polylineDistance(x, z, road.points) < road.width / 2 + 2.2 + pad) return false;
    for (const bridge of COOLANT_BRIDGES) {
      const dx = Math.sin(bridge.angle);
      const dz = Math.cos(bridge.angle);
      const along = (x - bridge.x) * dx + (z - bridge.z) * dz;
      const side = (x - bridge.x) * dz - (z - bridge.z) * dx;
      if (Math.abs(along) < bridge.length / 2 + 3 && Math.abs(side) < bridge.width / 2 + 3) return false;
    }
        for (let i = 0; i < river.length; i++) {
      if (Math.hypot(x - river[i].x, z - river[i].z) < COOLANT_RIVER_HALF_WIDTH + 3.2 + pad) return false;
    }
    return true;
  };

  // ── Iron Lattice storytelling props: 4 instanced batches, hidden with robotRoot ──
  {
    const serverRackGeo = composePaintedGeometry([
      { geometry: new THREE.BoxGeometry(1.12, 2.45, 0.86), color: 0x2a333c, y: 1.25 },
      { geometry: new THREE.BoxGeometry(1.24, 0.16, 0.96), color: 0x4c5968, y: 2.55 },
      { geometry: new THREE.BoxGeometry(1.2, 0.12, 0.92), color: 0x1a2027, y: 0.08 },
      { geometry: new THREE.BoxGeometry(0.9, 0.075, 0.06), color: 0x62e6ff, y: 2.18, z: 0.45 },
      { geometry: new THREE.BoxGeometry(0.9, 0.075, 0.06), color: 0x62e6ff, y: 1.92, z: 0.45 },
      { geometry: new THREE.BoxGeometry(0.9, 0.075, 0.06), color: 0xff9a4a, y: 1.66, z: 0.45 },
      { geometry: new THREE.BoxGeometry(0.9, 0.075, 0.06), color: 0x62e6ff, y: 1.4, z: 0.45 },
      { geometry: new THREE.BoxGeometry(0.9, 0.075, 0.06), color: 0xb48cff, y: 1.14, z: 0.45 },
      { geometry: new THREE.BoxGeometry(0.9, 0.075, 0.06), color: 0x62e6a0, y: 0.88, z: 0.45 },
      { geometry: new THREE.BoxGeometry(0.08, 1.9, 0.07), color: 0x8a99a6, x: -0.48, y: 1.48, z: 0.46 },
      { geometry: new THREE.BoxGeometry(0.08, 1.9, 0.07), color: 0x8a99a6, x: 0.48, y: 1.48, z: 0.46 },
    ]);
    const terminalGeo = composePaintedGeometry([
      { geometry: new THREE.CylinderGeometry(0.52, 0.66, 0.22, 6), color: 0x2c343d, y: 0.11 },
      { geometry: new THREE.BoxGeometry(0.3, 1.05, 0.3), color: 0x4b5764, y: 0.72 },
      { geometry: new THREE.BoxGeometry(1.25, 0.78, 0.16), color: 0x1c242c, y: 1.55, rx: -0.28 },
      { geometry: new THREE.BoxGeometry(1.02, 0.58, 0.08), color: 0x62e6ff, y: 1.61, z: 0.12, rx: -0.28 },
      { geometry: new THREE.BoxGeometry(0.68, 0.06, 0.05), color: 0xd6fbff, y: 1.74, z: 0.22, rx: -0.28 },
      { geometry: new THREE.BoxGeometry(0.56, 0.055, 0.05), color: 0x143e4a, y: 1.59, z: 0.23, rx: -0.28 },
      { geometry: new THREE.BoxGeometry(0.8, 0.05, 0.06), color: 0xb48cff, y: 1.44, z: 0.19, rx: -0.28 },
      { geometry: new THREE.TorusGeometry(0.38, 0.045, 5, 12), color: 0x45d8ff, y: 2.42, rx: Math.PI / 2 },
      { geometry: new THREE.ConeGeometry(0.26, 0.55, 6), color: 0x45d8ff, y: 2.08, sx: 0.6, sz: 0.6, sy: 1 },
    ]);
    const conduitGeo = composePaintedGeometry([
      { geometry: new THREE.BoxGeometry(1.9, 0.18, 0.36), color: 0x39444f, y: 0.13 },
      { geometry: new THREE.BoxGeometry(1.94, 0.07, 0.18), color: 0x62e6ff, y: 0.25 },
      { geometry: new THREE.BoxGeometry(0.16, 0.36, 0.5), color: 0x232a32, x: -0.65, y: 0.2 },
      { geometry: new THREE.BoxGeometry(0.16, 0.36, 0.5), color: 0x232a32, x: 0.65, y: 0.2 },
      { geometry: new THREE.BoxGeometry(0.1, 0.06, 0.44), color: 0xff9a4a, x: -0.65, y: 0.4 },
      { geometry: new THREE.BoxGeometry(0.1, 0.06, 0.44), color: 0xff9a4a, x: 0.65, y: 0.4 },
    ]);
    const containerGeo = composePaintedGeometry([
      { geometry: new THREE.BoxGeometry(1.55, 1.02, 1.18), color: 0x55616d, y: 0.52 },
      { geometry: new THREE.BoxGeometry(1.62, 0.12, 1.24), color: 0x8d9aa6, y: 1.06 },
      { geometry: new THREE.BoxGeometry(1.62, 0.12, 1.24), color: 0x2b333b, y: 0.08 },
      { geometry: new THREE.BoxGeometry(1.1, 0.72, 0.86), color: 0x6d7a86, y: 1.48, x: 0.12, ry: 0.24 },
      { geometry: new THREE.BoxGeometry(1.16, 0.1, 0.9), color: 0xa7b3be, y: 1.88, x: 0.12, ry: 0.24 },
      { geometry: new THREE.BoxGeometry(0.24, 0.34, 0.04), color: 0xff9a4a, y: 0.68, z: 0.6 },
      { geometry: new THREE.BoxGeometry(0.82, 0.1, 0.04), color: 0x62e6ff, y: 0.42, z: 0.6 },
      { geometry: new THREE.BoxGeometry(1.2, 0.07, 0.05), color: 0x62e6ff, y: 1.48, z: 0.44, x: 0.12, ry: 0.24 },
    ]);
    const rackMat = paintedPropMaterial();
    const containerMat = paintedPropMaterial();
    const conduitMat = paintedPropMaterial();
    const terminalMat = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, fog: false });
    type RobotPropPlacement = { x: number; y: number; z: number; ry: number };

    const propFits = (x: number, z: number, r: number): boolean => {
      if (!clearOf(x, z, r + 0.4)) return false;
      for (const c of colliders) {
        if (c.x2 !== undefined && c.z2 !== undefined) {
          const vx = c.x2 - c.x;
          const vz = c.z2 - c.z;
          const l2 = vx * vx + vz * vz || 1;
          const t = Math.max(0, Math.min(1, ((x - c.x) * vx + (z - c.z) * vz) / l2));
          if (Math.hypot(x - (c.x + vx * t), z - (c.z + vz * t)) < c.radius + r + 1.6) return false;
        } else if (Math.hypot(x - c.x, z - c.z) < c.radius + r + 1.6) {
          return false;
        }
      }
      return true;
    };

    const placeFamily = (
      candidates: Array<[number, number]>,
      maxCount: number,
      r: number,
      solid: boolean,
      tag: string,
      colliderRadius: number,
    ): RobotPropPlacement[] => {
      const out: RobotPropPlacement[] = [];
      for (const [x, z] of candidates) {
        if (out.length >= maxCount) break;
        if (!propFits(x, z, r)) continue;
        if (out.some((p) => Math.hypot(p.x - x, p.z - z) < r + colliderRadius + 1.2)) continue;
        out.push({ x, y: 0, z, ry: Math.atan2(hub.x - x, hub.z - z) + (tag === 'conduit' ? 0.35 : 0) });
        if (solid) colliders.push({ x, z, radius: colliderRadius, tag: `robot-${tag}` });
      }
      return out;
    };

    // Hub apron lanes (east/south arc, clear of both bridges and the portal).
    const hubRing = (angles: number[], radius: number): Array<[number, number]> =>
      angles.map((deg) => {
        const a = (deg * Math.PI) / 180;
        return [hub.x + Math.cos(a) * radius, hub.z + Math.sin(a) * radius] as [number, number];
      });
    const racks = placeFamily(
      [
        ...hubRing([-28, 8, 48, 88, 128, 158], 27.5),
        [5130, 5150], [5104, 5128], [5082, 5240], [5206, 5172], [5170, 5070], [5110, 5050],
      ],
      8, 0.95, true, 'server-rack', 0.92,
    );
    const terminals = placeFamily(
      [
        ...hubRing([-14, 30, 70, 110, 146], 26.4),
        [5122, 5210], [5088, 5150], [5190, 5090], [5250, 5172], [5222, 5164], [5164, 5040],
      ],
      7, 0.8, true, 'holo-terminal', 0.72,
    );
    const conduits = placeFamily(
      [
        ...hubRing([-45, -18, 18, 52, 78, 104, 138, 168], 26.0),
        [5150, 5224], [5138, 5212], [5106, 5204], [5098, 5138], [5128, 5164], [5212, 5178], [5252, 5136], [5160, 5062], [5132, 5044],
      ],
      10, 0.55, false, 'conduit', 0.0,
    );
    const containers = placeFamily(
      [
        ...hubRing([-42, 24, 64, 102, 142], 30.5),
        [5062, 5248], [5118, 5236], [5076, 5138], [5122, 5130], [5184, 5128], [5246, 5158], [5186, 5052], [5096, 5062],
      ],
      8, 1.25, true, 'titanium-stack', 1.18,
    );

    const rackMesh = instanced(serverRackGeo, rackMat, racks, 'RobotServerRacks');
    rackMesh.castShadow = true;
    instanced(terminalGeo, terminalMat, terminals, 'RobotHoloTerminals');
    instanced(conduitGeo, conduitMat, conduits, 'RobotPowerConduits');
    instanced(containerGeo, containerMat, containers, 'RobotTitaniumContainers');

    // ── Polished Quaternius More Props + KayKit tools/resources (instanced) ──
    const placeAsset = (
      family: AssetPropFamily,
      candidates: Array<[number, number]>,
      maxCount: number,
      r: number,
    ): void => {
      const list = placeFamily(candidates, maxCount, r, false, family, 0.45);
      if (list.length === 0) return;
      instanced(assetPropGeometry(family), paintedPropMaterial(), list, `RobotAsset-${family}`);
    };
    const forge = ROBOT_LAYOUT.cyberForge;
    placeAsset('torchMetal', [
      ...hubRing([-36, -12, 12, 36, 60, 84, 108, 132, 156, 180], 23.2),
      [forge.x - 3.2, forge.z + 3.8], [forge.x + 3.4, forge.z + 3.6],
    ], 8, 0.4);
    placeAsset('workbench', [
      ...hubRing([-50, 40, 130], 24.0),
      [forge.x + 3.8, forge.z - 2.4], [forge.x - 3.4, forge.z - 2.6], [5066, 5226], [5179, 5033],
    ], 6, 0.8);
    placeAsset('anvil', [
      [forge.x - 3.6, forge.z + 3.6], [forge.x - 2.8, forge.z + 4.2], [5092, 5085], [5244, 5233],
    ], 4, 0.55);
    placeAsset('weaponStand', [
      ...hubRing([-20, 20, 100, 140], 24.6), [5228, 5108], [5064, 5094], [5172, 5026],
    ], 6, 0.55);
    placeAsset('weaponRack', [
      ...hubRing([-75, 75, 160], 25.2), [5206, 5120], [5086, 5092],
    ], 4, 0.65);
    placeAsset('shieldWooden', [
      ...hubRing([-22, 22, 102, 142], 24.0), [5226, 5104], [5062, 5092],
    ], 4, 0.5);
    placeAsset('swordBronze', [
      ...hubRing([-16, 28, 108, 148], 23.6), [5230, 5112], [5068, 5090],
    ], 4, 0.42);
    placeAsset('stallEmpty', [
      ...hubRing([-90, 90, 180], 28.2), [5244, 5244], [5178, 5056],
    ], 4, 1.0);
    placeAsset('barrel', [
      ...hubRing([-33, 27, 63, 117, 153], 25.3), [5249, 5234], [5172, 5030], [5062, 5224],
    ], 6, 0.5);
    placeAsset('crate', [
      ...hubRing([-38, 32, 68, 122, 158], 25.6), [5249, 5241], [5060, 5224], [5180, 5036],
    ], 6, 0.5);
    placeAsset('bookcase', [
      ...hubRing([15, 165], 25.0), [5246, 5234], [5170, 5024],
    ], 3, 0.6);
    placeAsset('pickaxe', [[5096, 5092], [5088, 5112], [5106, 5106]], 3, 0.4);
    placeAsset('axe', [[forge.x - 2.4, forge.z + 2.6], [forge.x + 2.2, forge.z + 3.4], [5084, 5088]], 3, 0.4);
    placeAsset('shovel', [[5074, 5224], [5084, 5228], [5172, 5050]], 3, 0.4);
  }

  // Scattered canyon rocks, wasteland debris, crystals and citadel pillars (instanced).
  const canyonRocks: Array<{ x: number; y: number; z: number; rx?: number; ry?: number; rz?: number; sx?: number; sy?: number; sz?: number }> = [];
  for (let i = 0; i < 90; i++) {
    const a = i * 2.39996;
    const rx = 22 + (i % 9) * 4.8;
    const rz = 18 + ((i * 3) % 8) * 4.2;
    const x = 5087.5 + Math.cos(a) * rx;
    const z = 5215 + Math.sin(a) * rz;
    if (!clearOf(x, z, 0.8)) continue;
    canyonRocks.push({ x, y: 0.5, z, ry: a, sx: 0.9 + (i % 3) * 0.35, sy: 0.7 + (i % 4) * 0.3, sz: 0.9 + (i % 2) * 0.4 });
  }
  instanced(new THREE.DodecahedronGeometry(1.1, 0), rock, canyonRocks, 'RobotCanyonRocks');

  const rustBlocks: Array<{ x: number; y: number; z: number; ry?: number; sx?: number; sy?: number; sz?: number }> = [];
  for (let i = 0; i < 80; i++) {
    const a = i * 2.177;
    const rx = 22 + (i % 8) * 5.6;
    const rz = 18 + ((i * 5) % 7) * 4.6;
    const x = 5087.5 + Math.cos(a) * rx;
    const z = 5105 + Math.sin(a) * rz;
    if (!clearOf(x, z, 0.8)) continue;
    rustBlocks.push({ x, y: 0.3, z, ry: a, sx: 0.8 + (i % 4) * 0.35, sy: 0.35 + (i % 3) * 0.25, sz: 0.7 + (i % 3) * 0.3 });
  }
  instanced(new THREE.BoxGeometry(1.2, 1.0, 0.8), rust, rustBlocks, 'RobotRustDebris');

  const aetherShards: Array<{ x: number; y: number; z: number; ry?: number; rz?: number; sx?: number; sy?: number; sz?: number }> = [];
  for (let i = 0; i < 75; i++) {
    const a = i * 2.39996;
    const rr = 16 + (i % 9) * 3.0;
    const x = 5218 + Math.cos(a) * rr;
    const z = 5110 + Math.sin(a) * rr;
    if (!clearOf(x, z, 0.8)) continue;
    aetherShards.push({ x, y: 0.75, z, ry: a, rz: (i % 3 - 1) * 0.25, sx: 0.42, sy: 1.1 + (i % 3) * 0.45, sz: 0.42 });
  }
  instanced(new THREE.OctahedronGeometry(0.8, 0), iCrystalMat(violet, cyan), aetherShards, 'RobotAetherCrystals');

  function iCrystalMat(a: THREE.MeshLambertMaterial, _b: THREE.MeshLambertMaterial): THREE.Material {
    return a;
  }

  // Aether Crystal Grove stepped plateau with steel stairs at (5234, 5148..5156).
  {
    const pl = ROBOT_LAYOUT.aetherPlateau;
    const tintMat = new THREE.MeshLambertMaterial({ color: 0x3c3d70, emissive: 0x191936, emissiveIntensity: 0.5 });
    flatDisc(pl.x, pl.z, pl.rx, pl.rz, 0.06, tintMat, 'AetherPlateauFloor');
    for (const [scale, y, color] of [
      [1.02, 0.15, 0x4a4f8a],
      [0.95, 0.28, 0x5a5fa0],
      [0.88, 0.4, 0x6a6fb8],
    ] as const) {
      const ringMesh = new THREE.Mesh(new THREE.RingGeometry(0.86, 1.0, 48), mat(color));
      ringMesh.rotation.x = -Math.PI / 2;
      ringMesh.scale.set(pl.rx * scale, pl.rz * scale, 1);
      ringMesh.position.set(pl.x, y, pl.z);
      ringMesh.matrixAutoUpdate = false;
      ringMesh.updateMatrix();
      ringMesh.name = 'AetherPlateauStep';
      group.add(ringMesh);
    }
    // Steel stairs leading up from the south approach.
    const stair = pl.stairs;
    for (let i = 0; i < 5; i++) {
      const z = stair.z - 2.2 + i * 1.15;
      const y = 0.34 - i * 0.07;
      add(group, new THREE.BoxGeometry(stair.width, 0.14, 1.15), i % 2 === 0 ? steelLight : steel, stair.x, y, z);
    }
    for (const side of [-1, 1]) {
      add(group, new THREE.BoxGeometry(0.2, 0.95, 6.2), steelDark, stair.x + side * (stair.width / 2 + 0.12), 0.64, stair.z + 0.3, -0.16, 0, 0);
      add(group, new THREE.BoxGeometry(0.26, 0.2, 6.3), cyan, stair.x + side * (stair.width / 2 + 0.12), 1.12, stair.z + 0.3, -0.16, 0, 0);
    }
    // Arc Warden arena ring.
    const ring = add(group, new THREE.TorusGeometry(ROBOT_LAYOUT.arcWarden.radius, 0.12, 6, 48), cyan, ROBOT_LAYOUT.arcWarden.x, 0.19, ROBOT_LAYOUT.arcWarden.z, Math.PI / 2, 0, 0);
    ring.castShadow = false;
  }

  // ── Reactor Citadel fortress, ramp (5150, 5065) and Core Vault ─────────────
  {
    const cf = ROBOT_LAYOUT.citadelFortress;
    flatDisc(cf.x, cf.z, cf.rx, cf.rz, 0.055, new THREE.MeshLambertMaterial({ color: 0x3c2629, emissive: 0x180a0c, emissiveIntensity: 0.5 }), 'CitadelFloor');
    const ramp = cf.ramp;
    const rampLen = Math.hypot(ramp.zBottom - ramp.zTop, 0.42);
    const rampAngle = Math.atan2(0.42, ramp.zBottom - ramp.zTop);
    const rampMidZ = (ramp.zBottom + ramp.zTop) / 2;
    add(group, new THREE.BoxGeometry(ramp.width, 0.24, rampLen + 0.8), steelDark, ramp.x, 0.29, rampMidZ, rampAngle, 0, 0);
    for (let i = 0; i < 8; i++) {
      const t = i / 7;
      add(group, new THREE.BoxGeometry(ramp.width - 0.9, 0.04, 0.42), orange, ramp.x, 0.14 + t * 0.42, ramp.zBottom - t * (ramp.zBottom - ramp.zTop));
    }
    for (const side of [-1, 1]) {
      add(group, new THREE.BoxGeometry(0.32, 0.65, rampLen + 0.4), steel, ramp.x + side * (ramp.width / 2 + 0.2), 0.56, rampMidZ, rampAngle, 0, 0);
      add(group, new THREE.BoxGeometry(0.36, 0.2, rampLen + 0.4), red, ramp.x + side * (ramp.width / 2 + 0.2), 1.02, rampMidZ, rampAngle, 0, 0);
      colliders.push({
        x: ramp.x + side * (ramp.width / 2 + 0.2),
        z: ramp.zBottom,
        x2: ramp.x + side * (ramp.width / 2 + 0.2),
        z2: ramp.zTop,
        radius: 0.28,
        tag: 'robot-ramp-rail',
      });
    }
    // Fortress perimeter wall segments (instanced), with the south ramp gap.
    const walls: Array<{ x: number; y: number; z: number; ry?: number }> = [];
    const corners: RobotPoint[] = [];
    for (let i = 0; i < 28; i++) {
      const a = (i / 28) * Math.PI * 2;
      const x = cf.x + Math.cos(a) * cf.rx;
      const z = cf.z + Math.sin(a) * cf.rz;
      if (z > 5050 && x > 5138 && x < 5162) continue;
      corners.push({ x, z });
    }
    for (let i = 0; i < corners.length; i++) {
      const a = corners[i];
      const b = corners[(i + 1) % corners.length];
      const dist = Math.hypot(b.x - a.x, b.z - a.z);
      if (dist > 12) continue;
      walls.push({ x: (a.x + b.x) / 2, y: 1.15, z: (a.z + b.z) / 2, ry: Math.atan2(b.x - a.x, b.z - a.z) });
    }
    const wallMesh = instanced(new THREE.BoxGeometry(1.1, 2.3, 5.6), steelDark, walls, 'CitadelWalls');
    void wallMesh;
    // Reactor Citadel centre tower behind the Overlord arena.
    add(group, new THREE.CylinderGeometry(2.0, 2.6, 4.8, 10), steel, 5144, 2.4, 5018);
    add(group, new THREE.CylinderGeometry(1.2, 1.5, 2.2, 8), rust, 5144, 5.8, 5018);
    add(group, new THREE.DodecahedronGeometry(0.9, 0), orange, 5144, 7.3, 5018);
    colliders.push({ x: 5144, z: 5018, radius: 2.6, tag: 'robot-tower' });
    // Overlord arena ring.
    add(group, new THREE.TorusGeometry(ROBOT_LAYOUT.overlordPrime.radius, 0.14, 6, 48), red, ROBOT_LAYOUT.overlordPrime.x, 0.19, ROBOT_LAYOUT.overlordPrime.z, Math.PI / 2, 0, 0);
    // Core Vault at (5175, 5028).
    const vault = ROBOT_LAYOUT.coreVault;
    add(group, new THREE.BoxGeometry(4.2, 2.8, 3.2), steelDark, vault.x, 1.4, vault.z);
    add(group, new THREE.BoxGeometry(3.0, 1.7, 0.25), glow(0xff8a3a, 1.8), vault.x, 1.55, vault.z + 1.65);
    add(group, new THREE.BoxGeometry(4.7, 0.32, 3.7), steelLight, vault.x, 2.95, vault.z);
    add(group, new THREE.OctahedronGeometry(0.5, 0), orange, vault.x, 3.55, vault.z);
    colliders.push({ x: vault.x, z: vault.z, radius: 2.25, tag: 'robot-vault' });
  }

  // ── Derelict Bunker cave entrance and Coolant Sub-Level ────────────────────
  {
    const b = ROBOT_LAYOUT.bunker;
    const bunker = new THREE.Group();
    bunker.position.set(b.x, 0, b.z);
    for (const [dx, dz, sx, sy, sz] of [
      [-2.4, -0.3, 2.6, 3.2, 2.6],
      [2.4, -0.3, 2.6, 3.2, 2.6],
      [0, 2.7, 6.0, 1.6, 2.8],
      [-3.2, -1.6, 3.2, 4.2, 3.4],
      [3.2, -1.6, 3.2, 4.2, 3.4],
    ] as const) {
      add(bunker, new THREE.BoxGeometry(sx, sy, sz), rock, dx, sy / 2 - 0.15, dz);
    }
    add(bunker, new THREE.BoxGeometry(2.6, 2.3, 0.4), mat(0x0a0d10), 0, 1.0, -1.35);
    add(bunker, new THREE.BoxGeometry(2.9, 0.3, 0.6), rust, 0, 2.28, 0.2);
    // Terminal console beside the cave mouth.
    add(bunker, new THREE.BoxGeometry(0.9, 1.2, 0.6), steel, 2.3, 0.6, 2.1);
    add(bunker, new THREE.BoxGeometry(0.62, 0.42, 0.08), green, 2.3, 1.25, 2.42);
    bunker.matrixAutoUpdate = false;
    bunker.updateMatrix();
    group.add(bunker);
    colliders.push({ x: b.x - 2.4, z: b.z - 0.3, radius: 1.35, tag: 'robot-bunker' });
    colliders.push({ x: b.x + 2.4, z: b.z - 0.3, radius: 1.35, tag: 'robot-bunker' });
    colliders.push({ x: b.x, z: b.z - 1.35, radius: 1.5, tag: 'robot-bunker' });
    colliders.push({ x: b.x + 2.3, z: b.z + 2.1, radius: 0.55, tag: 'robot-bunker-console' });

    // Coolant Sub-Level hatch and glowing coolant pool at (5065, 5220).
    const cs = ROBOT_LAYOUT.coolantSubLevel;
    add(group, new THREE.CylinderGeometry(2.0, 2.4, 0.35, 16), steelDark, cs.x, 0.18, cs.z);
    const poolMat = glow(0x35d5f5, 2.0);
    add(group, new THREE.CylinderGeometry(1.45, 1.45, 0.1, 20), poolMat, cs.x, 0.4, cs.z);
    add(group, new THREE.TorusGeometry(1.65, 0.16, 6, 24), steelLight, cs.x, 0.42, cs.z, Math.PI / 2, 0, 0);
    for (const [dx, dz] of [[-1.9, -1.2], [1.9, -1.2], [0, 1.9]] as const) {
      add(group, new THREE.BoxGeometry(0.34, 1.0, 0.34), cyan, cs.x + dx, 0.7, cs.z + dz);
    }
    colliders.push({ x: cs.x, z: cs.z, radius: 1.55, tag: 'robot-coolant-sublevel' });
  }

  // ── Resource nodes, scrap piles and data-cache visuals ─────────────────────
  const nodeCollider = (p: RobotPoint, r: number, tag = 'robot-node') => colliders.push({ x: p.x, z: p.z, radius: r, tag });
  const octa = new THREE.OctahedronGeometry(1, 0);
  const dodeca = new THREE.DodecahedronGeometry(1, 0);
  for (const [i, p] of ROBOT_LAYOUT.titaniumNodes.entries()) {
    const c = new THREE.Group();
    c.position.set(p.x, 0, p.z);
    for (let k = 0; k < 4; k++) {
      const a = k * 1.57 + i * 0.7;
      add(c, dodeca, rock, Math.cos(a) * 0.65, 0.42, Math.sin(a) * 0.65, 0.2, a, 0.1).scale.set(0.75, 0.6, 0.75);
      add(c, octa, steelLight, Math.cos(a + 0.5) * 0.45, 1.0 + (k % 2) * 0.3, Math.sin(a + 0.5) * 0.45, 0.15, a, 0.2).scale.set(0.5, 0.85, 0.5);
    }
    c.matrixAutoUpdate = false;
    c.updateMatrix();
    group.add(c);
    nodeCollider(p, 1.05);
  }
  for (const [i, p] of ROBOT_LAYOUT.coalNodes.entries()) {
    const c = new THREE.Group();
    c.position.set(p.x, 0, p.z);
    for (let k = 0; k < 4; k++) {
      const a = k * 1.57 + i * 0.9;
      add(c, dodeca, mat(0x25292e), Math.cos(a) * 0.55, 0.46, Math.sin(a) * 0.55, 0.3, a, 0.2).scale.set(0.75, 0.72, 0.75);
      if (k % 2 === 0) add(c, octa, orange, Math.cos(a) * 0.4, 0.9, Math.sin(a) * 0.4, 0, a, 0).scale.set(0.25, 0.35, 0.25);
    }
    c.matrixAutoUpdate = false;
    c.updateMatrix();
    group.add(c);
    nodeCollider(p, 1.05);
  }
  for (const [i, p] of ROBOT_LAYOUT.aetherNodes.entries()) {
    const c = new THREE.Group();
    c.position.set(p.x, 0, p.z);
    for (let k = 0; k < 4; k++) {
      const a = k * 1.57 + i * 0.6;
      const shard = add(c, octa, k % 2 === 0 ? violet : cyan, Math.cos(a) * 0.6, 0.85 + (k % 2) * 0.25, Math.sin(a) * 0.6, 0.2, a, 0.25);
      shard.scale.set(0.7, 1.55 + (k % 2) * 0.35, 0.7);
    }
    c.matrixAutoUpdate = false;
    c.updateMatrix();
    group.add(c);
    nodeCollider(p, 1.05);
  }
  for (const [i, p] of ROBOT_LAYOUT.coreNodes.entries()) {
    const c = new THREE.Group();
    c.position.set(p.x, 0, p.z);
    add(c, dodeca, steelDark, 0, 0.48, 0, 0.2, i, 0.1).scale.set(1.05, 0.85, 1.05);
    add(c, new THREE.BoxGeometry(0.95, 0.95, 0.95), orange, 0, 1.1, 0, 0.35, 0.6, 0.2);
    add(c, new THREE.BoxGeometry(0.5, 0.5, 0.5), red, 0, 1.62, 0, 0.2, 0.3, 0.1);
    c.matrixAutoUpdate = false;
    c.updateMatrix();
    group.add(c);
    nodeCollider(p, 1.15);
  }
  for (const [i, p] of ROBOT_LAYOUT.scrapPiles.entries()) {
    const c = new THREE.Group();
    c.position.set(p.x, 0, p.z);
    for (let k = 0; k < 5; k++) {
      const a = k * 1.25 + i * 0.4;
      const b = add(c, new THREE.BoxGeometry(1.2, 0.6, 0.9), k % 2 === 0 ? rust : steel, Math.cos(a) * 0.75, 0.32 + (k % 3) * 0.36, Math.sin(a) * 0.75, 0.12, a, 0.08);
      b.scale.setScalar(0.75 + (k % 2) * 0.25);
    }
    add(c, new THREE.TorusGeometry(0.62, 0.16, 6, 12), brass, 0.3, 1.3, 0.2, Math.PI / 2, 0.3, 0);
    add(c, new THREE.BoxGeometry(0.35, 0.35, 0.35), green, -0.6, 1.35, 0.1, 0.2, 0.5, 0.2);
    c.matrixAutoUpdate = false;
    c.updateMatrix();
    group.add(c);
    nodeCollider(p, 1.15, 'robot-scrap');
  }
  for (const p of ROBOT_LAYOUT.dataCaches) {
    const c = new THREE.Group();
    c.position.set(p.x, 0, p.z);
    add(c, new THREE.BoxGeometry(1.3, 0.9, 1.1), steelDark, 0, 0.45, 0);
    add(c, new THREE.BoxGeometry(1.05, 0.1, 0.85), cyan, 0, 0.94, 0);
    add(c, new THREE.TorusGeometry(0.85, 0.07, 5, 18), cyan, 0, 0.12, 0, Math.PI / 2, 0, 0);
    add(c, new THREE.OctahedronGeometry(0.22, 0), green, 0, 1.3, 0);
    c.matrixAutoUpdate = false;
    c.updateMatrix();
    group.add(c);
    nodeCollider(p, 0.85, 'robot-cache');
  }

  // Zone landmarks: canyon spires, rust crane, warning lamps, banner pylons.
  for (const [x, z, h] of [[5032, 5248, 5.5], [5140, 5182, 6.2], [5028, 5192, 4.6], [5142, 5258, 5.0]] as const) {
    add(group, new THREE.CylinderGeometry(0.7, 1.3, h, 5), rock, x, h / 2 - 0.1, z);
    add(group, new THREE.BoxGeometry(1.5, 0.28, 1.5), cyan, x, h + 0.12, z);
  }
  for (const [x, z] of [[5118, 5108], [5036, 5148], [5124, 5054], [5084, 5046]] as const) {
    add(group, new THREE.CylinderGeometry(0.12, 0.16, 3.4, 5), steelDark, x, 1.6, z);
    add(group, new THREE.BoxGeometry(0.35, 0.35, 0.35), orange, x, 3.45, z);
    add(group, new THREE.BoxGeometry(0.9, 0.12, 0.12), orange, x + 0.45, 3.3, z);
  }
  for (const a of [0.5, 2.1, 3.7, 5.3]) {
    const x = ROBOT_LAYOUT.aetherPlateau.x + Math.cos(a) * 34;
    const z = ROBOT_LAYOUT.aetherPlateau.z + Math.sin(a) * 34;
    if (!clearOf(x, z, 0.2)) continue;
    add(group, new THREE.CylinderGeometry(0.28, 0.4, 2.8, 6), steelDark, x, 1.3, z);
    add(group, new THREE.OctahedronGeometry(0.45, 0), violet, x, 3.1, z);
    colliders.push({ x, z, radius: 0.55, tag: 'robot-pylon' });
  }

  group.matrixAutoUpdate = false;
  group.updateMatrix();
  return { group, colliders, glowMats };
}

/** Spawn keep-clear points, kept in a helper so the main builder stays readable. */
function ROBOT_SPAWNS_FOR_CLEAR(): Array<{ x: number; z: number; r: number }> {
  const homes = [
    [5050, 5238], [5092, 5248], [5128, 5220], [5040, 5200],
    [5050, 5130], [5088, 5120], [5116, 5090], [5098, 5066],
    [5070, 5160], [5120, 5150], [5044, 5068], [5040, 5040],
    [5216, 5142], [5250, 5112], [5208, 5088], [5234, 5152],
    [5140, 5058], [5164, 5042], [5176, 5060], [5134, 5032],
  ];
  return homes.map(([x, z]) => ({ x, z, r: 3.2 }));
}
