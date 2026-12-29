// Headless simulation base types shared by all progression modules.

export type SkillName = 'woodcutting' | 'mining' | 'crafting' | 'combat' | 'ranged' | 'fishing' | 'prayer';

export interface SkillState {
  level: number;
  xp: number;
}

export type SkillsState = Record<SkillName, SkillState>;

export type TreeKind = 'normal' | 'oak' | 'birch' | 'pine' | 'willow' | 'yew' | 'magic';
export type OreKind = 'copper' | 'tin' | 'iron' | 'coal' | 'mithril' | 'runite' | 'titanium' | 'aether';
export type FishKind = 'shrimp' | 'trout' | 'salmon' | 'lobster' | 'swordfish';
export type GearTier = 'none' | 'bronze' | 'iron' | 'steel' | 'mithril' | 'titanium';
export type GearSlot = 'sword' | 'hatchet' | 'pickaxe';
export type ShieldTier = 'none' | 'bronze' | 'iron' | 'steel' | 'mithril' | 'titanium';
export type BowKind = 'none' | 'wooden' | 'oak' | 'willow';
export type FoodKind =
  | 'rations'
  | 'cookedFish'
  | 'cookedMeat'
  | 'cookedVenison'
  | 'heartyRation'
  | 'cookedShrimp'
  | 'cookedTrout'
  | 'cookedLobster'
  | 'roastShrimp'
  | 'roastTrout'
  | 'roastLobster'
  | 'cookedBeef'
  | 'cookedChicken'
  | 'cookedSwordfish'
  | 'berryPie'
  | 'herbFishStew'
  | 'spicedHuntersRoast';
export type BossId = 'mossGiant' | 'stoneGolem' | 'goblinWarlord' | 'swampLich' | 'emberDragon' | 'chaosTitan' | 'arcWarden' | 'overlordPrime' | 'prototypeHarvester' | 'rogueTurretCore';

export type SlayerEnemy = 'spider' | 'rockCrab' | 'goblinScout' | 'goblinBrute' | 'skeleton' | 'darkKnight' | 'watchtowerSkeleton' | 'ironridgeGolem' | 'scoutDrone' | 'dormantMech' | 'cyberHound' | 'shieldBot' | 'assaultMech' | 'eliteAssaultMech' | 'laserDrone' | 'defenseTurret';
