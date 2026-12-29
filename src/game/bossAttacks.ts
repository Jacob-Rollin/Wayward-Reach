import type { BossId } from './progression';
import type { BossAttackShape } from './simulation/party';

/**
 * Per-boss attack kits. Every entry is fully telegraphed before damage lands.
 * Parryable strikes use gold telegraphs; heavy unblockable AoE uses crimson/purple.
 */
export interface BossAttackDef {
  id: string;
  shape: BossAttackShape;
  windup: number;
  total: number;
  cooldown: number;
  damage: number;
  parryable: boolean;
  /** Ranged projectile attack. A Deflector Shield reflects it on a Perfect Parry. */
  projectile?: boolean;
  radius?: number;
  inner?: number;
  length?: number;
  /** Half cone angle in degrees (35 = 70-degree full cone). */
  halfAngleDeg?: number;
  /** Half-width for line / cross strips. */
  width?: number;
  /** Angle between fan cone axes, in degrees. */
  spreadDeg?: number;
  /** Fan cones are simultaneous; circle attacks with count > 1 are staggered meteors. */
  count?: number;
  targetPlayer?: boolean;
  center?: 'boss' | 'arena' | 'target' | 'behind';
  behindOffset?: number;
  /** Forward dash distance during the wind-up. */
  lunge?: number;
  chainNext?: string;
}

export const BOSS_ATTACKS: Record<BossId, BossAttackDef[]> = {
  goblinWarlord: [
    {
      id: 'cleave',
      shape: 'cone',
      windup: 0.45,
      total: 1.05,
      cooldown: 0.75,
      damage: 18,
      parryable: true,
      length: 5.6,
      halfAngleDeg: 35,
      center: 'boss',
      lunge: 2.8,
    },
  ],
  mossGiant: [
    {
      id: 'groundSlam',
      shape: 'circle',
      windup: 0.85,
      total: 1.5,
      cooldown: 0.85,
      damage: 30,
      parryable: false,
      radius: 7,
      center: 'boss',
    },
    {
      id: 'rootLine',
      shape: 'line',
      windup: 0.65,
      total: 1.25,
      cooldown: 0.65,
      damage: 20,
      parryable: true,
      length: 8.5,
      width: 1.15,
      center: 'boss',
    },
  ],
  stoneGolem: [
    {
      id: 'shockwaveRing',
      shape: 'ring',
      windup: 0.95,
      total: 1.65,
      cooldown: 1.0,
      damage: 28,
      parryable: false,
      radius: 6.5,
      inner: 2.2,
      center: 'boss',
    },
    {
      id: 'boulder',
      shape: 'circle',
      windup: 0.85,
      total: 1.45,
      cooldown: 0.75,
      damage: 24,
      parryable: false,
      radius: 3.2,
      targetPlayer: true,
      center: 'target',
    },
  ],
  swampLich: [
    {
      id: 'poisonFan',
      shape: 'fan',
      windup: 0.75,
      total: 1.4,
      cooldown: 0.7,
      damage: 16,
      parryable: false,
      length: 6.2,
      halfAngleDeg: 12.5,
      spreadDeg: 32,
      count: 3,
      center: 'boss',
    },
    {
      id: 'necroticBlast',
      shape: 'circle',
      windup: 1.2,
      total: 2.0,
      cooldown: 1.0,
      damage: 34,
      parryable: false,
      radius: 9,
      center: 'boss',
    },
  ],
  emberDragon: [
    {
      id: 'fireBreath',
      shape: 'cone',
      windup: 1.0,
      total: 1.65,
      cooldown: 0,
      damage: 42,
      parryable: false,
      length: 14,
      halfAngleDeg: 47.5,
      center: 'boss',
      chainNext: 'tailSwipe',
    },
    {
      id: 'tailSwipe',
      shape: 'circle',
      windup: 0.6,
      total: 1.25,
      cooldown: 0.7,
      damage: 28,
      parryable: false,
      radius: 3.5,
      center: 'behind',
      behindOffset: 2.6,
    },
    {
      id: 'meteor',
      shape: 'circle',
      windup: 0.62,
      total: 0.98,
      cooldown: 0.8,
      damage: 26,
      parryable: false,
      radius: 2.6,
      count: 3,
      targetPlayer: true,
      center: 'target',
    },
  ],
  chaosTitan: [
    {
      id: 'voidCross',
      shape: 'cross',
      windup: 1.15,
      total: 1.9,
      cooldown: 0.95,
      damage: 34,
      parryable: false,
      length: 17,
      width: 1.05,
      center: 'arena',
    },
    {
      id: 'comboStrike',
      shape: 'cone',
      windup: 0.35,
      total: 0.55,
      cooldown: 0,
      damage: 20,
      parryable: true,
      length: 5,
      halfAngleDeg: 40,
      center: 'boss',
      chainNext: 'comboSlam',
    },
    {
      id: 'comboSlam',
      shape: 'circle',
      windup: 0.72,
      total: 1.4,
      cooldown: 1.1,
      damage: 38,
      parryable: false,
      radius: 10,
      center: 'boss',
    },
  ],
  arcWarden: [
    {
      id: 'arcPulse',
      shape: 'ring',
      windup: 0.8,
      total: 1.4,
      cooldown: 0.9,
      damage: 28,
      parryable: false,
      radius: 9,
      inner: 1.8,
      center: 'boss',
    },
    {
      id: 'arcBolt',
      shape: 'line',
      windup: 0.45,
      total: 0.9,
      cooldown: 0.8,
      damage: 22,
      parryable: true,
      projectile: true,
      length: 11,
      width: 1.2,
      center: 'target',
    },
    {
      id: 'arcBeams',
      shape: 'cross',
      windup: 0.7,
      total: 1.2,
      cooldown: 1.0,
      damage: 24,
      parryable: false,
      length: 10,
      width: 0.95,
      center: 'boss',
    },
  ],
  prototypeHarvester: [
    {
      id: 'harvesterCleave',
      shape: 'cone',
      windup: 0.5,
      total: 1.05,
      cooldown: 0.75,
      damage: 24,
      parryable: true,
      length: 6.4,
      halfAngleDeg: 38,
      center: 'boss',
      lunge: 3.0,
    },
    {
      id: 'harvesterCrush',
      shape: 'circle',
      windup: 0.85,
      total: 1.5,
      cooldown: 0.9,
      damage: 30,
      parryable: false,
      radius: 7.5,
      center: 'boss',
    },
    {
      id: 'harvesterSweep',
      shape: 'cross',
      windup: 0.7,
      total: 1.25,
      cooldown: 1.0,
      damage: 22,
      parryable: false,
      length: 10,
      width: 1.0,
      center: 'boss',
    },
  ],
  rogueTurretCore: [
    {
      id: 'turretBurst',
      shape: 'fan',
      windup: 0.65,
      total: 1.2,
      cooldown: 0.8,
      damage: 22,
      parryable: true,
      projectile: true,
      length: 10,
      halfAngleDeg: 18,
      spreadDeg: 30,
      count: 3,
      center: 'target',
    },
    {
      id: 'turretPulse',
      shape: 'ring',
      windup: 0.85,
      total: 1.45,
      cooldown: 0.95,
      damage: 27,
      parryable: false,
      radius: 9,
      inner: 1.9,
      center: 'boss',
    },
    {
      id: 'turretBeams',
      shape: 'cross',
      windup: 0.75,
      total: 1.25,
      cooldown: 1.05,
      damage: 26,
      parryable: false,
      length: 12,
      width: 1.0,
      center: 'arena',
    },
  ],
  overlordPrime: [
    {
      id: 'overlordNova',
      shape: 'circle',
      windup: 0.9,
      total: 1.7,
      cooldown: 0.85,
      damage: 42,
      parryable: false,
      radius: 12,
      center: 'boss',
    },
    {
      id: 'overlordFan',
      shape: 'fan',
      windup: 0.65,
      total: 1.2,
      cooldown: 0.85,
      damage: 30,
      parryable: true,
      projectile: true,
      length: 10,
      halfAngleDeg: 22,
      spreadDeg: 34,
      count: 3,
      center: 'target',
    },
    {
      id: 'overlordCross',
      shape: 'cross',
      windup: 1.0,
      total: 1.7,
      cooldown: 1.1,
      damage: 38,
      parryable: false,
      length: 15,
      width: 1.1,
      center: 'arena',
    },
  ],
};

export function attackDefById(bossId: BossId, attackId: string): BossAttackDef | undefined {
  return BOSS_ATTACKS[bossId].find((attack) => attack.id === attackId);
}
