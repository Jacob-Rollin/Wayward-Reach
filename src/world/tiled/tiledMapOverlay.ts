/**
 * Draws Tiled map edits (cells that differ from the generated baseline) on top
 * of the 2D world map and the corner minimap.
 *
 * - `drawTiledMapOverlay()`: coloured tile squares, called inside
 *   drawMapTerrain() while the canvas context is in world coordinates.
 * - `drawTiledMapIcons()`: clean badge icons for the new marker/resource tiles
 *   (ore_coal, scrap_pile, plasma_crystal, gates, NPCs, trial obelisk and
 *   fishing_spot_deep), called from drawMapMarkers() in screen coordinates so
 *   the icons sit above dots and use the radar/world pixel sizes.
 */
import { buildOverworldBaseline, type MapBaseline } from './mapBaseline';
import { TILE_BY_NAME, TILED_TILE_LAYERS, type TileDef, type TileMapIcon } from './tileCatalog';
import { getOverworldMap, tileCenter, tileNameAt, type TiledMap } from './tiledMaps';

let baselineCache: MapBaseline | null = null;

function getBaseline(): MapBaseline {
  if (!baselineCache) baselineCache = buildOverworldBaseline();
  return baselineCache;
}

export function drawTiledMapOverlay(ctx: CanvasRenderingContext2D): void {
  const map = getOverworldMap();
  if (!map) return;
  const baseline = getBaseline();
  ctx.save();
  for (const layer of TILED_TILE_LAYERS) {
    for (let ty = 0; ty < map.height; ty++) {
      for (let tx = 0; tx < map.width; tx++) {
        const name = tileNameAt(map, layer, tx, ty);
        if (!name) continue;
        if (name === (baseline.layers[layer][ty]?.[tx] ?? null)) continue;
        const def: TileDef | undefined = TILE_BY_NAME.get(name);
        if (!def || def.layer !== layer) continue;
        ctx.globalAlpha = layer === 'resources' ? 0.9 : 0.8;
        ctx.fillStyle = def.color;
        ctx.fillRect(
          map.originX + tx * map.unitsPerTile,
          map.originZ + ty * map.unitsPerTile,
          map.unitsPerTile,
          map.unitsPerTile,
        );
      }
    }
  }
  ctx.restore();
}

// ---------------------------------------------------------------------------
// Map badge icons for the added tile types
// ---------------------------------------------------------------------------

interface TiledIconMark {
  x: number;
  z: number;
  icon: TileMapIcon;
}

let iconCache: { map: TiledMap; marks: TiledIconMark[] } | null = null;

/** Edited cells that carry an icon definition (cached per loaded map). */
function getIconMarks(map: TiledMap): TiledIconMark[] {
  if (iconCache && iconCache.map === map) return iconCache.marks;
  const baseline = getBaseline();
  const marks: TiledIconMark[] = [];
  for (const layer of TILED_TILE_LAYERS) {
    for (let ty = 0; ty < map.height; ty++) {
      for (let tx = 0; tx < map.width; tx++) {
        const name = tileNameAt(map, layer, tx, ty);
        if (!name) continue;
        if (name === (baseline.layers[layer][ty]?.[tx] ?? null)) continue;
        const def: TileDef | undefined = TILE_BY_NAME.get(name);
        if (!def || def.layer !== layer || !def.mapIcon) continue;
        const { x, z } = tileCenter(map, tx, ty);
        marks.push({ x, z, icon: def.mapIcon });
      }
    }
  }
  iconCache = { map, marks };
  return marks;
}

const ICON_STYLE: Record<TileMapIcon, { bg: string; ring: string }> = {
  ore_tin: { bg: '#1d2a2f', ring: '#cfd6db' },
  ore_coal: { bg: '#191920', ring: '#8d8d9c' },
  scrap_pile: { bg: '#2c1c12', ring: '#d08a48' },
  plasma_crystal: { bg: '#24123d', ring: '#c98bff' },
  wooden_gate: { bg: '#2b2113', ring: '#d0a565' },
  guild_gate: { bg: '#1c2229', ring: '#e6c04a' },
  npc_slayer: { bg: '#31151a', ring: '#ff8a7e' },
  npc_archivist: { bg: '#221838', ring: '#b89cff' },
  npc_quest: { bg: '#152436', ring: '#ffd45e' },
  trial_obelisk: { bg: '#1c1838', ring: '#a99cff' },
  fishing_spot_deep: { bg: '#0f2c3f', ring: '#7fe0ff' },
  ladder_down: { bg: '#1a1712', ring: '#c49a5e' },
  ladder_up: { bg: '#1c1810', ring: '#e0b878' },
  stairs_up: { bg: '#1f211c', ring: '#d8cfb8' },
  stairs_down: { bg: '#15171a', ring: '#a8a092' },
  portal_pad: { bg: '#141a33', ring: '#7df3ff' },
  wilderness_ditch: { bg: '#241417', ring: '#ff6a6a' },
  chest_loot: { bg: '#2a1c0e', ring: '#e6c04a' },
  boss_spawn: { bg: '#2a0f14', ring: '#ff5a5a' },
  player_spawn: { bg: '#10261a', ring: '#7dffb0' },
  spawn_goblin: { bg: '#152412', ring: '#8fd07a' },
  spawn_skeleton: { bg: '#22211c', ring: '#e4dfcc' },
  spawn_spider: { bg: '#1e142c', ring: '#c79bf0' },
  spawn_rock_crab: { bg: '#2a1c12', ring: '#e0a468' },
  spawn_dark_knight: { bg: '#18121f', ring: '#b48ad0' },
  spawn_drone: { bg: '#101f26', ring: '#7df3ff' },
  spawn_mech: { bg: '#1e1e24', ring: '#ff9a4a' },
  boss_goblin_warlord: { bg: '#2a1410', ring: '#ff7a5a' },
  boss_moss_giant: { bg: '#12200f', ring: '#7dff8a' },
  boss_stone_golem: { bg: '#221d16', ring: '#ffb347' },
  boss_swamp_lich: { bg: '#10201b', ring: '#b07bff' },
  boss_ember_dragon: { bg: '#2a100e', ring: '#ff6a3a' },
  boss_chaos_titan: { bg: '#22102a', ring: '#ff5a6a' },
  boss_overlord_prime: { bg: '#101624', ring: '#7df3ff' },
  campfire_cook: { bg: '#2a1a10', ring: '#ffb65a' },
  npc_vendor_general: { bg: '#122030', ring: '#ffd45e' },
  npc_vendor_dwarf: { bg: '#2a1e12', ring: '#e8b878' },
  npc_vendor_ranger: { bg: '#122416', ring: '#8fe08a' },
  npc_vendor_tech: { bg: '#10222a', ring: '#7df3ff' },
  spawn_cyber_hound: { bg: '#101f26', ring: '#8fe6ff' },
  spawn_shield_bot: { bg: '#16202a', ring: '#b8d8ee' },
  boss_arc_warden: { bg: '#181233', ring: '#7df3ff' },
  bounty_board: { bg: '#2a1e10', ring: '#ffd36e' },
};

const INK = '#08100e';

function fillStroke(ctx: CanvasRenderingContext2D, fill: string, lineWidth = 0.14, stroke = INK): void {
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = lineWidth;
  ctx.strokeStyle = stroke;
  ctx.stroke();
}

function diamond(ctx: CanvasRenderingContext2D, cx: number, cy: number, rx: number, ry: number): void {
  ctx.beginPath();
  ctx.moveTo(cx, cy - ry);
  ctx.lineTo(cx + rx, cy);
  ctx.lineTo(cx, cy + ry);
  ctx.lineTo(cx - rx, cy);
  ctx.closePath();
}

function drawOreGlyph(ctx: CanvasRenderingContext2D, base: string, facet: string, sparkle: string): void {
  ctx.beginPath();
  ctx.moveTo(-0.12, -0.62);
  ctx.lineTo(0.42, -0.32);
  ctx.lineTo(0.56, 0.22);
  ctx.lineTo(0.18, 0.58);
  ctx.lineTo(-0.42, 0.5);
  ctx.lineTo(-0.62, 0.02);
  ctx.closePath();
  fillStroke(ctx, base);
  ctx.beginPath();
  ctx.moveTo(-0.12, -0.62);
  ctx.lineTo(0.08, -0.08);
  ctx.lineTo(-0.42, 0.5);
  ctx.closePath();
  ctx.fillStyle = facet;
  ctx.fill();
  // Sparkle chip: white for tin, ember orange for coal.
  ctx.beginPath();
  ctx.moveTo(0.3, -0.02);
  ctx.lineTo(0.4, 0.12);
  ctx.lineTo(0.3, 0.26);
  ctx.lineTo(0.2, 0.12);
  ctx.closePath();
  ctx.fillStyle = sparkle;
  ctx.fill();
}

function drawScrapGlyph(ctx: CanvasRenderingContext2D): void {
  ctx.lineWidth = 0.12;
  ctx.strokeStyle = '#1c0f06';
  ctx.fillStyle = '#c07a3a';
  for (let i = 0; i < 8; i++) {
    ctx.save();
    ctx.rotate((i / 8) * Math.PI * 2);
    ctx.beginPath();
    ctx.rect(-0.16, -0.88, 0.32, 0.4);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
  ctx.beginPath();
  ctx.arc(0, 0, 0.6, 0, Math.PI * 2);
  fillStroke(ctx, '#c07a3a', 0.14, '#1c0f06');
  ctx.beginPath();
  ctx.arc(0, 0, 0.23, 0, Math.PI * 2);
  ctx.fillStyle = '#2c1c12';
  ctx.fill();
}

function drawPlasmaGlyph(ctx: CanvasRenderingContext2D): void {
  diamond(ctx, -0.42, 0.34, 0.16, 0.36);
  fillStroke(ctx, '#7a2bd6', 0.11, '#1a0a2e');
  diamond(ctx, 0.42, 0.28, 0.14, 0.32);
  fillStroke(ctx, '#9b3df0', 0.11, '#1a0a2e');
  diamond(ctx, 0, 0, 0.38, 0.78);
  fillStroke(ctx, '#b04dff', 0.14, '#1a0a2e');
  diamond(ctx, 0, -0.04, 0.15, 0.4);
  ctx.fillStyle = '#f1d2ff';
  ctx.fill();
}

function drawWoodenGateGlyph(ctx: CanvasRenderingContext2D): void {
  ctx.fillStyle = '#d0a565';
  ctx.strokeStyle = '#2a1a0c';
  ctx.lineWidth = 0.13;
  ctx.beginPath();
  ctx.rect(-0.74, -0.34, 0.22, 0.9);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.rect(0.52, -0.34, 0.22, 0.9);
  ctx.fill();
  ctx.stroke();
  // Leaves swung open: clear walkable gap between the posts.
  ctx.lineCap = 'round';
  const leaves: Array<[number, number, number, number]> = [
    [-0.63, -0.26, -0.88, -0.74],
    [0.63, -0.26, 0.88, -0.74],
  ];
  for (const [x0, y0, x1, y1] of leaves) {
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.lineWidth = 0.3;
    ctx.strokeStyle = '#2a1a0c';
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.lineWidth = 0.17;
    ctx.strokeStyle = '#c69a5e';
    ctx.stroke();
  }
}

function drawGuildGateGlyph(ctx: CanvasRenderingContext2D): void {
  ctx.beginPath();
  ctx.rect(-0.56, -0.52, 1.12, 0.98);
  fillStroke(ctx, '#7c8794', 0.14, '#0e1318');
  ctx.strokeStyle = '#39414c';
  ctx.lineWidth = 0.09;
  for (const x of [-0.26, 0, 0.26]) {
    ctx.beginPath();
    ctx.moveTo(x, -0.44);
    ctx.lineTo(x, 0.38);
    ctx.stroke();
  }
  // Padlock: shackle, body, keyhole.
  ctx.beginPath();
  ctx.arc(0, 0.04, 0.17, Math.PI, 0);
  ctx.lineWidth = 0.14;
  ctx.strokeStyle = '#e6c04a';
  ctx.stroke();
  ctx.beginPath();
  ctx.rect(-0.27, 0.02, 0.54, 0.42);
  fillStroke(ctx, '#e6c04a', 0.12, '#3a2a08');
  ctx.beginPath();
  ctx.arc(0, 0.19, 0.09, 0, Math.PI * 2);
  ctx.fillStyle = '#3a2a08';
  ctx.fill();
  ctx.fillRect(-0.04, 0.19, 0.08, 0.16);
}

function drawSlayerGlyph(ctx: CanvasRenderingContext2D): void {
  // Upright sword.
  ctx.beginPath();
  ctx.moveTo(-0.1, 0.2);
  ctx.lineTo(-0.1, -0.62);
  ctx.lineTo(0, -0.86);
  ctx.lineTo(0.1, -0.62);
  ctx.lineTo(0.1, 0.2);
  ctx.closePath();
  fillStroke(ctx, '#eef2f5', 0.13, '#10161a');
  // Crossguard and pommel.
  ctx.beginPath();
  ctx.rect(-0.36, 0.2, 0.72, 0.15);
  fillStroke(ctx, '#ffb347', 0.12, '#10161a');
  ctx.beginPath();
  ctx.arc(0, 0.6, 0.14, 0, Math.PI * 2);
  fillStroke(ctx, '#ffb347', 0.12, '#10161a');
  ctx.beginPath();
  ctx.moveTo(0, 0.2);
  ctx.lineTo(0, 0.48);
  ctx.lineWidth = 0.13;
  ctx.strokeStyle = '#3a2a22';
  ctx.stroke();
}

function drawArchivistGlyph(ctx: CanvasRenderingContext2D): void {
  // Open book with page lines.
  ctx.beginPath();
  ctx.moveTo(-0.7, -0.36);
  ctx.lineTo(-0.06, -0.5);
  ctx.lineTo(-0.06, 0.44);
  ctx.lineTo(-0.7, 0.6);
  ctx.closePath();
  fillStroke(ctx, '#f4ecd8', 0.13, '#150d2b');
  ctx.beginPath();
  ctx.moveTo(0.7, -0.36);
  ctx.lineTo(0.06, -0.5);
  ctx.lineTo(0.06, 0.44);
  ctx.lineTo(0.7, 0.6);
  ctx.closePath();
  fillStroke(ctx, '#f4ecd8', 0.13, '#150d2b');
  ctx.strokeStyle = '#8f82b8';
  ctx.lineWidth = 0.075;
  for (const y of [-0.16, 0.08, 0.32]) {
    ctx.beginPath();
    ctx.moveTo(-0.56, y - 0.02);
    ctx.lineTo(-0.2, y - 0.08);
    ctx.moveTo(0.2, y - 0.08);
    ctx.lineTo(0.56, y - 0.02);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(0, -0.5);
  ctx.lineTo(0, 0.48);
  ctx.lineWidth = 0.12;
  ctx.strokeStyle = '#2a1a4a';
  ctx.stroke();
}

function drawQuestGlyph(ctx: CanvasRenderingContext2D): void {
  ctx.beginPath();
  ctx.moveTo(-0.19, -0.64);
  ctx.lineTo(0.19, -0.64);
  ctx.lineTo(0.1, 0.12);
  ctx.lineTo(-0.1, 0.12);
  ctx.closePath();
  fillStroke(ctx, '#ffd45e', 0.14, '#1a1206');
  ctx.beginPath();
  ctx.arc(0, 0.48, 0.18, 0, Math.PI * 2);
  fillStroke(ctx, '#ffd45e', 0.14, '#1a1206');
}

function drawObeliskGlyph(ctx: CanvasRenderingContext2D): void {
  ctx.beginPath();
  ctx.rect(-0.52, 0.5, 1.04, 0.2);
  fillStroke(ctx, '#8b7fe0', 0.13, '#0e0b20');
  ctx.beginPath();
  ctx.moveTo(-0.36, 0.5);
  ctx.lineTo(-0.2, -0.4);
  ctx.lineTo(0, -0.88);
  ctx.lineTo(0.2, -0.4);
  ctx.lineTo(0.36, 0.5);
  ctx.closePath();
  fillStroke(ctx, '#d9d2ff', 0.14, '#0e0b20');
  diamond(ctx, 0, -0.08, 0.11, 0.22);
  ctx.fillStyle = '#4ad9f0';
  ctx.fill();
}

function drawDeepFishGlyph(ctx: CanvasRenderingContext2D): void {
  // Tier-up chevron above the fish.
  ctx.beginPath();
  ctx.moveTo(-0.34, -0.44);
  ctx.lineTo(0, -0.72);
  ctx.lineTo(0.34, -0.44);
  ctx.lineWidth = 0.17;
  ctx.strokeStyle = '#ffd45e';
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.stroke();
  // Fish body and tail.
  ctx.beginPath();
  ctx.moveTo(0.46, 0.16);
  ctx.lineTo(0.86, -0.06);
  ctx.lineTo(0.86, 0.38);
  ctx.closePath();
  fillStroke(ctx, '#c9f3ff', 0.12, '#06202c');
  ctx.beginPath();
  ctx.ellipse(0.02, 0.16, 0.54, 0.32, 0, 0, Math.PI * 2);
  fillStroke(ctx, '#e8fbff', 0.13, '#06202c');
  ctx.beginPath();
  ctx.arc(-0.28, 0.08, 0.075, 0, Math.PI * 2);
  ctx.fillStyle = '#06202c';
  ctx.fill();
}

function drawLadderGlyph(ctx: CanvasRenderingContext2D, down: boolean): void {
  if (down) {
    // Dark pit with the ladder descending into it.
    ctx.beginPath();
    ctx.rect(-0.58, -0.46, 1.16, 0.94);
    fillStroke(ctx, '#14110f', 0.13, '#c49a5e');
  }
  ctx.strokeStyle = down ? '#e0b878' : '#f0d09a';
  ctx.lineWidth = 0.14;
  ctx.lineCap = 'round';
  const top = down ? -0.56 : -0.66;
  const bottom = down ? 0.26 : 0.66;
  ctx.beginPath();
  ctx.moveTo(-0.24, top);
  ctx.lineTo(-0.24, bottom);
  ctx.moveTo(0.24, top);
  ctx.lineTo(0.24, bottom);
  for (let y = top + 0.2; y < bottom - 0.05; y += 0.24) {
    ctx.moveTo(-0.24, y);
    ctx.lineTo(0.24, y);
  }
  ctx.stroke();
}

function drawStairsGlyph(ctx: CanvasRenderingContext2D, up: boolean): void {
  // Staircase profile: higher on the left when ascending right, flipped when descending.
  ctx.beginPath();
  if (up) {
    ctx.moveTo(-0.72, 0.6);
    ctx.lineTo(-0.72, 0.28);
    ctx.lineTo(-0.26, 0.28);
    ctx.lineTo(-0.26, -0.06);
    ctx.lineTo(0.2, -0.06);
    ctx.lineTo(0.2, -0.4);
    ctx.lineTo(0.66, -0.4);
    ctx.lineTo(0.66, 0.6);
  } else {
    ctx.moveTo(-0.66, -0.4);
    ctx.lineTo(-0.2, -0.4);
    ctx.lineTo(-0.2, -0.06);
    ctx.lineTo(0.26, -0.06);
    ctx.lineTo(0.26, 0.28);
    ctx.lineTo(0.72, 0.28);
    ctx.lineTo(0.72, 0.6);
    ctx.lineTo(-0.66, 0.6);
  }
  ctx.closePath();
  fillStroke(ctx, up ? '#d8cfb8' : '#a8a092', 0.13, '#0e1114');
  // Direction chevron.
  ctx.beginPath();
  if (up) {
    ctx.moveTo(0.02, -0.56);
    ctx.lineTo(0.22, -0.82);
    ctx.lineTo(0.42, -0.56);
  } else {
    ctx.moveTo(-0.42, 0.48);
    ctx.lineTo(-0.22, 0.74);
    ctx.lineTo(-0.02, 0.48);
  }
  ctx.lineWidth = 0.17;
  ctx.strokeStyle = up ? '#ffd45e' : '#7fe0ff';
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.stroke();
}

function drawPortalPadGlyph(ctx: CanvasRenderingContext2D): void {
  ctx.beginPath();
  ctx.arc(0, 0.02, 0.64, 0, Math.PI * 2);
  ctx.lineWidth = 0.17;
  ctx.strokeStyle = '#7df3ff';
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0.02, 0.36, 0, Math.PI * 2);
  fillStroke(ctx, '#5b2bd6', 0.12, '#e6d8ff');
  ctx.beginPath();
  ctx.arc(0, 0.02, 0.12, 0, Math.PI * 2);
  ctx.fillStyle = '#f2e6ff';
  ctx.fill();
  ctx.fillStyle = '#9ff4ff';
  for (const [x, y] of [[0.54, -0.44], [-0.6, -0.18], [0.2, 0.66]] as const) {
    ctx.beginPath();
    ctx.arc(x, y, 0.09, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawWildernessDitchGlyph(ctx: CanvasRenderingContext2D): void {
  // Red boundary dash across the bottom, skull post above it.
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-0.72, 0.62);
  ctx.lineTo(0.72, 0.62);
  ctx.lineWidth = 0.22;
  ctx.strokeStyle = '#ff5a5a';
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-0.42, 0.62);
  ctx.lineTo(0.42, 0.62);
  ctx.lineWidth = 0.09;
  ctx.strokeStyle = '#2a1418';
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, -0.16, 0.4, 0, Math.PI * 2);
  fillStroke(ctx, '#f0e6d0', 0.13, '#140c0c');
  ctx.fillStyle = '#140c0c';
  for (const x of [-0.15, 0.15]) {
    ctx.beginPath();
    ctx.arc(x, -0.2, 0.1, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.beginPath();
  ctx.moveTo(0, -0.08);
  ctx.lineTo(-0.07, 0.06);
  ctx.lineTo(0.07, 0.06);
  ctx.closePath();
  ctx.fill();
  ctx.fillRect(-0.16, 0.2, 0.32, 0.12);
}

function drawChestGlyph(ctx: CanvasRenderingContext2D): void {
  // Lid, body, iron bands and gold lock.
  ctx.beginPath();
  ctx.moveTo(-0.68, -0.08);
  ctx.quadraticCurveTo(0, -0.62, 0.68, -0.08);
  ctx.closePath();
  fillStroke(ctx, '#c07a3a', 0.13, '#1a0e05');
  ctx.beginPath();
  ctx.rect(-0.68, -0.1, 1.36, 0.62);
  fillStroke(ctx, '#a86a32', 0.13, '#1a0e05');
  ctx.fillStyle = '#3a3a42';
  ctx.fillRect(-0.42, -0.38, 0.14, 0.9);
  ctx.fillRect(0.28, -0.38, 0.14, 0.9);
  ctx.beginPath();
  ctx.rect(-0.18, -0.06, 0.36, 0.32);
  fillStroke(ctx, '#ffd45e', 0.11, '#3a2a08');
  ctx.beginPath();
  ctx.arc(0, 0.03, 0.07, 0, Math.PI * 2);
  ctx.fillStyle = '#3a2a08';
  ctx.fill();
  ctx.fillRect(-0.03, 0.03, 0.06, 0.13);
}

function drawBossSpawnGlyph(ctx: CanvasRenderingContext2D): void {
  // Crosshair ring with a red-rimmed boss skull.
  ctx.beginPath();
  ctx.arc(0, 0, 0.72, 0, Math.PI * 2);
  ctx.lineWidth = 0.13;
  ctx.strokeStyle = '#ff5a5a';
  ctx.stroke();
  ctx.lineWidth = 0.12;
  ctx.beginPath();
  for (const [x0, y0, x1, y1] of [[0, -0.92, 0, -0.6], [0, 0.6, 0, 0.92], [-0.92, 0, -0.6, 0], [0.6, 0, 0.92, 0]] as const) {
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
  }
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, -0.08, 0.36, 0, Math.PI * 2);
  fillStroke(ctx, '#f2e6d0', 0.12, '#140c0c');
  ctx.beginPath();
  ctx.rect(-0.2, 0.14, 0.4, 0.2);
  fillStroke(ctx, '#f2e6d0', 0.11, '#140c0c');
  ctx.fillStyle = '#140c0c';
  for (const x of [-0.13, 0.13]) {
    ctx.beginPath();
    ctx.arc(x, -0.1, 0.09, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillRect(-0.1, 0.2, 0.06, 0.12);
  ctx.fillRect(0.04, 0.2, 0.06, 0.12);
}

function drawPlayerSpawnGlyph(ctx: CanvasRenderingContext2D): void {
  ctx.beginPath();
  ctx.arc(0, 0.42, 0.6, 0, Math.PI * 2);
  ctx.strokeStyle = '#7dffb0';
  ctx.lineWidth = 0.14;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0, -0.78);
  ctx.lineTo(0, 0.46);
  ctx.strokeStyle = '#ffe2a0';
  ctx.lineWidth = 0.15;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0.08, -0.78);
  ctx.lineTo(0.64, -0.5);
  ctx.lineTo(0.08, -0.22);
  ctx.closePath();
  fillStroke(ctx, '#4fd98a', 0.11, '#0a1a12');
  ctx.beginPath();
  ctx.arc(0, 0.44, 0.14, 0, Math.PI * 2);
  ctx.fillStyle = '#ffe2a0';
  ctx.fill();
}

function drawEnemySpawnGlyph(ctx: CanvasRenderingContext2D, color: string, accent: string): void {
  // Horned monster head with bright eyes.
  ctx.beginPath();
  ctx.moveTo(-0.32, -0.42);
  ctx.lineTo(-0.66, -0.78);
  ctx.lineTo(-0.12, -0.56);
  ctx.closePath();
  fillStroke(ctx, accent, 0.1, '#101610');
  ctx.beginPath();
  ctx.moveTo(0.32, -0.42);
  ctx.lineTo(0.66, -0.78);
  ctx.lineTo(0.12, -0.56);
  ctx.closePath();
  fillStroke(ctx, accent, 0.1, '#101610');
  ctx.beginPath();
  ctx.moveTo(-0.56, -0.08);
  ctx.lineTo(-0.36, -0.46);
  ctx.lineTo(0.36, -0.46);
  ctx.lineTo(0.56, -0.08);
  ctx.lineTo(0.44, 0.44);
  ctx.lineTo(0, 0.66);
  ctx.lineTo(-0.44, 0.44);
  ctx.closePath();
  fillStroke(ctx, color, 0.12, '#101610');
  for (const x of [-0.2, 0.2]) {
    ctx.beginPath();
    ctx.arc(x, 0.04, 0.11, 0, Math.PI * 2);
    ctx.fillStyle = '#101610';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x, 0.04, 0.055, 0, Math.PI * 2);
    ctx.fillStyle = accent;
    ctx.fill();
  }
}

function drawShieldBotGlyph(ctx: CanvasRenderingContext2D): void {
  // Heavy shield plate with a single glowing optic.
  ctx.beginPath();
  ctx.moveTo(-0.52, -0.48);
  ctx.lineTo(0.52, -0.48);
  ctx.lineTo(0.62, 0.12);
  ctx.quadraticCurveTo(0.5, 0.62, 0, 0.78);
  ctx.quadraticCurveTo(-0.5, 0.62, -0.62, 0.12);
  ctx.closePath();
  fillStroke(ctx, '#5c7a94', 0.12, INK);
  ctx.beginPath();
  ctx.arc(0, 0.02, 0.2, 0, Math.PI * 2);
  fillStroke(ctx, '#101820', 0.1, INK);
  ctx.beginPath();
  ctx.arc(0, 0.02, 0.1, 0, Math.PI * 2);
  ctx.fillStyle = '#7df3ff';
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-0.3, 0.36);
  ctx.lineTo(0.3, 0.36);
  ctx.strokeStyle = '#b8d8ee';
  ctx.lineWidth = 0.08;
  ctx.stroke();
}

function drawArcWardenGlyph(ctx: CanvasRenderingContext2D): void {
  // Armored trilobite warden under a live arc halo with an EMP ring.
  ctx.beginPath();
  ctx.arc(0, 0, 0.8, 0, Math.PI * 2);
  ctx.strokeStyle = '#7df3ff';
  ctx.lineWidth = 0.08;
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(0, 0.14, 0.42, 0.34, 0, 0, Math.PI * 2);
  fillStroke(ctx, '#7b6bd6', 0.12, INK);
  ctx.beginPath();
  ctx.arc(0, -0.28, 0.22, 0, Math.PI * 2);
  fillStroke(ctx, '#4a3a8a', 0.1, INK);
  for (const x of [-0.1, 0.1]) {
    ctx.beginPath();
    ctx.arc(x, -0.28, 0.06, 0, Math.PI * 2);
    ctx.fillStyle = '#7df3ff';
    ctx.fill();
  }
  ctx.beginPath();
  ctx.moveTo(-0.44, 0.18);
  ctx.lineTo(-0.74, 0.36);
  ctx.moveTo(0.44, 0.18);
  ctx.lineTo(0.74, 0.36);
  ctx.strokeStyle = '#b8a6ff';
  ctx.lineWidth = 0.1;
  ctx.stroke();
}

function drawBossNamedGlyph(ctx: CanvasRenderingContext2D, color: string, horn: string): void {
  // Horned skull ringed by the boss colour.
  ctx.beginPath();
  ctx.moveTo(-0.4, -0.26);
  ctx.quadraticCurveTo(-0.9, -0.66, -0.72, -0.02);
  ctx.closePath();
  fillStroke(ctx, horn, 0.1, '#140c0c');
  ctx.beginPath();
  ctx.moveTo(0.4, -0.26);
  ctx.quadraticCurveTo(0.9, -0.66, 0.72, -0.02);
  ctx.closePath();
  fillStroke(ctx, horn, 0.1, '#140c0c');
  ctx.beginPath();
  ctx.arc(0, -0.06, 0.44, 0, Math.PI * 2);
  fillStroke(ctx, '#f2e6d0', 0.12, '#140c0c');
  ctx.beginPath();
  ctx.rect(-0.24, 0.2, 0.48, 0.26);
  fillStroke(ctx, '#f2e6d0', 0.11, '#140c0c');
  ctx.fillStyle = '#140c0c';
  for (const x of [-0.16, 0.16]) {
    ctx.beginPath();
    ctx.arc(x, -0.08, 0.1, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillRect(-0.12, 0.26, 0.07, 0.14);
  ctx.fillRect(0.05, 0.26, 0.07, 0.14);
  ctx.beginPath();
  ctx.arc(0, -0.06, 0.55, Math.PI * 1.08, Math.PI * 1.92);
  ctx.strokeStyle = color;
  ctx.lineWidth = 0.11;
  ctx.stroke();
}

function drawCampfireCookGlyph(ctx: CanvasRenderingContext2D): void {
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#8a5a2c';
  ctx.lineWidth = 0.16;
  ctx.beginPath();
  ctx.moveTo(-0.58, 0.6);
  ctx.lineTo(0.46, 0.42);
  ctx.moveTo(-0.46, 0.42);
  ctx.lineTo(0.58, 0.6);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0, 0.34);
  ctx.quadraticCurveTo(-0.52, 0.08, -0.3, -0.32);
  ctx.quadraticCurveTo(-0.16, -0.06, 0, -0.52);
  ctx.quadraticCurveTo(0.18, -0.1, 0.32, -0.34);
  ctx.quadraticCurveTo(0.54, 0.1, 0, 0.34);
  ctx.closePath();
  fillStroke(ctx, '#ff8a2a', 0.11, '#2a1408');
  ctx.beginPath();
  ctx.moveTo(0, 0.24);
  ctx.quadraticCurveTo(-0.24, 0.06, -0.1, -0.18);
  ctx.quadraticCurveTo(0, -0.04, 0.12, -0.2);
  ctx.quadraticCurveTo(0.28, 0.08, 0, 0.24);
  ctx.closePath();
  ctx.fillStyle = '#ffe27a';
  ctx.fill();
}

function drawVendorGlyph(ctx: CanvasRenderingContext2D, accent: string, hat: 'cap' | 'helm' | 'hood' | 'visor'): void {
  // Merchant bust behind a shop counter.
  ctx.beginPath();
  ctx.moveTo(-0.62, 0.66);
  ctx.quadraticCurveTo(-0.58, 0.1, 0, 0.06);
  ctx.quadraticCurveTo(0.58, 0.1, 0.62, 0.66);
  ctx.closePath();
  fillStroke(ctx, '#4a6a8a', 0.12, '#0c141c');
  ctx.beginPath();
  ctx.arc(0, -0.24, 0.32, 0, Math.PI * 2);
  fillStroke(ctx, '#e2b98e', 0.11, '#1c1208');
  ctx.beginPath();
  ctx.rect(-0.72, 0.52, 1.44, 0.2);
  fillStroke(ctx, '#8a6538', 0.12, '#1c1208');
  if (hat === 'cap') {
    ctx.beginPath();
    ctx.rect(-0.36, -0.66, 0.72, 0.24);
    fillStroke(ctx, accent, 0.11, '#1c1208');
  } else if (hat === 'helm') {
    ctx.beginPath();
    ctx.arc(0, -0.3, 0.4, Math.PI, 0);
    ctx.closePath();
    fillStroke(ctx, accent, 0.12, '#1c1208');
  } else if (hat === 'hood') {
    ctx.beginPath();
    ctx.moveTo(-0.44, -0.1);
    ctx.quadraticCurveTo(-0.4, -0.82, 0, -0.86);
    ctx.quadraticCurveTo(0.4, -0.82, 0.44, -0.1);
    ctx.closePath();
    fillStroke(ctx, accent, 0.12, '#0c1a10');
  } else {
    ctx.beginPath();
    ctx.rect(-0.38, -0.36, 0.76, 0.22);
    fillStroke(ctx, accent, 0.1, '#0a1a20');
    ctx.beginPath();
    ctx.rect(0.24, -0.72, 0.1, 0.24);
    fillStroke(ctx, accent, 0.08, '#0a1a20');
  }
}

function drawBountyBoardGlyph(ctx: CanvasRenderingContext2D): void {
  ctx.beginPath();
  ctx.rect(-0.72, -0.5, 0.48, 0.62);
  fillStroke(ctx, '#f2e6c4', 0.11, '#1c1208');
  ctx.beginPath();
  ctx.rect(-0.1, -0.56, 0.48, 0.46);
  fillStroke(ctx, '#ffd9e2', 0.11, '#1c1208');
  ctx.beginPath();
  ctx.rect(0.24, -0.42, 0.44, 0.54);
  fillStroke(ctx, '#dfe8ff', 0.11, '#1c1208');
  ctx.beginPath();
  ctx.rect(-0.86, 0.36, 1.72, 0.22);
  fillStroke(ctx, '#8a6538', 0.12, '#1c1208');
  ctx.beginPath();
  ctx.arc(-0.42, -0.22, 0.07, 0, Math.PI * 2);
  ctx.fillStyle = '#c9a46a';
  ctx.fill();
}

function drawTileGlyph(ctx: CanvasRenderingContext2D, icon: TileMapIcon): void {
  switch (icon) {
    case 'ore_tin':
      drawOreGlyph(ctx, '#c0c7cc', '#e8edf0', '#ffffff');
      break;
    case 'ore_coal':
      drawOreGlyph(ctx, '#34343c', '#55555f', '#ff9b54');
      break;
    case 'scrap_pile':
      drawScrapGlyph(ctx);
      break;
    case 'plasma_crystal':
      drawPlasmaGlyph(ctx);
      break;
    case 'wooden_gate':
      drawWoodenGateGlyph(ctx);
      break;
    case 'bounty_board':
      drawBountyBoardGlyph(ctx);
      break;
    case 'guild_gate':
      drawGuildGateGlyph(ctx);
      break;
    case 'npc_slayer':
      drawSlayerGlyph(ctx);
      break;
    case 'npc_archivist':
      drawArchivistGlyph(ctx);
      break;
    case 'npc_quest':
      drawQuestGlyph(ctx);
      break;
    case 'trial_obelisk':
      drawObeliskGlyph(ctx);
      break;
    case 'fishing_spot_deep':
      drawDeepFishGlyph(ctx);
      break;
    case 'ladder_down':
      drawLadderGlyph(ctx, true);
      break;
    case 'ladder_up':
      drawLadderGlyph(ctx, false);
      break;
    case 'stairs_up':
      drawStairsGlyph(ctx, true);
      break;
    case 'stairs_down':
      drawStairsGlyph(ctx, false);
      break;
    case 'portal_pad':
      drawPortalPadGlyph(ctx);
      break;
    case 'wilderness_ditch':
      drawWildernessDitchGlyph(ctx);
      break;
    case 'chest_loot':
      drawChestGlyph(ctx);
      break;
    case 'boss_spawn':
      drawBossSpawnGlyph(ctx);
      break;
    case 'player_spawn':
      drawPlayerSpawnGlyph(ctx);
      break;
    case 'spawn_goblin':
      drawEnemySpawnGlyph(ctx, '#5fa848', '#e0c060');
      break;
    case 'spawn_skeleton':
      drawEnemySpawnGlyph(ctx, '#e4dfcc', '#9aa0aa');
      break;
    case 'spawn_spider':
      drawEnemySpawnGlyph(ctx, '#6d4696', '#c79bf0');
      break;
    case 'spawn_rock_crab':
      drawEnemySpawnGlyph(ctx, '#b8794a', '#ffc27a');
      break;
    case 'spawn_dark_knight':
      drawEnemySpawnGlyph(ctx, '#4a3a63', '#e05a6a');
      break;
    case 'spawn_drone':
      drawEnemySpawnGlyph(ctx, '#5f8fa0', '#7df3ff');
      break;
    case 'spawn_mech':
      drawEnemySpawnGlyph(ctx, '#7a7a88', '#ff9a4a');
      break;
    case 'boss_goblin_warlord':
      drawBossNamedGlyph(ctx, '#ff7a5a', '#ff6b4a');
      break;
    case 'boss_moss_giant':
      drawBossNamedGlyph(ctx, '#7dff8a', '#7db35c');
      break;
    case 'boss_stone_golem':
      drawBossNamedGlyph(ctx, '#ffb347', '#b9a57a');
      break;
    case 'boss_swamp_lich':
      drawBossNamedGlyph(ctx, '#b07bff', '#6de3c1');
      break;
    case 'boss_ember_dragon':
      drawBossNamedGlyph(ctx, '#ff6a3a', '#ff7a2f');
      break;
    case 'boss_chaos_titan':
      drawBossNamedGlyph(ctx, '#ff5a6a', '#9b4dff');
      break;
    case 'boss_overlord_prime':
      drawBossNamedGlyph(ctx, '#7df3ff', '#5a8ad6');
      break;
    case 'spawn_cyber_hound':
      drawEnemySpawnGlyph(ctx, '#4f9fc8', '#b8f4ff');
      break;
    case 'spawn_shield_bot':
      drawShieldBotGlyph(ctx);
      break;
    case 'boss_arc_warden':
      drawArcWardenGlyph(ctx);
      break;
    case 'campfire_cook':
      drawCampfireCookGlyph(ctx);
      break;
    case 'npc_vendor_general':
      drawVendorGlyph(ctx, '#e8c95a', 'cap');
      break;
    case 'npc_vendor_dwarf':
      drawVendorGlyph(ctx, '#c98a48', 'helm');
      break;
    case 'npc_vendor_ranger':
      drawVendorGlyph(ctx, '#4f9a5a', 'hood');
      break;
    case 'npc_vendor_tech':
      drawVendorGlyph(ctx, '#4fd8e8', 'visor');
      break;
  }
}

function drawTileBadge(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, icon: TileMapIcon): void {
  const style = ICON_STYLE[icon];
  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fillStyle = style.bg;
  ctx.fill();
  ctx.lineWidth = Math.max(1.1, r * 0.17);
  ctx.strokeStyle = style.ring;
  ctx.stroke();
  ctx.scale(r, r);
  ctx.lineJoin = 'round';
  drawTileGlyph(ctx, icon);
  ctx.restore();
}

/**
 * Draws badge icons for edited cells of the added tile types. Coordinates come
 * from `project`/`cull` of drawMapMarkers (screen pixels), so the same call
 * works for both the World Map and the Mini-Map radar.
 */
export function drawTiledMapIcons(
  ctx: CanvasRenderingContext2D,
  project: (x: number, z: number) => { x: number; y: number },
  detail: 'radar' | 'world',
  cull?: { x: number; y: number; r: number },
): void {
  const map = getOverworldMap();
  if (!map) return;
  const marks = getIconMarks(map);
  if (marks.length === 0) return;
  const r = detail === 'radar' ? 9 : 6.4;
  ctx.save();
  for (const mark of marks) {
    const p = project(mark.x, mark.z);
    if (cull && Math.hypot(p.x - cull.x, p.y - cull.y) > cull.r + r + 6) continue;
    drawTileBadge(ctx, p.x, p.y, r, mark.icon);
  }
  ctx.restore();
}
