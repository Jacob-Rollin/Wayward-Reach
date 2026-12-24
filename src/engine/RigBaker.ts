import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { applyRimLighting } from '../game/Character';

/**
 * Collapses every rigid group of a character rig into one vertex-coloured mesh
 * per animated group. Groups themselves stay intact so walk/attack animation
 * still moves limbs, heads and weapons. Non-opaque helper meshes (warning
 * rings, telegraphs) are left untouched.
 */
export function bakeRigidGroups(root: THREE.Object3D, material?: THREE.MeshStandardMaterial): THREE.MeshStandardMaterial {
  const skinMat = material ?? new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.82,
    metalness: 0.04,
    flatShading: true,
  });
  // Enemies and bosses get the same subtle cool Fresnel rim as the hero.
  applyRimLighting(skinMat, 0xb6e2ff, 0.2);
  const groups: THREE.Object3D[] = [];
  root.traverse((object) => {
    if (object !== root) groups.push(object);
  });
  const bake = new THREE.Color();
  const sourceColor = new THREE.Color();
  for (const group of groups) {
    const meshes: THREE.Mesh[] = [];
    for (const child of group.children) {
      if (!(child instanceof THREE.Mesh) || child instanceof THREE.InstancedMesh) continue;
      if (Array.isArray(child.material)) continue;
      const mat = child.material as THREE.MeshStandardMaterial;
      if (mat.transparent || (mat.opacity ?? 1) < 0.985 || !mat.color) continue;
      meshes.push(child);
    }
    if (meshes.length === 0) continue;
    const geometries: THREE.BufferGeometry[] = [];
    for (const mesh of meshes) {
      const mat = mesh.material as THREE.MeshStandardMaterial;
      const base = mat.color;
      const emissive = mat.emissive;
      const glow = emissive ? (mat.emissiveIntensity ?? 0) * 0.45 : 0;
      const source = mesh.geometry;
      const geometry = source.index ? source.toNonIndexed() : source.clone();
      for (const attr of Object.keys(geometry.attributes)) {
        if (attr !== 'position' && attr !== 'normal' && attr !== 'color') geometry.deleteAttribute(attr);
      }
      if (!geometry.getAttribute('normal')) geometry.computeVertexNormals();
      const count = geometry.getAttribute('position').count;
      const existing = geometry.getAttribute('color');
      const colors = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) {
        let r = base.r, g = base.g, b = base.b;
        if (existing) {
          sourceColor.setRGB(existing.getX(i), existing.getY(i), existing.getZ(i));
          r *= sourceColor.r; g *= sourceColor.g; b *= sourceColor.b;
        }
        colors[i * 3] = Math.min(1, r + (emissive ? emissive.r * glow : 0));
        colors[i * 3 + 1] = Math.min(1, g + (emissive ? emissive.g * glow : 0));
        colors[i * 3 + 2] = Math.min(1, b + (emissive ? emissive.b * glow : 0));
      }
      void bake;
      geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      mesh.updateMatrix();
      geometry.applyMatrix4(mesh.matrix);
      geometries.push(geometry);
    }
    const mergedGeometry = mergeGeometries(geometries, false);
    for (const geometry of geometries) geometry.dispose();
    if (!mergedGeometry) continue;
    const merged = new THREE.Mesh(mergedGeometry, skinMat);
    merged.name = 'RigPart';
    merged.castShadow = true;
    merged.receiveShadow = false;
    for (const mesh of meshes) mesh.removeFromParent();
    group.add(merged);
  }
  return skinMat;
}
