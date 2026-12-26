import { Container, Graphics, Text } from 'pixi.js';
import { DISPLAY } from '../config';
import type { InputDevice } from '../platform/gamepad-actions';
import type { RideMode } from '../sim/input';

/** Size in 1920x1080 reference pixels; scaled with the HUD. */
const BAR_WIDTH = 210;
const BAR_HEIGHT = 12;
const SKEW = 8;

/** Key or button that fires boost, for hints. */
export function boostKeyName(device: InputDevice): string {
  return device === 'gamepad' ? 'B' : 'SHIFT';
}

/** What the small text after BOOST says: which button fires it once it is full. Same in both modes. */
export function boostMeterHint(_mode: RideMode, device: InputDevice, ready: boolean, active: boolean): string {
  if (active) return 'BOOSTING';
  if (!ready) return 'CHARGING';
  return `PRESS ${boostKeyName(device)}`;
}

/**
 * Amber boost bar beside the rev gauge (amber = boost in docs/DESIGN.md). Refills over time
 * and from stunts; pulses when boost is ready to fire and glows while it burns. Visual only.
 */
export class BoostMeter extends Container {
  private readonly bar = new Graphics();
  private readonly titleText: Text;
  private readonly hint: Text;
  private scaleRef = 1;
  private shownFill = 0;
  private time = 0;

  constructor() {
    super();
    const style = {
      fontFamily: DISPLAY.fonts.display,
      fontWeight: '700' as const,
      fontStyle: 'italic' as const,
      letterSpacing: 2,
      fill: DISPLAY.palette.amber,
      fontSize: 15,
      padding: 4,
    };
    this.titleText = new Text({ text: 'BOOST', style, anchor: { x: 0, y: 1 } });
    this.hint = new Text({ text: '', style: { ...style, fill: DISPLAY.palette.white }, anchor: { x: 1, y: 1 } });
    this.addChild(this.bar, this.titleText, this.hint);
  }

  /** Bottom-right corner of the bar sits at (right, bottom). */
  layout(right: number, bottom: number, scale: number): void {
    this.scaleRef = scale;
    this.position.set(Math.round(right - BAR_WIDTH * scale), Math.round(bottom - BAR_HEIGHT * scale));
    const fontSize = Math.max(8, Math.round(15 * scale));
    this.titleText.style.fontSize = fontSize;
    this.hint.style.fontSize = fontSize;
    this.titleText.position.set(SKEW * scale, -4 * scale);
    this.hint.position.set(BAR_WIDTH * scale, -4 * scale);
  }

  update(fill: number, ready: boolean, active: boolean, mode: RideMode, device: InputDevice, dtSeconds: number): void {
    this.time += Math.max(0, dtSeconds);
    // Ease the bar so gains slide in; drop at once when boost fires.
    const target = Math.max(0, Math.min(1, fill));
    this.shownFill = target < this.shownFill - 0.05
      ? target
      : this.shownFill + (target - this.shownFill) * (1 - Math.exp(-10 * dtSeconds));
    const s = this.scaleRef;
    const w = BAR_WIDTH * s;
    const h = BAR_HEIGHT * s;
    const k = SKEW * s;
    const pulse = 0.5 + 0.5 * Math.sin(this.time * 8);
    const glow = active ? 0.55 : ready ? 0.25 + 0.3 * pulse : 0;

    this.bar.clear();
    if (glow > 0) {
      this.bar
        .poly([k - 4 * s, -4 * s, w + 4 * s, -4 * s, w - k + 4 * s, h + 4 * s, -4 * s, h + 4 * s])
        .fill({ color: DISPLAY.palette.amber, alpha: glow * 0.4 });
    }
    // Skewed track like the HUD's other bars, then the amber fill.
    this.bar.poly([k, 0, w, 0, w - k, h, 0, h]).fill({ color: DISPLAY.palette.nightNavy, alpha: 0.75 })
      .stroke({ color: DISPLAY.palette.amber, width: Math.max(1, 1.5 * s), alpha: 0.6 });
    const shown = active ? 1 : this.shownFill;
    if (shown > 0.002) {
      const fw = Math.max(k + 1, (w - k) * shown + k);
      this.bar.poly([k, 0, fw, 0, fw - k, h, 0, h]).fill({
        color: active ? DISPLAY.palette.white : DISPLAY.palette.amber,
        alpha: active ? 0.75 + 0.25 * pulse : 0.95,
      });
    }
    this.hint.text = boostMeterHint(mode, device, ready, active);
    this.hint.alpha = ready && !active ? 0.6 + 0.4 * pulse : 0.85;
  }
}
