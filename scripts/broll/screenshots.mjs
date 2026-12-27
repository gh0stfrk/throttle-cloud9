#!/usr/bin/env node
/**
 * Captures the Devpost gallery screenshots, one PNG per screen of the game.
 *
 *   npm run build
 *   node scripts/broll/screenshots.mjs                  # writes docs/screenshots/
 *   node scripts/broll/screenshots.mjs --out somewhere --headful
 *
 * Same approach as record.mjs: serves dist/ to headless Chrome at 1920x1080 in a throwaway
 * profile, plugs in a virtual Xbox-layout controller (so prompts show pad buttons) and rides
 * with the game's own demo autopilot through the ?broll hook. Each shot waits for a game
 * state (lights phase, boost, airborne, crash, overlay screen), not a fixed delay.
 * Writes report.json with any page or console errors.
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';

// ------------------------------------------------------------------ settings

const SIZE = { width: 1920, height: 1080 };
const BTN = { A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7, VIEW: 8, MENU: 9, UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15 };
const TRACK_ORDER = ['neon-sprint', 'skyline-jump', 'apex-ridge'];
const NAMES = ['PLAYER1', 'NEONFAN', 'SKYJUMP'];
/** Second Neon Sprint run starts this late, so the ghost of the first run rides ahead. */
const GHOST_DELAY_SECONDS = 0.6;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'application/javascript', '.css': 'text/css', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.json': 'application/json', '.woff': 'font/woff', '.woff2': 'font/woff2',
  '.mp4': 'video/mp4', '.ico': 'image/x-icon',
};

function parseArgs(argv) {
  const args = { dist: 'dist', out: 'docs/screenshots', browser: null, headful: false };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--dist') args.dist = argv[++i];
    else if (a === '--out') args.out = argv[++i];
    else if (a === '--browser') args.browser = argv[++i];
    else if (a === '--headful') args.headful = true;
  }
  return args;
}

function findChrome(explicit) {
  const candidates = [
    explicit,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    `${process.env.LOCALAPPDATA}/Google/Chrome/Application/chrome.exe`,
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome', '/usr/bin/chromium',
  ].filter(Boolean);
  const found = candidates.find((c) => fs.existsSync(c));
  if (!found) throw new Error('Chrome not found. Pass --browser "<path to chrome>".');
  return found;
}

function serve(dir) {
  const root = path.resolve(dir);
  if (!fs.existsSync(path.join(root, 'index.html'))) throw new Error(`No build in ${root}. Run npm run build first.`);
  const server = http.createServer((req, res) => {
    const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
    let file = path.join(root, urlPath);
    if (!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(root, 'index.html');
    res.writeHead(200, { 'Content-Type': MIME_TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream' });
    fs.createReadStream(file).pipe(res);
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve({ server, origin: `http://127.0.0.1:${server.address().port}` })));
}

// ------------------------------------------------------------------ on-screen keyboard (same as record.mjs)

const OSK_LAYOUT = [
  [...'1234567890'].map((c) => [c, 1]),
  [...'QWERTYUIOP'].map((c) => [c, 1]),
  [...'ASDFGHJKL-'].map((c) => [c, 1]),
  [...[...'ZXCVBNM_'].map((c) => [c, 1]), ['DEL', 2]],
  [['SPACE', 4], ['CLEAR', 2], ['DONE', 4]],
];
const OSK_START = { row: 1, col: 0 };
function oskMove({ row, col }, dir) {
  const len = OSK_LAYOUT[row].length;
  if (dir === 'LEFT') return { row, col: (col - 1 + len) % len };
  if (dir === 'RIGHT') return { row, col: (col + 1) % len };
  let x = 0; let center = 0;
  OSK_LAYOUT[row].forEach(([, span], i) => { if (i === col) center = x + span / 2; x += span; });
  const next = dir === 'UP' ? (row - 1 + OSK_LAYOUT.length) % OSK_LAYOUT.length : (row + 1) % OSK_LAYOUT.length;
  let best = 0; let bestDist = Infinity; x = 0;
  OSK_LAYOUT[next].forEach(([, span], i) => { const d = Math.abs(x + span / 2 - center); if (d < bestDist) { bestDist = d; best = i; } x += span; });
  return { row: next, col: best };
}
function oskPath(start, label) {
  const key = (c) => `${c.row},${c.col}`;
  const queue = [{ at: start, moves: [] }]; const seen = new Set([key(start)]);
  while (queue.length) {
    const { at, moves } = queue.shift();
    if (OSK_LAYOUT[at.row][at.col][0] === label) return { moves, end: at };
    for (const dir of ['UP', 'DOWN', 'LEFT', 'RIGHT']) {
      const next = oskMove(at, dir);
      if (!seen.has(key(next))) { seen.add(key(next)); queue.push({ at: next, moves: [...moves, dir] }); }
    }
  }
  throw new Error(`Key ${label} is not on the on-screen keyboard`);
}

// ------------------------------------------------------------------ CDP

class Cdp {
  constructor(url) { this.url = url; this.id = 1; this.pending = new Map(); this.handlers = new Map(); }
  async connect() {
    this.ws = new WebSocket(this.url);
    await new Promise((resolve, reject) => {
      this.ws.addEventListener('open', resolve, { once: true });
      this.ws.addEventListener('error', reject, { once: true });
    });
    this.ws.addEventListener('message', (e) => {
      const msg = JSON.parse(String(e.data));
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(`${msg.error.message}`)); else resolve(msg.result);
      } else if (msg.method) {
        for (const h of this.handlers.get(msg.method) || []) h(msg.params);
      }
    });
  }
  on(method, handler) { this.handlers.set(method, [...(this.handlers.get(method) || []), handler]); }
  send(method, params = {}) {
    const id = this.id++;
    return new Promise((resolve, reject) => { this.pending.set(id, { resolve, reject }); this.ws.send(JSON.stringify({ id, method, params })); });
  }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Virtual controller and autopilot driver (the recorder part of record.mjs left out). */
const PAGE_HARNESS = `(() => {
  const pad = { connected: false, buttons: new Array(17).fill(0), axes: [0, 0, 0, 0] };
  window.__vpad = pad;
  const snapshotPad = () => ({
    id: 'Xbox Wireless Controller (STANDARD GAMEPAD)', index: 0, connected: true, mapping: 'standard',
    timestamp: performance.now(), axes: pad.axes.slice(),
    buttons: pad.buttons.map((v) => ({ pressed: v > 0.5, touched: v > 0, value: v })),
    vibrationActuator: { type: 'dual-rumble', playEffect: () => Promise.resolve('complete'), reset: () => Promise.resolve('complete') },
  });
  Object.defineProperty(Navigator.prototype, 'getGamepads', {
    configurable: true,
    value: function () { return [pad.connected ? snapshotPad() : null, null, null, null]; },
  });
  window.__connectPad = () => {
    pad.connected = true;
    const e = new Event('gamepadconnected');
    e.gamepad = snapshotPad();
    window.dispatchEvent(e);
  };
  const DEAD = 0.12;
  const toAxis = (lean) => (Math.abs(lean) < 1e-3 ? 0 : Math.sign(lean) * (DEAD + Math.abs(lean) * (1 - DEAD)));
  const bot = { mode: 'off', startDelay: 0, autoBoost: true, boostPulse: 0 };
  window.__bot = bot;
  const tick = () => {
    const b = window.__broll;
    if (b && bot.mode === 'pilot') {
      const s = b.snapshot();
      const riding = !b.isAttract() && b.screen() === 'none' && s.runStatus === 'racing'
        && s.startLights.phase !== 'ready' && s.startLights.phase !== 'red' && s.rideTimeSeconds >= bot.startDelay;
      if (riding) {
        const p = b.pilot();
        pad.buttons[7] = p.throttle; pad.buttons[6] = p.brake;
        pad.axes[0] = toAxis(p.lean);
        if (bot.autoBoost && p.boost && s.boostReady && !s.boostActive && bot.boostPulse <= 0) bot.boostPulse = 8;
      } else {
        pad.buttons[7] = 0; pad.buttons[6] = 0; pad.axes[0] = 0;
      }
      if (bot.boostPulse > 0) { pad.buttons[1] = 1; bot.boostPulse -= 1; if (bot.boostPulse === 0) pad.buttons[1] = 0; }
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
})();`;

// ------------------------------------------------------------------ session

class Session {
  constructor(cdp, origin, outDir) {
    this.cdp = cdp; this.origin = origin; this.outDir = outDir; this.captured = []; this.missed = [];
  }

  async eval(expression) {
    const r = await this.cdp.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(`${r.exceptionDetails.text} ${r.exceptionDetails.exception?.description ?? ''}`);
    return r.result.value;
  }

  async waitFor(expression, timeoutMs = 30000, label = expression) {
    const end = Date.now() + timeoutMs;
    while (Date.now() < end) {
      if (await this.eval(`(() => { try { return Boolean(${expression}); } catch { return false; } })()`)) return true;
      await sleep(30);
    }
    throw new Error(`Timed out waiting for: ${label}`);
  }

  async load(pathname = '/') {
    await this.cdp.send('Page.navigate', { url: `${this.origin}${pathname}${pathname.includes('?') ? '&' : '?'}broll` });
    await sleep(500);
    if (pathname === '/') {
      await this.waitFor('window.__broll && window.__broll.isAttract()', 20000, 'game loaded');
      await this.eval('window.__connectPad()');
      await sleep(2500);
    } else {
      await sleep(3500);
    }
  }

  async capture(name) {
    const { data } = await this.cdp.send('Page.captureScreenshot', { format: 'png' });
    const file = `${name}.png`;
    fs.writeFileSync(path.join(this.outDir, file), Buffer.from(data, 'base64'));
    this.captured.push({ name, file, bytes: Buffer.byteLength(data, 'base64') });
    console.log(`  ✓ ${file}`);
  }

  async press(button, ms = 110) {
    await this.eval(`window.__vpad.buttons[${button}] = 1`);
    await sleep(ms);
    await this.eval(`window.__vpad.buttons[${button}] = 0`);
    await sleep(140);
  }
  async bot(settings) { await this.eval(`Object.assign(window.__bot, ${JSON.stringify(settings)})`); }
  async key(code, key, vk) {
    for (const type of ['keyDown', 'keyUp']) {
      await this.cdp.send('Input.dispatchKeyEvent', { type, code, key, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk });
    }
    await sleep(150);
  }
  snapshot(field) { return this.eval(`window.__broll.snapshot()${field ? `.${field}` : ''}`); }

  async openTracks() {
    await this.press(BTN.A);
    await this.waitFor("window.__broll.screen() === 'tracks'", 10000, 'track select');
    await sleep(900);
  }
  async chooseTrack(trackId) {
    const current = await this.snapshot('trackId');
    const steps = (TRACK_ORDER.indexOf(trackId) - TRACK_ORDER.indexOf(current) + TRACK_ORDER.length) % TRACK_ORDER.length;
    for (let i = 0; i < steps; i += 1) { await this.press(BTN.RIGHT); await sleep(350); }
    await sleep(600);
  }
  async confirmTrack() {
    await this.press(BTN.A);
    await this.waitFor("window.__broll.screen() === 'none' && window.__broll.waitingForReady()", 10000, 'READY screen');
  }
  async pickTrack(trackId) { await this.openTracks(); await this.chooseTrack(trackId); await this.confirmTrack(); }

  async readyAndGo({ delay = 0, autoBoost = true } = {}) {
    await this.bot({ mode: 'pilot', startDelay: delay, autoBoost });
    await this.press(BTN.A);
    await this.waitFor("window.__broll.snapshot().startLights.phase === 'green'", 10000, 'green light');
  }

  /** At the results screen: type a name on the pad keyboard; optionally capture mid-entry; save. */
  async saveName(name, captureKeyboardAs) {
    const qualifies = await this.eval("Boolean(document.querySelector('#rl-tag-input'))");
    if (!qualifies) { console.log('    (run did not qualify for the board)'); return false; }
    await this.press(BTN.A);
    await this.waitFor("document.querySelector('.rl-osk-overlay')", 5000, 'on-screen keyboard');
    await sleep(700);
    let cursor = { ...OSK_START };
    for (const ch of name) {
      const p = oskPath(cursor, ch);
      for (const step of p.moves) { await this.press(BTN[step], 90); await sleep(60); }
      cursor = p.end;
      await sleep(120);
      await this.press(BTN.A, 90);
      await sleep(200);
    }
    if (captureKeyboardAs) { await sleep(400); await this.capture(captureKeyboardAs); }
    await this.press(BTN.MENU); // START = DONE
    await sleep(900);
    await this.press(BTN.A); // focus is on SAVE
    await sleep(1500);
    return true;
  }

  /** At the results screen: types the name straight into the field and saves (like a keyboard player). */
  async saveNameDirect(name) {
    const qualifies = await this.eval("Boolean(document.querySelector('#rl-tag-input'))");
    if (!qualifies) { console.log('    (run did not qualify for the board)'); return false; }
    await this.eval(`(() => { const i = document.querySelector('#rl-tag-input'); i.focus(); i.value = ${JSON.stringify(name)};
      i.dispatchEvent(new Event('input', { bubbles: true })); document.querySelector('[data-res-save]').click(); })()`);
    await sleep(1500);
    return true;
  }

  /** Runs one shot; a failed shot is reported and the rest continue. */
  async shot(label, fn) {
    try { await fn(); } catch (err) { this.missed.push({ label, error: err.message }); console.error(`  ✗ ${label}: ${err.message}`); }
  }
}

// ------------------------------------------------------------------ the shots

async function run(s) {
  // Run 1: Neon Sprint, Auto. Demo → Track Select → READY → lights → boost → finish → results → name → board.
  console.log('Run 1: Neon Sprint (Auto)');
  await s.load('/');
  await sleep(4000);
  await s.capture('01-attract-demo');
  await s.openTracks();
  await s.chooseTrack('neon-sprint');
  await s.capture('02-track-select');
  await s.confirmTrack();
  await sleep(2500);
  await s.capture('03-ready-screen');
  await s.bot({ mode: 'pilot', startDelay: 0, autoBoost: true });
  await s.press(BTN.A);
  await s.shot('start lights', async () => {
    await s.waitFor("window.__broll.snapshot().startLights.lit >= window.__broll.snapshot().startLights.total && window.__broll.snapshot().startLights.phase === 'red'", 8000, 'all red lights');
    await s.capture('04-start-lights');
  });
  await s.waitFor("window.__broll.snapshot().startLights.phase === 'green'", 10000, 'green');
  await s.shot('boost', async () => {
    await s.waitFor('window.__broll.snapshot().boostActive', 40000, 'boost');
    await sleep(350);
    await s.capture('05-boost');
  });
  await s.waitFor("window.__broll.snapshot().runStatus !== 'racing'", 75000, 'finish');
  await s.shot('finish', async () => {
    await sleep(1300); // confetti and fireworks at their fullest
    await s.capture('06-finish-celebration');
  });
  await s.waitFor("window.__broll.screen() === 'results'", 15000, 'results');
  await sleep(2500);
  await s.capture('07-results');
  await s.shot('name entry', () => s.saveName(NAMES[0], '08-name-entry-keyboard'));
  await s.bot({ mode: 'off' });

  // Run 2: Neon Sprint again, a beat late, so the ghost of run 1 rides ahead. Then pause.
  console.log('Run 2: Neon Sprint vs ghost, pause menu');
  await s.load('/');
  await s.pickTrack('neon-sprint');
  await sleep(800);
  await s.readyAndGo({ delay: GHOST_DELAY_SECONDS, autoBoost: false });
  await s.shot('ghost', async () => {
    await s.waitFor('window.__broll.snapshot().runTimeSeconds > 4.5', 15000, 'into the run');
    await s.capture('09-racing-the-ghost');
  });
  await s.shot('pause', async () => {
    await s.press(BTN.VIEW);
    await s.waitFor("window.__broll.screen() === 'pause'", 5000, 'pause');
    await sleep(800);
    await s.capture('10-pause-menu');
    await s.press(BTN.VIEW);
  });
  await s.waitFor("window.__broll.snapshot().runStatus !== 'racing'", 75000, 'finish');
  await s.waitFor("window.__broll.screen() === 'results'", 15000, 'results');
  await sleep(1500);
  await s.saveNameDirect(NAMES[1]);
  await s.bot({ mode: 'off' });

  // Run 3: Skyline Jump. Airborne shot, then the F1 telemetry panel.
  console.log('Run 3: Skyline Jump (airborne, telemetry)');
  await s.load('/');
  await s.pickTrack('skyline-jump');
  await sleep(800);
  await s.readyAndGo();
  await s.shot('telemetry', async () => {
    await sleep(2500);
    await s.key('F1', 'F1', 112);
    await sleep(2500);
    await s.capture('13-telemetry-f1');
    await s.key('F1', 'F1', 112);
  });
  await s.waitFor("window.__broll.snapshot().runStatus !== 'racing'", 75000, 'finish');
  await s.waitFor("window.__broll.screen() === 'results'", 15000, 'results');
  await sleep(1500);
  await s.saveNameDirect(NAMES[2]);
  await s.bot({ mode: 'off' });
  await s.shot('leaderboard', async () => {
    await s.key('KeyL', 'l', 76);
    await s.waitFor("window.__broll.screen() === 'leaderboard'", 5000, 'leaderboard');
    await sleep(900);
    await s.capture('14-leaderboard');
    await s.key('KeyL', 'l', 76);
  });

  // Run 4: Manual mode READY screen (red bike), then a crash: full throttle, leaning back.
  console.log('Run 4: Manual READY, crash');
  await s.load('/');
  await s.pickTrack('apex-ridge');
  await sleep(800);
  await s.shot('manual ready', async () => {
    await s.press(BTN.Y);
    await s.waitFor("window.__broll.snapshot().mode === 'pro' && window.__broll.waitingForReady()", 8000, 'manual mode');
    await sleep(2000);
    await s.capture('15-manual-mode-ready');
    await s.press(BTN.Y);
    await s.waitFor("window.__broll.snapshot().mode !== 'pro' && window.__broll.waitingForReady()", 8000, 'auto mode');
    await sleep(600);
  });
  await s.shot('crash', async () => {
    await s.readyAndGo({ autoBoost: false });
    await s.bot({ mode: 'off' });
    await s.eval('window.__vpad.buttons[7] = 1; window.__vpad.axes[0] = -1'); // full throttle, lean back
    await s.waitFor('window.__broll.snapshot().crashed', 15000, 'crash');
    await s.eval('window.__vpad.buttons[7] = 0; window.__vpad.axes[0] = 0');
    await sleep(450);
    await s.capture('16-crash');
  });

  // Run 5: Apex Ridge, Auto. Upside down in the first loop, then big air off the mega ramp.
  console.log('Run 5: Apex Ridge (loop, big air)');
  await s.load('/');
  await s.pickTrack('apex-ridge');
  await sleep(800);
  await s.readyAndGo();
  await s.shot('loop', async () => {
    await s.waitFor('(() => { const x = window.__broll.snapshot(); return Math.abs(x.position.x - 132) < 4 && Math.cos(x.angle) < -0.8; })()', 40000, 'top of the loop');
    await s.capture('12-neon-loop');
  });
  await s.shot('big air', async () => {
    // Off the mega ramp lip (x 220 m), then near the top of the arc.
    await s.waitFor('(() => { const x = window.__broll.snapshot(); return x.position.x > 221 && !x.rearWheelGrounded && !x.frontWheelGrounded; })()', 40000, 'off the mega ramp');
    await s.waitFor('window.__broll.snapshot().velocity.y < 1', 3000, 'top of the jump');
    await s.capture('11-big-air-mega-ramp');
  });
  await s.bot({ mode: 'off' });

  // The second-screen board, fed by the runs above (same origin, same browser storage).
  console.log('Second screen');
  await s.load('/leaderboard.html');
  await s.capture('17-second-screen-board');
}

// ------------------------------------------------------------------ main

async function fitViewport(cdp, targetId) {
  const { windowId } = await cdp.send('Browser.getWindowForTarget', { targetId });
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const r = await cdp.send('Runtime.evaluate', { expression: '[innerWidth, innerHeight]', returnByValue: true });
    const [w, h] = r.result.value;
    if (w === SIZE.width && h === SIZE.height) return;
    const { bounds } = await cdp.send('Browser.getWindowBounds', { windowId });
    await cdp.send('Browser.setWindowBounds', { windowId, bounds: { width: bounds.width + SIZE.width - w, height: bounds.height + SIZE.height - h } });
    await sleep(300);
  }
  throw new Error(`Could not size the viewport to ${SIZE.width}x${SIZE.height}.`);
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const outDir = path.resolve(args.out);
  fs.mkdirSync(outDir, { recursive: true });
  const { server, origin } = await serve(args.dist);
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'throttle-shots-'));
  const chrome = findChrome(args.browser);
  const flags = [
    `--user-data-dir=${profile}`, '--remote-debugging-port=0', '--no-first-run', '--no-default-browser-check',
    `--window-size=${SIZE.width + 18},${SIZE.height + 96}`, '--hide-scrollbars', '--ignore-gpu-blocklist', '--enable-gpu-rasterization',
    '--autoplay-policy=no-user-gesture-required', '--screen-info={0,0 2560x1440}', '--force_high_performance_gpu',
    '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows',
    '--mute-audio', 'about:blank',
  ];
  if (!args.headful) flags.unshift('--headless=new');
  const proc = spawn(chrome, flags, { stdio: ['ignore', 'pipe', 'pipe'] });
  const port = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Chrome did not start')), 20000);
    proc.stderr.on('data', (c) => { const m = String(c).match(/DevTools listening on ws:\/\/127\.0\.0\.1:(\d+)\//); if (m) { clearTimeout(timer); resolve(Number(m[1])); } });
  });
  const target = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((t) => t.type === 'page');
  const cdp = new Cdp(target.webSocketDebuggerUrl);
  await cdp.connect();
  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');
  await fitViewport(cdp, target.id);
  await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: PAGE_HARNESS });
  const pageErrors = []; const consoleErrors = [];
  cdp.on('Runtime.exceptionThrown', (p) => pageErrors.push(p.exceptionDetails?.exception?.description ?? p.exceptionDetails?.text));
  cdp.on('Runtime.consoleAPICalled', (p) => { if (p.type === 'error') consoleErrors.push(p.args.map((a) => a.value ?? a.description).join(' ')); });

  const { product: browser } = await cdp.send('Browser.getVersion');
  const session = new Session(cdp, origin, outDir);
  let fatal = null;
  try { await run(session); } catch (err) { fatal = err.message; console.error(`Stopped: ${err.message}`); }
  finally {
    const exited = new Promise((r) => proc.once('exit', r));
    proc.kill();
    await Promise.race([exited, sleep(5000)]);
    server.close();
    for (let i = 0; i < 10; i += 1) { try { fs.rmSync(profile, { recursive: true, force: true }); break; } catch { await sleep(500); } }
  }
  fs.writeFileSync(path.join(outDir, 'report.json'), JSON.stringify({
    browser, viewport: [SIZE.width, SIZE.height], target: `dist:${args.dist}`,
    captured: session.captured, missed: session.missed, stoppedEarly: fatal, pageErrors, consoleErrors,
  }, null, 2));
  console.log(`${session.captured.length} screenshots in ${outDir}; missed: ${session.missed.length}; page errors: ${pageErrors.length}; console errors: ${consoleErrors.length}`);
  process.exit(fatal || session.missed.length ? 1 : 0);
}

main().catch((err) => { console.error(err); process.exit(1); });
