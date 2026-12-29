/**
 * Map label definitions shared by the Tiled map generator (Labels object
 * layer) and the 2D World Map / Mini-Map.
 */
import { GUILD_YARD, PASTURE, STATION_BY_ID, type StationKind } from '../../game/config';
import { BRIDGES } from '../terrain';

export type MapLabelTone = 'region' | 'village' | 'camp' | 'wild';

export interface MapLabelSeed {
  text: string;
  x: number;
  z: number;
  dx: number;
  dy: number;
  size: number;
  tone: MapLabelTone;
  /** Higher values claim their preferred spot before lower-priority labels. */
  priority?: number;
}

const stationPoint = (id: StationKind, fallbackX: number, fallbackZ: number): { x: number; z: number } => {
  const station = STATION_BY_ID.get(id);
  return station ? { x: station.x, z: station.z } : { x: fallbackX, z: fallbackZ };
};

const altarPoint = stationPoint('altar', 0.5, -50.5);
const archivistPoint = stationPoint('archivist', 9, -53.2);
const trialPoint = stationPoint('trial_obelisk', 12.75, -53.37);
const riftPoint = stationPoint('rift_gate', 10.8, -52);

// Bridge labels sit directly on the auto-detected bridge coordinates.
const BRIDGE_LABEL_TEXT: Record<string, string> = {
  'south-bridge': 'South Bridge',
  'west-bridge': 'West Bridge',
  'east-bridge': 'East Bridge',
  'south-island-bridge': 'Island Bridge',
};
const bridgeLabels: MapLabelSeed[] = [];
for (const bridge of BRIDGES) {
  const text = BRIDGE_LABEL_TEXT[bridge.id];
  if (text) bridgeLabels.push({ text, x: bridge.x, z: bridge.z, dx: 0, dy: 0, size: 8.5, tone: 'camp', priority: 3 });
}

/** Every overworld label, in world-map draw priority order. */
export const OVERWORLD_LABELS: MapLabelSeed[] = [
  { text: 'Scorched Summit', x: -140, z: -146, dx: 0, dy: -12, size: 13.5, tone: 'region' },
  { text: 'Goblin Outpost', x: -85, z: -80, dx: 0, dy: -18, size: 12.5, tone: 'region' },
  { text: 'Whispering Woods', x: -130, z: 20, dx: -10, dy: -18, size: 13.5, tone: 'region' },
  { text: 'Ashlands Wilderness', x: 120, z: -130, dx: 0, dy: -14, size: 13, tone: 'wild' },
  { text: 'Ironridge Quarry', x: 132, z: 20, dx: 20, dy: 0, size: 13.5, tone: 'region', priority: 3 },
  { text: 'Murkwater Fen', x: 128, z: 126, dx: 0, dy: 14, size: 13.5, tone: 'region' },
  { text: 'Emberwood Village', x: 0, z: 45, dx: 0, dy: 24, size: 14, tone: 'village' },
  { text: 'Grand Bank Hall', x: -16, z: 32, dx: -26, dy: -6, size: 9.5, tone: 'camp' },
  { text: 'Blacksmith Armory', x: 16, z: 32, dx: 30, dy: -6, size: 9.5, tone: 'camp' },
  { text: 'Village Tavern & Inn', x: -16, z: 58, dx: -30, dy: 12, size: 9.5, tone: 'camp' },
  { text: 'General & Outfitter Store', x: 16, z: 58, dx: 34, dy: 12, size: 9.5, tone: 'camp' },
  { text: 'Skill Guild Yard', x: GUILD_YARD.x, z: GUILD_YARD.z, dx: 16, dy: 8, size: 9.5, tone: 'camp' },
  { text: 'Livestock Pasture', x: PASTURE.x, z: PASTURE.z, dx: 0, dy: 0, size: 10.5, tone: 'camp', priority: 3 },
  { text: 'River Island', x: 0, z: -4, dx: 0, dy: -24, size: 11.5, tone: 'region' },
  { text: 'Stone Ruins', x: altarPoint.x, z: altarPoint.z, dx: 0, dy: 0, size: 10.5, tone: 'camp', priority: 3 },
  { text: 'Prayer Altar', x: altarPoint.x, z: altarPoint.z, dx: 0, dy: 0, size: 8.5, tone: 'camp', priority: 3 },
  { text: 'Archivist Vaelen', x: archivistPoint.x, z: archivistPoint.z, dx: 0, dy: 0, size: 8.5, tone: 'camp', priority: 3 },
  { text: 'Trial Obelisk', x: trialPoint.x, z: trialPoint.z, dx: 0, dy: 0, size: 8.5, tone: 'camp', priority: 3 },
  { text: 'Dimensional Rift Gate', x: riftPoint.x, z: riftPoint.z, dx: 0, dy: 0, size: 8.5, tone: 'camp', priority: 3 },
  { text: 'South-West Fishing Lake', x: -65, z: 118, dx: 0, dy: 18, size: 10.5, tone: 'camp' },
  ...bridgeLabels,
  { text: 'Sylvan Ranger Camp', x: -95, z: 45, dx: -10, dy: -18, size: 9.5, tone: 'camp' },
  { text: 'Sylvan Trailhead Outpost', x: -63, z: 40, dx: -6, dy: 22, size: 9.5, tone: 'camp', priority: 3 },
  { text: 'Fletching Lodge', x: -106.85, z: 50.54, dx: -20, dy: 16, size: 9.5, tone: 'camp' },
  { text: 'Sunvale Homestead & Wool Farm', x: 55, z: 124, dx: 0, dy: 26, size: 11, tone: 'camp', priority: 3 },
  { text: 'Copperstone Foothills', x: 88, z: 2, dx: 0, dy: -14, size: 11, tone: 'region' },
  { text: 'Ashlands Crossroads Waystation', x: 22, z: -63, dx: 20, dy: 12, size: 9, tone: 'camp', priority: 3 },
  { text: 'Old Watchtower Ruins', x: 8, z: -125, dx: 0, dy: -12, size: 10, tone: 'camp', priority: 3 },
  { text: 'Starfall Sanctuary', x: -58, z: -154, dx: -6, dy: -14, size: 10.5, tone: 'camp', priority: 4 },
  { text: 'Mistshore Pier', x: -99, z: 118, dx: -16, dy: 12, size: 10.5, tone: 'camp', priority: 4 },
  { text: 'Highland Deep-Vein Terraces', x: 110, z: -50, dx: 24, dy: -6, size: 10, tone: 'camp', priority: 4 },
  { text: 'Moss Giant Lair', x: -122, z: 24, dx: -10, dy: -14, size: 9.5, tone: 'camp' },
  { text: 'Goblin Warrens (Cave)', x: -92, z: -76, dx: 22, dy: 12, size: 8.5, tone: 'camp' },
  { text: "Dragon's Caldera (Portal)", x: -145, z: -148, dx: 28, dy: -10, size: 8.5, tone: 'camp' },
  { text: 'Chaos Titan', x: 135, z: -135, dx: 0, dy: -18, size: 11, tone: 'wild' },
  { text: 'Highland Dwarf Outpost', x: 108, z: 45, dx: -20, dy: 18, size: 9.5, tone: 'camp', priority: 3 },
  { text: 'Dwarven Forge Hall', x: 118, z: 54, dx: 24, dy: 10, size: 8.5, tone: 'camp' },
  { text: 'Dwarven Deep Mine (Cave)', x: 142, z: 12, dx: 22, dy: 10, size: 8.5, tone: 'camp', priority: 3 },
  { text: 'Shadow Crypt (Dungeon)', x: 125, z: 137, dx: 24, dy: 14, size: 8.5, tone: 'camp', priority: 3 },
];

export const REGION_LABEL_NAMES: readonly string[] = [
  'Emberwood Village',
  'River Island',
  'Whispering Woods',
  'Sylvan Ranger Camp',
  'Ironridge Quarry',
  'Highland Dwarf Outpost',
  'Livestock Pasture',
  'Murkwater Fen',
  'Goblin Outpost',
  'Scorched Summit',
  'Ashlands Wilderness',
];

/** Robot World labels in absolute robot coordinates (x 5000..5280, z 5000..5280). */
export const ROBOT_WORLD_LABELS: MapLabelSeed[] = [
  { text: 'The Iron Lattice', x: 5140, z: 5100, dx: 0, dy: -10, size: 13.5, tone: 'region' },
  { text: 'Scrapyard Sanctuary', x: 5235, z: 5235, dx: 0, dy: 22, size: 11, tone: 'village' },
  { text: 'Silicon Canyon (Lv 22–28)', x: 5087, z: 5224, dx: 0, dy: 24, size: 11, tone: 'region' },
  { text: 'Rust Wastes (Lv 25–32)', x: 5087, z: 5108, dx: 0, dy: -24, size: 11, tone: 'region' },
  { text: 'Aether Crystal Grove (Lv 28–36)', x: 5220, z: 5128, dx: 0, dy: -30, size: 11, tone: 'region' },
  { text: 'Reactor Citadel (Lv 38–50)', x: 5162, z: 5036, dx: 0, dy: -26, size: 11, tone: 'region' },
  { text: 'Coolant River', x: 5190, z: 5236, dx: 0, dy: 4, size: 8.5, tone: 'camp' },
  { text: 'West Steel Bridge', x: 5180, z: 5235, dx: 0, dy: 18, size: 8.5, tone: 'camp' },
  { text: 'North Steel Bridge', x: 5235, z: 5190, dx: -20, dy: -12, size: 8.5, tone: 'camp' },
  { text: 'Unit K-9', x: 5235, z: 5228, dx: 18, dy: 8, size: 8.5, tone: 'camp' },
  { text: 'Derelict Bunker', x: 5060, z: 5095, dx: -20, dy: -14, size: 8.5, tone: 'camp' },
  { text: 'Coolant Sub-Level', x: 5065, z: 5220, dx: 18, dy: 12, size: 8.5, tone: 'camp' },
  { text: 'Arc Warden', x: 5225, z: 5105, dx: 0, dy: -14, size: 9.5, tone: 'wild' },
  { text: 'Overlord Prime', x: 5150, z: 5032, dx: 0, dy: 18, size: 10, tone: 'wild' },
  { text: 'Core Vault', x: 5175, z: 5028, dx: 24, dy: -4, size: 8.5, tone: 'camp' },
];
