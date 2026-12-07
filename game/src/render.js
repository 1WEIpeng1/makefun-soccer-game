// Greenfield Cup — drawing only: the world's state and the current
// screen in, pixels out. The canvas paints at a fixed 1280x720 and
// the page scales it to fit the window. All art is drawn in code:
// mown stripes, chalk lines, two goals with nets, shirt numbers, a
// ball that lifts off its shadow on a hard kick, and a crowd that
// jumps when the ball crosses the line.

import {
  BALL_R,
  FONT,
  GAME_NAME,
  GOAL_DEPTH,
  GOAL_MOUTH,
  HUD_H,
  PALETTE,
  PITCH,
  PLAYER_R,
  TEAMS,
  VIEW_H,
  VIEW_W,
  pitchCenter,
} from './config.js';
import { formatClock } from './world.js';

const HINT =
  'WASD / arrows — move    Mouse — aim    Space / click — pass or shoot    Shift — sprint    P — pause    M — mute';

function text(ctx, value, x, y, size, color, align = 'left', weight = '') {
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(value, x, y);
}

function drawCrowd(ctx, world) {
  const jump = world.excitement > 0 ? world.excitement / 3 : 0;
  for (const dot of world.crowd) {
    const lift = jump > 0 ? Math.abs(Math.sin(world.time * 14 + dot.phase)) * 7 * jump : 0;
    ctx.fillStyle = dot.color;
    ctx.beginPath();
    ctx.arc(dot.x, dot.y - lift, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawPitch(ctx) {
  // Mown stripes.
  const stripes = 12;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? PALETTE.grassA : PALETTE.grassB;
    ctx.fillRect(PITCH.x + (PITCH.w / stripes) * i, PITCH.y, PITCH.w / stripes + 1, PITCH.h);
  }
  ctx.strokeStyle = PALETTE.line;
  ctx.lineWidth = 3;
  // Boundary.
  ctx.strokeRect(PITCH.x, PITCH.y, PITCH.w, PITCH.h);
  // Halfway line + centre circle + spot.
  const c = pitchCenter();
  ctx.beginPath();
  ctx.moveTo(c.x, PITCH.y);
  ctx.lineTo(c.x, PITCH.y + PITCH.h);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(c.x, c.y, 80, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = PALETTE.line;
  ctx.beginPath();
  ctx.arc(c.x, c.y, 4, 0, Math.PI * 2);
  ctx.fill();
  // Penalty boxes, goal areas and penalty spots — both ends.
  for (const side of [0, 1]) {
    const x0 = side === 0 ? PITCH.x : PITCH.x + PITCH.w;
    const dir = side === 0 ? 1 : -1;
    ctx.strokeRect(Math.min(x0, x0 + dir * 130), c.y - 150, 130, 300);
    ctx.strokeRect(Math.min(x0, x0 + dir * 60), c.y - 90, 60, 180);
    ctx.beginPath();
    ctx.arc(x0 + dir * 92, c.y, 4, 0, Math.PI * 2);
    ctx.fill();
  }
  // Corner arcs, quarter-circles inside the pitch.
  const corners = [
    { x: PITCH.x, y: PITCH.y, a0: 0, a1: Math.PI / 2 },
    { x: PITCH.x + PITCH.w, y: PITCH.y, a0: Math.PI / 2, a1: Math.PI },
    { x: PITCH.x, y: PITCH.y + PITCH.h, a0: -Math.PI / 2, a1: 0 },
    { x: PITCH.x + PITCH.w, y: PITCH.y + PITCH.h, a0: Math.PI, a1: (Math.PI * 3) / 2 },
  ];
  for (const corner of corners) {
    ctx.beginPath();
    ctx.arc(corner.x, corner.y, 20, corner.a0, corner.a1);
    ctx.stroke();
  }
}

function drawGoals(ctx) {
  const c = pitchCenter();
  for (const side of [0, 1]) {
    const x0 = side === 0 ? PITCH.x - GOAL_DEPTH : PITCH.x + PITCH.w;
    const y0 = c.y - GOAL_MOUTH / 2;
    // Net: light mesh.
    ctx.fillStyle = 'rgba(248, 249, 250, 0.16)';
    ctx.fillRect(x0, y0, GOAL_DEPTH, GOAL_MOUTH);
    ctx.strokeStyle = 'rgba(248, 249, 250, 0.45)';
    ctx.lineWidth = 1;
    for (let gx = x0 + 6; gx < x0 + GOAL_DEPTH; gx += 8) {
      ctx.beginPath();
      ctx.moveTo(gx, y0);
      ctx.lineTo(gx, y0 + GOAL_MOUTH);
      ctx.stroke();
    }
    for (let gy = y0 + 8; gy < y0 + GOAL_MOUTH; gy += 10) {
      ctx.beginPath();
      ctx.moveTo(x0, gy);
      ctx.lineTo(x0 + GOAL_DEPTH, gy);
      ctx.stroke();
    }
    // Posts and crossbar.
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x0, y0 + GOAL_MOUTH);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x0 + GOAL_DEPTH, y0);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x0, y0 + GOAL_MOUTH);
    ctx.lineTo(x0 + GOAL_DEPTH, y0 + GOAL_MOUTH);
    ctx.stroke();
  }
}

function drawPlayer(ctx, world, p, index) {
  const team = TEAMS[p.team];
  // Shadow.
  ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
  ctx.beginPath();
  ctx.ellipse(p.x, p.y + PLAYER_R * 0.8, PLAYER_R, PLAYER_R * 0.45, 0, 0, Math.PI * 2);
  ctx.fill();
  // Controlled player: white ring + marker.
  if (index === world.controlled && world.screen === 'play') {
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(p.x, p.y, PLAYER_R + 5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(p.x, p.y - PLAYER_R - 16);
    ctx.lineTo(p.x - 6, p.y - PLAYER_R - 26);
    ctx.lineTo(p.x + 6, p.y - PLAYER_R - 26);
    ctx.closePath();
    ctx.fill();
  }
  // Shirt.
  ctx.fillStyle = team.color;
  ctx.beginPath();
  ctx.arc(p.x, p.y, PLAYER_R, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = team.dark;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(p.x, p.y, PLAYER_R, 0, Math.PI * 2);
  ctx.stroke();
  // Facing tick.
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(p.x, p.y);
  ctx.lineTo(p.x + Math.cos(p.face) * (PLAYER_R + 4), p.y + Math.sin(p.face) * (PLAYER_R + 4));
  ctx.stroke();
  // Shirt number.
  text(ctx, String(p.num), p.x, p.y + 5, 14, '#ffffff', 'center', 'bold');
  // Stamina bar under the controlled player.
  if (index === world.controlled && world.screen === 'play') {
    const w = 40;
    ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
    ctx.fillRect(p.x - w / 2, p.y + PLAYER_R + 8, w, 5);
    ctx.fillStyle = p.stamina > 30 ? '#69db7c' : '#ffa94d';
    ctx.fillRect(p.x - w / 2, p.y + PLAYER_R + 8, (w * p.stamina) / 100, 5);
  }
}

function drawBall(ctx, world) {
  const ball = world.ball;
  const lift = ball.z;
  const scale = 1 + lift / 90;
  // Shadow stays on the grass; the ball rises above it.
  ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
  ctx.beginPath();
  ctx.ellipse(ball.x, ball.y + BALL_R * 0.8, BALL_R * (1 - lift / 160), BALL_R * 0.45, 0, 0, Math.PI * 2);
  ctx.fill();
  const by = ball.y - lift;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(ball.x, by, BALL_R * scale, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#343a40';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(ball.x, by, BALL_R * scale, 0, Math.PI * 2);
  ctx.stroke();
  // Pentagon patches so the ball reads at speed.
  ctx.fillStyle = '#343a40';
  ctx.beginPath();
  ctx.arc(ball.x, by, 2.6 * scale, 0, Math.PI * 2);
  ctx.fill();
  for (const a of [0.5, 2.2, 3.9, 5.4]) {
    ctx.beginPath();
    ctx.arc(ball.x + Math.cos(a) * BALL_R * 0.62 * scale, by + Math.sin(a) * BALL_R * 0.62 * scale, 1.8 * scale, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawAim(ctx, world) {
  if (!world.aim.hasMouse || world.screen !== 'play' || world.paused) return;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.75)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(world.aim.x, world.aim.y, 10, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(world.aim.x - 14, world.aim.y);
  ctx.lineTo(world.aim.x - 6, world.aim.y);
  ctx.moveTo(world.aim.x + 6, world.aim.y);
  ctx.lineTo(world.aim.x + 14, world.aim.y);
  ctx.moveTo(world.aim.x, world.aim.y - 14);
  ctx.lineTo(world.aim.x, world.aim.y - 6);
  ctx.moveTo(world.aim.x, world.aim.y + 6);
  ctx.lineTo(world.aim.x, world.aim.y + 14);
  ctx.stroke();
}

function drawHud(ctx, world) {
  ctx.fillStyle = PALETTE.panel;
  ctx.fillRect(0, 0, VIEW_W, HUD_H);
  ctx.fillStyle = PALETTE.panelEdge;
  ctx.fillRect(0, HUD_H - 2, VIEW_W, 2);
  // Home (left).
  ctx.fillStyle = TEAMS.home.color;
  ctx.beginPath();
  ctx.arc(96, 38, 16, 0, Math.PI * 2);
  ctx.fill();
  text(ctx, TEAMS.home.name, 122, 46, 24, PALETTE.text, 'left', 'bold');
  // Away (right).
  ctx.fillStyle = TEAMS.away.color;
  ctx.beginPath();
  ctx.arc(VIEW_W - 96, 38, 16, 0, Math.PI * 2);
  ctx.fill();
  text(ctx, TEAMS.away.name, VIEW_W - 122, 46, 24, PALETTE.text, 'right', 'bold');
  // Score + clock, centre. The clock turns gold in the last 30 seconds.
  text(ctx, `${world.score.home}  -  ${world.score.away}`, VIEW_W / 2, 44, 34, PALETTE.text, 'center', 'bold');
  text(ctx, formatClock(world.clock), VIEW_W / 2, 68, 17, world.clock <= 30 ? PALETTE.gold : PALETTE.text, 'center', 'bold');
  text(ctx, GAME_NAME.toUpperCase(), VIEW_W / 2, 20, 13, PALETTE.muted, 'center');
  // Hint line under the pitch.
  text(ctx, HINT, VIEW_W / 2, VIEW_H - 12, 14, PALETTE.muted, 'center');
}

function drawPanel(ctx, title, lines, prompt, accent) {
  const width = 640;
  const height = 150 + lines.length * 36 + 70;
  const x = (VIEW_W - width) / 2;
  const y = (VIEW_H - height) / 2;
  ctx.fillStyle = 'rgba(16, 24, 32, 0.94)';
  ctx.fillRect(x, y, width, height);
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 2;
  ctx.strokeRect(x, y, width, height);
  text(ctx, title, VIEW_W / 2, y + 72, 46, accent ?? PALETTE.text, 'center', 'bold');
  lines.forEach((line, i) => {
    text(ctx, line, VIEW_W / 2, y + 124 + i * 36, 21, PALETTE.muted, 'center');
  });
  text(ctx, prompt, VIEW_W / 2, y + height - 34, 22, PALETTE.gold, 'center');
}

export function render(ctx, world) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = PALETTE.backdrop;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);

  drawCrowd(ctx, world);
  drawPitch(ctx);
  drawGoals(ctx);
  for (let i = 0; i < world.players.length; i++) drawPlayer(ctx, world, world.players[i], i);
  drawBall(ctx, world);
  drawAim(ctx, world);
  drawHud(ctx, world);

  if (world.screen === 'title') {
    ctx.fillStyle = 'rgba(13, 31, 16, 0.55)';
    ctx.fillRect(0, HUD_H, VIEW_W, VIEW_H - HUD_H);
    drawPanel(
      ctx,
      GAME_NAME,
      [
        `${TEAMS.home.name} vs ${TEAMS.away.name} — a 2-minute match, 5-a-side.`,
        'Move the ringed player. Aim with the mouse, kick with Space or a click.',
        'Pass to a team-mate in your line, or shoot at the goal. Pressing wins the ball back.',
      ],
      'Click or press Space to kick off',
    );
  } else if (world.screen === 'goal') {
    const scorer = TEAMS[world.goalTeam];
    ctx.fillStyle = 'rgba(13, 31, 16, 0.35)';
    ctx.fillRect(0, HUD_H, VIEW_W, VIEW_H - HUD_H);
    text(ctx, 'GOAL!', VIEW_W / 2, 330, 92, PALETTE.gold, 'center', 'bold');
    text(
      ctx,
      `${scorer.name} score — ${world.score.home} : ${world.score.away}`,
      VIEW_W / 2,
      384,
      28,
      PALETTE.text,
      'center',
    );
  } else if (world.screen === 'end') {
    const winnerLine =
      world.winner === 'draw'
        ? 'Honours even — a draw.'
        : `${TEAMS[world.winner].name} win the ${GAME_NAME}!`;
    drawPanel(
      ctx,
      'FULL TIME',
      [
        `${TEAMS.home.name} ${world.score.home} — ${world.score.away} ${TEAMS.away.name}`,
        winnerLine,
      ],
      'Press R to play again',
    );
  } else if (world.paused) {
    drawPanel(ctx, 'Paused', ['The match waits for you.'], 'Press P to resume');
  }
}
