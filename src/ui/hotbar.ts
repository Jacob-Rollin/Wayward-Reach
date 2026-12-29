// 8-slot RPG quick-action hotbar (desktop browser).
// Slots are auto-populated with the core combat kit and can be reassigned by
// clicking an empty slot or right-clicking any slot.
import {
  BOW_ORDER,
  FOOD_LABELS,
  GEAR_TIER_ORDER,
  SHIELD_ORDER,
  bestFood,
  bowName,
  gearName,
  shieldName,
  totalMeals,
  itemLabel,
  type BowKind,
  type GearSlot,
  type GearTier,
  type ProgressView,
  type ShieldTier,
} from '../game/progression';
import { appState } from './state';
import { body, byId } from './dom';
import { itemIconSvg } from './itemIcons';
import { hideItemTooltip, showRpgItemTooltip } from './drawers';

export type HotbarAction =
  | 'food' | 'sword' | 'bow' | 'shield' | 'strength' | 'speed' | 'recall' | 'empty'
  | 'fishingRod' | 'fishingNet'
  | 'vitalityPotion' | 'ironskinPotion' | 'regenerationDraught' | 'aetherSurgePotion'
  | 'stoneskinElixir' | 'lichLeechElixir' | 'nanoRepairGel'
  | 'berryPie' | 'herbFishStew' | 'spicedHuntersRoast';

const STORAGE_KEY = 'wayward-reach:hotbar-v1';
const QUICK_ITEM_KEYS: Partial<Record<HotbarAction, string>> = {
  fishingRod: 'fishingRod',
  fishingNet: 'fishingNet',
  vitalityPotion: 'vitalityPotion',
  ironskinPotion: 'ironskinPotion',
  regenerationDraught: 'regenerationDraught',
  aetherSurgePotion: 'aetherSurgePotion',
  stoneskinElixir: 'stoneskinElixir',
  lichLeechElixir: 'lichLeechElixir',
  nanoRepairGel: 'nanoRepairGel',
  berryPie: 'berryPie',
  herbFishStew: 'herbFishStew',
  spicedHuntersRoast: 'spicedHuntersRoast',
};
const ACTIONS: HotbarAction[] = [
  'food', 'sword', 'bow', 'shield', 'strength', 'speed', 'recall', 'empty',
  'fishingRod', 'fishingNet',
  'vitalityPotion', 'ironskinPotion', 'regenerationDraught', 'aetherSurgePotion',
  'stoneskinElixir', 'lichLeechElixir', 'nanoRepairGel', 'berryPie', 'herbFishStew', 'spicedHuntersRoast',
];
const DEFAULT_SLOTS: HotbarAction[] = ['food', 'sword', 'bow', 'shield', 'strength', 'speed', 'recall', 'empty'];
const ACTION_LABELS: Record<HotbarAction, string> = {
  food: 'Food',
  sword: 'Sword',
  bow: 'Bow',
  shield: 'Shield',
  strength: 'Strength Pot',
  speed: 'Speed Pot',
  recall: 'Rift Recall',
  empty: 'Empty',
  fishingRod: 'Fishing Rod',
  fishingNet: 'Fishing Net',
  vitalityPotion: 'Vitality Potion',
  ironskinPotion: 'Ironskin Potion',
  regenerationDraught: 'Regeneration Draught',
  aetherSurgePotion: 'Aether Surge Potion',
  stoneskinElixir: 'Stoneskin Elixir',
  lichLeechElixir: "Lich's Leech Elixir",
  nanoRepairGel: 'Nano-Repair Gel',
  berryPie: 'Berry Pie',
  herbFishStew: 'Herb Fish Stew',
  spicedHuntersRoast: "Spiced Hunter's Roast",
};

const STANDARD_FOOD_KEYS = new Set<string>([
  'rations', 'cookedShrimp', 'cookedTrout', 'cookedLobster', 'cookedFish', 'cookedMeat', 'cookedVenison',
  'heartyRation', 'roastShrimp', 'roastTrout', 'roastLobster', 'cookedSwordfish',
]);

/** Maps a backpack item key dropped on a hotbar slot to its action. */
export function hotbarActionForKey(rawKey: string): HotbarAction | null {
  const key = String(rawKey || '');
  if (!key) return null;
  if (key === 'speedPotion') return 'speed';
  if (key === 'strengthPotion') return 'strength';
  if (key === 'fishingRod') return 'fishingRod';
  if (key === 'fishingNet') return 'fishingNet';
  if (key in QUICK_ITEM_KEYS) return key as HotbarAction;
  if (STANDARD_FOOD_KEYS.has(key)) return 'food';
  if (key === 'woodenBow' || key === 'oakBow' || key === 'willowBow' || key === 'entwoodLongbow') return 'bow';
  if (key.endsWith('Shield')) return 'shield';
  if (
    key.endsWith('Sword') || key === 'bronzeDagger' || key === 'plasmaBlade' ||
    key === 'serratedCleaver' || key === 'aetherRuniteSword'
  ) return 'sword';
  return null;
}

const RECALL_ICON =
  '<svg viewBox="0 0 32 32" aria-hidden="true" focusable="false">' +
  '<circle cx="16" cy="16" r="11" fill="#0d1a1c" stroke="#8f7438" stroke-width="1.6"/>' +
  '<path d="M16 6.5c4.6 2.2 6.8 5.6 6.8 9.5S20.6 23.3 16 25.5c-4.6-2.2-6.8-5.6-6.8-9.5S11.4 8.7 16 6.5Z" fill="none" stroke="#74e6f2" stroke-width="1.4"/>' +
  '<path d="M16 9.5c3 1.7 4.4 4 4.4 6.5s-1.4 4.8-4.4 6.5c-3-1.7-4.4-4-4.4-6.5s1.4-4.8 4.4-6.5Z" fill="#2aa9bd" stroke="#c9fbff" stroke-width="1"/>' +
  '<circle cx="16" cy="16" r="2.1" fill="#ecfeff"/>' +
  '</svg>';

const slotsEl = byId<HTMLDivElement>('hotbar-slots');
const pickerEl = byId<HTMLDivElement>('hotbar-picker');

let slots: HotbarAction[] = loadSlots();
let slotButtons: HTMLButtonElement[] = [];
let slotIcons: HTMLElement[] = [];
let slotCounts: HTMLElement[] = [];
let pickerIndex: number | null = null;
let homeState = { progress: 0, active: false, cooldown: 0 };

function loadSlots(): HotbarAction[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [...DEFAULT_SLOTS];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length !== 8) return [...DEFAULT_SLOTS];
    return DEFAULT_SLOTS.map((fallback, index) => {
      const value = parsed[index];
      return typeof value === 'string' && ACTIONS.includes(value as HotbarAction) ? (value as HotbarAction) : fallback;
    });
  } catch {
    return [...DEFAULT_SLOTS];
  }
}

function saveSlots(): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(slots));
  } catch {
    // Storage can be blocked in private windows; the hotbar still works for this session.
  }
}

function bestOwnedTier(slot: GearSlot, view: ProgressView | null | undefined): GearTier {
  if (!view) return 'none';
  let best: GearTier = 'none';
  for (const tier of GEAR_TIER_ORDER) {
    if (view.upgrades.owned[slot].includes(tier)) best = tier;
  }
  return best;
}

function bestOwnedBow(view: ProgressView | null | undefined): BowKind {
  if (!view) return 'none';
  let best: BowKind = 'none';
  for (const tier of BOW_ORDER) {
    if (view.upgrades.ownedBow.includes(tier)) best = tier;
  }
  return best;
}

function bestOwnedShield(view: ProgressView | null | undefined): ShieldTier {
  if (!view) return 'none';
  let best: ShieldTier = 'none';
  for (const tier of SHIELD_ORDER) {
    if (view.upgrades.ownedShield.includes(tier)) best = tier;
  }
  return best;
}

function iconKeyForAction(action: HotbarAction, view: ProgressView | null | undefined): string {
  switch (action) {
    case 'food': {
      const best = view ? bestFood(view.inventory) : null;
      return best ?? 'rations';
    }
    case 'sword': {
      const best = bestOwnedTier('sword', view);
      return `${best !== 'none' ? best : 'bronze'}Sword`;
    }
    case 'bow': {
      const best = bestOwnedBow(view);
      return `${best !== 'none' ? best : 'wooden'}Bow`;
    }
    case 'shield': {
      const best = bestOwnedShield(view);
      return `${best !== 'none' ? best : 'bronze'}Shield`;
    }
    case 'strength':
      return 'strengthPotion';
    case 'speed':
      return 'speedPotion';
    default:
      return '';
  }
}

function pickerIconHtml(action: HotbarAction, view: ProgressView | null | undefined): string {
  if (action === 'empty') return '<span class="hotbar-empty">+</span>';
  if (action === 'recall') return RECALL_ICON;
  const quickKey = QUICK_ITEM_KEYS[action];
  if (quickKey) return itemIconSvg(quickKey);
  return itemIconSvg(iconKeyForAction(action, view));
}

function setIcon(iconEl: HTMLElement, key: string, markup: string): void {
  if (iconEl.dataset.iconKey === key) return;
  iconEl.dataset.iconKey = key;
  iconEl.innerHTML = markup;
}

function paintSlot(index: number): void {
  const btn = slotButtons[index];
  const iconEl = slotIcons[index];
  const countEl = slotCounts[index];
  if (!btn || !iconEl || !countEl) return;
  const view = appState.currentProgress;
  const action = slots[index];
  btn.dataset.action = action;
  btn.classList.remove('assigned', 'unavailable', 'active', 'empty', 'cooling');
  btn.classList.add(action === 'empty' ? 'empty' : 'assigned');

  let count = '';
  let title = '';
  let active = false;
  let unavailable = false;
  let cooling = false;

  const quickKey = QUICK_ITEM_KEYS[action];
  if (quickKey) {
    const amount = view ? (view.inventory as unknown as Record<string, number>)[quickKey] ?? 0 : 0;
    setIcon(iconEl, quickKey, itemIconSvg(quickKey));
    count = String(amount);
    unavailable = amount <= 0;
    title = `Use ${itemLabel(quickKey as Parameters<typeof itemLabel>[0])} (${amount})`;
  } else switch (action) {
    case 'food': {
      const best = view ? bestFood(view.inventory) : null;
      const meals = view ? totalMeals(view.inventory) : 0;
      const label = best ? FOOD_LABELS[best] : 'No food in pack';
      setIcon(iconEl, iconKeyForAction('food', view), itemIconSvg(iconKeyForAction('food', view)));
      count = String(meals);
      unavailable = meals <= 0;
      title = `Eat ${label} (${meals} left)`;
      break;
    }
    case 'sword': {
      const best = bestOwnedTier('sword', view);
      const current = view?.upgrades.sword ?? 'none';
      setIcon(iconEl, iconKeyForAction('sword', view), itemIconSvg(iconKeyForAction('sword', view)));
      unavailable = best === 'none';
      active = best !== 'none' && current === best;
      title = best === 'none' ? 'No sword owned yet' : `Equip ${gearName('sword', best)}`;
      break;
    }
    case 'bow': {
      const best = bestOwnedBow(view);
      const current = view?.upgrades.bow ?? 'none';
      setIcon(iconEl, iconKeyForAction('bow', view), itemIconSvg(iconKeyForAction('bow', view)));
      unavailable = best === 'none' && current === 'none';
      active = current !== 'none';
      title = current !== 'none' ? `Stow ${bowName(current)}` : best === 'none' ? 'No bow owned yet' : `Equip ${bowName(best)}`;
      break;
    }
    case 'shield': {
      const best = bestOwnedShield(view);
      const current = view?.upgrades.shield ?? 'none';
      setIcon(iconEl, iconKeyForAction('shield', view), itemIconSvg(iconKeyForAction('shield', view)));
      unavailable = best === 'none' && current === 'none';
      active = current !== 'none';
      title = current !== 'none' ? `Remove ${shieldName(current)}` : best === 'none' ? 'No shield owned yet' : `Equip ${shieldName(best)}`;
      break;
    }
    case 'strength': {
      const amount = view?.inventory.strengthPotion ?? 0;
      setIcon(iconEl, 'strengthPotion', itemIconSvg('strengthPotion'));
      count = String(amount);
      unavailable = amount <= 0;
      active = (view?.buffs.strength ?? 0) > 0;
      title = active ? `Strength active · ${Math.ceil(view?.buffs.strength ?? 0)}s` : `Drink Strength Potion (${amount})`;
      break;
    }
    case 'speed': {
      const amount = view?.inventory.speedPotion ?? 0;
      setIcon(iconEl, 'speedPotion', itemIconSvg('speedPotion'));
      count = String(amount);
      unavailable = amount <= 0;
      active = (view?.buffs.speed ?? 0) > 0;
      title = active ? `Speed active · ${Math.ceil(view?.buffs.speed ?? 0)}s` : `Drink Speed Potion (${amount})`;
      break;
    }
    case 'recall': {
      setIcon(iconEl, 'recall', RECALL_ICON);
      active = homeState.active;
      cooling = !active && homeState.cooldown > 0.05;
      if (active) count = `${Math.max(1, Math.ceil((1 - homeState.progress) * 5))}s`;
      else if (cooling) count = `${Math.ceil(homeState.cooldown)}s`;
      title = active ? 'Rift Recall channelling' : cooling ? `Rift Recall ready in ${Math.ceil(homeState.cooldown)}s` : 'Rift Recall to Emberwood Village';
      break;
    }
    case 'empty':
    default: {
      setIcon(iconEl, 'empty', '<span class="hotbar-empty">+</span>');
      title = 'Empty slot · Click or right-click to assign';
      break;
    }
  }

  countEl.textContent = count;
  btn.classList.toggle('unavailable', unavailable);
  btn.classList.toggle('active', active);
  btn.classList.toggle('cooling', cooling);
  btn.setAttribute('aria-label', `Slot ${index + 1}: ${title}`);
  btn.removeAttribute('title');
}

function paintAll(): void {
  for (let index = 0; index < slotButtons.length; index++) paintSlot(index);
}

function closePicker(): void {
  pickerIndex = null;
  pickerEl.hidden = true;
  pickerEl.replaceChildren();
}

function assignSlot(index: number, action: HotbarAction): void {
  slots[index] = action;
  saveSlots();
  closePicker();
  paintSlot(index);
  const btn = slotButtons[index];
  if (btn) btn.focus({ preventScroll: true });
}

function openPicker(index: number): void {
  pickerIndex = index;
  const view = appState.currentProgress;
  const current = slots[index];
  const title = document.createElement('div');
  title.className = 'hotbar-pick-title';
  title.textContent = `ASSIGN SLOT ${index + 1}`;
  pickerEl.replaceChildren(title);
  for (const action of ACTIONS) {
    const option = document.createElement('button');
    option.type = 'button';
    option.className = 'hotbar-pick' + (action === current ? ' selected' : '');
    option.setAttribute('role', 'menuitemradio');
    option.setAttribute('aria-checked', String(action === current));
    option.dataset.action = action;
    const icon = document.createElement('span');
    icon.className = 'hotbar-pick-icon';
    icon.innerHTML = pickerIconHtml(action, view);
    const label = document.createElement('span');
    label.textContent = ACTION_LABELS[action];
    option.append(icon, label);
    option.addEventListener('click', () => assignSlot(index, action));
    pickerEl.appendChild(option);
  }
  pickerEl.hidden = false;
}

/** Runs the action assigned to a slot. Keys and clicks both route through here. */
export function triggerHotbarSlot(index: number, fromKey = false): void {
  if (appState.screen !== 'game' || index < 0 || index >= slots.length) return;
  const action = slots[index];
  if (action === 'empty') {
    if (!fromKey) openPicker(index);
    return;
  }
  closePicker();
  if (body.classList.contains('ui-paused')) return;
  const game = appState.game;
  if (!game) return;
  const view = appState.currentProgress;
  const quickKey = QUICK_ITEM_KEYS[action];
  if (quickKey) {
    game.useItem(quickKey);
    return;
  }
  switch (action) {
    case 'food':
      game.useRation();
      break;
    case 'sword': {
      const best = bestOwnedTier('sword', view);
      if (best !== 'none' && view?.upgrades.sword !== best) game.equipGear('sword', best);
      break;
    }
    case 'bow': {
      if (!view) break;
      if (view.upgrades.bow !== 'none') game.equipBow('none');
      else {
        const best = bestOwnedBow(view);
        if (best !== 'none') game.equipBow(best);
      }
      break;
    }
    case 'shield': {
      if (!view) break;
      if (view.upgrades.shield !== 'none') game.equipShield('none');
      else {
        const best = bestOwnedShield(view);
        if (best !== 'none') game.equipShield(best);
      }
      break;
    }
    case 'strength':
      game.useItem('strengthPotion');
      break;
    case 'speed':
      game.useItem('speedPotion');
      break;
    case 'recall':
      game.startHomeTeleport();
      break;
  }
}

/** Refreshes slot icons, counts, tooltips and active states from the latest progress view. */
export function updateHotbar(view?: ProgressView | null): void {
  if (view === undefined) {
    // Keep the current progress view from app state.
  }
  paintAll();
}

export function setHotbarHomeState(progress: number, active: boolean, cooldown: number): void {
  homeState = { progress, active, cooldown };
  for (let index = 0; index < slotButtons.length; index++) {
    if (slots[index] === 'recall') paintSlot(index);
  }
}

export function resetHotbar(): void {
  homeState = { progress: 0, active: false, cooldown: 0 };
  closePicker();
  paintAll();
}

export function closeHotbarPicker(): void {
  if (!pickerEl.hidden) closePicker();
}

function hotbarSlotTooltip(index: number): { key: string; count: number; hint: string } | null {
  const action = slots[index];
  if (!action || action === 'empty' || action === 'recall') return null;
  const view = appState.currentProgress;
  const inv = view?.inventory;
  switch (action) {
    case 'food': {
      const best = inv ? bestFood(inv) : null;
      return { key: best ?? 'rations', count: inv ? totalMeals(inv) : 0, hint: 'Eat' };
    }
    case 'sword':
      return { key: view?.worn.mainhand ?? 'woodenSword', count: 1, hint: 'Equip' };
    case 'bow':
      return { key: view?.upgrades.bow && view.upgrades.bow !== 'none' ? `${view.upgrades.bow}Bow` : 'woodenBow', count: 1, hint: 'Equip' };
    case 'shield':
      return { key: view?.worn.offhand ?? 'bronzeShield', count: 1, hint: 'Equip' };
    case 'strength':
      return { key: 'strengthPotion', count: inv?.strengthPotion ?? 0, hint: 'Drink' };
    case 'speed':
      return { key: 'speedPotion', count: inv?.speedPotion ?? 0, hint: 'Drink' };
    default:
      return { key: action, count: inv?.[action as keyof typeof inv] ?? 0, hint: action === 'fishingRod' || action === 'fishingNet' ? 'Fish' : QUICK_ITEM_KEYS[action] ? (action.endsWith('Potion') || action.endsWith('Elixir') || action.endsWith('Draught') || action === 'nanoRepairGel' ? 'Drink' : 'Eat') : 'Use' };
  }
}

export function initHotbar(): void {
  slotButtons = [];
  slotIcons = [];
  slotCounts = [];
  const nodes: HTMLButtonElement[] = [];
  for (let index = 0; index < 8; index++) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'hotbar-slot';
    btn.tabIndex = -1;
    btn.dataset.slot = String(index);
    const key = document.createElement('span');
    key.className = 'hotbar-key';
    key.textContent = String(index + 1);
    const icon = document.createElement('span');
    icon.className = 'hotbar-icon';
    const count = document.createElement('span');
    count.className = 'hotbar-count';
    btn.append(key, icon, count);
    btn.addEventListener('click', (event) => {
      event.preventDefault();
      triggerHotbarSlot(index);
    });
    btn.addEventListener('contextmenu', (event) => {
      event.preventDefault();
      openPicker(index);
    });
    // Crisp RPG item tooltip on hover / long-press.
    btn.addEventListener('pointerenter', (event) => {
      if (event.pointerType === 'touch') return;
      const info = hotbarSlotTooltip(index);
      if (info) showRpgItemTooltip(btn, info.key, info.count, info.hint, 2600);
    });
    btn.addEventListener('pointerleave', (event) => {
      if (event.pointerType !== 'touch') hideItemTooltip();
    });
    let hotbarPress = 0;
    btn.addEventListener('pointerdown', (event) => {
      if (event.pointerType === 'mouse') return;
      window.clearTimeout(hotbarPress);
      hotbarPress = window.setTimeout(() => {
        const info = hotbarSlotTooltip(index);
        if (info) showRpgItemTooltip(btn, info.key, info.count, info.hint, 3200);
      }, 420);
    });
    const cancelHotbarPress = (): void => window.clearTimeout(hotbarPress);
    btn.addEventListener('pointerup', cancelHotbarPress);
    btn.addEventListener('pointercancel', cancelHotbarPress);
    btn.addEventListener('pointermove', cancelHotbarPress);
    // Desktop drag-and-drop from backpack slots (kept separate from click assign).
    const hasDragPayload = (event: DragEvent): boolean => {
      const types = event.dataTransfer?.types;
      if (!types) return false;
      for (let i = 0; i < types.length; i++) {
        if (types[i] === 'application/x-wayward-item' || types[i] === 'text/plain') return true;
      }
      return false;
    };
    btn.addEventListener('dragenter', (event) => {
      if (!hasDragPayload(event)) return;
      event.preventDefault();
      btn.classList.add('drag-over');
    });
    btn.addEventListener('dragover', (event) => {
      if (!hasDragPayload(event)) return;
      event.preventDefault();
      if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy';
      btn.classList.add('drag-over');
    });
    btn.addEventListener('dragleave', () => {
      btn.classList.remove('drag-over');
    });
    btn.addEventListener('drop', (event) => {
      event.preventDefault();
      btn.classList.remove('drag-over');
      const raw = event.dataTransfer?.getData('application/x-wayward-item') || event.dataTransfer?.getData('text/plain') || '';
      const action = hotbarActionForKey(raw.trim());
      body.classList.remove('hotbar-dragging');
      for (const other of slotButtons) other.classList.remove('drag-over');
      if (action) {
        assignSlot(index, action);
      } else {
        btn.classList.add('drag-reject');
        window.setTimeout(() => btn.classList.remove('drag-reject'), 320);
      }
    });
    slotButtons.push(btn);
    slotIcons.push(icon);
    slotCounts.push(count);
    nodes.push(btn);
  }
  slotsEl.replaceChildren(...nodes);
  paintAll();
  document.addEventListener('dragend', () => {
    body.classList.remove('hotbar-dragging');
    for (const btn of slotButtons) btn.classList.remove('drag-over');
  });
  document.addEventListener('pointerdown', (event) => {
    if (pickerEl.hidden) return;
    const target = event.target as HTMLElement | null;
    if (!target) {
      closePicker();
      return;
    }
    if (pickerEl.contains(target) || target.closest('.hotbar-slot')) return;
    closePicker();
  });
  // Expose the picker index for debugging in dev builds without changing gameplay state.
  void pickerIndex;
}
