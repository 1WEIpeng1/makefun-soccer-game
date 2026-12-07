// Greenfield Cup — every tuning number and colour in one place. The
// playfield is a fixed 1280x720 logical area; the renderer scales it to
// the window, so no rule below depends on the screen size.

export const VIEW_W = 1280;
export const VIEW_H = 720;

// The scoreboard bar across the top; the pitch sits below it.
export const HUD_H = 76;
export const PITCH = { x: 48, y: 96, w: 1184, h: 568 };
export const GOAL_MOUTH = 150;
export const GOAL_DEPTH = 26;

export const MATCH_SECONDS = 120; // a 2-minute match
export const PLAYER_R = 16;
export const BALL_R = 9;
export const CONTROL_RADIUS = 28; // how close a player must be to trap the ball
export const BALL_CATCH_SPEED = 300; // a ball faster than this cannot be trapped

export const PLAYER_SPEED = 250;
export const SPRINT_SPEED = 335;
export const AI_SPEED = 218;
export const GK_SPEED = 235;
export const KICK_POWER = 640; // a shot at goal
export const PASS_POWER = 430; // a pass to a team-mate
export const KICK_COOLDOWN = 0.35;
export const GOAL_BANNER_SECONDS = 2.6;
export const PRESS_SECONDS = 0.35; // how long a press must last to strip the ball
export const STAMINA_DRAIN = 28; // per second while sprinting
export const STAMINA_REGEN = 14; // per second while not sprinting

export const GAME_NAME = 'Greenfield Cup';
export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best result is kept between visits (this browser only). */
export const BEST_KEY = 'greenfield-cup.best';

// home attacks right (+1), away attacks left (-1).
export const TEAMS = {
  home: { name: 'Red Rovers', short: 'ROV', color: '#e5484d', dark: '#a92c30', attack: 1 },
  away: { name: 'Blue Comets', short: 'COM', color: '#3b82f6', dark: '#1d4ed8', attack: -1 },
};

export const PALETTE = {
  backdrop: '#0d1f10',
  grassA: '#37b24d',
  grassB: '#2f9e44',
  line: '#f8f9fa',
  panel: '#101820',
  panelEdge: '#2b3a46',
  text: '#f1f3f5',
  muted: '#adb5bd',
  gold: '#ffd43b',
};

export function pitchCenter() {
  return { x: PITCH.x + PITCH.w / 2, y: PITCH.y + PITCH.h / 2 };
}

export function goalCenter(team) {
  const c = pitchCenter();
  const gx = team === 'home' ? PITCH.x : PITCH.x + PITCH.w;
  return { x: gx, y: c.y };
}

// The goal a team attacks: home shoots right, away shoots left.
export function attackGoal(team) {
  const c = pitchCenter();
  const gx = TEAMS[team].attack > 0 ? PITCH.x + PITCH.w : PITCH.x;
  return { x: gx, y: c.y };
}

// The goal a team defends.
export function defendGoal(team) {
  return goalCenter(team);
}
