// Headless simulation base types shared by all progression modules.

export type SkillName = 'woodcutting' | 'mining' | 'crafting' | 'combat' | 'ranged' | 'fishing' | 'prayer';

export interface SkillState {
  level: number;
  xp: number;
}

export type SkillsState = Record<SkillName, SkillState>;

export type TreeKind = 'normal' | 'oak' | 'willow' | 'yew' | 'magic';
export type OreKind = 'copper' | 'tin' | 'iron' | 'mithril' | 'runite';
export type FishKind = 'shrimp' | 'trout' | 'lobster';
export type GearTier = 'none' | 'bronze' | 'iron' | 'steel' | 'mithril';
export type GearSlot = 'sword' | 'hatchet' | 'pickaxe';
export type ShieldTier = 'none' | 'bronze' | 'iron' | 'steel' | 'mithril';
export type BowKind = 'none' | 'wooden' | 'oak' | 'willow';
export type FoodKind =
  | 'rations'
  | 'cookedFish'
  | 'cookedMeat'
  | 'heartyRation'
  | 'cookedShrimp'
  | 'cookedTrout'
  | 'cookedLobster'
  | 'roastShrimp'
  | 'roastTrout'
  | 'roastLobster'
  | 'cookedBeef'
  | 'cookedChicken';
export type BossId = 'mossGiant' | 'stoneGolem' | 'goblinWarlord' | 'swampLich' | 'emberDragon' | 'chaosTitan';

export type SlayerEnemy = 'spider' | 'rockCrab' | 'goblinScout' | 'goblinBrute' | 'skeleton' | 'darkKnight';
