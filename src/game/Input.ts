import { clamp } from './math';

export type InputMode = 'keyboard' | 'gamepad' | 'touch';

export interface Movement {
  x: number;
  y: number;
  magnitude: number;
  active: boolean;
}

const MOVE_KEYS = new Set([
  'KeyW', 'KeyA', 'KeyS', 'KeyD',
  'ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight',
]);

function deadzone(value: number, threshold: number): number {
  if (Math.abs(value) < threshold) return 0;
  return Math.sign(value) * ((Math.abs(value) - threshold) / (1 - threshold));
}

export class InputManager {
  mode: InputMode = 'keyboard';
  onModeChange?: (mode: InputMode) => void;
  /** Immediate touch-button hooks: run the action inside the pointerdown handler. */
  onAttackPressed?: () => void;
  onInteractPressed?: () => void;
  onRationPressed?: () => void;
  onBlockPressed?: () => void;
  /** Touch DODGE button: runs immediately inside the pointerdown handler. */
  onDodgePressed?: () => void;
  /** View / Select button on a standard gamepad (button 8). */
  onViewPressed?: () => void;
  /** B / Circle button on a standard gamepad (button 1). */
  onBackPressed?: () => void;
  /** Start / Menu button on a standard gamepad (button 9). */
  onMenuPressed?: () => void;
  /** D-Pad Up on a standard gamepad (button 12). */
  onChatPressed?: () => void;

  /** False while the F2 world editor owns keyboard and pointer input. */
  gameplayEnabled = true;

  private keys = new Set<string>();
  /** Polled WASD / Arrow vector, refreshed in update() every frame. */
  private keyMove = { x: 0, y: 0 };
  private touchMove = { x: 0, y: 0 };
  private padMove = { x: 0, y: 0 };
  private padLook = { x: 0, y: 0 };
  private attackQueued = false;
  private interactQueued = false;
  private fishKeyQueued = false;
  /** Latest desktop mouse position in client pixels, used for water hover/cursor checks. */
  private pointerX = 0;
  private pointerY = 0;
  private pointerActive = false;
  private rationQueued = false;
  private homeQueued = false;
  private blockPressed = false;
  private dodgeQueued = false;
  private rightClickAt = 0;
  private blockKeyHeld = false;
  private blockMouseHeld = false;
  private blockPadHeld = false;
  private blockTouchHeld = false;
  private prevPadChat = false;
  private orbitDX = 0;
  private orbitDY = 0;
  private zoomDelta = 0;

  private activePad: Gamepad | null = null;
  private prevPadAttack = false;
  private prevPadInteract = false;
  private prevPadBlock = false;
  private prevPadView = false;
  private prevPadBack = false;
  private prevPadMenu = false;
  private tapQueued: { x: number; y: number } | null = null;
  private touchTap: { id: number; x: number; y: number; moved: boolean } | null = null;
  private readonly touchPointers = new Map<number, { x: number; y: number }>();
  private pinchDistance = 0;

  private dragId: number | null = null;
  private lastX = 0;
  private lastY = 0;
  private dragMoved = 0;
  private dragButton = -1;
  private dragPointerType = '';
  private dragMode: 'none' | 'click' | 'pending' | 'orbit' = 'none';

  constructor(private canvas: HTMLCanvasElement) {
    const coarse = typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
    this.mode = coarse ? 'touch' : 'keyboard';

    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('pointerup', this.onWindowPointerUp);
    window.addEventListener('pointercancel', this.onWindowPointerUp);
    window.addEventListener('blur', this.onBlur);
    window.addEventListener('gamepadconnected', this.onGamepadConnected);
    window.addEventListener('gamepaddisconnected', this.onGamepadDisconnected);

    canvas.addEventListener('pointerdown', this.onPointerDown);
    canvas.addEventListener('pointermove', this.onPointerMove);
    canvas.addEventListener('pointerup', this.onPointerUp);
    canvas.addEventListener('pointercancel', this.onPointerUp);
    canvas.addEventListener('pointerleave', this.onPointerLeave);
    canvas.addEventListener('wheel', this.onWheel, { passive: false });
    canvas.addEventListener('contextmenu', (event) => event.preventDefault());
  }

  setMode(next: InputMode): void {
    if (this.mode === next) return;
    this.mode = next;
    this.onModeChange?.(next);
  }

  /** Drops held keys and queued actions when entering/leaving editor mode. */
  clearGameplayState(): void {
    this.keys.clear();
    this.keyMove.x = 0;
    this.keyMove.y = 0;
    this.attackQueued = false;
    this.interactQueued = false;
    this.fishKeyQueued = false;
    this.rationQueued = false;
    this.homeQueued = false;
    this.blockPressed = false;
    this.dodgeQueued = false;
    this.blockKeyHeld = false;
    this.blockMouseHeld = false;
    this.blockPadHeld = false;
    this.blockTouchHeld = false;
    this.dragId = null;
    this.dragMode = 'none';
    this.orbitDX = 0;
    this.orbitDY = 0;
    this.zoomDelta = 0;
    this.touchPointers.clear();
    this.pinchDistance = 0;
    this.tapQueued = null;
    this.touchTap = null;
    this.pointerActive = false;
  }

  private isTypingTarget(target: EventTarget | null): boolean {
    if (!(target instanceof HTMLElement)) return false;
    const tag = target.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
  }

  private onKeyDown = (event: KeyboardEvent): void => {
    if (!this.gameplayEnabled) return;
    if (this.isTypingTarget(event.target)) return;
    const code = event.code;
    if (MOVE_KEYS.has(code) || code === 'Space') event.preventDefault();
    if (MOVE_KEYS.has(code)) {
      this.keys.add(code);
      this.setMode('keyboard');
    }
    if (code === 'KeyQ' || code === 'KeyE') {
      this.keys.add(code);
      this.setMode('keyboard');
    }
    if (code === 'ShiftLeft' || code === 'ShiftRight') {
      // Shift is dedicated to Sprint (1.45x while Stamina > 0).
      this.keys.add(code);
      this.setMode('keyboard');
      return;
    }
    if (event.repeat) return;
    if (code === 'KeyE') {
      // E is a second fishing key; it still orbits the camera when not fishing.
      this.fishKeyQueued = true;
    }
    if (code === 'KeyC' || code === 'Space' || code === 'ControlLeft' || code === 'ControlRight') {
      // C / Space (plus Ctrl) roll; Left-click and J attack.
      event.preventDefault();
      this.dodgeQueued = true;
      this.setMode('keyboard');
      return;
    }
    if (code === 'KeyJ') {
      this.attackQueued = true;
      this.setMode('keyboard');
    } else if (code === 'KeyF') {
      this.interactQueued = true;
      this.setMode('keyboard');
    } else if (code === 'KeyR') {
      this.rationQueued = true;
      this.setMode('keyboard');
    } else if (code === 'KeyH') {
      this.homeQueued = true;
      this.setMode('keyboard');
    }
  };

  private onKeyUp = (event: KeyboardEvent): void => {
    if (!this.gameplayEnabled) {
      event.preventDefault();
      return;
    }
    this.keys.delete(event.code);
  };

  private onWindowPointerUp = (event: PointerEvent): void => {
    if (event.pointerType !== 'mouse') {
      this.touchPointers.delete(event.pointerId);
      if (this.touchPointers.size < 2) this.pinchDistance = 0;
    }
    if (event.button === 2) this.blockMouseHeld = false;
  };

  private onBlur = (): void => {
    this.keys.clear();
    this.keyMove.x = 0;
    this.keyMove.y = 0;
    // touchMove and blockTouchHeld belong to the touch controls only. A window
    // blur must not cancel a joystick or Block finger that is still down.
    this.blockKeyHeld = false;
    this.blockMouseHeld = false;
    this.dodgeQueued = false;
    this.rightClickAt = 0;
    this.touchPointers.clear();
    this.pinchDistance = 0;
    this.dragId = null;
    this.dragMode = 'none';
    this.orbitDX = 0;
    this.orbitDY = 0;
    this.fishKeyQueued = false;
    this.pointerActive = false;
    this.touchTap = null;
    this.tapQueued = null;
  };

  private onPointerLeave = (): void => {
    this.pointerActive = false;
  };

  private onGamepadConnected = (): void => {
    this.setMode('gamepad');
  };

  private onGamepadDisconnected = (): void => {
    this.activePad = null;
    this.padMove.x = 0;
    this.padMove.y = 0;
    this.blockPadHeld = false;
    this.prevPadBlock = false;
    this.prevPadView = false;
    this.prevPadBack = false;
    this.prevPadMenu = false;
  };

  private onPointerDown = (event: PointerEvent): void => {
    if (!this.gameplayEnabled) return;
    if (event.pointerType === 'mouse') {
      this.pointerX = event.clientX;
      this.pointerY = event.clientY;
      this.pointerActive = true;
    }
    if (event.pointerType !== 'mouse') {
      this.touchPointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (this.touchPointers.size >= 2) {
        // Two open-canvas fingers pinch-zoom the camera; orbit pauses.
        const pts = [...this.touchPointers.values()];
        this.pinchDistance = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        this.dragId = null;
        this.dragMode = 'none';
        this.touchTap = null;
        event.preventDefault();
        return;
      }
      this.touchTap = { id: event.pointerId, x: event.clientX, y: event.clientY, moved: false };
    }
    if (this.dragId !== null) return;
    if (event.pointerType === 'mouse') {
      if (event.button === 0) {
        this.dragMode = 'click';
      } else if (event.button === 2) {
        // Right-click quick click = Block / Parry; quick double-tap dodges;
        // dragging right-click orbits the camera instead.
        if (!this.blockMouseHeld) {
          const now = performance.now();
          if (now - this.rightClickAt <= 320) {
            this.dodgeQueued = true;
            this.rightClickAt = 0;
          } else {
            this.blockPressed = true;
            this.rightClickAt = now;
          }
        }
        this.blockMouseHeld = true;
        this.dragMode = 'pending';
        event.preventDefault();
        this.setMode('keyboard');
      } else if (event.button === 1) {
        this.dragMode = 'pending';
        event.preventDefault();
        this.setMode('keyboard');
      } else {
        return;
      }
    } else {
      // Any open-canvas touch drags the camera (joystick lives on its own DOM node).
      this.dragMode = 'orbit';
      event.preventDefault();
      this.setMode('touch');
    }
    this.dragId = event.pointerId;
    this.lastX = event.clientX;
    this.lastY = event.clientY;
    this.dragMoved = 0;
    this.dragButton = event.button;
    this.dragPointerType = event.pointerType;
    try {
      this.canvas.setPointerCapture(event.pointerId);
    } catch {
      // Pointer capture can fail if the pointer already ended.
    }
  };

  private onPointerMove = (event: PointerEvent): void => {
    if (event.pointerType === 'mouse') {
      this.pointerX = event.clientX;
      this.pointerY = event.clientY;
      this.pointerActive = true;
    }
    if (event.pointerType !== 'mouse' && this.touchPointers.has(event.pointerId)) {
      this.touchPointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (this.touchPointers.size >= 2) {
        const pts = [...this.touchPointers.values()];
        const d = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        if (this.pinchDistance > 0) this.zoomDelta += clamp((this.pinchDistance - d) * 2.4, -45, 45);
        this.pinchDistance = d;
        if (this.touchTap) this.touchTap.moved = true;
        return;
      }
    }
    if (this.touchTap && this.touchTap.id === event.pointerId && !this.touchTap.moved) {
      if (Math.hypot(event.clientX - this.touchTap.x, event.clientY - this.touchTap.y) > 9) this.touchTap.moved = true;
    }
    if (event.pointerId !== this.dragId) return;
    const dx = event.clientX - this.lastX;
    const dy = event.clientY - this.lastY;
    this.lastX = event.clientX;
    this.lastY = event.clientY;
    this.dragMoved += Math.abs(dx) + Math.abs(dy);
    if (this.dragMode === 'click' && this.dragMoved > 7) {
      // Left-click drag on open ground becomes a camera orbit.
      this.dragMode = 'orbit';
    }
    if (this.dragMode === 'pending') {
      // Right/Middle-click only starts camera orbit after 6px of deliberate drag.
      // A steady held Right-Click keeps the Block stance without camera jitter.
      if (this.dragMoved >= 6) {
        this.dragMode = 'orbit';
        if (this.dragButton === 2) {
          this.blockMouseHeld = false;
          this.blockPressed = false;
        }
      } else {
        return;
      }
    }
    if (this.dragMode === 'orbit') {
      this.orbitDX += dx;
      this.orbitDY += dy;
    }
  };

  private onPointerUp = (event: PointerEvent): void => {
    if (event.pointerType !== 'mouse') {
      this.touchPointers.delete(event.pointerId);
      if (this.touchPointers.size < 2) this.pinchDistance = 0;
    }
    if (event.pointerType !== 'mouse' && this.touchTap && this.touchTap.id === event.pointerId) {
      const tap = this.touchTap;
      this.touchTap = null;
      if (!tap.moved) this.tapQueued = { x: event.clientX, y: event.clientY };
    }
    if (event.pointerId !== this.dragId) return;
    const wasClick = this.dragMoved < 7;
    const mode = this.dragMode;
    const button = this.dragButton;
    const type = this.dragPointerType;
    this.dragId = null;
    this.dragMode = 'none';
    try {
      this.canvas.releasePointerCapture(event.pointerId);
    } catch {
      // Ignore a capture that was already released.
    }
    if (mode === 'click' && wasClick && type === 'mouse' && button === 0) {
      this.attackQueued = true;
      this.tapQueued = { x: event.clientX, y: event.clientY };
      this.setMode('keyboard');
    }
  };

  private onWheel = (event: WheelEvent): void => {
    event.preventDefault();
    let delta = event.deltaY;
    if (event.deltaMode === 1) delta *= 16;
    else if (event.deltaMode === 2) delta *= 120;
    this.zoomDelta += clamp(delta, -180, 180);
  };

  /** Continuous movement keys are polled every frame; actions never change them. */
  private pollMovementKeys(): void {
    let x = 0;
    let y = 0;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) x += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) x -= 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) y += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) y -= 1;
    this.keyMove.x = x;
    this.keyMove.y = y;
  }

  // Called once per frame before reading input.
  update(): void {
    this.pollMovementKeys();
    const pads = typeof navigator.getGamepads === 'function' ? navigator.getGamepads() : [];
    let pad = this.activePad;
    if (!pad || !pad.connected) {
      pad = null;
      for (const candidate of pads) {
        if (candidate && candidate.connected) {
          pad = candidate;
          break;
        }
      }
      this.activePad = pad;
      this.prevPadAttack = false;
      this.prevPadInteract = false;
      this.prevPadView = false;
      this.prevPadBack = false;
      this.prevPadChat = false;
    }

    if (!pad) {
      this.padMove.x = 0;
      this.padMove.y = 0;
      this.padLook.x = 0;
      this.padLook.y = 0;
      this.prevPadView = false;
      this.prevPadBack = false;
      this.prevPadMenu = false;
      this.prevPadChat = false;
      return;
    }

    const lx = deadzone(pad.axes[0] ?? 0, 0.18);
    const ly = deadzone(pad.axes[1] ?? 0, 0.18);
    const rx = deadzone(pad.axes[2] ?? 0, 0.16);
    const ry = deadzone(pad.axes[3] ?? 0, 0.16);
    this.padMove.x = lx;
    this.padMove.y = -ly;
    this.padLook.x = rx;
    this.padLook.y = ry;

    const attackDown = !!pad.buttons[0]?.pressed || (pad.buttons[0]?.value ?? 0) > 0.5;
    const interactDown = !!pad.buttons[2]?.pressed || (pad.buttons[2]?.value ?? 0) > 0.5;
    // LB / Left Bumper is Button 4 in the standard gamepad mapping.
    const blockDown = !!pad.buttons[4]?.pressed || (pad.buttons[4]?.value ?? 0) > 0.5;
    if (attackDown && !this.prevPadAttack) {
      this.attackQueued = true;
      this.setMode('gamepad');
    }
    if (interactDown && !this.prevPadInteract) {
      this.interactQueued = true;
      this.setMode('gamepad');
    }
    if (blockDown && !this.prevPadBlock) {
      this.blockPressed = true;
      this.setMode('gamepad');
    }
    this.blockPadHeld = blockDown;
    this.prevPadAttack = attackDown;
    this.prevPadInteract = interactDown;
    this.prevPadBlock = blockDown;

    // View opens the world map; B closes overlays. A/D-pad and other actions
    // keep their existing behavior.
    const viewDown = !!pad.buttons[8]?.pressed || (pad.buttons[8]?.value ?? 0) > 0.5;
    const backDown = !!pad.buttons[1]?.pressed || (pad.buttons[1]?.value ?? 0) > 0.5;
    if (viewDown && !this.prevPadView) this.onViewPressed?.();
    if (backDown && !this.prevPadBack) {
      // Xbox B / PlayStation Circle: dodge in gameplay, close overlays in menus.
      this.dodgeQueued = true;
      this.onBackPressed?.();
      this.setMode('gamepad');
    }
    this.prevPadView = viewDown;
    this.prevPadBack = backDown;

    // Start / Menu opens the Character Drawer.
    const menuDown = !!pad.buttons[9]?.pressed || (pad.buttons[9]?.value ?? 0) > 0.5;
    if (menuDown && !this.prevPadMenu) this.onMenuPressed?.();
    this.prevPadMenu = menuDown;

    // D-Pad Up opens the Quick-Chat wheel.
    const chatDown = !!pad.buttons[12]?.pressed || (pad.buttons[12]?.value ?? 0) > 0.5;
    if (chatDown && !this.prevPadChat) {
      this.onChatPressed?.();
      this.setMode('gamepad');
    }
    this.prevPadChat = chatDown;

    if (Math.hypot(lx, ly) > 0.3 || Math.hypot(rx, ry) > 0.35 || attackDown || interactDown || blockDown) {
      this.setMode('gamepad');
    }
  }

  private readonly movementScratch: Movement = { x: 0, y: 0, magnitude: 0, active: false };
  private readonly lookScratch = { x: 0, y: 0 };
  private readonly orbitScratch = { dx: 0, dy: 0 };

  getMovement(): Movement {
    let x = this.keyMove.x;
    let y = this.keyMove.y;
    x += this.touchMove.x + this.padMove.x;
    y += this.touchMove.y + this.padMove.y;
    const length = Math.hypot(x, y);
    if (length > 1) {
      x /= length;
      y /= length;
    }
    const out = this.movementScratch;
    out.x = x;
    out.y = y;
    out.magnitude = Math.min(1, length);
    out.active = length > 0.08;
    return out;
  }

  getLook(): { x: number; y: number } {
    const out = this.lookScratch;
    out.x = this.padLook.x;
    out.y = this.padLook.y;
    return out;
  }

  // Q orbits the camera left and E orbits it right. Returns -1, 0 or 1.
  getKeyOrbit(): number {
    let direction = 0;
    if (this.keys.has('KeyQ')) direction += 1;
    if (this.keys.has('KeyE')) direction -= 1;
    return direction;
  }

  setTouchMove(x: number, y: number): void {
    this.touchMove.x = clamp(x, -1, 1);
    this.touchMove.y = clamp(y, -1, 1);
    if (x !== 0 || y !== 0) this.setMode('touch');
  }

  triggerAttack(): void {
    this.setMode('touch');
    if (this.onAttackPressed) {
      this.onAttackPressed();
      return;
    }
    this.attackQueued = true;
  }

  triggerInteract(): void {
    this.setMode('touch');
    if (this.onInteractPressed) {
      this.onInteractPressed();
      return;
    }
    this.interactQueued = true;
  }

  triggerRation(): void {
    this.setMode('touch');
    if (this.onRationPressed) {
      this.onRationPressed();
      return;
    }
    this.rationQueued = true;
  }

  /** Touch and test hook: press or release the Block button. */
  triggerBlock(down: boolean): void {
    if (down) {
      if (!this.blockTouchHeld) this.blockPressed = true;
      this.blockTouchHeld = true;
      this.setMode('touch');
      if (this.onBlockPressed) {
        this.blockPressed = false;
        this.onBlockPressed();
      }
    } else {
      this.blockTouchHeld = false;
    }
  }

  /** Touch DODGE button: immediate hook so rapid taps never wait for a frame. */
  triggerDodge(): void {
    this.setMode('touch');
    if (this.onDodgePressed) {
      this.onDodgePressed();
      return;
    }
    this.dodgeQueued = true;
  }

  consumeDodge(): boolean {
    const value = this.dodgeQueued;
    this.dodgeQueued = false;
    return value;
  }

  triggerHome(): void {
    this.homeQueued = true;
    this.setMode('touch');
  }

  isBlockHeld(): boolean {
    return this.blockMouseHeld || this.blockPadHeld || this.blockTouchHeld;
  }

  /** Shift is dedicated to Sprint; movement applies the 1.45x bonus while Stamina > 0. */
  isSprintHeld(): boolean {
    return this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
  }

  consumeBlockPress(): boolean {
    const value = this.blockPressed;
    this.blockPressed = false;
    return value;
  }

  consumeHome(): boolean {
    const value = this.homeQueued;
    this.homeQueued = false;
    return value;
  }

  consumeAttack(): boolean {
    const value = this.attackQueued;
    this.attackQueued = false;
    return value;
  }

  consumeInteract(): boolean {
    const value = this.interactQueued;
    this.interactQueued = false;
    return value;
  }

  consumeFishKey(): boolean {
    const value = this.fishKeyQueued;
    this.fishKeyQueued = false;
    return value;
  }

  /** Latest mouse position in client pixels (null when the mouse is not over the game). */
  getPointerScreen(): { x: number; y: number; active: boolean } {
    return { x: this.pointerX, y: this.pointerY, active: this.pointerActive };
  }

  consumeTap(): { x: number; y: number } | null {
    const value = this.tapQueued;
    this.tapQueued = null;
    return value;
  }

  consumeRation(): boolean {
    const value = this.rationQueued;
    this.rationQueued = false;
    return value;
  }

  consumeOrbit(): { dx: number; dy: number } {
    const result = this.orbitScratch;
    result.dx = this.orbitDX;
    result.dy = this.orbitDY;
    this.orbitDX = 0;
    this.orbitDY = 0;
    return result;
  }

  consumeZoom(): number {
    const value = this.zoomDelta;
    this.zoomDelta = 0;
    return value;
  }

  clearQueues(): void {
    this.keys.clear();
    this.keyMove.x = 0;
    this.keyMove.y = 0;
    // Do not clear touchMove or blockTouchHeld here. Touch controls reset
    // their own state only when the owning finger ends or a modal opens.
    this.attackQueued = false;
    this.interactQueued = false;
    this.fishKeyQueued = false;
    this.rationQueued = false;
    this.homeQueued = false;
    this.dodgeQueued = false;
    this.rightClickAt = 0;
    this.tapQueued = null;
    this.touchTap = null;
    this.touchPointers.clear();
    this.pinchDistance = 0;
    this.prevPadChat = false;
    this.blockPressed = false;
    this.blockMouseHeld = false;
    this.orbitDX = 0;
    this.orbitDY = 0;
    this.zoomDelta = 0;
  }
}
