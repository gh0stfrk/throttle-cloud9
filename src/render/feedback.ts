import { DISPLAY, GAME_FEEL } from '../config';
import type { SimulationEvent } from '../sim/sim';

export type FeedbackTier = 'small' | 'medium' | 'large';

export interface FeedbackAccessibility {
  /** 0..1 multiplier on screen shake output (default 0.8). */
  shakeStrength: number;
  /** Replaces bright full-screen flashes with a subtle tint. */
  reduceFlashing: boolean;
  /** Disables camera roll shake and screen-edge speed-line motion. */
  reduceCameraMotion: boolean;
}

export interface FeedbackFrameState {
  timeScale: number;
  trauma: number;
  shakeX: number;
  shakeY: number;
  shakeRollRad: number;
  squashX: number;
  squashY: number;
  flashColor: number;
  flashAlpha: number;
}

export function easeOutBack(t: number): number {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  const u = Math.max(0, Math.min(1, t)) - 1;
  return 1 + c3 * u * u * u + c1 * u * u;
}

/**
 * Pure, real-time game-feel controller implementing:
 * - Decaying trauma screen shake with layered sines (no harsh random buzz)
 * - Overlapping-safe hit-stop that always restores pre-hit timeScale
 * - Eased squash-and-stretch that always snaps back to (1, 1)
 * - WCAG 2.3.1 flash-rate limiter (<= 3 flashes per rolling 1 s window)
 */
export class FeedbackController {
  accessibility: FeedbackAccessibility = {
    shakeStrength: 0.85,
    reduceFlashing: false,
    reduceCameraMotion: false,
  };

  private realTimeSeconds = 0;
  private trauma = 0;
  private shakeClock = 0;

  private hitStopUntilSeconds = 0;
  private hitStopPreviousScale = 1;
  private currentTimeScale = 1;

  private squashActive = false;
  private squashElapsed = 0;
  private squashDuration: number = GAME_FEEL.squashDurationSeconds;
  private squashStartX = 1;
  private squashStartY = 1;

  private flashColor: number = DISPLAY.palette.white;
  private flashAlpha = 0;
  private flashElapsed = 0;
  private flashDuration = 0.14;
  private flashPeakAlpha = 0;
  private readonly flashTimestamps: number[] = [];

  triggerEvent(event: SimulationEvent): void {
    switch (event) {
      case 'shift':
        this.addTrauma(0.14);
        this.triggerSquash(1.09, 0.93, 0.16);
        break;
      case 'shiftBlocked':
        this.addTrauma(0.08);
        break;
      case 'landing':
        this.addTrauma(0.36);
        this.triggerSquash(1.18, 0.84, 0.2);
        break;
      case 'wheelie':
        this.addTrauma(0.22);
        this.triggerSquash(0.93, 1.1, 0.18);
        break;
      case 'nosie':
        this.addTrauma(0.22);
        this.triggerSquash(1.08, 0.94, 0.18);
        break;
      case 'backflip':
      case 'frontflip':
        this.addTrauma(0.38);
        this.triggerSquash(0.92, 1.12, 0.2);
        this.triggerFlash(DISPLAY.palette.amber, 0.2, 0.15);
        break;
      case 'cleanLanding':
        this.addTrauma(0.46);
        this.triggerSquash(1.22, 0.8, 0.22);
        this.triggerHitStop(GAME_FEEL.cleanLandingHitStopSeconds, GAME_FEEL.hitStopSlowScale);
        this.triggerFlash(DISPLAY.palette.amber, 0.22, 0.16);
        break;
      case 'crash':
        this.addTrauma(0.88);
        this.triggerSquash(1.26, 0.76, 0.24);
        this.triggerHitStop(GAME_FEEL.crashHitStopSeconds, GAME_FEEL.hitStopSlowScale);
        this.triggerFlash(DISPLAY.palette.white, 0.32, 0.2);
        break;
      case 'checkpoint':
        this.addTrauma(0.16);
        this.triggerFlash(DISPLAY.palette.blue, 0.14, 0.14);
        break;
      case 'finish':
        this.addTrauma(0.5);
        this.triggerSquash(1.16, 0.86, 0.22);
        this.triggerFlash(DISPLAY.palette.amber, 0.28, 0.24);
        break;
      case 'timeout':
        this.addTrauma(0.35);
        this.triggerFlash(DISPLAY.palette.pink, 0.22, 0.2);
        break;
    }
  }

  addTrauma(amount: number): void {
    if (amount <= 0) return;
    this.trauma = Math.min(1, this.trauma + amount);
  }

  triggerHitStop(durationSeconds: number, slowScale: number = GAME_FEEL.hitStopSlowScale): void {
    if (durationSeconds <= 0) return;
    const clampedSlow = Math.max(0, Math.min(1, slowScale));
    if (this.hitStopUntilSeconds === 0) {
      this.hitStopPreviousScale = this.currentTimeScale;
    }
    this.hitStopUntilSeconds = Math.max(
      this.hitStopUntilSeconds,
      this.realTimeSeconds + durationSeconds,
    );
    this.currentTimeScale = Math.min(this.currentTimeScale, clampedSlow);
  }

  triggerSquash(
    startScaleX: number,
    startScaleY: number,
    durationSeconds: number = GAME_FEEL.squashDurationSeconds,
  ): void {
    this.squashActive = true;
    this.squashElapsed = 0;
    this.squashDuration = Math.max(0.04, durationSeconds);
    this.squashStartX = startScaleX;
    this.squashStartY = startScaleY;
  }

  triggerFlash(color: number, peakAlpha: number, durationSeconds = 0.16): void {
    // Prune timestamps older than 1 second (WCAG 2.3.1: <= 3 flashes per second)
    while (this.flashTimestamps.length > 0 && this.realTimeSeconds - this.flashTimestamps[0] >= 1) {
      this.flashTimestamps.shift();
    }
    if (this.flashTimestamps.length >= GAME_FEEL.maxFlashesPerSecond) {
      return;
    }
    this.flashTimestamps.push(this.realTimeSeconds);
    this.flashColor = color;
    this.flashPeakAlpha = this.accessibility.reduceFlashing
      ? Math.min(0.08, peakAlpha * 0.3)
      : Math.min(0.45, peakAlpha);
    this.flashAlpha = this.flashPeakAlpha;
    this.flashElapsed = 0;
    this.flashDuration = Math.max(0.05, durationSeconds);
  }

  setReducedMotion(reduced: boolean): void {
    this.accessibility.shakeStrength = reduced ? 0 : 0.85;
    this.accessibility.reduceCameraMotion = reduced;
    this.accessibility.reduceFlashing = reduced;
  }

  get isReducedMotion(): boolean {
    return this.accessibility.reduceCameraMotion;
  }

  reset(): void {
    this.trauma = 0;
    this.shakeClock = 0;
    this.hitStopUntilSeconds = 0;
    this.currentTimeScale = this.hitStopPreviousScale;
    this.hitStopPreviousScale = 1;
    this.currentTimeScale = 1;
    this.squashActive = false;
    this.squashElapsed = 0;
    this.squashStartX = 1;
    this.squashStartY = 1;
    this.flashAlpha = 0;
    this.flashPeakAlpha = 0;
    this.flashElapsed = 0;
  }

  update(unscaledDtSeconds: number): FeedbackFrameState {
    const dt = Math.max(0, Math.min(0.1, unscaledDtSeconds));
    this.realTimeSeconds += dt;

    // 1. Hit-stop deadline runs on real time so it never locks up at timeScale = 0
    if (this.hitStopUntilSeconds > 0 && this.realTimeSeconds >= this.hitStopUntilSeconds) {
      this.currentTimeScale = this.hitStopPreviousScale;
      this.hitStopUntilSeconds = 0;
    }

    // 2. Trauma decays in real time even during hit-stop
    let shakeX = 0;
    let shakeY = 0;
    let shakeRollRad = 0;
    if (this.trauma > 0) {
      this.shakeClock += dt * 3.0;
      const shake = this.trauma * this.trauma * Math.max(0, Math.min(1, this.accessibility.shakeStrength));
      if (shake > 0) {
        shakeX = GAME_FEEL.maxShakeOffsetX * shake * sampleShakeAxis(1.1, this.shakeClock);
        shakeY = GAME_FEEL.maxShakeOffsetY * shake * sampleShakeAxis(3.7, this.shakeClock);
        if (!this.accessibility.reduceCameraMotion) {
          shakeRollRad = GAME_FEEL.maxShakeRollRad * shake * sampleShakeAxis(7.3, this.shakeClock);
        }
      }
      this.trauma = Math.max(0, this.trauma - GAME_FEEL.traumaDecayPerSecond * dt);
    }

    // 3. Squash & stretch eases back to exact (1, 1)
    let squashX = 1;
    let squashY = 1;
    if (this.squashActive) {
      this.squashElapsed += dt;
      if (this.squashElapsed >= this.squashDuration) {
        this.squashActive = false;
        squashX = 1;
        squashY = 1;
      } else {
        const progress = this.squashElapsed / this.squashDuration;
        const eased = easeOutBack(progress);
        squashX = this.squashStartX + (1 - this.squashStartX) * eased;
        squashY = this.squashStartY + (1 - this.squashStartY) * eased;
      }
    }

    // 4. Flash decay
    if (this.flashAlpha > 0) {
      this.flashElapsed += dt;
      if (this.flashElapsed >= this.flashDuration) {
        this.flashAlpha = 0;
      } else {
        const t = this.flashElapsed / this.flashDuration;
        this.flashAlpha = this.flashPeakAlpha * (1 - t);
      }
    }

    return {
      timeScale: this.currentTimeScale,
      trauma: this.trauma,
      shakeX,
      shakeY,
      shakeRollRad,
      squashX,
      squashY,
      flashColor: this.flashColor,
      flashAlpha: this.flashAlpha,
    };
  }
}

function sampleShakeAxis(seed: number, t: number): number {
  return 0.6 * Math.sin(t * 11.0 + seed) + 0.4 * Math.sin(t * 23.0 + seed * 2.0);
}
