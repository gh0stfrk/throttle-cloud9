#!/usr/bin/env node
/**
 * Records the B-roll clips for the demo video (docs/YOUTUBE_SCRIPT.md, shot list).
 *
 *   npm run build
 *   node scripts/broll/record.mjs                 # all clips
 *   node scripts/broll/record.mjs --only hook,manual-launch
 *
 * Zero dependencies: Node 22+ and a local Chrome. How it works:
 * - Serves dist/ and opens it in headless Chrome at 1920x1080, in a throwaway profile.
 * - Plugs in a virtual Xbox-layout controller (navigator.getGamepads on this page only),
 *   so every prompt shows controller buttons. The game code is unchanged; it reads the pad
 *   as it would a real one.
 * - Rides with the game's own demo autopilot (read through the ?broll hook in main.ts),
 *   steering the virtual stick and triggers. Boost, READY, clutch, shifts and menus are
 *   scripted button presses.
 * - Records the game tab only (Chrome tab capture, never the screen) with game audio into
 *   MP4 (H.264 + AAC) through the browser's MediaRecorder, one file per clip, plus a
 *   markers JSON with the times of key moments for editing.
 *
 * The footage is played by the autopilot, not a person: say so if it matters.
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';

// ------------------------------------------------------------------ settings

const SIZE = { width: 1920, height: 1080 };
const VIDEO_BITRATE = 16_000_000;
const AUDIO_BITRATE = 192_000;
/** Pad buttons (Standard Gamepad layout, same as GAMEPAD in src/config.ts). */
const BTN = { A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7, VIEW: 8, MENU: 9, UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15 };
const TRACK_ORDER = ['neon-sprint', 'skyline-jump', 'apex-ridge'];
/** Hero run waits this long after green, so the ghost from the prep run rides ahead. */
const HERO_DELAY_SECONDS = 0.5;
const NAME = 'PLAYER1';

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'application/javascript', '.css': 'text/css', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.json': 'application/json', '.woff': 'font/woff', '.woff2': 'font/woff2',
  '.mp4': 'video/mp4', '.ico': 'image/x-icon',
};

// ------------------------------------------------------------------ args

function parseArgs(argv) {
  const args = { dist: 'dist', out: 'recordings/broll', only: null, browser: null, headful: false, format: 'mp4', chromeFlags: [] };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--dist') args.dist = argv[++i];
    else if (a === '--out') args.out = argv[++i];
    else if (a === '--only') args.only = argv[++i].split(',').map((s) => s.trim());
    else if (a === '--browser') args.browser = argv[++i];
    else if (a === '--headful') args.headful = true;
    else if (a === '--format') args.format = argv[++i];
    else if (a === '--chrome-flag') args.chromeFlags.push(argv[++i]);
    else if (a === '--help') {
      console.log('node scripts/broll/record.mjs [--only a,b] [--out dir] [--dist dist] [--browser path] [--headful]');
      process.exit(0);
    }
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

// ------------------------------------------------------------------ static server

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

// ------------------------------------------------------------------ on-screen keyboard

/** Same layout and cursor moves as src/render/on-screen-keyboard.ts (keys: [label, span]). */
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

// ------------------------------------------------------------------ page-side harness

/** Runs in the page before the game: virtual controller, autopilot driver and recorder. */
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

  // Autopilot driver: steers the virtual stick and triggers from the game's demo pilot.
  const DEAD = 0.12;
  const toAxis = (lean) => (Math.abs(lean) < 1e-3 ? 0 : Math.sign(lean) * (DEAD + Math.abs(lean) * (1 - DEAD)));
  const bot = { mode: 'off', startDelay: 0, autoBoost: true, boostPulse: 0, leanOnly: false };
  window.__bot = bot;
  const fpsMeter = { frames: 0, since: performance.now() };
  window.__fps = () => { const now = performance.now(); const f = fpsMeter.frames / ((now - fpsMeter.since) / 1000); fpsMeter.frames = 0; fpsMeter.since = now; return Math.round(f); };
  const tick = () => {
    fpsMeter.frames += 1;
    const b = window.__broll;
    if (b && bot.mode === 'pilot') {
      const s = b.snapshot();
      const riding = !b.isAttract() && b.screen() === 'none' && s.runStatus === 'racing'
        && s.startLights.phase !== 'ready' && s.startLights.phase !== 'red' && s.rideTimeSeconds >= bot.startDelay;
      if (riding) {
        const p = b.pilot();
        if (!bot.leanOnly) { pad.buttons[7] = p.throttle; pad.buttons[6] = p.brake; }
        pad.axes[0] = toAxis(p.lean);
        if (bot.autoBoost && p.boost && s.boostReady && !s.boostActive && bot.boostPulse <= 0) bot.boostPulse = 8;
      } else {
        if (!bot.leanOnly) { pad.buttons[7] = 0; pad.buttons[6] = 0; }
        pad.axes[0] = 0;
      }
      if (bot.boostPulse > 0) { pad.buttons[1] = 1; bot.boostPulse -= 1; if (bot.boostPulse === 0) pad.buttons[1] = 0; }
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);

  // Recorder: game tab only, with audio, to MP4 chunks sent to Node through a CDP binding.
  let stream = null; let rec = null; let queue = Promise.resolve();
  const pickMime = (format) => (format === 'webm'
    ? ['video/webm;codecs=vp9,opus', 'video/webm']
    : format === 'vp8' ? ['video/webm;codecs=vp8,opus']
    : format === 'h264webm' ? ['video/webm;codecs=h264,opus']
    : ['video/mp4;codecs=avc1.640028,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus'])
    .find((t) => MediaRecorder.isTypeSupported(t));
  const toB64 = (buf) => { let s = ''; const u = new Uint8Array(buf); for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); };
  window.__rec = {
    async init(width, height) {
      stream = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: { ideal: 60, max: 60 }, width: { ideal: width }, height: { ideal: height }, cursor: 'never' },
        audio: { suppressLocalAudioPlayback: false, echoCancellation: false, noiseSuppression: false, autoGainControl: false },
        preferCurrentTab: true, selfBrowserSurface: 'include', surfaceSwitching: 'exclude', systemAudio: 'exclude',
      });
      const v = stream.getVideoTracks()[0].getSettings();
      return { surface: v.displaySurface, width: v.width, height: v.height, fps: v.frameRate, audioTracks: stream.getAudioTracks().length };
    },
    start(name, videoBitsPerSecond, audioBitsPerSecond, format) {
      const mimeType = pickMime(format);
      // A keyframe every second, so editors (and seeking) can start cleanly anywhere in the clip.
      rec = new MediaRecorder(stream, { mimeType, videoBitsPerSecond, audioBitsPerSecond, videoKeyFrameIntervalDuration: 1000 });
      queue = Promise.resolve();
      rec.ondataavailable = (e) => {
        if (!e.data.size) return;
        queue = queue.then(async () => window.__brollChunk(JSON.stringify({ name, b64: toB64(await e.data.arrayBuffer()) })));
      };
      rec.start(1000);
      return mimeType;
    },
    stop(name) {
      return new Promise((resolve) => {
        rec.onstop = () => { queue = queue.then(() => window.__brollChunk(JSON.stringify({ name, done: true }))).then(resolve); };
        rec.stop();
      });
    },
  };
})();`;

// ------------------------------------------------------------------ session

class Session {
  constructor(cdp, origin, outDir, format) {
    this.cdp = cdp; this.origin = origin; this.outDir = outDir; this.ext = format === 'mp4' ? 'mp4' : 'webm'; this.format = format;
    this.files = new Map(); this.done = new Map(); this.markers = []; this.clipStart = 0; this.clipName = '';
    cdp.on('Runtime.bindingCalled', (p) => {
      if (p.name !== '__brollChunk') return;
      const msg = JSON.parse(p.payload);
      const file = path.join(outDir, `${msg.name}.${this.ext}`);
      if (msg.done) { this.done.get(msg.name)?.(); return; }
      fs.appendFileSync(file, Buffer.from(msg.b64, 'base64'));
    });
  }

  async eval(expression, { gesture = false } = {}) {
    const r = await this.cdp.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: gesture });
    if (r.exceptionDetails) throw new Error(`${r.exceptionDetails.text} ${r.exceptionDetails.exception?.description ?? ''}`);
    return r.result.value;
  }

  async waitFor(expression, timeoutMs = 30000, label = expression) {
    const end = Date.now() + timeoutMs;
    while (Date.now() < end) {
      if (await this.eval(`(() => { try { return Boolean(${expression}); } catch { return false; } })()`)) return;
      await sleep(50);
    }
    throw new Error(`Timed out waiting for: ${label}`);
  }

  /** Fresh page load: back to the attract demo, with the virtual pad plugged in. */
  async load(pathname = '/') {
    await this.cdp.send('Page.navigate', { url: `${this.origin}${pathname}${pathname.includes('?') ? '&' : '?'}broll` });
    await sleep(500);
    if (pathname === '/') {
      await this.waitFor('window.__broll && window.__broll.isAttract()', 20000, 'game loaded');
      await this.eval('window.__connectPad()');
      await sleep(2500); // fonts, first demo frames
    } else {
      await sleep(3000);
    }
  }

  async press(button, ms = 110) {
    await this.eval(`window.__vpad.buttons[${button}] = 1`);
    await sleep(ms);
    await this.eval(`window.__vpad.buttons[${button}] = 0`);
    await sleep(140);
  }
  async hold(button, value = 1) { await this.eval(`window.__vpad.buttons[${button}] = ${value}`); }
  async release(button) { await this.eval(`window.__vpad.buttons[${button}] = 0`); }
  async bot(settings) {
    const next = settings.mode === 'off' ? { leanOnly: false, ...settings } : settings;
    await this.eval(`Object.assign(window.__bot, ${JSON.stringify(next)})`);
  }

  async key(code, key, vk) {
    for (const type of ['keyDown', 'keyUp']) {
      await this.cdp.send('Input.dispatchKeyEvent', { type, code, key, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk });
    }
    await sleep(120);
  }

  /** Types on the game's on-screen keyboard with the D-pad and A, by the shortest path to each key. */
  async typeNameOnPad(name) {
    await this.press(BTN.A); // A on the name field opens the keyboard
    await this.waitFor("document.querySelector('.rl-osk-overlay')", 5000, 'on-screen keyboard');
    await sleep(700);
    let cursor = { ...OSK_START };
    for (const ch of name) {
      const path = oskPath(cursor, ch);
      for (const step of path.moves) { await this.press(BTN[step], 90); await sleep(60); }
      cursor = path.end;
      await sleep(120);
      await this.press(BTN.A, 90);
      await sleep(200);
    }
  }

  snapshot(field) { return this.eval(`window.__broll.snapshot()${field ? `.${field}` : ''}`); }

  /** From the demo: wake with A, move to the track with D-pad right, pick it with A. */
  async pickTrack(trackId) {
    await this.press(BTN.A);
    await this.waitFor("window.__broll.screen() === 'tracks'", 10000, 'track select');
    await sleep(900);
    const current = await this.snapshot('trackId');
    const steps = (TRACK_ORDER.indexOf(trackId) - TRACK_ORDER.indexOf(current) + TRACK_ORDER.length) % TRACK_ORDER.length;
    for (let i = 0; i < steps; i += 1) { await this.press(BTN.RIGHT); await sleep(350); }
    await sleep(600);
    await this.press(BTN.A);
    await this.waitFor("window.__broll.screen() === 'none' && window.__broll.waitingForReady()", 10000, 'READY screen');
  }

  async startClip(name) {
    const file = path.join(this.outDir, `${name}.${this.ext}`);
    fs.rmSync(file, { force: true });
    const info = await this.eval(`window.__rec.init(${SIZE.width}, ${SIZE.height})`, { gesture: true });
    if (info.surface !== 'browser') throw new Error(`Capture is not the game tab (${info.surface}); stopping for safety.`);
    // Chrome shows a "sharing this tab" bar while capturing, which takes height from the page.
    await fitViewport(this.cdp, this.targetId);
    await sleep(600);
    const mime = await this.eval(`window.__rec.start(${JSON.stringify(name)}, ${VIDEO_BITRATE}, ${AUDIO_BITRATE}, ${JSON.stringify(this.format)})`);
    this.clipName = name; this.clipStart = Date.now(); this.markers = [];
    await this.eval('window.__fps()');
    console.log(`  ● recording ${name} (${info.width}x${info.height}, ${mime}, audio tracks: ${info.audioTracks})`);
  }
  mark(label) {
    const t = (Date.now() - this.clipStart) / 1000;
    this.markers.push({ t: Number(t.toFixed(2)), label });
    console.log(`    ${t.toFixed(1).padStart(5)} s  ${label}`);
  }
  async stopClip() {
    const done = new Promise((r) => this.done.set(this.clipName, r));
    const gameFps = await this.eval('window.__fps()');
    await this.eval(`window.__rec.stop(${JSON.stringify(this.clipName)})`);
    await done;
    const seconds = (Date.now() - this.clipStart) / 1000;
    fs.writeFileSync(path.join(this.outDir, `${this.clipName}.markers.json`), JSON.stringify({ clip: this.clipName, seconds: Number(seconds.toFixed(1)), markers: this.markers }, null, 2));
    const mb = fs.statSync(path.join(this.outDir, `${this.clipName}.${this.ext}`)).size / 1e6;
    console.log(`  ■ saved ${this.clipName}.${this.ext} (${seconds.toFixed(1)} s, ${mb.toFixed(1)} MB, game ran at ${gameFps} fps while recording)`);
  }

  /** READY (A), wait out the lights, then let the autopilot ride. Returns when green. */
  async readyAndGo({ delay = 0, autoBoost = true } = {}) {
    await this.bot({ mode: 'pilot', startDelay: delay, autoBoost });
    await this.press(BTN.A);
    this.mark('READY pressed: red lights');
    await this.waitFor("window.__broll.snapshot().startLights.phase === 'green'", 10000, 'green light');
    this.mark('GREEN');
  }

  async rideToFinish(timeoutMs = 75000) {
    await this.waitFor("window.__broll.snapshot().runStatus !== 'racing'", timeoutMs, 'end of run');
    this.mark(`run ended: ${await this.snapshot('runStatus')}`);
  }
}

// ------------------------------------------------------------------ clips

/** Prep (not recorded): one clean autopilot run on Neon Sprint, Auto, to set the ghost to race. */
async function prepGhost(s) {
  console.log('Prep: setting a ghost on Neon Sprint (Auto)...');
  await s.load('/');
  await s.pickTrack('neon-sprint');
  await sleep(500);
  await s.bot({ mode: 'pilot', startDelay: 0, autoBoost: true });
  await s.press(BTN.A);
  await s.waitFor("window.__broll.snapshot().startLights.phase === 'green'", 10000, 'green');
  await s.waitFor("window.__broll.snapshot().runStatus !== 'racing'", 75000, 'prep finish');
  const status = await s.snapshot('runStatus');
  if (status !== 'finished') throw new Error(`Prep run did not finish (${status}); no ghost was set.`);
  await sleep(4000);
  await s.bot({ mode: 'off' });
  console.log(`  ghost set (score ${await s.snapshot('score')})`);
}

const CLIPS = {
  /** Shot 2-6: demo → wake → Track Select → READY (held 4 s) → lights → run vs ghost → finish → results → name. */
  'hero-run': async (s) => {
    await s.load('/');
    await s.startClip('01-hero-run-neon-sprint');
    s.mark('attract demo');
    await sleep(7000);
    await s.press(BTN.A);
    s.mark('A: wake → Track Select');
    await s.waitFor("window.__broll.screen() === 'tracks'", 10000);
    await sleep(1500);
    const current = await s.snapshot('trackId');
    const steps = (TRACK_ORDER.indexOf('neon-sprint') - TRACK_ORDER.indexOf(current) + 3) % 3;
    for (let i = 0; i < steps; i += 1) { await s.press(BTN.RIGHT); await sleep(500); }
    await sleep(800);
    await s.press(BTN.A);
    s.mark('Neon Sprint picked: READY screen');
    await s.waitFor('window.__broll.waitingForReady()', 10000);
    await sleep(4000); // time to read the track, mode and controls
    await s.readyAndGo({ delay: HERO_DELAY_SECONDS });
    await s.rideToFinish();
    await s.waitFor("window.__broll.screen() === 'results'", 15000, 'results');
    s.mark('results screen');
    await sleep(3500);
    const qualifies = await s.eval("Boolean(document.querySelector('#rl-tag-input'))");
    if (qualifies) {
      await s.typeNameOnPad(NAME);
      s.mark(`name typed on the pad keyboard: ${NAME}`);
      await sleep(800);
      await s.press(BTN.MENU); // START = DONE
      await sleep(900);
      await s.press(BTN.A); // focus is on SAVE
      s.mark('saved to the Top 5');
      await sleep(5000);
    } else {
      s.mark('no name entry (run did not qualify)');
      await sleep(3000);
    }
    await s.bot({ mode: 'off' });
    await s.stopClip();
  },

  /** Shot 1 (hook): Apex Ridge, Auto, ramps, boosts and loops. Cut the best 8 s. */
  hook: async (s) => {
    await s.load('/');
    await s.pickTrack('apex-ridge');
    await sleep(1500);
    await s.startClip('02-hook-apex-ridge');
    await s.readyAndGo();
    await s.rideToFinish();
    await sleep(3500); // confetti and fireworks
    await s.bot({ mode: 'off' });
    await s.stopClip();
  },

  /** Shot 7: switch to Manual on the line, hold the clutch through the lights, launch, shift up. */
  'manual-launch': async (s) => {
    await s.load('/');
    await s.pickTrack('neon-sprint');
    await sleep(1000);
    await s.startClip('03-manual-launch');
    s.mark('Auto READY screen');
    await sleep(2000);
    await s.press(BTN.Y);
    s.mark('Y: switched to MANUAL (red bike)');
    await s.waitFor("window.__broll.snapshot().mode === 'pro' && window.__broll.waitingForReady()", 8000);
    await sleep(3500);
    await s.hold(BTN.A); // READY + clutch in
    s.mark('A held: READY + clutch in');
    await s.waitFor("window.__broll.snapshot().startLights.lit >= 2", 8000);
    await s.hold(BTN.RT, 0.75); // rev against the clutch
    s.mark('revving on the clutch');
    await s.waitFor("window.__broll.snapshot().startLights.phase === 'green'", 8000);
    await s.hold(BTN.RT, 1);
    await s.bot({ mode: 'pilot', startDelay: 0, autoBoost: false, leanOnly: true }); // autopilot keeps the front wheel down
    await sleep(90);
    await s.release(BTN.A);
    s.mark('GREEN: clutch out, launch');
    const end = Date.now() + 12000;
    let shifts = 0;
    while (Date.now() < end && shifts < 4) {
      const snap = await s.snapshot();
      if (snap.rpm > 10400 && snap.gear < 6) {
        await s.hold(BTN.A); await sleep(120);
        await s.press(BTN.RB, 100);
        await s.release(BTN.A);
        shifts += 1;
        s.mark(`shift up to ${snap.gear + 1}`);
        await sleep(500);
      }
      await sleep(40);
    }
    await sleep(2500);
    await s.release(BTN.RT);
    await s.bot({ mode: 'off', leanOnly: false });
    await s.stopClip();
  },

  /** Shot 4: throttle on red → FALSE START +0.50 S, then ride off. */
  'false-start': async (s) => {
    await s.load('/');
    await s.pickTrack('neon-sprint');
    await sleep(1000);
    await s.startClip('04-false-start');
    await sleep(2000);
    await s.press(BTN.A);
    s.mark('READY');
    await s.waitFor("window.__broll.snapshot().startLights.lit >= 2", 8000);
    await s.hold(BTN.RT, 1);
    s.mark('throttle on red');
    await s.waitFor("window.__broll.snapshot().startLights.falseStart", 5000);
    s.mark('FALSE START');
    await s.release(BTN.RT);
    await s.bot({ mode: 'pilot', startDelay: 0, autoBoost: true });
    await s.waitFor("window.__broll.snapshot().startLights.phase === 'green'", 8000);
    s.mark('GREEN (+0.50 s on the clock)');
    await sleep(7000);
    await s.bot({ mode: 'off' });
    await s.stopClip();
  },

  /** Shot 8: pause mid-run, toggle GHOST RIDER off and on, show EXIT TO DEMO, resume. */
  'pause-menu': async (s) => {
    await s.load('/');
    await s.pickTrack('neon-sprint');
    await sleep(1000);
    await s.readyAndGo();
    await sleep(5000);
    await s.startClip('05-pause-menu');
    await sleep(2000);
    await s.press(BTN.VIEW);
    s.mark('View: PAUSED');
    await s.waitFor("window.__broll.screen() === 'pause'", 5000);
    await sleep(1500);
    for (let i = 0; i < 6; i += 1) { await s.press(BTN.DOWN); await sleep(300); }
    s.mark('on GHOST RIDER');
    await sleep(900);
    await s.press(BTN.A); s.mark('ghost OFF'); await sleep(1400);
    await s.press(BTN.A); s.mark('ghost ON'); await sleep(1400);
    for (let i = 0; i < 2; i += 1) { await s.press(BTN.DOWN); await sleep(300); }
    s.mark('on EXIT TO DEMO SCREEN (not chosen)');
    await sleep(2000);
    await s.press(BTN.VIEW);
    s.mark('View: resume');
    await sleep(4000);
    await s.bot({ mode: 'off' });
    await s.stopClip();
  },

  /** Shot 10: F1 telemetry panel while riding Skyline Jump. */
  telemetry: async (s) => {
    await s.load('/');
    await s.pickTrack('skyline-jump');
    await sleep(1000);
    await s.readyAndGo();
    await s.key('F1', 'F1', 112);
    await sleep(1500);
    await s.startClip('06-telemetry-f1');
    s.mark('F1 panel on');
    await sleep(14000);
    await s.bot({ mode: 'off' });
    await s.stopClip();
  },

  /** Shot 9: the second-screen live leaderboard (rotates track tabs every 10 s). */
  'second-screen': async (s) => {
    await s.load('/leaderboard.html');
    await s.startClip('07-second-screen-leaderboard');
    s.mark('board');
    await sleep(23000);
    await s.stopClip();
  },
};

/** Resizes the window until the page viewport is exactly SIZE (the window frame varies by browser). */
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
  const r = await cdp.send('Runtime.evaluate', { expression: '[innerWidth, innerHeight]', returnByValue: true });
  throw new Error(`Could not size the viewport to ${SIZE.width}x${SIZE.height} (got ${r.result.value.join('x')}).`);
}

// ------------------------------------------------------------------ main

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const names = args.only ?? Object.keys(CLIPS);
  for (const n of names) if (!CLIPS[n]) throw new Error(`Unknown clip "${n}". Clips: ${Object.keys(CLIPS).join(', ')}`);
  const outDir = path.resolve(args.out);
  fs.mkdirSync(outDir, { recursive: true });

  const { server, origin } = await serve(args.dist);
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'throttle-broll-'));
  const chrome = findChrome(args.browser);
  const flags = [
    `--user-data-dir=${profile}`, '--remote-debugging-port=0', '--no-first-run', '--no-default-browser-check',
    `--window-size=${SIZE.width + 18},${SIZE.height + 96}`, '--hide-scrollbars', '--ignore-gpu-blocklist', '--enable-gpu-rasterization',
    '--autoplay-policy=no-user-gesture-required', '--auto-accept-this-tab-capture',
    // A virtual screen bigger than 1080p (so the window isn't clamped), and the discrete GPU:
    // on the integrated one, tab capture only delivered about 19 fps at 1080p.
    '--screen-info={0,0 2560x1440}', '--force_high_performance_gpu',
    '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows',
    'about:blank',
  ];
  if (!args.headful) flags.unshift('--headless=new');
  flags.splice(flags.length - 1, 0, ...args.chromeFlags);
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
  await cdp.send('Runtime.addBinding', { name: '__brollChunk' });
  await fitViewport(cdp, target.id);
  await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: PAGE_HARNESS });
  cdp.on('Runtime.exceptionThrown', (p) => console.warn('  page error:', p.exceptionDetails?.exception?.description ?? p.exceptionDetails?.text));

  const session = new Session(cdp, origin, outDir, args.format);
  session.targetId = target.id;
  const started = Date.now();
  let failed = 0;
  try {
    if (names.includes('hero-run') || names.includes('pause-menu')) await prepGhost(session);
    for (const name of names) {
      console.log(`Clip: ${name}`);
      try {
        await CLIPS[name](session);
      } catch (err) {
        failed += 1;
        console.error(`  ✗ ${name} failed: ${err.message}`);
        try { await session.eval('window.__rec && window.__rec.stop && null'); } catch { /* ignore */ }
      }
    }
  } finally {
    const exited = new Promise((r) => proc.once('exit', r));
    proc.kill();
    await Promise.race([exited, sleep(5000)]);
    server.close();
    // Chrome can hold profile files for a moment after exit.
    for (let i = 0; i < 10; i += 1) {
      try { fs.rmSync(profile, { recursive: true, force: true }); break; } catch { await sleep(500); }
    }
  }
  console.log(`Done in ${((Date.now() - started) / 60000).toFixed(1)} min. ${names.length - failed}/${names.length} clips in ${outDir}`);
  process.exit(failed ? 1 : 0);
}

main().catch((err) => { console.error(err); process.exit(1); });
