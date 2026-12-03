// Keyboard and mouse: arrows/WASD to drive, Enter/Space or a click to confirm, P or Esc to pause.
// The canvas reports clicks in logical 1280x720 coordinates, so the renderer and the buttons agree.
import { VIEW } from './config.js';

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;

export function createInput(canvas) {
  const keys = new Set();
  let actions = 0;
  let click = null;

  function keyDown(event) {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(event.key)) event.preventDefault();
    if (event.repeat) return;
    keys.add(event.key.toLowerCase());
    if (event.key === 'Enter' || event.key === ' ') actions |= ACTION_CONFIRM;
    if (event.key === 'p' || event.key === 'P' || event.key === 'Escape') actions |= ACTION_PAUSE;
  }

  function keyUp(event) {
    keys.delete(event.key.toLowerCase());
  }

  function pointerDown(event) {
    const rect = canvas.getBoundingClientRect();
    const scaleX = VIEW.width / rect.width;
    const scaleY = VIEW.height / rect.height;
    click = {
      x: (event.clientX - rect.left) * scaleX,
      y: (event.clientY - rect.top) * scaleY,
    };
    // No ACTION_CONFIRM here on purpose: a click anywhere used to start/restart the race
    // at once. The game only confirms a click that lands inside the active button
    // (main.js checks the click against BUTTON_START / BUTTON_AGAIN); keyboard Enter/Space
    // still confirms from anywhere.
  }

  window.addEventListener('keydown', keyDown);
  window.addEventListener('keyup', keyUp);
  canvas.addEventListener('pointerdown', pointerDown);

  return {
    /** Steering and throttle right now: { steer: -1..1, throttle: -1..1 }. */
    drive() {
      const left = keys.has('arrowleft') || keys.has('a');
      const right = keys.has('arrowright') || keys.has('d');
      const up = keys.has('arrowup') || keys.has('w');
      const down = keys.has('arrowdown') || keys.has('s');
      return {
        steer: (left ? -1 : 0) + (right ? 1 : 0),
        throttle: (up ? 1 : 0) + (down ? -1 : 0),
      };
    },
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    takeClick() {
      const taken = click;
      click = null;
      return taken;
    },
  };
}
