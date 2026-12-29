import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { lowPolyGeometry } from './lowPoly';

export interface StaticGeometryBuildOptions {
  /** Root of the world scene graph; its matrix world is refreshed first. */
  worldRoot: THREE.Object3D;
  /** Subtrees that must not be touched (terrain chunks, global water/instances). */
  skipRoots: ReadonlySet<THREE.Object3D>;
  /** Objects and subtrees that stay separate (resources, enemies, animated props). */
  exclude: ReadonlySet<THREE.Object3D>;
  /** Shared vertex-colour material for merged static meshes outside chunks. */
  staticMaterial: THREE.Material;
  /** Always-visible parent that receives merged static meshes outside a chunk. */
  staticParent: THREE.Object3D;
  /** Reports merged chunk meshes with each source mesh's vertex range. */
  onOpaqueMerged?: (
    chunk: THREE.Object3D | null,
    merged: THREE.Mesh,
    offsets: Map<THREE.Mesh, { start: number; count: number }>,
  ) => void;
}

/** Tiny decorative meshes below this size are dropped to keep triangle counts low. */
const MIN_DETAIL_SIZE = 0.4;
const MIN_DETAIL_VOLUME = 0.018;

/** Shared wind clock for merged static tree canopies (updated once per frame). */
export const staticWindUniform = { value: 0 };

const ATLAS_TILE = 128;
const ATLAS_PAD = 2;
const ATLAS_CELL = ATLAS_TILE + ATLAS_PAD * 2;

/**
 * Merges static, non-interactive world geometry into ONE draw per map square.
 * Opaque props, wood-textured props and stone-textured props share one canvas
 * atlas material, so each active chunk costs a single draw call. Props outside
 * the 3x3 streaming window cost nothing. Tiny bolts, brackets and caps are
 * dropped. Resources, enemies and animated props stay separate.
 */
export class StaticGeometryBuilder {
  constructor(private readonly options: StaticGeometryBuildOptions) {}

  build(): void {
    const { worldRoot, skipRoots, exclude, staticMaterial, staticParent, onOpaqueMerged } = this.options;
    worldRoot.updateMatrixWorld(true);

    const staySeparate = (object: THREE.Object3D): boolean => {
      let current: THREE.Object3D | null = object;
      while (current) {
        if (current === worldRoot) break;
        if (skipRoots.has(current) || exclude.has(current)) return true;
        // Roof cutaways must stay separate so hiding roofGroup / isRoof meshes
        // (and restoring them when the hero leaves) actually works at runtime.
        if (current.userData?.isRoof === true) return true;
        // Individually textured props (e.g. painted teepee cones) keep their own
        // canvas texture instead of being squeezed into the shared 128px atlas.
        if (current.userData?.noStaticMerge === true) return true;
        current = current.parent;
      }
      return object.name.startsWith('Land-');
    };

    const chunkParentOf = (object: THREE.Object3D): THREE.Object3D | null => {
      let current: THREE.Object3D = object;
      while (current.parent && current.parent !== worldRoot) current = current.parent;
      return current.name.startsWith('chunk_') ? current : null;
    };

    const opaqueByChunk = new Map<THREE.Object3D | null, THREE.Mesh[]>();
    // Double-sided opaque props (merged GLB trees) render in their own batch so
    // canopies never look see-through without making the whole static world double-sided.
    const doubleSidedByChunk = new Map<THREE.Object3D | null, THREE.Mesh[]>();
    const leftoversByChunk = new Map<THREE.Object3D | null, THREE.Mesh[]>();
    const push = (map: Map<THREE.Object3D | null, THREE.Mesh[]>, key: THREE.Object3D | null, mesh: THREE.Mesh): void => {
      const list = map.get(key);
      if (list) list.push(mesh);
      else map.set(key, [mesh]);
    };
    const tiny: THREE.Mesh[] = [];
    const box = new THREE.Box3();
    const size = new THREE.Vector3();
    const keepDetail = (object: THREE.Object3D): boolean => {
      if (object.userData.keepDetail === true) return true;
      let parent = object.parent;
      while (parent && parent !== worldRoot) {
        if (parent.name.startsWith('Building-')) return true;
        parent = parent.parent;
      }
      return false;
    };
    worldRoot.traverse((object) => {
      if (!(object instanceof THREE.Mesh) || object instanceof THREE.InstancedMesh) return;
      if (Array.isArray(object.material)) return;
      if (staySeparate(object)) return;
      const geometry = object.geometry;
      if (geometry) {
        geometry.computeBoundingBox();
        if (geometry.boundingBox) {
          box.copy(geometry.boundingBox).applyMatrix4(object.matrixWorld);
          box.getSize(size);
          const maxDim = Math.max(size.x, size.y, size.z);
          const volume = size.x * size.y * size.z;
          if (!keepDetail(object) && (maxDim < MIN_DETAIL_SIZE || volume < MIN_DETAIL_VOLUME)) {
            tiny.push(object);
            return;
          }
        }
      }
      const chunk = chunkParentOf(object);
      const mat = object.material as THREE.MeshLambertMaterial & { isMeshStandardMaterial?: boolean };
      const preservePbr = mat.userData?.preservePbr === true || mat.isMeshStandardMaterial === true;
      if (preservePbr || mat.transparent || (mat.opacity ?? 1) < 0.985) push(leftoversByChunk, chunk, object);
      else if (mat.side === THREE.DoubleSide) push(doubleSidedByChunk, chunk, object);
      else push(opaqueByChunk, chunk, object);
    });
    // Drop tiny decorative meshes completely so they add no draw calls or triangles.
    for (const mesh of tiny) mesh.removeFromParent();

    // ---- Shared canvas atlas: wood + stone + white --------------------------
    const mapLayers = new Map<string, { map: THREE.Texture; canvas: CanvasImageSource }>();
    for (const list of [...opaqueByChunk.values(), ...doubleSidedByChunk.values()]) {
      for (const mesh of list) {
        const mat = mesh.material as THREE.MeshLambertMaterial;
        const map = mat.map;
        if (!map || mapLayers.has(map.uuid)) continue;
        const image = map.image as CanvasImageSource | undefined;
        if (image) mapLayers.set(map.uuid, { map, canvas: image });
      }
    }
    const tiles = mapLayers.size + 1;
    const whiteLayer = mapLayers.size;
    const atlasCanvas = document.createElement('canvas');
    atlasCanvas.width = tiles * ATLAS_CELL;
    atlasCanvas.height = ATLAS_CELL;
    const actx = atlasCanvas.getContext('2d');
    if (actx) {
      actx.fillStyle = '#ffffff';
      actx.fillRect(0, 0, atlasCanvas.width, atlasCanvas.height);
      let layer = 0;
      for (const entry of mapLayers.values()) {
        const cellX = layer * ATLAS_CELL;
        // Draw the tile 3x3 around the cell so its padding wraps seamlessly.
        // Clip to this cell so copies never spill into neighbouring layers.
        actx.save();
        actx.beginPath();
        actx.rect(cellX, 0, ATLAS_CELL, ATLAS_CELL);
        actx.clip();
        for (let oy = -1; oy <= 1; oy++) {
          for (let ox = -1; ox <= 1; ox++) {
            actx.drawImage(
              entry.canvas,
              cellX + ATLAS_PAD + ox * ATLAS_TILE,
              ATLAS_PAD + oy * ATLAS_TILE,
              ATLAS_TILE,
              ATLAS_TILE,
            );
          }
        }
        actx.restore();
        layer += 1;
      }
    }
    const atlasTexture = new THREE.CanvasTexture(atlasCanvas);
    atlasTexture.colorSpace = THREE.SRGBColorSpace;
    atlasTexture.wrapS = THREE.ClampToEdgeWrapping;
    atlasTexture.wrapT = THREE.ClampToEdgeWrapping;
    atlasTexture.generateMipmaps = false;
    atlasTexture.minFilter = THREE.LinearFilter;
    atlasTexture.magFilter = THREE.LinearFilter;
    atlasTexture.anisotropy = 1;
    atlasTexture.needsUpdate = true;
    const atlasMaterial = new THREE.MeshLambertMaterial({
      map: atlasTexture,
      vertexColors: true,
    });
    const atlasPadUniform = ATLAS_PAD / ATLAS_TILE;
    atlasMaterial.onBeforeCompile = (shader) => {
      shader.uniforms.atlasTiles = { value: tiles };
      shader.uniforms.atlasPad = { value: atlasPadUniform };
      shader.uniforms.uWindTime = staticWindUniform;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uWindTime;\nattribute float atlasLayer;\nattribute float windWeight;\nvarying float vAtlasLayer;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\n#if defined(USE_INSTANCING) || NUM_DIR_LIGHTS >= 0\n#endif\ntransformed.x += sin(uWindTime * 1.4 + position.x * 0.3 + position.z * 0.2) * 0.16 * windWeight;\ntransformed.z += cos(uWindTime * 1.05 + position.z * 0.27) * 0.06 * windWeight;\nvAtlasLayer = atlasLayer;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform float atlasTiles;\nuniform float atlasPad;\nvarying float vAtlasLayer;')
        .replace(
          '#include <map_fragment>',
          [
            '#ifdef USE_MAP',
            '  vec2 wrUv = fract( vMapUv );',
            '  float wrCellU = 1.0 + 2.0 * atlasPad;',
            '  vec2 wrAtlasUv = vec2( ( vAtlasLayer * wrCellU + atlasPad + wrUv.x ) / ( atlasTiles * wrCellU ), ( atlasPad + wrUv.y ) / wrCellU );',
            '  vec4 sampledDiffuseColor = texture2D( map, wrAtlasUv );',
            '  diffuseColor *= sampledDiffuseColor;',
            '#endif',
          ].join('\n'),
        );
    };
    atlasMaterial.customProgramCacheKey = () => 'wayward-static-atlas-v2';

    const bake = new THREE.Color();
    const sourceColor = new THREE.Color();

    // ---- One merged static mesh per map square --------------------------------
    const buildMerged = (chunk: THREE.Object3D | null, meshes: THREE.Mesh[], material: THREE.Material = atlasMaterial): void => {
      const geometries: THREE.BufferGeometry[] = [];
      const offsets = new Map<THREE.Mesh, { start: number; count: number }>();
      let vertexCursor = 0;
      for (const mesh of meshes) {
        const mat = mesh.material as THREE.MeshLambertMaterial;
        const base = mat.color ?? bake.setRGB(1, 1, 1);
        const emissive = mat.emissive;
        const glow = emissive ? (mat.emissiveIntensity ?? 1) * 0.45 : 0;
        const er = emissive ? emissive.r * glow : 0;
        const eg = emissive ? emissive.g * glow : 0;
        const eb = emissive ? emissive.b * glow : 0;
        const mapLayer = mat.map && mapLayers.has(mat.map.uuid)
          ? Array.from(mapLayers.keys()).indexOf(mat.map.uuid)
          : whiteLayer;
        const source = lowPolyGeometry(mesh.geometry);
        const geometry = source.index ? source.toNonIndexed() : source.clone();
        geometry.morphAttributes = {};
        geometry.morphTargetsRelative = false;
        for (const name of Object.keys(geometry.attributes)) {
          if (name !== 'position' && name !== 'normal' && name !== 'uv' && name !== 'color') geometry.deleteAttribute(name);
        }
        if (!geometry.getAttribute('normal')) geometry.computeVertexNormals();
        const position = geometry.getAttribute('position');
        const uv = geometry.getAttribute('uv');
        if (!uv) geometry.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(position.count * 2), 2));
        const layers = new Float32Array(position.count);
        layers.fill(mapLayer);
        geometry.setAttribute('atlasLayer', new THREE.BufferAttribute(layers, 1));
        // Sway weight: resource tree canopies bend from the upper trunk upward;
        // every other static prop stays rigid.
        const winds = new Float32Array(position.count);
        if (mesh.name.startsWith('Resource-tree')) {
          for (let i = 0; i < position.count; i++) {
            winds[i] = Math.max(0, Math.min(1, (position.getY(i) - 0.85) / 3.2));
          }
        }
        geometry.setAttribute('windWeight', new THREE.BufferAttribute(winds, 1));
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
        offsets.set(mesh, { start: vertexCursor, count: position.count });
        vertexCursor += position.count;
        geometries.push(geometry);
      }
      const mergedGeometry = mergeGeometries(geometries, false);
      for (const geometry of geometries) geometry.dispose();
      if (!mergedGeometry) return;
      const merged = new THREE.Mesh(mergedGeometry, material);
      merged.name = material === atlasMaterial ? 'MergedStatic' : 'MergedStaticDoubleSided';
      merged.castShadow = false;
      merged.receiveShadow = true;
      merged.frustumCulled = false;
      merged.userData.atlasWhiteLayer = whiteLayer;
      for (const mesh of meshes) mesh.removeFromParent();
      (chunk ?? staticParent).add(merged);
      onOpaqueMerged?.(chunk, merged, offsets);
    };
    for (const [chunk, meshes] of opaqueByChunk) buildMerged(chunk, meshes);
    if (doubleSidedByChunk.size > 0) {
      const atlasDoubleMaterial = atlasMaterial.clone();
      atlasDoubleMaterial.onBeforeCompile = atlasMaterial.onBeforeCompile;
      atlasDoubleMaterial.side = THREE.DoubleSide;
      atlasDoubleMaterial.customProgramCacheKey = () => 'wayward-static-atlas-v2-double';
      for (const [chunk, meshes] of doubleSidedByChunk) buildMerged(chunk, meshes, atlasDoubleMaterial);
    }

    // ---- Pass 2: group transparent props per chunk + material ---------------
    for (const [chunk, list] of leftoversByChunk) {
      const buckets = new Map<string, { material: THREE.Material; meshes: THREE.Mesh[] }>();
      for (const mesh of list) {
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
          const only = bucket.meshes[0];
          const target = chunk ?? staticParent;
          if (only.parent !== target) target.attach(only);
          continue;
        }
        const geometries: THREE.BufferGeometry[] = [];
        for (const mesh of bucket.meshes) {
          const source = lowPolyGeometry(mesh.geometry);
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
        (chunk ?? staticParent).add(merged);
      }
    }
    void staticMaterial;
  }
}
