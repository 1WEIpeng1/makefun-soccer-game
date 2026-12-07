// Greenfield Cup — headless logic tests (node, no browser).
// Covers kick-off, movement + sprint stamina, pass vs shot, goals
// and the kick-off after them, the match clock and full time,
// restart, pressing, trapping a loose ball, and the AI chase and
// goalkeeper tracking.

import {
  createWorld,
  formatClock,
  kickBall,
  nearestHomeToBall,
  restart,
  snapshot,
  startGame,
  update,
} from '../game/src/world.js';
import { PITCH, pitchCenter } from '../game/src/config.js';

let passed = 0;
let failed = 0;

function check(name, cond, extra = '') {
  if (cond) {
    passed++;
    console.log(`  ok  ${name}`);
  } else {
    failed++;
    console.log(`FAIL  ${name} ${extra}`);
  }
}

function step(world, seconds, input = {}) {
  const n = Math.round(seconds / (1 / 60));
  for (let i = 0; i < n; i++) update(world, 1 / 60, input);
}

console.log('== kick-off ==');
{
  const w = createWorld(7);
  startGame(w);
  const s = snapshot(w);
  check('starts in play', s.screen === 'play');
  check('clock starts at 02:00', s.clock === '02:00', s.clock);
  check('score starts 0-0', s.score.home === 0 && s.score.away === 0);
  check('home forward has the ball at the centre spot', s.ball.owner === 4 && s.ball.ownerTeam === 'home');
  check('controlled player is the ball-carrier', s.controlled === 4);
  check('ball is at the centre spot', Math.abs(w.ball.x - pitchCenter().x) < 30 && Math.abs(w.ball.y - pitchCenter().y) < 5);
  check('formatClock(78) is 01:18', formatClock(78) === '01:18');
  check('formatClock(0) is 00:00', formatClock(0) === '00:00');
}

console.log('== movement + sprint stamina ==');
{
  const w = createWorld(7);
  startGame(w);
  const x0 = w.players[4].x;
  step(w, 0.5, { right: true });
  check('controlled player moves right', w.players[4].x > x0 + 50, `${x0} -> ${w.players[4].x}`);
  check('ball dribbles along with its carrier', w.ball.owner === 4);
  const stamina0 = w.players[4].stamina;
  step(w, 1, { right: true, sprint: true });
  check('sprinting drains stamina', w.players[4].stamina < stamina0 - 10, `${stamina0} -> ${w.players[4].stamina}`);
  step(w, 2, {});
  check('stamina recovers when not sprinting', w.players[4].stamina > 90, `${w.players[4].stamina}`);
}

console.log('== pass vs shot ==');
{
  const w = createWorld(7);
  startGame(w);
  // Aim at the home midfielder behind the forward: a pass.
  const mf = w.players[3];
  const kind1 = kickBall(w, mf.x, mf.y);
  check('kick at a team-mate is a pass', kind1 === 'pass', kind1);
  check('pass releases the ball', w.ball.owner === null);
  check('pass is softer than a shot', Math.hypot(w.ball.vx, w.ball.vy) < 500, `${Math.hypot(w.ball.vx, w.ball.vy)}`);
  check('pass stays low', w.ball.z < 15, `${w.ball.z}`);

  const w2 = createWorld(7);
  startGame(w2);
  // Aim at the away goal with nobody in the line: a shot.
  const kind2 = kickBall(w2, PITCH.x + PITCH.w, pitchCenter().y);
  check('kick at the goal is a shot', kind2 === 'shot', kind2);
  check('shot is hard', Math.hypot(w2.ball.vx, w2.ball.vy) > 600);
  check('shot rises off the grass', w2.ball.z > 20, `${w2.ball.z}`);

  // Cooldown: a second kick at once does nothing.
  const kind3 = kickBall(w2, PITCH.x + PITCH.w, pitchCenter().y);
  check('kick during cooldown is ignored', kind3 === null);
}

console.log('== goal, banner, kick-off ==');
{
  const w = createWorld(7);
  startGame(w);
  // Roll the ball into the right-hand goal mouth.
  w.ball.owner = null;
  w.ball.x = PITCH.x + PITCH.w - 30;
  w.ball.y = pitchCenter().y;
  w.ball.vx = 400;
  w.ball.vy = 0;
  step(w, 0.5);
  const s = snapshot(w);
  check('ball in the right net scores for home', s.score.home === 1 && s.score.away === 0, JSON.stringify(s.score));
  check('goal banner shows', s.screen === 'goal' && s.goalTeam === 'home');
  check('ball is parked in the net', w.ball.x > PITCH.x + PITCH.w, `${w.ball.x}`);
  // Step frame by frame until the banner ends: the very frame play
  // resumes is the kick-off, before the AI has moved.
  for (let i = 0; i < 200 && w.screen !== 'play'; i++) update(w, 1 / 60, {});
  const s2 = snapshot(w);
  check('banner ends and play resumes', s2.screen === 'play', s2.screen);
  check('the conceding team kicks off', s2.ball.ownerTeam === 'away' && s2.ball.owner === 9, JSON.stringify(s2.ball));
  check('kick-off is back at the centre spot', Math.abs(w.ball.x - pitchCenter().x) < 40, `${w.ball.x}`);

  // The other end: a goal for the away side.
  const w3 = createWorld(7);
  startGame(w3);
  w3.ball.owner = null;
  w3.ball.x = PITCH.x + 30;
  w3.ball.y = pitchCenter().y;
  w3.ball.vx = -400;
  w3.ball.vy = 0;
  step(w3, 0.5);
  check('ball in the left net scores for away', snapshot(w3).score.away === 1, JSON.stringify(snapshot(w3).score));
}

console.log('== clock and full time ==');
{
  const w = createWorld(7);
  startGame(w);
  w.score = { home: 2, away: 1 };
  w.clock = 0.5;
  step(w, 1);
  const s = snapshot(w);
  check('clock running out ends the match', s.screen === 'end', s.screen);
  check('clock reads 00:00', s.clock === '00:00');
  check('winner is the home side at 2-1', s.winner === 'home', s.winner);

  const w2 = createWorld(7);
  startGame(w2);
  w2.clock = 0.5;
  step(w2, 1);
  check('a 0-0 finish is a draw', snapshot(w2).winner === 'draw');
}

console.log('== restart ==');
{
  const w = createWorld(7);
  startGame(w);
  w.score = { home: 3, away: 0 };
  w.clock = 0.5;
  step(w, 1);
  check('match ended before restart', w.screen === 'end');
  restart(w);
  const s = snapshot(w);
  check('restart clears the score and clock', s.score.home === 0 && s.clock === '02:00', JSON.stringify(s));
  check('restart is back in play with the ball at centre', s.screen === 'play' && s.ball.owner === 4);
}

console.log('== pressing strips the ball ==');
{
  const w = createWorld(7);
  startGame(w);
  // An away forward camps on the home carrier.
  const carrier = w.players[4];
  w.players[9].x = carrier.x + 10;
  w.players[9].y = carrier.y;
  // Step until the press pops the ball loose, then a few frames more:
  // the presser standing on the spot traps it at once.
  let popped = false;
  for (let i = 0; i < 60 && !popped; i++) {
    update(w, 1 / 60, {});
    popped = w.ball.owner === null;
  }
  check('a sustained press pops the ball loose', popped, JSON.stringify(snapshot(w).ball));
  step(w, 0.05);
  check('the presser traps the loose ball', w.ball.owner === 9, JSON.stringify(snapshot(w).ball));
}

console.log('== trapping a loose ball ==');
{
  const w = createWorld(7);
  startGame(w);
  w.ball.owner = null;
  w.ball.x = 620;
  w.ball.y = 385;
  w.ball.vx = 0;
  w.ball.vy = 0;
  step(w, 0.2);
  check('a slow ball at a player’s feet is trapped', w.ball.owner === 4, JSON.stringify(snapshot(w).ball));

  // A fast ball runs through: nobody traps it.
  const w2 = createWorld(7);
  startGame(w2);
  w2.ball.owner = null;
  w2.ball.x = 620;
  w2.ball.y = 385;
  w2.ball.vx = 500;
  w2.ball.vy = 0;
  step(w2, 0.1);
  check('a fast ball is not trapped', w2.ball.owner === null, JSON.stringify(snapshot(w2).ball));
}

console.log('== AI: chase and goalkeeper ==');
{
  const w = createWorld(7);
  startGame(w);
  w.ball.owner = null;
  w.ball.x = 1000;
  w.ball.y = 200;
  w.ball.vx = 0;
  w.ball.vy = 0;
  const chaser = w.players[6]; // away DF, nearest to the ball
  const d0 = Math.hypot(chaser.x - w.ball.x, chaser.y - w.ball.y);
  step(w, 1);
  const d1 = Math.hypot(chaser.x - w.ball.x, chaser.y - w.ball.y);
  check('nearest opponent chases the loose ball', d1 < d0, `${d0.toFixed(0)} -> ${d1.toFixed(0)}`);

  const w2 = createWorld(7);
  startGame(w2);
  w2.ball.owner = null;
  w2.ball.x = 300;
  w2.ball.y = 200;
  w2.ball.vx = 0;
  w2.ball.vy = 0;
  const gkY0 = w2.players[0].y;
  step(w2, 1);
  check('home keeper tracks the ball up the line', w2.players[0].y < gkY0 - 20, `${gkY0} -> ${w2.players[0].y}`);
}

console.log('== control follows the ball ==');
{
  const w = createWorld(7);
  startGame(w);
  w.ball.owner = null;
  w.ball.x = 300;
  w.ball.y = 500;
  w.ball.vx = 0;
  w.ball.vy = 0;
  step(w, 0.1);
  // Nearest home player to (300, 500) is the second defender (index 2).
  check('control switches to the nearest home player', w.controlled === nearestHomeToBall(w), `${w.controlled}`);
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
