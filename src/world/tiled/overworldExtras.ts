import type { MapBaseline } from './mapBaseline';

type Grid = Array<Array<string | null>>;

/**
 * Adds the outer exploration ring for the expanded 180 x 180 overworld:
 * secret ruins (stone ring, loot chest, trial obelisk), hidden resource
 * clearings and short approach paths. Existing inner-biome content is not
 * changed, because every edit only lands on free outer tiles.
 */
export function applyOverworldExplorationExtras(baseline: MapBaseline): void {
  const { width, height, layers } = baseline;
  const { water, structures, resources, roads } = layers;

  const inBounds = (tx: number, ty: number): boolean => tx >= 0 && ty >= 0 && tx < width && ty < height;

  const isFree = (tx: number, ty: number): boolean =>
    inBounds(tx, ty) && !water[ty][tx] && !structures[ty][tx] && !resources[ty][tx];

  const putResource = (tx: number, ty: number, tile: string): boolean => {
    if (!isFree(tx, ty) || roads[ty][tx]) return false;
    resources[ty][tx] = tile;
    return true;
  };

  const putStructure = (tx: number, ty: number, tile: string): boolean => {
    if (!isFree(tx, ty)) return false;
    structures[ty][tx] = tile;
    return true;
  };

  const drawPath = (points: Array<[number, number]>): void => {
    for (let i = 0; i < points.length - 1; i += 1) {
      let [x0, y0] = points[i];
      const [x1, y1] = points[i + 1];
      const dx = Math.abs(x1 - x0);
      const dy = Math.abs(y1 - y0);
      const sx = x0 < x1 ? 1 : -1;
      const sy = y0 < y1 ? 1 : -1;
      let err = dx - dy;
      for (let guard = 0; guard < 512; guard += 1) {
        if (inBounds(x0, y0) && !water[y0][x0] && !structures[y0][x0] && !roads[y0][x0]) {
          roads[y0][x0] = 'dirt_road';
        }
        if (x0 === x1 && y0 === y1) break;
        const e2 = err * 2;
        if (e2 > -dy) {
          err -= dy;
          x0 += sx;
        }
        if (e2 < dx) {
          err += dx;
          y0 += sy;
        }
      }
    }
  };

  // Secret ruins around the four outer corners of the 360 x 360 world.
  // (center tx, ty, opening dx, dy) — the opening faces the nearest trail.
  const ruinSites: Array<[number, number, number, number]> = [
    // The north-west corner tile is reserved for the Dragon's Caldera portal.
    [166, 16, -1, 0],
    [14, 164, 1, 0],
    [166, 164, -1, 0],
  ];
  for (const [cx, cy, openX, openY] of ruinSites) {
    for (let dy = -2; dy <= 2; dy += 1) {
      for (let dx = -2; dx <= 2; dx += 1) {
        const isWall = Math.abs(dx) === 2 || Math.abs(dy) === 2;
        if (!isWall) continue;
        if (dx === openX * 2 && dy === openY * 2) continue;
        putStructure(cx + dx, cy + dy, 'dungeon_wall');
      }
    }
    putStructure(cx, cy, 'chest_loot');
    putStructure(cx - openX, cy - openY, 'trial_obelisk');
    drawPath([
      [cx + openX * 3, cy + openY * 3],
      [cx + openX * 4, cy + openY * 2],
      [cx + openX * 6, cy + openY * 3],
    ]);
  }

  // Hidden resource clearings on the outer ring (rare trees, high-tier rocks,
  // magma crystal and rich fishing run-offs).
  const clearings: Array<[number, number, string[]]> = [
    [62, 8, ['tree_magic', 'ore_runite', 'ore_aether', 'tree_yew']],
    [118, 8, ['tree_magic', 'ore_runite', 'ore_mithril', 'tree_magic']],
    [62, 171, ['tree_magic', 'ore_aether', 'ore_runite', 'tree_yew']],
    [118, 171, ['tree_magic', 'ore_runite', 'ore_mithril', 'ore_aether']],
    [7, 78, ['ore_aether', 'tree_magic', 'ore_runite', 'tree_yew']],
    [172, 78, ['ore_aether', 'tree_magic', 'ore_runite', 'tree_yew']],
    [7, 112, ['fishing_spot_deep', 'tree_yew', 'ore_mithril', 'ore_runite']],
    [172, 112, ['fishing_spot_deep', 'tree_yew', 'ore_mithril', 'ore_runite']],
  ];
  const spots: Array<[number, number]> = [
    [-2, 0],
    [2, 0],
    [0, -2],
    [0, 2],
    [-2, -2],
    [2, 2],
    [-2, 2],
    [2, -2],
    [0, -3],
    [3, 0],
  ];
  for (const [cx, cy, tiles] of clearings) {
    spots.forEach(([dx, dy], index) => {
      const tile = tiles[index % tiles.length];
      putResource(cx + dx, cy + dy, tile);
    });
  }

  // Wider exploration trails that link the outer ring to the existing road ends.
  drawPath([
    [8, 6],
    [22, 5],
    [40, 5],
    [62, 5],
    [88, 5],
    [118, 5],
    [142, 5],
    [160, 5],
    [172, 8],
  ]);
  drawPath([
    [172, 8],
    [175, 34],
    [174, 60],
    [175, 92],
    [173, 124],
    [170, 150],
    [172, 172],
  ]);
  drawPath([
    [8, 172],
    [34, 174],
    [64, 174],
    [94, 174],
    [124, 174],
    [150, 173],
    [172, 172],
  ]);
  drawPath([
    [7, 6],
    [5, 34],
    [6, 62],
    [5, 92],
    [7, 124],
    [8, 150],
    [8, 172],
  ]);
}
