// Greenfield Cup — real-browser test. Drives the actual game in
// headless Chrome over the DevTools protocol: real mouse clicks and
// real key presses at real screen coordinates, converted from virtual
// game pixels through the live canvas rect. Flow: title → start →
// move with D → shoot at the away goal with a click. Also loads each
// staged shot (?shot=start|play|goal|end) and checks the frame it
// paints, and fails on any console error.
//
// Spawns its own static server (serve.ts) and Chrome, and stops both at
// the end. Node's built-in WebSocket speaks CDP; no test libraries.

import { spawn } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';

const PORT = 8124;
const CDP_PORT = 9224;
const CHROME =
  process.env.CHROME ??
  `${process.env.HOME}/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome`;
const BASE = `http://127.0.0.1:${PORT}`;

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

function waitForHttp(url, timeoutMs = 10000) {
  return (async () => {
    const start = Date.now();
    while (Date.now() - start < timeoutMs) {
      try {
        const res = await fetch(url);
        if (res.ok) return;
      } catch {
        // not up yet
      }
      await sleep(200);
    }
    throw new Error(`server did not answer at ${url}`);
  })();
}

// ---- CDP client (built-in WebSocket) ----

class Cdp {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.nextId = 1;
    this.pending = new Map();
    this.events = [];
    this.consoleErrors = [];
    this.ready = new Promise((resolve, reject) => {
      this.ws.onopen = resolve;
      this.ws.onerror = reject;
    });
    this.ws.onmessage = (msg) => {
      const data = JSON.parse(msg.data);
      if (data.id && this.pending.has(data.id)) {
        const { resolve, reject } = this.pending.get(data.id);
        this.pending.delete(data.id);
        if (data.error) reject(new Error(JSON.stringify(data.error)));
        else resolve(data.result);
      } else if (data.method) {
        this.events.push(data);
        if (data.method === 'Runtime.exceptionThrown') {
          this.consoleErrors.push(JSON.stringify(data.params.exceptionDetails));
        }
        if (data.method === 'Log.entryAdded' && data.params.entry.level === 'error') {
          this.consoleErrors.push(data.params.entry.text);
        }
      }
    };
  }

  send(method, params = {}) {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  async evaluate(expression) {
    const res = await this.send('Runtime.evaluate', {
      expression,
      returnByValue: true,
      awaitPromise: true,
    });
    if (res.exceptionDetails) {
      throw new Error(`page eval failed: ${JSON.stringify(res.exceptionDetails)}`);
    }
    return res.result.value;
  }

  async waitForEvent(method, timeoutMs = 10000) {
    const start = Date.now();
    while (Date.now() - start < timeoutMs) {
      const i = this.events.findIndex((e) => e.method === method);
      if (i >= 0) return this.events.splice(i, 1)[0];
      await sleep(100);
    }
    throw new Error(`timeout waiting for ${method}`);
  }

  close() {
    this.ws.close();
  }
}

// ---- run ----

const server = spawn('node', ['serve.ts', '--port', String(PORT)], {
  cwd: new URL('..', import.meta.url).pathname,
  stdio: ['ignore', 'pipe', 'pipe'],
});
const chrome = spawn(CHROME, [
  '--headless=new',
  '--no-sandbox',
  '--disable-gpu',
  '--window-size=1280,720',
  `--remote-debugging-port=${CDP_PORT}`,
  'about:blank',
], { stdio: ['ignore', 'pipe', 'pipe'] });

async function cleanup(code) {
  chrome.kill();
  server.kill();
  process.exit(code);
}

try {
  await waitForHttp(`${BASE}/index.html`);
  await waitForHttp(`http://127.0.0.1:${CDP_PORT}/json/version`);

  // Open a fresh tab at the game.
  const target = await fetch(`http://127.0.0.1:${CDP_PORT}/json/new?about:blank`, { method: 'PUT' })
    .then((r) => r.json());
  const cdp = new Cdp(target.webSocketDebuggerUrl);
  await cdp.ready;
  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');
  await cdp.send('Log.enable');
  await cdp.send('Emulation.setDeviceMetricsOverride', {
    width: 1280, height: 720, deviceScaleFactor: 1, mobile: false,
  });

  const snap = () => cdp.evaluate('window.__game.snapshot()');
  const rect = () =>
    cdp.evaluate(`(() => { const r = document.getElementById('game').getBoundingClientRect();
      return { left: r.left, top: r.top, width: r.width, height: r.height }; })()`);

  // Virtual game pixel -> screen pixel, through the live canvas rect.
  async function clickVirtual(vx, vy) {
    const r = await rect();
    const x = Math.round(r.left + (vx / 1280) * r.width);
    const y = Math.round(r.top + (vy / 720) * r.height);
    await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
    await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
  }

  async function key(code, holdMs = 400) {
    await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', code, key: code });
    await sleep(holdMs);
    await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', code, key: code });
  }

  async function waitForState(pred, label, timeoutMs = 12000) {
    const start = Date.now();
    let s;
    while (Date.now() - start < timeoutMs) {
      s = await snap();
      if (pred(s)) return s;
      await sleep(200);
    }
    throw new Error(`timeout waiting for: ${label} (last: ${JSON.stringify(s)})`);
  }

  async function load(url) {
    await cdp.send('Page.navigate', { url });
    await cdp.waitForEvent('Page.loadEventFired');
    await sleep(900);
  }

  console.log('== staged shots paint ==');
  for (const [shot, screen, extra] of [
    ['start', 'title', (s) => s.clock === '02:00'],
    ['play', 'play', (s) => s.score.home === 1 && s.clock === '01:18'],
    ['goal', 'goal', (s) => s.goalTeam === 'home' && s.score.home === 1],
    ['end', 'end', (s) => s.winner === 'home' && s.score.home === 2],
  ]) {
    await load(`${BASE}/index.html?shot=${shot}&seed=1`);
    const s = await snap();
    check(`?shot=${shot} shows the ${screen} screen`, s.screen === screen, JSON.stringify(s));
    check(`?shot=${shot} stages the right state`, extra(s), JSON.stringify(s));
    const pixels = await cdp.evaluate(
      `(() => { const c = document.getElementById('game'); return c.toDataURL('image/png').length; })()`,
    );
    check(`?shot=${shot} paints a non-blank frame`, pixels > 20000, `dataURL length ${pixels}`);
  }

  console.log('== real headless-Chrome play ==');
  await load(`${BASE}/index.html?seed=1`);
  let s = await snap();
  check('title screen shows first', s.screen === 'title', JSON.stringify(s));
  check('canvas is 1280x720', (await rect()).width === 1280);

  await clickVirtual(640, 360); // click to kick off
  s = await waitForState((v) => v.screen === 'play', 'game started');
  check('game started from a click', s.screen === 'play');
  check('home forward has the ball', s.ball.owner === 4 && s.ball.ownerTeam === 'home', JSON.stringify(s.ball));

  const x0 = await cdp.evaluate('window.__game.world.players[window.__game.world.controlled].x');
  await key('KeyD', 500);
  const x1 = await cdp.evaluate('window.__game.world.players[window.__game.world.controlled].x');
  check('D moves the controlled player right', x1 > x0 + 30, `${x0} -> ${x1}`);

  // Click toward the away goal: the carrier shoots.
  await clickVirtual(1200, 380);
  await sleep(300);
  s = await snap();
  check('click shoots: the ball is loose and travelling', s.ball.owner === null, JSON.stringify(s.ball));
  const bx0 = await cdp.evaluate('window.__game.world.ball.x');
  await sleep(400);
  const bx1 = await cdp.evaluate('window.__game.world.ball.x');
  check('shot travels toward the away goal', bx1 > bx0, `${bx0} -> ${bx1}`);

  // Pause and resume with P.
  await key('KeyP', 60);
  s = await snap();
  check('P pauses the match', s.paused === true, JSON.stringify(s));
  await key('KeyP', 60);
  s = await snap();
  check('P resumes the match', s.paused === false, JSON.stringify(s));

  check('no console errors during play', cdp.consoleErrors.length === 0, cdp.consoleErrors.join(' | ').slice(0, 500));

  cdp.close();
  console.log(`\n${passed} passed, ${failed} failed`);
  await cleanup(failed ? 1 : 0);
} catch (err) {
  console.error(`\nERROR ${err.message}`);
  failed++;
  console.log(`\n${passed} passed, ${failed} failed`);
  await cleanup(1);
}
