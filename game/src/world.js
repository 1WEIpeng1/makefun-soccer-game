// Greenfield Cup — pure game logic. No drawing, no DOM, no sound:
// world.js only moves numbers around, so node can test the whole match
// headlessly. The browser (main.js) calls update() every frame with
// the live input and reads world.sound to know what to play.
//
// The match: 5-a-side, top-down. Red Rovers (home) attack right,
// Blue Comets (away) attack left. Two minutes on the clock, kick-off
// after every goal, full time at 0:00. The player controls the home
// player nearest the ball (the ring shows who); team-mates hold a
// shifted formation, opponents press, chase and shoot, goalkeepers
// track the ball and clear it. A pass is a kick aimed at a team-mate,
// a shot is a kick aimed anywhere else — the ball rises on a hard
// kick. Pressing the ball-carrier strips the ball after a short hold.

import {
  AI_SPEED,
  BALL_CATCH_SPEED,
  BALL_R,
  CONTROL_RADIUS,
  GAME_NAME,
  GK_SPEED,
  GOAL_BANNER_SECONDS,
  GOAL_DEPTH,
  GOAL_MOUTH,
  KICK_COOLDOWN,
  KICK_POWER,
  MATCH_SECONDS,
  PASS_POWER,
  PITCH,
  PLAYER_R,
  PLAYER_SPEED,
  PRESS_SECONDS,
  SPRINT_SPEED,
  STAMINA_DRAIN,
  STAMINA_REGEN,
  TEAMS,
  attackGoal,
  defendGoal,
  pitchCenter,
} from './config.js';
import { makeRng } from './random.js';

const CROWD_COUNT = 260;
const CROWD_COLORS = ['#f8f9fa', '#ffd43b', '#e599f7', '#63e6be', '#74c0fc', '#ffa8a8', '#ff8787', '#b2f2bb'];

// Formation spots, home defends the left goal. Away mirrors them.
function formationSpots(team) {
  const c = pitchCenter();
  const spots = [
    { role: 'GK', num: 1, x: PITCH.x + 46, y: c.y },
    { role: 'DF', num: 2, x: PITCH.x + 300, y: c.y - 150 },
    { role: 'DF', num: 3, x: PITCH.x + 300, y: c.y + 150 },
    { role: 'MF', num: 8, x: PITCH.x + 560, y: c.y },
    { role: 'FW', num: 9, x: PITCH.x + 830, y: c.y },
  ];
  if (team === 'away') {
    for (const s of spots) s.x = PITCH.x + PITCH.w - (s.x - PITCH.x);
  }
  return spots;
}

function buildPlayers() {
  const players = [];
  for (const team of ['home', 'away']) {
    for (const s of formationSpots(team)) {
      players.push({
        team,
        role: s.role,
        num: s.num,
        x: s.x,
        y: s.y,
        hx: s.x,
        hy: s.y,
        vx: 0,
        vy: 0,
        face: TEAMS[team].attack > 0 ? 0 : Math.PI,
        stamina: 100,
      });
    }
  }
  return players;
}

function buildCrowd(seed) {
  const next = makeRng(seed * 31 + 5);
  const dots = [];
  for (let i = 0; i < CROWD_COUNT; i++) {
    const side = Math.floor(next() * 4);
    let x;
    let y;
    if (side === 0) {
      x = PITCH.x + next() * PITCH.w;
      y = 80 + next() * 12;
    } else if (side === 1) {
      x = PITCH.x + next() * PITCH.w;
      y = PITCH.y + PITCH.h + 6 + next() * 12;
    } else if (side === 2) {
      x = 8 + next() * 32;
      y = PITCH.y + next() * PITCH.h;
    } else {
      x = PITCH.x + PITCH.w + 8 + next() * 32;
      y = PITCH.y + next() * PITCH.h;
    }
    dots.push({ x, y, color: CROWD_COLORS[Math.floor(next() * CROWD_COLORS.length)], phase: next() * Math.PI * 2 });
  }
  return dots;
}

export function createWorld(seed = 7) {
  const c = pitchCenter();
  const world = {
    screen: 'title',
    paused: false,
    seed,
    time: 0,
    clock: MATCH_SECONDS,
    score: { home: 0, away: 0 },
    players: buildPlayers(),
    ball: { x: c.x, y: c.y, vx: 0, vy: 0, z: 0, vz: 0, owner: null, lastTouch: null },
    controlled: 4,
    kickoffTeam: 'home',
    goalTimer: 0,
    goalTeam: null,
    aim: { x: c.x + 220, y: c.y, hasMouse: false },
    kickCooldown: 0,
    pressTime: 0,
    gkHold: 0,
    sound: null,
    muted: false,
    frozen: false,
    excitement: 0,
    winner: null,
    crowd: buildCrowd(seed),
    rng: makeRng(seed * 101 + 17),
  };
  resetPositions(world, 'home');
  return world;
}

// Put everybody on their formation spot; the kick-off team's forward
// takes the ball at the centre spot.
export function resetPositions(world, kickoffTeam) {
  const c = pitchCenter();
  for (const p of world.players) {
    p.x = p.hx;
    p.y = p.hy;
    p.vx = 0;
    p.vy = 0;
    p.face = TEAMS[p.team].attack > 0 ? 0 : Math.PI;
    p.stamina = 100;
  }
  const fw = world.players.find((p) => p.team === kickoffTeam && p.role === 'FW');
  const mf = world.players.find((p) => p.team === kickoffTeam && p.role === 'MF');
  const dir = TEAMS[kickoffTeam].attack;
  fw.x = c.x - 26 * dir;
  fw.y = c.y;
  mf.x = c.x - 84 * dir;
  mf.y = c.y;
  world.ball.x = c.x;
  world.ball.y = c.y;
  world.ball.vx = 0;
  world.ball.vy = 0;
  world.ball.z = 0;
  world.ball.vz = 0;
  world.ball.owner = world.players.indexOf(fw);
  world.ball.lastTouch = kickoffTeam;
  world.kickoffTeam = kickoffTeam;
  world.kickCooldown = 0;
  world.pressTime = 0;
  world.gkHold = 0;
  world.controlled = ballOwnerIsHome(world) ? world.ball.owner : nearestHomeToBall(world);
}

// Fresh match from the title screen or after full time.
export function startGame(world) {
  const fresh = createWorld(world.seed);
  fresh.screen = 'play';
  fresh.muted = world.muted;
  Object.assign(world, fresh);
  world.sound = 'whistle';
}

export function restart(world) {
  startGame(world);
}

function ballOwnerIsHome(world) {
  return world.ball.owner !== null && world.players[world.ball.owner].team === 'home';
}

export function controlledPlayer(world) {
  return world.players[world.controlled];
}

export function nearestHomeToBall(world) {
  let best = 0;
  let bestD = Infinity;
  for (let i = 0; i < 5; i++) {
    const d = dist(world.players[i], world.ball);
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  return best;
}

function dist(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function clampToPitch(p, margin = PLAYER_R) {
  p.x = Math.min(PITCH.x + PITCH.w - margin, Math.max(PITCH.x + margin, p.x));
  p.y = Math.min(PITCH.y + PITCH.h - margin, Math.max(PITCH.y + margin, p.y));
}

function moveToward(p, tx, ty, speed, dt) {
  const dx = tx - p.x;
  const dy = ty - p.y;
  const d = Math.hypot(dx, dy);
  if (d < 1) return;
  const step = Math.min(d, speed * dt);
  p.x += (dx / d) * step;
  p.y += (dy / d) * step;
  p.face = Math.atan2(dy, dx);
  clampToPitch(p);
}

// ---- kicking ----

// A kick toward (aimX, aimY). If a team-mate stands near the aim line
// it is a pass to them (softer, ball stays low); anything else is a
// shot (hard, the ball rises). Returns 'pass', 'shot' or null.
export function kickBall(world, aimX, aimY) {
  const owner = world.ball.owner;
  if (owner === null) return null;
  if (world.kickCooldown > 0) return null;
  const kicker = world.players[owner];
  const dx = aimX - world.ball.x;
  const dy = aimY - world.ball.y;
  const aimLen = Math.hypot(dx, dy) || 1;
  const ux = dx / aimLen;
  const uy = dy / aimLen;

  // Best pass target: a team-mate ahead, close to the aim line.
  let target = null;
  let targetScore = Infinity;
  for (let i = 0; i < world.players.length; i++) {
    if (i === owner) continue;
    const mate = world.players[i];
    if (mate.team !== kicker.team) continue;
    const mx = mate.x - world.ball.x;
    const my = mate.y - world.ball.y;
    const along = mx * ux + my * uy;
    if (along < 40 || along > 560) continue;
    const across = Math.abs(mx * uy - my * ux);
    if (across > 90) continue;
    const score = across + along * 0.15;
    if (score < targetScore) {
      targetScore = score;
      target = mate;
    }
  }

  let power;
  let kind;
  let tx = aimX;
  let ty = aimY;
  if (target) {
    // Lead the receiver a little so the pass arrives at their feet.
    tx = target.x + target.vx * 0.15;
    ty = target.y + target.vy * 0.15;
    power = PASS_POWER;
    kind = 'pass';
  } else {
    power = KICK_POWER;
    kind = 'shot';
  }
  const kx = tx - world.ball.x;
  const ky = ty - world.ball.y;
  const kl = Math.hypot(kx, ky) || 1;
  world.ball.vx = (kx / kl) * power;
  world.ball.vy = (ky / kl) * power;
  world.ball.z = kind === 'shot' ? 30 : 8;
  world.ball.vz = kind === 'shot' ? -70 : -20;
  world.ball.owner = null;
  world.ball.lastTouch = kicker.team;
  kicker.face = Math.atan2(ky, kx);
  world.kickCooldown = KICK_COOLDOWN;
  world.pressTime = 0;
  world.sound = 'kick';
  return kind;
}

// The controlled player kicks toward the mouse (or the goal they
// attack when the mouse never moved).
function tryKick(world, input) {
  if (world.ball.owner === null) return;
  if (world.players[world.ball.owner].team !== 'home') return;
  if (world.controlled !== world.ball.owner) return;
  const aim = world.aim.hasMouse
    ? { x: world.aim.x, y: world.aim.y }
    : attackGoal('home');
  kickBall(world, aim.x, aim.y);
}

// ---- goals, kick-off, full time ----

function scoreGoal(world, scoringTeam) {
  world.score[scoringTeam] += 1;
  world.goalTeam = scoringTeam;
  world.screen = 'goal';
  world.goalTimer = GOAL_BANNER_SECONDS;
  world.excitement = 3;
  world.sound = 'goal';
  // Park the ball in the net so the banner frame shows it there.
  const c = pitchCenter();
  const gx = scoringTeam === 'home' ? PITCH.x + PITCH.w + GOAL_DEPTH - 8 : PITCH.x - GOAL_DEPTH + 8;
  world.ball.x = gx;
  world.ball.y = c.y;
  world.ball.vx = 0;
  world.ball.vy = 0;
  world.ball.z = 0;
  world.ball.vz = 0;
  world.ball.owner = null;
}

function kickoff(world, team) {
  resetPositions(world, team);
  world.screen = 'play';
  world.goalTeam = null;
  world.sound = 'whistle';
}

function endMatch(world) {
  world.clock = 0;
  world.screen = 'end';
  world.winner =
    world.score.home > world.score.away ? 'home' : world.score.away > world.score.home ? 'away' : 'draw';
  world.sound = 'whistle';
  world.excitement = 0;
}

export function formatClock(seconds) {
  const total = Math.max(0, Math.ceil(seconds));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

// ---- per-frame movement ----

function updateControlled(world, dt, input) {
  const p = world.players[world.controlled];
  let dx = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  let dy = (input.down ? 1 : 0) - (input.up ? 1 : 0);
  const len = Math.hypot(dx, dy);
  if (len > 0) {
    dx /= len;
    dy /= len;
  }
  const sprinting = Boolean(input.sprint) && p.stamina > 0 && len > 0;
  const speed = sprinting ? SPRINT_SPEED : PLAYER_SPEED;
  p.x += dx * speed * dt;
  p.y += dy * speed * dt;
  if (len > 0) p.face = Math.atan2(dy, dx);
  clampToPitch(p);
  if (sprinting) p.stamina = Math.max(0, p.stamina - STAMINA_DRAIN * dt);
  else p.stamina = Math.min(100, p.stamina + STAMINA_REGEN * dt);
}

function updateAi(world, dt) {
  const ball = world.ball;
  const c = pitchCenter();
  const owner = ball.owner === null ? null : world.players[ball.owner];

  for (let i = 0; i < world.players.length; i++) {
    const p = world.players[i];
    if (i === world.controlled) continue; // the human drives this one
    p.stamina = Math.min(100, p.stamina + STAMINA_REGEN * dt);

    // The ball-carrier's own brain: dribble, shoot, or clear.
    if (owner === p) {
      if (p.role === 'GK') {
        world.gkHold += dt;
        if (world.gkHold > 0.5) {
          // Clear upfield to the furthest forward team-mate.
          const mates = world.players.filter((q) => q.team === p.team && q.role !== 'GK');
          const target = mates.reduce((a, b) =>
            Math.abs(b.x - defendGoal(p.team).x) > Math.abs(a.x - defendGoal(p.team).x) ? b : a,
          );
          kickBall(world, target.x, target.y);
          world.gkHold = 0;
        }
        continue;
      }
      if (p.team === 'away') {
        const goal = attackGoal('away');
        const dGoal = dist(p, goal);
        const pressed = world.players.some((q) => q.team === 'home' && dist(q, p) < 48);
        if (dGoal < 320) {
          // Shoot at a corner, with a seeded wobble so it is not perfect.
          const corner = c.y + (world.rng() < 0.5 ? -1 : 1) * (GOAL_MOUTH / 2 - 14);
          kickBall(world, goal.x, corner);
        } else if (pressed && world.rng() < 0.4) {
          // Pressed: lay it off to the team-mate furthest upfield.
          const mates = world.players.filter((q) => q.team === 'away' && q !== p);
          const target = mates.reduce((a, b) => (b.x < a.x ? b : a));
          kickBall(world, target.x, target.y);
        } else {
          // Dribble toward the goal with a little weave.
          const weave = Math.sin(world.time * 2.2 + i) * 40;
          moveToward(p, goal.x, goal.y + weave, AI_SPEED, dt);
        }
      } else {
        // A home team-mate with the ball (a pass found them): carry it
        // upfield a touch, then look for the forward.
        const goal = attackGoal('home');
        if (dist(p, goal) < 300) {
          const corner = c.y + (world.rng() < 0.5 ? -1 : 1) * (GOAL_MOUTH / 2 - 14);
          kickBall(world, goal.x, corner);
        } else {
          moveToward(p, goal.x, p.hy, AI_SPEED * 0.9, dt);
        }
      }
      continue;
    }

    // Goalkeepers: hold the line between ball and goal, rush a loose
    // ball that comes close.
    if (p.role === 'GK') {
      const goal = defendGoal(p.team);
      const gx = goal.x + (p.team === 'home' ? 34 : -34);
      const gy = Math.min(c.y + 62, Math.max(c.y - 62, ball.y));
      if (ball.owner === null && dist(p, ball) < 130 && Math.abs(ball.x - goal.x) < 280) {
        moveToward(p, ball.x, ball.y, GK_SPEED, dt);
      } else {
        moveToward(p, gx, gy, GK_SPEED, dt);
      }
      continue;
    }

    // The nearest outfield opponent chases the ball — or the carrier
    // when somebody owns it; everyone else holds a formation spot
    // shifted toward the ball.
    const isChaser =
      p.team === 'away' &&
      world.players
        .filter((q) => q.team === 'away' && q.role !== 'GK')
        .every((q) => dist(q, ball) >= dist(p, ball));
    if (isChaser) {
      const target = owner !== null ? owner : ball;
      moveToward(p, target.x, target.y, AI_SPEED, dt);
    } else {
      const shift = 0.25;
      const tx = p.hx + (ball.x - c.x) * shift;
      const ty = p.hy + (ball.y - c.y) * shift;
      moveToward(p, tx, ty, AI_SPEED * 0.92, dt);
    }
  }
}

function updateBall(world, dt) {
  const ball = world.ball;
  const c = pitchCenter();
  if (ball.owner !== null) {
    const owner = world.players[ball.owner];
    ball.x = owner.x + Math.cos(owner.face) * (PLAYER_R + BALL_R + 2);
    ball.y = owner.y + Math.sin(owner.face) * (PLAYER_R + BALL_R + 2);
    if (ball.z > 0) {
      ball.z = Math.max(0, ball.z + ball.vz * dt);
      ball.vz -= 220 * dt;
    }
    return;
  }
  // Loose ball: friction, then the walls — except through a goal mouth.
  const damp = Math.exp(-1.1 * dt);
  ball.vx *= damp;
  ball.vy *= damp;
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  if (ball.z > 0 || ball.vz !== 0) {
    ball.z += ball.vz * dt;
    ball.vz -= 260 * dt;
    if (ball.z <= 0) {
      ball.z = 0;
      ball.vz = 0;
    }
  }
  if (Math.abs(ball.vx) < 4) ball.vx = 0;
  if (Math.abs(ball.vy) < 4) ball.vy = 0;

  const inMouth = Math.abs(ball.y - c.y) < GOAL_MOUTH / 2;
  if (ball.y - BALL_R < PITCH.y) {
    ball.y = PITCH.y + BALL_R;
    ball.vy = Math.abs(ball.vy) * 0.55;
    world.sound = world.sound ?? 'bounce';
  } else if (ball.y + BALL_R > PITCH.y + PITCH.h) {
    ball.y = PITCH.y + PITCH.h - BALL_R;
    ball.vy = -Math.abs(ball.vy) * 0.55;
    world.sound = world.sound ?? 'bounce';
  }
  if (ball.x - BALL_R < PITCH.x) {
    if (inMouth) {
      if (ball.x < PITCH.x - 4) scoreGoal(world, 'away');
    } else {
      ball.x = PITCH.x + BALL_R;
      ball.vx = Math.abs(ball.vx) * 0.55;
    }
  } else if (ball.x + BALL_R > PITCH.x + PITCH.w) {
    if (inMouth) {
      if (ball.x > PITCH.x + PITCH.w + 4) scoreGoal(world, 'home');
    } else {
      ball.x = PITCH.x + PITCH.w - BALL_R;
      ball.vx = -Math.abs(ball.vx) * 0.55;
    }
  }
}

// A slow ball near a player is trapped; a fast one runs through.
function tryPossession(world) {
  const ball = world.ball;
  if (ball.owner !== null) return;
  if (Math.hypot(ball.vx, ball.vy) >= BALL_CATCH_SPEED) return;
  let best = -1;
  let bestD = CONTROL_RADIUS;
  for (let i = 0; i < world.players.length; i++) {
    const d = dist(world.players[i], ball);
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  if (best >= 0) {
    ball.owner = best;
    ball.lastTouch = world.players[best].team;
    ball.vx = 0;
    ball.vy = 0;
    world.pressTime = 0;
  }
}

// An opponent camped on the ball-carrier strips the ball.
function tryPress(world, dt) {
  const ball = world.ball;
  if (ball.owner === null) {
    world.pressTime = 0;
    return;
  }
  const carrier = world.players[ball.owner];
  const pressed = world.players.some(
    (q) => q.team !== carrier.team && dist(q, carrier) < PLAYER_R + 8,
  );
  if (!pressed) {
    world.pressTime = 0;
    return;
  }
  world.pressTime += dt;
  if (world.pressTime >= PRESS_SECONDS) {
    ball.owner = null;
    ball.vx = Math.cos(carrier.face) * 90;
    ball.vy = Math.sin(carrier.face) * 90;
    world.pressTime = 0;
    world.sound = 'kick';
  }
}

// ---- frame step ----

export function update(world, dt, input = {}) {
  world.time += dt;
  if (world.frozen) return;
  if (world.screen === 'title' || world.screen === 'end') return;
  if (world.paused) return;
  if (world.screen === 'goal') {
    world.goalTimer -= dt;
    world.excitement = Math.max(0, world.goalTimer);
    if (world.goalTimer <= 0) {
      // The team that conceded kicks off.
      kickoff(world, world.goalTeam === 'home' ? 'away' : 'home');
    }
    return;
  }

  world.clock -= dt;
  if (world.clock <= 0) {
    endMatch(world);
    return;
  }
  world.kickCooldown = Math.max(0, world.kickCooldown - dt);
  world.excitement = Math.max(0, world.excitement - dt);

  // Control follows the ball: its owner when we have it, else the
  // home player nearest to it.
  world.controlled = ballOwnerIsHome(world) ? world.ball.owner : nearestHomeToBall(world);
  if (input.aimX !== undefined && input.aimY !== undefined) {
    world.aim.x = input.aimX;
    world.aim.y = input.aimY;
    world.aim.hasMouse = true;
  }

  updateControlled(world, dt, input);
  updateAi(world, dt);
  updateBall(world, dt);
  tryPossession(world);
  tryPress(world, dt);
  if (input.kick) tryKick(world, input);
}

// True when the match is running and nobody owns a loose ball chase.
export function isIdle(world) {
  return world.screen === 'play' && world.ball.owner !== null;
}

// Small snapshot for tests and the debug hook.
export function snapshot(world) {
  return {
    game: GAME_NAME,
    screen: world.screen,
    paused: world.paused,
    clock: formatClock(world.clock),
    clockSeconds: Math.round(world.clock * 10) / 10,
    score: { ...world.score },
    ball: {
      x: Math.round(world.ball.x),
      y: Math.round(world.ball.y),
      owner: world.ball.owner,
      ownerTeam: world.ball.owner === null ? null : world.players[world.ball.owner].team,
    },
    controlled: world.controlled,
    controlledTeam: world.players[world.controlled].team,
    controlledStamina: Math.round(world.players[world.controlled].stamina),
    goalTeam: world.goalTeam,
    winner: world.winner,
  };
}
