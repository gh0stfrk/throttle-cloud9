#!/usr/bin/env node
/**
 * Zero-dependency headless Chromium/Edge CDP screenshot runner for browser games.
 * Requires Node.js 22+ (built-in WebSocket and fetch) and a local Edge/Chrome/Chromium binary.
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.json': 'application/json; charset=utf-8',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.ico': 'image/x-icon',
};

const SPECIAL_KEYS = {
  ArrowUp: { key: 'ArrowUp', keyCode: 38 },
  ArrowDown: { key: 'ArrowDown', keyCode: 40 },
  ArrowLeft: { key: 'ArrowLeft', keyCode: 37 },
  ArrowRight: { key: 'ArrowRight', keyCode: 39 },
  Space: { key: ' ', keyCode: 32 },
  Enter: { key: 'Enter', keyCode: 13 },
  Escape: { key: 'Escape', keyCode: 27 },
  Tab: { key: 'Tab', keyCode: 9 },
  Backspace: { key: 'Backspace', keyCode: 8 },
  ShiftLeft: { key: 'Shift', keyCode: 16 },
  ShiftRight: { key: 'Shift', keyCode: 16 },
};

function resolveKeyDescriptor(code) {
  if (SPECIAL_KEYS[code]) {
    return { code, ...SPECIAL_KEYS[code] };
  }
  if (/^Key[A-Z]$/.test(code)) {
    const ch = code.slice(3);
    return { code, key: ch.toLowerCase(), keyCode: ch.charCodeAt(0) };
  }
  if (/^Digit[0-9]$/.test(code)) {
    const ch = code.slice(5);
    return { code, key: ch, keyCode: ch.charCodeAt(0) };
  }
  return { code, key: code, keyCode: 0 };
}

function parseArgs(argv) {
  const args = { dist: null, url: null, plan: null, out: null, browser: null };
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token === '--dist') args.dist = argv[++i];
    else if (token === '--url') args.url = argv[++i];
    else if (token === '--plan') args.plan = argv[++i];
    else if (token === '--out') args.out = argv[++i];
    else if (token === '--browser') args.browser = argv[++i];
    else if (token === '--help' || token === '-h') {
      console.log(
        'Usage: node capture-screenshots.mjs (--dist <dir> | --url <url>) --plan <plan.json> --out <dir> [--browser <path>]',
      );
      process.exit(0);
    }
  }
  if ((!args.dist && !args.url) || !args.plan || !args.out) {
    console.error('Error: provide (--dist <dir> or --url <url>), --plan <plan.json>, and --out <dir>.');
    process.exit(2);
  }
  return args;
}

function findBrowser(explicitPath) {
  if (explicitPath) {
    if (!fs.existsSync(explicitPath)) {
      throw new Error(`Browser binary not found at: ${explicitPath}`);
    }
    return explicitPath;
  }
  const candidates = process.platform === 'win32'
    ? [
        'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
        'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
        'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
        'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
      ]
    : process.platform === 'darwin'
      ? [
          '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
          '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
          '/Applications/Chromium.app/Contents/MacOS/Chromium',
        ]
      : [
          '/usr/bin/google-chrome',
          '/usr/bin/chromium',
          '/usr/bin/chromium-browser',
          '/usr/bin/microsoft-edge',
        ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }
  throw new Error('Could not find Edge, Chrome, or Chromium. Pass --browser "<path>".');
}

function startStaticServer(distDir) {
  const rootDir = path.resolve(distDir);
  if (!fs.existsSync(rootDir)) {
    throw new Error(`Static directory does not exist: ${rootDir}`);
  }
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const urlPath = (req.url || '/').split('?')[0];
      const safePath = path.normalize(decodeURIComponent(urlPath)).replace(/^(\.\.[/\\])+/, '');
      let filePath = path.join(rootDir, safePath === '/' || safePath === '\\' ? 'index.html' : safePath);
      if (!filePath.startsWith(rootDir)) {
        res.writeHead(403);
        res.end('Forbidden');
        return;
      }
      if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        filePath = path.join(rootDir, 'index.html');
      }
      const ext = path.extname(filePath).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
      fs.createReadStream(filePath).pipe(res);
    });
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, url: `http://127.0.0.1:${addr.port}` });
    });
  });
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

class CdpClient {
  constructor(wsUrl) {
    this.wsUrl = wsUrl;
    this.ws = null;
    this.nextId = 1;
    this.pending = new Map();
    this.listeners = new Map();
  }

  async connect() {
    await new Promise((resolve, reject) => {
      const ws = new WebSocket(this.wsUrl);
      this.ws = ws;
      ws.addEventListener('open', () => resolve(), { once: true });
      ws.addEventListener('error', (err) => reject(err), { once: true });
      ws.addEventListener('message', (event) => {
        const msg = JSON.parse(String(event.data));
        if (msg.id && this.pending.has(msg.id)) {
          const { resolve: res, reject: rej } = this.pending.get(msg.id);
          this.pending.delete(msg.id);
          if (msg.error) rej(new Error(`CDP ${msg.error.code}: ${msg.error.message}`));
          else res(msg.result);
        } else if (msg.method) {
          const handlers = this.listeners.get(msg.method) || [];
          for (const handler of handlers) handler(msg.params);
        }
      });
    });
  }

  on(method, handler) {
    const list = this.listeners.get(method) || [];
    list.push(handler);
    this.listeners.set(method, list);
  }

  send(method, params = {}) {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  close() {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.close();
    }
  }
}

async function launchBrowser(browserPath, width, height, userDataDir) {
  const args = [
    '--headless=new',
    '--remote-debugging-port=0',
    `--user-data-dir=${userDataDir}`,
    `--window-size=${width},${height}`,
    '--hide-scrollbars',
    '--mute-audio',
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding',
    '--disable-backgrounding-occluded-windows',
    '--ignore-gpu-blocklist',
    '--enable-webgl',
    'about:blank',
  ];

  const proc = spawn(browserPath, args, { stdio: ['ignore', 'pipe', 'pipe'] });
  const debugPort = await new Promise((resolve, reject) => {
    let stderrBuf = '';
    const timer = setTimeout(() => {
      reject(new Error(`Timed out waiting for browser DevTools endpoint.\nStderr:\n${stderrBuf}`));
    }, 15000);

    proc.stderr.on('data', (chunk) => {
      const text = chunk.toString('utf8');
      stderrBuf += text;
      const match = text.match(/DevTools listening on ws:\/\/127\.0\.0\.1:(\d+)\//);
      if (match) {
        clearTimeout(timer);
        resolve(Number(match[1]));
      }
    });

    proc.on('exit', (code) => {
      clearTimeout(timer);
      reject(new Error(`Browser exited early with code ${code}.\nStderr:\n${stderrBuf}`));
    });
  });

  return { proc, debugPort };
}

async function run() {
  const args = parseArgs(process.argv.slice(2));
  const plan = JSON.parse(fs.readFileSync(path.resolve(args.plan), 'utf8'));
  const [width, height] = plan.viewport || [1600, 900];
  const outDir = path.resolve(args.out);
  fs.mkdirSync(outDir, { recursive: true });

  const browserPath = findBrowser(args.browser);
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'game-screenshots-'));
  let staticServer = null;
  let browserProc = null;
  let cdp = null;

  const pageErrors = [];
  const consoleErrors = [];
  const captured = [];

  try {
    let targetUrl = args.url;
    if (args.dist) {
      staticServer = await startStaticServer(args.dist);
      targetUrl = staticServer.url;
    }

    const launched = await launchBrowser(browserPath, width, height, userDataDir);
    browserProc = launched.proc;

    const versionRes = await fetch(`http://127.0.0.1:${launched.debugPort}/json/version`);
    const versionInfo = await versionRes.json();

    const listRes = await fetch(`http://127.0.0.1:${launched.debugPort}/json/list`);
    const targets = await listRes.json();
    const pageTarget = targets.find((t) => t.type === 'page');
    if (!pageTarget?.webSocketDebuggerUrl) {
      throw new Error('No inspectable page target found in headless browser.');
    }

    cdp = new CdpClient(pageTarget.webSocketDebuggerUrl);
    await cdp.connect();

    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Log.enable');
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width,
      height,
      deviceScaleFactor: 1,
      mobile: false,
    });

    cdp.on('Runtime.exceptionThrown', (params) => {
      const desc = params.exceptionDetails?.exception?.description
        || params.exceptionDetails?.text
        || 'Unknown runtime exception';
      pageErrors.push(desc);
    });

    cdp.on('Runtime.consoleAPICalled', (params) => {
      if (params.type === 'error') {
        const text = (params.args || []).map((a) => a.value ?? a.description ?? '').join(' ');
        consoleErrors.push(text);
      }
    });

    cdp.on('Log.entryAdded', (params) => {
      if (params.entry?.level === 'error') {
        consoleErrors.push(params.entry.text);
      }
    });

    const loaded = new Promise((resolve) => cdp.on('Page.loadEventFired', resolve));
    await cdp.send('Page.navigate', { url: targetUrl });
    await loaded;

    // Wait for optional selector (e.g., canvas) and fonts to settle
    if (plan.waitForSelector) {
      const selectorJson = JSON.stringify(plan.waitForSelector);
      const deadline = Date.now() + 10000;
      while (Date.now() < deadline) {
        const evalRes = await cdp.send('Runtime.evaluate', {
          expression: `Boolean(document.querySelector(${selectorJson}))`,
          returnByValue: true,
        });
        if (evalRes.result?.value === true) break;
        await sleep(100);
      }
    }

    await cdp.send('Runtime.evaluate', {
      expression: 'document.fonts ? document.fonts.ready.then(() => true) : true',
      awaitPromise: true,
      returnByValue: true,
    });

    await sleep(plan.settleMs ?? 600);

    const dispatchKey = async (type, code) => {
      const desc = resolveKeyDescriptor(code);
      await cdp.send('Input.dispatchKeyEvent', {
        type,
        code: desc.code,
        key: desc.key,
        windowsVirtualKeyCode: desc.keyCode,
        nativeVirtualKeyCode: desc.keyCode,
      });
    };

    for (const step of plan.steps || []) {
      if (typeof step.wait === 'number') {
        await sleep(step.wait);
      } else if (step.down) {
        await dispatchKey('keyDown', step.down);
      } else if (step.up) {
        await dispatchKey('keyUp', step.up);
      } else if (step.press) {
        const code = typeof step.press === 'string' ? step.press : step.press.code;
        const holdMs = typeof step.press === 'object' && step.press.holdMs ? step.press.holdMs : 80;
        await dispatchKey('keyDown', code);
        await sleep(holdMs);
        await dispatchKey('keyUp', code);
      } else if (step.click) {
        const sel = JSON.stringify(step.click);
        const rectRes = await cdp.send('Runtime.evaluate', {
          expression: `(() => {
            const el = document.querySelector(${sel});
            if (!el) return null;
            const r = el.getBoundingClientRect();
            return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
          })()`,
          returnByValue: true,
        });
        const pt = rectRes.result?.value;
        if (!pt) throw new Error(`Click selector not found: ${step.click}`);
        await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: pt.x, y: pt.y, button: 'left', clickCount: 1 });
        await sleep(40);
        await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: pt.x, y: pt.y, button: 'left', clickCount: 1 });
      } else if (step.capture) {
        const { data } = await cdp.send('Page.captureScreenshot', { format: 'png' });
        const fileName = `${step.capture}.png`;
        const filePath = path.join(outDir, fileName);
        fs.writeFileSync(filePath, Buffer.from(data, 'base64'));
        captured.push({ name: step.capture, file: fileName, bytes: fs.statSync(filePath).size });
        console.log(`Captured ${fileName} (${fs.statSync(filePath).size} bytes)`);
      }
    }

    const report = {
      browser: versionInfo.Browser || browserPath,
      viewport: [width, height],
      target: args.dist ? `dist:${path.relative(process.cwd(), path.resolve(args.dist))}` : targetUrl,
      captured,
      pageErrors,
      consoleErrors,
    };
    fs.writeFileSync(path.join(outDir, 'report.json'), JSON.stringify(report, null, 2));

    if (pageErrors.length > 0 || consoleErrors.length > 0) {
      console.error('Errors detected during capture:', { pageErrors, consoleErrors });
      process.exitCode = 1;
    }
  } finally {
    if (cdp) {
      try {
        await cdp.send('Browser.close');
      } catch {
        // Ignore if browser already closed
      }
      cdp.close();
    }
    if (browserProc && browserProc.exitCode === null) {
      await Promise.race([
        new Promise((resolve) => browserProc.once('exit', resolve)),
        sleep(1500),
      ]);
      if (browserProc.exitCode === null && !browserProc.killed) {
        browserProc.kill();
      }
    }
    if (staticServer) {
      await new Promise((resolve) => staticServer.server.close(resolve));
    }
    await sleep(300);
    try {
      fs.rmSync(userDataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 150 });
    } catch {
      // Best-effort temp profile cleanup on Windows
    }
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
