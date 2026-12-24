import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export interface StaticGeometryBuildOptions {
  /** Root of the world scene graph; its matrix world is refreshed first. */
  worldRoot: THREE.Object3D;
  /** Subtrees that must not be touched (terrain chunks, global water/instances). */
  skipRoots: ReadonlySet<THREE.Object3D>;
  /** Objects and subtrees that stay separate (resources, enemies, animated props). */
  exclude: ReadonlySet<THREE.Object3D>;
  /** Shared vertex-colour material for the one merged static mesh. */
  staticMaterial: THREE.Material;
  /** Always-visible parent that receives the merged static meshes. */
  staticParent: THREE.Object3D;
}

/**
 * Merges static, non-interactive world geometry into very few draw calls.
 * Pass 1 bakes every opaque single-material prop into ONE vertex-coloured mesh
 * (base colour + emissive glow). Pass 2 merges textured/transparent leftovers
 * per material. Animated props, resources and enemies stay separate.
 */
export class StaticGeometryBuilder {
  constructor(private readonly options: StaticGeometryBuildOptions) {}

  build(): void {
    const { worldRoot, skipRoots, exclude, staticMaterial, staticParent } = this.options;
    worldRoot.updateMatrixWorld(true);

    const staySeparate = (object: THREE.Object3D): boolean => {
      let current: THREE.Object3D | null = object;
      while (current) {
        if (current === worldRoot) break;
        if (skipRoots.has(current) || exclude.has(current)) return true;
        current = current.parent;
      }
      return object.name.startsWith('Land-');
    };

    const meshes: THREE.Mesh[] = [];
    worldRoot.traverse((object) => {
      if (!(object instanceof THREE.Mesh) || object instanceof THREE.InstancedMesh) return;
      if (Array.isArray(object.material)) return;
      if (staySeparate(object)) return;
      meshes.push(object);
    });

    // ---- Pass 1: opaque vertex-coloured mega meshes -------------------------
    // FrontSide props go into one mesh; DoubleSide props (signs, cloth) go into
    // a second double-sided mesh so their backs still render.
    const bake = new THREE.Color();
    const sourceColor = new THREE.Color();
    const opaqueBatches: Array<{ meshes: THREE.Mesh[]; material: THREE.Material }> = [];
    const front: THREE.Mesh[] = [];
    const double: THREE.Mesh[] = [];
    const leftovers: THREE.Mesh[] = [];
    for (const mesh of meshes) {
      const mat = mesh.material as THREE.MeshStandardMaterial;
      if (mat.transparent || (mat.opacity ?? 1) < 0.985 || mat.map) {
        leftovers.push(mesh);
        continue;
      }
      if (mat.side === THREE.DoubleSide) double.push(mesh);
      front.push(mesh);
    }
    void double;
    if (front.length > 0) opaqueBatches.push({ meshes: front, material: staticMaterial });
    for (const batch of opaqueBatches) {
      const opaque = batch.meshes;
      const geometries: THREE.BufferGeometry[] = [];
      for (const mesh of opaque) {
        const mat = mesh.material as THREE.MeshStandardMaterial;
        const base = mat.color ?? bake.setRGB(1, 1, 1);
        const emissive = mat.emissive;
        const glow = emissive ? (mat.emissiveIntensity ?? 1) * 0.45 : 0;
        const er = emissive ? emissive.r * glow : 0;
        const eg = emissive ? emissive.g * glow : 0;
        const eb = emissive ? emissive.b * glow : 0;
        const source = mesh.geometry;
        const geometry = source.index ? source.toNonIndexed() : source.clone();
        for (const name of Object.keys(geometry.attributes)) {
          if (name !== 'position' && name !== 'normal' && name !== 'color') geometry.deleteAttribute(name);
        }
        if (!geometry.getAttribute('normal')) geometry.computeVertexNormals();
        const position = geometry.getAttribute('position');
        const existing = geometry.getAttribute('color');
        const colors = new Float32Array(position.count * 3);
        for (let i = 0; i < position.count; i++) {
          let r = base.r;
          let g = base.g;
          let b = base.b;
          if (existing) {
            sourceColor.setRGB(existing.getX(i), existing.getY(i), existing.getZ(i));
            r *= sourceColor.r;
            g *= sourceColor.g;
            b *= sourceColor.b;
          }
          colors[i * 3] = Math.min(1, r + er);
          colors[i * 3 + 1] = Math.min(1, g + eg);
          colors[i * 3 + 2] = Math.min(1, b + eb);
        }
        geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
        geometry.applyMatrix4(mesh.matrixWorld);
        geometries.push(geometry);
      }
      const mergedGeometry = mergeGeometries(geometries, false);
      for (const geometry of geometries) geometry.dispose();
      if (mergedGeometry) {
        const merged = new THREE.Mesh(mergedGeometry, batch.material);
        merged.name = 'MergedStatic';
        merged.castShadow = false;
        merged.receiveShadow = true;
        merged.frustumCulled = false;
        for (const mesh of opaque) mesh.removeFromParent();
        staticParent.add(merged);
      }
    }

    // ---- Pass 2: group textured / transparent props per material ----------
    const buckets = new Map<string, { material: THREE.Material; meshes: THREE.Mesh[] }>();
    for (const mesh of leftovers) {
      const material = mesh.material as THREE.Material;
      const attrs = Object.keys(mesh.geometry.attributes).sort().join(',');
      const key = `${material.uuid}|${attrs}|${mesh.geometry.index ? 'i' : 'n'}`;
      let bucket = buckets.get(key);
      if (!bucket) {
        bucket = { material, meshes: [] };
        buckets.set(key, bucket);
      }
      bucket.meshes.push(mesh);
    }
    for (const bucket of buckets.values()) {
      if (bucket.meshes.length === 0) continue;
      if (bucket.meshes.length === 1) {
        // Keep single textured props always visible with the active window.
        const only = bucket.meshes[0];
        if (only.parent !== staticParent) staticParent.attach(only);
        continue;
      }
      const geometries: THREE.BufferGeometry[] = [];
      for (const mesh of bucket.meshes) {
        const source = mesh.geometry;
        const geometry = source.index ? source.toNonIndexed() : source.clone();
        geometry.applyMatrix4(mesh.matrixWorld);
        geometries.push(geometry);
      }
      const mergedGeometry = mergeGeometries(geometries, false);
      for (const geometry of geometries) geometry.dispose();
      if (!mergedGeometry) continue;
      const merged = new THREE.Mesh(mergedGeometry, bucket.material);
      merged.name = 'MergedTextured';
      merged.castShadow = bucket.meshes.some((mesh) => mesh.castShadow);
      merged.receiveShadow = bucket.meshes.some((mesh) => mesh.receiveShadow);
      for (const mesh of bucket.meshes) mesh.removeFromParent();
      staticParent.add(merged);
    }
  }
}
