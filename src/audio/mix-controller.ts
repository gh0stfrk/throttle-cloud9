import { AUDIO, ENGINE } from '../config';
import {
  AUDIO_BUSES,
  CUE_SPECS,
  dbToGain,
  type AudioBusId,
  type SoundCue,
} from './sound-spec';

export interface AudioTelemetry {
  readonly rpm: number;
  readonly throttle: number;
  readonly brake: number;
  readonly clutch: number;
  readonly gear: number;
  readonly speed: number;
  readonly lean: number;
  readonly rearWheelGrounded: boolean;
  readonly frontWheelGrounded: boolean;
  readonly airClearanceMeters: number;
  readonly wheelie: boolean;
  readonly crashed: boolean;
  readonly stalled: boolean;
  readonly boost: boolean;
  readonly runStatus: 'racing' | 'finished' | 'timeout';
  readonly modalOpen: boolean;
  readonly cleanLandingStreak: number;
}

export interface EngineSynthParams {
  readonly firingHz: number;
  readonly subGain: number;
  readonly fundamentalGain: number;
  readonly harmonic2Gain: number;
  readonly harmonic3Gain: number;
  readonly filterCutoffHz: number;
  readonly formantHz: number;
  readonly driveAmount: number;
  readonly limiterActive: boolean;
  readonly limiterStutterGain: number;
  readonly mechanicalWhineHz: number;
  readonly mechanicalWhineGain: number;
  readonly boostGain: number;
  readonly boostPitchHz: number;
  readonly masterEngineGain: number;
  readonly triggerDecelPop: boolean;
}

export interface EnvironmentAudioParams {
  readonly tireRumbleGain: number;
  readonly tireRumbleHz: number;
  readonly brakeSquealGain: number;
  readonly brakeSquealHz: number;
  readonly windGain: number;
  readonly windCutoffHz: number;
  readonly arenaAmbienceGain: number;
  readonly spatialPan: number;
}

export interface AdaptiveMusicParams {
  readonly intensity: number;
  readonly padGain: number;
  readonly bassGain: number;
  readonly percussionGain: number;
  readonly leadGain: number;
  readonly filterCutoffHz: number;
}

export interface MixFrameState {
  readonly busGains: Record<AudioBusId, number>;
  readonly vehicleModalCutoffHz: number;
  readonly engine: EngineSynthParams;
  readonly environment: EnvironmentAudioParams;
  readonly music: AdaptiveMusicParams;
}

export interface AllocatedVoice {
  readonly id: number;
  readonly cue: SoundCue;
  readonly bus: AudioBusId;
  readonly priority: number;
  readonly variationIndex: number;
  readonly pitchMultiplier: number;
  readonly startedAt: number;
  readonly endsAt: number;
  readonly stolenVoiceId: number | null;
}

interface DuckEnvelope {
  targetBus: AudioBusId;
  duckGain: number;
  holdRemaining: number;
  releaseSeconds: number;
  releaseElapsed: number;
}

/**
 * Pure voice pool manager with per-bus caps, global cap, priority-based voice stealing,
 * non-repeating round-robin variation selection, pitch jitter, and cooldown gating.
 */
export class VoiceAllocator {
  private readonly voices: AllocatedVoice[] = [];
  private readonly lastVariation = new Map<SoundCue, number>();
  private readonly lastTriggerTime = new Map<SoundCue, number>();
  private nextVoiceId = 1;
  private readonly maxTotalVoices: number;

  constructor(maxTotalVoices: number = AUDIO.maxTotalVoices) {
    this.maxTotalVoices = maxTotalVoices;
  }

  get activeCount(): number {
    return this.voices.length;
  }

  activeCountForBus(bus: AudioBusId): number {
    let count = 0;
    for (const v of this.voices) {
      if (v.bus === bus) count += 1;
    }
    return count;
  }

  prune(nowSeconds: number): void {
    for (let i = this.voices.length - 1; i >= 0; i--) {
      if (this.voices[i].endsAt <= nowSeconds) {
        this.voices.splice(i, 1);
      }
    }
  }

  reset(): void {
    this.voices.length = 0;
    this.lastTriggerTime.clear();
  }

  allocate(
    cue: SoundCue,
    nowSeconds: number,
    rng: () => number = Math.random,
  ): AllocatedVoice | null {
    this.prune(nowSeconds);
    const spec = CUE_SPECS[cue];
    const busSpec = AUDIO_BUSES[spec.bus];

    const lastAt = this.lastTriggerTime.get(cue);
    if (lastAt !== undefined && nowSeconds - lastAt < spec.minCooldownSeconds) {
      return null;
    }

    let stolenVoiceId: number | null = null;

    // Enforce per-bus cap via priority-based stealing
    if (this.activeCountForBus(spec.bus) >= busSpec.maxVoices) {
      const victimIndex = this.findStealCandidate(spec.priority, spec.bus);
      if (victimIndex < 0) return null;
      stolenVoiceId = this.voices[victimIndex].id;
      this.voices.splice(victimIndex, 1);
    }

    // Enforce global voice cap via priority-based stealing
    if (this.voices.length >= this.maxTotalVoices) {
      const victimIndex = this.findStealCandidate(spec.priority, null);
      if (victimIndex < 0) return null;
      stolenVoiceId = this.voices[victimIndex].id;
      this.voices.splice(victimIndex, 1);
    }

    const variationIndex = this.pickVariation(cue, spec.variationCount, rng);
    const jitterOffset = (rng() * 2 - 1) * spec.pitchJitter;
    const pitchMultiplier = Math.max(0.75, Math.min(1.35, 1 + jitterOffset));

    const voice: AllocatedVoice = {
      id: this.nextVoiceId++,
      cue,
      bus: spec.bus,
      priority: spec.priority,
      variationIndex,
      pitchMultiplier,
      startedAt: nowSeconds,
      endsAt: nowSeconds + spec.durationSeconds,
      stolenVoiceId,
    };

    this.voices.push(voice);
    this.lastTriggerTime.set(cue, nowSeconds);
    return voice;
  }

  private findStealCandidate(incomingPriority: number, busFilter: AudioBusId | null): number {
    let bestIndex = -1;
    let lowestPriority = Infinity;
    let oldestStart = Infinity;

    for (let i = 0; i < this.voices.length; i++) {
      const v = this.voices[i];
      if (busFilter !== null && v.bus !== busFilter) continue;
      if (v.priority > incomingPriority) continue;

      if (
        v.priority < lowestPriority
        || (v.priority === lowestPriority && v.startedAt < oldestStart)
      ) {
        lowestPriority = v.priority;
        oldestStart = v.startedAt;
        bestIndex = i;
      }
    }

    return bestIndex;
  }

  private pickVariation(cue: SoundCue, count: number, rng: () => number): number {
    if (count <= 1) return 0;
    const prev = this.lastVariation.get(cue);
    let idx = Math.floor(rng() * count) % count;
    if (prev !== undefined && idx === prev) {
      idx = (idx + 1) % count;
    }
    this.lastVariation.set(cue, idx);
    return idx;
  }
}

/**
 * Pure, browser-free audio mix & reactive parameter brain.
 * Computes priority bus ducking, realistic powertrain synthesis parameters,
 * surface/aero ambience, and adaptive vertical music layers.
 */
export class MixController {
  readonly voices = new VoiceAllocator();

  private readonly ducks: DuckEnvelope[] = [];
  private readonly smoothBusGains: Record<AudioBusId, number> = {
    critical: AUDIO_BUSES.critical.baseGain,
    sfx: AUDIO_BUSES.sfx.baseGain,
    vehicle: AUDIO_BUSES.vehicle.baseGain,
    ui: AUDIO_BUSES.ui.baseGain,
    music: AUDIO_BUSES.music.baseGain,
    ambience: AUDIO_BUSES.ambience.baseGain,
  };

  private timeSeconds = 0;
  private prevThrottle = 0;
  private decelPopCooldown = 0;
  private smoothIntensity = 0.15;
  private smoothModalBlend = 0;
  private smoothPan = 0;
  private muted = false;
  private musicEnabled = true;

  get isMuted(): boolean {
    return this.muted;
  }

  get isMusicEnabled(): boolean {
    return this.musicEnabled;
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    return this.muted;
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
  }

  toggleMusic(): boolean {
    this.musicEnabled = !this.musicEnabled;
    return this.musicEnabled;
  }

  setMusicEnabled(enabled: boolean): void {
    this.musicEnabled = enabled;
  }

  reset(): void {
    this.voices.reset();
    this.ducks.length = 0;
    this.prevThrottle = 0;
    this.decelPopCooldown = 0;
    this.smoothIntensity = 0.15;
    this.smoothPan = 0;
  }

  /**
   * Registers a cue trigger: allocates a voice (respecting caps/priority/variation)
   * and activates any bus ducking rules defined for that cue.
   */
  triggerCue(cue: SoundCue, rng: () => number = Math.random): AllocatedVoice | null {
    const voice = this.voices.allocate(cue, this.timeSeconds, rng);
    if (!voice) return null;

    const spec = CUE_SPECS[cue];
    for (const rule of spec.duckRules) {
      this.ducks.push({
        targetBus: rule.targetBus,
        duckGain: dbToGain(rule.duckDb),
        holdRemaining: rule.holdSeconds,
        releaseSeconds: rule.releaseSeconds,
        releaseElapsed: 0,
      });
    }
    return voice;
  }

  update(telemetry: AudioTelemetry, dtSeconds: number): MixFrameState {
    const dt = Math.max(0, Math.min(0.05, dtSeconds));
    this.timeSeconds += dt;
    this.voices.prune(this.timeSeconds);

    if (this.decelPopCooldown > 0) {
      this.decelPopCooldown = Math.max(0, this.decelPopCooldown - dt);
    }

    // 1. Advance priority ducking envelopes
    const busDuckMultiplier: Record<AudioBusId, number> = {
      critical: 1,
      sfx: 1,
      vehicle: 1,
      ui: 1,
      music: 1,
      ambience: 1,
    };

    for (let i = this.ducks.length - 1; i >= 0; i--) {
      const duck = this.ducks[i];
      let currentMult = duck.duckGain;
      if (duck.holdRemaining > 0) {
        duck.holdRemaining = Math.max(0, duck.holdRemaining - dt);
      } else {
        duck.releaseElapsed += dt;
        const progress = duck.releaseSeconds > 0
          ? clamp(duck.releaseElapsed / duck.releaseSeconds, 0, 1)
          : 1;
        // Ease-out curve back to unity gain
        const eased = 1 - Math.pow(1 - progress, 2);
        currentMult = duck.duckGain + (1 - duck.duckGain) * eased;
        if (progress >= 1) {
          this.ducks.splice(i, 1);
          continue;
        }
      }
      busDuckMultiplier[duck.targetBus] = Math.min(busDuckMultiplier[duck.targetBus], currentMult);
    }

    // 2. Smooth modal pause blend (menu open softens riding buses while keeping UI crisp)
    const modalTarget = telemetry.modalOpen ? 1 : 0;
    const modalAlpha = 1 - Math.exp(-10 * dt);
    this.smoothModalBlend += (modalTarget - this.smoothModalBlend) * modalAlpha;

    // Compute final smoothed bus gains
    const busIds: readonly AudioBusId[] = ['critical', 'sfx', 'vehicle', 'ui', 'music', 'ambience'];
    const busGains = {} as Record<AudioBusId, number>;
    for (const id of busIds) {
      const spec = AUDIO_BUSES[id];
      const modalScale = 1 + (spec.modalGainScale - 1) * this.smoothModalBlend;
      const musicToggle = id === 'music' && !this.musicEnabled ? 0 : 1;
      const target = this.muted ? 0 : spec.baseGain * busDuckMultiplier[id] * modalScale * musicToggle;
      // Fast attack when ducking down, smooth release when recovering
      const lambda = target < this.smoothBusGains[id] ? 32 : 9;
      const alpha = dt === 0 ? 1 : 1 - Math.exp(-lambda * dt);
      this.smoothBusGains[id] += (target - this.smoothBusGains[id]) * alpha;
      busGains[id] = this.smoothBusGains[id];
    }

    const vehicleModalCutoffHz = 18000 - (18000 - 680) * this.smoothModalBlend;

    // 3. Multi-harmonic motorcycle powertrain synthesis parameters
    const rpmNorm = clamp(telemetry.rpm / ENGINE.limiterCutRpm, 0, 1);
    const throttle = clamp(telemetry.throttle, 0, 1);
    const gearNorm = clamp((telemetry.gear - 1) / 5, 0, 1);

    // Non-linear sportbike firing pitch curve: meaty low-end growl + screaming top-end
    const firingHz = AUDIO.engineBaseHz + Math.pow(rpmNorm, 1.12) * AUDIO.engineMaxHz;
    const loadFactor = 0.3 + throttle * 0.7;

    const subGain = (0.34 - rpmNorm * 0.14) * (0.65 + throttle * 0.35);
    const fundamentalGain = 0.36 + loadFactor * 0.24;
    const harmonic2Gain = (0.14 + rpmNorm * 0.32) * loadFactor;
    const harmonic3Gain = clamp((rpmNorm - 0.38) / 0.62, 0, 1) * (0.28 + throttle * 0.18);

    const filterCutoffHz = AUDIO.engineFilterClosedHz
      + (AUDIO.engineFilterOpenHz - AUDIO.engineFilterClosedHz)
      * clamp(throttle * 0.65 + rpmNorm * 0.45, 0, 1);
    const formantHz = AUDIO.engineFormantMinHz
      + (AUDIO.engineFormantMaxHz - AUDIO.engineFormantMinHz) * (0.35 * throttle + 0.65 * rpmNorm);
    const driveAmount = 0.2 + throttle * 0.45 + rpmNorm * 0.35;

    const limiterActive = !telemetry.stalled && telemetry.rpm >= ENGINE.redlineRpm;
    const limiterPhase = Math.sin(this.timeSeconds * AUDIO.limiterStutterHz * Math.PI * 2);
    const limiterStutterGain = limiterActive ? (limiterPhase > 0 ? 1.0 : 0.22) : 1.0;

    // Detect off-throttle exhaust decel crackle/pop when snapping off WOT at high RPM
    const throttleDrop = this.prevThrottle - throttle;
    const triggerDecelPop = !telemetry.stalled
      && !telemetry.crashed
      && !telemetry.modalOpen
      && this.decelPopCooldown <= 0
      && telemetry.rpm >= AUDIO.decelPopMinRpm
      && throttleDrop >= AUDIO.decelPopThrottleDrop;
    if (triggerDecelPop) {
      this.decelPopCooldown = AUDIO.decelPopCooldownSeconds;
    }
    this.prevThrottle = throttle;

    const speedNorm = clamp(telemetry.speed / AUDIO.windSpeedReference, 0, 1.3);
    const mechanicalWhineHz = 280 + speedNorm * 640 + gearNorm * 160;
    const mechanicalWhineGain = telemetry.stalled
      ? 0
      : clamp(speedNorm * 0.08 * (0.5 + throttle * 0.5), 0, 0.09);

    const boostActive = telemetry.boost && !telemetry.crashed && telemetry.runStatus === 'racing';
    const boostGain = boostActive ? 0.22 : 0;
    const boostPitchHz = 420 + rpmNorm * 580;

    const masterEngineGain = telemetry.stalled
      ? 0.002
      : (telemetry.crashed ? 0.06 : (0.14 + throttle * 0.22 + rpmNorm * 0.14)) * limiterStutterGain;

    // 4. Surface, brakes, wind, and subtle spatial pan
    const grounded = telemetry.rearWheelGrounded || telemetry.frontWheelGrounded;
    const airborne = !grounded;
    const tireSpeedNorm = clamp(telemetry.speed / AUDIO.tireSpeedReference, 0, 1.2);
    const tireRumbleGain = grounded ? clamp(tireSpeedNorm * 0.26, 0, 0.3) : 0;
    const tireRumbleHz = 110 + tireSpeedNorm * 340;

    const brakeActive = grounded && telemetry.brake > 0.18 && telemetry.speed > 4;
    const brakeSquealGain = brakeActive
      ? clamp(telemetry.brake * clamp(telemetry.speed / 24, 0, 1) * 0.14, 0, 0.16)
      : 0;
    const brakeSquealHz = 1150 + clamp(telemetry.speed / 30, 0, 1) * 950;

    const airBoost = airborne ? 0.12 + clamp(telemetry.airClearanceMeters / 6, 0, 0.18) : 0;
    const windGain = clamp(Math.pow(clamp(speedNorm, 0, 1.2), 1.45) * 0.28 + airBoost, 0, 0.42);
    const windCutoffHz = 360 + speedNorm * 1650 + (airborne ? 480 : 0);

    const arenaAmbienceGain = clamp(0.14 - speedNorm * 0.06, 0.05, 0.14);

    // Subtle spatial stereo pan driven by lean & forward velocity
    const targetPan = clamp(telemetry.lean * 0.18 + (airborne ? 0.06 : 0), -0.32, 0.32);
    const panAlpha = dt === 0 ? 1 : 1 - Math.exp(-8 * dt);
    this.smoothPan += (targetPan - this.smoothPan) * panAlpha;

    // 5. Adaptive vertical music layers (pad, bass, percussion, lead)
    let rawIntensity = 0.12;
    if (telemetry.runStatus === 'finished') {
      rawIntensity = 0.42;
    } else if (telemetry.runStatus === 'timeout') {
      rawIntensity = 0.1;
    } else if (telemetry.crashed) {
      rawIntensity = 0.16;
    } else {
      rawIntensity = 0.16
        + clamp(speedNorm, 0, 1) * 0.48
        + (telemetry.wheelie ? 0.16 : 0)
        + (airborne ? 0.14 : 0)
        + (telemetry.boost ? 0.14 : 0)
        + Math.min(0.15, telemetry.cleanLandingStreak * 0.05);
    }
    rawIntensity = clamp(rawIntensity, 0, 1);

    const intensityLambda = rawIntensity > this.smoothIntensity ? 2.4 : 1.4;
    const intensityAlpha = dt === 0 ? 1 : 1 - Math.exp(-intensityLambda * dt);
    this.smoothIntensity += (rawIntensity - this.smoothIntensity) * intensityAlpha;

    const padGain = 0.38 - this.smoothIntensity * 0.08;
    const bassGain = clamp((this.smoothIntensity - 0.12) / 0.38, 0.12, 1) * 0.48;
    const percussionGain = telemetry.crashed || telemetry.modalOpen
      ? 0.04
      : clamp((this.smoothIntensity - 0.28) / 0.38, 0, 1) * 0.45;
    const leadGain = telemetry.crashed || telemetry.modalOpen
      ? 0
      : clamp((this.smoothIntensity - 0.56) / 0.34, 0, 1) * 0.34;
    const musicCutoffHz = telemetry.modalOpen
      ? 920
      : 1400 + this.smoothIntensity * 5800 + (airborne ? 1200 : 0);

    return {
      busGains,
      vehicleModalCutoffHz,
      engine: {
        firingHz,
        subGain,
        fundamentalGain,
        harmonic2Gain,
        harmonic3Gain,
        filterCutoffHz,
        formantHz,
        driveAmount,
        limiterActive,
        limiterStutterGain,
        mechanicalWhineHz,
        mechanicalWhineGain,
        boostGain,
        boostPitchHz,
        masterEngineGain,
        triggerDecelPop,
      },
      environment: {
        tireRumbleGain,
        tireRumbleHz,
        brakeSquealGain,
        brakeSquealHz,
        windGain,
        windCutoffHz,
        arenaAmbienceGain,
        spatialPan: this.smoothPan,
      },
      music: {
        intensity: this.smoothIntensity,
        padGain,
        bassGain,
        percussionGain,
        leadGain,
        filterCutoffHz: musicCutoffHz,
      },
    };
  }
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}
