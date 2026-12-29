import {
  NAMED_NPC_BY_STATION,
  STATION_BY_ID,
  type StationKind,
} from '../game/config';
import { QUESTS, SKILL_LABELS, type QuestDef, type QuestProgressView } from '../game/progression';
import {
  dialogueActions,
  dialogueAct,
  dialogueName,
  dialogueObjectives,
  dialogueOverlay,
  dialoguePortrait,
  dialoguePortraitInitial,
  dialogueQuest,
  dialogueQuestName,
  dialogueQuestState,
  dialogueRewards,
  dialogueRole,
  dialogueText,
} from './dom';
import { appState } from './state';
import { questGrantText, questRewardParts, questUnlockParts } from './questFormat';
import { getNpcPortrait } from './npcPortrait';

interface DialogueHandlers {
  onOpenService: (station: StationKind) => void;
  onClose: (resume: boolean) => void;
}

const PORTRAIT_GLYPHS: Record<string, string> = {
  quests: 'A',
  garrick: 'G',
  roland: 'R',
  store: 'P',
  mastery_vendor: 'T',
  maren: 'M',
  farmer_barnaby: 'B',
  spinning_wheel: 'W',
  slayer: 'V',
  thrain: 'D',
  archivist: 'V',
  tech_vendor: 'K9',
};

/** Role-matched SVG RPG bust portraits shown on the left of the dialogue window. */
function portraitBustSvg(stationId: string, color: string, accent: string): string {
  const frame = `<rect x="2" y="2" width="96" height="106" rx="6" fill="#120f0b" stroke="${accent}" stroke-width="3"/><circle cx="50" cy="48" r="38" fill="${color}" opacity="0.28"/>`;
  const busts: Record<string, string> = {
    maren: `<path d="M20 106c2-26 12-40 30-44 18 4 28 18 30 44Z" fill="#2f6a45"/><path d="M25 50c0-20 11-34 25-34s25 14 25 34c0 11-5 20-12 25H37c-7-5-12-14-12-25Z" fill="#3f7d50"/><path d="M31 44c4-17 13-25 19-25s15 8 19 25c-5-9-12-13-19-13s-14 4-19 13Z" fill="#7b5430"/><ellipse cx="50" cy="52" rx="16" ry="19" fill="#e6b892"/><path d="M34 45c4-11 28-11 32 0-6-7-26-7-32 0Z" fill="#6b4727"/><circle cx="43" cy="53" r="2" fill="#2a1c12"/><circle cx="57" cy="53" r="2" fill="#2a1c12"/><path d="M45 63q5 4 10 0" stroke="#8a4b38" stroke-width="2" fill="none"/><path d="M73 34c14 2 20 18 15 40" stroke="#b98a4b" stroke-width="4" fill="none"/><path d="M73 34 85 72" stroke="#f0dcb0" stroke-width="1.5"/><path d="M22 92c8-6 18-8 28-8s20 2 28 8" stroke="#d9b45e" stroke-width="3" fill="none"/>`,
    quests: `<path d="M17 106c2-27 14-42 33-46 19 4 31 19 33 46Z" fill="#6b1f30"/><path d="M28 92c6 4 14 6 22 6s16-2 22-6" stroke="#d9b24c" stroke-width="4" fill="none"/><ellipse cx="50" cy="51" rx="18" ry="21" fill="#e8bb92"/><path d="M30 45c2-16 12-25 20-25s18 9 20 25c-4-8-10-13-20-13s-16 5-20 13Z" fill="#3c2419"/><path d="M37 62c8 7 18 7 26 0" stroke="#4a2c1a" stroke-width="4" fill="none"/><circle cx="43" cy="51" r="2.2" fill="#24140d"/><circle cx="57" cy="51" r="2.2" fill="#24140d"/><path d="M42 41q8-3 16 0" stroke="#3c2419" stroke-width="2.5" fill="none"/><path d="M77 96V34" stroke="#d9b24c" stroke-width="3"/><path d="M77 34h11l-4 7 4 7H77Z" fill="#d9b24c"/>`,
    garrick: `<path d="M16 106c2-27 14-42 34-46 20 4 32 19 34 46Z" fill="#3a2a1f"/><path d="M26 88c7 8 15 12 24 12s17-4 24-12l-5 14H31Z" fill="#6a655f"/><ellipse cx="50" cy="49" rx="18" ry="21" fill="#d9a178"/><path d="M31 40c4-13 34-13 38 0-7-6-31-6-38 0Z" fill="#3a2416"/><path d="M32 58c3 15 10 24 18 24s15-9 18-24c-5 8-11 12-18 12s-13-4-18-12Z" fill="#4b2f1c"/><circle cx="43" cy="48" r="2.2" fill="#23140c"/><circle cx="57" cy="48" r="2.2" fill="#23140c"/><path d="M40 38l6 2M60 38l-6 2" stroke="#2a1810" stroke-width="3"/>`,
    roland: `<path d="M14 106c3-28 15-43 36-47 21 4 33 19 36 47Z" fill="#214f9e"/><path d="M28 86c8 6 14 9 22 9s14-3 22-9l-3 20H31Z" fill="#aab6c2"/><path d="M26 44c0-17 10-29 24-29s24 12 24 29v9H26Z" fill="#9eabb8"/><path d="M50 15v34" stroke="#dbe4ec" stroke-width="4"/><path d="M31 43h38l-5 15H36Z" fill="#65717f"/><path d="M35 48h30v5H35Z" fill="#26323e"/><circle cx="43" cy="50" r="2" fill="#9fe8ff"/><circle cx="57" cy="50" r="2" fill="#9fe8ff"/><path d="M50 28l-7 9h14Z" fill="#d9b24c"/><path d="M78 60v46" stroke="#c9d3dd" stroke-width="4"/>`,
    archivist: `<path d="M15 106c3-29 15-44 35-48 20 4 32 19 35 48Z" fill="#3a2b66"/><path d="M28 86c8 6 14 9 22 9s14-3 22-9" stroke="#c9a44a" stroke-width="4" fill="none"/><path d="M27 38 50 12l23 26-9 19H36Z" fill="#4a3391"/><path d="M33 40h34l-4 10H37Z" fill="#c9a44a"/><ellipse cx="50" cy="53" rx="16" ry="19" fill="#e0c0a2"/><circle cx="43" cy="52" r="2" fill="#261b33"/><circle cx="57" cy="52" r="2" fill="#261b33"/><path d="M44 64q6 4 12 0" stroke="#8a6a52" stroke-width="2" fill="none"/><path d="M39 42c6-4 16-4 22 0" stroke="#8a8a86" stroke-width="3" fill="none"/><path d="M73 96l14-20 8 12-14 14Z" fill="#7254c9"/><path d="M77 96l12-16" stroke="#c9a44a" stroke-width="2"/>`,
    tech_vendor: `<path d="M18 106c2-25 12-39 32-43 20 4 30 18 32 43Z" fill="#2a6a7a"/><path d="M30 78h40l-5 28H35Z" fill="#1a3e49"/><rect x="28" y="22" width="44" height="42" rx="16" fill="#c8d6df"/><rect x="34" y="34" width="32" height="12" rx="5" fill="#0c1b21"/><circle cx="42" cy="40" r="3" fill="#5ff2ff"/><circle cx="58" cy="40" r="3" fill="#5ff2ff"/><path d="M50 22V10M42 12h16" stroke="#7df3ff" stroke-width="3"/><circle cx="50" cy="11" r="4" fill="#7df3ff"/><path d="M28 50h-7M72 50h7" stroke="#7df3ff" stroke-width="3"/><path d="M36 78h28" stroke="#5ff2ff" stroke-width="3"/>`,
    farmer_barnaby: `<path d="M16 106c2-26 14-41 34-45 20 4 32 19 34 45Z" fill="#8a6a3a"/><path d="M28 88c8 7 14 10 22 10s14-3 22-10l-4 14H32Z" fill="#c9b07a"/><ellipse cx="50" cy="50" rx="18" ry="21" fill="#dcae84"/><path d="M22 38c5-19 16-28 28-28s23 9 28 28H22Z" fill="#d6b76a"/><path d="M27 38q23-8 46 0" stroke="#7a5a2c" stroke-width="4" fill="none"/><path d="M34 60c4 13 10 20 16 20s12-7 16-20c-5 6-10 9-16 9s-11-3-16-9Z" fill="#6b4a2e"/><circle cx="43" cy="49" r="2.2" fill="#22160e"/><circle cx="57" cy="49" r="2.2" fill="#22160e"/><path d="M39 41l6 2M61 41l-6 2" stroke="#5a3e26" stroke-width="2.5"/><path d="M79 44v56" stroke="#9a7945" stroke-width="3"/><path d="M73 46q6-9 12 0" fill="none" stroke="#b9c6cc" stroke-width="3"/>`,
  };
  const body = busts[stationId] ?? `<path d="M18 106c2-26 14-41 32-45 18 4 30 19 32 45Z" fill="${color}"/><ellipse cx="50" cy="48" rx="17" ry="20" fill="#e2b48c"/><path d="M32 43c3-14 12-22 18-22s15 8 18 22c-5-8-11-11-18-11s-13 3-18 11Z" fill="#3c2a1e"/><circle cx="43" cy="50" r="2" fill="#24160e"/><circle cx="57" cy="50" r="2" fill="#24160e"/><path d="M44 61q6 4 12 0" stroke="#8a5544" stroke-width="2" fill="none"/>`;
  return `<svg class="dialogue-bust" viewBox="0 0 100 110" role="img" aria-label="Character portrait">${frame}${body}</svg>`;
}

const SERVICE_LINES: Record<string, string> = {
  dwarf_provisioner: "Hearth's warm and the packs are full. Cooked trout, berry pies, pickaxes, coal, torches - whatever the quarry crews need.",
  bank: 'Welcome to the Grand Bank Hall. Your vault is always safe here, friend.',
  bank_dwarf: 'The Dwarven Vault stands behind iron and stone. State your business and I will open the vault.',
  store: 'Welcome to my counter, friend. I stock Fishing Rods, Bronze Hatchets, Bronze Pickaxes, Arrows, and all the starter supplies you need before crossing the bridges.',
  mastery_vendor: 'Only veteran skillers may browse my racks. Every Level 50 Mastery Cape carries its own colour, trim, and passive perk.',
  slayer: 'The goblins and beasts beyond Whispering Woods grow bold. Ready for a contract?',
  slayerLocked: 'Slayer contracts are for proven defenders. Complete Vault & Vanguard for Captain Roland outside the Grand Bank Hall first, then come find me on the eastern edge of Whispering Woods.',
  thrain: "My smeltery burns hot day and night, and my anvil strikes true. Bring Mithril Bars and a Storm Core, and we will forge what the surface folk call impossible.",
  tech_vendor: 'Scrapyard Sanctuary is secure thanks to you, Riftwalker. The Cyber-Forge is yours to command.',
  garrickDone: "You've done Emberwood proud. The forge is always yours.",
  rolandDone: 'The bank vault and the roads are safe in your hands.',
  marenDone: 'Your aim is true and your hides well-cured. The lodge is always open to you.',
  aldricDone: 'Emberwood flourishes because of you. Rest by my range whenever you like.',
  vaelenDone: 'The Dimensional Rift Gate stands open. Travel to The Iron Lattice and find Unit K-9 "Kestrel" in Scrapyard Sanctuary.',
  trailhead_keeper: 'Welcome to the Forest Wayfarer Inn! Rest by the warm hearth as long as you need, and browse my provisions before you head deeper into the Whispering Woods.',
  waystation_smith: 'The Crossroads Smithy burns hot and the Rest Hall hearth is warm. Catch your breath by the fire, then take a look through my smithing supplies before you push north.',
};

let currentStation: StationKind | null = null;
let handlers: DialogueHandlers | null = null;
const dialogModalEl = dialogueOverlay.querySelector<HTMLElement>('.dialogue-modal');

/** Keeps page 1 to a short 1-2 sentence in-character hook. */
function greetingHook(def: QuestDef, view: QuestProgressView, locked: boolean): string {
  if (locked) return lockedText(def, view);
  const sentences = def.dialogue.match(/[^.!?]+[.!?]+/g) ?? [def.dialogue];
  const hook = sentences.slice(0, view.accepted ? 1 : 2).join(' ').trim();
  if (view.accepted && !view.complete) return `${hook} How goes your progress?`;
  return hook;
}

/** Short 1-sentence NPC prompt shown beside the Page 2 Quest Offer Card. */
function offerPrompt(view: QuestProgressView, locked: boolean): string {
  if (locked) return lockedText(view.def, view);
  if (view.complete) return 'You have done everything I asked. Shall we finish this?';
  if (view.accepted) return 'Here is how your progress stands. Keep at it, friend.';
  return 'Here is what I need from you. Will you take up the task?';
}
/** OSRS-style page step: greeting dialogue first, then Continue reveals quest details. */
let dialoguePage: 'greeting' | 'details' = 'greeting';

export function isNpcDialogueOpen(): boolean {
  return !dialogueOverlay.hidden;
}

export function closeNpcDialogue(resume = true): void {
  if (dialogueOverlay.hidden) return;
  dialogueOverlay.hidden = true;
  currentStation = null;
  dialoguePage = 'greeting';
  const callback = handlers?.onClose;
  handlers = null;
  callback?.(resume);
}

function hideForService(): void {
  dialogueOverlay.hidden = true;
  currentStation = null;
  dialoguePage = 'greeting';
  handlers = null;
}

function makeButton(label: string, kind: 'primary' | 'ghost', onClick?: () => void, disabled = false): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = kind === 'primary' ? 'btn btn-primary dialogue-btn dialogue-btn-primary' : 'btn dialogue-btn dialogue-btn-ghost';
  button.textContent = label;
  button.disabled = disabled;
  if (onClick && !disabled) button.addEventListener('click', onClick);
  return button;
}

function lockedText(def: QuestDef, view: QuestProgressView): string {
  void view;
  if (def.requires) {
    const previous = QUESTS.find((quest) => quest.id === def.requires);
    const previousClaimed = Boolean(appState.game?.questState.quests.find((quest) => quest.def.id === def.requires)?.claimed);
    if (!previousClaimed) return `Finish "${previous?.name ?? 'the previous quest'}" first, then we will speak of "${def.name}".`;
  }
  if (def.requiredLevel) {
    const label = def.requiredLevel.skill === 'combat' ? 'Combat' : SKILL_LABELS[def.requiredLevel.skill];
    if (def.giverStation === 'archivist') {
      return `The runes around this pedestal are stirring, but you are not ready. Reach ${label} Lv ${def.requiredLevel.level} and return to me for "${def.name}".`;
    }
    return `You are not synced with the Lattice yet. Reach ${label} Lv ${def.requiredLevel.level} and I will release "${def.name}".`;
  }
  return `"${def.name}" is not ready yet. Keep moving through the story and return when the trail leads back to me.`;
}

function renderDialogue(): void {
  if (!currentStation) return;
  const npc = NAMED_NPC_BY_STATION.get(currentStation);
  const station = STATION_BY_ID.get(currentStation);
  const game = appState.game;
  if (!npc || !station || !game) return;

  dialogueOverlay.hidden = false;
  dialogueOverlay.dataset.station = currentStation;
  dialoguePortrait.style.setProperty('--portrait-color', npc.portraitColor);
  dialoguePortrait.style.setProperty('--portrait-accent', npc.portraitAccent);
  const portraitUrl = getNpcPortrait(currentStation);
  if (portraitUrl) {
    dialoguePortrait.innerHTML = `<img class="dialogue-bust dialogue-portrait-img" src="${portraitUrl}" alt="Character portrait" draggable="false" />`;
  } else {
    dialoguePortrait.innerHTML = portraitBustSvg(currentStation, npc.portraitColor, npc.portraitAccent);
  }
  dialoguePortrait.classList.add('has-bust');
  dialoguePortrait.dataset.station = currentStation;
  dialogModalEl?.classList.toggle('page-details', dialoguePage === 'details');
  dialogueRole.textContent = npc.role;
  dialogueName.textContent = npc.name;
  dialogueQuest.hidden = true;
  dialogueObjectives.replaceChildren();
  dialogueRewards.replaceChildren();
  dialogueActions.replaceChildren();

  const state = game.questState;
  const views = QUESTS.filter((def) => def.giverStation === currentStation)
    .map((def) => state.quests.find((quest) => quest.def.id === def.id))
    .filter((view): view is QuestProgressView => Boolean(view));

  if (views.length === 0) {
    renderServiceDialogue(currentStation, game.questState.slayerUnlocked);
    return;
  }

  const selected =
    views.find((view) => view.complete) ??
    views.find((view) => view.accepted && !view.claimed) ??
    views.find((view) => view.available) ??
    null;
  const locked = selected ? null : views.find((view) => !view.claimed) ?? null;
  const view = selected ?? locked;
  if (!view) {
    const doneText = currentStation === 'archivist' ? SERVICE_LINES.vaelenDone : currentStation === 'tech_vendor' ? SERVICE_LINES.tech_vendor : SERVICE_LINES[currentStation] ?? 'Safe travels, friend.';
    dialogueText.textContent = doneText;
    if (currentStation === 'dwarf_provisioner') {
      dialogueActions.append(makeButton('Open Provisioner Shop', 'primary', () => {
        const callback = handlers?.onOpenService;
        hideForService();
        callback?.('dwarf_provisioner');
      }));
    }
    if (currentStation === 'tech_vendor') {
      dialogueActions.append(makeButton('Tech Wares', 'primary', () => {
        const callback = handlers?.onOpenService;
        hideForService();
        callback?.('tech_vendor');
      }));
    }
    dialogueActions.append(makeButton('Close', currentStation === 'dwarf_provisioner' || currentStation === 'tech_vendor' ? 'ghost' : 'primary', () => closeNpcDialogue(true)));
    return;
  }

  const def = view.def;
  const showDetails = dialoguePage === 'details' || view.complete;
  let text = def.dialogue;
  let badge = 'Available';
  let badgeClass = '';
  const actions: HTMLButtonElement[] = [];

  if (locked) {
    badge = 'Locked';
  } else if (view.complete) {
    badge = 'Ready to turn in';
    badgeClass = ' ready';
  } else if (view.accepted) {
    badge = `In progress · ${view.progress}/${view.target}`;
  } else {
    badge = 'Quest available';
  }

  // Page 1 is a short in-character hook only. Continue opens the Page 2
  // Quest Offer Card with the checklist, rewards and Accept / Not yet.
  if (showDetails) {
    text = offerPrompt(view, Boolean(locked));
  } else {
    text = greetingHook(def, view, Boolean(locked));
    if (!locked && view.accepted && view.def.autoGrant && view.progress === 0 && view.target > 0) {
      const grant = questGrantText(def);
      if (grant) text = `${text} (Tools given: ${grant})`;
    }
  }

  dialogueQuest.hidden = !showDetails;
  dialogueAct.textContent = def.act;
  dialogueQuestName.textContent = def.name;
  dialogueQuestState.className = `quest-badge${badgeClass}`;
  dialogueQuestState.textContent = badge;
  dialogueText.textContent = text;

  if (showDetails) {
    const objectiveItems: HTMLLIElement[] = [];
    for (const objective of view.objectives) {
      const li = document.createElement('li');
      li.className = objective.complete ? 'done' : '';
      const mark = document.createElement('span');
      mark.className = 'dialogue-obj-mark';
      mark.textContent = objective.complete ? '✓' : '○';
      const label = document.createElement('span');
      label.className = 'dialogue-obj-label';
      const showCount = view.accepted || view.complete;
      label.textContent = showCount
        ? `${objective.def.label} — ${objective.progress}/${objective.def.target}`
        : objective.def.label;
      li.append(mark, label);
      objectiveItems.push(li);
    }
    dialogueObjectives.append(...objectiveItems);

    const rewardParts = questRewardParts(def);
    const rewardLine = document.createElement('div');
    rewardLine.className = 'dialogue-reward-line';
    rewardLine.textContent = `Reward: ${rewardParts.join(' · ') || 'Story progression'}`;
    dialogueRewards.appendChild(rewardLine);
    const grant = questGrantText(def);
    if (grant && !view.accepted && !view.claimed) {
      const grantLine = document.createElement('div');
      grantLine.className = 'dialogue-grant-line';
      grantLine.textContent = `Given on accept: ${grant}`;
      dialogueRewards.appendChild(grantLine);
    }
    const unlocks = questUnlockParts(def);
    for (const unlockLine of unlocks) {
      const line = document.createElement('div');
      line.className = 'dialogue-unlock-line';
      line.textContent = `Unlocks: ${unlockLine}`;
      dialogueRewards.appendChild(line);
    }
  }

  if (showDetails && view.complete) {
    actions.push(makeButton('Complete Quest', 'primary', () => {
      if (!currentStation) return;
      if (game.completeQuest(def.id)) {
        dialoguePage = 'greeting';
        renderDialogue();
      }
    }));
  } else if (showDetails && !locked && !view.accepted && view.available) {
    actions.push(makeButton('Accept Quest', 'primary', () => {
      if (!currentStation) return;
      if (game.acceptQuest(def.id)) {
        dialoguePage = 'details';
        renderDialogue();
      }
    }));
  } else if (!showDetails) {
    actions.push(makeButton('Continue →', 'primary', () => {
      dialoguePage = 'details';
      renderDialogue();
      dialogueActions.querySelector('button')?.focus();
    }));
  }

  if (currentStation === 'dwarf_provisioner') {
    actions.push(makeButton('Open Provisioner Shop', 'ghost', () => {
      const callback = handlers?.onOpenService;
      hideForService();
      callback?.('dwarf_provisioner');
    }));
  }
  if (currentStation === 'tech_vendor') {
    actions.push(makeButton('Tech Wares', 'ghost', () => {
      const callback = handlers?.onOpenService;
      hideForService();
      callback?.('tech_vendor');
    }));
  }
  const notYet = makeButton('Not yet', showDetails && actions.length === 0 ? 'primary' : 'ghost', () => closeNpcDialogue(true));
  actions.push(notYet);
  dialogueActions.append(...actions);
}

function renderServiceDialogue(stationId: StationKind, slayerUnlocked: boolean): void {
  const game = appState.game;
  if (!game) return;
  const buttons: HTMLButtonElement[] = [];
  const openService = (target: StationKind): void => {
    const callback = handlers?.onOpenService;
    hideForService();
    callback?.(target);
  };
  if (stationId === 'dwarf_provisioner') {
    dialogueText.textContent = SERVICE_LINES.dwarf_provisioner;
    buttons.push(makeButton('Open Provisioner Shop', 'primary', () => openService('dwarf_provisioner')));
  } else if (stationId === 'bank' || stationId === 'bank_dwarf' || stationId === 'trailhead_bank') {
    dialogueText.textContent = SERVICE_LINES[stationId] ?? SERVICE_LINES.bank;
    buttons.push(makeButton('Open Bank Vault', 'primary', () => openService(stationId)));
  } else if (stationId === 'store') {
    dialogueText.textContent = SERVICE_LINES.store;
    buttons.push(makeButton('Browse Wares', 'primary', () => openService('store')));
  } else if (stationId === 'trailhead_keeper' || stationId === 'waystation_smith') {
    dialogueText.textContent = SERVICE_LINES[stationId];
    buttons.push(makeButton(stationId === 'trailhead_keeper' ? 'Browse Provisions' : 'Browse Smith Supplies', 'primary', () => openService(stationId)));
  } else if (stationId === 'mastery_vendor') {
    dialogueText.textContent = SERVICE_LINES.mastery_vendor;
    buttons.push(makeButton('Mastery Capes', 'primary', () => openService('mastery_vendor')));
  } else if (stationId === 'slayer') {
    dialogueText.textContent = slayerUnlocked ? SERVICE_LINES.slayer : SERVICE_LINES.slayerLocked;
    if (slayerUnlocked) buttons.push(makeButton('Slayer Tasks', 'primary', () => openService('slayer')));
    else buttons.push(makeButton('Slayer Tasks locked', 'primary', undefined, true));
  } else if (stationId === 'thrain') {
    dialogueText.textContent = SERVICE_LINES.thrain;
    buttons.push(makeButton('Open Forge Hall', 'primary', () => openService('dwarf_anvil')));
  } else if (stationId === 'tech_vendor') {
    dialogueText.textContent = SERVICE_LINES.tech_vendor;
    buttons.push(makeButton('Browse Tech Wares', 'primary', () => openService('tech_vendor')));
  } else {
    const doneText = SERVICE_LINES[`${stationId}Done`] ?? 'Safe travels, friend.';
    dialogueText.textContent = doneText;
  }
  buttons.push(makeButton('Close', buttons.length === 0 ? 'primary' : 'ghost', () => closeNpcDialogue(true)));
  dialogueActions.append(...buttons);
}

/** Opens the mobile-friendly RPG dialogue modal for one of the ten named NPCs. */
export function openNpcDialogue(stationId: StationKind, nextHandlers: DialogueHandlers): void {
  if (!NAMED_NPC_BY_STATION.has(stationId)) return;
  currentStation = stationId;
  dialoguePage = 'greeting';
  handlers = nextHandlers;
  renderDialogue();
  const primary = dialogueActions.querySelector('button');
  primary?.focus();
}
