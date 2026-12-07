// Greenfield Cup — screenshot staging. `?shot=start|play|goal|end`
// (plus `?seed=N`) freezes one fixed frame so captures are identical
// every run: the state is written directly, the clock is stopped, and
// the players are placed where a real match would put them.

import { PITCH, pitchCenter } from './config.js';

function stage(world, screen, setup) {
  world.screen = screen;
  world.paused = false;
  world.sound = null; // a staged frame never plays a stale effect
  world.time = 3.7;
  world.frozen = true;
  setup(world);
}

// Move a player by team + role + index among that role (DF has two).
function place(world, team, role, nth, x, y, face = null) {
  const matches = world.players.filter((q) => q.team === team && q.role === role);
  const p = matches[nth] ?? matches[0];
  p.x = x;
  p.y = y;
  if (face !== null) p.face = face;
}

export function applyShot(world, name) {
  const c = pitchCenter();
  switch (name) {
    case 'start':
      // Title screen over a fresh pitch: everybody on formation.
      stage(world, 'title', (w) => {
        w.clock = 120;
        w.score = { home: 0, away: 0 };
      });
      break;
    case 'play': {
      // Mid-match: 1-0 to the Rovers, 1:18 left, the home forward
      // carrying the ball up the right wing with the defence chasing.
      stage(world, 'play', (w) => {
        w.clock = 78;
        w.score = { home: 1, away: 0 };
        w.ball.owner = null;
        w.ball.x = 880;
        w.ball.y = 300;
        w.ball.vx = 0;
        w.ball.vy = 0;
        place(w, 'home', 'FW', 0, 852, 296, -0.3);
        w.ball.owner = w.players.indexOf(w.players.find((q) => q.team === 'home' && q.role === 'FW'));
        place(w, 'home', 'MF', 0, 700, 380, 0);
        place(w, 'home', 'DF', 0, 420, 240, 0.4);
        place(w, 'home', 'DF', 1, 430, 520, 0);
        place(w, 'home', 'GK', 0, PITCH.x + 46, c.y + 30, 0);
        place(w, 'away', 'FW', 0, 930, 340, Math.PI);
        place(w, 'away', 'MF', 0, 760, 420, Math.PI);
        place(w, 'away', 'DF', 0, 1010, 260, Math.PI);
        place(w, 'away', 'DF', 1, 1020, 500, Math.PI);
        place(w, 'away', 'GK', 0, PITCH.x + PITCH.w - 46, c.y - 20, Math.PI);
        w.controlled = w.ball.owner;
        w.aim = { x: 1120, y: 320, hasMouse: true };
      });
      break;
    }
    case 'goal': {
      // The moment after a goal: ball in the right-hand net, GOAL!
      // banner up, 1-0, crowd jumping.
      stage(world, 'goal', (w) => {
        w.clock = 63;
        w.score = { home: 1, away: 0 };
        w.goalTeam = 'home';
        w.goalTimer = 2.0;
        w.excitement = 2.4;
        w.ball.owner = null;
        w.ball.x = PITCH.x + PITCH.w + 18;
        w.ball.y = c.y;
        w.ball.vx = 0;
        w.ball.vy = 0;
        place(w, 'home', 'FW', 0, 1080, 330, 0.2);
        place(w, 'home', 'MF', 0, 900, 430, 0);
        place(w, 'home', 'DF', 0, 620, 260, 0);
        place(w, 'home', 'DF', 1, 640, 520, 0);
        place(w, 'home', 'GK', 0, PITCH.x + 46, c.y, 0);
        place(w, 'away', 'FW', 0, 980, 300, Math.PI);
        place(w, 'away', 'MF', 0, 820, 380, Math.PI);
        place(w, 'away', 'DF', 0, 1120, 250, Math.PI);
        place(w, 'away', 'DF', 1, 1130, 500, Math.PI);
        place(w, 'away', 'GK', 0, PITCH.x + PITCH.w - 60, c.y + 40, Math.PI);
        w.controlled = 4;
      });
      break;
    }
    case 'end': {
      // Full time: Rovers 2, Comets 1, everybody walked back in.
      stage(world, 'end', (w) => {
        w.clock = 0;
        w.score = { home: 2, away: 1 };
        w.winner = 'home';
        w.ball.owner = null;
        w.ball.x = c.x;
        w.ball.y = c.y;
        place(w, 'home', 'FW', 0, 700, 330, 0);
        place(w, 'home', 'MF', 0, 560, 420, 0);
        place(w, 'home', 'DF', 0, 380, 260, 0);
        place(w, 'home', 'DF', 1, 390, 500, 0);
        place(w, 'home', 'GK', 0, PITCH.x + 46, c.y, 0);
        place(w, 'away', 'FW', 0, 620, 400, Math.PI);
        place(w, 'away', 'MF', 0, 760, 300, Math.PI);
        place(w, 'away', 'DF', 0, 980, 260, Math.PI);
        place(w, 'away', 'DF', 1, 990, 500, Math.PI);
        place(w, 'away', 'GK', 0, PITCH.x + PITCH.w - 46, c.y, Math.PI);
        w.controlled = 4;
      });
      break;
    }
    default:
      return false;
  }
  return true;
}
