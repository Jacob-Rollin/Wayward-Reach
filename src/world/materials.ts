import * as THREE from 'three';
import { gameMaterial } from '../game/Character';
import type { OreKind } from '../game/progression';
import { applyPbrToMaterial, getPbrTexture, pbrStandardMaterial } from './pbrTextures';
import {
  getCobbleTexture,
  getRoofShingleTexture,
  getStoneBrickBumpTexture,
  getStoneBrickTexture,
  getWoodTexture,
} from './textures';
import {
  getBarkBumpTexture,
  getBarkTexture,
  getLeafBumpTexture,
  getLeafTexture,
} from './surfaceTextures';

export interface WorldSharedMaterials {
  trunkMat: THREE.MeshLambertMaterial;
  barkDark: THREE.MeshLambertMaterial;
  pineMats: THREE.MeshLambertMaterial[];
  oakMats: THREE.MeshLambertMaterial[];
  willowMats: THREE.MeshLambertMaterial[];
  yewMats: THREE.MeshLambertMaterial[];
  magicMats: THREE.MeshLambertMaterial[];
  magicBark: THREE.MeshLambertMaterial;
  stumpTopMat: THREE.MeshLambertMaterial;
  rockMats: THREE.MeshStandardMaterial[];
  crystalMats: Record<OreKind, THREE.MeshLambertMaterial>;
  logMat: THREE.MeshLambertMaterial;
  plankMats: THREE.MeshLambertMaterial[];
  stoneMats: THREE.MeshLambertMaterial[];
  roofSlate: THREE.MeshLambertMaterial;
  roofThatch: THREE.MeshLambertMaterial;
  roofShingle: THREE.MeshLambertMaterial;
  plaster: THREE.MeshLambertMaterial;
  glowWarm: THREE.MeshLambertMaterial;
  glowOrange: THREE.MeshLambertMaterial;
  cobbleMats: THREE.MeshLambertMaterial[];
  barkNormal: THREE.MeshStandardMaterial;
  barkOak: THREE.MeshStandardMaterial;
  barkPine: THREE.MeshStandardMaterial;
  barkWillow: THREE.MeshStandardMaterial;
  barkBirch: THREE.MeshStandardMaterial;
  barkMagic: THREE.MeshStandardMaterial;
  barrelMat: THREE.MeshLambertMaterial;
  woodTableMat: THREE.MeshLambertMaterial;
  cedarMat: THREE.MeshLambertMaterial;
  doorMat: THREE.MeshLambertMaterial;
  plankFloorMat: THREE.MeshLambertMaterial;
  wornPlankMat: THREE.MeshLambertMaterial;
  weatheredTimberMat: THREE.MeshLambertMaterial;
  floorBank: THREE.MeshStandardMaterial;
  floorVault: THREE.MeshStandardMaterial;
  floorVaultAlt: THREE.MeshStandardMaterial;
  floorSanctuary: THREE.MeshStandardMaterial;
  metalMat: THREE.MeshStandardMaterial;
  metalLightMat: THREE.MeshStandardMaterial;
  metalDarkMat: THREE.MeshStandardMaterial;
  onyxMat: THREE.MeshStandardMaterial;
  onyxAltMat: THREE.MeshStandardMaterial;
}

/**
 * Light weathered granite grey #8e98a6 with the Rocks011 PBR maps and
 * roughness 0.82, shared by every overworld boulder, scatter rock and border
 * stone so none of them render as dark silhouettes.
 */
let weatheredGraniteMat: THREE.MeshStandardMaterial | null = null;
export function weatheredGraniteMaterial(): THREE.MeshStandardMaterial {
  if (weatheredGraniteMat) return weatheredGraniteMat;
  const material = new THREE.MeshStandardMaterial({
    color: 0x8e98a6,
    map: getPbrTexture('rocks011Color', 1.5, 1.5) ?? undefined,
    normalMap: getPbrTexture('rocks011Normal', 1.5, 1.5) ?? undefined,
    normalScale: new THREE.Vector2(0.5, 0.5),
    roughnessMap: getPbrTexture('rocks011Rough', 1.5, 1.5) ?? undefined,
    roughness: 0.82,
    metalness: 0.03,
    vertexColors: false,
  });
  material.name = 'WeatheredGraniteRocks011';
  material.needsUpdate = true;
  weatheredGraniteMat = material;
  return material;
}

/** Warm readable bark material: neutral lambert-free PBR with roughness 0.85. */
function treeBarkMat(color: number, map: NonNullable<Parameters<typeof applyPbrToMaterial>[1]['color']>): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({
    color,
    map: getPbrTexture(map, 1.5, 3.0) ?? undefined,
    roughness: 0.85,
    metalness: 0.0,
    vertexColors: false,
  });
  material.name = `TreeBark-${map}`;
  material.needsUpdate = true;
  return material;
}

/** Creates the shared world material palette exactly once per World. */
export function createWorldMaterials(): WorldSharedMaterials {
  // Procedural startup textures (zero downloads). Shared across the palette so
  // the GPU uploads only a handful of 256x256 colour canvases; no bump maps.
  const wood = getWoodTexture();
  const stone = getStoneBrickTexture();
  const stoneBump = getStoneBrickBumpTexture();
  const cobble = getCobbleTexture();
  const roofMap = getRoofShingleTexture().clone();
  roofMap.wrapS = THREE.RepeatWrapping;
  roofMap.wrapT = THREE.RepeatWrapping;
  roofMap.repeat.set(2.4, 2.0);
  roofMap.needsUpdate = true;
  const bark = getBarkTexture();
  const barkBump = getBarkBumpTexture();
  const leaf = getLeafTexture();
  const leafBump = getLeafBumpTexture();
  const woodMat = (color: number, roughness = 0.72): THREE.MeshLambertMaterial =>
    gameMaterial(color, { map: wood, roughness, metalness: roughness > 0.8 ? 0 : 0.05 });
  const stoneMat = (color: number): THREE.MeshLambertMaterial =>
    gameMaterial(color, { map: stone });
  const bumpMat = (mat: THREE.MeshLambertMaterial, bump: THREE.Texture, scale: number): THREE.MeshLambertMaterial => {
    mat.bumpMap = bump;
    mat.bumpScale = scale;
    mat.needsUpdate = true;
    return mat;
  };
  const barkMat = (color: number): THREE.MeshLambertMaterial =>
    bumpMat(gameMaterial(color, { map: bark, roughness: 0.9 }), barkBump, 0.045);
  const leafMat = (color: number, extra: { emissive?: number; emissiveIntensity?: number } = {}): THREE.MeshLambertMaterial =>
    bumpMat(gameMaterial(color, { map: leaf, roughness: 0.78, ...extra }), leafBump, 0.04);
  const pbrWoodMat = (color: number, map: Parameters<typeof applyPbrToMaterial>[1]['color'], repeatX = 1.2, repeatY = repeatX): THREE.MeshLambertMaterial =>
    applyPbrToMaterial(gameMaterial(color, { roughness: 0.86 }), { color: map, repeatX, repeatY, tint: color });
  const barkPbr = (color: number, map: Parameters<typeof applyPbrToMaterial>[1]['color']): THREE.MeshLambertMaterial =>
    applyPbrToMaterial(gameMaterial(color, { roughness: 0.92 }), { color: map, repeatX: 1.5, repeatY: 3.0, tint: color });
  const tiledFloor = (
    color: Parameters<typeof applyPbrToMaterial>[1]['color'],
    normal: Parameters<typeof applyPbrToMaterial>[1]['color'],
    rough: Parameters<typeof applyPbrToMaterial>[1]['color'],
    repeat: number,
    tint: number,
  ): THREE.MeshStandardMaterial =>
    pbrStandardMaterial({ color, normal, rough, repeatX: repeat, repeatY: repeat, tint, roughness: 0.86, metalness: 0.02 });
  const metalMat = (colorKey: Parameters<typeof applyPbrToMaterial>[1]['color'], normalKey: Parameters<typeof applyPbrToMaterial>[1]['color'], roughKey: Parameters<typeof applyPbrToMaterial>[1]['color'], tint: number, repeat = 1): THREE.MeshStandardMaterial =>
    pbrStandardMaterial({ color: colorKey, normal: normalKey, rough: roughKey, repeatX: repeat, repeatY: repeat, tint, roughness: 0.46, metalness: 0.72 });
  return {
    trunkMat: barkPbr(0xa87449, 'barkBrown'),
    barkDark: barkPbr(0x9c683e, 'barkOak'),
    pineMats: [leafMat(0x2f7a24), leafMat(0x3d8c2e), leafMat(0x55a630)],
    oakMats: [leafMat(0x3d8c2e), leafMat(0x55a630), leafMat(0x2f7a24)],
    willowMats: [leafMat(0x55a630), leafMat(0x3d8c2e), leafMat(0x4f9e2d)],
    yewMats: [leafMat(0x2f7a24), leafMat(0x3d8c2e), leafMat(0x245f1c)],
    magicMats: [
      leafMat(0x7c3aed, { emissive: 0x4c1d95, emissiveIntensity: 0.55 }),
      leafMat(0x8b5cf6, { emissive: 0x5b21b6, emissiveIntensity: 0.65 }),
      leafMat(0x6d28d9, { emissive: 0x3b0f7a, emissiveIntensity: 0.6 }),
    ],
    magicBark: barkMat(0x6b4423),
    stumpTopMat: woodMat(0xc9a473),
    rockMats: [weatheredGraniteMaterial(), weatheredGraniteMaterial(), weatheredGraniteMaterial()],
    crystalMats: {
      copper: gameMaterial(0xf2a45a, { roughness: 0.4, metalness: 0.2, emissive: 0x9a5515, emissiveIntensity: 0.5 }),
      tin: gameMaterial(0xe2e8ec, { roughness: 0.3, metalness: 0.45, emissive: 0x6c7a86, emissiveIntensity: 0.35 }),
      iron: gameMaterial(0xa9c2d6, { roughness: 0.3, metalness: 0.38, emissive: 0x3b5b7a, emissiveIntensity: 0.6 }),
      coal: gameMaterial(0x334155, { roughness: 0.2, metalness: 0.4, emissive: 0x0f172a, emissiveIntensity: 0.25 }),
      mithril: gameMaterial(0x5be8de, { roughness: 0.25, metalness: 0.3, emissive: 0x148f8a, emissiveIntensity: 0.95 }),
      runite: gameMaterial(0xff5a7a, { roughness: 0.25, metalness: 0.35, emissive: 0xb01a3c, emissiveIntensity: 1.05 }),
      titanium: gameMaterial(0xf1f5f9, { roughness: 0.22, metalness: 0.55, emissive: 0x64748b, emissiveIntensity: 0.3 }),
      aether: gameMaterial(0xa855f7, { roughness: 0.24, metalness: 0.35, emissive: 0x7c3aed, emissiveIntensity: 0.85 }),
    },
    logMat: applyPbrToMaterial(gameMaterial(0x7c4a27, { roughness: 0.88 }), { color: 'barkPine', repeatX: 1.2, repeatY: 2.0, tint: 0x8a5a36 }),
    plankMats: [
      pbrWoodMat(0x9c7449, 'woodTable', 1.4, 1.4),
      pbrWoodMat(0xa8865c, 'cedarPlanks', 1.4, 1.4),
      pbrWoodMat(0xb08a5c, 'woodTable', 1.2, 1.2),
    ],
    stoneMats: [bumpMat(stoneMat(0x92968f), stoneBump, 0.07), bumpMat(stoneMat(0x7d847f), stoneBump, 0.07), bumpMat(stoneMat(0xa4a69a), stoneBump, 0.07)],
    roofSlate: gameMaterial(0x4c5a68, { map: roofMap, roughness: 0.92 }),
    roofThatch: gameMaterial(0xb6924a, { map: roofMap, roughness: 0.98 }),
    roofShingle: gameMaterial(0x8a4632, { map: roofMap, roughness: 0.94 }),
    plaster: applyPbrToMaterial(gameMaterial(0xd8cbb0, { roughness: 0.95 }), {
      color: 'whitewashedBrick',
      repeatX: 2.2,
      repeatY: 2.0,
    }),
    glowWarm: gameMaterial(0xffcf7a, { emissive: 0xff9b3f, emissiveIntensity: 1.5, roughness: 0.5 }),
    glowOrange: gameMaterial(0xff7a2f, { emissive: 0xff4b12, emissiveIntensity: 1.9, roughness: 0.5 }),
    cobbleMats: [
      gameMaterial(0xb0aa9c, { map: cobble }),
      gameMaterial(0x9c9689, { map: cobble }),
      gameMaterial(0xc0b9a8, { map: cobble }),
    ],
    barkNormal: treeBarkMat(0x9c683e, 'barkBrown'),
    barkOak: treeBarkMat(0x9c683e, 'barkOak'),
    barkPine: treeBarkMat(0x8f5638, 'barkPine'),
    barkWillow: treeBarkMat(0x7c824e, 'barkWillow'),
    barkBirch: treeBarkMat(0xdce4ed, 'barkSycamore'),
    barkMagic: treeBarkMat(0xdce4ed, 'barkSycamore'),
    barrelMat: applyPbrToMaterial(gameMaterial(0xb88454, { roughness: 0.86 }), { color: 'woodenBarrel', repeatX: 1, repeatY: 1, tint: 0xb88454 }),
    woodTableMat: pbrWoodMat(0xa97848, 'woodTable', 1.4, 1.4),
    cedarMat: pbrWoodMat(0xb08a5c, 'cedarPlanks', 1.4, 1.4),
    doorMat: applyPbrToMaterial(gameMaterial(0x9e6b43, { roughness: 0.88 }), { color: 'garageDoor', repeatX: 1, repeatY: 1, tint: 0x9e6b43 }),
    plankFloorMat: applyPbrToMaterial(gameMaterial(0x9a744b, { roughness: 0.9 }), { color: 'plankFlooring', repeatX: 2.4, repeatY: 2.4, tint: 0x9a744b }),
    wornPlankMat: applyPbrToMaterial(gameMaterial(0x8c6a48, { roughness: 0.94 }), { color: 'wornPlanks', repeatX: 2.4, repeatY: 2.4, tint: 0x8c6a48 }),
    weatheredTimberMat: applyPbrToMaterial(gameMaterial(0x9a8a72, { roughness: 0.92 }), { color: 'weatheredTimber', repeatX: 1.8, repeatY: 1.8, tint: 0x9a8a72 }),
    floorBank: tiledFloor('tiles074Color', 'tiles074Normal', 'tiles074Rough', 4.5, 0xd9c8a8),
    floorVault: tiledFloor('tiles101Color', 'tiles101Normal', 'tiles101Rough', 4.5, 0xb9c0c8),
    floorVaultAlt: tiledFloor('tiles129cColor', 'tiles129cNormal', 'tiles129cRough', 4.5, 0xc8bcae),
    floorSanctuary: tiledFloor('tiles108Color', 'tiles108Normal', 'tiles108Rough', 4.5, 0xcab9e8),
    metalMat: metalMat('metal040Color', 'metal040Normal', 'metal040Rough', 0x9aa6b2, 1.1),
    metalLightMat: metalMat('metal043Color', 'metal043Normal', 'metal043Rough', 0xb6c0c9, 1.1),
    metalDarkMat: metalMat('metal055dColor', 'metal055dNormal', 'metal055dRough', 0x77828c, 1.1),
    onyxMat: pbrStandardMaterial({ color: 'onyx008Color', normal: 'onyx008Normal', rough: 'onyx008Rough', repeatX: 1.1, repeatY: 1.1, tint: 0x403a52, roughness: 0.4, metalness: 0.32 }),
    onyxAltMat: pbrStandardMaterial({ color: 'onyx012Color', normal: 'onyx012Normal', rough: 'onyx012Rough', repeatX: 1.1, repeatY: 1.1, tint: 0x4a4358, roughness: 0.38, metalness: 0.36 }),
  };
}
