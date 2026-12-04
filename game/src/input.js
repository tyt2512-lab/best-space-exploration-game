// Keyboard and pointer input for Astra Drift. Held keys give a thrust
// direction and hold-to-scan; one-shot presses (start or restart, pause, sonar
// ping) are queued as bit flags and taken once by the loop, so a press between
// two frames is never lost and never counted twice.
//
// Thrust: W A S D or the arrow keys. Scan: hold E (or Space while flying).
// Ping: click anywhere while flying — the sonar answers with the nearest
// unsurveyed site. Pause: P or Escape. Start / restart: Space, Enter or click.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;

const UP = new Set(['ArrowUp', 'KeyW']);
const DOWN = new Set(['ArrowDown', 'KeyS']);
const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const SCAN = new Set(['KeyE', 'Space']);
const CONFIRM = new Set(['Space', 'Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);

export function createInput(target) {
  let up = false;
  let down = false;
  let left = false;
  let right = false;
  let scan = false;
  let actions = 0;
  let ping = false;

  window.addEventListener('keydown', (event) => {
    if (UP.has(event.code)) up = true;
    else if (DOWN.has(event.code)) down = true;
    else if (LEFT.has(event.code)) left = true;
    else if (RIGHT.has(event.code)) right = true;
    else if (SCAN.has(event.code)) {
      scan = true;
      if (CONFIRM.has(event.code) && !event.repeat) actions |= ACTION_CONFIRM;
    } else if (CONFIRM.has(event.code)) {
      if (!event.repeat) actions |= ACTION_CONFIRM;
    } else if (PAUSE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else return;
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    if (UP.has(event.code)) up = false;
    else if (DOWN.has(event.code)) down = false;
    else if (LEFT.has(event.code)) left = false;
    else if (RIGHT.has(event.code)) right = false;
    else if (SCAN.has(event.code)) scan = false;
  });
  // A key released while the tab is hidden never sends keyup: let go of
  // everything on blur.
  window.addEventListener('blur', () => {
    up = false;
    down = false;
    left = false;
    right = false;
    scan = false;
  });
  target.addEventListener('pointerdown', () => {
    actions |= ACTION_CONFIRM;
    ping = true;
  });

  return {
    /** Thrust on each axis, -1..1. */
    thrust() {
      return {
        tx: (right ? 1 : 0) - (left ? 1 : 0),
        ty: (down ? 1 : 0) - (up ? 1 : 0),
      };
    },
    /** Whether the scan beam is held down. */
    scanHeld() {
      return scan;
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    /** Whether a sonar ping was asked for since the last call. */
    takePing() {
      const taken = ping;
      ping = false;
      return taken;
    },
  };
}
