// Keyboard and touch/mouse input for the helicopter.
// Held keys/pointer give tilt (tx) and thrust (ty) in -1..1; one-shot presses
// (confirm, pause, restart, drop, mute) are queued as bit flags and taken
// once by the loop, so a press between two frames is never lost or doubled.
//
// Pointer flight: hold and drag — horizontal position tilts, vertical thrusts.
// A quick tap (short, barely moved) drops a crate / confirms a screen.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_RESTART = 4;
export const ACTION_DROP = 8;
export const ACTION_MUTE = 16;
export const ACTION_ANY = ACTION_CONFIRM | ACTION_DROP;

const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const UP = new Set(['ArrowUp', 'KeyW']);
const DOWN = new Set(['ArrowDown', 'KeyS']);
const CONFIRM_KEYS = new Set(['Enter']);
const DROP_KEYS = new Set(['Space']);
const PAUSE_KEYS = new Set(['KeyP', 'Escape']);
const RESTART_KEYS = new Set(['KeyR']);
const MUTE_KEYS = new Set(['KeyM']);

function deadzone(v, dz = 0.12) {
  if (v > -dz && v < dz) return 0;
  return Math.max(-1, Math.min(1, v * 1.15));
}

export function createInput(target) {
  let left = false;
  let right = false;
  let up = false;
  let down = false;
  let actions = 0;

  let pointerHeld = false;
  let pointerId = null;
  let pointerX = 0;
  let pointerY = 0;
  let downAt = 0;
  let downX = 0;
  let downY = 0;

  function pointerPos(event) {
    const rect = target.getBoundingClientRect();
    return {
      x: rect.width > 0 ? (event.clientX - rect.left) / rect.width : 0.5,
      y: rect.height > 0 ? (event.clientY - rect.top) / rect.height : 0.5,
    };
  }

  window.addEventListener('keydown', (event) => {
    const code = event.code;
    if (LEFT.has(code)) left = true;
    else if (RIGHT.has(code)) right = true;
    else if (UP.has(code)) up = true;
    else if (DOWN.has(code)) down = true;
    else if (DROP_KEYS.has(code)) { if (!event.repeat) actions |= ACTION_DROP | ACTION_CONFIRM; }
    else if (CONFIRM_KEYS.has(code)) { if (!event.repeat) actions |= ACTION_CONFIRM; }
    else if (PAUSE_KEYS.has(code)) { if (!event.repeat) actions |= ACTION_PAUSE; }
    else if (RESTART_KEYS.has(code)) { if (!event.repeat) actions |= ACTION_RESTART; }
    else if (MUTE_KEYS.has(code)) { if (!event.repeat) actions |= ACTION_MUTE; }
    else return;
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    if (LEFT.has(event.code)) left = false;
    else if (RIGHT.has(event.code)) right = false;
    else if (UP.has(event.code)) up = false;
    else if (DOWN.has(event.code)) down = false;
  });
  window.addEventListener('blur', () => {
    left = right = up = down = false;
    pointerHeld = false;
    pointerId = null;
  });

  target.addEventListener('pointerdown', (event) => {
    if (pointerHeld) return;
    pointerHeld = true;
    pointerId = event.pointerId;
    const p = pointerPos(event);
    pointerX = p.x; pointerY = p.y;
    downAt = performance.now();
    downX = p.x; downY = p.y;
    try { target.setPointerCapture(event.pointerId); } catch { /* noop */ }
    event.preventDefault();
  });
  target.addEventListener('pointermove', (event) => {
    if (!pointerHeld || event.pointerId !== pointerId) return;
    const p = pointerPos(event);
    pointerX = p.x; pointerY = p.y;
  });
  function pointerEnd(event) {
    if (!pointerHeld || (pointerId !== null && event.pointerId !== pointerId)) return;
    const quickTap = performance.now() - downAt < 320
      && Math.abs(pointerX - downX) < 0.04
      && Math.abs(pointerY - downY) < 0.06;
    pointerHeld = false;
    pointerId = null;
    if (quickTap) actions |= ACTION_DROP | ACTION_CONFIRM;
  }
  target.addEventListener('pointerup', pointerEnd);
  target.addEventListener('pointercancel', pointerEnd);

  return {
    /** Tilt/thrust axes right now: tx -1 (left) .. 1 (right), ty -1 (thrust up) .. 1 (push down). */
    axes() {
      let tx = (right ? 1 : 0) - (left ? 1 : 0);
      let ty = (down ? 1 : 0) - (up ? 1 : 0);
      if (pointerHeld) {
        tx = deadzone((pointerX - 0.5) * 2, 0.14);
        ty = deadzone((pointerY - 0.48) * 2, 0.14);
      }
      return { tx, ty };
    },
    /** Legacy single-axis helper (kept for the shot autopilot). */
    direction() {
      const a = this.axes();
      return a.tx > 0.3 ? 1 : a.tx < -0.3 ? -1 : 0;
    },
    pointerHeld() { return pointerHeld; },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
