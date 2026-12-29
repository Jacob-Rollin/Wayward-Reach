// Sanitising snapshots and network payloads received from peers.

import { INVENTORY_ITEMS, defaultInventory, isInventoryKey, type PartyInventory } from './inventory';
import { sanitizeWorn } from './equipment';
import { BOW_ORDER, GEAR_TIER_ORDER, SHIELD_ORDER } from './skills';
import { BOSS_IDS, type BossAnimState, type BossAttackShape, type BossNetState, type GroundDrop, type PartyCounters, type PartySnapshot, type PvpNetEvent, type ResourceSyncState, type Upgrades } from './party';
import type { BossId, BowKind, GearSlot, GearTier, ShieldTier } from './types';
import { AWAKEN_SLOTS, BOUNTIES, MAX_AWAKEN_LEVEL, type AwakenSlot } from './bounties';

// ---------------------------------------------------------------------------
// Sanitising snapshots received from the network
// ---------------------------------------------------------------------------

function finiteInt(value: unknown, min = 0, max = 99999): number {
  const n = Math.floor(Number(value));
  if (!Number.isFinite(n)) return min;
  return Math.min(max, Math.max(min, n));
}

export function sanitizeInventory(raw: unknown): PartyInventory {
  const value = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const result = defaultInventory();
  for (const item of INVENTORY_ITEMS) {
    result[item.key] = finiteInt(value[item.key], 0, item.key === 'coins' ? 99_999_999 : 99999);
  }
  return result;
}

function isGearTier(value: unknown): value is GearTier {
  return value === 'bronze' || value === 'iron' || value === 'steel' || value === 'mithril' || value === 'titanium';
}

function isBowKind(value: unknown): value is BowKind {
  return value === 'wooden' || value === 'oak' || value === 'willow';
}

function isShieldTier(value: unknown): value is ShieldTier {
  return value === 'bronze' || value === 'iron' || value === 'steel' || value === 'mithril' || value === 'titanium';
}

export function sanitizeUpgrades(raw: unknown): Upgrades {
  const value = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const sword: GearTier = isGearTier(value.sword) ? value.sword : 'none';
  const hatchet: GearTier = isGearTier(value.hatchet) ? value.hatchet : 'none';
  const pickaxe: GearTier = isGearTier(value.pickaxe) ? value.pickaxe : 'none';
  const bow: BowKind = isBowKind(value.bow) ? value.bow : 'none';
  const shield: ShieldTier = isShieldTier(value.shield) ? value.shield : 'none';
  const ownedRaw = (value.owned && typeof value.owned === 'object' ? value.owned : {}) as Record<string, unknown>;
  const trophiesRaw = (value.trophies && typeof value.trophies === 'object' ? value.trophies : {}) as Record<string, unknown>;
  const owned: Record<GearSlot, GearTier[]> = { sword: [], hatchet: [], pickaxe: [] };
  for (const slot of ['sword', 'hatchet', 'pickaxe'] as GearSlot[]) {
    const list = Array.isArray(ownedRaw[slot]) ? ownedRaw[slot] : [];
    const clean = new Set<GearTier>();
    for (const entry of list) {
      if (isGearTier(entry)) clean.add(entry);
    }
    const equipped = slot === 'sword' ? sword : slot === 'hatchet' ? hatchet : pickaxe;
    if (equipped !== 'none') clean.add(equipped);
    owned[slot] = GEAR_TIER_ORDER.filter((tier) => clean.has(tier));
  }
  const ownedBowRaw = Array.isArray(value.ownedBow) ? value.ownedBow : [];
  const bowSet = new Set<BowKind>();
  for (const entry of ownedBowRaw) if (isBowKind(entry)) bowSet.add(entry);
  if (bow !== 'none') bowSet.add(bow);
  const ownedBow = BOW_ORDER.filter((tier) => bowSet.has(tier));
  const ownedShieldRaw = Array.isArray(value.ownedShield) ? value.ownedShield : [];
  const shieldSet = new Set<ShieldTier>();
  for (const entry of ownedShieldRaw) if (isShieldTier(entry)) shieldSet.add(entry);
  if (shield !== 'none') shieldSet.add(shield);
  const ownedShield = SHIELD_ORDER.filter((tier) => shieldSet.has(tier));
  const trophies = {} as Record<BossId, boolean>;
  for (const id of BOSS_IDS) trophies[id] = Boolean(trophiesRaw[id]);
  const bossKillsRaw = (value.bossKills && typeof value.bossKills === 'object' ? value.bossKills : {}) as Record<string, unknown>;
  const bossKills = {} as Record<BossId, number>;
  for (const id of BOSS_IDS) bossKills[id] = finiteInt(bossKillsRaw[id], 0, 999999);
  const claimsRaw = (value.bountyClaims && typeof value.bountyClaims === 'object' ? value.bountyClaims : {}) as Record<string, unknown>;
  const bountyClaims: Record<string, number> = {};
  for (const def of BOUNTIES) bountyClaims[def.id] = finiteInt(claimsRaw[def.id], 0, 999999);
  const awakenRaw = (value.awaken && typeof value.awaken === 'object' ? value.awaken : {}) as Record<string, unknown>;
  const awaken = { sword: 0, bow: 0, shield: 0, hatchet: 0, pickaxe: 0 } as Record<AwakenSlot, number>;
  for (const slot of AWAKEN_SLOTS) awaken[slot] = finiteInt(awakenRaw[slot], 0, MAX_AWAKEN_LEVEL);
  const titles = Array.isArray(value.titles)
    ? value.titles.filter((entry): entry is string => typeof entry === 'string').slice(0, 40)
    : [];
  return {
    sword, hatchet, pickaxe, bow, shield, owned, ownedBow, ownedShield, trophies,
    renownMarks: finiteInt(value.renownMarks, 0, 999999),
    awakenCrystals: finiteInt(value.awakenCrystals, 0, 9999),
    bossKills, bountyClaims, titles, awaken,
  };
}

export function sanitizeCounters(raw: unknown): PartyCounters {
  const value = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    logs: finiteInt(value.logs, 0, 999999),
    ores: finiteInt(value.ores, 0, 999999),
    bars: finiteInt(value.bars, 0, 999999),
    cooked: finiteInt(value.cooked, 0, 999999),
    fish: finiteInt(value.fish, 0, 999999),
  };
}

export function sanitizeBossNetState(raw: unknown): BossNetState | null {
  if (!raw || typeof raw !== 'object') return null;
  const bossRaw = raw as Record<string, unknown>;
  const states: BossAnimState[] = ['idle', 'chase', 'slam', 'hit', 'dead'];
  const shapes = ['circle', 'cone', 'ring', 'line', 'cross', 'fan'];
  const shape = (value: unknown): BossAttackShape =>
    shapes.includes(value as string) ? (value as BossAttackShape) : 'circle';
  const finite = (value: unknown, fallback = 0): number => {
    const n = Number(value);
    return Number.isFinite(n) ? n : fallback;
  };
  return {
    x: Number(bossRaw.x) || 0,
    z: Number(bossRaw.z) || 0,
    yaw: Number(bossRaw.yaw) || 0,
    hp: finiteInt(bossRaw.hp, 0, 100000),
    maxHp: finiteInt(bossRaw.maxHp, 1, 100000),
    alive: Boolean(bossRaw.alive),
    state: states.includes(bossRaw.state as BossAnimState) ? (bossRaw.state as BossAnimState) : 'idle',
    slamSeq: finiteInt(bossRaw.slamSeq),
    slamX: Number(bossRaw.slamX) || 0,
    slamZ: Number(bossRaw.slamZ) || 0,
    telegraph: Boolean(bossRaw.telegraph),
    defeatedSeq: finiteInt(bossRaw.defeatedSeq),
    staggerSeq: finiteInt(bossRaw.staggerSeq),
    attackId: typeof bossRaw.attackId === 'string' ? bossRaw.attackId.slice(0, 40) : '',
    attackShape: shape(bossRaw.attackShape),
    attackX: finite(bossRaw.attackX),
    attackZ: finite(bossRaw.attackZ),
    attackYaw: finite(bossRaw.attackYaw),
    attackRadius: Math.max(0, finite(bossRaw.attackRadius)),
    attackInner: Math.max(0, finite(bossRaw.attackInner)),
    attackLength: Math.max(0, finite(bossRaw.attackLength)),
    attackHalfAngle: Math.max(0, finite(bossRaw.attackHalfAngle)),
    attackWidth: Math.max(0, finite(bossRaw.attackWidth)),
    attackSpread: Math.max(0, finite(bossRaw.attackSpread)),
    attackCount: Math.max(1, finiteInt(bossRaw.attackCount, 1)),
    attackParryable: Boolean(bossRaw.attackParryable),
    attackProjectile: Boolean(bossRaw.attackProjectile),
    attackStep: finiteInt(bossRaw.attackStep),
    castT: Math.max(0, finite(bossRaw.castT)),
    castWindup: Math.max(0.1, finite(bossRaw.castWindup, 0.5)),
    hitShape: shape(bossRaw.hitShape),
    hitX: finite(bossRaw.hitX),
    hitZ: finite(bossRaw.hitZ),
    hitYaw: finite(bossRaw.hitYaw),
    hitRadius: Math.max(0, finite(bossRaw.hitRadius)),
    hitInner: Math.max(0, finite(bossRaw.hitInner)),
    hitLength: Math.max(0, finite(bossRaw.hitLength)),
    hitHalfAngle: Math.max(0, finite(bossRaw.hitHalfAngle)),
    hitWidth: Math.max(0, finite(bossRaw.hitWidth)),
    hitSpread: Math.max(0, finite(bossRaw.hitSpread)),
    hitCount: Math.max(1, finiteInt(bossRaw.hitCount, 1)),
    hitDamage: Math.max(0, finite(bossRaw.hitDamage)),
    hitParryable: Boolean(bossRaw.hitParryable),
    hitProjectile: Boolean(bossRaw.hitProjectile),
    blinkSeq: finiteInt(bossRaw.blinkSeq),
  };
}

export function sanitizePvpEvent(raw: unknown): PvpNetEvent | null {
  if (!raw || typeof raw !== 'object') return null;
  const value = raw as Record<string, unknown>;
  const fromId = typeof value.fromId === 'string' ? value.fromId.slice(0, 80) : '';
  const targetId = typeof value.targetId === 'string' ? value.targetId.slice(0, 80) : '';
  if (!fromId || !targetId) return null;
  return {
    seq: finiteInt(value.seq),
    fromId,
    targetId,
    damage: finiteInt(value.damage, 1, 999),
    critical: Boolean(value.critical),
  };
}

export function sanitizePartySnapshot(raw: unknown): PartySnapshot | null {
  if (!raw || typeof raw !== 'object') return null;
  const value = raw as Record<string, unknown>;
  const bossRaw = value.bosses && typeof value.bosses === 'object' ? (value.bosses as Record<string, unknown>) : null;
  if (!bossRaw) return null;
  const bosses = {} as Record<BossId, BossNetState>;
  for (const id of BOSS_IDS) {
    const state = sanitizeBossNetState(bossRaw[id]);
    if (!state) return null;
    bosses[id] = state;
  }
  const resources: Record<string, ResourceSyncState> = {};
  const resRaw = value.resources && typeof value.resources === 'object' ? (value.resources as Record<string, unknown>) : {};
  for (const [id, entry] of Object.entries(resRaw)) {
    if (!entry || typeof entry !== 'object') continue;
    const e = entry as Record<string, unknown>;
    resources[id] = {
      hitsLeft: finiteInt(e.hitsLeft, 0, 20),
      depleted: Boolean(e.depleted),
      respawnAt: finiteInt(e.respawnAt, 0, 9999999999999),
    };
  }
  const drops: GroundDrop[] = [];
  const dropsRaw = Array.isArray(value.drops) ? value.drops : [];
  for (let i = 0; i < dropsRaw.length && drops.length < 20; i++) {
    const entry = dropsRaw[i];
    if (!entry || typeof entry !== 'object') continue;
    const e = entry as Record<string, unknown>;
    if (!isInventoryKey(e.key)) continue;
    const id = typeof e.id === 'string' ? e.id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64) : '';
    const x = Number(e.x);
    const z = Number(e.z);
    if (!id || !Number.isFinite(x) || !Number.isFinite(z)) continue;
    drops.push({
      id,
      key: e.key,
      amount: finiteInt(e.amount, 1, 9999),
      x: Math.max(-200, Math.min(200, x)),
      z: Math.max(-200, Math.min(200, z)),
    });
  }
  return {
    inventory: sanitizeInventory(value.inventory),
    bank: sanitizeInventory(value.bank),
    upgrades: sanitizeUpgrades(value.upgrades),
    worn: sanitizeWorn(value.worn),
    counters: sanitizeCounters(value.counters),
    resources,
    bosses,
    pvp: sanitizePvpEvent(value.pvp),
    drops,
  };
}
