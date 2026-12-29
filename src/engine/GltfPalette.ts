// Recolours the KayKit character palette atlas per actor.
//
// Every KayKit Adventurer uses one 16x16 swatch palette sheet. Vertex UVs point
// into single swatches, so recolouring a swatch recolours every body part that
// samples it. Swatches are classified once per loaded model from the bones that
// use them (head / torso / arms / legs) plus the swatch colour, then each actor
// gets its own canvas texture whose swatches are retinted while keeping the
// original per-pixel gradient shading.

import * as THREE from 'three';
import type { GltfActor } from './GltfLibrary';
import {
  HAIR_COLORS,
  PANTS_COLORS,
  SHIRT_COLORS,
  SKIN_TONES,
  type CharacterAppearance,
} from '../game/progression';

type PaletteCategory = 'skin' | 'hair' | 'shirt' | 'pants';
type Bucket = 'head' | 'torso' | 'arm' | 'leg';

interface CellCoord {
  col: number;
  row: number;
}

interface CategoryMask {
  cells: CellCoord[];
  avgLum: number;
}

const GRID = 16;

export interface GltfPalette {
  apply(appearance: CharacterAppearance): void;
  dispose(): void;
}

/** Explicit hex overrides for role-specific NPC outfits (takes priority over preset indices). */
export interface GltfPaletteOverrides {
  skin?: number;
  hair?: number;
  shirt?: number;
  pants?: number;
  /** Paint baked-in GLB hair cells with the skin tone so modular hair is the only hair. */
  eraseBakedHair?: boolean;
}

function bucketOfBone(name: string): Bucket | '' {
  const n = name.toLowerCase();
  if (n.includes('head') || n.includes('neck')) return 'head';
  if (n.includes('spine') || n.includes('chest') || n.includes('hip') || n.includes('torso')) return 'torso';
  if (n.includes('arm') || n.includes('hand') || n.includes('shoulder')) return 'arm';
  if (n.includes('leg') || n.includes('foot') || n.includes('toe')) return 'leg';
  return '';
}

function findBaseMap(actor: GltfActor): THREE.Texture | null {
  for (const material of actor.materials) {
    if (material.map && material.map.image) return material.map;
  }
  let found: THREE.Texture | null = null;
  actor.model.traverse((object) => {
    if (found) return;
    const mesh = object as THREE.Mesh;
    if (!mesh.isMesh) return;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const material of mats) {
      const map = (material as THREE.MeshStandardMaterial).map;
      if (map && map.image) {
        found = map;
        return;
      }
    }
  });
  return found;
}

function makeTexture(baseMap: THREE.Texture, canvas: HTMLCanvasElement): THREE.CanvasTexture {
  const texture = new THREE.CanvasTexture(canvas);
  texture.flipY = baseMap.flipY;
  texture.colorSpace = baseMap.colorSpace;
  texture.wrapS = baseMap.wrapS;
  texture.wrapT = baseMap.wrapT;
  texture.magFilter = baseMap.magFilter;
  texture.minFilter = baseMap.minFilter;
  texture.anisotropy = baseMap.anisotropy;
  texture.generateMipmaps = baseMap.generateMipmaps;
  texture.name = 'KayKitPaletteTint';
  texture.needsUpdate = true;
  return texture;
}

/**
 * Creates a per-actor palette recolourer for a KayKit character actor. Returns
 * null when the actor has no readable atlas or no skinned geometry.
 */
export function createGltfPalette(
  actor: GltfActor,
  appearance: CharacterAppearance,
  overrides?: GltfPaletteOverrides,
): GltfPalette | null {
  try {
    const baseMap = findBaseMap(actor);
    if (!baseMap) return null;
    const image = baseMap.image as (CanvasImageSource & { width?: number; height?: number }) | undefined;
    const width = Math.round(Number(image?.width) || 0);
    const height = Math.round(Number(image?.height) || 0);
    if (!image || width < GRID || height < GRID) return null;

    const baseCanvas = document.createElement('canvas');
    baseCanvas.width = width;
    baseCanvas.height = height;
    const baseCtx = baseCanvas.getContext('2d', { willReadFrequently: true });
    if (!baseCtx) return null;
    baseCtx.drawImage(image, 0, 0, width, height);
    const baseData = baseCtx.getImageData(0, 0, width, height);

    const workCanvas = document.createElement('canvas');
    workCanvas.width = width;
    workCanvas.height = height;
    const workCtx = workCanvas.getContext('2d');
    if (!workCtx) return null;
    const workData = workCtx.createImageData(width, height);

    const cellW = width / GRID;
    const cellH = height / GRID;

    // Average colour of the centre of each swatch (the sheet stores a shaded
    // gradient per swatch, so the centre is a stable reference).
    const sampleCell = (col: number, row: number): [number, number, number] => {
      const cx = Math.round((col + 0.5) * cellW);
      const cy = Math.round((row + 0.5) * cellH);
      const radius = Math.max(1, Math.min(4, Math.floor(Math.min(cellW, cellH) / 6)));
      let r = 0;
      let g = 0;
      let b = 0;
      let n = 0;
      for (let y = cy - radius; y <= cy + radius; y++) {
        for (let x = cx - radius; x <= cx + radius; x++) {
          if (x < 0 || y < 0 || x >= width || y >= height) continue;
          const idx = (y * width + x) * 4;
          r += baseData.data[idx];
          g += baseData.data[idx + 1];
          b += baseData.data[idx + 2];
          n += 1;
        }
      }
      if (n === 0) return [0.5, 0.5, 0.5];
      return [r / n / 255, g / n / 255, b / n / 255];
    };

    const cellLum = new Map<number, number>();
    const lumOfCell = (col: number, row: number): number => {
      const key = row * GRID + col;
      const cached = cellLum.get(key);
      if (cached !== undefined) return cached;
      const [r, g, b] = sampleCell(col, row);
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      cellLum.set(key, lum);
      return lum;
    };

    // Count which skeleton bucket uses each palette swatch.
    const usage = new Map<number, Record<Bucket, number>>();
    actor.model.traverse((object) => {
      const mesh = object as THREE.SkinnedMesh;
      if (!mesh.isSkinnedMesh) return;
      const geometry = mesh.geometry;
      const uv = geometry.getAttribute('uv');
      if (!uv) return;
      const skinIndex = geometry.getAttribute('skinIndex');
      const skinWeight = geometry.getAttribute('skinWeight');
      const bones = mesh.skeleton?.bones ?? [];
      for (let i = 0; i < uv.count; i++) {
        const col = Math.min(GRID - 1, Math.max(0, Math.floor(uv.getX(i) * GRID)));
        const row = Math.min(GRID - 1, Math.max(0, Math.floor(uv.getY(i) * GRID)));
        let bucket: Bucket | '' = '';
        if (bones.length > 0) {
          if (skinIndex && skinWeight) {
            let best = -1;
            let bestWeight = -1;
            for (let k = 0; k < 4; k++) {
              const weight = skinWeight.getComponent(i, k);
              if (weight > bestWeight) {
                bestWeight = weight;
                best = skinIndex.getComponent(i, k);
              }
            }
            const bone = bones[best];
            if (bone) bucket = bucketOfBone(bone.name);
          }
        }
        if (!bucket) bucket = 'torso';
        const key = row * GRID + col;
        let record = usage.get(key);
        if (!record) {
          record = { head: 0, torso: 0, arm: 0, leg: 0 };
          usage.set(key, record);
        }
        record[bucket] += 1;
      }
    });

    const masks: Record<PaletteCategory, CategoryMask> = {
      skin: { cells: [], avgLum: 0 },
      hair: { cells: [], avgLum: 0 },
      shirt: { cells: [], avgLum: 0 },
      pants: { cells: [], avgLum: 0 },
    };

    for (const [key, record] of usage) {
      const col = key % GRID;
      const row = Math.floor(key / GRID);
      const [r, g, b] = sampleCell(col, row);
      const chroma = Math.max(r, g, b) - Math.min(r, g, b);
      let dominant: Bucket = 'head';
      for (const bucket of ['head', 'torso', 'arm', 'leg'] as Bucket[]) {
        if (record[bucket] > record[dominant]) dominant = bucket;
      }
      const warm = r >= g - 0.025 && g >= b - 0.025;
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      const skinLike = warm && r >= 0.93 && g >= 0.64 && g <= 0.92 && b >= 0.46 && b <= 0.82 && r - b >= 0.16;

      if (skinLike && (dominant === 'head' || dominant === 'arm' || dominant === 'leg')) {
        masks.skin.cells.push({ col, row });
      } else if (dominant === 'head' && warm && (chroma > 0.045 || lum < 0.3)) {
        masks.hair.cells.push({ col, row });
      } else if ((dominant === 'torso' || dominant === 'arm') && chroma > 0.14 && !skinLike) {
        masks.shirt.cells.push({ col, row });
      } else if (dominant === 'leg') {
        masks.pants.cells.push({ col, row });
      }
    }

    for (const mask of Object.values(masks)) {
      if (mask.cells.length === 0) continue;
      let total = 0;
      for (const cell of mask.cells) total += lumOfCell(cell.col, cell.row);
      mask.avgLum = total / mask.cells.length;
    }

    const texture = makeTexture(baseMap, workCanvas);
    let applied = false;
    for (const material of actor.materials) {
      if (material.map) {
        material.map = texture;
        applied = true;
      }
    }
    if (!applied) {
      texture.dispose();
      return null;
    }

    const clampByte = (value: number): number => (value <= 0 ? 0 : value >= 255 ? 255 : Math.round(value));

    const apply = (next: CharacterAppearance): void => {
      workData.data.set(baseData.data);
      const targets: Record<PaletteCategory, number> = {
        skin: overrides?.skin ?? SKIN_TONES[next.skin] ?? SKIN_TONES[1],
        hair: overrides?.hair ?? HAIR_COLORS[next.hairColor] ?? HAIR_COLORS[1],
        shirt: overrides?.shirt ?? SHIRT_COLORS[next.shirt] ?? SHIRT_COLORS[0],
        pants: overrides?.pants ?? PANTS_COLORS[next.pants] ?? PANTS_COLORS[0],
      };
      for (const category of Object.keys(masks) as PaletteCategory[]) {
        const mask = masks[category];
        if (mask.cells.length === 0) continue;
        const hex = category === 'hair' && overrides?.eraseBakedHair
          ? (overrides?.skin ?? SKIN_TONES[next.skin] ?? SKIN_TONES[1])
          : targets[category];
        const tr = ((hex >> 16) & 255) / 255;
        const tg = ((hex >> 8) & 255) / 255;
        const tb = (hex & 255) / 255;
        const reference = Math.max(0.05, mask.avgLum);
        for (const { col, row } of mask.cells) {
          const x0 = Math.round(col * cellW);
          const x1 = Math.round((col + 1) * cellW);
          const y0 = Math.round(row * cellH);
          const y1 = Math.round((row + 1) * cellH);
          for (let y = y0; y < y1; y++) {
            for (let x = x0; x < x1; x++) {
              const idx = (y * width + x) * 4;
              const sr = baseData.data[idx] / 255;
              const sg = baseData.data[idx + 1] / 255;
              const sb = baseData.data[idx + 2] / 255;
              const lum = 0.299 * sr + 0.587 * sg + 0.114 * sb;
              const ratio = Math.min(1.65, Math.max(0.25, lum / reference));
              workData.data[idx] = clampByte(tr * ratio * 255);
              workData.data[idx + 1] = clampByte(tg * ratio * 255);
              workData.data[idx + 2] = clampByte(tb * ratio * 255);
              workData.data[idx + 3] = baseData.data[idx + 3];
            }
          }
        }
      }
      workCtx.putImageData(workData, 0, 0);
      texture.needsUpdate = true;
    };

    apply(appearance);

    return {
      apply,
      dispose: () => {
        texture.dispose();
        baseCanvas.width = 0;
        baseCanvas.height = 0;
        workCanvas.width = 0;
        workCanvas.height = 0;
      },
    };
  } catch {
    // Canvas readback can fail on restricted platforms; keep the original atlas.
    return null;
  }
}
