// Greenfield Cup — keyboard + pointer. The canvas is scaled to fit
// its box, so every pointer event is mapped back into virtual
// 1280x720 pixels before the world ever sees it. Held keys steer the
// ringed player; one-shot presses (kick, start, pause, mute,
// restart) are queued and taken once by the loop, so a press between
// two frames is never lost and never counted twice.

import { VIEW_H, VIEW_W } from './config.js';
import { restart, startGame } from './world.js';

export const ACTION_KICK = 1;
export const ACTION_CONFIRM = 2;
export const ACTION_PAUSE = 4;
export const ACTION_MUTE = 8;
export const ACTION_RESTART = 16;

const UP = new Set(['ArrowUp', 'KeyW']);
const DOWN = new Set(['ArrowDown', 'KeyS']);
const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const SPRINT = new Set(['ShiftLeft', 'ShiftRight']);
const KICK = new Set(['Space']);
const CONFIRM = new Set(['Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);
const MUTE = new Set(['KeyM']);
const RESTART = new Set(['KeyR']);

export function toVirtual(canvas, clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((clientX - rect.left) / rect.width) * VIEW_W,
    y: ((clientY - rect.top) / rect.height) * VIEW_H,
  };
}

// Where a virtual point lands on screen (for tests driving real clicks).
export function toScreen(canvas, vx, vy) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: rect.left + (vx / VIEW_W) * rect.width,
    y: rect.top + (vy / VIEW_H) * rect.height,
  };
}

export function attachInput(canvas, world, audio) {
  const keys = { up: false, down: false, left: false, right: false, sprint: false };
  let actions = 0;

  function aimAt(clientX, clientY) {
    const p = toVirtual(canvas, clientX, clientY);
    world.aim.x = p.x;
    world.aim.y = p.y;
    world.aim.hasMouse = true;
  }

  canvas.addEventListener('pointermove', (event) => aimAt(event.clientX, event.clientY));
  canvas.addEventListener('pointerdown', (event) => {
    if (event.button !== 0) return; // primary button only
    aimAt(event.clientX, event.clientY);
    if (world.screen === 'title') startGame(world);
    else if (world.screen === 'end') restart(world);
    else if (world.screen === 'play' && !world.paused) actions |= ACTION_KICK;
  });

  window.addEventListener('keydown', (event) => {
    if (UP.has(event.code)) keys.up = true;
    else if (DOWN.has(event.code)) keys.down = true;
    else if (LEFT.has(event.code)) keys.left = true;
    else if (RIGHT.has(event.code)) keys.right = true;
    else if (SPRINT.has(event.code)) keys.sprint = true;
    else if (KICK.has(event.code)) {
      if (!event.repeat) {
        if (world.screen === 'title') startGame(world);
        else if (world.screen === 'end') restart(world);
        else if (world.screen === 'play' && !world.paused) actions |= ACTION_KICK;
      }
    } else if (CONFIRM.has(event.code)) {
      if (!event.repeat) actions |= ACTION_CONFIRM;
    } else if (PAUSE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else if (MUTE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_MUTE;
    } else if (RESTART.has(event.code)) {
      if (!event.repeat) actions |= ACTION_RESTART;
    } else return;
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.code)) {
      event.preventDefault();
    }
  });
  window.addEventListener('keyup', (event) => {
    if (UP.has(event.code)) keys.up = false;
    else if (DOWN.has(event.code)) keys.down = false;
    else if (LEFT.has(event.code)) keys.left = false;
    else if (RIGHT.has(event.code)) keys.right = false;
    else if (SPRINT.has(event.code)) keys.sprint = false;
  });
  // A key released while the tab is hidden never sends keyup: let go
  // of everything on blur.
  window.addEventListener('blur', () => {
    keys.up = keys.down = keys.left = keys.right = keys.sprint = false;
  });

  return {
    // The frame's input for world.update(): held keys plus one kick edge.
    frameInput() {
      const kick = (actions & ACTION_KICK) !== 0;
      actions &= ~ACTION_KICK;
      return {
        up: keys.up,
        down: keys.down,
        left: keys.left,
        right: keys.right,
        sprint: keys.sprint,
        kick,
        aimX: world.aim.x,
        aimY: world.aim.y,
      };
    },
    // The one-shot presses since the last call, as ACTION_* flags.
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}

// Shared screen keys, handled by main.js each frame.
export function handleActions(world, actions) {
  if (actions & ACTION_CONFIRM) {
    if (world.screen === 'title') startGame(world);
    else if (world.screen === 'end') restart(world);
  }
  if (actions & ACTION_PAUSE && world.screen === 'play') {
    world.paused = !world.paused;
  }
  if (actions & ACTION_MUTE) {
    world.muted = !world.muted;
  }
  if (actions & ACTION_RESTART && (world.screen === 'end' || world.screen === 'play')) {
    restart(world);
  }
  void actions;
}
