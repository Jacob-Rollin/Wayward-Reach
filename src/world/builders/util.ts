import * as THREE from 'three';

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function pointSegmentDistance(px: number, pz: number, ax: number, az: number, bx: number, bz: number): number {
  const vx = bx - ax;
  const vz = bz - az;
  const wx = px - ax;
  const wz = pz - az;
  const lengthSq = vx * vx + vz * vz;
  let t = lengthSq > 0 ? (wx * vx + wz * vz) / lengthSq : 0;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (ax + vx * t), pz - (az + vz * t));
}

export function sampleCurve(points: Array<[number, number]>, divisions: number): Array<{ x: number; z: number }> {
  const curve = new THREE.CatmullRomCurve3(
    points.map(([x, z]) => new THREE.Vector3(x, 0, z)),
    false,
    'catmullrom',
    0.5,
  );
  return curve.getSpacedPoints(divisions).map((p) => ({ x: p.x, z: p.z }));
}

/**
 * Box-projects world-space UVs from vertex normals so weathered granite PBR
 * maps tile correctly across baked GLB rocks and stones.
 */
export function ensureRockBoxUV(geometry: THREE.BufferGeometry, tile = 1.0): THREE.BufferGeometry {
  if (!geometry.getAttribute('normal')) geometry.computeVertexNormals();
  const pos = geometry.getAttribute('position');
  const norm = geometry.getAttribute('normal');
  if (!pos || !norm) return geometry;
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const ax = Math.abs(norm.getX(i));
    const ay = Math.abs(norm.getY(i));
    const az = Math.abs(norm.getZ(i));
    if (ax >= ay && ax >= az) {
      uv[i * 2] = z * tile;
      uv[i * 2 + 1] = y * tile;
    } else if (ay >= ax && ay >= az) {
      uv[i * 2] = x * tile;
      uv[i * 2 + 1] = z * tile;
    } else {
      uv[i * 2] = x * tile;
      uv[i * 2 + 1] = y * tile;
    }
  }
  geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geometry.getAttribute('uv').needsUpdate = true;
  return geometry;
}

export function triangleGeometry(points: Array<[number, number, number]>): THREE.BufferGeometry {
  const positions = new Float32Array(points.flat());
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.computeVertexNormals();
  return geometry;
}
