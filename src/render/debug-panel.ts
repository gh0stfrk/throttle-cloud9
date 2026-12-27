import { BitmapText, Container, Graphics, Text } from 'pixi.js';
import { DEBUG_PANEL, DISPLAY, ENGINE, PHYSICS } from '../config';
import type { SimulationSnapshot } from '../sim/sim';
import type { FrameStats } from './frame-stats';

/** Frame-loop facts main.ts passes in for the F1 panel. */
export interface DebugLoopInfo {
  readonly stats: FrameStats;
  /** How far the drawn bike is between physics steps, 0..1. */
  readonly blendAlpha: number;
  readonly throttle: number;
  readonly brake: number;
}

/** What the panel needs besides the snapshot: the loop info plus renderer facts. */
export interface DebugFrameInfo extends DebugLoopInfo {
  readonly rendererName: string;
  readonly canvasWidth: number;
  readonly canvasHeight: number;
  readonly resolution: number;
}

const W = DEBUG_PANEL.width;
const PAD = 18;
const INNER = W - PAD * 2;
const GRAPH_H = 58;
const BAR_H = 8;
const ROW = 21;

const C = DISPLAY.palette;
const MONO = DISPLAY.fonts.mono;
const DISPLAY_FONT = DISPLAY.fonts.display;

type Cell = { label: Text; value: BitmapText };

/**
 * F1 telemetry panel, in the HUD's navy glass style: performance (FPS, display refresh,
 * frame-time graph, physics steps, renderer), engine, chassis and run. Laid out in
 * 1920x1080 reference pixels and scaled with the HUD. Values are BitmapText refreshed
 * DEBUG_PANEL.updateHz times a second, so they're readable and cost no texture uploads.
 * Built on first show, after the web fonts have loaded.
 */
export class DebugPanel extends Container {
  private built = false;
  private sinceRefresh = Infinity;
  private readonly cells = new Map<string, Cell>();
  private readonly bars = new Graphics();
  private readonly graph = new Graphics();
  private fpsText!: BitmapText;
  private fpsUnit!: Text;
  private height_ = 0;
  private graphY = 0;
  private readonly barSlots = new Map<string, { x: number; y: number; w: number }>();

  constructor() {
    super();
    this.visible = false;
  }

  get panelHeight(): number {
    return this.height_;
  }

  /** Place the panel's top-left corner and scale it with the HUD. */
  layout(x: number, y: number, scale: number): void {
    this.position.set(Math.round(x), Math.round(y));
    this.scale.set(scale);
  }

  update(snapshot: SimulationSnapshot, info: DebugFrameInfo, visible: boolean, dtSeconds: number): void {
    this.visible = visible;
    if (!visible) {
      this.sinceRefresh = Infinity;
      return;
    }
    if (!this.built) this.build();
    this.sinceRefresh += Math.max(0, dtSeconds);
    if (this.sinceRefresh < 1 / DEBUG_PANEL.updateHz) return;
    this.sinceRefresh = 0;
    this.refresh(snapshot, info);
  }

  // ---------------------------------------------------------------- build (once)

  private build(): void {
    this.built = true;
    const bg = new Graphics();
    this.addChild(bg, this.graph, this.bars);

    let y = PAD;
    // Header: accent stripe, TELEMETRY, F1 key.
    const title = new Text({
      text: 'TELEMETRY',
      style: { fill: C.white, fontFamily: DISPLAY_FONT, fontSize: 20, fontWeight: '700', fontStyle: 'italic', letterSpacing: 3 },
    });
    title.position.set(PAD + 12, y - 3);
    const key = this.keycap('F1');
    key.position.set(W - PAD - key.width, y - 1);
    this.addChild(title, key);
    y += 34;

    // PERFORMANCE
    y = this.section('PERFORMANCE', y);
    this.fpsText = new BitmapText({ text: '--', style: { fontFamily: MONO, fontSize: 46, fontWeight: 'bold', fill: C.white } });
    this.fpsText.position.set(PAD, y - 6);
    this.fpsUnit = this.makeLabel('FPS', 13, C.mutedText);
    this.addChild(this.fpsText, this.fpsUnit);
    this.cell('refresh', 'DISPLAY', PAD + 170, y);
    this.cell('low', '1% LOW', PAD + 170, y + ROW);
    y += 54;
    const caption = this.makeLabel('FRAME TIME  ·  LINE = SCREEN BUDGET', 9, C.mutedText);
    caption.position.set(PAD, y);
    this.addChild(caption);
    y += 16;
    this.graphY = y;
    y += GRAPH_H + 10;
    this.cell('frame', 'FRAME', PAD, y);
    this.cell('frameMax', 'MAX', PAD + 170, y);
    y += ROW;
    this.cell('physics', 'PHYSICS', PAD, y);
    this.cell('steps', 'STEP/FRAME', PAD + 170, y);
    y += ROW;
    this.cell('blend', 'BLEND', PAD, y);
    y += ROW;
    this.cell('renderer', 'RENDER', PAD, y);
    y += ROW + 8;

    // ENGINE
    y = this.section('ENGINE', y);
    this.cell('rpm', 'RPM', PAD, y);
    this.cell('gear', 'GEAR', PAD + 170, y);
    y += ROW;
    this.barSlots.set('rpm', { x: PAD, y, w: INNER });
    y += BAR_H + 10;
    this.cell('throttle', 'THR', PAD, y);
    this.cell('brake', 'BRK', PAD + 120, y);
    this.cell('clutch', 'CLT', PAD + 240, y);
    y += ROW - 2;
    this.barSlots.set('throttle', { x: PAD, y, w: 100 });
    this.barSlots.set('brake', { x: PAD + 120, y, w: 100 });
    this.barSlots.set('clutch', { x: PAD + 240, y, w: INNER - 240 });
    y += BAR_H + 10;
    this.cell('speed', 'SPEED', PAD, y);
    this.cell('boost', 'BOOST', PAD + 170, y);
    y += ROW + 8;

    // CHASSIS
    y = this.section('CHASSIS', y);
    this.cell('pitch', 'PITCH', PAD, y);
    this.cell('lean', 'LEAN', PAD + 170, y);
    y += ROW;
    this.cell('ground', 'GROUND', PAD, y);
    this.cell('state', 'STATE', PAD + 170, y);
    y += ROW + 8;

    // RUN
    y = this.section('RUN', y);
    this.cell('time', 'TIME', PAD, y);
    this.cell('lights', 'LIGHTS', PAD + 170, y);
    y += ROW;
    this.cell('score', 'SCORE', PAD, y);
    this.cell('crashes', 'CRASHES', PAD + 170, y);
    y += ROW + PAD - 6;

    this.height_ = y;
    // Navy glass card with a blue edge and a left accent stripe, like the HUD's other blocks.
    bg.roundRect(0, 0, W, y, 10)
      .fill({ color: C.nightNavy, alpha: 0.88 })
      .stroke({ color: C.blue, width: 1.5, alpha: 0.5 });
    bg.rect(PAD, PAD + 1, 4, 20).fill(C.blue);
  }

  private section(name: string, y: number): number {
    const line = new Graphics()
      .moveTo(PAD, y - 6).lineTo(W - PAD, y - 6)
      .stroke({ color: C.midNavy, width: 1, alpha: 1 });
    const text = this.makeLabel(name, 11, C.blue);
    text.style.letterSpacing = 2.4;
    text.position.set(PAD, y);
    this.addChild(line, text);
    return y + 20;
  }

  private cell(key: string, name: string, x: number, y: number): void {
    const label = this.makeLabel(name, 11, C.mutedText);
    label.position.set(x, y + 2);
    const value = new BitmapText({ text: '--', style: { fontFamily: MONO, fontSize: 14, fill: C.white } });
    value.position.set(x + Math.max(56, label.width + 8), y);
    this.addChild(label, value);
    this.cells.set(key, { label, value });
  }

  private makeLabel(text: string, size: number, fill: number): Text {
    return new Text({
      text,
      style: { fill, fontFamily: MONO, fontSize: size, fontWeight: '600', letterSpacing: 1.2 },
    });
  }

  private keycap(name: string): Container {
    const cap = new Container();
    const t = new Text({ text: name, style: { fill: C.white, fontFamily: MONO, fontSize: 12, fontWeight: '700' } });
    const w = t.width + 14;
    cap.addChild(
      new Graphics().roundRect(0, 0, w, 22, 5).fill({ color: C.nightNavy }).stroke({ color: C.blue, width: 1.5, alpha: 0.9 }),
    );
    t.position.set(7, 3);
    cap.addChild(t);
    return cap;
  }

  // ---------------------------------------------------------------- refresh (8 Hz)

  private set(key: string, text: string, color: number = C.white): void {
    const cell = this.cells.get(key);
    if (!cell) return;
    if (cell.value.text !== text) cell.value.text = text;
    cell.value.tint = color;
  }

  private refresh(s: SimulationSnapshot, info: DebugFrameInfo): void {
    const st = info.stats;
    const refresh = st.refresh;
    const fps = st.fps;
    // Green when keeping up with the screen, amber when a bit behind, red when well behind.
    const target = refresh.hz > 0 ? refresh.hz : 60;
    const grade = fps >= target * 0.95 ? DEBUG_PANEL.colors.good : fps >= target * 0.75 ? DEBUG_PANEL.colors.warn : DEBUG_PANEL.colors.bad;
    this.fpsText.text = fps > 0 ? fps.toFixed(0) : '--';
    this.fpsText.tint = grade;
    this.fpsUnit.position.set(this.fpsText.x + this.fpsText.width + 6, this.fpsText.y + 30);

    this.set('refresh', refresh.hz > 0 ? `${refresh.hz} Hz${refresh.snapped ? '' : '?'} est.` : 'measuring');
    const low = st.lowFps;
    this.set('low', low > 0 ? low.toFixed(0) : '--', low >= target * 0.75 ? C.white : DEBUG_PANEL.colors.warn);
    this.set('frame', `${st.averageMs.toFixed(1)} ms`);
    this.set('frameMax', `${st.maxMs.toFixed(1)} ms`, st.maxMs > (1000 / target) * 2 ? DEBUG_PANEL.colors.warn : C.white);
    this.set('physics', `${Math.round(1 / PHYSICS.stepSeconds)} Hz`);
    this.set('steps', st.stepsPerFrame.toFixed(2));
    this.set('renderer', `${info.rendererName.toUpperCase()} ${info.canvasWidth}x${info.canvasHeight} @${info.resolution}`);
    this.set('blend', info.blendAlpha.toFixed(2));
    this.drawGraph(st, target);

    const redline = ENGINE.redlineRpm;
    this.set('rpm', Math.round(s.rpm).toLocaleString('en-US'), s.rpm >= redline * 0.92 ? DEBUG_PANEL.colors.bad : C.white);
    this.set('gear', s.gear === 0 ? 'N' : String(s.gear), s.stalled ? DEBUG_PANEL.colors.bad : C.white);
    this.set('throttle', `${Math.round(info.throttle * 100)}%`);
    this.set('brake', `${Math.round(info.brake * 100)}%`);
    this.set('clutch', `${Math.round(s.clutch * 100)}%`);
    this.set('speed', `${(s.speed * 3.6).toFixed(1)} km/h`);
    this.set(
      'boost',
      s.boostActive ? 'BURNING' : `${Math.round(s.boostMeter * 100)}%`,
      s.boostActive ? C.white : s.boostReady ? C.amber : C.mutedText,
    );

    this.set('pitch', `${((s.angle * 180) / Math.PI).toFixed(1)} deg`);
    this.set('lean', s.lean.toFixed(2));
    this.set('ground', `R ${s.rearWheelGrounded ? 'ON ' : 'off'} F ${s.frontWheelGrounded ? 'ON' : 'off'}`);
    const state = s.crashed ? 'CRASHED' : s.stalled ? 'STALLED' : s.wheelie ? 'WHEELIE' : s.nosie ? 'NOSIE'
      : !s.rearWheelGrounded && !s.frontWheelGrounded ? 'AIRBORNE' : 'RIDING';
    this.set('state', state, s.crashed || s.stalled ? DEBUG_PANEL.colors.bad : state === 'RIDING' ? C.white : C.amber);

    this.set('time', `${s.runTimeSeconds.toFixed(2)} s`);
    this.set('lights', s.startLights.phase.toUpperCase(), s.startLights.falseStart ? DEBUG_PANEL.colors.bad : C.white);
    this.set('score', Math.round(s.score).toLocaleString('en-US'));
    this.set('crashes', String(s.crashCount));

    this.drawBars(s, info);
  }

  /** Frame-time bars; the line is the screen's frame budget (1000 / refresh ms). */
  private drawGraph(st: FrameStats, refreshHz: number): void {
    const g = this.graph;
    g.clear();
    const y0 = this.graphY;
    g.roundRect(PAD, y0, INNER, GRAPH_H, 4).fill({ color: C.deepSlate, alpha: 0.9 });
    const budget = 1000 / refreshHz;
    const maxMs = budget * 3;
    const frames = st.recent(DEBUG_PANEL.graphFrames);
    const bw = INNER / DEBUG_PANEL.graphFrames;
    const offset = DEBUG_PANEL.graphFrames - frames.length;
    frames.forEach((ms, i) => {
      const h = Math.max(1, Math.min(1, ms / maxMs) * (GRAPH_H - 4));
      const color = ms <= budget * 1.25 ? DEBUG_PANEL.colors.good : ms <= budget * 2.25 ? DEBUG_PANEL.colors.warn : DEBUG_PANEL.colors.bad;
      g.rect(PAD + (offset + i) * bw, y0 + GRAPH_H - 2 - h, Math.max(1, bw - 0.6), h).fill({ color, alpha: 0.85 });
    });
    const by = y0 + GRAPH_H - 2 - (budget / maxMs) * (GRAPH_H - 4);
    g.moveTo(PAD, by).lineTo(PAD + INNER, by).stroke({ color: C.white, width: 1, alpha: 0.45 });
  }

  private drawBars(s: SimulationSnapshot, info: DebugFrameInfo): void {
    const g = this.bars;
    g.clear();
    const bar = (key: string, value: number, color: number, mark?: number): void => {
      const slot = this.barSlots.get(key);
      if (!slot) return;
      g.roundRect(slot.x, slot.y, slot.w, BAR_H, 3).fill({ color: C.deepSlate });
      const v = Math.max(0, Math.min(1, value));
      if (v > 0.002) g.roundRect(slot.x, slot.y, Math.max(3, slot.w * v), BAR_H, 3).fill({ color });
      if (mark !== undefined) g.rect(slot.x + slot.w * mark - 1, slot.y - 2, 2, BAR_H + 4).fill({ color: DEBUG_PANEL.colors.bad });
    };
    const rpmMax = ENGINE.redlineRpm * 1.05;
    bar('rpm', s.rpm / rpmMax, s.rpm >= ENGINE.redlineRpm * 0.92 ? DEBUG_PANEL.colors.bad : C.blue, ENGINE.redlineRpm / rpmMax);
    bar('throttle', info.throttle, DEBUG_PANEL.colors.good);
    bar('brake', info.brake, DEBUG_PANEL.colors.bad);
    bar('clutch', s.clutch, C.amber);
  }
}
