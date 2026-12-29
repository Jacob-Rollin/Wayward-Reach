import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * One vertex-coloured primitive of a lightweight procedural prop kit.
 * Coordinates are local to the prop base (y = 0 sits on the floor/terrain).
 */
export interface PaintedPart {
  geometry: THREE.BufferGeometry;
  color: number;
  x?: number;
  y?: number;
  z?: number;
  rx?: number;
  ry?: number;
  rz?: number;
  sx?: number;
  sy?: number;
  sz?: number;
}

const scratchMatrix = new THREE.Matrix4();
const scratchQuat = new THREE.Quaternion();
const scratchEuler = new THREE.Euler();
const scratchPos = new THREE.Vector3();
const scratchScale = new THREE.Vector3();
const scratchColor = new THREE.Color();

/**
 * Merges a few flat-shaded primitives into one vertex-coloured BufferGeometry.
 * One geometry = one InstancedMesh draw call, regardless of how many decorative
 * parts (body, bands, lid, glow) make up the prop.
 */
export function composePaintedGeometry(parts: PaintedPart[]): THREE.BufferGeometry {
  const prepared: THREE.BufferGeometry[] = [];
  const keepUv = parts.length > 0 && parts.every((part) => Boolean(part.geometry.getAttribute('uv')));
  for (const part of parts) {
    const geometry = part.geometry.index ? part.geometry.toNonIndexed() : part.geometry.clone();
    for (const name of Object.keys(geometry.attributes)) {
      if (name !== 'position' && name !== 'normal' && !(keepUv && name === 'uv')) geometry.deleteAttribute(name);
    }
    if (!geometry.getAttribute('normal')) geometry.computeVertexNormals();
    scratchEuler.set(part.rx ?? 0, part.ry ?? 0, part.rz ?? 0);
    scratchQuat.setFromEuler(scratchEuler);
    scratchPos.set(part.x ?? 0, part.y ?? 0, part.z ?? 0);
    scratchScale.set(part.sx ?? 1, part.sy ?? 1, part.sz ?? 1);
    scratchMatrix.compose(scratchPos, scratchQuat, scratchScale);
    geometry.applyMatrix4(scratchMatrix);
    scratchColor.setHex(part.color);
    const count = geometry.getAttribute('position').count;
    const colors = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      colors[i * 3] = scratchColor.r;
      colors[i * 3 + 1] = scratchColor.g;
      colors[i * 3 + 2] = scratchColor.b;
    }
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    prepared.push(geometry);
  }
  const merged = mergeGeometries(prepared, false);
  for (const geometry of prepared) geometry.dispose();
  if (!merged) return new THREE.BufferGeometry();
  merged.computeBoundingBox();
  merged.computeBoundingSphere();
  return merged;
}

/** Standard flat-shaded vertex-colour material shared by painted prop kits. */
export function paintedPropMaterial(): THREE.MeshLambertMaterial {
  const material = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  // Soft PBR surface hints kept on the lightweight Lambert material.
  (material as unknown as { roughness: number }).roughness = 0.72;
  (material as unknown as { metalness: number }).metalness = 0.05;
  return material;
}

/** Unlit vertex-colour material for crystal/hologram glow batches. */
export function paintedGlowMaterial(): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, fog: false });
}
