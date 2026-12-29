import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { World } from '../game/World';
import { CHUNK_GRID, chunkIndexAt, chunkKey } from './chunks/chunkGrid';

/**
 * Builds an editable `world.glb` of the overworld static map (terrain, water,
 * roads, buildings, stations, props, trees and rocks). It rebuilds the world in
 * "editable" mode, where nothing is merged or streamed, so every building,
 * prop, tree and rock is its own named object that can be moved in the
 * three.js editor. Grass tufts, blob contact shadows, enemies, bosses,
 * livestock and dungeon interiors are intentionally left out.
 */

export interface WorldExportStats {
  bytes: number;
  objects: number;
  meshes: number;
  triangles: number;
  materials: number;
  textures: number;
  chunks: Record<string, number>;
}

export interface WorldExportOptions {
  /** When set, the GLB is POSTed to this URL (used by local tooling). */
  uploadUrl?: string;
  /** Largest embedded texture edge in pixels. Default 512. */
  maxTextureSize?: number;
}

export interface WorldExportResult {
  buffer: ArrayBuffer;
  stats: WorldExportStats;
}

const SKIP_UNIT_NAMES = new Set([
  'DungeonRoot',
  'LivestockPasture',
  'ContactShadows',
  'Fireflies',
  'FireSparks',
]);

class UniqueNamer {
  private readonly used = new Set<string>();

  claim(raw: string): string {
    const base = raw.trim().replace(/[^A-Za-z0-9_.-]+/g, '_') || 'Object';
    if (!this.used.has(base)) {
      this.used.add(base);
      return base;
    }
    let index = 2;
    while (this.used.has(`${base}_${index}`)) index += 1;
    const name = `${base}_${index}`;
    this.used.add(name);
    return name;
  }
}

type AnyMaterial = THREE.Material & {
  color?: THREE.Color;
  emissive?: THREE.Color;
  emissiveIntensity?: number;
  map?: THREE.Texture | null;
  vertexColors?: boolean;
};

class MaterialRegistry {
  readonly bySource = new Map<THREE.Material, THREE.Material>();
  readonly bySourceVertexColor = new Map<THREE.Material, THREE.Material>();
  readonly bySignature = new Map<string, THREE.Material>();
  readonly usedMaterials = new Set<THREE.Material>();
  readonly usedTextures = new Map<string, THREE.Texture>();

  get(source: THREE.Material | THREE.Material[], forceVertexColors = false): THREE.Material | THREE.Material[] {
    if (Array.isArray(source)) return source.map((material) => this.get(material, forceVertexColors) as THREE.Material);
    const cache = forceVertexColors ? this.bySourceVertexColor : this.bySource;
    const cached = cache.get(source);
    if (cached) return cached;
    const cloned = source.clone() as AnyMaterial;
    if (forceVertexColors) cloned.vertexColors = true;
    // Custom shader hooks do not survive glTF; drop them.
    cloned.onBeforeCompile = () => {};
    const signature = [
      cloned.type,
      cloned.color ? cloned.color.getHexString() : '-',
      cloned.map ? cloned.map.uuid : '-',
      cloned.emissive ? cloned.emissive.getHexString() : '-',
      cloned.emissiveIntensity ?? '-',
      cloned.opacity,
      cloned.transparent,
      cloned.side,
      cloned.vertexColors === true,
      cloned.depthWrite,
      cloned.alphaTest,
    ].join('|');
    let canonical = this.bySignature.get(signature);
    if (!canonical) {
      canonical = cloned;
      this.bySignature.set(signature, canonical);
    }
    cache.set(source, canonical);
    this.usedMaterials.add(canonical);
    const map = (canonical as AnyMaterial).map;
    if (map) this.usedTextures.set(map.uuid, map);
    return canonical;
  }
}

interface ExportContext {
  excludedRoots: ReadonlySet<THREE.Object3D>;
  materials: MaterialRegistry;
}

function copyTransform(from: THREE.Object3D, to: THREE.Object3D): void {
  to.position.copy(from.position);
  to.quaternion.copy(from.quaternion);
  to.scale.copy(from.scale);
  to.matrixAutoUpdate = true;
}

/** Turns an InstancedMesh (fences, floor aprons) into one static mesh. */
function bakeInstancedMesh(mesh: THREE.InstancedMesh, ctx: ExportContext): THREE.Mesh | null {
  const geometry = mesh.geometry;
  if (!geometry || !geometry.getAttribute('position') || mesh.count === 0) return null;
  const base = geometry.index ? geometry.toNonIndexed() : geometry.clone();
  for (const name of Object.keys(base.attributes)) {
    if (name !== 'position' && name !== 'normal' && name !== 'uv' && name !== 'color') base.deleteAttribute(name);
  }
  if (!base.getAttribute('normal')) base.computeVertexNormals();
  const parentInverse = new THREE.Matrix4();
  if (mesh.parent) parentInverse.copy(mesh.parent.matrixWorld).invert();
  const instanceMatrix = new THREE.Matrix4();
  const localMatrix = new THREE.Matrix4();
  const instanceColor = new THREE.Color();
  const pieces: THREE.BufferGeometry[] = [];
  const hasInstanceColor = mesh.instanceColor !== null && mesh.instanceColor !== undefined;
  for (let i = 0; i < mesh.count; i++) {
    mesh.getMatrixAt(i, instanceMatrix);
    localMatrix.copy(parentInverse).multiply(mesh.matrixWorld).multiply(instanceMatrix);
    const piece = base.clone();
    piece.applyMatrix4(localMatrix);
    if (hasInstanceColor) {
      mesh.getColorAt(i, instanceColor);
      const position = piece.getAttribute('position');
      const existing = piece.getAttribute('color');
      const colors = new Float32Array(position.count * 3);
      for (let v = 0; v < position.count; v++) {
        colors[v * 3] = instanceColor.r * (existing ? existing.getX(v) : 1);
        colors[v * 3 + 1] = instanceColor.g * (existing ? existing.getY(v) : 1);
        colors[v * 3 + 2] = instanceColor.b * (existing ? existing.getZ(v) : 1);
      }
      piece.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    }
    pieces.push(piece);
  }
  const merged = mergeGeometries(pieces, false);
  for (const piece of pieces) piece.dispose();
  base.dispose();
  if (!merged) return null;
  const vertexColors = hasInstanceColor || merged.getAttribute('color') !== undefined;
  const material = ctx.materials.get(mesh.material, vertexColors);
  const baked = new THREE.Mesh(merged, material);
  baked.visible = true;
  baked.castShadow = mesh.castShadow;
  baked.receiveShadow = mesh.receiveShadow;
  return baked;
}

function cloneForExport(
  source: THREE.Object3D,
  ctx: ExportContext,
  parentLabel: string,
  siblingIndex: number,
  nameOverride?: string,
): THREE.Object3D | null {
  if (!source.visible) return null;
  if (ctx.excludedRoots.has(source)) return null;
  const candidate = source as THREE.Object3D & {
    isLight?: boolean;
    isSprite?: boolean;
    isBone?: boolean;
    isLine?: boolean;
    isPoints?: boolean;
  };
  if (candidate.isLight || candidate.isSprite || candidate.isBone || candidate.isLine || candidate.isPoints) return null;
  // Skip anything whose ancestor is an excluded dynamic root.
  for (let parent = source.parent; parent; parent = parent.parent) {
    if (ctx.excludedRoots.has(parent)) return null;
  }

  if (source instanceof THREE.InstancedMesh) {
    const baked = bakeInstancedMesh(source, ctx);
    if (!baked) return null;
    baked.name = nameOverride ?? (source.name || `${parentLabel}_${siblingIndex}`);
    return baked;
  }

  if (source instanceof THREE.Mesh) {
    const geometry = source.geometry;
    if (!geometry || !geometry.getAttribute('position')) return null;
    const mesh = new THREE.Mesh(geometry, ctx.materials.get(source.material));
    mesh.name = nameOverride ?? (source.name || `${parentLabel}_${siblingIndex}`);
    copyTransform(source, mesh);
    mesh.visible = true;
    mesh.castShadow = source.castShadow;
    mesh.receiveShadow = source.receiveShadow;
    mesh.renderOrder = source.renderOrder;
    source.children.forEach((child, index) => {
      const cloned = cloneForExport(child, ctx, mesh.name, index + 1);
      if (cloned) mesh.add(cloned);
    });
    return mesh;
  }

  const group = new THREE.Group();
  group.name = nameOverride ?? (source.name || `${parentLabel}_${siblingIndex}`);
  copyTransform(source, group);
  group.visible = true;
  source.children.forEach((child, index) => {
    const cloned = cloneForExport(child, ctx, group.name, index + 1);
    if (cloned) group.add(cloned);
  });
  if (group.children.length === 0) return null;
  return group;
}

function fallbackUnitName(unit: THREE.Object3D, counter: number): string {
  if (unit instanceof THREE.Mesh) {
    const geometry = unit.geometry as THREE.BufferGeometry & { type?: string };
    const kind = (geometry?.type ?? 'Mesh').replace('Geometry', '');
    return `Prop-${kind}-${counter}`;
  }
  return `Prop-${counter}`;
}

function skipUnit(unit: THREE.Object3D, excludedRoots: ReadonlySet<THREE.Object3D>): boolean {
  if (SKIP_UNIT_NAMES.has(unit.name)) return true;
  if (excludedRoots.has(unit)) return true;
  if (!unit.visible) return true;
  const candidate = unit as THREE.Object3D & { isLight?: boolean; isSprite?: boolean; isPoints?: boolean; isLine?: boolean };
  if (candidate.isLight || candidate.isSprite || candidate.isPoints || candidate.isLine) return true;
  return false;
}

/** Builds the grouped, cleaned export hierarchy from an editable World. */
export function createEditableExportRoot(world: World, materials: MaterialRegistry = new MaterialRegistry()): THREE.Group {
  const source = world.sceneRoot;
  source.updateMatrixWorld(true);
  const excludedRoots = new Set<THREE.Object3D>();
  for (const root of world.gltfDynamicRoots) excludedRoots.add(root);
  const ctx: ExportContext = { excludedRoots, materials };
  const namer = new UniqueNamer();

  const exportRoot = new THREE.Group();
  exportRoot.name = 'WaywardReach';

  const chunkGroups: THREE.Group[] = [];
  for (let row = 0; row < CHUNK_GRID; row++) {
    for (let col = 0; col < CHUNK_GRID; col++) {
      const group = new THREE.Group();
      group.name = chunkKey(col, row);
      chunkGroups[row * CHUNK_GRID + col] = group;
    }
  }
  const terrainOut = new THREE.Group();
  terrainOut.name = 'GlobalTerrain';

  const box = new THREE.Box3();
  const center = new THREE.Vector3();
  const chunkTargetFor = (unit: THREE.Object3D): THREE.Group => {
    box.setFromObject(unit);
    if (box.isEmpty()) return chunkGroups[0];
    box.getCenter(center);
    return chunkGroups[chunkIndexAt(center.x, center.z)];
  };

  let counter = 0;
  const place = (unit: THREE.Object3D, target: THREE.Group): void => {
    if (skipUnit(unit, excludedRoots)) return;
    counter += 1;
    const name = namer.claim(unit.name || fallbackUnitName(unit, counter));
    const cloned = cloneForExport(unit, ctx, target.name, target.children.length + 1, name);
    if (!cloned) return;
    target.add(cloned);
  };

  const chunkGroupSet = new Set<THREE.Object3D>(world.chunks.map((chunk) => chunk.group));
  let terrainRoot: THREE.Object3D | undefined;
  let globalProps: THREE.Object3D | undefined;
  for (const child of source.children) {
    if (child.name === 'GlobalTerrain') terrainRoot = child;
    else if (child.name === 'GlobalProps') globalProps = child;
  }

  if (terrainRoot) {
    for (const child of [...terrainRoot.children]) place(child, terrainOut);
  }
  if (globalProps) {
    for (const child of [...globalProps.children]) {
      if (skipUnit(child, excludedRoots)) continue;
      place(child, chunkTargetFor(child));
    }
  }
  for (const chunk of world.chunks) {
    for (const child of [...chunk.group.children]) place(child, chunkGroups[chunk.index]);
  }
  for (const child of [...source.children]) {
    if (child === terrainRoot || child === globalProps || chunkGroupSet.has(child)) continue;
    if (skipUnit(child, excludedRoots)) continue;
    place(child, chunkTargetFor(child));
  }

  exportRoot.add(terrainOut);
  for (const group of chunkGroups) exportRoot.add(group);
  return exportRoot;
}

function collectStats(root: THREE.Object3D, registry: MaterialRegistry, bytes: number): WorldExportStats {
  let objects = 0;
  let meshes = 0;
  let triangles = 0;
  root.traverse((object) => {
    objects += 1;
    if (!(object instanceof THREE.Mesh)) return;
    meshes += 1;
    const geometry = object.geometry;
    if (!geometry) return;
    const position = geometry.getAttribute('position');
    if (!position) return;
    const index = geometry.getIndex();
    triangles += Math.round((index ? index.count : position.count) / 3);
  });
  const chunks: Record<string, number> = {};
  for (const child of root.children) {
    if (child.name.startsWith('chunk_')) chunks[child.name] = child.children.length;
  }
  return {
    bytes,
    objects,
    meshes,
    triangles,
    materials: registry.usedMaterials.size,
    textures: registry.usedTextures.size,
    chunks,
  };
}

function downloadGlb(data: ArrayBuffer, filename: string): void {
  const blob = new Blob([data], { type: 'model/gltf-binary' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 5000);
}

/**
 * Builds `world.glb` from the current procedural map. By default the browser
 * downloads the file; with `uploadUrl` the bytes are POSTed instead.
 */
export async function buildWorldGlb(options: WorldExportOptions = {}): Promise<WorldExportResult> {
  const scene = new THREE.Scene();
  const world = new World(scene, { editable: true });
  try {
    const materials = new MaterialRegistry();
    const exportRoot = createEditableExportRoot(world, materials);
    const exporter = new GLTFExporter();
    const parsed = await exporter.parseAsync(exportRoot, {
      binary: true,
      onlyVisible: false,
      maxTextureSize: options.maxTextureSize ?? 512,
    });
    const buffer = parsed as ArrayBuffer;
    const stats = collectStats(exportRoot, materials, buffer.byteLength);
    if (options.uploadUrl) {
      const response = await fetch(options.uploadUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'model/gltf-binary' },
        body: buffer,
      });
      if (!response.ok) throw new Error(`world.glb upload failed: HTTP ${response.status}`);
    } else {
      downloadGlb(buffer, 'world.glb');
    }
    return { buffer, stats };
  } finally {
    scene.remove(world.sceneRoot);
  }
}

