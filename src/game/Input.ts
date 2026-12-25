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
  /** View / Select button on a standard gamepad (button 8). */
  onViewPressed?: () => void;
  /** B / Circle button on a standard gamepad (button 1). */
  onBackPressed?: () => void;
  /** Start / Menu button on a standard gamepad (button 9). */
  onMenuPressed?: () => void;
  /** D-Pad Up on a standard gamepad (button 12). */
  onChatPressed?: () => void;

  private keys = new Set<string>();
  /** Polled WASD / Arrow vector, refreshed in update() every frame. */
  private keyMove = { x: 0, y: 0 };
  private touchMove = { x: 0, y: 0 };
  private padMove = { x: 0, y: 0 };
  private padLook = { x: 0, y: 0 };
  private attackQueued = false;
  private interactQueued = false;
  private rationQueued = false;
  private homeQueued = false;
  private blockPressed = false;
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

  private dragId: number | null = null;
  private lastX = 0;
  private lastY = 0;
  private dragMoved = 0;
  private dragButton = -1;
  private dragPointerType = '';
  private dragMode: 'none' | 'click' | 'orbit' = 'none';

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
    canvas.addEventListener('wheel', this.onWheel, { passive: false });
    canvas.addEventListener('contextmenu', (event) => event.preventDefault());
  }

  setMode(next: InputMode): void {
    if (this.mode === next) return;
    this.mode = next;
    this.onModeChange?.(next);
  }

  private isTypingTarget(target: EventTarget | null): boolean {
    if (!(target instanceof HTMLElement)) return false;
    const tag = target.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
  }

  private onKeyDown = (event: KeyboardEvent): void => {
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
      if (!event.repeat && !this.blockKeyHeld) this.blockPressed = true;
      this.blockKeyHeld = true;
      this.setMode('keyboard');
      return;
    }
    if (event.repeat) return;
    if (code === 'Space' || code === 'KeyJ') {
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
    this.keys.delete(event.code);
    if (event.code === 'ShiftLeft' || event.code === 'ShiftRight') this.blockKeyHeld = false;
  };

  private onWindowPointerUp = (event: PointerEvent): void => {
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
    this.dragId = null;
    this.dragMode = 'none';
    this.orbitDX = 0;
    this.orbitDY = 0;
    this.touchTap = null;
    this.tapQueued = null;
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
    if (this.dragId !== null) return;
    if (event.pointerType !== 'mouse') {
      this.touchTap = { id: event.pointerId, x: event.clientX, y: event.clientY, moved: false };
    }
    if (event.pointerType === 'mouse') {
      if (event.button === 0) {
        this.dragMode = 'click';
      } else if (event.button === 2) {
        // Right-click is the Block / Parry action.
        if (!this.blockMouseHeld) this.blockPressed = true;
        this.blockMouseHeld = true;
        event.preventDefault();
        this.setMode('keyboard');
        return;
      } else if (event.button === 1) {
        this.dragMode = 'orbit';
        event.preventDefault();
        this.setMode('keyboard');
      } else {
        return;
      }
    } else {
      // Touch and pen orbit the camera only when the drag starts on the right half.
      if (event.clientX < window.innerWidth * 0.5) return;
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
    if (this.touchTap && this.touchTap.id === event.pointerId && !this.touchTap.moved) {
      if (Math.hypot(event.clientX - this.touchTap.x, event.clientY - this.touchTap.y) > 9) this.touchTap.moved = true;
    }
    if (event.pointerId !== this.dragId) return;
    const dx = event.clientX - this.lastX;
    const dy = event.clientY - this.lastY;
    this.lastX = event.clientX;
    this.lastY = event.clientY;
    this.dragMoved += Math.abs(dx) + Math.abs(dy);
    if (this.dragMode === 'orbit') {
      this.orbitDX += dx;
      // Mouse drags also tilt the camera; touch drags orbit horizontally only.
      if (this.dragPointerType === 'mouse') this.orbitDY += dy;
    }
  };

  private onPointerUp = (event: PointerEvent): void => {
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
    if (backDown && !this.prevPadBack) this.onBackPressed?.();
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

  triggerHome(): void {
    this.homeQueued = true;
    this.setMode('touch');
  }

  isBlockHeld(): boolean {
    return this.blockKeyHeld || this.blockMouseHeld || this.blockPadHeld || this.blockTouchHeld;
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
    this.rationQueued = false;
    this.homeQueued = false;
    this.tapQueued = null;
    this.touchTap = null;
    this.prevPadChat = false;
    this.blockPressed = false;
    this.blockMouseHeld = false;
    this.orbitDX = 0;
    this.orbitDY = 0;
    this.zoomDelta = 0;
  }
}
