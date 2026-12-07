# Greenfield Cup — a 5-a-side soccer game

[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/1WEIpeng1/makefun-soccer-game/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/1WEIpeng1/makefun-soccer-game/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)

Red Rovers vs Blue Comets, five-a-side, two minutes on the clock.
You are the Rovers — the ringed player is yours. Build the move,
pick the pass, and beat the keeper before full time.

## Run it

```sh
node serve.ts
```

Then visit http://localhost:8080 — or just open `game/index.html` in a browser.

## How to play

- **WASD / arrow keys** — move the ringed player (control follows the ball: its owner when you have it, the nearest Rover when you don't)
- **Mouse** — aim; **Space or click** — pass or shoot toward the aim
  - A kick aimed at a team-mate in your line is a pass to their feet
  - A kick aimed anywhere else is a shot — and a hard shot rises off the grass
- **Shift** — sprint (drains the stamina bar under your player; it recovers when you ease off)
- **P** — pause · **M** — mute · **R** — restart the match

The other Rovers hold a formation that shifts toward the ball. The
Comets press, chase, and shoot when they get close; their keeper
tracks the ball along his line and clears it when he claims it. Camp
on the ball-carrier and the press strips the ball. After every goal
the team that conceded kicks off. At 0:00 the whistle goes and the
full-time score stands.

## The game

- `game/index.html` — the page (fixed 1280×720 canvas, scaled to fit)
- `game/src/config.js` — every tuning number, colour and formation spot
- `game/src/world.js` — the rules: kick-off, dribbling, passing and shooting, pressing, goals, the clock, full time
- `game/src/render.js` — the pitch, goals, kits, ball, scoreboard, clock and crowd, all drawn in code
- `game/src/input.js` — keyboard + pointer, mapped back to game pixels
- `game/src/audio.js` — synthesized sound: whistle, boot thump, goal cheer
- `game/src/shots.js` — the four staged frames (`?shot=start|play|goal|end`)
- `game/src/main.js` — boot + game loop

## Tests

```sh
node tests/test-world.mjs    # match logic, headless
node tests/test-browser.mjs  # real headless-Chrome clicks and keys
```

Screenshots are staged frames of the game's own code (`?shot=…&seed=1`),
taken in headless Chrome at 1280×720 and converted to JPEG.
