import {
  SKILL_LABELS,
  itemLabel,
  type InventoryKey,
  type QuestDef,
  type SkillName,
} from '../game/progression';

/** Human-readable reward lines for a quest (coins, items, XP, crystals, titles). */
export function questRewardParts(def: QuestDef): string[] {
  const parts: string[] = [];
  if (def.coins > 0) parts.push(`${def.coins} GP`);
  if (def.itemRewards) {
    for (const key of Object.keys(def.itemRewards) as InventoryKey[]) {
      const amount = def.itemRewards[key] ?? 0;
      if (amount <= 0) continue;
      const label = def.rewardAliases?.[key] ?? itemLabel(key);
      parts.push(`${amount}× ${label}`);
    }
  }
  for (const skill of Object.keys(def.xpRewards) as SkillName[]) {
    const amount = def.xpRewards[skill] ?? 0;
    if (amount > 0) parts.push(`+${amount} ${def.xpLabels?.[skill] ?? SKILL_LABELS[skill]} XP`);
  }
  if (def.awakeningCrystals) parts.push(`Weapon Awakening Crystal (+${def.awakeningCrystals})`);
  if (def.title) parts.push(`"${def.title}" title`);
  return parts;
}

/** Story unlocks granted by a quest. */
export function questUnlockParts(def: QuestDef): string[] {
  const parts: string[] = [];
  const unlocks = def.unlocks ?? [];
  if (unlocks.includes('rift_gate')) parts.push('Opens the Dimensional Rift Gate to The Iron Lattice');
  if (unlocks.includes('slayer') || unlocks.includes('shortcut_gate')) {
    parts.push('Unlocks Slayer Tasks from Vespera and the Goblin Outpost Shortcut Gate');
  }
  if (unlocks.includes('titanium_smithing')) parts.push('Unlocks full Titanium Smithing recipes');
  if (unlocks.includes('aether_plasma_blade') || unlocks.includes('deflector_shield')) {
    parts.push('Unlocks Aether Plasma Blade & Projectile-Reflecting Deflector Shield crafting');
  }
  return parts;
}

export function questRewardText(def: QuestDef): string {
  return questRewardParts(def).join(' · ') || 'Story progression';
}

export function questGrantText(def: QuestDef): string {
  if (!def.autoGrant) return '';
  const parts: string[] = [];
  for (const key of Object.keys(def.autoGrant) as InventoryKey[]) {
    const amount = def.autoGrant[key] ?? 0;
    if (amount > 0) parts.push(`${amount}× ${def.rewardAliases?.[key] ?? itemLabel(key)}`);
  }
  return parts.join(' + ');
}
