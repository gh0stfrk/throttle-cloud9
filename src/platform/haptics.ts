import { ENGINE, RUMBLE } from '../config';
import type { RideMode } from '../sim/input';
import type { RunStatus, SimulationEvent } from '../sim/sim';

export type HapticEvent = SimulationEvent;

export interface HapticCommand {
  readonly duration: number;
  readonly strongMagnitude: number;
  readonly weakMagnitude: number;
}

export interface HapticTelemetry {
  readonly mode: RideMode;
  readonly rpm: number;
  readonly throttle: number;
  readonly brake: number;
  readonly speed: number;
  readonly boost: boolean;
  readonly rearWheelGrounded: boolean;
  readonly frontWheelGrounded: boolean;
  readonly stalled: boolean;
  readonly crashed: boolean;
  readonly runStatus: RunStatus;
  readonly paused: boolean;
  readonly reducedMotion: boolean;
}

export interface HapticEventOptions {
  /** Normalized impact/event intensity in [0, 1]. */
  readonly intensity?: number;
  readonly mode?: RideMode;
  readonly reducedMotion?: boolean;
}

interface EventProfile {
  readonly priority: number;
  readonly duration: number;
  readonly strong: number;
  readonly weak: number;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function buildEventProfile(event: HapticEvent, options: HapticEventOptions): EventProfile {
  const impact = clamp(options.intensity ?? 0.5, 0, 1);
  const isPro = options.mode === 'pro';

  switch (event) {
    case 'crash':
      return {
        priority: 100,
        duration: RUMBLE.crashDurationMs,
        strong: 0.52 + 0.18 * impact,
        weak: 0.34 + 0.16 * impact,
      };
    case 'finish':
    case 'timeout':
      return {
        priority: 80,
        duration: RUMBLE.finishDurationMs,
        strong: 0.28,
        weak: 0.22,
      };
    case 'landing':
      return {
        priority: 70,
        duration: RUMBLE.landingDurationMs,
        strong: 0.14 + 0.34 * impact,
        weak: 0.10 + 0.24 * impact,
      };
    case 'cleanLanding':
      return {
        priority: 65,
        duration: RUMBLE.cleanLandingDurationMs,
        strong: 0.15 + 0.19 * impact,
        weak: 0.14 + 0.14 * impact,
      };
    case 'backflip':
    case 'frontflip':
      return {
        priority: 60,
        duration: RUMBLE.flipDurationMs,
        strong: 0.24,
        weak: 0.28,
      };
    case 'boost':
      return {
        priority: 50,
        duration: RUMBLE.boostDurationMs,
        strong: 0.22,
        weak: 0.22,
      };
    case 'shift':
      return {
        priority: 45,
        duration: RUMBLE.shiftDurationMs,
        strong: isPro ? 0.22 : 0.15,
        weak: 0.10,
      };
    case 'shiftBlocked':
      return {
        priority: 40,
        duration: RUMBLE.shiftBlockedDurationMs,
        strong: 0.06,
        weak: 0.24,
      };
    case 'wheelie':
    case 'nosie':
      return {
        priority: 35,
        duration: RUMBLE.stuntDurationMs,
        strong: 0.10,
        weak: 0.15,
      };
    case 'checkpoint':
      return {
        priority: 30,
        duration: RUMBLE.checkpointDurationMs,
        strong: 0.08,
        weak: 0.16,
      };
    case 'lightRed':
      return { priority: 20, duration: RUMBLE.lightRedDurationMs, strong: 0, weak: 0.14 };
    case 'lightGreen':
      return { priority: 60, duration: RUMBLE.lightGreenDurationMs, strong: 0.3, weak: 0.3 };
    case 'falseStart':
      return { priority: 75, duration: RUMBLE.falseStartDurationMs, strong: 0.4, weak: 0.1 };
    case 'boostReady':
      return { priority: 25, duration: RUMBLE.boostReadyDurationMs, strong: 0, weak: 0.2 };
    case 'boostCharging':
      return { priority: 15, duration: RUMBLE.lightRedDurationMs, strong: 0, weak: 0.08 };
  }
}

/**
 * Pure, browser-free controller haptics mixer.
 *
 * Keeps continuous engine vibration whisper-light (fading heavy-motor buzz out at high RPM
 * and replacing harsh redline vibration with a soft shift-point pulse) while giving discrete
 * gameplay events priority-protected, velocity-scaled tactile signatures.
 */
export class HapticsController {
  private impulseUntilMs = 0;
  private activePriority = 0;
  private lastContinuousMs = -Infinity;
  private smoothStrong = 0;
  private smoothWeak = 0;
  private wasVibrating = false;

  triggerEvent(
    event: HapticEvent,
    nowMs: number,
    options: HapticEventOptions = {},
  ): HapticCommand | null {
    const profile = buildEventProfile(event, options);
    if (nowMs < this.impulseUntilMs && profile.priority < this.activePriority) {
      return null;
    }

    const scale = RUMBLE.masterScale * (options.reducedMotion ? RUMBLE.reducedMotionScale : 1);
    const strongMagnitude = clamp(profile.strong * scale, 0, 1);
    const weakMagnitude = clamp(profile.weak * scale, 0, 1);

    if (strongMagnitude < RUMBLE.silenceThreshold && weakMagnitude < RUMBLE.silenceThreshold) {
      return null;
    }

    this.impulseUntilMs = nowMs + profile.duration;
    this.activePriority = profile.priority;
    this.lastContinuousMs = nowMs;
    this.wasVibrating = true;

    return {
      duration: profile.duration,
      strongMagnitude,
      weakMagnitude,
    };
  }

  updateContinuous(telemetry: HapticTelemetry, nowMs: number): HapticCommand | null {
    // Never interrupt or overwrite an active discrete event impulse
    if (nowMs < this.impulseUntilMs) {
      return null;
    }
    this.activePriority = 0;

    const silentState =
      telemetry.paused
      || telemetry.reducedMotion
      || telemetry.runStatus !== 'racing'
      || telemetry.stalled
      || telemetry.crashed;

    if (silentState) {
      this.smoothStrong = 0;
      this.smoothWeak = 0;
      if (this.wasVibrating) {
        this.wasVibrating = false;
        this.lastContinuousMs = nowMs;
        return { duration: 1, strongMagnitude: 0, weakMagnitude: 0 };
      }
      return null;
    }

    const elapsedMs = nowMs - this.lastContinuousMs;
    if (elapsedMs < RUMBLE.continuousIntervalMs) {
      return null;
    }
    const dtSeconds = Number.isFinite(elapsedMs)
      ? clamp(elapsedMs / 1000, 0.005, 0.25)
      : RUMBLE.continuousIntervalMs / 1000;
    this.lastContinuousMs = nowMs;

    const rpmSpan = Math.max(1, ENGINE.redlineRpm - ENGINE.idleRpm);
    const rpmNorm = clamp((telemetry.rpm - ENGINE.idleRpm) / rpmSpan, 0, 1.15);
    const clampedRpmNorm = clamp(rpmNorm, 0, 1);
    const load = clamp(telemetry.throttle, 0, 1);
    const grounded = telemetry.rearWheelGrounded || telemetry.frontWheelGrounded;
    const surfaceScale = grounded ? 1 : RUMBLE.airborneScale;

    // Heavy motor: warm low-to-mid torque thrum that fades down at high RPM so palms never buzz
    const lowBandBell = Math.sin(clampedRpmNorm * Math.PI);
    const lowBandBase = telemetry.mode === 'pro'
      ? RUMBLE.proThumpLowBandStrong
      : RUMBLE.engineLowBandStrong;
    const engineStrong = lowBandBase * (0.2 + 0.8 * load) * (0.22 + 0.78 * lowBandBell);

    // Light motor: gentle compressed engine texture + soft rhythmic shift-point cue near redline
    const rpmCurve = Math.sqrt(clampedRpmNorm) * 0.65 + clampedRpmNorm * 0.35;
    const engineWeak = RUMBLE.engineHighBandWeak * rpmCurve * (0.2 + 0.8 * load);

    const redlineRatio = telemetry.rpm / ENGINE.redlineRpm;
    let redlineWeak = 0;
    if (redlineRatio >= RUMBLE.redlineCueStartRatio && load > 0.2) {
      const redlineDepth = clamp(
        (redlineRatio - RUMBLE.redlineCueStartRatio) / (1.03 - RUMBLE.redlineCueStartRatio),
        0,
        1,
      );
      const pulse = 0.5 + 0.5 * Math.sin((nowMs / 1000) * RUMBLE.redlinePulseHz * Math.PI * 2);
      redlineWeak = RUMBLE.redlinePulseWeak * redlineDepth * pulse;
    }

    // Subtle grounded road texture & brake rotor bite
    const speedNorm = clamp(telemetry.speed / 30, 0, 1);
    const roadWeak = grounded ? RUMBLE.roadTextureMaxWeak * speedNorm * speedNorm : 0;

    const brakeFactor = grounded && telemetry.brake > 0.2 && telemetry.speed > 3
      ? clamp((telemetry.brake - 0.2) / 0.8, 0, 1) * clamp(telemetry.speed / 18, 0.3, 1)
      : 0;
    const brakeStrong = RUMBLE.brakeBiteStrong * brakeFactor;
    const brakeWeak = RUMBLE.brakeBiteWeak * brakeFactor;

    const boostStrong = telemetry.boost ? RUMBLE.boostShimmerStrong : 0;
    const boostWeak = telemetry.boost ? RUMBLE.boostShimmerWeak : 0;

    const idleQuiet = load < 0.05 && telemetry.rpm < ENGINE.idleRpm + 700 && brakeFactor === 0 && !telemetry.boost;
    const rawStrong = idleQuiet
      ? 0
      : Math.min(RUMBLE.maxContinuousStrong, engineStrong * surfaceScale + brakeStrong + boostStrong);
    const rawWeak = idleQuiet
      ? 0
      : Math.min(
          RUMBLE.maxContinuousWeak,
          (engineWeak + redlineWeak) * surfaceScale + roadWeak + brakeWeak + boostWeak,
        );

    const targetStrong = rawStrong * RUMBLE.masterScale;
    const targetWeak = rawWeak * RUMBLE.masterScale;

    const alpha = 1 - Math.exp(-RUMBLE.smoothLambda * dtSeconds);
    this.smoothStrong += (targetStrong - this.smoothStrong) * alpha;
    this.smoothWeak += (targetWeak - this.smoothWeak) * alpha;

    if (
      this.smoothStrong < RUMBLE.silenceThreshold
      && this.smoothWeak < RUMBLE.silenceThreshold
    ) {
      if (targetStrong < RUMBLE.silenceThreshold && targetWeak < RUMBLE.silenceThreshold) {
        this.smoothStrong = 0;
        this.smoothWeak = 0;
      }
      if (this.wasVibrating) {
        this.wasVibrating = false;
        return { duration: 1, strongMagnitude: 0, weakMagnitude: 0 };
      }
      return null;
    }

    this.wasVibrating = true;
    return {
      duration: RUMBLE.continuousDurationMs,
      strongMagnitude: clamp(this.smoothStrong, 0, 1),
      weakMagnitude: clamp(this.smoothWeak, 0, 1),
    };
  }

  reset(): void {
    this.impulseUntilMs = 0;
    this.activePriority = 0;
    this.lastContinuousMs = -Infinity;
    this.smoothStrong = 0;
    this.smoothWeak = 0;
    this.wasVibrating = false;
  }
}
