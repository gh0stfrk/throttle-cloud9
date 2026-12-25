import { Container, Graphics, Text } from 'pixi.js';
import { CONTROLS_HINT, DISPLAY } from '../config';
import type { InputDevice } from '../platform/gamepad-actions';
import type { RideMode } from '../sim/input';
import type { SimulationSnapshot } from '../sim/sim';
import {
  getControlHints,
  getStartPrompt,
  shouldShowControlsHint,
  stepControlsHintAlpha,
} from './controls-hint';
import { isOnStartLine } from './track-title';

const KEY_HEIGHT = 46;
const KEY_PAD_X = 14;
const KEY_GAP = 8;
const LABEL_GAP = 12;
const GROUP_GAP = 46;
const PROMPT_GAP = 30;

/**
 * Riding controls shown under the track title at the start of each run, matched to the
 * player's last-used input (keyboard or controller) and ride mode. Drawn above the world
 * so the bike never hides it; laid out in 1920x1080 reference pixels and scaled.
 */
export class ControlsHintLayer extends Container {
  private readonly content = new Container();
  private readonly prompt = new Container();
  private device: InputDevice = 'keyboard';
  private builtKey = '';
  private fade = 0;
  private enabled = true;
  private textResolution = 0;
  private pulseTime = 0;

  constructor() {
    super();
    this.addChild(this.content);
    this.alpha = 0;
    this.visible = false;
  }

  setInputDevice(device: InputDevice): void {
    this.device = device;
  }

  /** Hidden in attract mode along with the rest of the HUD. */
  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (!enabled) {
      this.fade = 0;
      this.visible = false;
    }
  }

  update(
    snapshot: SimulationSnapshot,
    width: number,
    height: number,
    dtSeconds: number,
    rendererResolution: number,
  ): void {
    const show = this.enabled && shouldShowControlsHint(snapshot);
    this.fade = stepControlsHintAlpha(this.fade, show, dtSeconds);
    this.visible = this.fade > 0;
    if (!this.visible) return;

    // Only rebuild while shown; during the fade-out keep the last layout so nothing jumps.
    const staged = isOnStartLine(snapshot);
    const key = `${this.device}|${snapshot.mode}|${staged}`;
    if (show && key !== this.builtKey) {
      this.builtKey = key;
      this.rebuild(snapshot.mode, staged);
      this.textResolution = 0;
    }

    const hud = DISPLAY.hud;
    const hudScale = Math.max(
      hud.minScale,
      Math.min(hud.maxScale, Math.min(width / hud.referenceWidth, height / hud.referenceHeight)),
    );
    const contentWidth = Math.max(1, this.content.width / Math.max(1e-6, this.content.scale.x));
    const scale = Math.min(hudScale, (width * CONTROLS_HINT.maxWidthFraction) / contentWidth);

    const eased = this.fade * this.fade * (3 - 2 * this.fade);
    this.alpha = eased;
    this.content.scale.set(scale);
    this.position.set(width * 0.5, height * CONTROLS_HINT.centerScreenY + (1 - eased) * 12 * scale);

    // Gentle pulse on the "PRESS ... TO GO" prompt while waiting on the line.
    this.pulseTime += Math.max(0, dtSeconds);
    this.prompt.alpha = 0.7 + 0.3 * (0.5 + 0.5 * Math.sin(this.pulseTime * 4));

    const wanted = Math.max(1, Math.ceil(scale * rendererResolution * 4) / 4);
    if (wanted !== this.textResolution) {
      this.textResolution = wanted;
      this.applyResolution(this.content, wanted);
    }
  }

  private rebuild(mode: RideMode, staged: boolean): void {
    for (const child of this.content.removeChildren()) {
      if (child !== this.prompt) child.destroy({ children: true });
    }
    for (const child of this.prompt.removeChildren()) child.destroy({ children: true });

    // Row of [key][key] LABEL groups, centred on x = 0.
    const row = new Container();
    let x = 0;
    for (const hint of getControlHints(this.device, mode)) {
      for (const name of hint.keys) {
        const cap = this.makeKeycap(name);
        cap.position.set(x, 0);
        row.addChild(cap);
        x += cap.width + KEY_GAP;
      }
      x += LABEL_GAP - KEY_GAP;
      const label = this.makeLabel(hint.label, CONTROLS_HINT.labelFontSize, DISPLAY.palette.white);
      label.position.set(x, KEY_HEIGHT * 0.5);
      row.addChild(label);
      x += label.width + GROUP_GAP;
    }
    row.position.set(-(x - GROUP_GAP) / 2, -KEY_HEIGHT * 0.5);
    this.content.addChild(row);

    if (staged) {
      const p = getStartPrompt(this.device);
      const before = this.makeLabel(p.before, CONTROLS_HINT.promptFontSize, DISPLAY.palette.amber);
      const cap = this.makeKeycap(p.key, DISPLAY.palette.amber);
      const after = this.makeLabel(p.after, CONTROLS_HINT.promptFontSize, DISPLAY.palette.amber);
      let px = 0;
      before.position.set(px, KEY_HEIGHT * 0.5);
      px += before.width + LABEL_GAP;
      cap.position.set(px, 0);
      px += cap.width + LABEL_GAP;
      after.position.set(px, KEY_HEIGHT * 0.5);
      px += after.width;
      this.prompt.addChild(before, cap, after);
      this.prompt.position.set(-px / 2, KEY_HEIGHT * 0.5 + PROMPT_GAP);
      this.content.addChild(this.prompt);
    }
  }

  private makeKeycap(name: string, color: number = DISPLAY.palette.blue): Container {
    const cap = new Container();
    const text = new Text({
      text: name,
      anchor: 0.5,
      style: {
        fill: DISPLAY.palette.white,
        fontFamily: DISPLAY.fonts.mono,
        fontSize: CONTROLS_HINT.keyFontSize,
        fontWeight: '700',
        padding: 4,
      },
    });
    // Controller face buttons (single letter) are round; triggers, bumpers and keys are keycaps.
    const faceButton = this.device === 'gamepad' && name.length === 1;
    const w = faceButton ? KEY_HEIGHT : Math.max(KEY_HEIGHT, text.width + KEY_PAD_X * 2);
    const bg = new Graphics();
    if (faceButton) {
      bg.circle(w / 2, KEY_HEIGHT / 2, KEY_HEIGHT / 2);
    } else {
      bg.roundRect(0, 0, w, KEY_HEIGHT, 9);
    }
    bg.fill({ color: DISPLAY.palette.nightNavy, alpha: 0.78 }).stroke({ color, width: 2.5, alpha: 0.95 });
    // Bottom edge so it reads as a physical key or button.
    if (!faceButton) {
      bg.roundRect(3, KEY_HEIGHT - 5, w - 6, 3, 1.5).fill({ color, alpha: 0.55 });
    }
    text.position.set(w / 2, KEY_HEIGHT / 2);
    cap.addChild(bg, text);
    return cap;
  }

  private makeLabel(value: string, fontSize: number, fill: number): Text {
    return new Text({
      text: value,
      anchor: { x: 0, y: 0.5 },
      style: {
        fill,
        fontFamily: DISPLAY.fonts.display,
        fontSize,
        fontWeight: '700',
        fontStyle: 'italic',
        letterSpacing: 2.4,
        padding: 8,
        dropShadow: {
          color: DISPLAY.palette.nightNavy,
          alpha: 0.95,
          blur: 6,
          distance: 0,
        },
      },
    });
  }

  private applyResolution(node: Container, resolution: number): void {
    for (const child of node.children) {
      if (child instanceof Text) {
        child.resolution = resolution;
      } else if (child instanceof Container) {
        this.applyResolution(child, resolution);
      }
    }
  }
}
