// Quest definitions and progress views.

import type { SkillName } from './types';

export type QuestMetric = 'logs' | 'fish' | 'goblins';

export interface QuestDef {
  id: string;
  name: string;
  giver: string;
  description: string;
  metric: QuestMetric;
  target: number;
  coins: number;
  xp: number;
  xpSkill: SkillName;
  unlocks?: string;
}

export const QUESTS: QuestDef[] = [
  {
    id: 'tavern_timber',
    name: 'Timber for the Tavern',
    giver: 'Tavern Keeper',
    description: 'Gather 5 logs from any tree to stock the Village Tavern fire.',
    metric: 'logs',
    target: 5,
    coins: 40,
    xp: 60,
    xpSkill: 'woodcutting',
  },
  {
    id: 'river_supper',
    name: 'River Supper',
    giver: 'Fen Angler',
    description: 'Catch 3 fish from riverbank fishing spots for the camp kitchens.',
    metric: 'fish',
    target: 3,
    coins: 60,
    xp: 70,
    xpSkill: 'fishing',
  },
  {
    id: 'goblin_menace',
    name: 'Goblin Menace',
    giver: 'Guard Captain',
    description: 'Defeat 4 goblins at the Goblin Outpost to unlock the Quest Shortcut Gate.',
    metric: 'goblins',
    target: 4,
    coins: 100,
    xp: 120,
    xpSkill: 'combat',
    unlocks: 'shortcut_gate',
  },
];

export interface QuestProgressView {
  def: QuestDef;
  progress: number;
  complete: boolean;
  claimed: boolean;
}
export interface QuestStateView {
  quests: QuestProgressView[];
  shortcutUnlocked: boolean;
}
