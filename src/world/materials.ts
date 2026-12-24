import * as THREE from 'three';
import { gameMaterial } from '../game/Character';
import type { OreKind } from '../game/progression';
import {
  getCobbleBumpTexture,
  getCobbleTexture,
  getStoneBrickBumpTexture,
  getStoneBrickTexture,
  getWoodBumpTexture,
  getWoodTexture,
} from './textures';

export interface WorldSharedMaterials {
  trunkMat: THREE.MeshStandardMaterial;
  barkDark: THREE.MeshStandardMaterial;
  pineMats: THREE.MeshStandardMaterial[];
  oakMats: THREE.MeshStandardMaterial[];
  willowMats: THREE.MeshStandardMaterial[];
  yewMats: THREE.MeshStandardMaterial[];
  magicMats: THREE.MeshStandardMaterial[];
  magicBark: THREE.MeshStandardMaterial;
  stumpTopMat: THREE.MeshStandardMaterial;
  rockMats: THREE.MeshStandardMaterial[];
  crystalMats: Record<OreKind, THREE.MeshStandardMaterial>;
  logMat: THREE.MeshStandardMaterial;
  plankMats: THREE.MeshStandardMaterial[];
  stoneMats: THREE.MeshStandardMaterial[];
  roofSlate: THREE.MeshStandardMaterial;
  roofThatch: THREE.MeshStandardMaterial;
  roofShingle: THREE.MeshStandardMaterial;
  plaster: THREE.MeshStandardMaterial;
  glowWarm: THREE.MeshStandardMaterial;
  glowOrange: THREE.MeshStandardMaterial;
  cobbleMats: THREE.MeshStandardMaterial[];
}

/** Creates the shared world material palette exactly once per World. */
export function createWorldMaterials(): WorldSharedMaterials {
  // Procedural startup textures (zero downloads). Shared across the palette so
  // the GPU uploads only a handful of 256x256 canvases and their bump maps.
  const wood = getWoodTexture();
  const woodBump = getWoodBumpTexture();
  const stone = getStoneBrickTexture();
  const stoneBump = getStoneBrickBumpTexture();
  const cobble = getCobbleTexture();
  const cobbleBump = getCobbleBumpTexture();
  const woodMat = (color: number, roughness = 0.86): THREE.MeshStandardMaterial =>
    gameMaterial(color, {
      roughness,
      map: wood,
      bumpMap: woodBump,
      bumpScale: 0.055,
    });
  const stoneMat = (color: number, roughness = 0.92): THREE.MeshStandardMaterial =>
    gameMaterial(color, {
      roughness,
      map: stone,
      bumpMap: stoneBump,
      bumpScale: 0.07,
    });
  return {
    trunkMat: gameMaterial(0x6d4c35, { roughness: 0.96 }),
    barkDark: woodMat(0x5c4030, 0.9),
    pineMats: [gameMaterial(0x2c6844, { roughness: 0.95 }), gameMaterial(0x34774c, { roughness: 0.95 }), gameMaterial(0x3e8654, { roughness: 0.95 })],
    oakMats: [gameMaterial(0x4d8741, { roughness: 0.95 }), gameMaterial(0x5a9547, { roughness: 0.95 }), gameMaterial(0x447b3c, { roughness: 0.95 })],
    willowMats: [gameMaterial(0x86a873, { roughness: 0.95 }), gameMaterial(0x9cbc86, { roughness: 0.95 }), gameMaterial(0x74996a, { roughness: 0.95 })],
    yewMats: [gameMaterial(0x234b35, { roughness: 0.95 }), gameMaterial(0x2d5c40, { roughness: 0.95 }), gameMaterial(0x1b3c2b, { roughness: 0.95 })],
    magicMats: [
      gameMaterial(0x3d8f9a, { roughness: 0.8, emissive: 0x1d6c7a, emissiveIntensity: 0.55 }),
      gameMaterial(0x6fd6cf, { roughness: 0.75, emissive: 0x2b9a9a, emissiveIntensity: 0.7 }),
      gameMaterial(0xb59cff, { roughness: 0.8, emissive: 0x5c3fc4, emissiveIntensity: 0.55 }),
    ],
    magicBark: gameMaterial(0xb9c2c4, { roughness: 0.9 }),
    stumpTopMat: woodMat(0xc9a473, 0.88),
    rockMats: [gameMaterial(0x7a7f7a, { roughness: 0.98 }), gameMaterial(0x646c6c, { roughness: 0.98 }), gameMaterial(0x8c8b80, { roughness: 0.98 })],
    crystalMats: {
      copper: gameMaterial(0xf2a45a, { roughness: 0.4, metalness: 0.2, emissive: 0x9a5515, emissiveIntensity: 0.5 }),
      tin: gameMaterial(0xe2e8ec, { roughness: 0.3, metalness: 0.45, emissive: 0x6c7a86, emissiveIntensity: 0.35 }),
      iron: gameMaterial(0xa9c2d6, { roughness: 0.3, metalness: 0.38, emissive: 0x3b5b7a, emissiveIntensity: 0.6 }),
      mithril: gameMaterial(0x5be8de, { roughness: 0.25, metalness: 0.3, emissive: 0x148f8a, emissiveIntensity: 0.95 }),
      runite: gameMaterial(0xff5a7a, { roughness: 0.25, metalness: 0.35, emissive: 0xb01a3c, emissiveIntensity: 1.05 }),
    },
    logMat: woodMat(0x6a4c38, 0.92),
    plankMats: [woodMat(0x9c7a52), woodMat(0x8c6c49), woodMat(0xa8865c)],
    stoneMats: [stoneMat(0x92968f), stoneMat(0x7d847f), stoneMat(0xa4a69a)],
    roofSlate: gameMaterial(0x39434e, { roughness: 0.92 }),
    roofThatch: gameMaterial(0xa8843f, { roughness: 0.98 }),
    roofShingle: gameMaterial(0x7a3d2c, { roughness: 0.94 }),
    plaster: gameMaterial(0xd8cbb0, { roughness: 0.95 }),
    glowWarm: gameMaterial(0xffcf7a, { emissive: 0xff9b3f, emissiveIntensity: 1.5, roughness: 0.5 }),
    glowOrange: gameMaterial(0xff7a2f, { emissive: 0xff4b12, emissiveIntensity: 1.9, roughness: 0.5 }),
    cobbleMats: [
      gameMaterial(0xb0aa9c, { roughness: 0.94, map: cobble, bumpMap: cobbleBump, bumpScale: 0.06 }),
      gameMaterial(0x9c9689, { roughness: 0.95, map: cobble, bumpMap: cobbleBump, bumpScale: 0.06 }),
      gameMaterial(0xc0b9a8, { roughness: 0.93, map: cobble, bumpMap: cobbleBump, bumpScale: 0.06 }),
    ],
  };
}
