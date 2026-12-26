import { Container, FillGradient, Graphics, Sprite, Text } from 'pixi.js';
import { BoostMeter, boostKeyName } from './boost-meter';
import type { GameAssets } from '../assets/registry';
import { DISPLAY, getModeLabel } from '../config';
import type { InputDevice } from '../platform/gamepad-actions';
import type { TrackDefinition } from '../sim/course';
import type { SimulationEvent, SimulationSnapshot } from '../sim/sim';
import { easeOutBack, type FeedbackFrameState } from './feedback';
import {
  buildTachSegments,
  computeHudLayout,
  computeTachDisplayState,
  type HudLayoutMetrics,
  type TachSegmentGeometry,
} from './hud-layout';

const SPEED_LINE_COUNT = 14;
const DEG_TO_RAD = Math.PI / 180;

interface CalloutBanner {
  container: Container;
  age: number;
  lifetime: number;
  startY: number;
}

interface SpeedLineNode {
  graphics: Graphics;
  yFraction: number;
  speed: number;
  xOffset: number;
}

export class HudLayer extends Container {
  private track: TrackDefinition;
  private layoutMetrics: HudLayoutMetrics = computeHudLayout(1280, 720);
  private tachSegments: TachSegmentGeometry[] = [];

  private readonly speedLinesContainer = new Container();
  private readonly speedLines: SpeedLineNode[] = [];
  private readonly flashOverlay = new Graphics();

  // Top-left: frameless score + mode/track micro-kicker
  private readonly scoreAccent = new Graphics();
  private readonly modeTrackText: Text;
  private readonly scoreValueText: Text;
  private readonly scoreUnitText: Text;

  // Top-center: bold sporty THROTTLE vector emblem + razor-thin course progress hairline
  private readonly brandLogoSprite: Sprite;
  private readonly progressTrack = new Graphics();
  private readonly progressFill = new Graphics();
  private readonly progressMarker = new Graphics();

  // Top-right: frameless broadcast timer
  private readonly timerKickerText: Text;
  private readonly timerValueText: Text;
  private readonly timerUnderline = new Graphics();

  // Bottom-right: MotoGP Telemetry Arc cluster
  private readonly tachContainer = new Container();
  private readonly tachBackdrop = new Graphics();
  private readonly tachBg = new Graphics();
  private readonly tachFill = new Graphics();
  private readonly shiftLightsBg = new Graphics();
  private readonly shiftLightsFill = new Graphics();
  private readonly speedValueText: Text;
  private readonly speedUnitText: Text;
  private readonly statusPillContainer = new Container();
  private readonly statusPillBg = new Graphics();
  private readonly statusPillText: Text;

  // Skewed gear badge nested at the arc mouth
  private readonly gearContainer = new Container();
  private readonly boostMeter = new BoostMeter();
  private lastBoostChargingTime = -10;
  private readonly gearBg = new Graphics();
  private readonly gearValueText: Text;

  // Optional F1 debug telemetry
  private readonly debugPanel = new Graphics();
  private readonly debugText: Text;

  // Skewed motorsport event callouts
  private readonly popupsContainer = new Container();
  private readonly popups: CalloutBanner[] = [];

  private lastWidth = 0;
  private lastHeight = 0;
  private lastGear = 1;
  private lastMode: 'rookie' | 'pro' | null = null;
  private lastScore = -1;
  private scorePopElapsed = 0;
  private gearPopElapsed = 0;
  private lastLitSegments = -1;
  private lastLitShiftLights = -1;
  private lastLimiterState = false;
  private lastGearRedline = false;
  private lastStalledState = false;
  private lastWheelieState = false;
  private lastNosieState = false;
  private lastTimerUrgent = false;
  private lastCheckpointsPassed = -1;
  private elapsedSeconds = 0;
  private lastClutchHintTime = -10;
  private inputDevice: InputDevice = 'keyboard';

  constructor(track: TrackDefinition, assets: GameAssets) {
    super();
    this.track = track;

    const displayFont = DISPLAY.fonts.display;
    const monoFont = DISPLAY.fonts.mono;

    this.brandLogoSprite = assets.createScreenSprite('brandLogo');

    this.modeTrackText = new Text({
      text: `${getModeLabel('rookie')} · ${track.name}`,
      style: {
        fill: DISPLAY.palette.mutedText,
        fontFamily: displayFont,
        fontSize: 18,
        fontWeight: '700',
        letterSpacing: 2.2,
        padding: 4,
      },
    });

    this.scoreValueText = new Text({
      text: '0',
      style: {
        fill: DISPLAY.palette.white,
        fontFamily: displayFont,
        fontSize: 38,
        fontWeight: '700',
        fontStyle: 'italic',
        letterSpacing: 1,
        padding: 10,
        dropShadow: {
          color: DISPLAY.palette.nightNavy,
          alpha: 0.9,
          blur: 6,
          distance: 2,
          angle: Math.PI * 0.5,
        },
      },
    });

    this.scoreUnitText = new Text({
      text: 'PTS',
      style: {
        fill: DISPLAY.palette.amber,
        fontFamily: displayFont,
        fontSize: 13,
        fontWeight: '700',
        letterSpacing: 2,
        padding: 4,
      },
    });

    this.timerKickerText = new Text({
      text: `TIME · PAR ${track.parTimeSeconds}S`,
      style: {
        fill: DISPLAY.palette.mutedText,
        fontFamily: displayFont,
        fontSize: 11,
        fontWeight: '600',
        letterSpacing: 2,
        padding: 4,
      },
    });
    this.timerKickerText.anchor.set(1, 0);

    this.timerValueText = new Text({
      text: '00.00s',
      style: {
        fill: DISPLAY.palette.white,
        fontFamily: monoFont,
        fontSize: 34,
        fontWeight: '700',
        padding: 8,
        dropShadow: {
          color: DISPLAY.palette.nightNavy,
          alpha: 0.9,
          blur: 6,
          distance: 2,
          angle: Math.PI * 0.5,
        },
      },
    });
    this.timerValueText.anchor.set(1, 0);

    this.speedValueText = new Text({
      text: '0',
      style: {
        fill: DISPLAY.palette.white,
        fontFamily: displayFont,
        fontSize: 64,
        fontWeight: '700',
        fontStyle: 'italic',
        letterSpacing: -1,
        padding: 14,
        dropShadow: {
          color: DISPLAY.palette.nightNavy,
          alpha: 0.92,
          blur: 8,
          distance: 3,
          angle: Math.PI * 0.5,
        },
      },
    });
    this.speedValueText.anchor.set(0.5, 0.5);

    this.speedUnitText = new Text({
      text: 'KM/H',
      style: {
        fill: DISPLAY.palette.blue,
        fontFamily: displayFont,
        fontSize: 12,
        fontWeight: '700',
        letterSpacing: 3.5,
        padding: 4,
      },
    });
    this.speedUnitText.anchor.set(0.5, 0);

    this.statusPillText = new Text({
      text: '',
      style: {
        fill: DISPLAY.palette.nightNavy,
        fontFamily: displayFont,
        fontSize: 11,
        fontWeight: '700',
        letterSpacing: 1.8,
        padding: 4,
      },
    });
    this.statusPillText.anchor.set(0.5, 0.5);
    this.statusPillContainer.addChild(this.statusPillBg, this.statusPillText);
    this.statusPillContainer.visible = false;

    this.gearValueText = new Text({
      text: '1',
      style: {
        fill: DISPLAY.palette.nightNavy,
        fontFamily: displayFont,
        fontSize: 34,
        fontWeight: '700',
        fontStyle: 'italic',
        padding: 10,
      },
    });
    this.gearValueText.anchor.set(0.5, 0.5);
    this.gearContainer.addChild(this.gearBg, this.gearValueText);

    this.tachContainer.addChild(
      this.tachBackdrop,
      this.tachBg,
      this.tachFill,
      this.shiftLightsBg,
      this.shiftLightsFill,
      this.speedValueText,
      this.speedUnitText,
      this.statusPillContainer,
    );

    this.debugText = new Text({
      text: '',
      style: {
        fill: DISPLAY.palette.white,
        fontFamily: monoFont,
        fontSize: 12,
        fontWeight: '600',
      },
    });

    this.initSpeedLines();
    this.drawProgressMarker();

    this.addChild(
      this.speedLinesContainer,
      this.flashOverlay,
      this.scoreAccent,
      this.modeTrackText,
      this.scoreValueText,
      this.scoreUnitText,
      this.brandLogoSprite,
      this.progressTrack,
      this.progressFill,
      this.progressMarker,
      this.timerKickerText,
      this.timerValueText,
      this.timerUnderline,
      this.tachContainer,
      this.gearContainer,
      this.boostMeter,
      this.debugPanel,
      this.debugText,
      this.popupsContainer,
    );

    this.debugPanel.visible = false;
    this.debugText.visible = false;
  }

  setTrack(track: TrackDefinition): void {
    this.track = track;
    this.lastMode = null;
    this.lastCheckpointsPassed = -1;
    this.timerKickerText.text = `TIME · PAR ${track.parTimeSeconds}S`;
    if (this.lastWidth > 0 && this.lastHeight > 0) {
      this.layout(this.lastWidth, this.lastHeight);
    }
  }

  setInputDevice(device: InputDevice): void {
    if (this.inputDevice === device) return;
    this.inputDevice = device;
    if (this.lastStalledState) {
      this.updateStatusPill(this.lastStalledState, this.lastWheelieState, this.lastNosieState);
    }
  }

  triggerEvents(events: readonly SimulationEvent[], width: number, height: number): void {
    for (const event of events) {
      if (event === 'cleanLanding') {
        this.spawnCallout('CLEAN LANDING', '+250', DISPLAY.palette.amber, width * 0.5, height * 0.22);
      } else if (event === 'wheelie') {
        this.spawnCallout('WHEELIE', '+150', DISPLAY.palette.blue, width * 0.5, height * 0.22);
      } else if (event === 'nosie') {
        this.spawnCallout('NOSIE', '+175', DISPLAY.palette.blue, width * 0.5, height * 0.22);
      } else if (event === 'backflip') {
        this.spawnCallout('BACKFLIP', '+400', DISPLAY.palette.amber, width * 0.5, height * 0.20);
      } else if (event === 'frontflip') {
        this.spawnCallout('FRONTFLIP', '+450', DISPLAY.palette.amber, width * 0.5, height * 0.20);
      } else if (event === 'checkpoint') {
        this.spawnCallout('CHECKPOINT', '+100', DISPLAY.palette.blue, width * 0.5, height * 0.20);
      } else if (event === 'finish') {
        this.spawnCallout('FINISH', 'LOCKED', DISPLAY.palette.amber, width * 0.5, height * 0.24);
      } else if (event === 'timeout') {
        this.spawnCallout('TIME UP', 'DNF', DISPLAY.palette.pink, width * 0.5, height * 0.24);
      } else if (event === 'shiftBlocked') {
        if (this.elapsedSeconds - this.lastClutchHintTime >= 0.7) {
          this.lastClutchHintTime = this.elapsedSeconds;
          const clutchKey = this.inputDevice === 'gamepad' ? 'A' : 'SPACE';
          this.spawnCallout(`HOLD CLUTCH [${clutchKey}]`, 'TO SHIFT', DISPLAY.palette.amber, width * 0.5, height * 0.26);
        }
      } else if (event === 'crash') {
        this.spawnCallout('CRASH', 'RESPAWN', DISPLAY.palette.pink, width * 0.5, height * 0.24);
      } else if (event === 'falseStart') {
        this.spawnCallout('FALSE START', '+0.50 S', DISPLAY.palette.pink, width * 0.5, height * 0.2);
      } else if (event === 'boost') {
        this.spawnCallout('BOOST!', '+30% DRIVE', DISPLAY.palette.amber, width * 0.5, height * 0.2);
      } else if (event === 'boostReady') {
        this.spawnCallout('BOOST READY', `PRESS ${boostKeyName(this.inputDevice)}`, DISPLAY.palette.amber, width * 0.5, height * 0.26);
      } else if (event === 'boostCharging') {
        if (this.elapsedSeconds - this.lastBoostChargingTime >= 0.7) {
          this.lastBoostChargingTime = this.elapsedSeconds;
          this.spawnCallout('BOOST', 'CHARGING', DISPLAY.palette.mutedText, width * 0.5, height * 0.26);
        }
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

    const m = this.layoutMetrics;

    // Impact flash overlay (WCAG-limited by FeedbackController)
    this.flashOverlay.clear();
    if (feel && feel.flashAlpha > 0.004) {
      this.flashOverlay.rect(0, 0, width, height).fill({ color: feel.flashColor, alpha: feel.flashAlpha });
    }

    this.boostMeter.update(
      snapshot.boostMeter,
      snapshot.boostReady,
      snapshot.boostActive,
      snapshot.mode,
      this.inputDevice,
      dtSeconds,
    );

    // Screen-edge high-speed streaks
    this.updateSpeedLines(snapshot.speed, width, height, dtSeconds, reduceCameraMotion);

    // Top-left: Mode accent + score
    if (this.lastMode !== snapshot.mode) {
      this.lastMode = snapshot.mode;
      const modeLabel = getModeLabel(snapshot.mode);
      this.modeTrackText.text = `${modeLabel} · ${this.track.name}`;
      this.drawScoreAccent(snapshot.mode === 'pro' ? DISPLAY.palette.amber : DISPLAY.palette.blue);
    }

    if (snapshot.score !== this.lastScore) {
      if (this.lastScore >= 0 && snapshot.score > this.lastScore) {
        this.scorePopElapsed = 0.0001;
      }
      this.lastScore = snapshot.score;
      this.scoreValueText.text = snapshot.score.toLocaleString();
      this.scoreUnitText.position.set(
        this.scoreValueText.x + this.scoreValueText.width + 6 * m.scale,
        this.scoreValueText.y + Math.round(21 * m.scale),
      );
    }
    if (this.scorePopElapsed > 0) {
      this.scorePopElapsed += dtSeconds;
      const dur = 0.18;
      if (this.scorePopElapsed >= dur) {
        this.scorePopElapsed = 0;
        this.scoreValueText.scale.set(1, 1);
      } else {
        const s = 1.14 + (1 - 1.14) * easeOutBack(this.scorePopElapsed / dur);
        this.scoreValueText.scale.set(s, s);
      }
    }

    // Top-center: Razor-thin progress hairline + checkpoints
    const span = Math.max(1, this.track.finishX - this.track.startX);
    const progress = Math.max(0, Math.min(1, (snapshot.position.x - this.track.startX) / span));
    const lineY = m.progressBar.y + m.progressBar.height * 0.5;
    const fillW = m.progressBar.width * progress;

    this.progressFill.clear();
    if (fillW > 1) {
      this.progressFill
        .rect(m.progressBar.x, lineY - 1.5, fillW, 3)
        .fill({ color: DISPLAY.palette.blue, alpha: 0.92 });
    }
    this.progressMarker.position.set(m.progressBar.x + fillW, lineY);

    if (snapshot.checkpointsPassed !== this.lastCheckpointsPassed) {
      this.lastCheckpointsPassed = snapshot.checkpointsPassed;
      this.drawProgressTrack(snapshot.checkpointsPassed);
    }

    // Top-right: Broadcast precision timer
    const displayTime = snapshot.runStatus === 'finished' ? snapshot.finishTimeSeconds : snapshot.runTimeSeconds;
    this.timerValueText.text = `${displayTime.toFixed(2)}s`;
    const timeRemaining = this.track.maxRunSeconds - displayTime;
    const isUrgent = timeRemaining <= 10 && snapshot.runStatus === 'racing';
    if (isUrgent !== this.lastTimerUrgent) {
      this.lastTimerUrgent = isUrgent;
      this.timerValueText.style.fill = isUrgent ? DISPLAY.palette.pink : DISPLAY.palette.white;
      this.drawTimerUnderline(isUrgent ? DISPLAY.palette.pink : DISPLAY.palette.blue);
    }

    // Bottom-right: MotoGP Telemetry Arc + Shift Lights + Speed + Gear
    const kmh = Math.round(snapshot.speed * 3.6);
    this.speedValueText.text = `${kmh}`;

    const tachState = computeTachDisplayState(snapshot.rpm);
    const pulseActive = tachState.atLimiter && !reduceCameraMotion;
    // WCAG 2.3.1 safe strobe frequency: 2.5 Hz (<= 3 flashes/sec)
    const limiterPulse = pulseActive ? 0.58 + 0.42 * Math.sin(this.elapsedSeconds * Math.PI * 5) : 1;

    if (
      tachState.litSegments !== this.lastLitSegments ||
      tachState.atLimiter !== this.lastLimiterState ||
      pulseActive
    ) {
      this.lastLitSegments = tachState.litSegments;
      this.lastLimiterState = tachState.atLimiter;
      this.drawTachFill(tachState.litSegments, limiterPulse);
    }

    if (tachState.litShiftLights !== this.lastLitShiftLights || pulseActive) {
      this.lastLitShiftLights = tachState.litShiftLights;
      this.drawShiftLightsFill(tachState.litShiftLights, tachState.atLimiter, limiterPulse);
    }

    // Gear badge + shift pop animation
    const gearChanged = snapshot.gear !== this.lastGear;
    if (gearChanged) {
      this.lastGear = snapshot.gear;
      this.gearPopElapsed = 0.0001;
    }
    this.gearValueText.text = snapshot.stalled ? 'N' : `${snapshot.gear}`;
    const gearRedline = tachState.nearRedline && !snapshot.stalled;
    if (gearRedline !== this.lastGearRedline || snapshot.stalled !== this.lastStalledState) {
      this.lastGearRedline = gearRedline;
      this.drawGearBadge(gearRedline, snapshot.stalled);
    }

    if (this.gearPopElapsed > 0) {
      this.gearPopElapsed += dtSeconds;
      const popDuration = 0.2;
      if (this.gearPopElapsed >= popDuration) {
        this.gearPopElapsed = 0;
        this.gearContainer.scale.set(1, 1);
      } else {
        const s = 1.28 + (1 - 1.28) * easeOutBack(this.gearPopElapsed / popDuration);
        this.gearContainer.scale.set(s, s);
      }
    }

    // Contextual status pill (hidden unless stalled or holding a wheelie/nosie)
    if (
      snapshot.stalled !== this.lastStalledState
      || snapshot.wheelie !== this.lastWheelieState
      || snapshot.nosie !== this.lastNosieState
    ) {
      this.lastStalledState = snapshot.stalled;
      this.lastWheelieState = snapshot.wheelie;
      this.lastNosieState = snapshot.nosie;
      this.updateStatusPill(snapshot.stalled, snapshot.wheelie, snapshot.nosie);
    }

    // Optional F1 Debug panel
    this.debugPanel.visible = debugVisible;
    this.debugText.visible = debugVisible;
    if (debugVisible) {
      this.debugText.text = [
        'DEBUG [F1]',
        `SPD  ${(snapshot.speed * 3.6).toFixed(1)} km/h`,
        `RPM  ${snapshot.rpm.toFixed(0)}`,
        `GEAR G${snapshot.gear}  CLT ${(snapshot.clutch * 100).toFixed(0)}%`,
        `LEAN ${snapshot.lean.toFixed(2)} rad`,
        `GND  R:${snapshot.rearWheelGrounded ? '1' : '0'} F:${snapshot.frontWheelGrounded ? '1' : '0'}`,
      ].join('\n');
    }

    // Animate motorsport callout banners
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
      const enterT = Math.min(1, t / 0.14);
      const scale = t < 0.14 ? 0.82 + 0.18 * easeOutBack(enterT) : 1;
      p.container.scale.set(scale);
      p.container.y = p.startY - t * 28 * this.layoutMetrics.scale;
      p.container.alpha = t > 0.72 ? (1 - t) / 0.28 : 1;
    }
  }

  private layout(width: number, height: number): void {
    const m = computeHudLayout(width, height);
    this.layoutMetrics = m;
    const s = m.scale;

    // Top-left score + mode block (frameless)
    this.modeTrackText.style.fontSize = Math.max(8, Math.round(18 * s));
    this.modeTrackText.style.letterSpacing = 2.2 * s;
    this.scoreValueText.style.fontSize = Math.max(10, Math.round(38 * s));
    this.scoreUnitText.style.fontSize = Math.max(6, Math.round(13 * s));
    this.scoreUnitText.style.letterSpacing = 1.6 * s;

    const textLeft = m.scoreBlock.x + Math.round(14 * s);
    this.modeTrackText.position.set(textLeft, m.scoreBlock.y);
    this.scoreValueText.position.set(textLeft - 2 * s, m.scoreBlock.y + Math.round(20 * s));
    this.scoreUnitText.position.set(
      this.scoreValueText.x + this.scoreValueText.width + 6 * s,
      this.scoreValueText.y + Math.round(21 * s),
    );
    this.drawScoreAccent(this.lastMode === 'pro' ? DISPLAY.palette.amber : DISPLAY.palette.blue);

    // Top-center bold sporty THROTTLE emblem + razor-thin progress bar
    const brandCenterX = m.progressBar.x + m.progressBar.width * 0.5;
    const logoWidth = Math.min(Math.round(350 * s), Math.round(m.progressBar.width * 1.05));
    const logoHeight = Math.round(logoWidth * (128 / 640));
    this.brandLogoSprite.width = logoWidth;
    this.brandLogoSprite.height = logoHeight;
    this.brandLogoSprite.position.set(brandCenterX, m.safeTop - Math.round(8 * s));
    this.drawProgressTrack(Math.max(0, this.lastCheckpointsPassed));

    // Top-right broadcast timer (frameless)
    this.timerKickerText.style.fontSize = Math.max(6, Math.round(11 * s));
    this.timerKickerText.style.letterSpacing = 2 * s;
    this.timerValueText.style.fontSize = Math.max(10, Math.round(34 * s));
    this.timerKickerText.position.set(m.safeRight, m.timerBlock.y);
    this.timerValueText.position.set(m.safeRight, m.timerBlock.y + Math.round(15 * s));
    this.drawTimerUnderline(this.lastTimerUrgent ? DISPLAY.palette.pink : DISPLAY.palette.blue);

    // Bottom-right MotoGP Telemetry Arc cluster
    this.tachContainer.position.set(m.tachCenterX, m.tachCenterY);
    this.tachSegments = buildTachSegments(m.tachOuterRadius, m.tachInnerRadius);

    // Soft radial atmospheric vignette behind the arc (no hard box border)
    const vignetteRadius = m.tachOuterRadius * 1.24;
    const radialBg = new FillGradient({
      type: 'radial',
      center: { x: 0, y: 0 },
      innerRadius: m.tachInnerRadius * 0.25,
      outerCenter: { x: 0, y: 0 },
      outerRadius: vignetteRadius,
      textureSpace: 'global',
      colorStops: [
        { offset: 0, color: 'rgba(6, 16, 31, 0.78)' },
        { offset: 0.7, color: 'rgba(6, 16, 31, 0.56)' },
        { offset: 1, color: 'rgba(6, 16, 31, 0.0)' },
      ],
    });
    this.tachBackdrop.clear();
    this.tachBackdrop.circle(0, 0, vignetteRadius).fill(radialBg);

    // Static unlit tachometer arc + crisp inner hairline
    this.tachBg.clear();
    for (const seg of this.tachSegments) {
      const baseColor = seg.zone === 'redline'
        ? DISPLAY.palette.pink
        : seg.zone === 'powerband'
          ? DISPLAY.palette.amber
          : DISPLAY.palette.mutedText;
      this.tachBg.poly(seg.polygon as number[]).fill({ color: baseColor, alpha: 0.16 });
    }
    const startRad = DISPLAY.hud.tachStartDeg * DEG_TO_RAD;
    const endRad = DISPLAY.hud.tachEndDeg * DEG_TO_RAD;
    this.tachBg
      .arc(0, 0, m.tachInnerRadius - 6 * s, startRad, endRad)
      .stroke({ color: DISPLAY.palette.blue, width: Math.max(1, 1.5 * s), alpha: 0.32 });

    // Shift-light housing above top crown of the arc
    this.drawShiftLightsBg();

    // Speed readout centered cleanly in arc cavity
    this.speedValueText.style.fontSize = Math.max(14, Math.round(64 * s));
    this.speedUnitText.style.fontSize = Math.max(6, Math.round(12 * s));
    this.speedUnitText.style.letterSpacing = 2.8 * s;
    this.speedValueText.position.set(-4 * s, -4 * s);
    this.speedUnitText.position.set(-4 * s, Math.round(30 * s));

    // Contextual status pill below KM/H
    this.statusPillText.style.fontSize = Math.max(6, Math.round(11 * s));
    this.statusPillText.style.letterSpacing = 1.6 * s;
    this.statusPillContainer.position.set(-4 * s, Math.round(56 * s));

    // Skewed gear badge in the lower-right open mouth of the arc
    this.gearContainer.position.set(m.gearCenterX, m.gearCenterY);
    // Boost bar sits just left of the rev gauge, on the bottom safe line.
    this.boostMeter.layout(m.tachCenterX - m.tachOuterRadius - 18 * s, m.safeBottom - 6 * s, s);
    this.gearValueText.style.fontSize = Math.max(10, Math.round(34 * s));
    this.drawGearBadge(this.lastGearRedline, this.lastStalledState);

    // Force live arc redraw after resize
    this.lastLitSegments = -1;
    this.lastLitShiftLights = -1;

    // Debug panel above tachometer
    this.debugPanel.clear();
    this.debugPanel
      .rect(m.debugBlock.x, m.debugBlock.y, m.debugBlock.width, m.debugBlock.height)
      .fill({ color: DISPLAY.palette.nightNavy, alpha: 0.86 })
      .stroke({ color: DISPLAY.palette.blue, width: Math.max(1, 1.2 * s), alpha: 0.55 });
    this.debugText.style.fontSize = Math.max(6, Math.round(11 * s));
    this.debugText.position.set(m.debugBlock.x + 12 * s, m.debugBlock.y + 10 * s);
  }

  private drawScoreAccent(color: number): void {
    const m = this.layoutMetrics;
    const s = m.scale;
    const x = m.scoreBlock.x;
    const y = m.scoreBlock.y + 2;
    const h = Math.round(56 * s);
    const skew = Math.round(6 * s);
    const w = Math.max(3, Math.round(4 * s));

    this.scoreAccent.clear();
    this.scoreAccent
      .poly([x + skew, y, x + skew + w, y, x + w, y + h, x, y + h])
      .fill({ color, alpha: 0.95 });
  }

  private drawTimerUnderline(color: number): void {
    const m = this.layoutMetrics;
    const s = m.scale;
    const lineW = Math.round(118 * s);
    const y = m.timerBlock.y + Math.round(54 * s);
    this.timerUnderline.clear();
    this.timerUnderline
      .rect(m.safeRight - lineW, y, lineW, 2)
      .fill({ color, alpha: 0.85 });
  }

  private drawProgressTrack(checkpointsPassed: number): void {
    const m = this.layoutMetrics;
    const { x, y, width, height } = m.progressBar;
    const lineY = y + height * 0.5;
    const span = Math.max(1, this.track.finishX - this.track.startX);

    this.progressTrack.clear();
    // Base hairline
    this.progressTrack.rect(x, lineY - 1, width, 2).fill({ color: DISPLAY.palette.mutedText, alpha: 0.28 });
    // Start & finish vertical pips
    this.progressTrack.rect(x, lineY - 5, 2, 10).fill({ color: DISPLAY.palette.blue, alpha: 0.65 });
    this.progressTrack.rect(x + width - 2, lineY - 6, 3, 12).fill({ color: DISPLAY.palette.amber, alpha: 0.95 });

    // Checkpoint tick marks along the hairline
    this.track.checkpoints.forEach((cpX, idx) => {
      const t = Math.max(0, Math.min(1, (cpX - this.track.startX) / span));
      const px = x + t * width;
      const passed = idx < checkpointsPassed;
      this.progressTrack
        .rect(px - 1, lineY - 4, 2, 8)
        .fill({ color: passed ? DISPLAY.palette.amber : DISPLAY.palette.mutedText, alpha: passed ? 0.95 : 0.45 });
    });
  }

  private drawProgressMarker(): void {
    this.progressMarker.clear();
    this.progressMarker
      .circle(0, 0, 7)
      .fill({ color: DISPLAY.palette.blue, alpha: 0.28 });
    this.progressMarker
      .poly([0, -5, 6, 0, 0, 5, -4, 0])
      .fill(DISPLAY.palette.white)
      .stroke({ color: DISPLAY.palette.blue, width: 1.5 });
  }

  private drawTachFill(litSegments: number, limiterPulse: number): void {
    this.tachFill.clear();
    for (let i = 0; i < litSegments && i < this.tachSegments.length; i += 1) {
      const seg = this.tachSegments[i];
      const color = seg.zone === 'redline'
        ? DISPLAY.palette.pink
        : seg.zone === 'powerband'
          ? DISPLAY.palette.amber
          : DISPLAY.palette.blue;
      const alpha = seg.zone === 'redline' ? limiterPulse : 0.95;
      this.tachFill.poly(seg.polygon as number[]).fill({ color, alpha });
    }
  }

  private shiftLightPositions(): Array<{ x: number; y: number; radius: number }> {
    const m = this.layoutMetrics;
    const s = m.scale;
    const count = DISPLAY.hud.shiftLightCount;
    const arcRadius = m.tachOuterRadius + 16 * s;
    const centerDeg = 258;
    const spreadDeg = 32;
    const stepDeg = count > 1 ? spreadDeg / (count - 1) : 0;
    const startDeg = centerDeg - spreadDeg * 0.5;
    const dotRadius = Math.max(3.2, 4.2 * s);

    const out: Array<{ x: number; y: number; radius: number }> = [];
    for (let i = 0; i < count; i += 1) {
      const rad = (startDeg + i * stepDeg) * DEG_TO_RAD;
      out.push({
        x: Math.cos(rad) * arcRadius,
        y: Math.sin(rad) * arcRadius,
        radius: dotRadius,
      });
    }
    return out;
  }

  private drawShiftLightsBg(): void {
    this.shiftLightsBg.clear();
    for (const pt of this.shiftLightPositions()) {
      this.shiftLightsBg
        .circle(pt.x, pt.y, pt.radius)
        .fill({ color: DISPLAY.palette.midNavy, alpha: 0.72 })
        .stroke({ color: DISPLAY.palette.mutedText, width: 1, alpha: 0.28 });
    }
  }

  private drawShiftLightsFill(litCount: number, atLimiter: boolean, limiterPulse: number): void {
    this.shiftLightsFill.clear();
    if (litCount <= 0) return;

    const pts = this.shiftLightPositions();
    for (let i = 0; i < litCount && i < pts.length; i += 1) {
      const pt = pts[i];
      const color = atLimiter || i >= pts.length - 1
        ? DISPLAY.palette.pink
        : i >= 2
          ? DISPLAY.palette.amber
          : DISPLAY.palette.blue;
      const alpha = atLimiter ? limiterPulse : 1;
      this.shiftLightsFill.circle(pt.x, pt.y, pt.radius * 1.9).fill({ color, alpha: alpha * 0.28 });
      this.shiftLightsFill.circle(pt.x, pt.y, pt.radius).fill({ color, alpha });
    }
  }

  private drawGearBadge(redline: boolean, stalled: boolean): void {
    const s = this.layoutMetrics.scale;
    const halfW = Math.round(24 * s);
    const halfH = Math.round(24 * s);
    const skew = Math.round(6 * s);

    const fillColor = stalled
      ? DISPLAY.palette.midNavy
      : redline
        ? DISPLAY.palette.pink
        : DISPLAY.palette.amber;
    const textColor = stalled || redline ? DISPLAY.palette.white : DISPLAY.palette.nightNavy;

    this.gearBg.clear();
    this.gearBg
      .poly([
        -halfW + skew, -halfH,
        halfW + skew, -halfH,
        halfW - skew, halfH,
        -halfW - skew, halfH,
      ])
      .fill(fillColor)
      .stroke({
        color: stalled ? DISPLAY.palette.blue : DISPLAY.palette.white,
        width: stalled ? 1.8 : 1.2,
        alpha: stalled ? 0.9 : 0.35,
      });

    this.gearValueText.style.fill = textColor;
    this.gearValueText.position.set(-1, -1);
  }

  private updateStatusPill(stalled: boolean, wheelie: boolean, nosie: boolean): void {
    if (!stalled && !wheelie && !nosie) {
      this.statusPillContainer.visible = false;
      return;
    }

    const s = this.layoutMetrics.scale;
    const clutchKey = this.inputDevice === 'gamepad' ? 'A' : 'SPACE';
    const label = stalled ? `HOLD CLUTCH [${clutchKey}]` : wheelie ? 'WHEELIE' : 'NOSIE';
    const accent = stalled ? DISPLAY.palette.amber : DISPLAY.palette.blue;
    this.statusPillText.text = label;
    this.statusPillText.style.fill = DISPLAY.palette.nightNavy;

    const halfW = Math.max(38 * s, this.statusPillText.width * 0.5 + 12 * s);
    const halfH = Math.round(10 * s);
    const skew = Math.round(4 * s);

    this.statusPillBg.clear();
    this.statusPillBg
      .poly([
        -halfW + skew, -halfH,
        halfW + skew, -halfH,
        halfW - skew, halfH,
        -halfW - skew, halfH,
      ])
      .fill(accent);
    this.statusPillContainer.visible = true;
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
        xOffset: i / SPEED_LINE_COUNT,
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

    const lineScale = this.layoutMetrics.scale;
    for (const line of this.speedLines) {
      line.xOffset -= (line.speed * lineScale * (0.6 + intensity * 0.8) * dtSeconds) / Math.max(300, width);
      if (line.xOffset < -0.2) line.xOffset += 1.3;
      line.graphics.scale.set(lineScale, lineScale);
      line.graphics.position.set(line.xOffset * width, line.yFraction * height);
      line.graphics.alpha = intensity * 0.34;
    }
  }

  private spawnCallout(title: string, delta: string, accent: number, x: number, y: number): void {
    const container = new Container();
    container.position.set(x, y);

    const s = this.layoutMetrics.scale;
    const titleText = new Text({
      text: title,
      style: {
        fill: DISPLAY.palette.white,
        fontFamily: DISPLAY.fonts.display,
        fontSize: Math.max(8, Math.round(24 * s)),
        fontWeight: '700',
        fontStyle: 'italic',
        letterSpacing: 2 * s,
        padding: Math.round(8 * s),
      },
    });
    titleText.anchor.set(0, 0.5);

    const deltaText = new Text({
      text: delta,
      style: {
        fill: accent,
        fontFamily: DISPLAY.fonts.mono,
        fontSize: Math.max(7, Math.round(18 * s)),
        fontWeight: '700',
        padding: Math.round(6 * s),
      },
    });
    deltaText.anchor.set(0, 0.5);

    const gap = 14 * s;
    const padX = 20 * s;
    const totalContentW = titleText.width + gap + deltaText.width;
    const halfW = totalContentW * 0.5 + padX;
    const halfH = Math.round(20 * s);
    const skew = Math.round(8 * s);
    const accentW = Math.round(6 * s);

    titleText.position.set(-totalContentW * 0.5 + 2 * s, 0);
    deltaText.position.set(titleText.x + titleText.width + gap, 0);

    const bg = new Graphics();
    // Skewed dark broadcast ribbon
    bg.poly([
      -halfW + skew, -halfH,
      halfW + skew, -halfH,
      halfW - skew, halfH,
      -halfW - skew, halfH,
    ])
      .fill({ color: DISPLAY.palette.nightNavy, alpha: 0.88 })
      .stroke({ color: accent, width: Math.max(1, 1.5 * s), alpha: 0.78 });

    // Left slanted accent slash
    bg.poly([
      -halfW + skew, -halfH,
      -halfW + skew + accentW, -halfH,
      -halfW - skew + accentW, halfH,
      -halfW - skew, halfH,
    ]).fill(accent);

    container.addChild(bg, titleText, deltaText);
    this.popupsContainer.addChild(container);
    this.popups.push({
      container,
      age: 0,
      lifetime: 1.15,
      startY: y,
    });
  }
}
