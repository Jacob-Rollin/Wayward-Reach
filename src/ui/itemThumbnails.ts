// Offscreen 64x64 transparent WebGL thumbnails rendered once from loaded
// KayKit models and cached by inventory item id (zero ongoing FPS cost).
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { cloneGltfModel, hasGltf, tintGltfObject, type GltfKey } from '../engine/GltfLibrary';

interface ThumbSpec {
  key: GltfKey;
  tint?: number;
  strength?: number;
  spin?: number;
  /** Replaces the model material's base colour/map for exact metal ingots. */
  overrideColor?: boolean;
  metalness?: number;
  roughness?: number;
  emissiveIntensity?: number;
}

const TIER_TINTS: Record<string, number> = {
  wooden: 0xb98a52,
  bronze: 0xd97706,
  iron: 0x94a3b8,
  steel: 0xcbd5e1,
  mithril: 0x68b5f8,
  runite: 0x14b8a6,
  titanium: 0xf8fafc,
  aether: 0xa855f7,
  plasma: 0x7df3ff,
  gold: 0xfacc15,
  silver: 0xe2e8f0,
  oak: 0x93643a,
  willow: 0xa9c68a,
};

const LOG_TINTS: Record<string, number> = {
  wood: 0xb89465,
  oak: 0x8f6a3f,
  willow: 0x9fb47c,
  birch: 0xd8d2c4,
  pine: 0x8d5f38,
  yew: 0x557a4a,
  magic: 0x3f9aa0,
};

/** Exact smelted-bar colours requested by the inventory icon audit. */
const BAR_THUMBS: Array<{ items: string[]; color: number; key: GltfKey }> = [
  { items: ['bronzeBar'], color: 0xd97706, key: 'prop.kaykitBarCopper' },
  { items: ['ironBar'], color: 0x94a3b8, key: 'prop.kaykitBarIron' },
  { items: ['silverBar'], color: 0xe2e8f0, key: 'prop.kaykitBarSilver' },
  { items: ['steelBar'], color: 0xcbd5e1, key: 'prop.kaykitBarSilver' },
  { items: ['goldBar'], color: 0xfacc15, key: 'prop.kaykitBarGold' },
  { items: ['mithrilBar'], color: 0x68b5f8, key: 'prop.kaykitBarGold' },
  { items: ['runiteBar'], color: 0x14b8a6, key: 'prop.kaykitBarGold' },
  { items: ['titaniumBar'], color: 0xf8fafc, key: 'prop.kaykitBarSilver' },
  { items: ['aetherBar'], color: 0xa855f7, key: 'prop.kaykitBarGold' },
];

const THUMB_SPECS: Record<string, ThumbSpec> = {};

// Every log species uses the sculpted KayKit log GLB, tinted to its bark colour.
for (const [species, tint] of Object.entries(LOG_TINTS)) {
  const strength = species === 'birch' ? 0.74 : 0.82;
  THUMB_SPECS[species] = { key: 'prop.kaykitLog', tint, strength, spin: 0.55 };
  THUMB_SPECS[`${species}Log`] = { key: 'prop.kaykitLog', tint, strength, spin: 0.55 };
}
// Normal log alias.
THUMB_SPECS.normalLog = { key: 'prop.kaykitLog', tint: LOG_TINTS.wood, strength: 0.82, spin: 0.55 };

// All smelted bars use a sculpted KayKit ingot GLB with exact metallic colours.
for (const bar of BAR_THUMBS) {
  for (const id of bar.items) {
    THUMB_SPECS[id] = {
      key: bar.key,
      tint: bar.color,
      strength: 1.0,
      overrideColor: true,
      metalness: 0.78,
      roughness: 0.22,
      emissiveIntensity: 0.12,
      spin: 0.28,
    };
  }
}

const WEAPON_TIERS = ['bronze', 'iron', 'steel', 'mithril', 'titanium', 'aether', 'runite', 'gold', 'silver'];
for (const tier of WEAPON_TIERS) {
  const tint = TIER_TINTS[tier] ?? TIER_TINTS.steel;
  THUMB_SPECS[`${tier}Sword`] = { key: 'prop.sword', tint, strength: 0.6, spin: 0.35 };
  THUMB_SPECS[`${tier}Greatsword`] = { key: 'prop.greatsword', tint, strength: 0.64, spin: 0.3 };
  THUMB_SPECS[`${tier}Hatchet`] = { key: 'prop.kaykitAxe', tint, strength: 0.64, spin: 0.3 };
  THUMB_SPECS[`${tier}Battleaxe`] = { key: 'prop.battleaxe', tint, strength: 0.64, spin: 0.3 };
  THUMB_SPECS[`${tier}Pickaxe`] = { key: 'prop.kaykitPickaxe', tint, strength: 0.64, spin: 0.3 };
  THUMB_SPECS[`${tier}Shield`] = { key: 'shield.round', tint, strength: 0.52, spin: 0.15 };
  THUMB_SPECS[`${tier}Staff`] = { key: 'weapon.staff', tint, strength: 0.6, spin: 0.25 };
}

Object.assign(THUMB_SPECS, {
  woodenSword: { key: 'prop.sword', tint: TIER_TINTS.wooden, strength: 0.55, spin: 0.35 },
  woodenGreatsword: { key: 'prop.greatsword', tint: TIER_TINTS.wooden, strength: 0.6, spin: 0.3 },
  woodenHatchet: { key: 'prop.kaykitAxe', tint: TIER_TINTS.wooden, strength: 0.55, spin: 0.3 },
  woodenBattleaxe: { key: 'prop.battleaxe', tint: TIER_TINTS.wooden, strength: 0.55, spin: 0.3 },
  woodenPickaxe: { key: 'prop.kaykitPickaxe', tint: TIER_TINTS.wooden, strength: 0.55, spin: 0.3 },
  woodenShield: { key: 'shield.round', tint: TIER_TINTS.wooden, strength: 0.55, spin: 0.15 },
  woodenStaff: { key: 'weapon.staff', tint: TIER_TINTS.wooden, strength: 0.55, spin: 0.25 },
  staff: { key: 'weapon.staff', tint: TIER_TINTS.oak, strength: 0.58, spin: 0.25 },
  bronzeDagger: { key: 'weapon.dagger', tint: TIER_TINTS.bronze, strength: 0.58, spin: 0.35 },
  ironDagger: { key: 'weapon.dagger', tint: TIER_TINTS.iron, strength: 0.58, spin: 0.35 },
  steelDagger: { key: 'weapon.dagger', tint: TIER_TINTS.steel, strength: 0.58, spin: 0.35 },
  plasmaBlade: { key: 'prop.greatsword', tint: TIER_TINTS.plasma, strength: 0.74, spin: 0.3 },
  serratedCleaver: { key: 'prop.battleaxe', tint: TIER_TINTS.iron, strength: 0.64, spin: 0.3 },
  aetherRuniteSword: { key: 'prop.greatsword', tint: TIER_TINTS.aether, strength: 0.74, spin: 0.3 },
  woodenBow: { key: 'prop.bow', tint: TIER_TINTS.wooden, strength: 0.62 },
  oakBow: { key: 'prop.bow', tint: TIER_TINTS.oak, strength: 0.62 },
  willowBow: { key: 'prop.bow', tint: TIER_TINTS.willow, strength: 0.62 },
  entwoodLongbow: { key: 'prop.bow', tint: 0x8fd070, strength: 0.68 },
  deflectorShield: { key: 'shield.round', tint: 0x9fd9ff, strength: 0.58, spin: 0.15 },
  bulwarkTowerShield: { key: 'shield.square', tint: TIER_TINTS.titanium, strength: 0.55, spin: 0.15 },
  aetherRuniteShield: { key: 'shield.square', tint: TIER_TINTS.aether, strength: 0.68, spin: 0.15 },
});

export const ITEM_THUMBNAIL_KEYS = Object.keys(THUMB_SPECS);

const cache = new Map<string, string>();
const listeners = new Set<(itemId: string) => void>();
const retryKeys = new Set<string>();
let retryTimer: number | null = null;
let renderer: THREE.WebGLRenderer | null = null;
let scene: THREE.Scene | null = null;
let camera: THREE.PerspectiveCamera | null = null;
let keyLight: THREE.DirectionalLight | null = null;
let rimLight: THREE.DirectionalLight | null = null;
let shadowPlane: THREE.Mesh | null = null;

function ensureStage(): boolean {
  if (renderer && scene && camera) return true;
  try {
    renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      preserveDrawingBuffer: true,
      powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(1);
    renderer.setSize(64, 64, false);
    renderer.setClearColor(0x000000, 0);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.24;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    scene = new THREE.Scene();
    // Studio IBL gives every metallic bar crisp, bright specular highlights.
    try {
      const pmrem = new THREE.PMREMGenerator(renderer);
      const room = new RoomEnvironment();
      scene.environment = pmrem.fromScene(room, 0.04).texture;
      room.dispose?.();
      pmrem.dispose();
    } catch {
      // Directional/hemisphere studio lights below still light every icon.
    }
    camera = new THREE.PerspectiveCamera(32, 1, 0.01, 30);
    camera.position.set(1.35, 1.05, 1.85);
    camera.lookAt(0, 0.02, 0);

    scene.add(new THREE.AmbientLight(0xffffff, 1.25));
    scene.add(new THREE.HemisphereLight(0xf2f7ff, 0x8a94a6, 1.15));
    const fill = new THREE.DirectionalLight(0xdbeafe, 1.15);
    fill.position.set(-2.2, 1.4, 2.0);
    scene.add(fill);

    keyLight = new THREE.DirectionalLight(0xfff8ea, 2.8);
    keyLight.position.set(1.8, 3.2, 2.4);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(256, 256);
    keyLight.shadow.camera.left = -1.8;
    keyLight.shadow.camera.right = 1.8;
    keyLight.shadow.camera.top = 1.8;
    keyLight.shadow.camera.bottom = -1.8;
    keyLight.shadow.camera.near = 0.1;
    keyLight.shadow.camera.far = 10;
    keyLight.shadow.bias = -0.0008;
    scene.add(keyLight);

    rimLight = new THREE.DirectionalLight(0xa5f3ff, 1.55);
    rimLight.position.set(-2.0, 1.8, -2.6);
    scene.add(rimLight);

    shadowPlane = new THREE.Mesh(
      new THREE.CircleGeometry(1.35, 24),
      new THREE.ShadowMaterial({ color: 0x0f172a, opacity: 0.34, transparent: true }),
    );
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.receiveShadow = true;
    shadowPlane.visible = false;
    scene.add(shadowPlane);
    return true;
  } catch {
    renderer = null;
    scene = null;
    camera = null;
    return false;
  }
}

/** Subscribes to newly cached thumbnails so icon DOM can refresh once GLBs settle. */
export function onItemThumbnailsChanged(listener: (itemId: string) => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function notifyThumbnailCache(itemId: string): void {
  for (const listener of listeners) {
    try {
      listener(itemId);
    } catch {
      // UI listeners must never break thumbnail rendering.
    }
  }
}

/** Retries pending GLB thumbnails shortly after a model finishes loading. */
function queueThumbnailRetry(itemId: string): void {
  retryKeys.add(itemId);
  if (retryTimer !== null) return;
  retryTimer = window.setTimeout(() => {
    retryTimer = null;
    retryKeys.clear();
    prewarmItemThumbnails();
  }, 300);
}

/** Returns a cached 64x64 transparent PNG data URL rendered from a KayKit model. */
export function itemThumbnailDataUrl(itemId: string): string | null {
  const cached = cache.get(itemId);
  if (cached) return cached;
  const spec = THUMB_SPECS[itemId];
  if (!spec) return null;
  if (!hasGltf(spec.key)) {
    queueThumbnailRetry(itemId);
    return null;
  }
  if (!ensureStage() || !renderer || !scene || !camera) return null;
  let model: THREE.Object3D | null = null;
  try {
    model = cloneGltfModel(spec.key);
    if (!model) {
      queueThumbnailRetry(itemId);
      return null;
    }
    if (spec.tint !== undefined) tintGltfObject(model, spec.tint, spec.strength ?? 0.55);
    if (spec.spin) model.rotation.y += spec.spin;
    model.updateMatrixWorld(true);
    // Center the model exactly on the origin before scaling.
    const box = new THREE.Box3().setFromObject(model);
    const center = box.getCenter(new THREE.Vector3());
    model.position.sub(center);
    model.updateMatrixWorld(true);
    const centered = new THREE.Box3().setFromObject(model);
    const size = centered.getSize(new THREE.Vector3());
    const maxDim = Math.max(size.x, size.y, size.z, 0.001);
    // Largest dimension fills 72% of the square 64x64 frame at the model plane.
    const distance = camera.position.length();
    const frameSpan = 2 * distance * Math.tan(THREE.MathUtils.degToRad(camera.fov * 0.5));
    const fit = (frameSpan * 0.72) / maxDim;
    model.scale.multiplyScalar(fit);
    model.updateMatrixWorld(true);
    model.traverse((child) => {
      if (!(child instanceof THREE.Mesh)) return;
      child.castShadow = true;
      child.receiveShadow = false;
      const geometry = child.geometry as THREE.BufferGeometry | undefined;
      const hasVertexColors = Boolean(geometry?.getAttribute('color'));
      const mats = Array.isArray(child.material) ? child.material : [child.material];
      for (const mat of mats) {
        if ((mat as THREE.MeshStandardMaterial).isMeshStandardMaterial) {
          const std = mat as THREE.MeshStandardMaterial;
          if (std.map) std.map.colorSpace = THREE.SRGBColorSpace;
          std.vertexColors = hasVertexColors;
          std.envMapIntensity = 1.25;
          if (spec.overrideColor && spec.tint !== undefined) {
            // Exact metallic ingot colour, independent of palette texture.
            std.map = null;
            std.color.setHex(spec.tint);
          }
          if (spec.metalness !== undefined) std.metalness = spec.metalness;
          if (spec.roughness !== undefined) std.roughness = spec.roughness;
          if (spec.overrideColor && spec.tint !== undefined) {
            std.emissive.setHex(spec.tint);
            std.emissiveIntensity = spec.emissiveIntensity ?? 0.1;
          }
          std.needsUpdate = true;
        }
      }
    });
    scene.add(model);
    if (shadowPlane) shadowPlane.visible = false;
    renderer.render(scene, camera);
    // Reject blank / transparent snapshots before caching them.
    const gl = renderer.getContext();
    const pixels = new Uint8Array(64 * 64 * 4);
    gl.readPixels(0, 0, 64, 64, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
    let opaquePixels = 0;
    for (let i = 3; i < pixels.length; i += 4) {
      if (pixels[i] > 16) opaquePixels += 1;
    }
    if (opaquePixels < 8) {
      scene.remove(model);
      model = null;
      queueThumbnailRetry(itemId);
      return null;
    }
    const url = renderer.domElement.toDataURL('image/png');
    scene.remove(model);
    model.traverse((child) => {
      if (!(child instanceof THREE.Mesh)) return;
      const mats = Array.isArray(child.material) ? child.material : [child.material];
      for (const mat of mats) {
        if (mat && mat !== (undefined as unknown)) {
          for (const value of Object.values(mat)) {
            if (value instanceof THREE.Texture) value.dispose();
          }
          mat.dispose();
        }
      }
    });
    model = null;
    cache.set(itemId, url);
    notifyThumbnailCache(itemId);
    return url;
  } catch {
    if (model && scene) scene.remove(model);
    queueThumbnailRetry(itemId);
    return null;
  }
}

/** Renders every known thumbnail once at startup so inventory opens with zero cost. */
export function prewarmItemThumbnails(): number {
  let rendered = 0;
  for (const key of ITEM_THUMBNAIL_KEYS) {
    if (itemThumbnailDataUrl(key)) rendered += 1;
  }
  return rendered;
}

/** Clears the thumbnail cache (used by tests / world reset). */
export function clearItemThumbnailCache(): void {
  cache.clear();
}

/** Test/debug hook: returns the thumbnail cache size. */
export function itemThumbnailCacheSize(): number {
  return cache.size;
}

// Keep a referenced dynamic light for future rim colour tweaks.
export function setItemThumbnailRim(color: number, intensity = 1.45): void {
  if (rimLight) {
    rimLight.color.setHex(color);
    rimLight.intensity = intensity;
  }
  if (keyLight) keyLight.intensity = Math.max(0.4, intensity);
}
