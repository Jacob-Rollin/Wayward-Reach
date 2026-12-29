/**
 * Shared tile catalog for the Tiled map files (public/maps/*.json) and the
 * runtime Tiled loader. Every tile has a fixed local id (index in TILE_DEFS)
 * which becomes its glTF/Tiled gid (index + 1, after firstgid = 1).
 *
 * Map grid convention for the overworld (140 x 140 tiles):
 *   one tile = 2 x 2 world units, origin (-140, -140)
 *   world x = -140 + (tx + 0.5) * 2, world z = -140 + (ty + 0.5) * 2
 * Tiled pixel size: 32 px per tile => 16 px per world unit.
 */

export type TileCategory = 'ground' | 'roads' | 'water' | 'structures' | 'resources';
export type TiledTileLayer = 'ground' | 'water' | 'roads' | 'structures' | 'resources';
export const TILED_TILE_LAYERS: readonly TiledTileLayer[] = ['ground', 'water', 'roads', 'structures', 'resources'];
export const TILED_OBJECT_LAYERS = ['stations', 'spawns', 'triggers'] as const;

export type TreeTileKind = 'normal' | 'oak' | 'willow' | 'yew' | 'magic' | 'birch' | 'pine';
export type OreTileKind = 'copper' | 'tin' | 'iron' | 'mithril' | 'runite' | 'titanium' | 'aether' | 'coal' | 'overclocked_core';
export type SpawnTileKind = 'cow' | 'chicken' | 'enemy' | 'boss';
export type NpcTileKind = 'slayer' | 'archivist' | 'quest';
export type PropTileKind = 'scrap' | 'plasma' | 'obelisk';
export type GateTileKind = 'wooden' | 'guild';
export type TileMapIcon =
  | 'ore_tin'
  | 'ore_coal'
  | 'scrap_pile'
  | 'plasma_crystal'
  | 'wooden_gate'
  | 'guild_gate'
  | 'npc_slayer'
  | 'npc_archivist'
  | 'npc_quest'
  | 'trial_obelisk'
  | 'bounty_board'
  | 'fishing_spot_deep'
  | 'ladder_down'
  | 'ladder_up'
  | 'stairs_up'
  | 'stairs_down'
  | 'portal_pad'
  | 'wilderness_ditch'
  | 'chest_loot'
  | 'boss_spawn'
  | 'player_spawn'
  | 'spawn_goblin'
  | 'spawn_skeleton'
  | 'spawn_spider'
  | 'spawn_rock_crab'
  | 'spawn_dark_knight'
  | 'spawn_drone'
  | 'spawn_mech'
  | 'boss_goblin_warlord'
  | 'boss_moss_giant'
  | 'boss_stone_golem'
  | 'boss_swamp_lich'
  | 'boss_ember_dragon'
  | 'boss_chaos_titan'
  | 'boss_overlord_prime'
  | 'campfire_cook'
  | 'npc_vendor_general'
  | 'npc_vendor_dwarf'
  | 'npc_vendor_ranger'
  | 'spawn_cyber_hound'
  | 'spawn_shield_bot'
  | 'boss_arc_warden'
  | 'npc_vendor_tech';

export interface TileDef {
  name: string;
  category: TileCategory;
  layer: TiledTileLayer;
  color: string;
  label: string;
  /** Blocks movement when the tile is placed on the map. */
  solid?: boolean;
  /** Flat plate height for ground tiles (world units, top surface). */
  elevation?: number;
  treeKind?: TreeTileKind;
  oreTier?: OreTileKind;
  fishSpot?: boolean;
  spawnKind?: SpawnTileKind;
  /** 3D NPC figure spawned for an NPC marker tile. */
  npcKind?: NpcTileKind;
  /** 3D prop spawned for a prop tile (scrap, plasma, obelisk). */
  propKind?: PropTileKind;
  /** Gate type spawned for a gate tile. */
  gateKind?: GateTileKind;
  /** Icon drawn on the World Map and Mini-Map for edited cells of this tile. */
  mapIcon?: TileMapIcon;
}

export const TILE_DEFS: TileDef[] = [
  // ---- Ground & elevations -------------------------------------------------
  { name: 'grass', category: 'ground', layer: 'ground', color: '#5d9a4c', label: 'GR', elevation: 0 },
  { name: 'river_valley', category: 'ground', layer: 'ground', color: '#6f9a63', label: 'RV', elevation: -0.2 },
  { name: 'highland_rock', category: 'ground', layer: 'ground', color: '#8b8f86', label: 'HR', elevation: 0.6 },
  { name: 'volcanic_rock', category: 'ground', layer: 'ground', color: '#5a3b34', label: 'VR', elevation: 0.3 },
  { name: 'marsh', category: 'ground', layer: 'ground', color: '#4f6b52', label: 'MR', elevation: -0.15 },
  { name: 'tech_floor', category: 'ground', layer: 'ground', color: '#4a6b7a', label: 'TF', elevation: 0.1 },
  { name: 'stairs_ramp', category: 'ground', layer: 'ground', color: '#b08a4a', label: 'SR', elevation: 0.3 },

  // ---- Roads & water -------------------------------------------------------
  { name: 'dirt_road', category: 'roads', layer: 'roads', color: '#9c7a4e', label: 'DR' },
  { name: 'cobble_plaza', category: 'roads', layer: 'roads', color: '#a8a394', label: 'CP' },
  { name: 'river_water', category: 'water', layer: 'water', color: '#2f7fa8', label: 'RW', solid: true },
  { name: 'bridge', category: 'roads', layer: 'roads', color: '#8a5a2f', label: 'BR' },
  { name: 'dock', category: 'roads', layer: 'roads', color: '#b08b55', label: 'DK' },

  // ---- Walls & buildings ---------------------------------------------------
  { name: 'fence', category: 'structures', layer: 'structures', color: '#8a6a3f', label: 'FN', solid: true },
  { name: 'cliff_wall', category: 'structures', layer: 'structures', color: '#6f6f6f', label: 'CW', solid: true },
  { name: 'dungeon_wall', category: 'structures', layer: 'structures', color: '#3d3a44', label: 'DW', solid: true },
  { name: 'bank_hall', category: 'structures', layer: 'structures', color: '#d4af37', label: 'BK', solid: true },
  { name: 'blacksmith', category: 'structures', layer: 'structures', color: '#b5651d', label: 'BS', solid: true },
  { name: 'tavern', category: 'structures', layer: 'structures', color: '#a0522d', label: 'TV', solid: true },
  { name: 'general_store', category: 'structures', layer: 'structures', color: '#3b7dd8', label: 'GS', solid: true },
  { name: 'fletching_lodge', category: 'structures', layer: 'structures', color: '#2e8b57', label: 'FL', solid: true },
  { name: 'dwarf_forge', category: 'structures', layer: 'structures', color: '#b87333', label: 'DF', solid: true },
  { name: 'cyber_forge', category: 'structures', layer: 'structures', color: '#00e5ff', label: 'CF', solid: true },
  { name: 'prayer_altar', category: 'structures', layer: 'structures', color: '#9b7ede', label: 'PA', solid: true },
  { name: 'rift_portal', category: 'structures', layer: 'structures', color: '#c742ff', label: 'RP', solid: true },
  { name: 'dungeon_entrance', category: 'structures', layer: 'structures', color: '#5c4033', label: 'DE', solid: true },
  { name: 'exit_ladder', category: 'structures', layer: 'structures', color: '#c9a227', label: 'XL' },

  // ---- Resources & spawns --------------------------------------------------
  { name: 'tree_normal', category: 'resources', layer: 'resources', color: '#2f6b3a', label: 'TN', treeKind: 'normal' },
  { name: 'tree_oak', category: 'resources', layer: 'resources', color: '#4f8f2f', label: 'TO', treeKind: 'oak' },
  { name: 'tree_willow', category: 'resources', layer: 'resources', color: '#8fb573', label: 'TW', treeKind: 'willow' },
  { name: 'tree_yew', category: 'resources', layer: 'resources', color: '#1f4a35', label: 'TY', treeKind: 'yew' },
  { name: 'tree_magic', category: 'resources', layer: 'resources', color: '#3fa9a0', label: 'TM', treeKind: 'magic' },
  { name: 'ore_copper', category: 'resources', layer: 'resources', color: '#d9793f', label: 'CU', oreTier: 'copper' },
  { name: 'ore_tin', category: 'resources', layer: 'resources', color: '#c0c7cc', label: 'TI', oreTier: 'tin', mapIcon: 'ore_tin' },
  { name: 'ore_iron', category: 'resources', layer: 'resources', color: '#8fa3b5', label: 'IR', oreTier: 'iron' },
  { name: 'ore_mithril', category: 'resources', layer: 'resources', color: '#5be8de', label: 'MI', oreTier: 'mithril' },
  { name: 'ore_runite', category: 'resources', layer: 'resources', color: '#ff5a7a', label: 'RU', oreTier: 'runite' },
  { name: 'ore_titanium', category: 'resources', layer: 'resources', color: '#b8c4d8', label: 'TT', oreTier: 'titanium' },
  { name: 'tree_birch', category: 'resources', layer: 'resources', color: '#9ccf8a', label: 'TB', treeKind: 'birch' },
  { name: 'tree_pine', category: 'resources', layer: 'resources', color: '#245c3a', label: 'TP', treeKind: 'pine' },
  { name: 'spawn_watchtower_skeleton', category: 'structures', layer: 'structures', color: '#d9d4c2', label: 'WS', solid: false, mapIcon: 'spawn_skeleton' },
  { name: 'spawn_ironridge_golem', category: 'structures', layer: 'structures', color: '#8a8070', label: 'IG', solid: false, mapIcon: 'spawn_rock_crab' },
  { name: 'ore_aether', category: 'resources', layer: 'resources', color: '#d7b3ff', label: 'AE', oreTier: 'aether' },
  { name: 'fishing_spot', category: 'resources', layer: 'resources', color: '#4fd1e8', label: 'FS', fishSpot: true },
  { name: 'spawn_cow', category: 'resources', layer: 'resources', color: '#c8a27a', label: 'SC', spawnKind: 'cow' },
  { name: 'spawn_chicken', category: 'resources', layer: 'resources', color: '#f0e0a0', label: 'SH', spawnKind: 'chicken' },
  { name: 'spawn_enemy', category: 'resources', layer: 'resources', color: '#d64545', label: 'EN', spawnKind: 'enemy' },
  { name: 'spawn_boss', category: 'resources', layer: 'resources', color: '#8b0000', label: 'BO', spawnKind: 'boss' },

  // ---- Added tiles (appended, so every existing gid stays unchanged) --------
  // Mining & Robot-World resources.
  { name: 'ore_coal', category: 'resources', layer: 'resources', color: '#2b2b32', label: 'CL', oreTier: 'coal', mapIcon: 'ore_coal' },
  { name: 'scrap_pile', category: 'resources', layer: 'resources', color: '#8a5130', label: 'SP', propKind: 'scrap', mapIcon: 'scrap_pile' },
  { name: 'plasma_crystal', category: 'resources', layer: 'resources', color: '#b04dff', label: 'PL', propKind: 'plasma', mapIcon: 'plasma_crystal' },
  // Gates, NPCs and trial markers.
  { name: 'wooden_gate', category: 'structures', layer: 'structures', color: '#b08a4e', label: 'WG', solid: false, gateKind: 'wooden', mapIcon: 'wooden_gate' },
  { name: 'guild_gate', category: 'structures', layer: 'structures', color: '#7c8794', label: 'GG', solid: true, gateKind: 'guild', mapIcon: 'guild_gate' },
  { name: 'npc_slayer', category: 'structures', layer: 'structures', color: '#8b2e2e', label: 'SL', solid: false, npcKind: 'slayer', mapIcon: 'npc_slayer' },
  { name: 'npc_archivist', category: 'structures', layer: 'structures', color: '#5b3fa0', label: 'AR', solid: false, npcKind: 'archivist', mapIcon: 'npc_archivist' },
  { name: 'npc_quest', category: 'structures', layer: 'structures', color: '#2f6fb0', label: 'NQ', solid: false, npcKind: 'quest', mapIcon: 'npc_quest' },
  { name: 'trial_obelisk', category: 'structures', layer: 'structures', color: '#6f5ad6', label: 'OB', solid: true, propKind: 'obelisk', mapIcon: 'trial_obelisk' },
  { name: 'fishing_spot_deep', category: 'resources', layer: 'resources', color: '#2b8fd0', label: 'FD', fishSpot: true, mapIcon: 'fishing_spot_deep' },

  // ---- Final traversal & dungeon tiles (appended, existing gids unchanged) --
  { name: 'ladder_down', category: 'structures', layer: 'structures', color: '#6b6558', label: 'LD', solid: false, mapIcon: 'ladder_down' },
  { name: 'ladder_up', category: 'structures', layer: 'structures', color: '#c49a5e', label: 'LU', solid: false, mapIcon: 'ladder_up' },
  { name: 'stairs_up', category: 'structures', layer: 'structures', color: '#c9bfa8', label: 'SU', solid: false, mapIcon: 'stairs_up' },
  { name: 'stairs_down', category: 'structures', layer: 'structures', color: '#9c927e', label: 'SD', solid: false, mapIcon: 'stairs_down' },
  { name: 'portal_pad', category: 'structures', layer: 'structures', color: '#7df3ff', label: 'PP', solid: false, mapIcon: 'portal_pad' },
  { name: 'wilderness_ditch', category: 'structures', layer: 'structures', color: '#4a3d33', label: 'DT', solid: false, mapIcon: 'wilderness_ditch' },
  { name: 'chest_loot', category: 'structures', layer: 'structures', color: '#8f5c2c', label: 'CT', solid: true, mapIcon: 'chest_loot' },
  { name: 'boss_spawn', category: 'structures', layer: 'structures', color: '#c23a3a', label: 'BP', solid: false, mapIcon: 'boss_spawn' },

  // ---- Final spawn, boss, campfire & vendor tiles (appended, gids 62-81) ----
  { name: 'player_spawn', category: 'structures', layer: 'structures', color: '#4fd98a', label: 'PS', solid: false, mapIcon: 'player_spawn' },
  { name: 'spawn_goblin', category: 'structures', layer: 'structures', color: '#4f8f3a', label: 'SG', solid: false, mapIcon: 'spawn_goblin' },
  { name: 'spawn_skeleton', category: 'structures', layer: 'structures', color: '#d9d4c2', label: 'SK', solid: false, mapIcon: 'spawn_skeleton' },
  { name: 'spawn_spider', category: 'structures', layer: 'structures', color: '#5a3a7a', label: 'SI', solid: false, mapIcon: 'spawn_spider' },
  { name: 'spawn_rock_crab', category: 'structures', layer: 'structures', color: '#a8754a', label: 'RC', solid: false, mapIcon: 'spawn_rock_crab' },
  { name: 'spawn_dark_knight', category: 'structures', layer: 'structures', color: '#3a2f4a', label: 'KN', solid: false, mapIcon: 'spawn_dark_knight' },
  { name: 'spawn_drone', category: 'structures', layer: 'structures', color: '#5f7f8f', label: 'DN', solid: false, mapIcon: 'spawn_drone' },
  { name: 'spawn_mech', category: 'structures', layer: 'structures', color: '#6f6f7a', label: 'MC', solid: false, mapIcon: 'spawn_mech' },
  { name: 'boss_goblin_warlord', category: 'structures', layer: 'structures', color: '#8a3a2a', label: 'GW', solid: false, mapIcon: 'boss_goblin_warlord' },
  { name: 'boss_moss_giant', category: 'structures', layer: 'structures', color: '#4f7a3a', label: 'MG', solid: false, mapIcon: 'boss_moss_giant' },
  { name: 'boss_stone_golem', category: 'structures', layer: 'structures', color: '#8a8070', label: 'GL', solid: false, mapIcon: 'boss_stone_golem' },
  { name: 'boss_swamp_lich', category: 'structures', layer: 'structures', color: '#3a5a4a', label: 'LC', solid: false, mapIcon: 'boss_swamp_lich' },
  { name: 'boss_ember_dragon', category: 'structures', layer: 'structures', color: '#6a2a24', label: 'EG', solid: false, mapIcon: 'boss_ember_dragon' },
  { name: 'boss_chaos_titan', category: 'structures', layer: 'structures', color: '#4a2a5a', label: 'CH', solid: false, mapIcon: 'boss_chaos_titan' },
  { name: 'boss_overlord_prime', category: 'structures', layer: 'structures', color: '#2a2a3a', label: 'OV', solid: false, mapIcon: 'boss_overlord_prime' },
  { name: 'campfire_cook', category: 'structures', layer: 'structures', color: '#e07a2a', label: 'CC', solid: false, mapIcon: 'campfire_cook' },
  { name: 'npc_vendor_general', category: 'structures', layer: 'structures', color: '#3b7dd8', label: 'VG', solid: false, mapIcon: 'npc_vendor_general' },
  { name: 'npc_vendor_dwarf', category: 'structures', layer: 'structures', color: '#b87333', label: 'VW', solid: false, mapIcon: 'npc_vendor_dwarf' },
  { name: 'npc_vendor_ranger', category: 'structures', layer: 'structures', color: '#2e8b57', label: 'VN', solid: false, mapIcon: 'npc_vendor_ranger' },
  { name: 'npc_vendor_tech', category: 'structures', layer: 'structures', color: '#00b8d4', label: 'VT', solid: false, mapIcon: 'npc_vendor_tech' },
  // ---- Robot World enemy & boss tiles (Quaternius sci-fi GLB models) ----------
  { name: 'spawn_cyber_hound', category: 'structures', layer: 'structures', color: '#3f8fb8', label: 'HD', solid: false, mapIcon: 'spawn_cyber_hound' },
  { name: 'spawn_shield_bot', category: 'structures', layer: 'structures', color: '#6d869e', label: 'SB', solid: false, mapIcon: 'spawn_shield_bot' },
  { name: 'boss_arc_warden', category: 'structures', layer: 'structures', color: '#7b5bd6', label: 'AW', solid: false, mapIcon: 'boss_arc_warden' },
  { name: 'bounty_board', category: 'structures', layer: 'structures', color: '#b8863a', label: 'BB', solid: true, mapIcon: 'bounty_board' },

  // ---- Overclocked Core, workstations & Robot dungeon boss tiles (appended) ----
  { name: 'ore_overclocked_core', category: 'resources', layer: 'resources', color: '#ff7a1a', label: 'OC', oreTier: 'overclocked_core' },
  { name: 'workstation_furnace', category: 'structures', layer: 'structures', color: '#c65d2e', label: 'FU', solid: true },
  { name: 'workstation_anvil', category: 'structures', layer: 'structures', color: '#707884', label: 'AN', solid: true },
  { name: 'workstation_cooking_range', category: 'structures', layer: 'structures', color: '#e07a2a', label: 'CK', solid: true },
  { name: 'workstation_alchemy_table', category: 'structures', layer: 'structures', color: '#7f5fc0', label: 'AL', solid: true },
  { name: 'workstation_fletching_bench', category: 'structures', layer: 'structures', color: '#2e8b57', label: 'FB', solid: true },
  { name: 'workstation_smelter', category: 'structures', layer: 'structures', color: '#b87333', label: 'SM', solid: true },
  { name: 'workstation_dwarf_anvil', category: 'structures', layer: 'structures', color: '#9a6a38', label: 'DA', solid: true },
  { name: 'boss_prototype_harvester', category: 'structures', layer: 'structures', color: '#ffa24a', label: 'PH', solid: false },
  { name: 'boss_rogue_turret_core', category: 'structures', layer: 'structures', color: '#45d8ff', label: 'RT', solid: false },
];

export const TILESET_NAME = 'wayward_tiles';
export const TILESET_COLUMNS = 8;
export const TILESET_TILE_PX = 32;
export const TILED_TILE_PX = 32;
export const WORLD_UNITS_PER_TILE = 2;
export const TILED_PX_PER_WORLD_UNIT = TILED_TILE_PX / WORLD_UNITS_PER_TILE; // 16
export const OVERWORLD_TILES = 180;

/** Tile name -> local id (gid = id + 1). */
export const TILE_INDEX: ReadonlyMap<string, number> = new Map(TILE_DEFS.map((def, index) => [def.name, index]));

/** Tile name -> definition. */
export const TILE_BY_NAME: ReadonlyMap<string, TileDef> = new Map(TILE_DEFS.map((def) => [def.name, def]));

/** Tiled gid (1-based) for a tile name, or 0 when unknown. */
export function gidForTile(name: string | null | undefined): number {
  if (!name) return 0;
  const index = TILE_INDEX.get(name);
  return index === undefined ? 0 : index + 1;
}

/** Tile name for a Tiled gid (0 / unknown -> null). */
export function tileNameForGid(gid: number): string | null {
  const index = gid - 1;
  return index >= 0 && index < TILE_DEFS.length ? TILE_DEFS[index].name : null;
}

/** Ore tiles that have no matching harvest tier yet reuse the closest existing tier. */
export const ORE_TILE_TO_GAME: Record<OreTileKind, 'copper' | 'tin' | 'iron' | 'coal' | 'mithril' | 'runite' | 'titanium' | 'aether'> = {
  copper: 'copper',
  tin: 'tin',
  iron: 'iron',
  coal: 'coal',
  mithril: 'mithril',
  runite: 'runite',
  titanium: 'titanium',
  aether: 'aether',
  overclocked_core: 'runite',
};

/** Tile color as a 0xRRGGBB number. */
export function tileColorHex(def: TileDef): number {
  return parseInt(def.color.slice(1), 16);
}
