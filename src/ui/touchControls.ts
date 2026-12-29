import type { InputManager } from '../game/Input';
import {
  body,
  btnAttack,
  btnBlock,
  btnDodge,
  btnInteract,
  btnRation,
  joystick,
  joystickKnob,
  touchToggleBtn,
  touchToggleState,
} from './dom';
import { showToast } from './floatingText';
import { updateControlHint } from './hud';
import { appState } from './state';

// Touch controls stay hidden on desktop until touch input appears. The HUD
// button can also show or hide them by hand.
let input: InputManager;
const coarsePointer =
  typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;

type TouchControlsPref = 'auto' | 'on' | 'off';
let touchControlsPref: TouchControlsPref = 'auto';
let touchDetected = coarsePointer;
let activeTouchId: number | null = null;
let blockActivePointer: number | null = null;
const stick = { cx: 0, cy: 0, max: 42 };

function touchControlsVisible(): boolean {
  return touchControlsPref === 'on' || (touchControlsPref === 'auto' && touchDetected);
}

export function applyTouchControls(): void {
  const visible = touchControlsVisible();
  body.classList.toggle('is-touch', visible);
  touchToggleBtn.setAttribute('aria-pressed', String(visible));
  touchToggleState.textContent = visible ? 'On' : 'Off';
  if (!visible) resetJoystickState();
}

function markTouchDetected(): void {
  if (touchDetected) return;
  touchDetected = true;
  if (touchControlsPref === 'auto') applyTouchControls();
}

function clearTouchButtonPresses(): void {
  for (const button of document.querySelectorAll<HTMLElement>('.touch-btn.pressed')) {
    button.classList.remove('pressed');
  }
  // A modal or tab switch must never leave the guard stance held.
  input.triggerBlock(false);
  blockActivePointer = null;
}

/**
 * Fully releases the virtual thumbstick: knob back to center, movement vector
 * { x: 0, y: 0 }, and no active touch. Safe to call while a finger is down.
 */
export function resetJoystickState(): void {
  if (!input) return;
  const pointerId = activeTouchId;
  activeTouchId = null;
  if (pointerId !== null) {
    try {
      joystick.releasePointerCapture(pointerId);
    } catch {
      // The pointer may already be released (for example after touchcancel).
    }
  }
  joystick.classList.remove('active');
  joystickKnob.style.transform = 'translate(0px, 0px)';
  input.setTouchMove(0, 0);
  clearTouchButtonPresses();
}

function updateJoystick(event: PointerEvent): void {
  const dx = event.clientX - stick.cx;
  const dy = event.clientY - stick.cy;
  const length = Math.hypot(dx, dy);
  const nx = length > 0.001 ? dx / length : 0;
  const ny = length > 0.001 ? dy / length : 0;
  const travel = Math.min(length, stick.max);
  joystickKnob.style.transform = `translate(${(nx * travel).toFixed(1)}px, ${(ny * travel).toFixed(1)}px)`;
  const strength = Math.min(1, length / stick.max);
  const dead = 0.12;
  const magnitude = strength <= dead ? 0 : (strength - dead) / (1 - dead);
  input.setTouchMove(nx * magnitude, -ny * magnitude);
}

function releaseJoystick(event?: PointerEvent): void {
  if (event && activeTouchId !== event.pointerId) return;
  resetJoystickState();
}

function bindTouchAction(button: HTMLButtonElement, action: () => void): void {
  let activePointer: number | null = null;
  button.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    activePointer = event.pointerId;
    button.classList.add('pressed');
    try {
      button.setPointerCapture(event.pointerId);
    } catch {
      // Ignore capture failure.
    }
    action();
  });
  const release = (event: PointerEvent) => {
    if (activePointer !== null && activePointer !== event.pointerId) return;
    activePointer = null;
    button.classList.remove('pressed');
  };
  button.addEventListener('pointerup', release);
  button.addEventListener('pointercancel', release);
  button.addEventListener('lostpointercapture', release);
  button.addEventListener('contextmenu', (event) => event.preventDefault());
  button.addEventListener('click', (event) => {
    // Keyboard / assistive activation sends a click with detail 0.
    if (event.detail === 0) action();
  });
}

/** Binds the touch joystick, action buttons and touch-control visibility toggle. */
export function initTouchControls(inputManager: InputManager): void {
  input = inputManager;
  appState.input = inputManager;

  window.addEventListener(
    'pointerdown',
    (event) => {
      if (event.pointerType === 'touch' || event.pointerType === 'pen') markTouchDetected();
    },
    { capture: true, passive: true },
  );
  window.addEventListener('touchstart', markTouchDetected, { capture: true, passive: true });

  touchToggleBtn.addEventListener('click', () => {
    const visible = touchControlsVisible();
    touchControlsPref = visible ? 'off' : 'on';
    if (!visible) touchDetected = true;
    applyTouchControls();
    updateControlHint();
    showToast(visible ? 'Touch controls hidden' : 'Touch controls shown', 1600);
  });

  input.onModeChange = (mode) => {
    if (mode === 'touch') markTouchDetected();
    updateControlHint();
  };

  joystick.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    if (activeTouchId !== null) return;
    activeTouchId = event.pointerId;
    const rect = joystick.getBoundingClientRect();
    stick.cx = rect.left + rect.width / 2;
    stick.cy = rect.top + rect.height / 2;
    stick.max = rect.width * 0.31;
    joystick.classList.add('active');
    try {
      joystick.setPointerCapture(event.pointerId);
    } catch {
      // Capture is optional; the game still receives pointer events on the stick.
    }
    input.setMode('touch');
    updateJoystick(event);
  });
  // Track the joystick finger at window level so movement keeps following it
  // even if another finger's button press takes pointer capture (iOS Safari).
  // Only the joystick pointer's own up/cancel ends the drag.
  window.addEventListener(
    'pointermove',
    (event) => {
      if (activeTouchId === null || event.pointerId !== activeTouchId) return;
      event.preventDefault();
      updateJoystick(event);
    },
    { capture: true, passive: false },
  );
  window.addEventListener('pointerup', (event) => releaseJoystick(event), true);
  window.addEventListener('pointercancel', (event) => releaseJoystick(event), true);
  joystick.addEventListener('contextmenu', (event) => event.preventDefault());

  // A window switch or a hidden tab must never leave movement stuck.
  window.addEventListener('blur', () => resetJoystickState());
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) resetJoystickState();
  });

  bindTouchAction(btnAttack, () => input.triggerAttack());
  bindTouchAction(btnInteract, () => input.triggerInteract());
  bindTouchAction(btnRation, () => input.triggerRation());
  bindTouchAction(btnDodge, () => input.triggerDodge());

  // BLOCK: hold to guard, tap to open the parry window.
  btnBlock.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    blockActivePointer = event.pointerId;
    btnBlock.classList.add('pressed');
    try {
      btnBlock.setPointerCapture(event.pointerId);
    } catch {
      // Capture is optional.
    }
    input.setMode('touch');
    input.triggerBlock(true);
  });
  const releaseBlockTouch = (event: PointerEvent) => {
    if (blockActivePointer !== null && blockActivePointer !== event.pointerId) return;
    blockActivePointer = null;
    btnBlock.classList.remove('pressed');
    input.triggerBlock(false);
  };
  btnBlock.addEventListener('pointerup', releaseBlockTouch);
  btnBlock.addEventListener('pointercancel', releaseBlockTouch);
  btnBlock.addEventListener('lostpointercapture', releaseBlockTouch);
  btnBlock.addEventListener('contextmenu', (event) => event.preventDefault());
  btnBlock.addEventListener('click', (event) => {
    if (event.detail === 0) {
      input.triggerBlock(true);
      window.setTimeout(() => input.triggerBlock(false), 90);
    }
  });
}
