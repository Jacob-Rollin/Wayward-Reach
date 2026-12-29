// F2 non-destructive World Override Editor: free-fly camera, selection,
// ground dragging, 15-degree rotation, hide/reset and a prefab placement palette.
import * as THREE from 'three';
import { FORAGE_INFO, type ForageField, type ForageNode } from '../game/ForageField';
import type { InputManager } from '../game/Input';
import type { ResourceNode, World } from '../game/World';
import { MAP_HALF } from '../game/config';
import { getTerrainHeight } from '../world/terrain';
import {
  clearLocalOverrides,
  downloadOverridesFile,
  getActiveOverrides,
  saveLocalOverrides,
  type AddedOverride,
  type WorldOverrides,
} from './worldOverrides';

const ROTATE_STEP = Math.PI / 12; // 15 degrees
const GOLD = 0xffd76a;

export interface WorldEditorHost {
  canvas: HTMLCanvasElement;
  camera: THREE.PerspectiveCamera;
  scene: THREE.Scene;
  world: World;
  forage: ForageField;
  input: InputManager;
  canEnter: () => boolean;
  notify?: (message: string) => void;
}

interface Selectable {
  kind: 'node' | 'prop' | 'forage';
  label: string;
  x: number;
  z: number;
  rotY: number;
  node?: ResourceNode;
  forageNode?: ForageNode;
  uid?: string;
}

interface PaletteItem {
  prefab: string;
  label: string;
}

interface PaletteGroup {
  id: string;
  label: string;
  items: PaletteItem[];
}

const PALETTE: PaletteGroup[] = [
  {
    id: 'trees',
    label: 'Trees',
    items: [
      { prefab: 'tree:oak', label: 'Oak' },
      { prefab: 'tree:pine', label: 'Pine' },
      { prefab: 'tree:birch', label: 'Birch' },
      { prefab: 'tree:willow', label: 'Willow' },
      { prefab: 'tree:magic', label: 'Magic' },
      { prefab: 'tree:yew', label: 'Yew' },
      { prefab: 'tree:normal', label: 'Normal' },
    ],
  },
  {
    id: 'ore',
    label: 'Ore',
    items: [
      { prefab: 'ore:copper', label: 'Copper' },
      { prefab: 'ore:tin', label: 'Tin' },
      { prefab: 'ore:iron', label: 'Iron' },
      { prefab: 'ore:coal', label: 'Coal' },
      { prefab: 'ore:mithril', label: 'Mithril' },
      { prefab: 'ore:runite', label: 'Runite' },
      { prefab: 'ore:titanium', label: 'Titanium' },
      { prefab: 'ore:aether', label: 'Aether' },
    ],
  },
  {
    id: 'bushes',
    label: 'Bushes',
    items: [
      { prefab: 'bush:redberries', label: 'Redberry Bush' },
      { prefab: 'bush:glowberry', label: 'Glowberry Bush' },
      { prefab: 'bush:sunberry', label: 'Sunberry Bush' },
      { prefab: 'bush:starberry', label: 'Starberry Bush' },
      { prefab: 'bush:duskberry', label: 'Duskberry Bush' },
      { prefab: 'bush:frostberry', label: 'Frostberry Bush' },
    ],
  },
  {
    id: 'props',
    label: 'Props',
    items: [
      { prefab: 'fence', label: 'Fence' },
      { prefab: 'lamp', label: 'Streetlamp' },
      { prefab: 'bridge', label: 'Bridge' },
      { prefab: 'prop:crate', label: 'Crate' },
      { prefab: 'prop:barrel', label: 'Barrel' },
      { prefab: 'prop:bench', label: 'Bench' },
      { prefab: 'prop:chest', label: 'Chest' },
      { prefab: 'prop:tent', label: 'Tent' },
      { prefab: 'prop:signpost', label: 'Signpost' },
      { prefab: 'prop:pillar', label: 'Stone Pillar' },
      { prefab: 'prop:well', label: 'Well' },
    ],
  },
];

function labelForPrefab(prefab: string): string {
  for (const group of PALETTE) {
    const hit = group.items.find((item) => item.prefab === prefab);
    if (hit) return hit.label;
  }
  return prefab;
}

function cloneOverrides(source: WorldOverrides): WorldOverrides {
  return {
    version: 1,
    moved: Object.fromEntries(Object.entries(source.moved).map(([id, value]) => [id, { ...value }])),
    hidden: [...source.hidden],
    added: source.added.map((item) => ({ ...item })),
  };
}

function makeButton(text: string, className = 'wr-ed-btn'): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = className;
  button.textContent = text;
  button.addEventListener('click', () => button.blur());
  return button;
}

export class WorldEditor {
  private readonly host: WorldEditorHost;
  private readonly input: InputManager;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly scene: THREE.Scene;
  private readonly world: World;
  private readonly forage: ForageField;
  private readonly canvas: HTMLCanvasElement;

  private readonly overrides: WorldOverrides = cloneOverrides(getActiveOverrides());
  private readonly originalAdded = new Map<string, { x: number; z: number; rotY: number }>();

  active = false;
  private keys = new Set<string>();
  private flyPos = new THREE.Vector3();
  private yaw = 0;
  private pitch = 0;
  private flySpeed = 9;

  private selection: Selectable | null = null;
  private placementPrefab: string | null = null;
  private placementRot = 0;
  private pointerX = 0;
  private pointerY = 0;
  private pointerInside = false;
  private groundX = 0;
  private groundZ = 0;
  private dragging: { offsetX: number; offsetZ: number } | null = null;
  private dragMoved = false;
  private rightDrag: { startX: number; startY: number; moved: boolean } | null = null;
  private downOnSelection = false;
  private downX = 0;
  private downY = 0;

  private readonly raycaster = new THREE.Raycaster();
  private readonly ndc = new THREE.Vector2();
  private readonly scratch = new THREE.Vector3();
  private readonly scratchB = new THREE.Vector3();

  private readonly ring: THREE.Mesh;
  private readonly ghost: THREE.Group;
  private ghostPrefab: string | null = null;

  private readonly launcher: HTMLButtonElement;
  private readonly panel: HTMLDivElement;
  private readonly statusEl: HTMLDivElement;
  private readonly selectionBox: HTMLDivElement;
  private readonly selectionLabel: HTMLSpanElement;
  private readonly selectionMeta: HTMLSpanElement;
  private readonly paletteEl: HTMLDivElement;
  private readonly tabsEl: HTMLDivElement;
  private activeTab = 'trees';

  constructor(host: WorldEditorHost) {
    this.host = host;
    this.input = host.input;
    this.camera = host.camera;
    this.scene = host.scene;
    this.world = host.world;
    this.forage = host.forage;
    this.canvas = host.canvas;

    const ringMat = new THREE.MeshBasicMaterial({
      color: GOLD,
      transparent: true,
      opacity: 0.95,
      side: THREE.DoubleSide,
      depthWrite: false,
      toneMapped: false,
    });
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.92, 1.08, 40), ringMat);
    this.ring.rotation.x = -Math.PI / 2;
    this.ring.visible = false;
    this.ring.renderOrder = 6;
    this.scene.add(this.ring);
    this.ghost = new THREE.Group();
    this.ghost.visible = false;
    this.scene.add(this.ghost);

    this.launcher = makeButton('F2 · World Editor', 'wr-ed-launcher');
    this.launcher.title = 'Open the World Override Editor (overworld only)';
    this.launcher.addEventListener('click', () => {
      this.launcher.blur();
      this.toggle();
    });
    document.body.appendChild(this.launcher);

    this.panel = document.createElement('div');
    this.panel.className = 'wr-ed-panel';
    this.panel.style.display = 'none';

    const header = document.createElement('div');
    header.className = 'wr-ed-header';
    const title = document.createElement('strong');
    title.textContent = 'World Override Editor';
    const exitBtn = makeButton('Exit (F2)', 'wr-ed-close');
    exitBtn.addEventListener('click', () => this.deactivate());
    header.append(title, exitBtn);

    this.statusEl = document.createElement('div');
    this.statusEl.className = 'wr-ed-status';
    this.statusEl.textContent = 'Ready — select an object or choose something to place.';

    this.selectionBox = document.createElement('div');
    this.selectionBox.className = 'wr-ed-selection';
    this.selectionBox.style.display = 'none';
    const selHeader = document.createElement('div');
    selHeader.className = 'wr-ed-selection-head';
    this.selectionLabel = document.createElement('span');
    this.selectionLabel.className = 'wr-ed-selection-name';
    this.selectionMeta = document.createElement('span');
    this.selectionMeta.className = 'wr-ed-selection-meta';
    selHeader.append(this.selectionLabel, this.selectionMeta);
    const selButtons = document.createElement('div');
    selButtons.className = 'wr-ed-row';
    const rotLeft = makeButton('⟲ −15°');
    rotLeft.addEventListener('click', () => this.rotateSelection(-ROTATE_STEP));
    const rotRight = makeButton('⟳ +15°');
    rotRight.addEventListener('click', () => this.rotateSelection(ROTATE_STEP));
    const resetBtn = makeButton('Reset (Z)');
    resetBtn.addEventListener('click', () => this.resetSelection());
    const deleteBtn = makeButton('Remove (Del)', 'wr-ed-btn wr-ed-danger');
    deleteBtn.addEventListener('click', () => this.deleteSelection());
    const deselectBtn = makeButton('Deselect (Esc)');
    deselectBtn.addEventListener('click', () => this.setSelection(null));
    selButtons.append(rotLeft, rotRight, resetBtn, deleteBtn, deselectBtn);
    this.selectionBox.append(selHeader, selButtons);

    const addTitle = document.createElement('div');
    addTitle.className = 'wr-ed-section-title';
    addTitle.textContent = 'Add Object — click item, then click the ground';
    this.tabsEl = document.createElement('div');
    this.tabsEl.className = 'wr-ed-tabs';
    for (const group of PALETTE) {
      const tab = makeButton(group.label, 'wr-ed-tab');
      tab.dataset.group = group.id;
      tab.addEventListener('click', () => {
        this.activeTab = group.id;
        this.renderPalette();
      });
      this.tabsEl.appendChild(tab);
    }
    this.paletteEl = document.createElement('div');
    this.paletteEl.className = 'wr-ed-palette';

    const help = document.createElement('div');
    help.className = 'wr-ed-help';
    help.innerHTML =
      '<b>Fly</b> WASD · Q/E down/up · Shift fast · Wheel speed<br>' +
      '<b>Look</b> Right-drag<br>' +
      '<b>Edit</b> Left-click select · Drag object or ground to move<br>' +
      'R rotate 15° · Delete remove · Z reset · Esc cancel<br>' +
      '<span class="wr-ed-muted">Added trees/ore keep harvesting + collision. Bushes keep harvesting. Changes autosave locally.</span>';

    const footer = document.createElement('div');
    footer.className = 'wr-ed-footer';
    const downloadBtn = makeButton('Download world_overrides.json', 'wr-ed-btn wr-ed-primary');
    downloadBtn.addEventListener('click', () => {
      downloadOverridesFile(this.overrides);
      this.setStatus('Downloaded world_overrides.json — put it in public/maps/ to publish.');
    });
    const resetAll = makeButton('Reset All Overrides', 'wr-ed-btn wr-ed-danger');
    resetAll.addEventListener('click', () => {
      if (!window.confirm('Reset all local editor overrides and reload the page? (The base world_overrides.json file stays.)')) return;
      clearLocalOverrides();
      window.location.reload();
    });
    footer.append(downloadBtn, resetAll);

    this.panel.append(
      header,
      this.statusEl,
      this.selectionBox,
      addTitle,
      this.tabsEl,
      this.paletteEl,
      help,
      footer,
    );
    document.body.appendChild(this.panel);

    window.addEventListener('keydown', this.onKeyDown, true);
    window.addEventListener('keyup', this.onKeyUp, true);
    window.addEventListener('blur', this.onWindowBlur);
    this.canvas.addEventListener('pointerdown', this.onPointerDown, true);
    this.canvas.addEventListener('pointermove', this.onPointerMove, true);
    this.canvas.addEventListener('pointerup', this.onPointerUp, true);
    this.canvas.addEventListener('pointercancel', this.onPointerUp, true);
    this.canvas.addEventListener('wheel', this.onWheel, { capture: true, passive: false });
    this.canvas.addEventListener('contextmenu', this.onContextMenu, true);
    this.renderPalette();
  }

  // ---------------------------------------------------------------------------
  // UI
  // ---------------------------------------------------------------------------

  private setStatus(message: string): void {
    this.statusEl.textContent = message;
  }

  private renderPalette(): void {
    for (const tab of Array.from(this.tabsEl.children)) {
      const el = tab as HTMLButtonElement;
      el.classList.toggle('is-active', el.dataset.group === this.activeTab);
    }
    this.paletteEl.replaceChildren();
    const group = PALETTE.find((g) => g.id === this.activeTab) ?? PALETTE[0];
    for (const item of group.items) {
      const button = makeButton(item.label, 'wr-ed-item');
      button.dataset.prefab = item.prefab;
      button.classList.toggle('is-active', this.placementPrefab === item.prefab);
      button.addEventListener('click', () => this.startPlacement(item.prefab));
      this.paletteEl.appendChild(button);
    }
  }

  private refreshSelectionUi(): void {
    const sel = this.selection;
    if (!sel) {
      this.selectionBox.style.display = 'none';
      this.ring.visible = false;
      return;
    }
    this.selectionBox.style.display = 'block';
    this.selectionLabel.textContent = sel.label;
    const deg = Math.round((((sel.rotY * 180) / Math.PI) % 360 + 360) % 360);
    this.selectionMeta.textContent = `${sel.x.toFixed(1)}, ${sel.z.toFixed(1)} · ${deg}°`;
    this.ring.visible = true;
    this.ring.position.set(sel.x, getTerrainHeight(sel.x, sel.z) + 0.07, sel.z);
  }

  // ---------------------------------------------------------------------------
  // Activation / free-fly camera
  // ---------------------------------------------------------------------------

  toggle(): void {
    if (this.active) this.deactivate();
    else this.activate();
  }

  activate(): void {
    if (this.active) return;
    if (!this.host.canEnter()) {
      this.host.notify?.('Enter the overworld first to use the World Editor (not in dungeons or the Iron Lattice).');
      return;
    }
    this.active = true;
    this.input.gameplayEnabled = false;
    this.input.clearGameplayState?.();
    this.world.setEditorPaused(true);
    this.world.refreshEditorSpatialIndexes();
    this.flyPos.copy(this.camera.position);
    this.camera.getWorldDirection(this.scratch);
    const dir = this.scratch;
    this.pitch = Math.asin(Math.max(-1, Math.min(1, dir.y)));
    this.yaw = Math.atan2(-dir.x, -dir.z);
    this.keys.clear();
    this.placementPrefab = null;
    this.placementRot = 0;
    this.selection = null;
    this.dragging = null;
    this.rightDrag = null;
    this.ghost.visible = false;
    this.originalAdded.clear();
    for (const prop of this.world.editorAddedPropInfos()) {
      this.originalAdded.set(prop.uid, { x: prop.x, z: prop.z, rotY: prop.rotY });
    }
    for (const info of this.world.getEditorNodeInfos()) {
      if (info.addedUid) this.originalAdded.set(info.addedUid, { x: info.x, z: info.z, rotY: info.rotY });
    }
    for (const node of this.forage.editorNodes()) {
      const uid = this.forage.editorPlacedUid(node);
      if (uid) this.originalAdded.set(uid, { x: node.x, z: node.z, rotY: node.rot });
    }
    this.panel.style.display = 'flex';
    this.launcher.style.display = 'none';
    this.renderPalette();
    this.refreshSelectionUi();
    this.updateGhostFromPointer();
    this.setStatus('Editor active — click any tree, ore, bush or added prop to edit it.');
    this.updateCursor();
  }

  deactivate(): void {
    if (!this.active) return;
    this.active = false;
    this.keys.clear();
    this.dragging = null;
    this.rightDrag = null;
    this.placementPrefab = null;
    this.setSelection(null);
    this.ghost.visible = false;
    this.panel.style.display = 'none';
    this.launcher.style.display = '';
    this.world.setEditorPaused(false);
    this.input.gameplayEnabled = true;
    this.input.clearGameplayState?.();
    this.updateCursor();
  }

  /** Called every frame by Game while active. */
  update(dt: number): void {
    if (!this.active) return;
    const forward = this.scratch.set(
      -Math.sin(this.yaw) * Math.cos(this.pitch),
      Math.sin(this.pitch),
      -Math.cos(this.yaw) * Math.cos(this.pitch),
    );
    const flatForward = this.scratchB.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    let moveX = 0;
    let moveY = 0;
    let moveZ = 0;
    if (this.keys.has('KeyW')) { moveX += flatForward.x; moveZ += flatForward.z; }
    if (this.keys.has('KeyS')) { moveX -= flatForward.x; moveZ -= flatForward.z; }
    if (this.keys.has('KeyD')) { moveX += right.x; moveZ += right.z; }
    if (this.keys.has('KeyA')) { moveX -= right.x; moveZ -= right.z; }
    if (this.keys.has('KeyE')) moveY += 1;
    if (this.keys.has('KeyQ')) moveY -= 1;
    if (moveX !== 0 || moveY !== 0 || moveZ !== 0) {
      const len = Math.hypot(moveX, moveY, moveZ) || 1;
      const speed = this.flySpeed * (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') ? 2.6 : 1);
      this.flyPos.x += (moveX / len) * speed * dt;
      this.flyPos.y = Math.max(0.4, this.flyPos.y + (moveY / len) * speed * dt);
      this.flyPos.z += (moveZ / len) * speed * dt;
      if (this.placementPrefab) this.updateGhostFromPointer();
    }
    this.camera.position.copy(this.flyPos);
    this.scratchB.set(forward.x, forward.y, forward.z);
    this.camera.lookAt(this.scratch.copy(this.flyPos).add(this.scratchB));
    this.camera.updateMatrixWorld();
    if (this.selection) {
      const pulse = 0.94 + 0.06 * Math.sin(performance.now() / 180);
      this.ring.scale.setScalar(pulse);
      this.ring.position.set(this.selection.x, getTerrainHeight(this.selection.x, this.selection.z) + 0.07, this.selection.z);
    }
  }

  // ---------------------------------------------------------------------------
  // Input
  // ---------------------------------------------------------------------------

  private onWindowBlur = (): void => {
    this.keys.clear();
    this.dragging = null;
    this.rightDrag = null;
  };

  private onKeyDown = (event: KeyboardEvent): void => {
    if (event.code === 'F2') {
      event.preventDefault();
      event.stopImmediatePropagation();
      if (event.repeat) return;
      this.toggle();
      return;
    }
    if (!this.active) return;
    if (this.isTypingTarget(event.target)) return;
    // Allow browser devtools/reload shortcuts; block gameplay keys completely.
    if (event.code === 'F5' || event.code === 'F12' || (event.ctrlKey && event.code === 'KeyR')) return;
    if (event.code === 'KeyW' || event.code === 'KeyA' || event.code === 'KeyS' || event.code === 'KeyD'
      || event.code === 'KeyQ' || event.code === 'KeyE' || event.code === 'ShiftLeft' || event.code === 'ShiftRight') {
      this.keys.add(event.code);
      event.preventDefault();
      event.stopImmediatePropagation();
      return;
    }
    if (event.code === 'KeyR' || event.code === 'Delete' || event.code === 'Backspace' || event.code === 'KeyZ' || event.code === 'Escape') {
      event.preventDefault();
      event.stopImmediatePropagation();
      if (event.repeat) return;
      if (event.code === 'KeyR') {
        if (this.placementPrefab) {
          this.placementRot = this.normalizeAngle(this.placementRot + ROTATE_STEP);
          this.updateGhostTransform();
          this.setStatus(`Rotation ${Math.round((this.placementRot * 180) / Math.PI)}° — click to place.`);
        } else {
          this.rotateSelection(ROTATE_STEP);
        }
      } else if (event.code === 'Delete' || event.code === 'Backspace') {
        this.deleteSelection();
      } else if (event.code === 'KeyZ') {
        this.resetSelection();
      } else if (event.code === 'Escape') {
        if (this.placementPrefab) this.cancelPlacement();
        else if (this.selection) this.setSelection(null);
      }
      return;
    }
    // Swallow every other key (attacks, ration, interact, etc.) while editing.
    event.preventDefault();
    event.stopImmediatePropagation();
  };

  private onKeyUp = (event: KeyboardEvent): void => {
    this.keys.delete(event.code);
    if (!this.active) return;
    event.preventDefault();
    event.stopImmediatePropagation();
  };

  private isTypingTarget(target: EventTarget | null): boolean {
    if (!(target instanceof HTMLElement)) return false;
    const tag = target.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
  }

  private onContextMenu = (event: MouseEvent): void => {
    if (!this.active) return;
    event.preventDefault();
    event.stopImmediatePropagation();
  };

  private onWheel = (event: WheelEvent): void => {
    if (!this.active) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    this.flySpeed = Math.max(2.5, Math.min(40, this.flySpeed * (event.deltaY > 0 ? 0.85 : 1.18)));
    this.setStatus(`Fly speed ${this.flySpeed.toFixed(1)}`);
  };

  private updatePointer(event: PointerEvent): void {
    const rect = this.canvas.getBoundingClientRect();
    this.pointerX = event.clientX - rect.left;
    this.pointerY = event.clientY - rect.top;
    this.ndc.set((this.pointerX / Math.max(1, rect.width)) * 2 - 1, -(this.pointerY / Math.max(1, rect.height)) * 2 + 1);
  }

  private onPointerDown = (event: PointerEvent): void => {
    if (!this.active) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    this.updatePointer(event);
    this.pointerInside = true;
    try {
      this.canvas.setPointerCapture(event.pointerId);
    } catch {
      // Pointer capture is optional.
    }
    if (event.button === 2) {
      this.rightDrag = { startX: event.clientX, startY: event.clientY, moved: false };
      return;
    }
    if (event.button !== 0) return;
    this.downX = event.clientX;
    this.downY = event.clientY;
    this.dragMoved = false;
    if (this.placementPrefab) {
      const point = this.groundPoint();
      if (point) this.placeAt(point.x, point.z);
      return;
    }
    const hit = this.pick(event);
    if (hit) {
      this.setSelection(hit);
      this.downOnSelection = true;
      const point = this.groundPoint();
      if (point) {
        this.dragging = { offsetX: hit.x - point.x, offsetZ: hit.z - point.z };
        this.updateCursor('grabbing');
      }
      return;
    }
    this.downOnSelection = false;
    if (this.selection) {
      // Drag on the ground moves the current selection without a jump.
      const point = this.groundPoint();
      if (point) {
        this.dragging = { offsetX: this.selection.x - point.x, offsetZ: this.selection.z - point.z };
        this.updateCursor('grabbing');
      }
    }
  };

  private onPointerMove = (event: PointerEvent): void => {
    if (!this.active) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    const prevX = this.pointerX;
    const prevY = this.pointerY;
    this.updatePointer(event);
    this.pointerInside = true;
    if (this.rightDrag) {
      const dx = event.clientX - this.rightDrag.startX;
      const dy = event.clientY - this.rightDrag.startY;
      if (Math.hypot(dx, dy) > 4) this.rightDrag.moved = true;
      if (this.rightDrag.moved) {
        const mx = event.movementX || (this.pointerX - prevX);
        const my = event.movementY || (this.pointerY - prevY);
        this.yaw -= mx * 0.0042;
        this.pitch = Math.max(-1.35, Math.min(1.35, this.pitch - my * 0.0042));
      }
      return;
    }
    if (this.dragging && this.selection) {
      if (Math.hypot(event.clientX - this.downX, event.clientY - this.downY) >= 3) this.dragMoved = true;
      if (!this.dragMoved) return;
      const point = this.groundPoint();
      if (point) {
        const x = point.x + this.dragging.offsetX;
        const z = point.z + this.dragging.offsetZ;
        this.applySelectionTransform(x, z, this.selection.rotY);
        this.setStatus(`Moving ${this.selection.label} → ${x.toFixed(1)}, ${z.toFixed(1)} (release to save)`);
      }
      return;
    }
    if (this.placementPrefab) this.updateGhostFromPointer();
    else this.updateHoverCursor();
  };

  private onPointerUp = (event: PointerEvent): void => {
    if (!this.active) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    this.updatePointer(event);
    try {
      if (this.canvas.hasPointerCapture(event.pointerId)) this.canvas.releasePointerCapture(event.pointerId);
    } catch {
      // Ignore capture release failures.
    }
    if (event.button === 2) {
      const wasDrag = this.rightDrag?.moved ?? false;
      this.rightDrag = null;
      if (!wasDrag && this.placementPrefab) this.cancelPlacement();
      return;
    }
    if (event.button !== 0) return;
    if (this.dragging) {
      const moved = this.dragMoved;
      const startedOnSelection = this.downOnSelection;
      this.dragging = null;
      this.dragMoved = false;
      this.downOnSelection = false;
      if (moved) {
        this.commitSelection(true);
        this.setStatus(`Saved ${this.selection?.label ?? 'object'} — autosaved.`);
      } else if (!startedOnSelection) {
        // A plain click on empty ground clears the selection.
        this.setSelection(null);
      }
      this.updateCursor();
      return;
    }
    if (this.downOnSelection) {
      this.downOnSelection = false;
      return;
    }
  };

  // ---------------------------------------------------------------------------
  // Ray / picking helpers
  // ---------------------------------------------------------------------------

  /** Ground-plane point under the current pointer, clamped inside the world. */
  private groundPoint(): { x: number; z: number } | null {
    this.raycaster.setFromCamera(this.ndc, this.camera);
    const origin = this.raycaster.ray.origin;
    const direction = this.raycaster.ray.direction;
    if (Math.abs(direction.y) < 1e-5) return null;
    const t = -origin.y / direction.y;
    if (t <= 0 || t > 600) return null;
    const limit = MAP_HALF - 4;
    const x = Math.max(-limit, Math.min(limit, origin.x + direction.x * t));
    const z = Math.max(-limit, Math.min(limit, origin.z + direction.z * t));
    return { x, z };
  }

  private updateGhostFromPointer(): void {
    if (!this.active || !this.placementPrefab) {
      this.ghost.visible = false;
      return;
    }
    const point = this.groundPoint();
    if (point) {
      this.groundX = point.x;
      this.groundZ = point.z;
    }
    this.updateGhostTransform();
  }

  private updateGhostTransform(): void {
    if (!this.placementPrefab) {
      this.ghost.visible = false;
      return;
    }
    if (this.ghostPrefab !== this.placementPrefab) {
      this.ghostPrefab = this.placementPrefab;
      this.ghost.clear();
      for (const child of this.buildGhostMeshes(this.placementPrefab)) this.ghost.add(child);
    }
    this.ghost.visible = true;
    this.ghost.position.set(this.groundX, getTerrainHeight(this.groundX, this.groundZ) + 0.05, this.groundZ);
    this.ghost.rotation.y = this.placementRot;
  }

  private buildGhostMeshes(prefab: string): THREE.Object3D[] {
    const mat = new THREE.MeshBasicMaterial({
      color: GOLD,
      transparent: true,
      opacity: 0.5,
      depthWrite: false,
      toneMapped: false,
    });
    const parts: THREE.Object3D[] = [];
    const add = (geo: THREE.BufferGeometry, x: number, y: number, z: number): void => {
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(x, y, z);
      parts.push(mesh);
    };
    const ringMat = new THREE.MeshBasicMaterial({ color: GOLD, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false, toneMapped: false });
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.75, 0.92, 32), ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.03;
    parts.push(ring);

    if (prefab.startsWith('tree:')) {
      add(new THREE.CylinderGeometry(0.22, 0.34, 2.2, 6), 0, 1.1, 0);
      add(new THREE.ConeGeometry(1.55, 3.8, 8), 0, 3.85, 0);
    } else if (prefab.startsWith('ore:')) {
      add(new THREE.DodecahedronGeometry(0.95, 0), 0, 0.7, 0);
    } else if (prefab.startsWith('bush:')) {
      add(new THREE.SphereGeometry(0.62, 8, 6), 0, 0.48, 0);
    } else if (prefab === 'fence') {
      add(new THREE.BoxGeometry(2.45, 0.12, 0.12), 0, 0.5, 0);
      add(new THREE.BoxGeometry(2.45, 0.12, 0.12), 0, 0.88, 0);
      add(new THREE.BoxGeometry(0.18, 1.1, 0.18), -1.15, 0.55, 0);
      add(new THREE.BoxGeometry(0.18, 1.1, 0.18), 1.15, 0.55, 0);
    } else if (prefab === 'lamp') {
      add(new THREE.CylinderGeometry(0.08, 0.1, 3.1, 6), 0, 1.55, 0);
      add(new THREE.BoxGeometry(0.32, 0.4, 0.32), 0.42, 3.0, 0);
    } else if (prefab === 'bridge') {
      add(new THREE.BoxGeometry(3.3, 0.16, 6.0), 0, 0.15, 0);
      add(new THREE.BoxGeometry(0.14, 0.5, 5.8), -1.55, 0.7, 0);
      add(new THREE.BoxGeometry(0.14, 0.5, 5.8), 1.55, 0.7, 0);
    } else if (prefab === 'prop:tent') {
      add(new THREE.ConeGeometry(1.7, 2.5, 4), 0, 1.25, 0);
    } else if (prefab === 'prop:well') {
      add(new THREE.CylinderGeometry(1.25, 1.35, 1.0, 10), 0, 0.5, 0);
    } else if (prefab === 'prop:pillar' || prefab === 'prop:signpost') {
      add(new THREE.BoxGeometry(0.5, prefab === 'prop:pillar' ? 2.35 : 2.6, 0.5), 0, prefab === 'prop:pillar' ? 1.18 : 1.3, 0);
    } else if (prefab === 'prop:bench') {
      add(new THREE.BoxGeometry(1.7, 0.55, 0.55), 0, 0.28, 0);
    } else if (prefab === 'prop:crate' || prefab === 'prop:chest') {
      add(new THREE.BoxGeometry(0.9, 0.75, 0.75), 0, 0.38, 0);
    } else if (prefab === 'prop:barrel') {
      add(new THREE.CylinderGeometry(0.42, 0.45, 0.92, 8), 0, 0.46, 0);
    } else {
      add(new THREE.BoxGeometry(0.9, 0.9, 0.9), 0, 0.45, 0);
    }
    return parts;
  }

  private pick(event: PointerEvent): Selectable | null {
    const rect = this.canvas.getBoundingClientRect();
    const mx = event.clientX - rect.left;
    const my = event.clientY - rect.top;
    let best: Selectable | null = null;
    let bestScore = Infinity;

    this.raycaster.setFromCamera(this.ndc, this.camera);

    // Added props: exact raycast against their meshes.
    const props = this.world.editorAddedPropInfos();
    if (props.length > 0) {
      const hits = this.raycaster.intersectObjects(props.map((p) => p.root), true);
      for (const hit of hits) {
        if (!hit.object.visible) continue;
        let root: THREE.Object3D | null = hit.object;
        while (root && !props.some((p) => p.root === root)) root = root.parent;
        const info = props.find((p) => p.root === root);
        if (!info) continue;
        best = { kind: 'prop', label: info.label, x: info.x, z: info.z, rotY: info.rotY, uid: info.uid };
        bestScore = 0.2;
        break;
      }
    }

    const projectPoint = (x: number, y: number, z: number): { x: number; y: number } | null => {
      this.scratch.set(x, y, z).project(this.camera);
      if (this.scratch.z < -1 || this.scratch.z > 1) return null;
      return {
        x: (this.scratch.x * 0.5 + 0.5) * rect.width,
        y: (-this.scratch.y * 0.5 + 0.5) * rect.height,
      };
    };
    const pointSegmentDistance = (px: number, py: number, ax: number, ay: number, bx: number, by: number): number => {
      const vx = bx - ax;
      const vy = by - ay;
      const lenSq = vx * vx + vy * vy;
      const t = lenSq > 1e-6 ? Math.max(0, Math.min(1, ((px - ax) * vx + (py - ay) * vy) / lenSq)) : 0;
      return Math.hypot(px - (ax + vx * t), py - (ay + vy * t));
    };

    // Existing and added trees/ore: screen-space vertical capsule around the trunk/canopy.
    for (const info of this.world.getEditorNodeInfos()) {
      const groundY = getTerrainHeight(info.x, info.z);
      const anchorHeight = info.node.anchorY;
      const base = projectPoint(info.x, groundY, info.z);
      const top = projectPoint(info.x, groundY + Math.max(1.2, anchorHeight), info.z);
      const mid = projectPoint(info.x, info.y, info.z);
      const side = projectPoint(info.x + 1, info.y, info.z);
      if (!base || !top || !mid) continue;
      const pxPerUnit = side ? Math.hypot(side.x - mid.x, side.y - mid.y) : 12;
      const radiusWorld = info.category === 'tree' ? 1.7 : 0.95;
      const threshold = Math.max(24, pxPerUnit * radiusWorld + 14);
      const dist = pointSegmentDistance(mx, my, base.x, base.y, top.x, top.y);
      if (dist > threshold) continue;
      const score = dist / threshold;
      if (score < bestScore) {
        bestScore = score;
        best = {
          kind: 'node',
          label: info.label,
          x: info.x,
          z: info.z,
          rotY: info.rotY,
          node: info.node,
          uid: info.addedUid ?? undefined,
        };
      }
    }

    // Existing and added forage bushes: small screen-space sphere.
    for (const node of this.forage.editorNodes()) {
      if (node.hidden) continue;
      const info = FORAGE_INFO[node.kind];
      const groundY = getTerrainHeight(node.x, node.z);
      const center = projectPoint(node.x, groundY + 0.5, node.z);
      const side = projectPoint(node.x + 1, groundY + 0.5, node.z);
      if (!center || !side) continue;
      const pxPerUnit = Math.hypot(side.x - center.x, side.y - center.y);
      const threshold = Math.max(20, pxPerUnit * 0.85 + 12);
      const dist = Math.hypot(center.x - mx, center.y - my);
      if (dist > threshold) continue;
      const score = dist / threshold;
      if (score < bestScore) {
        bestScore = score;
        best = {
          kind: 'forage',
          label: info.label,
          x: node.x,
          z: node.z,
          rotY: node.rot,
          forageNode: node,
          uid: this.forage.editorPlacedUid(node) ?? undefined,
        };
      }
    }
    return best;
  }

  private updateHoverCursor(): void {
    const fake = { clientX: this.pointerX + this.canvas.getBoundingClientRect().left, clientY: this.pointerY + this.canvas.getBoundingClientRect().top } as PointerEvent;
    const hit = this.pointerInside ? this.pick(fake) : null;
    this.updateCursor(hit ? 'pointer' : 'default');
  }

  private updateCursor(style?: string): void {
    if (!this.active) {
      this.canvas.style.cursor = '';
      return;
    }
    if (style) {
      this.canvas.style.cursor = style;
      return;
    }
    if (this.dragging) this.canvas.style.cursor = 'grabbing';
    else if (this.placementPrefab) this.canvas.style.cursor = 'crosshair';
    else this.canvas.style.cursor = 'default';
  }

  // ---------------------------------------------------------------------------
  // Selection actions
  // ---------------------------------------------------------------------------

  private setSelection(selection: Selectable | null): void {
    this.selection = selection;
    this.refreshSelectionUi();
    if (selection) {
      const deg = Math.round((((selection.rotY * 180) / Math.PI) % 360 + 360) % 360);
      this.setStatus(`Selected ${selection.label} — drag to move · R rotate (${deg}°) · Del remove · Z reset.`);
    }
    this.updateCursor();
  }

  private applySelectionTransform(x: number, z: number, rotY: number): void {
    const sel = this.selection;
    if (!sel) return;
    const limit = MAP_HALF - 4;
    const cx = Math.max(-limit, Math.min(limit, x));
    const cz = Math.max(-limit, Math.min(limit, z));
    const normalized = this.normalizeAngle(rotY);
    if (sel.kind === 'node' && sel.node) {
      if (sel.uid) this.world.editorMoveAdded(sel.uid, cx, cz, normalized);
      else this.world.editorMoveNode(sel.node, cx, cz, normalized);
    } else if (sel.kind === 'prop' && sel.uid) {
      this.world.editorMoveAdded(sel.uid, cx, cz, normalized);
    } else if (sel.kind === 'forage' && sel.forageNode) {
      this.forage.editorMoveNode(sel.forageNode, cx, cz, normalized);
    }
    sel.x = cx;
    sel.z = cz;
    sel.rotY = normalized;
    this.refreshSelectionUi();
  }

  private commitSelection(refreshWorld: boolean): void {
    const sel = this.selection;
    if (!sel) return;
    if (sel.kind === 'node' && sel.node) {
      if (sel.uid) this.updateAddedOverride(sel.uid, sel.x, sel.z, sel.rotY);
      else this.overrides.moved[sel.node.id] = { x: sel.x, z: sel.z, rotY: sel.rotY };
    } else if (sel.kind === 'prop' && sel.uid) {
      this.updateAddedOverride(sel.uid, sel.x, sel.z, sel.rotY);
    } else if (sel.kind === 'forage' && sel.forageNode) {
      if (sel.uid) this.updateAddedOverride(sel.uid, sel.x, sel.z, sel.rotY);
      else this.overrides.moved[`forage-${sel.forageNode.index}`] = { x: sel.x, z: sel.z, rotY: sel.rotY };
    }
    if (refreshWorld) this.world.refreshEditorSpatialIndexes();
    saveLocalOverrides(this.overrides);
  }

  private updateAddedOverride(uid: string, x: number, z: number, rotY: number): void {
    const entry = this.overrides.added.find((item) => item.uid === uid);
    if (!entry) return;
    entry.x = x;
    entry.z = z;
    entry.rotY = rotY;
  }

  private rotateSelection(delta: number): void {
    if (this.placementPrefab) return;
    const sel = this.selection;
    if (!sel) {
      this.setStatus('Select something first, or pick an item to place and press R to rotate the preview.');
      return;
    }
    this.applySelectionTransform(sel.x, sel.z, sel.rotY + delta);
    this.commitSelection(true);
    const deg = Math.round((((sel.rotY * 180) / Math.PI) % 360 + 360) % 360);
    this.setStatus(`Rotated ${sel.label} to ${deg}° — autosaved.`);
  }

  private deleteSelection(): void {
    const sel = this.selection;
    if (!sel) {
      this.setStatus('Nothing selected to remove.');
      return;
    }
    if (sel.kind === 'node' && sel.node) {
      if (sel.uid) {
        this.world.editorRemoveAdded(sel.uid);
        this.removeAddedOverride(sel.uid);
        this.setStatus(`Deleted added ${sel.label}.`);
      } else {
        this.world.editorSetHidden(sel.node, true);
        if (!this.overrides.hidden.includes(sel.node.id)) this.overrides.hidden.push(sel.node.id);
        this.setStatus(`Removed existing ${sel.label} (inline hide override).`);
      }
    } else if (sel.kind === 'prop' && sel.uid) {
      this.world.editorRemoveAdded(sel.uid);
      this.removeAddedOverride(sel.uid);
      this.setStatus(`Deleted added ${sel.label}.`);
    } else if (sel.kind === 'forage' && sel.forageNode) {
      if (sel.uid) {
        this.forage.removePlacedBush(sel.uid);
        this.removeAddedOverride(sel.uid);
        this.setStatus(`Deleted added ${sel.label}.`);
      } else {
        this.forage.editorSetHidden(sel.forageNode, true);
        const id = `forage-${sel.forageNode.index}`;
        if (!this.overrides.hidden.includes(id)) this.overrides.hidden.push(id);
        this.setStatus(`Removed existing ${sel.label} (inline hide override).`);
      }
    }
    saveLocalOverrides(this.overrides);
    this.world.refreshEditorSpatialIndexes();
    this.setSelection(null);
  }

  private removeAddedOverride(uid: string): void {
    this.overrides.added = this.overrides.added.filter((item) => item.uid !== uid);
    this.originalAdded.delete(uid);
  }

  private resetSelection(): void {
    const sel = this.selection;
    if (!sel) {
      this.setStatus('Select something first to reset its position and rotation (Z).');
      return;
    }
    if (sel.kind === 'node' && sel.node) {
      if (sel.uid) {
        const origin = this.originalAdded.get(sel.uid);
        if (origin) {
          this.world.editorMoveAdded(sel.uid, origin.x, origin.z, origin.rotY);
          this.applySelectionTransform(origin.x, origin.z, origin.rotY);
          this.commitSelection(true);
        }
      } else {
        this.world.editorResetNode(sel.node);
        const origin = this.world.editorOriginalTransform(sel.node);
        this.overrides.moved[sel.node.id] = { x: origin?.x ?? sel.node.x, z: origin?.z ?? sel.node.z, rotY: origin?.rotY ?? 0 };
        this.applySelectionTransform(origin?.x ?? sel.x, origin?.z ?? sel.z, origin?.rotY ?? 0);
        this.commitSelection(true);
      }
    } else if (sel.kind === 'prop' && sel.uid) {
      const origin = this.originalAdded.get(sel.uid);
      if (origin) {
        this.applySelectionTransform(origin.x, origin.z, origin.rotY);
        this.commitSelection(true);
      }
    } else if (sel.kind === 'forage' && sel.forageNode) {
      if (sel.uid) {
        const origin = this.originalAdded.get(sel.uid);
        if (origin) {
          this.applySelectionTransform(origin.x, origin.z, origin.rotY);
          this.commitSelection(true);
        }
      } else {
        const origin = this.forage.editorOriginal(sel.forageNode);
        if (origin) {
          this.forage.editorMoveNode(sel.forageNode, origin.x, origin.z, origin.rot);
          this.applySelectionTransform(origin.x, origin.z, origin.rot);
          const id = `forage-${sel.forageNode.index}`;
          delete this.overrides.moved[id];
          this.overrides.hidden = this.overrides.hidden.filter((entry) => entry !== id);
          this.forage.editorSetHidden(sel.forageNode, false);
          saveLocalOverrides(this.overrides);
          this.refreshSelectionUi();
        }
      }
    }
    this.setStatus(`Reset ${sel.label} to its base position and rotation.`);
  }

  // ---------------------------------------------------------------------------
  // Placement
  // ---------------------------------------------------------------------------

  private startPlacement(prefab: string): void {
    this.placementPrefab = prefab;
    this.placementRot = 0;
    this.ghostPrefab = null;
    this.setSelection(null);
    this.renderPalette();
    this.updateGhostFromPointer();
    this.updateCursor();
    this.setStatus(`Placing ${labelForPrefab(prefab)} — click ground to place (R rotates, right-click/Esc finishes).`);
  }

  private cancelPlacement(): void {
    this.placementPrefab = null;
    this.placementRot = 0;
    this.ghost.visible = false;
    this.renderPalette();
    this.updateCursor();
    this.setStatus('Placement cancelled.');
  }

  private placeAt(x: number, z: number): void {
    const prefab = this.placementPrefab;
    if (!prefab) return;
    const uid = `add-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
    const rotY = this.normalizeAngle(this.placementRot);
    let placed = false;
    if (prefab.startsWith('bush:')) {
      const kind = prefab.slice(5) as keyof typeof FORAGE_INFO;
      if (FORAGE_INFO[kind]) {
        placed = this.forage.addPlacedBush(uid, kind, x, z, rotY) !== null;
      }
    } else {
      placed = this.world.editorAddPrefab(uid, prefab, x, z, rotY);
    }
    if (!placed) {
      this.setStatus(`Could not place ${labelForPrefab(prefab)}.`);
      return;
    }
    const added: AddedOverride = { uid, prefab, x, z, rotY };
    this.overrides.added.push(added);
    this.originalAdded.set(uid, { x, z, rotY });
    saveLocalOverrides(this.overrides);
    this.setStatus(`Placed ${labelForPrefab(prefab)} at ${x.toFixed(1)}, ${z.toFixed(1)} (${Math.round((rotY * 180) / Math.PI)}°) — autosaved. Keep clicking to add more.`);
  }

  private normalizeAngle(angle: number): number {
    const tau = Math.PI * 2;
    let out = angle % tau;
    if (out > Math.PI) out -= tau;
    if (out < -Math.PI) out += tau;
    return out;
  }
}
