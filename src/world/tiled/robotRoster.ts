/**
 * Robot World enemy & boss roster tied to the Tiled tiles in `tileCatalog.ts`.
 *
 * These tiles are painted on Robot World maps and rendered in 3D from the
 * Quaternius sci-fi GLB models (`public/models/quaternius/robot/*.glb`).
 * Kept separate from the overworld `EnemyKind` / `BossDef` tables so existing
 * saves, trophies and boss progression stay untouched.
 */
import type { GltfKey } from '../../engine/GltfLibrary';
import type { InventoryKey } from '../../game/simulation/inventory';

export interface RobotDrop {
  key: InventoryKey;
  amount: number;
  chance: 'common' | 'uncommon' | 'guaranteed';
}

export interface RobotEnemyTileDef {
  tile: string;
  name: string;
  model: GltfKey;
  height: number;
  role: string;
  zone: string;
  hp: number;
  damage: number;
  speed: number;
  behavior: string;
  drops: RobotDrop[];
}

export interface RobotBossTileDef {
  tile: string;
  name: string;
  model: GltfKey;
  height: number;
  hp: number;
  role: string;
  zone: string;
  behavior: string;
  attacks: string[];
  drops: RobotDrop[];
  unlock: string;
}

/** Fast melee rusher bots that patrol the outer Scrapyard fields. */
export const ROBOT_ENEMY_TILES: Record<'spawn_cyber_hound' | 'spawn_shield_bot', RobotEnemyTileDef> = {
  spawn_cyber_hound: {
    tile: 'spawn_cyber_hound',
    name: 'Cyber Hound',
    model: 'robot.cyberHound',
    height: 1.15,
    role: 'Fast melee rusher bot',
    zone: 'Scrapyard Fields',
    hp: 46,
    damage: 16,
    speed: 4.4,
    behavior: 'Patrols the outer Scrapyard fields, then rushes the player in short lunges.',
    drops: [
      { key: 'scrap', amount: 1, chance: 'common' },
      { key: 'copperCoil', amount: 1, chance: 'uncommon' },
    ],
  },
  spawn_shield_bot: {
    tile: 'spawn_shield_bot',
    name: 'Shield Bot',
    model: 'robot.shieldBot',
    height: 1.35,
    role: 'Heavy defensive bot',
    zone: 'Crystal Fields',
    hp: 120,
    damage: 22,
    speed: 1.4,
    behavior: 'Blocks frontal attacks. Stagger it with a Perfect Parry, or flank it in co-op.',
    drops: [{ key: 'aetherShard', amount: 1, chance: 'common' }],
  },
};

/** Mid-tier Robot World boss guarding the Crystal Substation. */
export const ROBOT_BOSS_TILES: Record<'boss_arc_warden', RobotBossTileDef> = {
  boss_arc_warden: {
    tile: 'boss_arc_warden',
    name: 'Arc Warden',
    model: 'robot.arcWarden',
    height: 2.5,
    hp: 1400,
    role: 'Mid-tier Robot World boss',
    zone: 'Crystal Substation',
    behavior: 'Guards the Crystal Substation with rotating laser line telegraphs and EMP rings.',
    attacks: ['Rotating laser line telegraphs', 'EMP rings'],
    drops: [{ key: 'overchargedCapacitor', amount: 1, chance: 'guaranteed' }],
    unlock: 'Thruster Dash Boots',
  },
};

/** Model key + display name for every robot spawn/boss tile. */
export const ROBOT_TILE_MODELS: Record<string, GltfKey> = Object.fromEntries(
  [...Object.values(ROBOT_ENEMY_TILES), ...Object.values(ROBOT_BOSS_TILES)].map((def) => [def.tile, def.model]),
);
