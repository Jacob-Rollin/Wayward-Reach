import * as THREE from 'three';

/**
 * Natural fallback colour for props that arrive without a vertex colour
 * attribute. Keeps instanced logs/fences/pebbles/tufts from rendering white.
 */
export function naturalFallbackColor(name: string): number {
  const s = (name || '').toLowerCase();
  if (/pebble|borderstone|granite|stone.*border|rubble|boulder|rock|quarry|crag/.test(s)) return 0x64748b;
  if (/grass|tuft|foliage|meadow|leaf|leaves|canopy|crop/.test(s)) return 0x3d8c2e;
  if (/blade|sword|greatsword|battleaxe|axe|dagger|spear|anvil|iron|steel|shield|pick|shovel/.test(s)) return 0x94a3b8;
  if (/fence|log|campfire|seat|bench|table|chair|crate|barrel|rack|bookcase|shelf|wood|trunk|bark|ladder|cart|wagon|chest|bow|quiver/.test(s)) {
    return 0x854d27;
  }
  if (/trim|gold|bronze|hilt|crossguard|pommel|buckle|lantern|lamp|torch|hearth|brazier|candle|glow/.test(s)) return 0xd97706;
  return 0x854d27;
}

function fixTexture(texture: THREE.Texture | null | undefined, srgb: boolean): void {
  if (!texture) return;
  const wanted = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  if (texture.colorSpace !== wanted) {
    texture.colorSpace = wanted;
    texture.needsUpdate = true;
  }
}

/**
 * Global material audit for every loaded GLB mesh and InstancedMesh pool.
 * - Clears `vertexColors` when geometry has no colour attribute.
 * - Assigns a rich natural base colour instead of uninitialized white.
 * - Populates instanceColor for every instance when a batch has none.
 * - Marks diffuse/albedo maps sRGB and normal/roughness maps linear.
 */
export function auditNaturalMaterials(root: THREE.Object3D): void {
  root.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;
    const geometry = object.geometry;
    const hasVertexColor = Boolean(geometry?.getAttribute('color'));
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    const fallback = naturalFallbackColor(`${object.name} ${object.parent?.name ?? ''}`);
    const isOreBatch = /^Ore(Boulders|Crystals)-/.test(object.name) || materials.some((mat) => mat?.name === 'OreBoulderRocks011');
    const isGraniteRock = materials.some((mat) => mat?.name === 'WeatheredGraniteRocks011');
    for (const material of materials) {
      if (!material) continue;
      // Ore boulders keep the exact Rocks011 PBR tint/normalScale, and ore crystals
      // keep their exact tier metallic colours, free of generic fallback overrides.
      if (isOreBatch || isGraniteRock) continue;
      const mat = material as THREE.MeshLambertMaterial & {
        normalMap?: THREE.Texture | null;
        roughnessMap?: THREE.Texture | null;
        metalnessMap?: THREE.Texture | null;
        aoMap?: THREE.Texture | null;
        normalScale?: THREE.Vector2;
      };
      fixTexture(mat.map, true);
      fixTexture((mat as unknown as { emissiveMap?: THREE.Texture | null }).emissiveMap, true);
      fixTexture((mat as unknown as { alphaMap?: THREE.Texture | null }).alphaMap, false);
      fixTexture(mat.normalMap, false);
      fixTexture(mat.roughnessMap, false);
      if (mat.metalnessMap) fixTexture(mat.metalnessMap, false);
      if (mat.aoMap) fixTexture(mat.aoMap, false);
      if (mat.normalMap && mat.normalScale) {
        mat.normalScale.set(0.4, 0.4);
      }
      if (mat.vertexColors === true && !hasVertexColor) {
        mat.vertexColors = false;
        if (mat.color && mat.color.getHex() === 0xffffff) {
          mat.color.setHex(fallback);
        }
        mat.needsUpdate = true;
      }
      // Explicit metallic & wood fallback when no diffuse map is loaded.
      if (!mat.map || !(mat.map as THREE.Texture).image) {
        const label = `${object.name} ${object.parent?.name ?? ''}`.toLowerCase();
        const std = mat as unknown as THREE.MeshStandardMaterial;
        if (/blade|sword|greatsword|battleaxe|axe|dagger|spear|pick|arrow|anvil|iron|steel|cauldron|chain/.test(label)) {
          mat.color?.setHex(0x94a3b8);
          if ('metalness' in std) { std.metalness = 0.6; std.roughness = 0.32; }
          (std as unknown as { metalness?: number }).metalness = 0.6;
          (std as unknown as { roughness?: number }).roughness = 0.32;
        } else if (/hilt|crossguard|pommel|guard|boss|buckle|trim/.test(label)) {
          mat.color?.setHex(0xd97706);
          if ('metalness' in std) { std.metalness = 0.65; std.roughness = 0.35; }
          (std as unknown as { metalness?: number }).metalness = 0.65;
          (std as unknown as { roughness?: number }).roughness = 0.35;
        } else if (/boulder|rubble|rock|quarry|crag|granite/.test(label)) {
          mat.color?.setHex(0x64748b);
          (std as unknown as { metalness?: number }).metalness = 0.05;
          (std as unknown as { roughness?: number }).roughness = 0.88;
        } else if (/handle|haft|rack|shield|bow|barrel|crate|plank|wood|staff|tool|table|bench|chest|quiver/.test(label)) {
          mat.color?.setHex(0x854d27);
          if ('metalness' in std) { std.metalness = 0.05; std.roughness = 0.72; }
          (std as unknown as { metalness?: number }).metalness = 0.05;
          (std as unknown as { roughness?: number }).roughness = 0.72;
        } else if (mat.color && mat.color.getHex() === 0xffffff && !(mat.vertexColors === true && hasVertexColor)) {
          // Vertex-coloured meshes already carry their own palette; keep the
          // material white so their colours are not multiplied dark.
          mat.color.setHex(fallback);
        }
        mat.needsUpdate = true;
      }
    }
    if (object instanceof THREE.InstancedMesh && !isOreBatch) {
      const material = (Array.isArray(object.material) ? object.material[0] : object.material) as THREE.MeshLambertMaterial | undefined;
      if (!object.instanceColor) {
        const color = new THREE.Color(fallback);
        for (let i = 0; i < object.count; i++) object.setColorAt(i, color);
      }
      if (object.instanceColor) {
        object.instanceColor.setUsage(THREE.StaticDrawUsage);
        object.instanceColor.needsUpdate = true;
      }
      if (material && material.vertexColors === true && !hasVertexColor) {
        material.vertexColors = false;
        material.needsUpdate = true;
      }
    }
  });
}
