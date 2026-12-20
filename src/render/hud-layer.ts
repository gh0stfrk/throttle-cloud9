import { Container, Graphics, Text } from 'pixi.js';
import { DISPLAY, ENGINE, GAME_NAME } from '../config';
import { TRACKS, type TrackDefinition } from '../sim/course';
import type { SimulationEvent, SimulationSnapshot } from '../sim/sim';
import { easeOutBack, type FeedbackFrameState } from './feedback';

const SPEED_LINE_COUNT = 14;
const KEYBOARD_CONTROLS_HINT =
  'W/↑ THROTTLE   S/↓ BRAKE   A/D LEAN   Q/E SHIFT   SPACE CLUTCH   F/B BOOST   R RESTART   M MODE   T TRACKS   L BOARD';
const GAMEPAD_CONTROLS_HINT =
  'RT THROTTLE   LT BRAKE   L-STICK LEAN   LB/RB SHIFT   A CLUTCH   B BOOST   X RESTART   Y MODE   START TRACKS   VIEW BOARD';

interface StickerPopup {
  container: Container;
  age: number;
  lifetime: number;
  targetRotation: number;
}

interface SpeedLineNode {
  graphics: Graphics;
  yFraction: number;
  speed: number;
  xOffset: number;
}

export class HudLayer extends Container {
  private track: TrackDefinition;
  private readonly speedLinesContainer = new Container();
  private readonly speedLines: SpeedLineNode[] = [];
  private readonly flashOverlay = new Graphics();

  private readonly topLeftPanel = new Graphics();
  private readonly titleText: Text;
  private readonly modeBadge = new Graphics();
  private readonly modeText: Text;

  private readonly progressPanel = new Graphics();
  private readonly progressDot = new Graphics();
  private readonly trackLabelText: Text;
  private readonly scoreText: Text;
  private readonly timerText: Text;

  private readonly telemetryPanel = new Graphics();
  private readonly speedValueText: Text;
  private readonly speedUnitText: Text;
  private readonly gearValueText: Text;
  private readonly rpmBarBg = new Graphics();
  private readonly rpmBarFill = new Graphics();
  private readonly rpmLabelText: Text;

  private readonly controlsBar = new Graphics();
  private readonly controlsText: Text;

  private readonly debugPanel = new Graphics();
  private readonly debugText: Text;

  private readonly popupsContainer = new Container();
  private readonly popups: StickerPopup[] = [];

  private lastWidth = 0;
  private lastHeight = 0;
  private lastGear = 1;
  private gearPopElapsed = 0;
  private elapsedSeconds = 0;
  private gamepadConnected = false;

  constructor(track: TrackDefinition = TRACKS[0]) {
    super();
    this.track = track;

    this.titleText = new Text({
      text: GAME_NAME.toUpperCase(),
      style: {
        fill: DISPLAY.palette.white,
        fontFamily: 'Impact, "Arial Black", sans-serif',
        fontSize: 34,
        letterSpacing: 3,
      },
    });

    this.modeText = new Text({
      text: 'ROOKIE',
      style: {
        fill: DISPLAY.palette.nightNavy,
        fontFamily: '"Courier New", monospace',
        fontSize: 15,
        fontWeight: 'bold',
        letterSpacing: 2,
      },
    });

    this.trackLabelText = new Text({
      text: `${track.name} · ${track.difficulty}`,
      style: {
        fill: DISPLAY.palette.mutedText,
        fontFamily: '"Courier New", monospace',
        fontSize: 12,
        fontWeight: 'bold',
        letterSpacing: 1.5,
      },
    });
    this.trackLabelText.anchor.set(0.5, 0);

    this.scoreText = new Text({
      text: '0 PTS',
      style: {
        fill: DISPLAY.palette.amber,
        fontFamily: 'Impact, "Arial Black", sans-serif',
        fontSize: 28,
        letterSpacing: 1.5,
      },
    });
    this.scoreText.anchor.set(0, 0);

    this.timerText = new Text({
      text: '00.00s',
      style: {
        fill: DISPLAY.palette.white,
        fontFamily: '"Courier New", monospace',
        fontSize: 24,
        fontWeight: 'bold',
      },
    });
    this.timerText.anchor.set(1, 0);

    this.speedValueText = new Text({
      text: '0',
      style: {
        fill: DISPLAY.palette.white,
        fontFamily: '"Courier New", monospace',
        fontSize: 52,
        fontWeight: 'bold',
      },
    });
    this.speedValueText.anchor.set(1, 0);

    this.speedUnitText = new Text({
      text: 'KM/H',
      style: {
        fill: DISPLAY.palette.blue,
        fontFamily: '"Courier New", monospace',
        fontSize: 16,
        fontWeight: 'bold',
        letterSpacing: 2,
      },
    });

    this.gearValueText = new Text({
      text: 'G1',
      style: {
        fill: DISPLAY.palette.amber,
        fontFamily: 'Impact, "Arial Black", sans-serif',
        fontSize: 42,
        letterSpacing: 1,
      },
    });
    this.gearValueText.anchor.set(0.5, 0);

    this.rpmLabelText = new Text({
      text: '1300 RPM',
      style: {
        fill: DISPLAY.palette.mutedText,
        fontFamily: '"Courier New", monospace',
        fontSize: 14,
        fontWeight: 'bold',
      },
    });

    this.controlsText = new Text({
      text: KEYBOARD_CONTROLS_HINT,
      style: {
        fill: DISPLAY.palette.white,
        fontFamily: '"Courier New", monospace',
        fontSize: 13,
        letterSpacing: 1,
      },
    });

    this.debugText = new Text({
      text: '',
      style: {
        fill: DISPLAY.palette.white,
        fontFamily: '"Courier New", monospace',
        fontSize: 14,
      },
    });

    this.initSpeedLines();
    this.progressDot.circle(0, 0, 5).fill(DISPLAY.palette.amber).stroke({ color: DISPLAY.palette.white, width: 2 });

    this.addChild(
      this.speedLinesContainer,
      this.flashOverlay,
      this.topLeftPanel,
      this.titleText,
      this.modeBadge,
      this.modeText,
      this.progressPanel,
      this.progressDot,
      this.trackLabelText,
      this.scoreText,
      this.timerText,
      this.telemetryPanel,
      this.rpmBarBg,
      this.rpmBarFill,
      this.speedValueText,
      this.speedUnitText,
      this.gearValueText,
      this.rpmLabelText,
      this.controlsBar,
      this.controlsText,
      this.debugPanel,
      this.debugText,
      this.popupsContainer,
    );

    this.debugPanel.visible = false;
    this.debugText.visible = false;
  }

  setTrack(track: TrackDefinition): void {
    this.track = track;
    this.trackLabelText.text = `${track.name} · ${track.difficulty}`;
    if (this.lastWidth > 0 && this.lastHeight > 0) {
      this.layout(this.lastWidth, this.lastHeight);
    }
  }

  setGamepadConnected(connected: boolean): void {
    if (this.gamepadConnected === connected) return;
    this.gamepadConnected = connected;
    this.controlsText.text = connected ? GAMEPAD_CONTROLS_HINT : KEYBOARD_CONTROLS_HINT;
  }

  triggerEvents(events: readonly SimulationEvent[], width: number, height: number): void {
    for (const event of events) {
      if (event === 'cleanLanding') {
        this.spawnSticker('+250 CLEAN LANDING!', DISPLAY.palette.amber, width * 0.5, height * 0.24, -0.07);
      } else if (event === 'wheelie') {
        this.spawnSticker('+150 WHEELIE!', DISPLAY.palette.blue, width * 0.5, height * 0.24, 0.06);
      } else if (event === 'checkpoint') {
        this.spawnSticker('+100 CHECKPOINT!', DISPLAY.palette.blue, width * 0.5, height * 0.22, -0.03);
      } else if (event === 'finish') {
        this.spawnSticker('FINISH!', DISPLAY.palette.amber, width * 0.5, height * 0.26, -0.04);
      } else if (event === 'timeout') {
        this.spawnSticker('TIME UP!', DISPLAY.palette.pink, width * 0.5, height * 0.26, 0.04);
      } else if (event === 'crash') {
        this.spawnSticker('CRASH!  RESPAWNING...', DISPLAY.palette.amber, width * 0.5, height * 0.26, -0.04);
      }
    }
  }

  update(
    snapshot: SimulationSnapshot,
    width: number,
    height: number,
    debugVisible: boolean,
    dtSeconds: number,
    feel?: FeedbackFrameState,
    reduceCameraMotion = false,
  ): void {
    this.elapsedSeconds += dtSeconds;

    if (width !== this.lastWidth || height !== this.lastHeight) {
      this.lastWidth = width;
      this.lastHeight = height;
      this.layout(width, height);
    }

    // Impact flash overlay (WCAG-limited by FeedbackController)
    this.flashOverlay.clear();
    if (feel && feel.flashAlpha > 0.004) {
      this.flashOverlay.rect(0, 0, width, height).fill({ color: feel.flashColor, alpha: feel.flashAlpha });
    }

    // Screen-edge high-speed streaks (hidden when reduced motion is enabled)
    this.updateSpeedLines(snapshot.speed, width, height, dtSeconds, reduceCameraMotion);

    // Course progress indicator dot + live score & timer
    const span = Math.max(1, this.track.finishX - this.track.startX);
    const progress = Math.max(0, Math.min(1, (snapshot.position.x - this.track.startX) / span));
    const barW = Math.min(360, Math.max(220, width - 580));
    const barX = width * 0.5 - barW * 0.5;
    this.progressDot.position.set(barX + 14 + progress * (barW - 28), 86);
    const dotPulse = 1 + 0.14 * Math.sin(this.elapsedSeconds * 7);
    this.progressDot.scale.set(dotPulse, dotPulse);

    this.scoreText.text = `${snapshot.score.toLocaleString()} PTS`;
    const displayTime = snapshot.runStatus === 'finished' ? snapshot.finishTimeSeconds : snapshot.runTimeSeconds;
    this.timerText.text = `${displayTime.toFixed(2)}s`;
    const timeRemaining = this.track.maxRunSeconds - displayTime;
    this.timerText.style.fill = timeRemaining <= 10 && snapshot.runStatus === 'racing'
      ? DISPLAY.palette.pink
      : DISPLAY.palette.white;

    // Mode pill
    const isPro = snapshot.mode === 'pro';
    this.modeText.text = isPro ? 'PRO · MANUAL' : 'ROOKIE · AUTO';
    this.modeBadge.clear();
    this.modeBadge
      .roundRect(28, 66, isPro ? 148 : 158, 26, 6)
      .fill(isPro ? DISPLAY.palette.amber : DISPLAY.palette.blue);

    // Speed, animated gear pop & redline-pulsing RPM bar
    const kmh = Math.round(snapshot.speed * 3.6);
    this.speedValueText.text = `${kmh}`;
    if (snapshot.gear !== this.lastGear) {
      this.lastGear = snapshot.gear;
      this.gearPopElapsed = 0.0001;
    }
    this.gearValueText.text = `G${snapshot.gear}`;
    if (this.gearPopElapsed > 0) {
      this.gearPopElapsed += dtSeconds;
      const popDuration = 0.22;
      if (this.gearPopElapsed >= popDuration) {
        this.gearPopElapsed = 0;
        this.gearValueText.scale.set(1, 1);
      } else {
        const eased = easeOutBack(this.gearPopElapsed / popDuration);
        const s = 1.42 + (1 - 1.42) * eased;
        this.gearValueText.scale.set(s, s);
      }
    }

    this.rpmLabelText.text = snapshot.stalled ? 'STALLED · HOLD CLUTCH' : `${Math.round(snapshot.rpm)} RPM`;
    this.rpmLabelText.style.fill = snapshot.stalled ? DISPLAY.palette.amber : DISPLAY.palette.mutedText;

    const rpmRatio = Math.max(0, Math.min(1, snapshot.rpm / ENGINE.limiterCutRpm));
    const rpmBarW = 248;
    const rpmBarX = width - 284;
    const rpmBarY = 92;
    const nearRedline = snapshot.rpm >= ENGINE.redlineRpm - 800;
    const barColor = nearRedline ? DISPLAY.palette.amber : DISPLAY.palette.blue;

    this.rpmBarFill.clear();
    if (rpmRatio > 0.01) {
      const pulseAlpha = nearRedline ? 0.78 + 0.22 * Math.sin(this.elapsedSeconds * 24) : 1;
      this.rpmBarFill
        .roundRect(rpmBarX, rpmBarY, rpmBarW * rpmRatio, 12, 4)
        .fill({ color: barColor, alpha: pulseAlpha });
    }

    // Debug panel
    this.debugPanel.visible = debugVisible;
    this.debugText.visible = debugVisible;
    if (debugVisible) {
      this.debugText.text = [
        'DEBUG [F1]',
        `Speed   ${(snapshot.speed * 3.6).toFixed(1)} km/h`,
        `RPM     ${snapshot.rpm.toFixed(0)}`,
        `Gear    ${snapshot.gear}`,
        `Clutch  ${(snapshot.clutch * 100).toFixed(0)}%`,
        `Lean    ${snapshot.lean.toFixed(2)} rad`,
        `Ground  R:${snapshot.rearWheelGrounded ? 'yes' : 'no'}  F:${snapshot.frontWheelGrounded ? 'yes' : 'no'}`,
      ].join('\n');
    }

    // Animate tilted sticker pop-ups
    for (let i = this.popups.length - 1; i >= 0; i -= 1) {
      const p = this.popups[i];
      p.age += dtSeconds;
      const t = p.age / p.lifetime;
      if (t >= 1) {
        this.popupsContainer.removeChild(p.container);
        p.container.destroy({ children: true });
        this.popups.splice(i, 1);
        continue;
      }
      // Snappy overshoot pop-in, then gentle rise & fade-out
      const popScale = t < 0.16 ? easeOutBack(t / 0.16) : 1;
      p.container.scale.set(popScale);
      p.container.rotation = p.targetRotation;
      p.container.y -= dtSeconds * 22;
      p.container.alpha = t > 0.7 ? (1 - t) / 0.3 : 1;
    }
  }

  private layout(width: number, height: number): void {
    // Top-left title panel
    this.topLeftPanel.clear();
    this.topLeftPanel
      .roundRect(18, 16, 200, 86, 10)
      .fill({ color: DISPLAY.palette.nightNavy, alpha: 0.72 })
      .stroke({ color: DISPLAY.palette.blue, width: 2, alpha: 0.65 });
    this.titleText.position.set(28, 22);
    this.modeText.position.set(38, 70);

    // Top-center score, timer & course progress profile
    const progW = Math.min(360, Math.max(220, width - 580));
    const progX = width * 0.5 - progW * 0.5;
    this.progressPanel.clear();
    this.progressPanel
      .roundRect(progX, 16, progW, 86, 10)
      .fill({ color: DISPLAY.palette.nightNavy, alpha: 0.76 })
      .stroke({ color: DISPLAY.palette.blue, width: 1.8, alpha: 0.65 });

    this.scoreText.position.set(progX + 14, 22);
    this.timerText.position.set(progX + progW - 14, 25);
    this.trackLabelText.position.set(width * 0.5, 55);

    const innerW = progW - 28;
    const baseLineY = 89;
    const span = Math.max(1, this.track.finishX - this.track.startX);
    this.progressPanel.moveTo(progX + 14, baseLineY);
    for (const pt of this.track.points) {
      if (pt.x < this.track.startX || pt.x > this.track.finishX) continue;
      const t = (pt.x - this.track.startX) / span;
      const px = progX + 14 + t * innerW;
      const py = baseLineY - Math.min(18, pt.y * 1.15);
      this.progressPanel.lineTo(px, py);
    }
    this.progressPanel.stroke({ color: DISPLAY.palette.blue, width: 2, alpha: 0.85 });

    // Top-right telemetry cluster
    const panelW = 286;
    const panelX = width - panelW - 18;
    this.telemetryPanel.clear();
    this.telemetryPanel
      .roundRect(panelX, 16, panelW, 118, 10)
      .fill({ color: DISPLAY.palette.nightNavy, alpha: 0.78 })
      .stroke({ color: DISPLAY.palette.blue, width: 2, alpha: 0.75 });

    this.gearValueText.position.set(panelX + 46, 28);
    this.speedValueText.position.set(width - 96, 22);
    this.speedUnitText.position.set(width - 88, 52);

    this.rpmBarBg.clear();
    this.rpmBarBg.roundRect(width - 284, 92, 248, 12, 4).fill(DISPLAY.palette.midNavy);
    // Redline marker tick
    const redlineX = width - 284 + 248 * (ENGINE.redlineRpm / ENGINE.limiterCutRpm);
    this.rpmBarBg.rect(redlineX, 89, 3, 18).fill(DISPLAY.palette.amber);
    this.rpmLabelText.position.set(width - 284, 109);

    // Bottom controls bar
    this.controlsBar.clear();
    this.controlsBar.rect(0, height - 40, width, 40).fill({ color: DISPLAY.palette.nightNavy, alpha: 0.76 });
    this.controlsBar.rect(0, height - 40, width, 2).fill({ color: DISPLAY.palette.blue, alpha: 0.45 });
    this.controlsText.position.set(24, height - 27);

    // Debug panel below telemetry
    this.debugPanel.clear();
    this.debugPanel
      .roundRect(width - 252, 146, 234, 148, 8)
      .fill({ color: DISPLAY.palette.nightNavy, alpha: 0.85 })
      .stroke({ color: DISPLAY.palette.mutedText, width: 1.5, alpha: 0.6 });
    this.debugText.position.set(width - 238, 156);
  }

  private initSpeedLines(): void {
    for (let i = 0; i < SPEED_LINE_COUNT; i += 1) {
      const len = 70 + (i % 4) * 38;
      const isTopBand = i % 2 === 0;
      const yFraction = isTopBand
        ? 0.12 + ((i * 19) % 24) * 0.01
        : 0.68 + ((i * 23) % 22) * 0.01;
      const g = new Graphics()
        .roundRect(0, -1, len, 2, 1)
        .fill(i % 3 === 0 ? DISPLAY.palette.white : DISPLAY.palette.blue);
      g.blendMode = 'add';
      g.alpha = 0;
      this.speedLinesContainer.addChild(g);
      this.speedLines.push({
        graphics: g,
        yFraction,
        speed: 900 + (i % 5) * 260,
        xOffset: (i / SPEED_LINE_COUNT),
      });
    }
  }

  private updateSpeedLines(
    speedMetersPerSecond: number,
    width: number,
    height: number,
    dtSeconds: number,
    reduceCameraMotion: boolean,
  ): void {
    const intensity = reduceCameraMotion
      ? 0
      : Math.max(0, Math.min(1, (speedMetersPerSecond - 20) / 18));
    this.speedLinesContainer.visible = intensity > 0.01;
    if (intensity <= 0.01) return;

    for (const line of this.speedLines) {
      line.xOffset -= (line.speed * (0.6 + intensity * 0.8) * dtSeconds) / Math.max(600, width);
      if (line.xOffset < -0.2) line.xOffset += 1.3;
      line.graphics.position.set(line.xOffset * width, line.yFraction * height);
      line.graphics.alpha = intensity * 0.34;
    }
  }

  private spawnSticker(label: string, accent: number, x: number, y: number, rotation: number): void {
    const container = new Container();
    container.position.set(x, y);

    const text = new Text({
      text: label,
      style: {
        fill: DISPLAY.palette.nightNavy,
        fontFamily: 'Impact, "Arial Black", sans-serif',
        fontSize: 32,
        letterSpacing: 2,
      },
    });
    text.anchor.set(0.5);

    const padX = 24;
    const padY = 12;
    const bg = new Graphics()
      .roundRect(-(text.width / 2 + padX), -(text.height / 2 + padY), text.width + padX * 2, text.height + padY * 2, 10)
      .fill(accent)
      .stroke({ color: DISPLAY.palette.white, width: 4 });

    container.addChild(bg, text);
    this.popupsContainer.addChild(container);
    this.popups.push({
      container,
      age: 0,
      lifetime: 1.15,
      targetRotation: rotation,
    });
  }
}
