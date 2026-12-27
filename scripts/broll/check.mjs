#!/usr/bin/env node
/**
 * Checks recorded B-roll clips: resolution, length, frame rate, audio level, and saves
 * thumbnails (thumbs/<clip>-<n>.jpg) to look at. Zero dependencies (Node 22+ and Chrome).
 *
 *   node scripts/broll/check.mjs [--dir recordings/broll] [--thumbs 4] [--only part-of-name]
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';

const args = { dir: 'recordings/broll', thumbs: 4, only: '' };
for (let i = 2; i < process.argv.length; i += 1) {
  if (process.argv[i] === '--dir') args.dir = process.argv[++i];
  if (process.argv[i] === '--thumbs') args.thumbs = Number(process.argv[++i]);
  if (process.argv[i] === '--only') args.only = process.argv[++i];
}
const dir = path.resolve(args.dir);
const clips = fs.readdirSync(dir).filter((f) => (f.endsWith('.mp4') || f.endsWith('.webm')) && f.includes(args.only)).sort();
if (!clips.length) { console.log(`No .mp4 clips in ${dir}`); process.exit(1); }
const thumbDir = path.join(dir, 'thumbs');
fs.mkdirSync(thumbDir, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const server = http.createServer((req, res) => {
  const name = decodeURIComponent((req.url || '/').split('?')[0].slice(1));
  if (!name) { res.writeHead(200, { 'Content-Type': 'text/html' }); res.end('<title>check</title><body style="margin:0;background:#000">'); return; }
  const file = path.join(dir, path.basename(name));
  if (!fs.existsSync(file)) { res.writeHead(404); res.end(); return; }
  const size = fs.statSync(file).size;
  const range = /bytes=(\d+)-(\d*)/.exec(req.headers.range || '');
  if (range) {
    const start = Number(range[1]); const end = range[2] ? Number(range[2]) : size - 1;
    res.writeHead(206, { 'Content-Type': file.endsWith('.webm') ? 'video/webm' : 'video/mp4', 'Content-Range': `bytes ${start}-${end}/${size}`, 'Accept-Ranges': 'bytes', 'Content-Length': end - start + 1 });
    fs.createReadStream(file, { start, end }).pipe(res);
  } else {
    res.writeHead(200, { 'Content-Type': file.endsWith('.webm') ? 'video/webm' : 'video/mp4', 'Content-Length': size, 'Accept-Ranges': 'bytes' });
    fs.createReadStream(file).pipe(res);
  }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const origin = `http://127.0.0.1:${server.address().port}`;

const chrome = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome'].find((c) => fs.existsSync(c));
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'throttle-check-'));
const proc = spawn(chrome, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--autoplay-policy=no-user-gesture-required', 'about:blank'], { stdio: ['ignore', 'pipe', 'pipe'] });
const port = await new Promise((res) => proc.stderr.on('data', (c) => { const m = String(c).match(/DevTools listening on ws:\/\/127\.0\.0\.1:(\d+)\//); if (m) res(Number(m[1])); }));
const target = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((t) => t.type === 'page');
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener('open', r, { once: true }));
let id = 1; const pending = new Map();
ws.addEventListener('message', (e) => { const m = JSON.parse(String(e.data)); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } });
const send = (method, params = {}) => new Promise((r) => { const i = id++; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
await send('Page.navigate', { url: `${origin}/` });
await sleep(800);

const PROBE = (src, thumbs) => `(async () => {
  const v = document.createElement('video');
  v.src = ${JSON.stringify(src)}; v.preload = 'auto'; v.playsInline = true;
  document.body.replaceChildren(v);
  await new Promise((r, j) => { v.onloadedmetadata = r; v.onerror = () => j(new Error('cannot decode')); });
  // fMP4 from MediaRecorder may report Infinity until the end is reached.
  if (!Number.isFinite(v.duration)) { v.currentTime = 1e9; await new Promise((r) => (v.ondurationchange = r)); v.currentTime = 0; await new Promise((r) => (v.onseeked = r)); }
  const out = { width: v.videoWidth, height: v.videoHeight, duration: v.duration };
  // Frame-rate estimate (used for WebM; MP4 frames are counted from the file): play 1 s at quarter speed.
  const ctx = new AudioContext();
  const analyser = ctx.createAnalyser(); analyser.fftSize = 2048;
  ctx.createMediaElementSource(v).connect(analyser);
  const start = Math.min(Math.max(1, v.duration * 0.4), Math.max(0, v.duration - 2));
  v.currentTime = start; await new Promise((r) => (v.onseeked = r));
  v.playbackRate = 0.25;
  const times = new Set(); let peak = 0; const buf = new Float32Array(2048);
  const cb = (_, m) => { times.add(m.mediaTime.toFixed(4)); if (v.currentTime - start < 1) v.requestVideoFrameCallback(cb); };
  v.requestVideoFrameCallback(cb);
  await ctx.resume(); await v.play();
  while (v.currentTime - start < 1 && !v.ended) {
    analyser.getFloatTimeDomainData(buf);
    for (const s of buf) peak = Math.max(peak, Math.abs(s));
    await new Promise((r) => setTimeout(r, 30));
  }
  v.pause();
  out.fps = times.size; out.audioPeak = peak;
  // Thumbnails.
  const c = document.createElement('canvas'); c.width = 960; c.height = Math.round(960 * v.videoHeight / v.videoWidth);
  out.thumbs = [];
  for (let i = 0; i < ${thumbs}; i += 1) {
    v.currentTime = v.duration * (i + 0.5) / ${thumbs}; await new Promise((r) => (v.onseeked = r));
    c.getContext('2d').drawImage(v, 0, 0, c.width, c.height);
    out.thumbs.push(c.toDataURL('image/jpeg', 0.82));
  }
  return out;
})()`;

/** Video frames stored in a fragmented MP4 (MediaRecorder output): sums the 'trun' sample counts of the video track. */
function mp4VideoFrames(file) {
  const b = fs.readFileSync(file);
  const counts = new Map(); const handler = new Map(); let track = 0;
  const walk = (start, end) => {
    for (let i = start; i + 8 <= end;) {
      let size = b.readUInt32BE(i); const type = b.toString('latin1', i + 4, i + 8); let hdr = 8;
      if (size === 1) { size = Number(b.readBigUInt64BE(i + 8)); hdr = 16; }
      if (size === 0) size = end - i;
      if (['moov', 'trak', 'mdia', 'moof', 'traf'].includes(type)) walk(i + hdr, i + size);
      else if (type === 'tkhd') track = b.readUInt32BE(i + hdr + (b[i + hdr] === 0 ? 12 : 20));
      else if (type === 'hdlr') handler.set(track, b.toString('latin1', i + hdr + 8, i + hdr + 12));
      else if (type === 'tfhd') track = b.readUInt32BE(i + hdr + 4);
      else if (type === 'trun') counts.set(track, (counts.get(track) || 0) + b.readUInt32BE(i + hdr + 4));
      i += size;
    }
  };
  walk(0, b.length);
  for (const [id, kind] of handler) if (kind === 'vide') return counts.get(id) ?? null;
  return null;
}

let problems = 0;
for (const clip of clips) {
  const r = await send('Runtime.evaluate', { expression: PROBE(`${origin}/${clip}`, args.thumbs), awaitPromise: true, returnByValue: true, userGesture: true });
  if (r.result?.exceptionDetails || !r.result?.result?.value) {
    problems += 1;
    console.log(`✗ ${clip}: ${r.result?.exceptionDetails?.exception?.description ?? 'could not read'}`);
    continue;
  }
  const v = r.result.result.value;
  v.thumbs.forEach((data, i) => fs.writeFileSync(path.join(thumbDir, `${clip.replace(/\.(mp4|webm)$/, '')}-${i + 1}.jpg`), Buffer.from(data.split(',')[1], 'base64')));
  const frames = clip.endsWith('.mp4') ? mp4VideoFrames(path.join(dir, clip)) : null;
  if (frames) v.fps = Math.round(frames / v.duration); // exact; the playback count is only an estimate
  const issues = [];
  if (v.width < 1900 || v.height < 1060) issues.push('below 1080p');
  if (v.fps < 50) issues.push(`only ${v.fps} fps`);
  if (v.audioPeak < 0.001) issues.push('no audible audio');
  if (issues.length) problems += 1;
  const mb = (fs.statSync(path.join(dir, clip)).size / 1e6).toFixed(1);
  console.log(`${issues.length ? '!' : '✓'} ${clip}: ${v.width}x${v.height}, ${v.duration.toFixed(1)} s, ~${v.fps} fps, audio peak ${v.audioPeak.toFixed(3)}, ${mb} MB${issues.length ? `  <- ${issues.join(', ')}` : ''}`);
}
ws.close(); proc.kill(); server.close();
await sleep(1500);
try { fs.rmSync(profile, { recursive: true, force: true }); } catch { /* Chrome may still hold it; it's in the temp folder */ }
console.log(`Thumbnails in ${thumbDir}`);
process.exit(problems ? 1 : 0);
