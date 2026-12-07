// Greenfield Cup — boot + game loop. Builds the world from the URL
// (?seed=N, ?shot=start|play|goal|end), wires input and sound, then
// runs a clamped-dt loop: update the world, play any sound it queued,
// paint the frame.

import { VIEW_H, VIEW_W } from './config.js';
import { createWorld, snapshot, update } from './world.js';
import { render } from './render.js';
import { attachInput, handleActions } from './input.js';
import { createAudio, playSound } from './audio.js';
import { applyShot } from './shots.js';

const params = new URLSearchParams(window.location.search);
const seed = Number(params.get('seed') ?? 7) || 7;

const canvas = document.getElementById('game');
canvas.width = VIEW_W;
canvas.height = VIEW_H;

const ctx = canvas.getContext('2d');
const world = createWorld(seed);
const audio = createAudio();

const shot = params.get('shot');
if (shot) applyShot(world, shot);

const input = attachInput(canvas, world, audio);

// Debug hook for the automated browser test: read-only state + the
// same input path a real player takes.
window.__game = {
  world,
  snapshot: () => snapshot(world),
  kickAt: (x, y) => {
    world.aim.x = x;
    world.aim.y = y;
    world.aim.hasMouse = true;
    update(world, 1 / 60, { kick: true, aimX: x, aimY: y });
  },
  key: (code, down) => {
    window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code }));
  },
};

const status = document.getElementById('status');
function announce(message) {
  if (status) status.textContent = message;
}

let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = world.frozen ? 0 : Math.min(0.05, (now - last) / 1000);
  last = now;
  const frameInput = input.frameInput();
  handleActions(world, input.takeActions());
  update(world, dt, frameInput);
  if (world.sound) {
    const name = world.sound;
    world.sound = null;
    audio.muted = world.muted;
    playSound(audio, name);
  }
  render(ctx, world);
}

if (shot) {
  // A staged shot paints twice and signals readiness for a screenshot.
  let painted = 0;
  function paint() {
    render(ctx, world);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
} else {
  announce('Greenfield Cup. Press Space or click to kick off.');
  requestAnimationFrame(frame);
}
