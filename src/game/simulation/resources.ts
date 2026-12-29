// Gatherable resource tiers and harvest checks.

import type { InventoryKey } from './inventory';
import type { Upgrades } from './party';
import { gearTierRank, SKILL_LABELS } from './skills';
import type { FishKind, GearTier, OreKind, SkillName, SkillsState, TreeKind } from './types';

export interface TreeInfo {
  kind: TreeKind;
  name: string;
  level: number;
  tool: GearTier | null;
  toolLabel: string;
  xp: number;
  hits: number;
  log: InventoryKey;
}

export const TREE_INFO: Record<TreeKind, TreeInfo> = {
  normal: { kind: 'normal', name: 'Normal Tree', level: 1, tool: null, toolLabel: '', xp: 10, hits: 2, log: 'wood' },
  oak: { kind: 'oak', name: 'Oak Tree', level: 5, tool: 'bronze', toolLabel: 'Bronze Hatchet', xp: 24, hits: 3, log: 'oak' },
  birch: { kind: 'birch', name: 'Birch Tree', level: 8, tool: 'bronze', toolLabel: 'Bronze Hatchet', xp: 30, hits: 3, log: 'oak' },
  pine: { kind: 'pine', name: 'Pine Tree', level: 3, tool: null, toolLabel: '', xp: 18, hits: 3, log: 'wood' },
  willow: { kind: 'willow', name: 'Willow Tree', level: 12, tool: 'iron', toolLabel: 'Iron Hatchet', xp: 40, hits: 4, log: 'willow' },
  yew: { kind: 'yew', name: 'Yew Tree', level: 20, tool: 'steel', toolLabel: 'Steel Hatchet', xp: 62, hits: 5, log: 'yew' },
  magic: { kind: 'magic', name: 'Magic Tree', level: 25, tool: 'mithril', toolLabel: 'Mithril Hatchet', xp: 95, hits: 5, log: 'magic' },
};

export interface OreInfo {
  kind: OreKind;
  name: string;
  level: number;
  tool: GearTier | null;
  toolLabel: string;
  xp: number;
  hits: number;
  ore: InventoryKey;
}

export const ORE_INFO: Record<OreKind, OreInfo> = {
  copper: { kind: 'copper', name: 'Copper Rock', level: 1, tool: null, toolLabel: '', xp: 10, hits: 2, ore: 'copper' },
  tin: { kind: 'tin', name: 'Tin Rock', level: 1, tool: null, toolLabel: '', xp: 10, hits: 2, ore: 'tin' },
  iron: { kind: 'iron', name: 'Iron Rock', level: 15, tool: 'bronze', toolLabel: 'Bronze Pickaxe', xp: 28, hits: 3, ore: 'iron' },
  coal: { kind: 'coal', name: 'Coal Rock', level: 20, tool: 'bronze', toolLabel: 'Bronze Pickaxe', xp: 36, hits: 3, ore: 'coal' },
  mithril: { kind: 'mithril', name: 'Mithril Rock', level: 30, tool: 'iron', toolLabel: 'Iron or Steel Pickaxe', xp: 54, hits: 4, ore: 'mithril' },
  runite: { kind: 'runite', name: 'Runite Vein', level: 55, tool: 'steel', toolLabel: 'Steel or Mithril Pickaxe', xp: 88, hits: 5, ore: 'runite' },
  titanium: { kind: 'titanium', name: 'Titanium Vein', level: 65, tool: 'mithril', toolLabel: 'Mithril Pickaxe', xp: 112, hits: 5, ore: 'titanium' },
  aether: { kind: 'aether', name: 'Aether Vein', level: 85, tool: 'mithril', toolLabel: 'Mithril Pickaxe', xp: 150, hits: 5, ore: 'aetherCrystal' },
};

export interface FishInfo {
  kind: FishKind;
  name: string;
  spotName: string;
  level: number;
  xp: number;
  item: InventoryKey;
  color: number;
}

export const FISH_INFO: Record<FishKind, FishInfo> = {
  shrimp: { kind: 'shrimp', name: 'Raw Shrimp', spotName: 'Shrimp Spot', level: 1, xp: 14, item: 'shrimp', color: 0xf2b7a0 },
  trout: { kind: 'trout', name: 'Raw Trout', spotName: 'Trout Spot', level: 1, xp: 28, item: 'trout', color: 0x9fc4c9 },
  salmon: { kind: 'salmon', name: 'Raw Salmon', spotName: 'Salmon Spot', level: 10, xp: 38, item: 'salmon', color: 0xe58a7a },
  lobster: { kind: 'lobster', name: 'Raw Lobster', spotName: 'Lobster Spot', level: 20, xp: 46, item: 'lobster', color: 0xe0604a },
  swordfish: { kind: 'swordfish', name: 'Raw Swordfish', spotName: 'Swordfish Water', level: 30, xp: 82, item: 'swordfish', color: 0x9fd9ff },
};

export interface HarvestCheck {
  blocked: string | null;
  level: number;
  skill: SkillName;
  toolLabel: string;
}

/** Checks the skill level and tool tier for a tree, ore node or fishing spot. */
export function harvestCheck(
  domain: 'tree' | 'ore' | 'fish',
  tier: TreeKind | OreKind | FishKind,
  skills: SkillsState,
  upgrades: Pick<Upgrades, 'hatchet' | 'pickaxe'>,
): HarvestCheck {
  if (domain === 'fish') {
    const info = FISH_INFO[tier as FishKind];
    const hasLevel = skills.fishing.level >= info.level;
    return {
      blocked: hasLevel ? null : `Requires Fishing Lv ${info.level}`,
      level: info.level,
      skill: 'fishing',
      toolLabel: '',
    };
  }
  const info = domain === 'tree' ? TREE_INFO[tier as TreeKind] : ORE_INFO[tier as OreKind];
  const skill: SkillName = domain === 'tree' ? 'woodcutting' : 'mining';
  const currentTool = domain === 'tree' ? upgrades.hatchet : upgrades.pickaxe;
  const hasLevel = skills[skill].level >= info.level;
  const hasTool = !info.tool || gearTierRank(currentTool) >= gearTierRank(info.tool);
  let blocked: string | null = null;
  if (!hasLevel && !hasTool) {
    blocked = `Requires ${SKILL_LABELS[skill]} Lv ${info.level} & ${info.toolLabel}`;
  } else if (!hasLevel) {
    blocked = `Requires ${SKILL_LABELS[skill]} Lv ${info.level}`;
  } else if (!hasTool) {
    blocked = `Requires ${info.toolLabel}`;
  }
  return { blocked, level: info.level, skill, toolLabel: info.toolLabel };
}
