import type { Vector3 } from 'three';
import type { CharacterAppearance, WornEquipment } from './progression';

export type AnimState = 'idle' | 'run' | 'attack' | 'block' | 'parry';
export interface PlayerProfile {
  name: string;
  color: number;
  appearance: CharacterAppearance;
}
export interface NetPlayerState {
  id: string;
  name: string;
  color: number;
  appearance: CharacterAppearance;
  worn: WornEquipment;
  x: number;
  z: number;
  yaw: number;
  anim: AnimState;
  attackSeq: number;
  parrySeq: number;
}

export interface RosterPlayer {
  id: string;
  name: string;
  color: number;
  appearance: CharacterAppearance;
  slot: number;
  isHost: boolean;
  connected: boolean;
}

export type FloatKind =
  | 'wood'
  | 'ore'
  | 'xp'
  | 'damage'
  | 'info'
  | 'heal'
  | 'parry'
  | 'guard'
  | 'gold'
  | 'splat'
  | 'block'
  | 'miss'
  | 'crit'
  | 'dodged';

export interface PromptInfo {
  verb: string;
  kind: 'tree' | 'rock' | 'fish' | 'enemy' | 'station' | 'drop' | 'water' | 'chest' | 'forage';
  anchor: Vector3;
}

export interface GameStats {
  wood: number;
  ore: number;
  combatXp: number;
}

export interface ScreenPoint {
  x: number;
  y: number;
  visible: boolean;
}
