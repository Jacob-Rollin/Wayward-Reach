import * as THREE from 'three';
import { getMaxTextureAnisotropy } from './textures';

/**
 * 1K PBR texture library backed by public/textures/.
 * Textures are preloaded before world construction so the static atlas and
 * every merged building wall/floor can sample the real images synchronously.
 */
export type PbrTextureName = keyof typeof PBR_FILES;

export const PBR_FILES = {
  grassGround: 'grass_ground_diff_1k.jpg',
  sparseGrass: 'sparse_grass_diff_1k.jpg',
  mudForest: 'mud_forest_diff_1k.jpg',
  riverPebbles: 'dry_river_pebbles_diff_1k.jpg',
  ground054Color: 'Ground054_1K-JPG_Color.jpg',
  ground054Normal: 'Ground054_1K-JPG_NormalGL.jpg',
  ground054Rough: 'Ground054_1K-JPG_Roughness.jpg',
  paving070Color: 'PavingStones070_1K-JPG_Color.jpg',
  paving070Normal: 'PavingStones070_1K-JPG_NormalGL.jpg',
  paving070Rough: 'PavingStones070_1K-JPG_Roughness.jpg',
  paving138Color: 'PavingStones138_1K-JPG_Color.jpg',
  paving138Normal: 'PavingStones138_1K-JPG_NormalGL.jpg',
  paving138Rough: 'PavingStones138_1K-JPG_Roughness.jpg',
  farmSoil: 'farm_soil_diff_1k.jpg',
  rocksGround: 'rocks_ground_01_diff_1k.jpg',
  rocksGroundRough: 'rocks_ground_01_rough_1k.jpg',
  rockyTerrain: 'rocky_terrain_diff_1k.jpg',
  rocks011Color: 'Rocks011_1K-JPG_Color.jpg',
  rocks011Normal: 'Rocks011_1K-JPG_NormalGL.jpg',
  rocks011Rough: 'Rocks011_1K-JPG_Roughness.jpg',
  whitewashedBrick: 'whitewashed_brick_diff_1k.jpg',
  medievalRedBrick: 'medieval_red_brick_diff_1k.jpg',
  stackedBrick: 'stacked_brick_wall_diff_1k.jpg',
  japaneseStone: 'japanese_stone_wall_diff_1k.jpg',
  mossyBrick: 'mossy_brick_diff_1k.jpg',
  brokenBrick: 'broken_brick_wall_diff_1k.jpg',
  checkeredTiles: 'checkered_pavement_tiles_diff_1k.jpg',
  squareBrickFloor: 'square_brick_floor_diff_1k.jpg',
  brickFloor04: 'brick_floor_04_diff_1k.jpg',
  herringboneBrick: 'herringbone_brick_03_diff_1k.jpg',
  barkBrown: 'bark_brown_01_diff_1k.jpg',
  barkOak: 'polycham_oak_bark_01_diff_1k.jpg',
  barkPine: 'pine_bark_diff_1k.jpg',
  barkWillow: 'bark_willow_02_diff_1k.jpg',
  barkSycamore: 'japanese_sycamore_diff_1k.jpg',
  woodenBarrel: 'wooden_barrel_diff_1k.jpg',
  woodTable: 'wood_table_diff_1k.jpg',
  cedarPlanks: 'japanese_cedar_planks_diff_1k.jpg',
  garageDoor: 'wooden_garage_door_diff_1k.jpg',
  plankFlooring: 'plank_flooring_04_diff_1k.jpg',
  wornPlanks: 'worn_planks_diff_1k.jpg',
  weatheredTimber: 'weathered_planking_timber_diff_1k.jpg',
  tiles074Color: 'Tiles074_1K-JPG_Color.jpg',
  tiles074Normal: 'Tiles074_1K-JPG_NormalGL.jpg',
  tiles074Rough: 'Tiles074_1K-JPG_Roughness.jpg',
  tiles101Color: 'Tiles101_1K-JPG_Color.jpg',
  tiles101Normal: 'Tiles101_1K-JPG_NormalGL.jpg',
  tiles101Rough: 'Tiles101_1K-JPG_Roughness.jpg',
  tiles108Color: 'Tiles108_1K-JPG_Color.jpg',
  tiles108Normal: 'Tiles108_1K-JPG_NormalGL.jpg',
  tiles108Rough: 'Tiles108_1K-JPG_Roughness.jpg',
  tiles129cColor: 'Tiles129C_1K-JPG_Color.jpg',
  tiles129cNormal: 'Tiles129C_1K-JPG_NormalGL.jpg',
  tiles129cRough: 'Tiles129C_1K-JPG_Roughness.jpg',
  metal040Color: 'Metal040_1K-JPG_Color.jpg',
  metal040Normal: 'Metal040_1K-JPG_NormalGL.jpg',
  metal040Rough: 'Metal040_1K-JPG_Roughness.jpg',
  metal043Color: 'Metal043_1K-JPG_Color.jpg',
  metal043Normal: 'Metal043_1K-JPG_NormalGL.jpg',
  metal043Rough: 'Metal043_1K-JPG_Roughness.jpg',
  metal055dColor: 'Metal055D_1K-JPG_Color.jpg',
  metal055dNormal: 'Metal055D_1K-JPG_NormalGL.jpg',
  metal055dRough: 'Metal055D_1K-JPG_Roughness.jpg',
  onyx008Color: 'Onyx008_1K-JPG_Color.jpg',
  onyx008Normal: 'Onyx008_1K-JPG_NormalGL.jpg',
  onyx008Rough: 'Onyx008_1K-JPG_Roughness.jpg',
  onyx012Color: 'Onyx012_1K-JPG_Color.jpg',
  onyx012Normal: 'Onyx012_1K-JPG_NormalGL.jpg',
  onyx012Rough: 'Onyx012_1K-JPG_Roughness.jpg',
} as const;

const NO_COLOR_SUFFIXES = /(NormalGL|Roughness|rough_1k)\.jpg$/;
const textures = new Map<PbrTextureName, THREE.Texture>();
const pending = new Map<PbrTextureName, Promise<void>>();
let preloadPromise: Promise<void> | null = null;

export function isPbrLinear(name: PbrTextureName): boolean {
  return NO_COLOR_SUFFIXES.test(PBR_FILES[name]);
}

function configure(texture: THREE.Texture, linear: boolean): void {
  const anisotropy = getMaxTextureAnisotropy();
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = linear ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  texture.anisotropy = anisotropy;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
}

/** Preloads every 1K PBR texture before the world is built. */
export function preloadPbrTextures(timeoutMs = 8000): Promise<void> {
  if (preloadPromise) return preloadPromise;
  const loader = new THREE.TextureLoader();
  const jobs = (Object.keys(PBR_FILES) as PbrTextureName[]).map((name) => {
    if (textures.has(name)) return Promise.resolve();
    const existing = pending.get(name);
    if (existing) return existing;
    const url = `${import.meta.env.BASE_URL ?? '/'}textures/${PBR_FILES[name]}`.replace(/\/+/g, '/');
    const job = new Promise<void>((resolve) => {
      loader.load(
        url,
        (texture) => {
          configure(texture, isPbrLinear(name));
          textures.set(name, texture);
          resolve();
        },
        undefined,
        () => {
          console.warn(`[pbr] ${PBR_FILES[name]} could not load; procedural texture stays active.`);
          resolve();
        },
      );
    });
    pending.set(name, job);
    return job;
  });
  preloadPromise = Promise.race([
    Promise.all(jobs).then(() => undefined),
    new Promise<void>((resolve) => {
      window.setTimeout(resolve, timeoutMs);
    }),
  ]);
  return preloadPromise;
}

/** Returns a configured PBR texture, cloning with an optional repeat. */
export function getPbrTexture(name: PbrTextureName, repeatX = 1, repeatY = repeatX): THREE.Texture | null {
  const source = textures.get(name);
  if (!source) return null;
  configure(source, isPbrLinear(name));
  if (repeatX === 1 && repeatY === 1) return source;
  const texture = source.clone();
  texture.repeat.set(repeatX, repeatY);
  configure(texture, isPbrLinear(name));
  texture.needsUpdate = true;
  return texture;
}

/** Uploads every preloaded 1K PBR texture to GPU memory before gameplay starts. */
export function prewarmPbrTextures(renderer: THREE.WebGLRenderer | null, seen?: Set<THREE.Texture>): number {
  if (!renderer) return 0;
  let count = 0;
  for (const texture of textures.values()) {
    if (seen && seen.has(texture)) continue;
    seen?.add(texture);
    renderer.initTexture(texture);
    count += 1;
  }
  return count;
}

/** Refreshes anisotropy on all loaded PBR maps after the renderer starts. */
export function refreshPbrAnisotropy(): void {
  const anisotropy = getMaxTextureAnisotropy();
  for (const texture of textures.values()) {
    if (texture.anisotropy !== anisotropy) {
      texture.anisotropy = anisotropy;
      texture.needsUpdate = true;
    }
  }
}

export interface PbrMaterialOptions {
  color?: PbrTextureName;
  normal?: PbrTextureName;
  rough?: PbrTextureName;
  repeatX?: number;
  repeatY?: number;
  tint?: number;
}

/**
 * Clones a base material and wires the requested PBR maps. Keeps the original
 * procedural map as a fallback when an image could not load, so nothing turns
 * white or fails offline.
 */
export function applyPbrToMaterial<T extends THREE.MeshLambertMaterial | THREE.MeshStandardMaterial>(
  base: T,
  options: PbrMaterialOptions,
): T {
  const material = base.clone() as T;
  const repeatX = options.repeatX ?? 1;
  const repeatY = options.repeatY ?? repeatX;
  const colorMap = options.color ? getPbrTexture(options.color, repeatX, repeatY) : null;
  if (colorMap) {
    material.map = colorMap;
    if ('vertexColors' in material) material.vertexColors = false;
    if (options.tint !== undefined) {
      material.color.setHex(options.tint);
    } else if (!('vertexColors' in material) || !material.vertexColors) {
      material.color.setHex(0xffffff);
    }
  } else if (options.tint !== undefined) {
    material.color.setHex(options.tint);
  }
  if ('normalMap' in material && options.normal) {
    const normalMap = getPbrTexture(options.normal, repeatX, repeatY);
    if (normalMap) {
      (material as THREE.MeshStandardMaterial).normalMap = normalMap;
      (material as THREE.MeshStandardMaterial).normalScale?.set(0.4, 0.4);
    }
  }
  if ('roughnessMap' in material && options.rough) {
    const roughMap = getPbrTexture(options.rough, repeatX, repeatY);
    if (roughMap) {
      (material as THREE.MeshStandardMaterial).roughnessMap = roughMap;
      (material as THREE.MeshStandardMaterial).roughness = 1;
    }
  }
  // Keep real PBR materials out of the 128px vertex-colour static atlas. The
  // static builder merges them per material instead, preserving full 1K maps,
  // normal/roughness data and anisotropic filtering with few draw calls.
  material.userData.preservePbr = true;
  material.needsUpdate = true;
  return material;
}

/** Simple Standard material for standalone PBR surfaces (plaza, quarry floor). */
export function pbrStandardMaterial(options: PbrMaterialOptions & { roughness?: number; metalness?: number }): THREE.MeshStandardMaterial {
  const base = new THREE.MeshStandardMaterial({
    color: options.tint ?? 0xffffff,
    roughness: options.roughness ?? 0.92,
    metalness: options.metalness ?? 0.02,
    vertexColors: false,
  });
  return applyPbrToMaterial(base, options);
}

/** Scales BoxGeometry UVs proportionally so 1 repeat = `tile` world units on every wall face. */
export function scaleBoxWallUV(geometry: THREE.BufferGeometry, width: number, height: number, depth: number, tile = 3.0): void {
  const uv = geometry.getAttribute('uv') as THREE.BufferAttribute | undefined;
  if (!uv) return;
  // BoxGeometry faces: 0/1 px+nx (use depth), 2/3 py+ny (top/bottom), 4/5 pz+nz (use width).
  for (let i = 0; i < uv.count; i++) {
    const face = Math.floor(i / 4);
    const horizontal = face < 2 ? depth : face < 4 ? width : width;
    const vertical = face < 4 ? height : height;
    uv.setXY(i, (uv.getX(i) * horizontal) / tile, (uv.getY(i) * vertical) / tile);
  }
  uv.needsUpdate = true;
}

/** Scales cylinder/cone UVs to a uniform world-space brick/stone tile size. */
export function scaleCylinderWallUV(geometry: THREE.BufferGeometry, radius: number, height: number, tile = 3.0): void {
  const uv = geometry.getAttribute('uv') as THREE.BufferAttribute | undefined;
  if (!uv) return;
  const circumference = Math.PI * 2 * radius;
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, (uv.getX(i) * circumference) / tile, (uv.getY(i) * height) / tile);
  }
  uv.needsUpdate = true;
}

export type { PbrTextureName as PbrTextureKey };
