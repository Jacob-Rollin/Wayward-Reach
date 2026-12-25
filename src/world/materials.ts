import * as THREE from 'three';
import { gameMaterial } from '../game/Character';
import type { OreKind } from '../game/progression';
import {
  getCobbleTexture,
  getStoneBrickTexture,
  getWoodTexture,
} from './textures';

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
  rockMats: THREE.MeshLambertMaterial[];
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
}

/** Creates the shared world material palette exactly once per World. */
export function createWorldMaterials(): WorldSharedMaterials {
  // Procedural startup textures (zero downloads). Shared across the palette so
  // the GPU uploads only a handful of 256x256 colour canvases; no bump maps.
  const wood = getWoodTexture();
  const stone = getStoneBrickTexture();
  const cobble = getCobbleTexture();
  const woodMat = (color: number): THREE.MeshLambertMaterial =>
    gameMaterial(color, { map: wood });
  const stoneMat = (color: number): THREE.MeshLambertMaterial =>
    gameMaterial(color, { map: stone });
  return {
    trunkMat: gameMaterial(0x6d4c35, { roughness: 0.96 }),
    barkDark: woodMat(0x5c4030),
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
    stumpTopMat: woodMat(0xc9a473),
    rockMats: [gameMaterial(0x7a7f7a, { roughness: 0.98 }), gameMaterial(0x646c6c, { roughness: 0.98 }), gameMaterial(0x8c8b80, { roughness: 0.98 })],
    crystalMats: {
      copper: gameMaterial(0xf2a45a, { roughness: 0.4, metalness: 0.2, emissive: 0x9a5515, emissiveIntensity: 0.5 }),
      tin: gameMaterial(0xe2e8ec, { roughness: 0.3, metalness: 0.45, emissive: 0x6c7a86, emissiveIntensity: 0.35 }),
      iron: gameMaterial(0xa9c2d6, { roughness: 0.3, metalness: 0.38, emissive: 0x3b5b7a, emissiveIntensity: 0.6 }),
      mithril: gameMaterial(0x5be8de, { roughness: 0.25, metalness: 0.3, emissive: 0x148f8a, emissiveIntensity: 0.95 }),
      runite: gameMaterial(0xff5a7a, { roughness: 0.25, metalness: 0.35, emissive: 0xb01a3c, emissiveIntensity: 1.05 }),
    },
    logMat: woodMat(0x6a4c38),
    plankMats: [woodMat(0x9c7a52), woodMat(0x8c6c49), woodMat(0xa8865c)],
    stoneMats: [stoneMat(0x92968f), stoneMat(0x7d847f), stoneMat(0xa4a69a)],
    roofSlate: gameMaterial(0x39434e, { roughness: 0.92 }),
    roofThatch: gameMaterial(0xa8843f, { roughness: 0.98 }),
    roofShingle: gameMaterial(0x7a3d2c, { roughness: 0.94 }),
    plaster: gameMaterial(0xd8cbb0, { roughness: 0.95 }),
    glowWarm: gameMaterial(0xffcf7a, { emissive: 0xff9b3f, emissiveIntensity: 1.5, roughness: 0.5 }),
    glowOrange: gameMaterial(0xff7a2f, { emissive: 0xff4b12, emissiveIntensity: 1.9, roughness: 0.5 }),
    cobbleMats: [
      gameMaterial(0xb0aa9c, { map: cobble }),
      gameMaterial(0x9c9689, { map: cobble }),
      gameMaterial(0xc0b9a8, { map: cobble }),
    ],
  };
}
