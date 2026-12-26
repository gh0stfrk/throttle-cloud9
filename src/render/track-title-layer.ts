import { Container, Graphics, Text } from 'pixi.js';
import { DISPLAY, TRACK_TITLE } from '../config';
import type { SimulationSnapshot } from '../sim/sim';
import { isOnStartLine, stepTrackTitleAlpha } from './track-title';

/**
 * Huge track name drawn behind the road and bike while the rider is staged on the
 * start line, so players remember which map they picked. Fades out on launch.
 * Everything is laid out in 1920x1080 reference pixels and the root is scaled.
 */
export class TrackTitleLayer extends Container {
  private readonly content = new Container();
  private readonly kickerText: Text;
  private readonly nameText: Text;
  private readonly accent = new Graphics();
  private fade = 0;
  private textResolution = 0;
  private enabled = true;

  constructor(trackName: string) {
    super();
    const s = TRACK_TITLE;

    this.kickerText = new Text({
      text: s.kicker,
      anchor: 0.5,
      style: {
        fill: DISPLAY.palette.blue,
        fontFamily: DISPLAY.fonts.mono,
        fontSize: s.kickerFontSize,
        fontWeight: '700',
        letterSpacing: s.kickerLetterSpacing,
        padding: 8,
      },
    });

    this.nameText = new Text({
      text: trackName,
      anchor: 0.5,
      style: {
        fill: DISPLAY.palette.white,
        fontFamily: DISPLAY.fonts.display,
        fontSize: s.nameFontSize,
        fontWeight: '700',
        fontStyle: 'italic',
        letterSpacing: s.nameLetterSpacing,
        padding: 24,
        stroke: { color: DISPLAY.palette.nightNavy, width: 6, join: 'round' },
        dropShadow: {
          color: DISPLAY.palette.blue,
          alpha: 0.45,
          blur: 28,
          distance: 0,
        },
      },
    });

    this.content.addChild(this.accent, this.kickerText, this.nameText);
    this.addChild(this.content);
    this.layoutContent();
    this.alpha = 0;
    this.visible = false;
  }

  setTrackName(name: string): void {
    this.nameText.text = name;
    this.layoutContent();
    // A new map was just picked: show it straight away, no fade-in delay.
    if (this.enabled) this.fade = 1;
  }

  /** Hidden in attract mode, where the attract screen shows the track itself. */
  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (!enabled) {
      this.fade = 0;
      this.visible = false;
    }
  }

  /** How much of the title is showing right now, 0..1. */
  get shownAmount(): number {
    return this.visible ? this.fade : 0;
  }

  update(
    snapshot: SimulationSnapshot,
    width: number,
    height: number,
    dtSeconds: number,
    rendererResolution: number,
  ): void {
    const show = this.enabled && isOnStartLine(snapshot);
    this.fade = stepTrackTitleAlpha(this.fade, show, dtSeconds);
    this.visible = this.fade > 0;
    if (!this.visible) return;

    const hud = DISPLAY.hud;
    const hudScale = Math.max(
      hud.minScale,
      Math.min(hud.maxScale, Math.min(width / hud.referenceWidth, height / hud.referenceHeight)),
    );
    const contentWidth = Math.max(1, this.nameText.width);
    const scale = Math.min(hudScale, (width * TRACK_TITLE.maxWidthFraction) / contentWidth);

    // Ease the alpha and add a slight settle so the title lands rather than pops.
    const eased = this.fade * this.fade * (3 - 2 * this.fade);
    this.alpha = eased * TRACK_TITLE.peakAlpha;
    this.content.scale.set(scale * (0.96 + 0.04 * eased));
    this.position.set(width * 0.5, height * TRACK_TITLE.centerScreenY);

    // Keep the text crisp when scaled up on big booth screens; quantised to avoid re-renders.
    const wanted = Math.max(1, Math.ceil(scale * rendererResolution * 4) / 4);
    if (wanted !== this.textResolution) {
      this.textResolution = wanted;
      this.nameText.resolution = wanted;
      this.kickerText.resolution = wanted;
    }
  }

  private layoutContent(): void {
    const nameHalfHeight = TRACK_TITLE.nameFontSize * 0.5;
    this.nameText.position.set(0, 0);
    this.kickerText.position.set(0, -nameHalfHeight - TRACK_TITLE.kickerFontSize * 0.6);

    // Skewed cyan bar under the name, matching the HUD's motorsport slant.
    const barWidth = Math.max(240, this.nameText.width * 0.55);
    const barHeight = 10;
    const skew = 14;
    const y = nameHalfHeight + 18;
    this.accent
      .clear()
      .poly([
        -barWidth / 2 + skew, y,
        barWidth / 2 + skew, y,
        barWidth / 2 - skew, y + barHeight,
        -barWidth / 2 - skew, y + barHeight,
      ])
      .fill({ color: DISPLAY.palette.blue, alpha: 0.9 });
  }
}
