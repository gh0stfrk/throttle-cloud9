import { Container, Graphics, Text } from 'pixi.js';
import { CONTROLS_HINT, DISPLAY } from '../config';
import type { InputDevice } from '../platform/gamepad-actions';
import type { RideMode } from '../sim/input';
import type { SimulationSnapshot, StartLightsState } from '../sim/sim';
import {
  getControlHints,
  getModeBadge,
  getStartPrompt,
  shouldShowControlsHint,
  showsControlInfo,
  stepControlsHintAlpha,
} from './controls-hint';

const KEY_HEIGHT = 46;
const KEY_PAD_X = 14;
const KEY_GAP = 8;
const LABEL_GAP = 12;
const GROUP_GAP = 46;
const PROMPT_GAP = 30;
const MODE_GAP = 22;
const MODE_TAG_HEIGHT = 46;
const MODE_TAG_PAD_X = 18;
/** Lights stage: the lights row moves up into the controls' place and grows by this much. */
const LIGHTS_STAGE_SCALE = 1.3;
/** How fast the mode tag and controls clear away when the lights start (seconds). */
const INFO_FADE_SECONDS = 0.45;

/**
 * Start-line overlay under the track title, in two stages so it reads one thing at a time:
 *  1. READY: one column - mode tag, one row of controls (for the last-used device) and
 *     "PRESS [A] WHEN READY" beside three unlit lights.
 *  2. Lights: the mode tag and controls fade away and the lights row moves up into their
 *     place, bigger, until GO!.
 * Drawn above the world so the bike never hides it; laid out in 1920x1080 reference pixels.
 */
export class ControlsHintLayer extends Container {
  private readonly content = new Container();
  /** Mode tag + controls row: shown for the READY stage only. */
  private readonly info = new Container();
  private readonly prompt = new Container();
  private infoFade = 1;
  private promptWidth = 0;
  private device: InputDevice = 'keyboard';
  private builtKey = '';
  private fade = 0;
  private enabled = true;
  private textResolution = 0;
  private pulseTime = 0;
  private promptPulses = true;

  constructor() {
    super();
    this.content.addChild(this.info, this.prompt);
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

    // Rebuild when the device, mode or start lights change. This also runs during the fade-out
    // after green, so the lights turn green and GO! shows while the hints fade away.
    const lights = snapshot.startLights;
    const key = `${this.device}|${snapshot.mode}|${lights.phase}|${lights.lit}|${lights.falseStart}`;
    if (key !== this.builtKey) {
      this.builtKey = key;
      this.rebuild(snapshot.mode, lights);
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

    // Stage 1 -> 2: the info clears away and the lights take its place.
    const wantInfo = showsControlInfo(lights.phase);
    const step = Math.max(0, dtSeconds) / INFO_FADE_SECONDS;
    this.infoFade = wantInfo ? Math.min(1, this.infoFade + step) : Math.max(0, this.infoFade - step);
    const info = this.infoFade * this.infoFade * (3 - 2 * this.infoFade);
    this.info.alpha = info;
    this.info.visible = info > 0.001;
    const readyY = KEY_HEIGHT + PROMPT_GAP;
    const promptScale = LIGHTS_STAGE_SCALE + (1 - LIGHTS_STAGE_SCALE) * info;
    this.prompt.scale.set(promptScale);
    this.prompt.position.set((-this.promptWidth / 2) * promptScale, readyY * info - (KEY_HEIGHT / 2) * promptScale);

    // Gentle pulse on the waiting prompt; GO! and FALSE START stay solid.
    this.pulseTime += Math.max(0, dtSeconds);
    this.prompt.alpha = this.promptPulses ? 0.7 + 0.3 * (0.5 + 0.5 * Math.sin(this.pulseTime * 4)) : 1;

    const wanted = Math.max(1, Math.ceil(scale * rendererResolution * 4) / 4);
    if (wanted !== this.textResolution) {
      this.textResolution = wanted;
      this.applyResolution(this.content, wanted);
    }
  }

  private rebuild(mode: RideMode, lights: StartLightsState): void {
    for (const child of this.info.removeChildren()) child.destroy({ children: true });
    for (const child of this.prompt.removeChildren()) child.destroy({ children: true });

    // Mode tag on top, just under the track title: [AUTO] or [MANUAL] plus what that
    // means, in the bike's colour.
    const badge = getModeBadge(mode);
    const modeRow = new Container();
    const title = new Text({
      text: badge.title,
      anchor: 0.5,
      style: {
        fill: DISPLAY.palette.nightNavy,
        fontFamily: DISPLAY.fonts.display,
        fontSize: CONTROLS_HINT.modeTitleFontSize,
        fontWeight: '700',
        fontStyle: 'italic',
        letterSpacing: 3,
        padding: 6,
      },
    });
    const tagW = title.width + MODE_TAG_PAD_X * 2;
    const tag = new Graphics()
      // Soft outer glow, then the solid pill.
      .roundRect(-4, -4, tagW + 8, MODE_TAG_HEIGHT + 8, 12)
      .fill({ color: badge.color, alpha: 0.22 })
      .roundRect(0, 0, tagW, MODE_TAG_HEIGHT, 9)
      .fill({ color: badge.color });
    title.position.set(tagW / 2, MODE_TAG_HEIGHT / 2);
    const detail = this.makeLabel(badge.detail, CONTROLS_HINT.modeDetailFontSize, badge.color);
    detail.position.set(tagW + LABEL_GAP + 4, MODE_TAG_HEIGHT / 2);
    modeRow.addChild(tag, title, detail);
    const modeWidth = tagW + LABEL_GAP + 4 + detail.width;
    modeRow.position.set(-modeWidth / 2, -KEY_HEIGHT * 0.5 - MODE_GAP - MODE_TAG_HEIGHT);
    this.info.addChild(modeRow);

    // Row of [key][key] LABEL groups, centred on x = 0.
    const row = new Container();
    let x = 0;
    for (const hint of getControlHints(this.device, mode)) {
      for (const name of hint.keys) {
        // Manual-only controls (shift, clutch) are outlined in Manual's red.
        const cap = this.makeKeycap(name, hint.manualOnly ? badge.color : DISPLAY.palette.blue);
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
    this.info.addChild(row);

    // Start lights + what to do, e.g. (o)(o)(o) WAIT FOR GREEN, THEN [W]  ->  (G)(G)(G) GO!
    const p = getStartPrompt(this.device, mode, lights);
    const toneColor = p.tone === 'go'
      ? CONTROLS_HINT.lightGreen
      : p.tone === 'falseStart'
        ? CONTROLS_HINT.lightRed
        : DISPLAY.palette.amber;
    this.promptPulses = p.tone === 'wait' || p.tone === 'idle' || p.tone === 'ready';
    let px = 0;
    if (lights.phase !== 'off') {
      const r = CONTROLS_HINT.lightRadius;
      for (let i = 0; i < lights.total; i += 1) {
        // READY stage shows the lights unlit, so players see what is coming.
        const on = lights.phase === 'green' || (lights.phase === 'red' && i < lights.lit);
        const color = lights.phase === 'green' ? CONTROLS_HINT.lightGreen : on ? CONTROLS_HINT.lightRed : CONTROLS_HINT.lightOff;
        const lamp = new Graphics();
        if (on) lamp.circle(r, KEY_HEIGHT / 2, r * 1.55).fill({ color, alpha: 0.22 });
        lamp
          .circle(r, KEY_HEIGHT / 2, r)
          .fill({ color, alpha: on ? 1 : 0.85 })
          .stroke({ color: on ? 0xffffff : DISPLAY.palette.midNavy, width: 2, alpha: on ? 0.55 : 0.9 });
        lamp.position.set(px, 0);
        this.prompt.addChild(lamp);
        px += r * 2 + CONTROLS_HINT.lightGap;
      }
      px += LABEL_GAP;
    }
    const fontSize = p.tone === 'go' ? CONTROLS_HINT.promptFontSize * 1.5 : CONTROLS_HINT.promptFontSize;
    const before = this.makeLabel(p.before, fontSize, toneColor);
    before.position.set(px, KEY_HEIGHT * 0.5);
    px += before.width;
    this.prompt.addChild(before);
    if (p.key) {
      px += LABEL_GAP;
      const cap = this.makeKeycap(p.key, toneColor);
      cap.position.set(px, 0);
      px += cap.width;
      this.prompt.addChild(cap);
    }
    if (p.after) {
      px += LABEL_GAP;
      const after = this.makeLabel(p.after, fontSize, toneColor);
      after.position.set(px, KEY_HEIGHT * 0.5);
      px += after.width;
      this.prompt.addChild(after);
    }
    // Positioned (and moved between stages) in update().
    this.promptWidth = px;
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
