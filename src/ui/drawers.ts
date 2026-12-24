import { BOSS_DEFS, STATION_BY_ID, ZONE_BY_ID, type StationKind } from '../game/config';
import {
  BACKPACK_SLOTS,
  BOW_INFO,
  BOW_ORDER,
  EQUIP_DEFS,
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
  SKILL_INFO,
  SKILL_LABELS,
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
  shieldName,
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
  type StationRecipe,
  type WornSlot,
} from '../game/progression';
import {
  backpackActionCancel,
  backpackActionDrop1,
  backpackActionDropAll,
  backpackActionsEl,
  backpackActionsIcon,
  backpackActionsMeta,
  backpackActionsName,
  backpackActionUse,
  backpackCountEl,
  backpackGridEl,
  bankDescEl,
  bankGoldEl,
  bankPackListEl,
  bankVaultListEl,
  bountyBossCountEl,
  bountyBossesEl,
  bountyMilestonesEl,
  buffChipsEl,
  btnRation,
  craftDrawer,
  craftEyebrowEl,
  craftGoal,
  drawerTabButtons,
  drawerTabsEl,
  gearListEl,
  hudLevel,
  itemTooltipEl,
  packRowEl,
  packTrophyEl,
  questDescEl,
  questGateNoteEl,
  questListEl,
  rationChip,
  rationCount,
  recipeListEl,
  shopBuyListEl,
  shopDescEl,
  shopGoldEl,
  shopSellListEl,
  shopWrap,
  skillListEl,
  skillsToggle,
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

function showItemTooltip(target: HTMLElement, text: string, duration = 2600): void {
  itemTooltipEl.textContent = text;
  itemTooltipEl.hidden = false;
  const rect = target.getBoundingClientRect();
  const tipRect = itemTooltipEl.getBoundingClientRect();
  const tipW = tipRect.width || 190;
  const tipH = tipRect.height || 40;
  let left = rect.left + rect.width / 2 - tipW / 2;
  left = Math.max(8, Math.min(window.innerWidth - tipW - 8, left));
  let top = rect.top - tipH - 8;
  if (top < 8) top = rect.bottom + 8;
  itemTooltipEl.style.left = `${Math.round(left)}px`;
  itemTooltipEl.style.top = `${Math.round(top)}px`;
  window.clearTimeout(tooltipTimer);
  tooltipTimer = window.setTimeout(() => {
    itemTooltipEl.hidden = true;
  }, duration);
}

function bindItemTip(el: HTMLElement, text: string): void {
  el.title = text;
  el.addEventListener('pointerenter', (event) => {
    if (event.pointerType !== 'touch') showItemTooltip(el, text, 2200);
  });
  el.addEventListener('pointerleave', (event) => {
    if (event.pointerType !== 'touch') hideItemTooltip();
  });
  el.addEventListener('focus', () => showItemTooltip(el, text, 2400));
  el.addEventListener('blur', () => hideItemTooltip());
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
      chip.title = item.label;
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
  const trophies = trophyCount(view.upgrades);
  packTrophyEl.textContent = `Trophies ${trophies}/6`;
  packTrophyEl.classList.toggle('done', trophies >= 6);
  const meals = totalMeals(view.inventory);
  const best = bestFood(view.inventory);
  const mealLabel = best ? `Eat ${FOOD_LABELS[best]}` : 'No food in pack';
  rationCount.textContent = String(meals);
  rationChip.classList.toggle('empty', meals <= 0);
  rationChip.setAttribute('aria-label', `${mealLabel} (${meals} meals left)`);
  rationChip.title = `${mealLabel} (R)`;
  touchRationCount.textContent = String(meals);
  btnRation.classList.toggle('empty', meals <= 0);
  btnRation.setAttribute('aria-label', `${mealLabel} (${meals} left)`);
  const mainhand = view.worn.mainhand;
  const weaponLabel = mainhand ? EQUIP_DEFS[mainhand]?.label ?? itemLabel(mainhand) : 'Unarmed (Fists)';
  if (stationMode === null) {
    craftGoal.textContent = `Emberwood Village · ${trophies}/6 boss trophies · ${weaponLabel}`;
  }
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
  if (tier === 'none') return 'Sword active · Fletch bows at the Sylvan Ranger Camp';
  const info = BOW_INFO[tier];
  return `Ranged damage ${info.damage} · Range ${info.range} · Combat Lv ${info.level}`;
}

function shieldEffectText(tier: ShieldTier): string {
  const info = SHIELD_INFO[tier];
  const guard = Math.round(info.guardReduction * 100);
  const parry = (0.35 + info.parryBonus).toFixed(2);
  if (tier === 'none') return `Guard ${guard}% DR · Parry ${parry}s · No shield`;
  return `Guard ${guard}% DR · Parry ${parry}s · Combat Lv ${info.level}`;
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
  if (slot === 'sword') return `Melee damage ${info.swordDamage} · ${SKILL_LABELS[skill]} Lv ${info.level}`;
  return `${skill === 'woodcutting' ? 'Tree tool' : 'Ore tool'} tier ${tier === 'none' ? 0 : GEAR_TIER_ORDER.indexOf(tier) + 1} · ${SKILL_LABELS[skill]} Lv ${info.level}`;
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
      effect.textContent = blocked ? `${gearEffectText(slot, tier)} · ${blocked}` : gearEffectText(slot, tier);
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
        if (blocked) text += ` · ${blocked}`;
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
        if (blocked) text += ` · ${blocked}`;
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

function renderSkills(view: ProgressView): void {
  if (skillListEl.childElementCount !== SKILL_INFO.length) {
    const rows = SKILL_INFO.map((info) => {
      const row = document.createElement('div');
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
      return row;
    });
    skillListEl.replaceChildren(...rows);
  }
  // Update in place so the drawer does not rebuild during live party snapshots.
  SKILL_INFO.forEach((info, index) => {
    const row = skillListEl.children[index] as HTMLElement;
    const prog = skillProgress(view.skills[info.id]);
    const level = row.querySelector('.skill-level');
    if (level) level.textContent = `Lv ${prog.level}`;
    const fill = row.querySelector('.skill-track i') as HTMLElement | null;
    if (fill) fill.style.width = `${prog.pct.toFixed(1)}%`;
    const meta = row.querySelector('.skill-meta');
    if (meta) meta.textContent = `${Math.floor(prog.into)} / ${prog.need} XP`;
  });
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
      row.append(info, side);
      recipeListEl.appendChild(row);
    }
  }
  // Update in place so buttons stay attached while snapshots stream in.
  recipes.forEach((recipe, index) => {
    const row = recipeListEl.children[index] as HTMLElement;
    if (!row) return;
    const state = recipeState(recipe, view.skills, view.inventory, view.upgrades);
    row.classList.toggle('owned', state.owned);
    row.classList.toggle('equipped', state.equipped);
    row.classList.toggle('ready', state.ready);
    row.classList.toggle('locked', state.levelLocked);
    const btn = row.querySelector('button') as HTMLButtonElement | null;
    if (btn) {
      btn.textContent = state.actionLabel;
      btn.disabled = state.equipped || !state.ready;
    }
    const status = row.querySelector('.recipe-status');
    if (status) status.textContent = state.reason;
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
}

function recipeStationForTab(tab: DrawerTab): RecipeStation | null {
  return tab === 'slayer' || tab === 'hero' || tab === 'bounty' || tab === 'backpack' || tab === 'worn' || tab === 'skills' || tab === 'quests' || tab === 'bank'
    ? null
    : tab;
}

const USABLE_ITEMS = new Set(['bones', 'speedPotion', 'strengthPotion', 'hideArmor', 'arrows', 'coins']);
let actionItemKey: InventoryKey | null = null;

function hideBackpackActions(): void {
  actionItemKey = null;
  backpackActionsEl.hidden = true;
}

function backpackActionLabel(key: InventoryKey): string | null {
  if (isEquippableKey(key)) return 'Equip';
  if (isToolKey(key)) return 'Inspect';
  if (key === 'bones') return 'Bury';
  if (key === 'speedPotion' || key === 'strengthPotion') return 'Drink';
  if (key === 'hideArmor' || key === 'arrows' || key === 'coins') return 'Inspect';
  return null;
}

function openBackpackActions(key: InventoryKey, count: number): void {
  actionItemKey = key;
  const label = itemLabel(key);
  backpackActionsIcon.innerHTML = itemIconSvg(key);
  backpackActionsName.textContent = label;
  backpackActionsMeta.textContent = `${count} in backpack · tap Drop to share`;
  const actionLabel = backpackActionLabel(key);
  backpackActionUse.hidden = actionLabel === null;
  backpackActionUse.textContent = actionLabel ?? 'Use';
  backpackActionDrop1.textContent = count > 1 ? 'Drop 1' : 'Drop';
  backpackActionDropAll.hidden = count <= 1;
  backpackActionsEl.hidden = false;
}

function syncBackpackActions(view: ProgressView): void {
  if (backpackActionsEl.hidden || !actionItemKey) return;
  const count = view.inventory[actionItemKey] ?? 0;
  if (count <= 0) {
    hideBackpackActions();
    return;
  }
  backpackActionsMeta.textContent = `${count} in backpack · tap Drop to share`;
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
backpackActionCancel.addEventListener('click', hideBackpackActions);

function renderBackpack(view: ProgressView): void {
  const used = backpackUsed(view.inventory);
  backpackCountEl.textContent = `${used} / ${BACKPACK_SLOTS} slots`;
  backpackCountEl.classList.toggle('full', used >= BACKPACK_SLOTS);
  const chips: string[] = [];
  if (view.buffs.prayer > 0) chips.push(`Prayer +25% dmg · ${Math.ceil(view.buffs.prayer)}s`);
  if (view.buffs.strength > 0) chips.push(`Strength +50% melee · ${Math.ceil(view.buffs.strength)}s`);
  if (view.buffs.speed > 0) chips.push(`Speed +35% move · ${Math.ceil(view.buffs.speed)}s`);
  if (view.inventory.hideArmor > 0) chips.push('Hide Armor · −15% damage');
  if (view.inventory.arrows > 0) chips.push(`Arrows ×${view.inventory.arrows} · +2 bow dmg`);
  buffChipsEl.replaceChildren(
    ...(chips.length > 0 ? chips : ['No active buffs']).map((text) => {
      const chip = document.createElement('span');
      chip.className = 'buff-chip' + (chips.length === 0 ? ' empty' : '');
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
    } else if (tool) {
      detail = `${item.label} · tool for gathering`;
      actionHint = 'Tap to inspect';
    } else if (usable) {
      actionHint = item.key === 'bones' ? 'Tap to bury' : item.key === 'speedPotion' || item.key === 'strengthPotion' ? 'Tap to drink' : 'Tap to use';
    }
    const tip = `${item.label} ×${count} — ${detail} · ${actionHint}`;
    cell.title = tip;
    cell.setAttribute('aria-label', tip);
    const icon = makeItemIcon(item.key, 'slot-icon');
    const value = document.createElement('b');
    value.className = 'slot-count';
    value.textContent = String(count);
    const label = document.createElement('span');
    label.className = 'slot-label';
    label.textContent = item.short;
    cell.append(icon, value, label);
    bindItemTip(cell, tip);
    cell.setAttribute('aria-haspopup', 'menu');
    cell.addEventListener('click', () => {
      showItemTooltip(cell, tip, 2800);
      openBackpackActions(item.key, count);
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
    cell.textContent = '·';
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

function slotGlyph(slot: WornSlot): string {
  if (slot === 'head') return '⛑';
  if (slot === 'body') return '🥋';
  if (slot === 'legs') return '👖';
  if (slot === 'mainhand') return '⚔';
  if (slot === 'offhand') return '🛡';
  return '🧣';
}

function renderWorn(view: ProgressView): void {
  const stats = gearStats(view.worn);
  wornStatsEl.textContent = `Attack ${stats.attack} · Defense ${stats.defense} · Ranged ${stats.ranged}`;
  const cards = EQUIP_SLOT_ORDER.map((slot) => {
    const key = view.worn[slot];
    const def = key ? EQUIP_DEFS[key] : undefined;
    const card = document.createElement('div');
    card.className = 'worn-slot ' + (def && key ? 'filled' : 'empty');
    card.dataset.slot = slot;
    const icon = document.createElement('span');
    icon.className = 'worn-icon';
    if (key && def) {
      const wrap = makeItemIcon(key, 'worn-item-icon');
      icon.appendChild(wrap);
      icon.classList.add('filled-icon');
    } else {
      icon.textContent = slotGlyph(slot);
    }
    const info = document.createElement('div');
    info.className = 'worn-info';
    const name = document.createElement('strong');
    name.className = 'worn-name';
    name.textContent = def ? def.label : 'Empty';
    const meta = document.createElement('span');
    meta.className = 'worn-meta';
    meta.textContent = def
      ? `${EQUIP_SLOT_LABELS[slot]} · ${gearStatText(def)}`
      : `${EQUIP_SLOT_LABELS[slot]} · Tap matching gear in Backpack`;
    if (key) bindItemTip(card, def ? `${def.label} · ${gearStatText(def)} · ${actionLabelForSlot(slot)}` : itemDef(key).label);
    info.append(name, meta);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn btn-small worn-unequip';
    btn.textContent = 'Unequip';
    btn.disabled = !def;
    btn.addEventListener('click', () => appState.game.unequipSlot(slot));
    card.append(icon, info, btn);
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
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn btn-small shop-buy-btn';
    btn.dataset.action = 'buy';
    btn.textContent = 'Buy';
    btn.disabled = view.inventory.coins < entry.price;
    btn.addEventListener('click', () => appState.game.shopAction('buy', shop, entry.key, 1));
    const tip = `${itemLabel(entry.key)}${entry.amount > 1 ? ` ×${entry.amount}` : ''} — ${entry.price} GP · Tap Buy to purchase`;
    bindItemTip(row, tip);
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
      bindItemTip(row, `${item.label} ×${count} — sells for ${sellPrice(item.key)} GP each`);
      row.append(icon, name, price, one, all);
      return row;
    });
    shopSellListEl.replaceChildren(...sellRows);
  }
}

function renderBank(view: ProgressView): void {
  const station = STATION_BY_ID.get('bank');
  const near = appState.game.nearBank;
  bankGoldEl.textContent = `${view.inventory.coins} GP carried · ${view.bank.coins} GP banked`;
  bankDescEl.textContent = `${near ? '' : 'Stand next to a Bank Chest to deposit or withdraw. '}${station?.description ?? ''}`;
  const buildSide = (container: HTMLElement, counts: ProgressView['inventory'], action: 'deposit' | 'withdraw', emptyText: string): void => {
    const rows: HTMLElement[] = [];
    const items = INVENTORY_ITEMS.filter((item) => counts[item.key] > 0);
    if (items.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'bank-empty';
      empty.textContent = emptyText;
      rows.push(empty);
    }
    for (const item of items) {
      const row = document.createElement('div');
      row.className = 'bank-row';
      row.dataset.item = item.key;
      const icon = makeItemIcon(item.key, 'bank-icon');
      const name = document.createElement('span');
      name.className = 'bank-item-name';
      name.textContent = `${item.short} ×${counts[item.key]}`;
      const one = document.createElement('button');
      one.type = 'button';
      one.className = 'btn btn-small';
      one.dataset.action = action;
      one.dataset.amount = '1';
      one.textContent = action === 'deposit' ? 'Deposit' : 'Withdraw';
      one.addEventListener('click', () => appState.game.bankAction(action, item.key, 1));
      const all = document.createElement('button');
      all.type = 'button';
      all.className = 'btn btn-small';
      all.dataset.action = `${action}-all`;
      all.textContent = 'All';
      all.addEventListener('click', () => appState.game.bankAction(action, item.key, counts[item.key]));
      bindItemTip(row, `${item.label} ×${counts[item.key]} — ${action === 'deposit' ? 'Tap Deposit to store in the bank' : 'Tap Withdraw to move to your backpack'}`);
      row.append(icon, name, one, all);
      rows.push(row);
    }
    container.replaceChildren(...rows);
  };
  buildSide(bankPackListEl, view.inventory, 'deposit', 'Backpack is empty');
  buildSide(bankVaultListEl, view.bank, 'withdraw', 'Bank vault is empty');
}

function renderQuests(view: ProgressView, atGiver: boolean): void {
  const state = view.quests;
  const station = STATION_BY_ID.get('quests');
  questDescEl.textContent = atGiver
    ? station?.description ?? ''
    : `Track your mini-quests here. Visit the Quest Giver in Emberwood Village to claim rewards. ${station?.description ?? ''}`;
  questGateNoteEl.textContent = state.shortcutUnlocked ? 'Quest Shortcut Gate unlocked' : 'Shortcut gate locked';
  questGateNoteEl.classList.toggle('done', state.shortcutUnlocked);
  const rows = state.quests.map((quest) => {
    const { def, progress, complete, claimed } = quest;
    const card = document.createElement('div');
    card.className = 'quest-card' + (complete ? ' complete' : '') + (claimed ? ' claimed' : '');
    card.dataset.quest = def.id;
    const head = document.createElement('div');
    head.className = 'quest-head';
    const title = document.createElement('strong');
    title.textContent = def.name;
    const badge = document.createElement('span');
    badge.className = 'quest-badge' + (claimed ? ' done' : complete ? ' ready' : '');
    badge.textContent = claimed ? 'Claimed' : complete ? 'Ready' : `${progress}/${def.target}`;
    head.append(title, badge);
    const giver = document.createElement('span');
    giver.className = 'quest-giver';
    giver.textContent = `Giver: ${def.giver}`;
    const desc = document.createElement('p');
    desc.className = 'quest-desc-text';
    desc.textContent = def.description;
    const track = document.createElement('div');
    track.className = 'slayer-track quest-track';
    const fill = document.createElement('i');
    fill.style.width = `${Math.min(100, (progress / def.target) * 100).toFixed(1)}%`;
    track.appendChild(fill);
    const meta = document.createElement('div');
    meta.className = 'quest-meta';
    meta.textContent = `Progress ${progress}/${def.target} · Reward ${def.coins} GP + ${def.xp} ${SKILL_LABELS[def.xpSkill]} XP${def.unlocks ? ' · Unlocks Quest Shortcut Gate' : ''}`;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn btn-primary quest-claim';
    btn.disabled = !complete || claimed;
    btn.textContent = claimed ? 'Claimed' : complete ? `Claim ${def.coins} GP` : `In progress · ${progress}/${def.target}`;
    btn.addEventListener('click', () => appState.game.claimQuest(def.id));
    card.append(head, giver, desc, track, meta, btn);
    return card;
  });
  questListEl.replaceChildren(...rows);
}

function renderSlayer(): void {
  const state = appState.game.slayerState;
  const station = STATION_BY_ID.get('slayer');
  slayerDesc.textContent = station?.description ?? 'The Slayer Master assigns rotating monster-hunting contracts for Gold Coins and bonus XP.';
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
  slayerClaimBtn.textContent = state.complete ? `Claim ${task.coins} GP` : `In progress · ${state.kills}/${task.count}`;
  slayerClaimBtn.disabled = !state.complete;
}

export function setDrawerTab(tab: DrawerTab): void {
  // Personal tabs only unless a physical station opened this drawer.
  if (stationMode === null && !isPersonalTab(tab)) tab = 'backpack';
  const activeStation: DrawerTab | null = stationMode !== null ? tab : null;
  appState.activeDrawerTab = tab;
  for (const btn of drawerTabButtons) {
    const on = btn.dataset.tab === tab;
    btn.classList.toggle('active', on);
    btn.setAttribute('aria-selected', String(on));
  }
  const station = activeStation ? recipeStationForTab(activeStation) : null;
  tabSkills.hidden = tab !== 'skills';
  tabBackpack.hidden = tab !== 'backpack';
  tabWorn.hidden = tab !== 'worn';
  tabQuests.hidden = tab !== 'quests';
  tabBounty.hidden = activeStation !== 'bounty';
  tabSlayer.hidden = activeStation !== 'slayer';
  tabBank.hidden = activeStation !== 'bank';
  tabStation.hidden = station === null;
  const shopId: ShopId | null = station === 'store' || station === 'quartermaster' || station === 'fletching' ? station : null;
  shopWrap.hidden = shopId === null;
  recipeListEl.hidden = station === 'store' || station === null;
  if (station) {
    const copy = STATION_COPY[station];
    stationEyebrowEl.textContent = copy.title;
    stationNoteEl.textContent = copy.note;
    stationDescEl.textContent = STATION_BY_ID.get(station)?.description ?? '';
  }
  if (stationMode !== null) {
    craftDrawer.classList.add('station-mode');
    drawerTabsEl.hidden = true;
    if (stationHeader) {
      craftEyebrowEl.textContent = stationHeader.eyebrow;
      craftGoal.textContent = stationHeader.name;
    }
  } else {
    craftDrawer.classList.remove('station-mode');
    drawerTabsEl.hidden = false;
    craftEyebrowEl.textContent = 'CHARACTER DRAWER';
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
    if (station !== 'store') renderRecipes(currentProgress, station);
    if (shopId) renderShop(currentProgress, shopId);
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
  stationHeader = null;
  craftDrawer.classList.remove('station-mode');
  drawerTabsEl.hidden = false;
  const personal: DrawerTab = isPersonalTab(tab) ? tab : 'backpack';
  craftDrawer.hidden = false;
  skillsToggle.setAttribute('aria-pressed', 'true');
  if (appState.currentProgress) renderPack(appState.currentProgress);
  setDrawerTab(personal);
}

/** Opens a station or shop interface. Only called after a physical station interaction. */
export function showStationDrawer(stationId: StationKind): void {
  const station = STATION_BY_ID.get(stationId);
  if (!station) return;
  const tab = station.tab as DrawerTab;
  if (!recipeStationForTab(tab) && tab !== 'slayer' && tab !== 'bounty' && tab !== 'quests' && tab !== 'bank') return;
  stationMode = tab;
  stationHeader = { eyebrow: station.eyebrow, name: station.name };
  craftDrawer.hidden = false;
  skillsToggle.setAttribute('aria-pressed', 'true');
  setDrawerTab(tab);
}

export function hideCraftDrawer(): void {
  stationMode = null;
  stationHeader = null;
  craftDrawer.hidden = true;
  craftDrawer.classList.remove('station-mode');
  drawerTabsEl.hidden = false;
  skillsToggle.setAttribute('aria-pressed', 'false');
  hideBackpackActions();
  hideItemTooltip();
}
