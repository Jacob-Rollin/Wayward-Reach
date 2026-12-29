import { BOSS_DEFS, STATION_BY_ID, ZONE_BY_ID, type StationKind } from '../game/config';
import { DUNGEON_DEFS, isRobotDungeonEntrance, type DungeonRunMode } from '../game/dungeons';
import {
  BACKPACK_SLOTS,
  BOW_INFO,
  BOW_ORDER,
  EQUIP_DEFS,
  FOOD_HEAL,
  EQUIP_SLOT_LABELS,
  EQUIP_SLOT_ORDER,
  FOOD_LABELS,
  ITEM_USE_INFO,
  SHOP_COPY,
  SHOP_DEFS,
  GEAR_SLOT_LABELS,
  GEAR_SLOT_SKILL,
  GEAR_TIERS,
  GEAR_TIER_ORDER,
  INVENTORY_ITEMS,
  MILESTONES,
  SHIELD_INFO,
  SHIELD_ORDER,
  SKILL_LABELS,
  TREE_INFO,
  ORE_INFO,
  FISH_INFO,
  MAX_SKILL_LEVEL,
  MASTERY_CAPE_LEVEL,
  MASTERY_CAPE_BY_KEY,
  BOUNTIES,
  RENOWN_COSMETICS,
  AWAKEN_SLOTS,
  AWAKEN_DEFS,
  BUFF_ICONS,
  MAX_AWAKEN_LEVEL,
  awakenSalvageCost,
  salvageYieldFor,
  bountyProgress,
  bountyClaimable,
  SLAYER_TASKS,
  STATION_COPY,
  backpackUsed,
  bestFood,
  bowEquipBlocked,
  bowName,
  costLabel,
  gearEquipBlocked,
  gearName,
  gearStatText,
  gearStats,
  isEquippableKey,
  isToolKey,
  itemDef,
  itemLabel,
  recipeState,
  recipesForStation,
  sellPrice,
  shieldEquipBlocked,
  stackLimitForKey,
  shieldName,
  armorSetBonus,
  skillProgress,
  totalMeals,
  trophyCount,
  type BowKind,
  type GearSlot,
  type GearTier,
  type InventoryKey,
  type ProgressView,
  type RecipeStation,
  type ShieldTier,
  type ShopId,
  type SkillName,
  type StationRecipe,
  type WornSlot,
} from '../game/progression';
import {
  backpackActionCancel,
  backpackActionDrop1,
  backpackActionDropAll,
  backpackActionExamine,
  backpackActionsEl,
  backpackActionsIcon,
  backpackActionsMeta,
  backpackActionsName,
  backpackActionUse,
  backpackCountEl,
  backpackGridEl,
  bankDescEl,
  bankGoldEl,
  bankSearchEl,
  bankVaultEmptyEl,
  bankPackEmptyEl,
  bankQtyButtons,
  bankDepositGpBtn,
  bankWithdrawGpBtn,
  bankDepositBackpackBtn,
  bankDepositWornBtn,
  body,
  bankPackListEl,
  bankVaultListEl,
  bountyBossCountEl,
  bountyRepeatablesEl,
  bountyRenownEl,
  bountyRenownCountEl,
  bountyTitlesEl,
  awakenWrap,
  awakenCrystalsEl,
  awakenListEl,
  salvageWrap,
  salvageListEl,
  salvageMatsEl,
  stationSubtabsEl,
  stationSubtabButtons,
  bountyBossesEl,
  bountyMilestonesEl,
  buffChipsEl,
  btnRation,
  craftBackdrop,
  craftCloseBtn,
  craftDrawer,
  craftEyebrowEl,
  craftGoal,
  drawerTabButtons,
  drawerTabsEl,
  gearListEl,
  gpPouchCountEl,
  gpPouchIconEl,
  hudLevel,
  itemTooltipEl,
  packRowEl,
  packTrophyEl,
  questDescEl,
  questGateNoteEl,
  questListEl,
  recipeListEl,
  shopBuyListEl,
  shopDescEl,
  shopGoldEl,
  shopSellListEl,
  shopWrap,
  skillListEl,
  skillPreviewEl,
  slayerCard,
  slayerClaimBtn,
  slayerDesc,
  stationDescEl,
  stationEyebrowEl,
  stationNoteEl,
  tabBackpack,
  tabBank,
  tabBounty,
  tabQuests,
  tabSkills,
  tabSlayer,
  tabStation,
  tabWorn,
  touchRationCount,
  wornGridEl,
  wornStatsEl,
} from './dom';
import { appState, type DrawerTab } from './state';
import { itemIconSvg } from './itemIcons';
import { ITEM_USE_INFO as ITEM_TIPS } from '../game/progression';

// ---------------------------------------------------------------------------
// Character Drawer state: personal tabs only, stations open at their location
// ---------------------------------------------------------------------------

const PERSONAL_TABS = new Set<string>(['backpack', 'worn', 'skills', 'quests']);
let stationMode: DrawerTab | null = null;
let stationSubTab: 'recipes' | 'salvage' = 'recipes';
let stationHeaderId: StationKind | null = null;
let stationHeader: { eyebrow: string; name: string } | null = null;
let tooltipTimer = 0;

function isPersonalTab(tab: DrawerTab): boolean {
  return PERSONAL_TABS.has(tab);
}

export function isStationDrawerOpen(): boolean {
  return stationMode !== null;
}

export function hideItemTooltip(): void {
  window.clearTimeout(tooltipTimer);
  itemTooltipEl.hidden = true;
}

function positionTooltip(target: HTMLElement): void {
  const rect = target.getBoundingClientRect();
  const tipRect = itemTooltipEl.getBoundingClientRect();
  const tipW = tipRect.width || 210;
  const tipH = tipRect.height || 70;
  let left = rect.left + rect.width / 2 - tipW / 2;
  left = Math.max(8, Math.min(window.innerWidth - tipW - 8, left));
  let top = rect.top - tipH - 9;
  if (top < 8) top = Math.min(window.innerHeight - tipH - 8, rect.bottom + 9);
  itemTooltipEl.style.left = `${Math.round(left)}px`;
  itemTooltipEl.style.top = `${Math.round(Math.max(8, top))}px`;
}

function showItemTooltip(target: HTMLElement, text: string, duration = 2600): void {
  itemTooltipEl.className = 'item-tooltip';
  itemTooltipEl.textContent = text;
  itemTooltipEl.hidden = false;
  positionTooltip(target);
  window.clearTimeout(tooltipTimer);
  tooltipTimer = window.setTimeout(() => {
    itemTooltipEl.hidden = true;
  }, duration);
}

function itemSummaryStat(key: string): string {
  const def = EQUIP_DEFS[key as InventoryKey];
  if (def) return gearStatText(def);
  const info = ITEM_TIPS[key] ?? '';
  const heal = info.match(/Heals?\s*\+?(\d+)\s*HP/i) ?? info.match(/restores?\s*\+?(\d+)\s*HP/i);
  if (heal) return `Heals +${heal[1]} HP`;
  const foodHeal = (FOOD_HEAL as Record<string, number>)[key];
  if (foodHeal) return `Heals +${foodHeal} HP`;
  const group = itemDef(key as InventoryKey).group;
  if (isToolKey(key)) return 'Gathering tool';
  if (group === 'coins') return 'Gold coins';
  if (group === 'potions') return 'Potion buff';
  if (group === 'food') return 'Food';
  if (group === 'ores') return 'Smeltable ore';
  if (group === 'smithing') return 'Smithing material';
  if (group === 'logs') return 'Fletching log';
  if (group === 'craft') return 'Crafting material';
  return info || 'Adventure item';
}

function itemActionHint(key: string): string {
  if (isEquippableKey(key as InventoryKey)) return 'Equip';
  if (key === 'bones') return 'Bury';
  if (itemDef(key as InventoryKey).group === 'potions') return 'Drink';
  if ((FOOD_HEAL as Record<string, number>)[key] || itemDef(key as InventoryKey).group === 'food') return 'Eat';
  if (isToolKey(key)) return 'Use tool';
  return 'Drop / Use';
}

/** Crisp RPG item tooltip: icon, name, stat/heal badge, GP value and action hint. */
export function showRpgItemTooltip(
  target: HTMLElement,
  key: string,
  count = 1,
  hint = '',
  duration = 3200,
): void {
  const label = itemLabel(key as InventoryKey);
  const stat = itemSummaryStat(key);
  const value = sellPrice(key as InventoryKey);
  const action = hint || itemActionHint(key);
  const stack = count > 1 ? `<span class="rpg-tip-count">×${count}</span>` : '';
  const rawInfo = (ITEM_TIPS[key] ?? '').replace(/\s*[—–]\s*/g, ' · ');
  const reqMatch = rawInfo.match(/Requires?\s+([^·.]+)/i);
  const req = reqMatch ? `Req: ${reqMatch[1].trim()}` : '';
  const effect = rawInfo.replace(/Requires?\s+[^·.]+/i, '').split('·').map((part) => part.trim()).filter(Boolean).slice(0, 2).join(' · ');
  const maxStack = stackLimitForKey(key as InventoryKey);
  const stackBadge = maxStack === 10
    ? `Stack: ${Math.min(Math.max(0, count), maxStack)} / ${maxStack}`
    : maxStack > 1
      ? `Max Stack: ${maxStack.toLocaleString()}`
      : '';
  const badges = [
    value > 0 ? `<span class="rpg-tip-badge rpg-tip-gp">${value.toLocaleString()} GP</span>` : '',
    stat ? `<span class="rpg-tip-badge">${stat}</span>` : '',
    req ? `<span class="rpg-tip-badge">${req}</span>` : '',
    stackBadge ? `<span class="rpg-tip-badge rpg-tip-stack">${stackBadge}</span>` : '',
  ].filter(Boolean).join('');
  const perk = effect && effect.toLowerCase() !== stat.toLowerCase()
    ? `<div class="rpg-tip-effect">${effect}</div>`
    : '';
  itemTooltipEl.className = 'item-tooltip rpg-item-tooltip';
  itemTooltipEl.innerHTML =
    `<div class="rpg-tip-head">` +
      `<span class="rpg-tip-icon">${itemIconSvg(key)}</span>` +
      `<div class="rpg-tip-copy"><strong>${label}${stack}</strong></div>` +
    `</div>` +
    `<div class="rpg-tip-badges">${badges}</div>` +
    perk +
    `<div class="rpg-tip-hint">${action}</div>`;
  itemTooltipEl.hidden = false;
  positionTooltip(target);
  window.clearTimeout(tooltipTimer);
  tooltipTimer = window.setTimeout(() => {
    itemTooltipEl.hidden = true;
  }, duration);
}

function bindItemTip(el: HTMLElement, text: string): void {
  el.removeAttribute('title');
  el.addEventListener('pointerenter', (event) => {
    if (event.pointerType !== 'touch') showItemTooltip(el, text, 2200);
  });
  el.addEventListener('pointerleave', (event) => {
    if (event.pointerType !== 'touch') hideItemTooltip();
  });
  el.addEventListener('focus', () => showItemTooltip(el, text, 2400));
  el.addEventListener('blur', () => hideItemTooltip());
}

/** RPG item tooltip binding for Backpack, Bank, Store and Hotbar slots. */
function bindRpgItemTip(el: HTMLElement, key: string, count: number, hint = '', touchLongPress = true): void {
  const show = (duration = 2800): void => showRpgItemTooltip(el, key, count, hint, duration);
  el.removeAttribute('title');
  el.addEventListener('pointerenter', (event) => {
    if (event.pointerType !== 'touch') show(2600);
  });
  el.addEventListener('pointerleave', (event) => {
    if (event.pointerType !== 'touch') hideItemTooltip();
  });
  el.addEventListener('focus', () => show(2600));
  el.addEventListener('blur', () => hideItemTooltip());
  // Mobile long-press shows the same crisp tooltip without blocking tap actions.
  if (!touchLongPress) return;
  let pressTimer = 0;
  el.addEventListener('pointerdown', (event) => {
    if (event.pointerType === 'mouse') return;
    window.clearTimeout(pressTimer);
    pressTimer = window.setTimeout(() => show(3200), 420);
  });
  const cancelPress = (): void => window.clearTimeout(pressTimer);
  el.addEventListener('pointerup', cancelPress);
  el.addEventListener('pointercancel', cancelPress);
  el.addEventListener('pointermove', cancelPress);
}

function makeItemIcon(key: string, className: string): HTMLSpanElement {
  const icon = document.createElement('span');
  icon.className = `item-icon ${className}`;
  icon.dataset.icon = key;
  icon.innerHTML = itemIconSvg(key);
  icon.setAttribute('aria-hidden', 'true');
  return icon;
}

function renderPack(view: ProgressView): void {
  // The duplicate PARTY PACK inventory grid is removed from the Skills tab; the
  // hidden mount point keeps the shared pack trophy counter working without DOM churn.
  if (!packRowEl.hidden) {
    const stacks = INVENTORY_ITEMS.filter((item) => view.inventory[item.key] > 0);
    if (stacks.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'pack-empty';
      empty.textContent = 'Backpack empty';
      packRowEl.replaceChildren(empty);
    } else {
      const nodes = stacks.map((item) => {
        const chip = document.createElement('div');
        chip.className = 'pack-chip';
        chip.dataset.item = item.key;
        const icon = makeItemIcon(item.key, 'pack-icon');
        const label = document.createElement('span');
        label.className = 'pack-label';
        label.textContent = item.short;
        const value = document.createElement('b');
        value.textContent = String(view.inventory[item.key]);
        chip.append(icon, label, value);
        return chip;
      });
      packRowEl.replaceChildren(...nodes);
    }
  }
  const trophies = trophyCount(view.upgrades);
  packTrophyEl.textContent = `Trophies ${trophies}/6`;
  packTrophyEl.classList.toggle('done', trophies >= 6);
  const meals = totalMeals(view.inventory);
  const best = bestFood(view.inventory);
  const mealLabel = best ? `Eat ${FOOD_LABELS[best]}` : 'No food in pack';
  touchRationCount.textContent = String(meals);
  btnRation.classList.toggle('empty', meals <= 0);
  btnRation.setAttribute('aria-label', `${mealLabel} (${meals} left)`);
  gpPouchCountEl.textContent = String(view.inventory.coins);
  if (!gpPouchIconEl.childElementCount) gpPouchIconEl.innerHTML = itemIconSvg('coins');
}

const GEAR_ROWS: GearSlot[] = ['sword', 'hatchet', 'pickaxe'];

type ExtraGear = 'bow' | 'shield';
const EXTRA_GEAR_ROWS: ExtraGear[] = ['bow', 'shield'];

function bestOwnedBow(view: ProgressView): BowKind {
  let best: BowKind = 'none';
  for (const tier of BOW_ORDER) {
    if (view.upgrades.ownedBow.includes(tier)) best = tier;
  }
  return best;
}

function bestOwnedShield(view: ProgressView): ShieldTier {
  let best: ShieldTier = 'none';
  for (const tier of SHIELD_ORDER) {
    if (view.upgrades.ownedShield.includes(tier)) best = tier;
  }
  return best;
}

function bowEffectText(tier: BowKind): string {
  if (tier === 'none') return 'Sword active · Fletch bows';
  const info = BOW_INFO[tier];
  return `DMG ${info.damage} · Range ${info.range} · Lv ${info.level}`;
}

function shieldEffectText(tier: ShieldTier): string {
  const info = SHIELD_INFO[tier];
  const guard = Math.round(info.guardReduction * 100);
  const parry = (0.35 + info.parryBonus).toFixed(2);
  if (tier === 'none') return `Guard ${guard}% · Parry ${parry}s`;
  return `Guard ${guard}% · Parry ${parry}s · Lv ${info.level}`;
}

function bestOwnedTier(slot: GearSlot, view: ProgressView): GearTier {
  let best: GearTier = 'none';
  for (const tier of GEAR_TIER_ORDER) {
    if (view.upgrades.owned[slot].includes(tier)) best = tier;
  }
  return best;
}

function gearEffectText(slot: GearSlot, tier: GearTier): string {
  const info = GEAR_TIERS[tier];
  const skill = GEAR_SLOT_SKILL[slot];
  if (slot === 'sword') return `DMG ${info.swordDamage} · Combat Lv ${info.level}`;
  const rank = tier === 'none' ? 0 : GEAR_TIER_ORDER.indexOf(tier) + 1;
  return `${skill === 'woodcutting' ? 'Woodcut' : 'Mining'} T${rank} · Lv ${info.level}`;
}

function makeGearRow(iconKey: string, slotKey: string, onClick: () => void): HTMLElement {
  const row = document.createElement('div');
  row.className = 'gear-row';
  row.dataset.slot = slotKey;
  const icon = makeItemIcon(iconKey, 'gear-icon');
  const info = document.createElement('div');
  info.className = 'gear-info';
  const head = document.createElement('div');
  head.className = 'gear-head';
  const name = document.createElement('strong');
  name.className = 'gear-name';
  const chip = document.createElement('span');
  chip.className = 'gear-chip';
  head.append(name, chip);
  const effect = document.createElement('span');
  effect.className = 'gear-effect';
  info.append(head, effect);
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'btn btn-small gear-btn';
  btn.addEventListener('click', onClick);
  row.append(icon, info, btn);
  return row;
}

function renderGear(view: ProgressView): void {
  const totalRows = GEAR_ROWS.length + EXTRA_GEAR_ROWS.length;
  if (gearListEl.childElementCount !== totalRows) {
    const rows: HTMLElement[] = [];
    for (const slot of GEAR_ROWS) {
      rows.push(
        makeGearRow(slot === 'sword' ? 'bronzeSword' : slot === 'hatchet' ? 'bronzeHatchet' : 'bronzePickaxe', slot, () => {
          const currentProgress = appState.currentProgress;
          if (!currentProgress) return;
          const best = bestOwnedTier(slot, currentProgress);
          if (best === 'none' || best === currentProgress.upgrades[slot]) return;
          appState.game.equipGear(slot, best);
        }),
      );
    }
    for (const kind of EXTRA_GEAR_ROWS) {
      rows.push(
        makeGearRow(kind === 'bow' ? 'woodenBow' : 'bronzeShield', kind, () => {
          const currentProgress = appState.currentProgress;
          if (!currentProgress) return;
          if (kind === 'bow') {
            if (currentProgress.upgrades.bow !== 'none') {
              appState.game.equipBow('none');
              return;
            }
            const best = bestOwnedBow(currentProgress);
            if (best !== 'none') appState.game.equipBow(best);
          } else {
            if (currentProgress.upgrades.shield !== 'none') {
              appState.game.equipShield('none');
              return;
            }
            const best = bestOwnedShield(currentProgress);
            if (best !== 'none') appState.game.equipShield(best);
          }
        }),
      );
    }
    gearListEl.replaceChildren(...rows);
  }

  GEAR_ROWS.forEach((slot, index) => {
    const row = gearListEl.children[index] as HTMLElement;
    const tier = view.upgrades[slot];
    const best = bestOwnedTier(slot, view);
    const gearIcon = row.querySelector('.gear-icon') as HTMLElement | null;
    const shownTier = best !== 'none' ? best : tier !== 'none' ? tier : 'bronze';
    const suffix = slot === 'sword' ? 'Sword' : slot === 'hatchet' ? 'Hatchet' : 'Pickaxe';
    if (gearIcon) {
      gearIcon.dataset.icon = `${shownTier}${suffix}`;
      gearIcon.innerHTML = itemIconSvg(`${shownTier}${suffix}`);
    }
    const name = row.querySelector('.gear-name');
    if (name) name.textContent = gearName(slot, tier);
    const chip = row.querySelector('.gear-chip');
    if (chip) chip.textContent = GEAR_SLOT_LABELS[slot];
    const effect = row.querySelector('.gear-effect');
    if (effect) {
      const blocked = best !== 'none' && best !== tier ? gearEquipBlocked(slot, best, view.skills, view.upgrades) : null;
      effect.textContent = blocked ? `${gearEffectText(slot, tier)} · Locked` : gearEffectText(slot, tier);
      row.removeAttribute('title');
    }
    const btn = row.querySelector('.gear-btn') as HTMLButtonElement | null;
    if (btn) {
      const canSwap = best !== 'none' && best !== tier;
      const blocked = canSwap ? gearEquipBlocked(slot, best, view.skills, view.upgrades) : null;
      btn.textContent = canSwap ? `Equip ${GEAR_TIERS[best].label}` : 'Best equipped';
      btn.disabled = !canSwap || Boolean(blocked);
      row.classList.toggle('empty-slot', tier === 'none');
    }
  });

  EXTRA_GEAR_ROWS.forEach((kind, offset) => {
    const row = gearListEl.children[GEAR_ROWS.length + offset] as HTMLElement | undefined;
    if (!row) return;
    const name = row.querySelector('.gear-name');
    const chip = row.querySelector('.gear-chip');
    const effect = row.querySelector('.gear-effect');
    const btn = row.querySelector('.gear-btn') as HTMLButtonElement | null;
    const extraIcon = row.querySelector('.gear-icon') as HTMLElement | null;
    if (extraIcon) {
      const iconKey = kind === 'bow' ? (view.upgrades.bow !== 'none' ? `${view.upgrades.bow}Bow` : 'woodenBow') : view.upgrades.shield !== 'none' ? `${view.upgrades.shield}Shield` : 'bronzeShield';
      extraIcon.dataset.icon = iconKey;
      extraIcon.innerHTML = itemIconSvg(iconKey);
    }
    if (kind === 'bow') {
      const tier = view.upgrades.bow;
      const best = bestOwnedBow(view);
      if (name) name.textContent = bowName(tier);
      if (chip) chip.textContent = 'Bow';
      let text = bowEffectText(tier);
      if (tier === 'none' && best !== 'none') {
        const blocked = bowEquipBlocked(best, view.skills, view.upgrades);
        if (blocked) text += ' · Locked';
      }
      if (effect) effect.textContent = text;
      if (btn) {
        if (tier !== 'none') {
          btn.textContent = 'Stow bow';
          btn.disabled = false;
        } else if (best !== 'none') {
          const blocked = bowEquipBlocked(best, view.skills, view.upgrades);
          btn.textContent = `Equip ${BOW_INFO[best].label.replace(' Bow', '')}`;
          btn.disabled = Boolean(blocked);
        } else {
          btn.textContent = 'No bow';
          btn.disabled = true;
        }
      }
      row.classList.toggle('empty-slot', tier === 'none');
      row.classList.toggle('active-extra', tier !== 'none');
    } else {
      const tier = view.upgrades.shield;
      const best = bestOwnedShield(view);
      if (name) name.textContent = shieldName(tier);
      if (chip) chip.textContent = 'Shield';
      let text = shieldEffectText(tier);
      if (tier === 'none' && best !== 'none') {
        const blocked = shieldEquipBlocked(best, view.skills, view.upgrades);
        if (blocked) text += ' · Locked';
      }
      if (effect) effect.textContent = text;
      if (btn) {
        if (tier !== 'none') {
          btn.textContent = 'Remove';
          btn.disabled = false;
        } else if (best !== 'none') {
          const blocked = shieldEquipBlocked(best, view.skills, view.upgrades);
          btn.textContent = `Equip ${SHIELD_INFO[best].label.replace(' Shield', '')}`;
          btn.disabled = Boolean(blocked);
        } else {
          btn.textContent = 'No shield';
          btn.disabled = true;
        }
      }
      row.classList.toggle('empty-slot', tier === 'none');
      row.classList.toggle('active-extra', tier !== 'none');
    }
  });
}

interface SkillGridDef {
  id: string;
  label: string;
  source: SkillName;
  tiers: Array<{ level: number; label: string }>;
  capeKey: InventoryKey;
  summary: string;
}

const SKILL_GRID: SkillGridDef[] = [
  {
    id: 'combat',
    label: 'Combat',
    source: 'combat',
    tiers: GEAR_TIER_ORDER.map((tier) => ({ level: GEAR_TIERS[tier].level, label: `${GEAR_TIERS[tier].label} gear` })),
    capeKey: 'capeMasteryCombat',
    summary: 'Melee weapons, guard breaks and Perfect Parries.',
  },
  {
    id: 'ranged',
    label: 'Ranged',
    source: 'ranged',
    tiers: BOW_ORDER.map((tier) => ({ level: BOW_INFO[tier].level, label: BOW_INFO[tier].label })),
    capeKey: 'capeMasteryRanged',
    summary: 'Bows, arrows and aimed shots from a safe distance.',
  },
  {
    id: 'prayer',
    label: 'Prayer',
    source: 'prayer',
    tiers: [
      { level: 1, label: 'Bury bones for Prayer XP' },
      { level: 10, label: 'Longer Prayer buffs' },
      { level: 25, label: 'Altar blessings' },
      { level: 50, label: 'Mastery Cape perk' },
    ],
    capeKey: 'capeMasteryPrayer',
    summary: 'Bury bones and pray at the altar for a +25% damage buff.',
  },
  {
    id: 'woodcutting',
    label: 'Woodcutting',
    source: 'woodcutting',
    tiers: Object.values(TREE_INFO).map((tree) => ({ level: tree.level, label: tree.name.replace(' Tree', '') })),
    capeKey: 'capeMasteryWoodcutting',
    summary: 'Chop trees for logs, fletching timber and campfires.',
  },
  {
    id: 'mining',
    label: 'Mining',
    source: 'mining',
    tiers: Object.values(ORE_INFO).map((ore) => ({ level: ore.level, label: ore.name.replace(' Rock', '').replace(' Vein', '') })),
    capeKey: 'capeMasteryMining',
    summary: 'Mine ore veins, smelt bars and forge metal gear.',
  },
  {
    id: 'smithing',
    label: 'Smithing',
    source: 'crafting',
    tiers: GEAR_TIER_ORDER.map((tier) => ({ level: GEAR_TIERS[tier].level, label: `${GEAR_TIERS[tier].label} bars` })),
    capeKey: 'capeMasterySmithing',
    summary: 'Smelt bars at furnaces and smith weapons and armor at anvils.',
  },
  {
    id: 'fletching',
    label: 'Fletching',
    source: 'crafting',
    tiers: [
      ...BOW_ORDER.map((tier) => ({ level: BOW_INFO[tier].level, label: BOW_INFO[tier].label })),
      { level: 16, label: 'Dragonhide armor' },
    ],
    capeKey: 'capeMasteryCrafting',
    summary: 'Carve bows and arrows and stitch hides at the Fletching Bench.',
  },
  {
    id: 'cooking',
    label: 'Cooking',
    source: 'crafting',
    tiers: Object.values(FISH_INFO).map((fish) => ({ level: fish.level, label: fish.spotName.replace(' Spot', '').replace(' Water', '') })),
    capeKey: 'capeMasteryCooking',
    summary: 'Cook fish, beef and chicken on ranges and campfires.',
  },
  {
    id: 'fishing',
    label: 'Fishing',
    source: 'fishing',
    tiers: Object.values(FISH_INFO).map((fish) => ({ level: fish.level, label: fish.spotName.replace(' Spot', '').replace(' Water', '') })),
    capeKey: 'capeMasteryFishing',
    summary: 'Catch raw fish at river, lake and deep-water spots.',
  },
];

function renderSkillPreview(view: ProgressView): void {
  const def = SKILL_GRID.find((entry) => entry.id === appState.selectedSkillId) ?? SKILL_GRID[0];
  const prog = skillProgress(view.skills[def.source]);
  const cape = MASTERY_CAPE_BY_KEY[def.capeKey];
  skillPreviewEl.hidden = false;
  skillPreviewEl.dataset.skill = def.id;

  const head = document.createElement('div');
  head.className = 'skill-preview-head';
  const title = document.createElement('strong');
  title.className = 'skill-preview-title';
  title.textContent = def.label;
  const badge = document.createElement('span');
  badge.className = 'skill-preview-level';
  badge.textContent = `Lv ${prog.level} / ${MAX_SKILL_LEVEL}`;
  head.append(title, badge);

  const summary = document.createElement('p');
  summary.className = 'skill-preview-summary';
  summary.textContent = def.summary;

  const unlocked = document.createElement('div');
  unlocked.className = 'skill-unlocks';
  const tierTitle = document.createElement('span');
  tierTitle.className = 'skill-preview-label';
  tierTitle.textContent = 'UNLOCKS';
  unlocked.appendChild(tierTitle);
  const tierList = document.createElement('div');
  tierList.className = 'skill-tier-list';
  for (const tier of def.tiers) {
    const chip = document.createElement('span');
    const isUnlocked = prog.level >= tier.level;
    chip.className = `skill-tier${isUnlocked ? ' unlocked' : ''}${tier.level === 50 && !isUnlocked ? ' mastery' : ''}`;
    chip.textContent = `Lv ${tier.level} ${tier.label}`;
    tierList.appendChild(chip);
  }
  unlocked.appendChild(tierList);

  const capeLine = document.createElement('div');
  capeLine.className = `skill-cape${prog.level >= MASTERY_CAPE_LEVEL ? ' unlocked' : ''}`;
  const capeTitle = document.createElement('strong');
  capeTitle.textContent = prog.level >= MASTERY_CAPE_LEVEL ? 'Lv 50 Mastery Skill Cape ready' : 'Lv 50 Mastery Skill Cape perk';
  const capePerk = document.createElement('span');
  capePerk.textContent = cape ? `${cape.label} · ${cape.perk}` : 'Sold by Guildmaster Thorne at the Skill Guild Yard.';
  capeLine.append(capeTitle, capePerk);

  skillPreviewEl.replaceChildren(head, summary, unlocked, capeLine);
}

function renderSkills(view: ProgressView): void {
  if (skillListEl.childElementCount !== SKILL_GRID.length) {
    const rows = SKILL_GRID.map((info) => {
      const row = document.createElement('button');
      row.type = 'button';
      row.className = `skill-row skill-${info.id}`;
      row.dataset.skill = info.id;
      const head = document.createElement('div');
      head.className = 'skill-head';
      const name = document.createElement('span');
      name.className = 'skill-name';
      name.textContent = info.label;
      const level = document.createElement('span');
      level.className = 'skill-level';
      head.append(name, level);
      const track = document.createElement('div');
      track.className = 'skill-track';
      const fill = document.createElement('i');
      track.appendChild(fill);
      const meta = document.createElement('div');
      meta.className = 'skill-meta';
      row.append(head, track, meta);
      row.addEventListener('click', () => {
        appState.selectedSkillId = info.id;
        const current = appState.currentProgress;
        if (current) renderSkills(current);
      });
      return row;
    });
    skillListEl.replaceChildren(...rows);
  }
  const selectedId = SKILL_GRID.some((entry) => entry.id === appState.selectedSkillId) ? appState.selectedSkillId : 'combat';
  // Update in place so the drawer does not rebuild during live party snapshots.
  SKILL_GRID.forEach((info, index) => {
    const row = skillListEl.children[index] as HTMLElement;
    const prog = skillProgress(view.skills[info.source]);
    const selected = info.id === selectedId;
    row.classList.toggle('selected', selected);
    row.setAttribute('aria-pressed', String(selected));
    const level = row.querySelector('.skill-level');
    if (level) level.textContent = `Lv ${prog.level} / ${MAX_SKILL_LEVEL}`;
    const fill = row.querySelector('.skill-track i') as HTMLElement | null;
    if (fill) fill.style.width = `${prog.pct.toFixed(1)}%`;
    const meta = row.querySelector('.skill-meta');
    if (meta) meta.textContent = prog.level >= MASTERY_CAPE_LEVEL ? 'Lv 50 Mastery Cape ready' : `${Math.floor(prog.into)} / ${prog.need} XP`;
  });
  renderSkillPreview(view);
}

function renderRecipes(view: ProgressView, station: RecipeStation): void {
  const recipes: StationRecipe[] = recipesForStation(station);
  if (appState.renderedRecipesStation !== station) {
    appState.renderedRecipesStation = station;
    recipeListEl.replaceChildren();
    for (const recipe of recipes) {
      const row = document.createElement('div');
      row.className = 'recipe-row';
      row.dataset.recipe = recipe.id;
      const info = document.createElement('div');
      info.className = 'recipe-info';
      const title = document.createElement('strong');
      title.className = 'recipe-name';
      title.textContent = recipe.name;
      const desc = document.createElement('span');
      desc.className = 'recipe-desc';
      desc.textContent = recipe.description;
      const cost = document.createElement('span');
      cost.className = 'recipe-cost';
      cost.textContent = costLabel(recipe.cost);
      info.append(title, desc, cost);
      const icon = makeItemIcon(Object.keys(recipe.gain ?? {})[0] ?? 'coins', 'recipe-icon');
      bindItemTip(row, `${recipe.name} · ${recipe.description}`);
      const side = document.createElement('div');
      side.className = 'recipe-side';
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn recipe-btn';
      btn.addEventListener('click', () => {
        appState.game.stationAction(recipe.id);
      });
      const status = document.createElement('span');
      status.className = 'recipe-status';
      side.append(btn, status);
      row.append(icon, info, side);
      recipeListEl.appendChild(row);
    }
  }
  // Update in place so buttons stay attached while snapshots stream in.
  recipes.forEach((recipe, index) => {
    const row = recipeListEl.children[index] as HTMLElement;
    if (!row) return;
    const state = recipeState(recipe, view.skills, view.inventory, view.upgrades);
    const lockReason = appState.game?.recipeLockedReason(recipe.id) ?? null;
    const storyLocked = Boolean(lockReason);
    row.classList.toggle('owned', state.owned);
    row.classList.toggle('equipped', state.equipped);
    row.classList.toggle('ready', state.ready && !storyLocked);
    row.classList.toggle('locked', state.levelLocked || storyLocked);
    row.classList.toggle('story-locked', storyLocked);
    const btn = row.querySelector('button') as HTMLButtonElement | null;
    if (btn) {
      btn.textContent = state.actionLabel;
      btn.disabled = state.equipped || !state.ready || storyLocked;
    }
    const status = row.querySelector('.recipe-status');
    if (status) status.textContent = lockReason ?? state.reason;
  });
}

function renderBounty(view: ProgressView): void {
  const trophies = trophyCount(view.upgrades);
  bountyBossCountEl.textContent = `${trophies} / 6`;
  const bossRows = BOSS_DEFS.map((def) => {
    const done = Boolean(view.upgrades.trophies[def.id]);
    const row = document.createElement('div');
    row.className = 'bounty-row' + (done ? ' done' : '');
    row.dataset.boss = def.id;
    const mark = document.createElement('span');
    mark.className = 'bounty-mark';
    mark.textContent = done ? '✓' : String(def.maxHp);
    const info = document.createElement('div');
    info.className = 'bounty-info';
    const title = document.createElement('strong');
    title.textContent = def.name;
    const desc = document.createElement('span');
    const zone = ZONE_BY_ID.get(def.zone);
    desc.textContent = `${zone?.name ?? def.zone} · ${def.trophy}${done ? ' · Collected' : ` · ${def.maxHp} HP`}`;
    info.append(title, desc);
    row.append(mark, info);
    return row;
  });
  bountyBossesEl.replaceChildren(...bossRows);

  const milestoneRows = MILESTONES.map((milestone) => {
    const current =
      milestone.metric === 'bosses'
        ? trophies
        : milestone.metric === 'logs'
          ? view.counters.logs
          : milestone.metric === 'ores'
            ? view.counters.ores
            : milestone.metric === 'bars'
              ? view.counters.bars
              : view.counters.cooked;
    const done = current >= milestone.target;
    const row = document.createElement('div');
    row.className = 'bounty-row milestone' + (done ? ' done' : '');
    row.dataset.milestone = milestone.id;
    const mark = document.createElement('span');
    mark.className = 'bounty-mark';
    mark.textContent = done ? '✓' : `${Math.min(current, milestone.target)}/${milestone.target}`;
    const info = document.createElement('div');
    info.className = 'bounty-info';
    const title = document.createElement('strong');
    title.textContent = milestone.label;
    const desc = document.createElement('span');
    desc.textContent = milestone.description;
    const track = document.createElement('div');
    track.className = 'bounty-track';
    const fill = document.createElement('i');
    fill.style.width = `${Math.min(100, (current / milestone.target) * 100).toFixed(1)}%`;
    track.appendChild(fill);
    info.append(title, desc, track);
    row.append(mark, info);
    return row;
  });
  bountyMilestonesEl.replaceChildren(...milestoneRows);

  // Repeatable co-op bounties, Renown Marks and cosmetic capes/titles.
  const marks = view.upgrades.renownMarks;
  const crystals = view.upgrades.awakenCrystals;
  bountyRenownCountEl.textContent = `${marks} Renown Marks · ${crystals} Crystals`;
  bountyTitlesEl.textContent = view.upgrades.titles.length > 0
    ? `Titles unlocked: ${view.upgrades.titles.join(', ')}`
    : 'No Renown titles yet — claim Normal and Heroic bounties to earn them.';
  const repeatRows = BOUNTIES.map((def) => {
    const progress = bountyProgress(def, view.upgrades, view.counters);
    const claimable = bountyClaimable(def, view.upgrades, view.counters);
    const row = document.createElement('div');
    row.className = `bounty-row ${def.tier}${claimable ? ' done' : ''}`;
    row.dataset.bounty = def.id;
    const mark = document.createElement('span');
    mark.className = 'bounty-mark';
    mark.textContent = claimable ? '✓' : def.tier === 'heroic' ? 'H' : 'N';
    const info = document.createElement('div');
    info.className = 'bounty-info';
    const title = document.createElement('strong');
    title.textContent = `${def.name} · ${def.tier === 'heroic' ? 'Heroic' : 'Normal'}`;
    const desc = document.createElement('span');
    desc.textContent = `${def.description} · ${progress}/${def.target} · +${def.marks} Renown Marks · +${def.crystals} Awakening Crystal${def.crystals === 1 ? '' : 's'}${def.title ? ` · Title: ${def.title}` : ''}`;
    const track = document.createElement('div');
    track.className = 'bounty-track';
    const fill = document.createElement('i');
    fill.style.width = `${((progress / def.target) * 100).toFixed(1)}%`;
    track.appendChild(fill);
    info.append(title, desc, track);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn btn-small';
    btn.textContent = claimable ? 'Claim' : `${progress}/${def.target}`;
    btn.disabled = !claimable;
    btn.addEventListener('click', () => appState.game.claimBounty(def.id));
    row.append(mark, info, btn);
    return row;
  });
  bountyRepeatablesEl.replaceChildren(...repeatRows);
  const renownRows = RENOWN_COSMETICS.map((item) => {
    const row = document.createElement('div');
    row.className = 'shop-row';
    row.dataset.item = item.key;
    const icon = makeItemIcon(item.key, 'shop-icon');
    const name = document.createElement('span');
    name.className = 'shop-item-name';
    name.textContent = `${item.label} · Title: ${item.title}`;
    const price = document.createElement('span');
    price.className = 'shop-price';
    price.textContent = `${item.costMarks} Marks`;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn btn-small shop-buy-btn';
    btn.textContent = 'Unlock';
    btn.disabled = marks < item.costMarks;
    btn.addEventListener('click', () => appState.game.buyRenownCosmetic(item.key));
    bindItemTip(row, `${item.label} — ${item.costMarks} Renown Marks · cosmetic cape + title ${item.title}`);
    row.append(icon, name, price, btn);
    return row;
  });
  bountyRenownEl.replaceChildren(...renownRows);
}

function renderAwaken(view: ProgressView): void {
  awakenCrystalsEl.textContent = `${view.upgrades.awakenCrystals} Crystals · ${view.inventory.metalScraps} Scraps · ${view.inventory.aetherDust} Dust`;
  const crystals = view.upgrades.awakenCrystals;
  const scraps = view.inventory.metalScraps;
  const dust = view.inventory.aetherDust;
  const rows = AWAKEN_SLOTS.map((slot) => {
    const def = AWAKEN_DEFS[slot];
    const level = view.upgrades.awaken[slot] ?? 0;
    const cost = awakenSalvageCost(level);
    const row = document.createElement('div');
    row.className = 'shop-row';
    row.dataset.awaken = slot;
    const name = document.createElement('span');
    name.className = 'shop-item-name';
    name.textContent = `${def.label} +${level} · ${def.effect}`;
    const price = document.createElement('span');
    price.className = 'shop-price';
    price.textContent = level >= MAX_AWAKEN_LEVEL ? 'MAX' : `1 Crystal · ${cost.metalScraps} Scraps · ${cost.aetherDust} Dust`;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn btn-small shop-buy-btn';
    btn.textContent = level >= MAX_AWAKEN_LEVEL ? 'Max +3' : `Upgrade +${level + 1}`;
    btn.disabled = level >= MAX_AWAKEN_LEVEL || crystals <= 0 || scraps < cost.metalScraps || dust < cost.aetherDust;
    btn.addEventListener('click', () => appState.game.awakenWeapon(slot));
    row.append(name, price, btn);
    return row;
  });
  awakenListEl.replaceChildren(...rows);
}

function renderSalvage(view: ProgressView): void {
  salvageMatsEl.textContent = `${view.inventory.metalScraps} Metal Scraps · ${view.inventory.aetherDust} Aether Dust`;
  const rows: HTMLElement[] = [];
  for (const item of INVENTORY_ITEMS) {
    const count = view.inventory[item.key];
    if (count <= 0) continue;
    const yieldInfo = salvageYieldFor(item.key);
    if (!yieldInfo) continue;
    const row = document.createElement('div');
    row.className = 'shop-row';
    row.dataset.item = item.key;
    const icon = makeItemIcon(item.key, 'shop-icon');
    const name = document.createElement('span');
    name.className = 'shop-item-name';
    name.textContent = `${item.label} ×${count}`;
    const price = document.createElement('span');
    price.className = 'shop-price';
    price.textContent = `+${yieldInfo.metalScraps} Scrap${yieldInfo.metalScraps === 1 ? '' : 's'}${yieldInfo.aetherDust > 0 ? ` · +${yieldInfo.aetherDust} Dust` : ''}`;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn btn-small shop-buy-btn';
    btn.textContent = 'Dismantle';
    btn.addEventListener('click', () => appState.game.salvageGear(item.key));
    row.append(icon, name, price, btn);
    rows.push(row);
  }
  if (rows.length === 0) {
    const empty = document.createElement('p');
    empty.className = 'drawer-note';
    empty.textContent = 'No unwanted weapons, armor or shields in the backpack. Forge or buy gear, then dismantle it here.';
    rows.push(empty);
  }
  salvageListEl.replaceChildren(...rows);
}

stationSubtabsEl.addEventListener('click', (event) => {
  const target = event.target as HTMLElement | null;
  const button = target?.closest<HTMLButtonElement>('.station-subtab');
  if (!button) return;
  stationSubTab = button.dataset.stationSub === 'salvage' ? 'salvage' : 'recipes';
  if (stationMode !== null) setDrawerTab(stationMode);
});

function recipeStationForTab(tab: DrawerTab): RecipeStation | null {
  return tab === 'slayer' || tab === 'hero' || tab === 'bounty' || tab === 'backpack' || tab === 'worn' || tab === 'skills' || tab === 'quests' || tab === 'bank'
    ? null
    : tab;
}

const USABLE_ITEMS = new Set<string>([
  'bones', 'speedPotion', 'strengthPotion', 'hideArmor', 'arrows', 'coins', 'fishingRod', 'fishingNet',
  'vitalityPotion', 'ironskinPotion', 'regenerationDraught', 'aetherSurgePotion', 'stoneskinElixir', 'lichLeechElixir',
  'nanoRepairGel', 'berryPie', 'herbFishStew', 'spicedHuntersRoast',
]);
const DRINK_ITEMS = new Set<string>([
  'speedPotion', 'strengthPotion', 'vitalityPotion', 'ironskinPotion', 'regenerationDraught',
  'aetherSurgePotion', 'stoneskinElixir', 'lichLeechElixir', 'nanoRepairGel',
]);
const EAT_ITEMS = new Set<string>(['berryPie', 'herbFishStew', 'spicedHuntersRoast']);
let actionItemKey: InventoryKey | null = null;

function hideBackpackActions(): void {
  actionItemKey = null;
  backpackActionsEl.hidden = true;
}

function backpackActionLabel(key: InventoryKey): string | null {
  if (isEquippableKey(key)) return 'Equip';
  if (key === 'fishingRod' || key === 'fishingNet') return 'Fish';
  if (isToolKey(key)) return 'Inspect';
  if (key === 'bones') return 'Bury';
  if (DRINK_ITEMS.has(key)) return 'Drink';
  if (EAT_ITEMS.has(key) || (FOOD_HEAL as Record<string, number>)[key]) return 'Eat';
  if (key === 'hideArmor' || key === 'arrows' || key === 'coins') return 'Inspect';
  return null;
}

function backdropBadge(key: InventoryKey, count: number): string {
  return `${itemSummaryStat(key)} · ${count} in pack`;
}

/** Anchors the vertical context menu directly to the left of the Backpack, beside the clicked slot. */
function positionBackpackActions(anchor?: HTMLElement | null): void {
  const menuW = 176;
  const gap = 9;
  const panelRect = craftDrawer.getBoundingClientRect();
  const anchorRect = anchor?.getBoundingClientRect();
  const menuH = backpackActionsEl.offsetHeight || 232;
  let left = panelRect.left - menuW - gap;
  // Small screens: keep the menu fully inside the viewport instead of clipping off-screen.
  left = Math.max(8, Math.min(window.innerWidth - menuW - 8, left));
  let top = anchorRect ? anchorRect.top - 8 : panelRect.top + 52;
  top = Math.max(8, Math.min(window.innerHeight - menuH - 8, top));
  backpackActionsEl.style.width = `${menuW}px`;
  backpackActionsEl.style.left = `${Math.round(left)}px`;
  backpackActionsEl.style.top = `${Math.round(top)}px`;
}

function openBackpackActions(key: InventoryKey, count: number, anchor?: HTMLElement | null): void {
  actionItemKey = key;
  const label = itemLabel(key);
  backpackActionsIcon.innerHTML = itemIconSvg(key);
  backpackActionsName.textContent = label;
  backpackActionsMeta.textContent = backdropBadge(key, count);
  const actionLabel = backpackActionLabel(key);
  backpackActionUse.hidden = actionLabel === null;
  backpackActionUse.textContent = actionLabel ?? 'Use';
  backpackActionDrop1.textContent = count > 1 ? 'Drop 1' : 'Drop';
  backpackActionDropAll.hidden = count <= 1;
  backpackActionsEl.classList.remove('open-left');
  backpackActionsEl.hidden = false;
  positionBackpackActions(anchor);
}

function syncBackpackActions(view: ProgressView): void {
  if (backpackActionsEl.hidden || !actionItemKey) return;
  const count = view.inventory[actionItemKey] ?? 0;
  if (count <= 0) {
    hideBackpackActions();
    return;
  }
  backpackActionsMeta.textContent = backdropBadge(actionItemKey, count);
  backpackActionDrop1.textContent = count > 1 ? 'Drop 1' : 'Drop';
  backpackActionDropAll.hidden = count <= 1;
}

backpackActionUse.addEventListener('click', () => {
  const key = actionItemKey;
  hideBackpackActions();
  if (key) appState.game.useItem(key);
});
backpackActionDrop1.addEventListener('click', () => {
  const key = actionItemKey;
  hideBackpackActions();
  if (key) appState.game.dropItem(key, 1);
});
backpackActionDropAll.addEventListener('click', () => {
  const key = actionItemKey;
  if (!key) return;
  const count = appState.currentProgress?.inventory[key] ?? 1;
  hideBackpackActions();
  appState.game.dropItem(key, count);
});
backpackActionExamine.addEventListener('click', () => {
  const key = actionItemKey;
  if (!key) return;
  hideBackpackActions();
  showRpgItemTooltip(backpackGridEl, key, appState.currentProgress?.inventory[key] ?? 1, 'Examine', 3400);
});
backpackActionCancel.addEventListener('click', hideBackpackActions);

document.addEventListener('pointerdown', (event) => {
  if (backpackActionsEl.hidden) return;
  const target = event.target as HTMLElement | null;
  if (!target || backpackActionsEl.contains(target) || target.closest('.backpack-slot')) return;
  hideBackpackActions();
});
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && !backpackActionsEl.hidden) hideBackpackActions();
});
window.addEventListener('resize', () => {
  if (!backpackActionsEl.hidden) positionBackpackActions();
});

function renderBackpack(view: ProgressView): void {
  const used = backpackUsed(view.inventory);
  backpackCountEl.textContent = `${used} / ${BACKPACK_SLOTS}`;
  backpackCountEl.classList.toggle('full', used >= BACKPACK_SLOTS);
  const chips: string[] = [];
  for (const def of BUFF_ICONS) {
    const secs = view.buffs[def.key] ?? 0;
    if (secs > 0) chips.push(`${def.label} ${Math.ceil(secs)}s`);
  }
  if (view.inventory.hideArmor > 0) chips.push('Hide Armor');
  if (view.inventory.arrows > 0) chips.push(`Arrows ×${view.inventory.arrows}`);
  buffChipsEl.replaceChildren(
    ...chips.map((text) => {
      const chip = document.createElement('span');
      chip.className = 'buff-chip';
      chip.textContent = text;
      return chip;
    }),
  );
  const nodes: HTMLElement[] = [];
  const stacks = INVENTORY_ITEMS.filter((item) => view.inventory[item.key] > 0);
  const filled = stacks.slice(0, BACKPACK_SLOTS);
  for (const item of filled) {
    const count = view.inventory[item.key];
    const cell = document.createElement('button');
    cell.type = 'button';
    const equippable = isEquippableKey(item.key);
    const tool = isToolKey(item.key);
    const usable = USABLE_ITEMS.has(item.key);
    const actionable = equippable || usable || tool;
    cell.className = 'backpack-slot filled' + (equippable ? ' equippable' : '') + (tool ? ' tool' : '');
    cell.dataset.item = item.key;
    let detail = ITEM_TIPS[item.key] ?? '';
    if (!detail) {
      const groupNote: Record<string, string> = {
        logs: 'Log for Campfires and Fletching',
        ores: 'Ore for the Smelting Furnace',
        smithing: 'Smithing material',
        food: 'Food — eat from the ration button',
        craft: 'Crafting material',
        gear: 'Equipment',
        potions: 'Potion',
        coins: 'Gold Coins',
      };
      detail = groupNote[item.group] ?? 'Item';
    }
    let actionHint = 'Tap for Use and Drop options';
    if (equippable && EQUIP_DEFS[item.key]) {
      const def = EQUIP_DEFS[item.key]!;
      detail = `${def.label} · ${gearStatText(def)}`;
      actionHint = 'Tap to equip';
    } else if (item.key === 'fishingRod' || item.key === 'fishingNet') {
      detail = `${item.label} · fish anywhere beside water or a wooden dock`;
      actionHint = 'Tap to fish';
    } else if (tool) {
      detail = `${item.label} · tool for gathering`;
      actionHint = 'Tap to inspect';
    } else if (usable) {
      actionHint = item.key === 'bones' ? 'Tap to bury' : DRINK_ITEMS.has(item.key) ? 'Tap to drink' : EAT_ITEMS.has(item.key) ? 'Tap to eat' : 'Tap to use';
    }
    const tip = `${item.label} ×${count} — ${detail} · ${actionHint}`;
    cell.setAttribute('aria-label', tip);
    const icon = makeItemIcon(item.key, 'slot-icon');
    const value = document.createElement('b');
    value.className = 'slot-count';
    value.textContent = String(count);
    cell.append(icon, value);
    const rpgHint = actionHint.replace(/^Tap to /, '').replace(/^Tap for .*/, 'Use / Drop');
    bindRpgItemTip(cell, item.key, count, rpgHint);
    cell.removeAttribute('title');
    cell.setAttribute('aria-haspopup', 'menu');
    // Desktop drag-and-drop: drag a backpack stack onto any hotbar slot (1-8).
    cell.draggable = true;
    cell.addEventListener('dragstart', (event) => {
      const dt = event.dataTransfer;
      if (!dt) return;
      dt.setData('application/x-wayward-item', item.key);
      dt.setData('text/plain', item.key);
      dt.effectAllowed = 'copy';
      try {
        dt.setDragImage(cell, 24, 24);
      } catch {
        // Some browsers reject custom drag images; the default ghost is fine.
      }
      cell.classList.add('dragging');
      body.classList.add('hotbar-dragging');
    });
    cell.addEventListener('dragend', () => {
      cell.classList.remove('dragging');
      body.classList.remove('hotbar-dragging');
    });
    cell.addEventListener('click', () => {
      hideItemTooltip();
      // Clicking/tapping the Fishing Rod or Net in the Backpack casts immediately.
      if (item.key === 'fishingRod' || item.key === 'fishingNet') {
        appState.game.useItem(item.key);
        return;
      }
      openBackpackActions(item.key, count, cell);
    });
    void actionable;
    nodes.push(cell);
  }
  for (let index = filled.length; index < BACKPACK_SLOTS; index++) {
    const cell = document.createElement('button');
    cell.type = 'button';
    cell.className = 'backpack-slot empty';
    cell.disabled = true;
    cell.setAttribute('aria-label', 'Empty backpack slot');
    cell.textContent = '';
    nodes.push(cell);
  }
  backpackGridEl.replaceChildren(...nodes);
  syncBackpackActions(view);
}

function actionLabelForSlot(slot: WornSlot): string {
  if (slot === 'offhand') return 'Shield guards and parries';
  if (slot === 'mainhand') return 'Weapon in hand';
  return `${EQUIP_SLOT_LABELS[slot]} slot`;
}

function wornSlotSvg(slot: WornSlot): string {
  const wrap = (inner: string): string =>
    `<svg class="worn-slot-svg" viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${inner}</svg>`;
  if (slot === 'head') {
    return wrap('<path d="M6 25v-9a10 10 0 0 1 20 0v9h-4.5v-5.5a5.5 5.5 0 0 0-11 0V25H6Z"/><path d="M12.5 15.5h7M16 8v5"/>');
  }
  if (slot === 'cape') {
    return wrap('<path d="M11 5h10l6 21-7.5-3.2L16 27l-3.5-4.2L5 26 11 5Z"/><path d="M11 9.5 16 12l5-2.5"/>');
  }
  if (slot === 'mainhand') {
    return wrap('<path d="m22.5 4.5 5 5-13.5 13.5-4.5-1-1-4.5L22.5 4.5Z"/><path d="m6.5 19.5 6 6M5 27l3.5-3.5M23 4l5 5"/>');
  }
  if (slot === 'offhand') {
    return wrap('<path d="M16 4 6.5 8v8c0 6 4 10 9.5 12 5.5-2 9.5-6 9.5-12V8L16 4Z"/><path d="M16 8v16M10.5 13.5h11"/>');
  }
  if (slot === 'legs') {
    return wrap('<path d="M9 5h14v9l-2 13h-5l-1.2-9.5L13 27h-5L9 14V5Z"/><path d="M9 9h14M14.8 14h2.4"/>');
  }
  return wrap('<path d="M10 5.5 5.5 9l2 6.5 2.5-1V26h12V14.5l2.5 1 2-6.5L22 5.5l-2.5 2.5h-7L10 5.5Z"/><path d="M16 8v18M12 17h8"/>');
}

function wornStatIconSvg(kind: 'attack' | 'defense' | 'ranged'): string {
  const wrap = (inner: string): string =>
    `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${inner}</svg>`;
  if (kind === 'attack') return wrap('<path d="m17 4 3 3-9.5 9.5-3-3L17 4Z"/><path d="m5 15 4 4M4 20l3-3"/>');
  if (kind === 'defense') return wrap('<path d="M12 3 5 6v5c0 4.4 2.9 7.6 7 9 4.1-1.4 7-4.6 7-9V6l-7-3Z"/>');
  return wrap('<path d="M4 12c4-5.5 12-6 17.5-2L21 5v14l-3.5-3.5C12 20 5.5 18.5 4 12Z"/><path d="M7 12h10"/>');
}

function renderWorn(view: ProgressView): void {
  const stats = gearStats(view.worn);
  const statDefs: Array<{ kind: 'attack' | 'defense' | 'ranged'; label: string; value: number }> = [
    { kind: 'attack', label: 'Attack', value: stats.attack },
    { kind: 'defense', label: 'Defense', value: stats.defense },
    { kind: 'ranged', label: 'Ranged', value: stats.ranged },
  ];
  wornStatsEl.replaceChildren(
    ...statDefs.map((stat) => {
      const chip = document.createElement('div');
      chip.className = `worn-stat worn-stat-${stat.kind}`;
      const icon = document.createElement('span');
      icon.className = 'worn-stat-icon';
      icon.innerHTML = wornStatIconSvg(stat.kind);
      const label = document.createElement('span');
      label.className = 'worn-stat-label';
      label.textContent = stat.label;
      const value = document.createElement('strong');
      value.className = 'worn-stat-value';
      value.textContent = stat.value > 0 ? `+${stat.value}` : String(stat.value);
      chip.append(icon, label, value);
      return chip;
    }),
  );
  wornStatsEl.removeAttribute('title');
  const setBonus = armorSetBonus(view.worn);
  if (setBonus) {
    const setChip = document.createElement('div');
    setChip.className = 'worn-stat worn-stat-set';
    setChip.dataset.setBonus = setBonus.id;
    setChip.style.marginTop = '6px';
    setChip.style.padding = '4px 8px';
    setChip.style.borderRadius = '6px';
    setChip.style.background = 'rgba(244, 197, 106, 0.14)';
    setChip.style.border = '1px solid rgba(244, 197, 106, 0.45)';
    setChip.style.color = '#ffe3a3';
    setChip.style.fontSize = '12px';
    setChip.innerHTML = `<strong>${setBonus.label}</strong> · ${setBonus.detail}`;
    wornStatsEl.appendChild(setChip);
  }

  const cards = EQUIP_SLOT_ORDER.map((slot) => {
    const key = view.worn[slot];
    const def = key ? EQUIP_DEFS[key] : undefined;
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'worn-slot ' + (def && key ? 'filled' : 'empty');
    card.dataset.slot = slot;
    const label = EQUIP_SLOT_LABELS[slot];
    card.setAttribute('aria-label', def ? `${label}: ${def.label}. Tap to unequip` : `${label}: empty slot`);
    const icon = document.createElement('span');
    icon.className = 'worn-icon';
    if (key && def) {
      const wrap = makeItemIcon(key, 'worn-item-icon');
      icon.appendChild(wrap);
      icon.classList.add('filled-icon');
    } else {
      icon.classList.add('empty-icon');
      icon.innerHTML = wornSlotSvg(slot);
    }
    const slotLabel = document.createElement('span');
    slotLabel.className = 'worn-slot-label';
    slotLabel.textContent = label.replace('Main-Hand Weapon', 'Weapon').replace('Off-Hand Shield', 'Shield');
    const info = document.createElement('div');
    info.className = 'worn-info';
    const name = document.createElement('strong');
    name.className = 'worn-name';
    name.textContent = def ? def.label : 'Empty';
    const meta = document.createElement('span');
    meta.className = 'worn-meta';
    meta.textContent = def ? gearStatText(def) : `No ${label.toLowerCase()}`;
    info.append(name, meta);
    if (key) bindItemTip(card, def ? `${def.label} · ${gearStatText(def)} · ${actionLabelForSlot(slot)}` : itemDef(key).label);
    if (def) {
      card.addEventListener('click', () => {
        appState.game.unequipSlot(slot);
      });
    } else {
      card.tabIndex = -1;
    }
    card.append(slotLabel, icon, info);
    return card;
  });
  wornGridEl.replaceChildren(...cards);
}

function renderShop(view: ProgressView, shop: ShopId): void {
  shopGoldEl.textContent = `${view.inventory.coins} GP carried`;
  shopDescEl.textContent = SHOP_COPY[shop].description;
  const buyRows = SHOP_DEFS[shop].map((entry) => {
    const row = document.createElement('div');
    row.className = 'shop-row';
    row.dataset.item = entry.key;
    const icon = makeItemIcon(entry.key, 'shop-icon');
    const name = document.createElement('span');
    name.className = 'shop-item-name';
    name.textContent = `${itemLabel(entry.key)}${entry.amount > 1 ? ` ×${entry.amount}` : ''}`;
    const price = document.createElement('span');
    price.className = 'shop-price';
    price.textContent = `${entry.price} GP`;
    const cape = shop === 'mastery' ? MASTERY_CAPE_BY_KEY[entry.key] : undefined;
    const locked = cape ? view.skills[cape.skill].level < MASTERY_CAPE_LEVEL : false;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn btn-small shop-buy-btn';
    btn.dataset.action = 'buy';
    btn.textContent = locked ? 'Lv 50' : 'Buy';
    btn.disabled = locked || view.inventory.coins < entry.price;
    btn.addEventListener('click', () => appState.game.shopAction('buy', shop, entry.key, 1));
    const statNote = EQUIP_DEFS[entry.key] ? gearStatText(EQUIP_DEFS[entry.key]!) : ITEM_TIPS[entry.key] ?? '';
    const tip = `${itemLabel(entry.key)}${entry.amount > 1 ? ` ×${entry.amount}` : ''} — ${entry.price} GP${statNote ? ` · ${statNote}` : ''}${cape ? ` · Requires ${SKILL_LABELS[cape.skill]} Lv 50 · ${cape.perk}` : ''}`;
    row.removeAttribute('title');
    bindRpgItemTip(row, entry.key, entry.amount, `${itemActionHint(entry.key)} · Buy`);
    row.append(icon, name, price, btn);
    return row;
  });
  shopBuyListEl.replaceChildren(...buyRows);

  const sellItems = INVENTORY_ITEMS.filter((item) => item.key !== 'coins' && view.inventory[item.key] > 0);
  if (sellItems.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'bank-empty';
    empty.textContent = 'Nothing in your backpack to sell';
    shopSellListEl.replaceChildren(empty);
  } else {
    const sellRows = sellItems.map((item) => {
      const count = view.inventory[item.key];
      const row = document.createElement('div');
      row.className = 'shop-row';
      row.dataset.item = item.key;
      const icon = makeItemIcon(item.key, 'shop-icon');
      const name = document.createElement('span');
      name.className = 'shop-item-name';
      name.textContent = `${item.short} ×${count}`;
      const price = document.createElement('span');
      price.className = 'shop-price';
      price.textContent = `${sellPrice(item.key)} GP`;
      const one = document.createElement('button');
      one.type = 'button';
      one.className = 'btn btn-small shop-sell-btn';
      one.dataset.action = 'sell';
      one.textContent = 'Sell 1';
      one.addEventListener('click', () => appState.game.shopAction('sell', shop, item.key, 1));
      const all = document.createElement('button');
      all.type = 'button';
      all.className = 'btn btn-small shop-sell-btn';
      all.dataset.action = 'sell-all';
      all.textContent = 'All';
      all.addEventListener('click', () => appState.game.shopAction('sell', shop, item.key, count));
      row.removeAttribute('title');
      bindRpgItemTip(row, item.key, count, `${itemActionHint(item.key)} · Sell`);
      row.append(icon, name, price, one, all);
      return row;
    });
    shopSellListEl.replaceChildren(...sellRows);
  }
}

let bankQuantity: 1 | 5 | 10 | 'all' = 1;
let bankQuery = '';
const BANK_VAULT_SLOTS = 48; // 8 columns x 6 rows
const BANK_PACK_SLOTS = 28; // 4 columns x 7 rows

type BankPaneId = 'vault' | 'pack';
interface BankStackEntry {
  id: number;
  key: InventoryKey;
  count: number;
}
const BANK_ITEM_BY_KEY = new Map<InventoryKey, (typeof INVENTORY_ITEMS)[number]>(
  INVENTORY_ITEMS.map((item) => [item.key, item]),
);
const bankEntries: Record<BankPaneId, BankStackEntry[]> = { vault: [], pack: [] };
let bankNextEntryId = 1;
let suppressBankClickUntil = 0;
let bankContextMenuEl: HTMLDivElement | null = null;
let bankDragGhostEl: HTMLDivElement | null = null;

function bankAmount(count: number): number {
  return bankQuantity === 'all' ? count : Math.min(bankQuantity, count);
}

/** Reconciles UI-only stack order/splits with flat account counts after any update. */
function reconcileBankEntries(pane: BankPaneId, counts: ProgressView['inventory']): void {
  const entries = bankEntries[pane];
  const actual = new Map<InventoryKey, number>();
  for (const item of INVENTORY_ITEMS) {
    const count = counts[item.key] ?? 0;
    if (count > 0) actual.set(item.key, count);
  }
  for (const entry of entries) {
    if (!actual.has(entry.key)) entry.count = 0;
  }
  let write = 0;
  for (const entry of entries) {
    if (entry.count > 0) entries[write++] = entry;
  }
  entries.length = write;
  for (const item of INVENTORY_ITEMS) {
    if (!actual.has(item.key)) continue;
    const key = item.key;
    const total = actual.get(key) ?? 0;
    let assigned = 0;
    for (const entry of entries) if (entry.key === key) assigned += entry.count;
    if (assigned < total) {
      const existing = [...entries].reverse().find((entry) => entry.key === key);
      if (existing) existing.count += total - assigned;
      else entries.push({ id: bankNextEntryId++, key, count: total - assigned });
    } else if (assigned > total) {
      let excess = assigned - total;
      for (let i = entries.length - 1; i >= 0 && excess > 0; i--) {
        if (entries[i].key !== key) continue;
        const cut = Math.min(excess, entries[i].count);
        entries[i].count -= cut;
        excess -= cut;
      }
    }
  }
  write = 0;
  for (const entry of entries) {
    if (entry.count > 0) entries[write++] = entry;
  }
  entries.length = write;
}

function addBankEntry(pane: BankPaneId, key: InventoryKey, amount: number): void {
  if (amount <= 0) return;
  const entries = bankEntries[pane];
  for (let i = entries.length - 1; i >= 0; i--) {
    if (entries[i].key === key) {
      entries[i].count += amount;
      return;
    }
  }
  entries.push({ id: bankNextEntryId++, key, count: amount });
}

/** Applies a quantity action to one visual stack, then lets the game move the items. */
function applyBankStackAction(
  pane: BankPaneId,
  entryId: number,
  direction: 'deposit' | 'withdraw',
  amount: number,
): void {
  const entries = bankEntries[pane];
  const index = entries.findIndex((entry) => entry.id === entryId);
  if (index < 0) return;
  const entry = entries[index];
  const move = Math.min(entry.count, Math.max(1, Math.floor(Number(amount) || 0)));
  if (!Number.isFinite(move) || move <= 0) return;
  const key = entry.key;
  const destPane: BankPaneId = pane === 'vault' ? 'pack' : 'vault';
  entry.count -= move;
  if (entry.count <= 0) entries.splice(index, 1);
  addBankEntry(destPane, key, move);
  suppressBankClickUntil = performance.now() + 260;
  closeBankContextMenu();
  appState.game.bankAction(direction, key, move);
  const view = appState.currentProgress;
  if (view) {
    reconcileBankEntries('vault', view.bank);
    reconcileBankEntries('pack', view.inventory);
    renderBank(view);
  }
}

/** Splits one visual stack in place without changing stored item totals. */
function splitBankStack(pane: BankPaneId, entryId: number): void {
  const entries = bankEntries[pane];
  const capacity = pane === 'vault' ? BANK_VAULT_SLOTS : BANK_PACK_SLOTS;
  if (entries.length >= capacity) return;
  const index = entries.findIndex((entry) => entry.id === entryId);
  if (index < 0) return;
  const entry = entries[index];
  if (entry.count < 2) return;
  const first = Math.ceil(entry.count / 2);
  entry.count = first;
  entries.splice(index + 1, 0, { id: bankNextEntryId++, key: entry.key, count: entry.count - first });
  const view = appState.currentProgress;
  if (view) renderBank(view);
}

function ensureBankContextMenu(): HTMLDivElement {
  if (!bankContextMenuEl) {
    const menu = document.createElement('div');
    menu.className = 'bank-context-menu';
    menu.setAttribute('role', 'menu');
    menu.hidden = true;
    menu.addEventListener('pointerdown', (event) => event.stopPropagation());
    menu.addEventListener('contextmenu', (event) => event.preventDefault());
    document.body.append(menu);
    bankContextMenuEl = menu;
  }
  return bankContextMenuEl;
}

function closeBankContextMenu(): void {
  if (!bankContextMenuEl || bankContextMenuEl.hidden) return;
  bankContextMenuEl.hidden = true;
  bankContextMenuEl.replaceChildren();
}

function openBankContextMenu(x: number, y: number, pane: BankPaneId, entryId: number): void {
  const entry = bankEntries[pane].find((candidate) => candidate.id === entryId);
  if (!entry) return;
  const item = BANK_ITEM_BY_KEY.get(entry.key);
  if (!item) return;
  closeBankContextMenu();
  const menu = ensureBankContextMenu();
  const direction: 'deposit' | 'withdraw' = pane === 'vault' ? 'withdraw' : 'deposit';
  const labelPrefix = direction === 'withdraw' ? 'Withdraw' : 'Deposit';
  const head = document.createElement('div');
  head.className = 'bank-ctx-head';
  head.append(makeItemIcon(item.key, 'bank-ctx-icon'));
  const headCopy = document.createElement('span');
  const strong = document.createElement('strong');
  strong.textContent = item.label;
  const sub = document.createElement('small');
  sub.textContent = `${entry.count} in stack · ${pane === 'vault' ? 'Bank' : 'Backpack'}`;
  headCopy.append(strong, sub);
  head.append(headCopy);
  menu.append(head);
  const addButton = (label: string, run: () => void): HTMLButtonElement => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'bank-ctx-btn';
    btn.setAttribute('role', 'menuitem');
    btn.textContent = label;
    btn.addEventListener('click', (event) => {
      event.stopPropagation();
      run();
    });
    menu.append(btn);
    return btn;
  };
  for (const step of [1, 5, 10]) {
    addButton(`${labelPrefix} ${step}`, () => applyBankStackAction(pane, entryId, direction, Math.min(step, entry.count)));
  }
  const xButton = addButton(`${labelPrefix} X…`, () => {
    form.hidden = false;
    input.focus();
    input.select();
  });
  void xButton;
  const form = document.createElement('form');
  form.className = 'bank-ctx-x';
  form.hidden = true;
  form.addEventListener('pointerdown', (event) => event.stopPropagation());
  form.addEventListener('click', (event) => event.stopPropagation());
  const input = document.createElement('input');
  input.type = 'number';
  input.min = '1';
  input.max = String(entry.count);
  input.step = '1';
  input.inputMode = 'numeric';
  input.value = String(entry.count);
  input.setAttribute('aria-label', `${labelPrefix} custom amount`);
  const ok = document.createElement('button');
  ok.type = 'submit';
  ok.className = 'bank-ctx-ok';
  ok.textContent = 'OK';
  form.append(input, ok);
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const amount = Math.floor(Number(input.value) || 0);
    if (amount > 0) applyBankStackAction(pane, entryId, direction, amount);
  });
  menu.append(form);
  addButton(`${labelPrefix} All`, () => applyBankStackAction(pane, entryId, direction, entry.count));
  if (entry.count >= 2) {
    const split = addButton('Split Stack', () => {
      splitBankStack(pane, entryId);
      closeBankContextMenu();
    });
    split.classList.add('bank-ctx-split');
  }
  menu.hidden = false;
  menu.style.left = '0px';
  menu.style.top = '0px';
  const rect = menu.getBoundingClientRect();
  const left = Math.max(8, Math.min(x + 4, window.innerWidth - rect.width - 8));
  const top = Math.max(8, Math.min(y, window.innerHeight - rect.height - 8));
  menu.style.left = `${left}px`;
  menu.style.top = `${top}px`;
}

interface BankSlotPoint {
  el: HTMLButtonElement;
  pane: BankPaneId;
  entryId: number | null;
  slotIndex: number;
}

function bankSlotAtPoint(x: number, y: number): BankSlotPoint | null {
  const node = document.elementFromPoint(x, y);
  if (!(node instanceof Element)) return null;
  const el = node.closest('.bank-slot') as HTMLButtonElement | null;
  if (!el) return null;
  const pane: BankPaneId | null = el.closest('.bank-pane-vault')
    ? 'vault'
    : el.closest('.bank-pane-pack')
      ? 'pack'
      : null;
  if (!pane) return null;
  const entryId = el.dataset.entryId ? Number(el.dataset.entryId) : null;
  const slotIndex = Number(el.dataset.slotIndex ?? '0');
  return { el, pane, entryId, slotIndex };
}

function removeBankDragGhost(): void {
  bankDragGhostEl?.remove();
  bankDragGhostEl = null;
}

function moveBankDragGhost(x: number, y: number): void {
  if (!bankDragGhostEl) return;
  bankDragGhostEl.style.left = `${x + 10}px`;
  bankDragGhostEl.style.top = `${y + 10}px`;
}

function showBankDragGhost(slot: HTMLButtonElement, x: number, y: number): void {
  removeBankDragGhost();
  const ghost = document.createElement('div');
  ghost.className = 'bank-drag-ghost';
  ghost.setAttribute('aria-hidden', 'true');
  const key = slot.dataset.item;
  if (key) ghost.append(makeItemIcon(key, 'slot-icon'));
  const countText = slot.querySelector('.slot-count')?.textContent;
  if (countText) {
    const badge = document.createElement('b');
    badge.className = 'slot-count';
    badge.textContent = countText;
    ghost.append(badge);
  }
  document.body.append(ghost);
  bankDragGhostEl = ghost;
  moveBankDragGhost(x, y);
}

function performBankDrop(sourcePane: BankPaneId, sourceEntryId: number, target: BankSlotPoint): void {
  const source = bankEntries[sourcePane].find((entry) => entry.id === sourceEntryId);
  if (!source) return;
  if (target.pane !== sourcePane) {
    const direction: 'deposit' | 'withdraw' = sourcePane === 'pack' ? 'deposit' : 'withdraw';
    applyBankStackAction(sourcePane, sourceEntryId, direction, source.count);
    return;
  }
  const entries = bankEntries[sourcePane];
  const sourceIndex = entries.findIndex((entry) => entry.id === sourceEntryId);
  if (sourceIndex < 0) return;
  if (target.entryId !== null) {
    if (target.entryId === sourceEntryId) return;
    const targetIndex = entries.findIndex((entry) => entry.id === target.entryId);
    if (targetIndex < 0) return;
    if (entries[sourceIndex].key === entries[targetIndex].key) {
      entries[targetIndex].count += entries[sourceIndex].count;
      entries.splice(sourceIndex, 1);
    } else {
      const swap = entries[sourceIndex];
      entries[sourceIndex] = entries[targetIndex];
      entries[targetIndex] = swap;
    }
  } else {
    if (bankQuery.trim()) return;
    const [moved] = entries.splice(sourceIndex, 1);
    const to = Math.max(0, Math.min(target.slotIndex, entries.length));
    entries.splice(to, 0, moved);
  }
  const view = appState.currentProgress;
  if (view) renderBank(view);
}

function bindBankSlotPointer(slot: HTMLButtonElement, pane: BankPaneId, entryId: number): void {
  slot.addEventListener('pointerdown', (event) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    const pointerId = event.pointerId;
    const startX = event.clientX;
    const startY = event.clientY;
    let dragging = false;
    let longPressFired = false;
    let timer = 0;
    let highlighted: HTMLButtonElement | null = null;
    const cleanup = (): void => {
      window.clearTimeout(timer);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
      slot.classList.remove('dragging');
      highlighted?.classList.remove('drag-over');
      highlighted = null;
      removeBankDragGhost();
    };
    const onMove = (ev: PointerEvent): void => {
      if (ev.pointerId !== pointerId || longPressFired) return;
      const distance = Math.hypot(ev.clientX - startX, ev.clientY - startY);
      if (!dragging) {
        if (distance < 7) return;
        window.clearTimeout(timer);
        dragging = true;
        suppressBankClickUntil = performance.now() + 500;
        closeBankContextMenu();
        hideItemTooltip();
        slot.classList.add('dragging');
        showBankDragGhost(slot, ev.clientX, ev.clientY);
      }
      ev.preventDefault();
      moveBankDragGhost(ev.clientX, ev.clientY);
      const target = bankSlotAtPoint(ev.clientX, ev.clientY);
      if (highlighted && highlighted !== target?.el) {
        highlighted.classList.remove('drag-over');
        highlighted = null;
      }
      if (target && target.el !== slot) {
        target.el.classList.add('drag-over');
        highlighted = target.el;
      }
    };
    const onUp = (ev: PointerEvent): void => {
      if (ev.pointerId !== pointerId) return;
      if (dragging) {
        const target = bankSlotAtPoint(ev.clientX, ev.clientY);
        cleanup();
        if (target && !(target.pane === pane && target.entryId === entryId)) {
          performBankDrop(pane, entryId, target);
        }
        suppressBankClickUntil = performance.now() + 400;
      } else {
        cleanup();
      }
    };
    const onCancel = (ev: PointerEvent): void => {
      if (ev.pointerId !== pointerId) return;
      cleanup();
    };
    window.addEventListener('pointermove', onMove, { passive: false });
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onCancel);
    if (event.pointerType !== 'mouse') {
      timer = window.setTimeout(() => {
        if (dragging) return;
        longPressFired = true;
        suppressBankClickUntil = performance.now() + 800;
        openBankContextMenu(startX, startY, pane, entryId);
        cleanup();
      }, 500);
    }
  });
  slot.addEventListener('contextmenu', (event) => {
    event.preventDefault();
    suppressBankClickUntil = performance.now() + 350;
    openBankContextMenu(event.clientX, event.clientY, pane, entryId);
  });
}

function makeBankSlot(
  entry: BankStackEntry | null,
  pane: BankPaneId,
  slotIndex: number,
  action: 'deposit' | 'withdraw',
  splitKeys: Set<InventoryKey>,
): HTMLButtonElement {
  const slot = document.createElement('button');
  slot.type = 'button';
  slot.dataset.pane = pane;
  slot.dataset.slotIndex = String(slotIndex);
  if (!entry) {
    slot.className = 'bank-slot empty';
    slot.tabIndex = -1;
    slot.setAttribute('aria-disabled', 'true');
    slot.setAttribute('aria-label', 'Empty bank slot');
    return slot;
  }
  const item = BANK_ITEM_BY_KEY.get(entry.key);
  if (!item) {
    slot.className = 'bank-slot empty';
    slot.tabIndex = -1;
    return slot;
  }
  slot.className = `bank-slot filled${splitKeys.has(entry.key) ? ' split-stack' : ''}`;
  slot.dataset.item = item.key;
  slot.dataset.entryId = String(entry.id);
  slot.setAttribute(
    'aria-label',
    `${item.label} ×${entry.count} — drag to move, click to ${action === 'withdraw' ? 'withdraw' : 'deposit'}, right-click for options`,
  );
  const icon = makeItemIcon(item.key, 'slot-icon');
  const badge = document.createElement('b');
  badge.className = 'slot-count';
  badge.textContent = entry.count > 999 ? '999+' : String(entry.count);
  slot.append(icon, badge);
  bindRpgItemTip(slot, item.key, entry.count, action === 'withdraw' ? 'Withdraw' : 'Deposit', false);
  slot.addEventListener('click', () => {
    if (performance.now() < suppressBankClickUntil) return;
    const amount = bankAmount(entry.count);
    if (amount > 0) applyBankStackAction(pane, entry.id, action, amount);
  });
  bindBankSlotPointer(slot, pane, entry.id);
  return slot;
}

function fillBankGrid(
  container: HTMLElement,
  entries: BankStackEntry[],
  pane: BankPaneId,
  totalSlots: number,
  action: 'deposit' | 'withdraw',
  query = '',
): number {
  const q = query.trim().toLowerCase();
  const matches = entries.filter((entry) => {
    if (!q) return true;
    const item = BANK_ITEM_BY_KEY.get(entry.key);
    return Boolean(
      item &&
        (item.label.toLowerCase().includes(q) || item.short.toLowerCase().includes(q) || item.key.toLowerCase().includes(q)),
    );
  });
  const splitKeys = new Set<InventoryKey>();
  const seen = new Set<InventoryKey>();
  for (const entry of entries) {
    if (seen.has(entry.key)) splitKeys.add(entry.key);
    seen.add(entry.key);
  }
  const nodes: HTMLButtonElement[] = [];
  for (let i = 0; i < totalSlots; i++) {
    nodes.push(makeBankSlot(matches[i] ?? null, pane, i, action, splitKeys));
  }
  container.replaceChildren(...nodes);
  return matches.length;
}

function renderBank(view: ProgressView): void {
  reconcileBankEntries('vault', view.bank);
  reconcileBankEntries('pack', view.inventory);
  const station = STATION_BY_ID.get('bank');
  const near = appState.game.nearBank;
  bankGoldEl.textContent = `${view.inventory.coins} GP carried · ${view.bank.coins} GP banked`;
  bankDescEl.textContent = `${near ? 'Bank vault open.' : 'Stand next to a Bank Chest to deposit or withdraw.'} ${station?.description ?? ''}`;
  if (bankSearchEl.value !== bankQuery) bankSearchEl.value = bankQuery;
  bankQtyButtons.forEach((btn) => {
    const active = btn.dataset.bankQty === String(bankQuantity);
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-pressed', String(active));
  });
  const vaultMatches = fillBankGrid(bankVaultListEl, bankEntries.vault, 'vault', BANK_VAULT_SLOTS, 'withdraw', bankQuery);
  const packMatches = fillBankGrid(bankPackListEl, bankEntries.pack, 'pack', BANK_PACK_SLOTS, 'deposit');
  bankVaultEmptyEl.hidden = vaultMatches > 0;
  bankVaultEmptyEl.textContent = bankQuery.trim() ? 'No bank items match that search.' : 'Bank vault is empty';
  bankPackEmptyEl.hidden = packMatches > 0;
  bankDepositGpBtn.disabled = view.inventory.coins <= 0;
  bankWithdrawGpBtn.disabled = view.bank.coins <= 0;
  bankDepositBackpackBtn.disabled = packMatches === 0;
}

window.addEventListener(
  'pointerdown',
  (event) => {
    if (!bankContextMenuEl || bankContextMenuEl.hidden) return;
    if (!(event.target instanceof Node) || !bankContextMenuEl.contains(event.target)) closeBankContextMenu();
  },
  true,
);
window.addEventListener('scroll', () => closeBankContextMenu(), true);
window.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') closeBankContextMenu();
});
window.addEventListener('resize', () => closeBankContextMenu());

bankQtyButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    const raw = btn.dataset.bankQty;
    bankQuantity = raw === 'all' ? 'all' : raw === '5' ? 5 : raw === '10' ? 10 : 1;
    const view = appState.currentProgress;
    if (view) renderBank(view);
  });
});
bankSearchEl.addEventListener('input', () => {
  bankQuery = bankSearchEl.value;
  const view = appState.currentProgress;
  if (view) renderBank(view);
});
bankDepositGpBtn.addEventListener('click', () => {
  const view = appState.currentProgress;
  if (view && view.inventory.coins > 0) appState.game.bankAction('deposit', 'coins', view.inventory.coins);
});
bankWithdrawGpBtn.addEventListener('click', () => {
  const view = appState.currentProgress;
  if (view && view.bank.coins > 0) appState.game.bankAction('withdraw', 'coins', view.bank.coins);
});
bankDepositBackpackBtn.addEventListener('click', () => {
  const view = appState.currentProgress;
  if (!view) return;
  for (const item of INVENTORY_ITEMS) {
    if (item.key === 'coins') continue;
    const count = view.inventory[item.key] ?? 0;
    if (count > 0) appState.game.bankAction('deposit', item.key, count);
  }
});
bankDepositWornBtn.addEventListener('click', () => {
  const view = appState.currentProgress;
  if (!view) return;
  for (const slot of EQUIP_SLOT_ORDER) {
    const key = view.worn[slot];
    if (!key) continue;
    appState.game.unequipSlot(slot);
    appState.game.bankAction('deposit', key, 1);
  }
});

let lastQuestAtGiver = false;

function renderQuests(view: ProgressView, atGiver: boolean): void {
  lastQuestAtGiver = atGiver;
  const state = view.quests;
  const station = STATION_BY_ID.get('quests');
  questDescEl.textContent = atGiver
    ? station?.description ?? ''
    : 'Story quests for Emberwood Frontier. Frontier Quests sit at the top; The Iron Lattice quests appear once the Dimensional Rift Gate opens. Tap Track to highlight the quest giver on the Mini-Map and World Map, then walk to the NPC to accept and turn in quests.';
  questGateNoteEl.textContent = `Slayer: ${state.slayerUnlocked ? 'unlocked' : 'locked'} · Rift Gate: ${state.riftUnlocked ? 'open' : 'locked'} · Titanium: ${state.titaniumUnlocked ? 'unlocked' : 'locked'}`;
  questGateNoteEl.classList.toggle('done', state.riftUnlocked);
  const rows: HTMLElement[] = [];
  const groups: Array<{ title: string; frontier: boolean }> = [
    { title: 'Frontier Quests', frontier: true },
    { title: 'The Iron Lattice', frontier: false },
  ];
  const trackedId = appState.game.trackedQuestId;
  for (const group of groups) {
    const entries = state.quests.filter((entry) => {
      const frontier = entry.def.act === 'Act I';
      if (frontier !== group.frontier) return false;
      // Robot World quests stay hidden until the Dimensional Rift Gate opens.
      if (!frontier && !state.riftUnlocked) return false;
      return true;
    });
    if (entries.length === 0) continue;
    const heading = document.createElement('div');
    heading.className = 'quest-group-heading';
    heading.textContent = group.title;
    rows.push(heading);
    for (const entry of entries) {
      const { def, progress, target, complete, claimed, accepted, available, objectives } = entry;
      const tracked = !claimed && trackedId === def.id;
      const card = document.createElement('div');
      card.className =
        'quest-card' +
        (complete ? ' complete' : '') +
        (claimed ? ' claimed' : '') +
        (accepted && !complete && !claimed ? ' active' : '') +
        (!accepted && !available && !claimed ? ' locked' : '') +
        (tracked ? ' tracked' : '');
      card.dataset.quest = def.id;
      const head = document.createElement('div');
      head.className = 'quest-head';
      const title = document.createElement('strong');
      title.textContent = def.name;
      const pill = document.createElement('span');
      pill.className = 'quest-pill';
      pill.textContent = `${progress}/${target}`;
      head.append(title, pill);
      const giver = document.createElement('span');
      giver.className = 'quest-giver';
      giver.textContent = def.giver;
      const line = document.createElement('div');
      line.className = 'quest-line';
      const objectiveLine = document.createElement('span');
      objectiveLine.className = 'quest-objectives';
      const currentObjective = objectives.find((objective) => !objective.complete) ?? objectives[objectives.length - 1];
      objectiveLine.textContent = complete ? 'Ready to turn in — talk to ' + def.giver : currentObjective ? currentObjective.def.label : def.description;
      line.append(objectiveLine);
      if (!claimed) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'quest-mini-btn quest-track-btn' + (tracked ? ' tracking' : '');
        btn.textContent = tracked ? 'Tracking' : 'Track';
        btn.setAttribute('aria-pressed', String(tracked));
        btn.removeAttribute('title');
        btn.addEventListener('click', () => {
          appState.game.toggleTrackedQuest(def.id);
          const current = appState.currentProgress;
          if (current) renderQuests(current, lastQuestAtGiver);
        });
        line.append(btn);
      }
      card.append(head, giver, line);
      rows.push(card);
    }
  }
  questListEl.replaceChildren(...rows);
}

function renderSlayer(): void {
  const state = appState.game.slayerState;
  const station = STATION_BY_ID.get('slayer');
  slayerDesc.textContent = state.unlocked
    ? station?.description ?? 'Vespera assigns rotating monster-hunting contracts for Gold Coins and bonus XP.'
    : 'Slayer Tasks unlock after completing Vault & Vanguard for Captain Roland outside the Grand Bank Hall. Vespera waits on the eastern edge of Whispering Woods near the Moss Giant clearing.';
  const task = state.task;
  const taskNumber = (state.index % SLAYER_TASKS.length) + 1;
  const pct = Math.min(100, (state.kills / Math.max(1, task.count)) * 100);
  slayerCard.replaceChildren();
  const top = document.createElement('div');
  top.className = 'slayer-head';
  const title = document.createElement('strong');
  title.className = 'slayer-title';
  title.textContent = `${task.enemyName} ×${task.count}`;
  const badge = document.createElement('span');
  badge.className = 'slayer-badge' + (state.complete ? ' done' : '');
  badge.textContent = state.complete ? 'Complete' : `Task ${taskNumber}/${SLAYER_TASKS.length}`;
  top.append(title, badge);
  const desc = document.createElement('p');
  desc.className = 'slayer-task-desc';
  desc.textContent = task.description;
  const track = document.createElement('div');
  track.className = 'slayer-track';
  const fill = document.createElement('i');
  fill.style.width = `${pct.toFixed(1)}%`;
  track.appendChild(fill);
  const meta = document.createElement('div');
  meta.className = 'slayer-meta';
  meta.textContent = `Slain ${state.kills}/${task.count} · Reward ${task.coins} GP + ${task.xp} Combat XP`;
  slayerCard.append(top, desc, track, meta);
  if (!state.unlocked) {
    slayerClaimBtn.textContent = 'Locked · complete Vault & Vanguard';
    slayerClaimBtn.disabled = true;
  } else {
    slayerClaimBtn.textContent = state.complete ? `Claim ${task.coins} GP` : `In progress · ${state.kills}/${task.count}`;
    slayerClaimBtn.disabled = !state.complete;
  }
}

export function setDrawerTab(tab: DrawerTab): void {
  closeBankContextMenu();
  // Personal tabs only unless a physical station opened this drawer.
  if (stationMode === null && !isPersonalTab(tab)) tab = 'backpack';
  const activeStation: DrawerTab | null = stationMode !== null ? tab : null;
  appState.activeDrawerTab = tab;
  const personalActive = stationMode === null ? tab : null;
  for (const btn of drawerTabButtons) {
    const on = personalActive !== null && btn.dataset.tab === personalActive;
    btn.classList.toggle('active', on);
    btn.setAttribute('aria-selected', String(on));
  }
  const station = activeStation ? recipeStationForTab(activeStation) : null;
  const robotDungeonStation = stationHeaderId !== null && isRobotDungeonEntrance(stationHeaderId);
  tabSkills.hidden = tab !== 'skills';
  tabBackpack.hidden = tab !== 'backpack';
  tabWorn.hidden = tab !== 'worn';
  tabQuests.hidden = tab !== 'quests';
  tabBounty.hidden = activeStation !== 'bounty';
  tabSlayer.hidden = activeStation !== 'slayer';
  tabBank.hidden = activeStation !== 'bank';
  tabStation.hidden = station === null && !robotDungeonStation;
  craftDrawer.classList.toggle('bank-mode', tab === 'bank');
  craftDrawer.classList.toggle('skills-mode', tab === 'skills');
  // Bank Vault: the outermost modal wrapper must clear the 540px station cap.
  if (tab === 'bank') {
    craftDrawer.style.boxSizing = 'border-box';
    craftDrawer.style.width = 'min(95vw, 1180px)';
    craftDrawer.style.maxWidth = '1180px';
  } else {
    craftDrawer.style.boxSizing = '';
    craftDrawer.style.width = '';
    craftDrawer.style.maxWidth = '';
  }
  const robotDungeonWrap = document.getElementById('robot-dungeon-wrap') as HTMLDivElement | null;
  if (robotDungeonWrap) {
    robotDungeonWrap.hidden = !robotDungeonStation;
    if (robotDungeonStation && stationHeaderId) {
      const dungeonDef = DUNGEON_DEFS.find((entry) => entry.entranceStation === stationHeaderId) ?? null;
      const desc = document.getElementById('robot-dungeon-desc');
      if (desc && dungeonDef) {
        desc.textContent = `${dungeonDef.name}: ${dungeonDef.subtitle}. Pick Normal or Heroic mode. Every entry starts a fresh co-op run with respawned enemies, mini-boss, veins and caches.`;
      }
      const wire = (id: string, mode: DungeonRunMode): void => {
        const btn = document.getElementById(id) as HTMLButtonElement | null;
        if (!btn) return;
        btn.onclick = () => {
          if (!dungeonDef) return;
          appState.game.enterRobotDungeon(dungeonDef.id, mode);
          craftCloseBtn.click();
        };
      };
      wire('robot-dungeon-normal', 'normal');
      wire('robot-dungeon-heroic', 'heroic');
    }
  }
  const provisionerDesk = stationHeaderId === 'dwarf_provisioner';
  const shopId: ShopId | null = provisionerDesk ? 'provisioner' : station === 'store' || station === 'quartermaster' || station === 'fletching' || station === 'mastery' || station === 'tech' ? station : null;
  const salvageStation = station === 'anvil' || station === 'cyber';
  if (!salvageStation) stationSubTab = 'recipes';
  stationSubtabsEl.hidden = !salvageStation;
  for (const btn of stationSubtabButtons) {
    const on = btn.dataset.stationSub === stationSubTab;
    btn.classList.toggle('active', on);
    btn.setAttribute('aria-selected', String(on));
  }
  const salvageMode = salvageStation && stationSubTab === 'salvage';
  shopWrap.hidden = shopId === null;
  recipeListEl.hidden = provisionerDesk || station === 'store' || station === 'mastery' || station === 'tech' || station === null || salvageMode;
  salvageWrap.hidden = !salvageMode;
  awakenWrap.hidden = salvageMode || (station !== 'anvil' && station !== 'cyber');
  if (station) {
    const copy = provisionerDesk
      ? { title: 'DWARVEN PROVISIONER · BUY & SELL', note: "Miner's Rest & Provision Hall · mining & travel supplies", empty: '' }
      : STATION_COPY[station] ?? { title: stationHeader?.eyebrow ?? '', note: '', empty: '' };
    stationEyebrowEl.textContent = copy.title;
    stationNoteEl.textContent = copy.note;
    const descId = stationHeaderId ?? (station === 'mastery' ? 'mastery_vendor' : station === 'tech' ? 'tech_vendor' : station === 'cyber' ? 'cyber_forge' : station);
    stationDescEl.textContent = STATION_BY_ID.get(descId)?.description ?? '';
  }
  drawerTabsEl.hidden = false;
  if (stationMode !== null) {
    craftDrawer.classList.add('station-mode');
    craftBackdrop.hidden = false;
    if (stationHeader) {
      craftEyebrowEl.textContent = stationHeader.eyebrow;
      craftGoal.textContent = stationHeader.name;
    }
  } else {
    craftDrawer.classList.remove('station-mode');
    craftBackdrop.hidden = true;
    craftEyebrowEl.textContent = 'WAYWARD REACH';
    craftGoal.textContent =
      tab === 'worn' ? 'Worn Equipment' : tab === 'skills' ? 'Skills' : tab === 'quests' ? 'Quests' : 'Backpack';
  }
  if (tab !== 'backpack') hideBackpackActions();
  if (activeStation === 'slayer') renderSlayer();
  const currentProgress = appState.currentProgress;
  if (!currentProgress) return;
  if (tab === 'skills') {
    renderSkills(currentProgress);
  } else if (tab === 'bounty' && activeStation) {
    renderBounty(currentProgress);
  } else if (tab === 'slayer' && activeStation) {
    renderSlayer();
  } else if (tab === 'backpack') {
    renderBackpack(currentProgress);
  } else if (tab === 'worn') {
    renderWorn(currentProgress);
    renderGear(currentProgress);
  } else if (tab === 'bank' && activeStation) {
    renderBank(currentProgress);
  } else if (tab === 'quests') {
    renderQuests(currentProgress, activeStation === 'quests');
  } else if (station) {
    if (salvageMode) renderSalvage(currentProgress);
    else if (station !== 'store' && station !== 'mastery' && station !== 'tech') renderRecipes(currentProgress, station);
    if (shopId) renderShop(currentProgress, shopId);
    if (!salvageMode && (station === 'anvil' || station === 'cyber')) renderAwaken(currentProgress);
  }
}

export function renderProgress(view: ProgressView): void {
  appState.currentProgress = view;
  renderPack(view);
  hudLevel.textContent = `Lv ${view.skills.combat.level}`;
  if (!craftDrawer.hidden) setDrawerTab(stationMode !== null ? stationMode : appState.activeDrawerTab);
}

/** Opens the personal Character Drawer (Backpack, Worn Equipment, Skills, Quests only). */
export function showCraftDrawer(tab: DrawerTab = 'backpack'): void {
  stationMode = null;
  stationSubTab = 'recipes';
  stationHeader = null;
  stationHeaderId = null;
  craftDrawer.classList.remove('station-mode');
  craftBackdrop.hidden = true;
  drawerTabsEl.hidden = false;
  const personal: DrawerTab = isPersonalTab(tab) ? tab : 'backpack';
  craftDrawer.hidden = false;
  if (appState.currentProgress) renderPack(appState.currentProgress);
  setDrawerTab(personal);
}

/** Opens a station or shop interface. Only called after a physical station interaction. */
export function showStationDrawer(stationId: StationKind): void {
  const station = STATION_BY_ID.get(stationId);
  if (!station) return;
  const tab = station.tab as DrawerTab;
  const robotDungeonStation = isRobotDungeonEntrance(stationId);
  if (!robotDungeonStation && !recipeStationForTab(tab) && tab !== 'slayer' && tab !== 'bounty' && tab !== 'quests' && tab !== 'bank') return;
  stationMode = tab;
  stationSubTab = 'recipes';
  stationHeaderId = stationId;
  stationHeader = { eyebrow: station.eyebrow, name: station.name };
  craftDrawer.hidden = false;
  craftBackdrop.hidden = false;
  setDrawerTab(tab);
}

export function hideCraftDrawer(): void {
  stationMode = null;
  stationSubTab = 'recipes';
  stationHeader = null;
  stationHeaderId = null;
  craftDrawer.hidden = true;
  craftDrawer.classList.remove('station-mode', 'bank-mode', 'skills-mode');
  craftDrawer.style.boxSizing = '';
  craftDrawer.style.width = '';
  craftDrawer.style.maxWidth = '';
  craftBackdrop.hidden = true;
  drawerTabsEl.hidden = false;
  for (const btn of drawerTabButtons) {
    btn.classList.remove('active');
    btn.setAttribute('aria-selected', 'false');
  }
  hideBackpackActions();
  hideItemTooltip();
}
