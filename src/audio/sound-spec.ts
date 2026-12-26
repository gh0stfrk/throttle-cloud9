export type AudioBusId = 'critical' | 'sfx' | 'vehicle' | 'ambience' | 'music' | 'ui';

export type SoundCue =
  | 'shift'
  | 'clutchPull'
  | 'clutchRelease'
  | 'landing'
  | 'cleanLanding'
  | 'crash'
  | 'wheelie'
  | 'checkpoint'
  | 'finish'
  | 'firework'
  | 'lightRed'
  | 'lightGreen'
  | 'falseStart'
  | 'boostReady'
  | 'timeout'
  | 'boost'
  | 'decelPop'
  | 'uiNav'
  | 'uiConfirm'
  | 'uiBack'
  | 'uiMode';

export interface BusSpec {
  readonly id: AudioBusId;
  readonly priority: number;
  readonly baseGain: number;
  readonly maxVoices: number;
  /** Target multiplier when a pause/menu modal is open (1 = unaffected). */
  readonly modalGainScale: number;
}

export interface DuckRule {
  readonly targetBus: AudioBusId;
  /** Attenuation in decibels (negative value, e.g., -10 dB). */
  readonly duckDb: number;
  readonly holdSeconds: number;
  readonly releaseSeconds: number;
}

export interface CueSpec {
  readonly cue: SoundCue;
  readonly bus: AudioBusId;
  readonly priority: number;
  readonly durationSeconds: number;
  readonly variationCount: number;
  /** Fractional pitch jitter (+/- range, e.g. 0.05 means +/-5%). */
  readonly pitchJitter: number;
  /** Minimum interval between triggers to prevent machine-gun artifacts. */
  readonly minCooldownSeconds: number;
  readonly duckRules: readonly DuckRule[];
}

export const AUDIO_BUSES: Record<AudioBusId, BusSpec> = {
  critical: {
    id: 'critical',
    priority: 100,
    baseGain: 0.95,
    maxVoices: 4,
    modalGainScale: 0.9,
  },
  sfx: {
    id: 'sfx',
    priority: 80,
    baseGain: 0.85,
    maxVoices: 8,
    modalGainScale: 0.5,
  },
  vehicle: {
    id: 'vehicle',
    priority: 70,
    baseGain: 0.82,
    maxVoices: 6,
    modalGainScale: 0.14,
  },
  ui: {
    id: 'ui',
    priority: 65,
    baseGain: 0.65,
    maxVoices: 4,
    modalGainScale: 1.0,
  },
  music: {
    id: 'music',
    priority: 50,
    baseGain: 0.42,
    maxVoices: 10,
    modalGainScale: 0.52,
  },
  ambience: {
    id: 'ambience',
    priority: 40,
    baseGain: 0.55,
    maxVoices: 4,
    modalGainScale: 0.22,
  },
};

export const CUE_SPECS: Record<SoundCue, CueSpec> = {
  crash: {
    cue: 'crash',
    bus: 'critical',
    priority: 100,
    durationSeconds: 0.65,
    variationCount: 4,
    pitchJitter: 0.06,
    minCooldownSeconds: 0.18,
    duckRules: [
      { targetBus: 'music', duckDb: -11, holdSeconds: 0.22, releaseSeconds: 0.55 },
      { targetBus: 'ambience', duckDb: -9, holdSeconds: 0.18, releaseSeconds: 0.45 },
      { targetBus: 'vehicle', duckDb: -7, holdSeconds: 0.16, releaseSeconds: 0.40 },
    ],
  },
  finish: {
    cue: 'finish',
    bus: 'critical',
    priority: 98,
    durationSeconds: 1.15,
    variationCount: 2,
    pitchJitter: 0.015,
    minCooldownSeconds: 0.5,
    duckRules: [
      { targetBus: 'music', duckDb: -8, holdSeconds: 0.45, releaseSeconds: 0.65 },
      { targetBus: 'vehicle', duckDb: -5, holdSeconds: 0.35, releaseSeconds: 0.5 },
      { targetBus: 'ambience', duckDb: -6, holdSeconds: 0.35, releaseSeconds: 0.5 },
    ],
  },
  lightRed: {
    cue: 'lightRed',
    bus: 'critical',
    priority: 90,
    durationSeconds: 0.16,
    variationCount: 1,
    pitchJitter: 0,
    minCooldownSeconds: 0.1,
    duckRules: [{ targetBus: 'music', duckDb: -4, holdSeconds: 0.1, releaseSeconds: 0.3 }],
  },
  lightGreen: {
    cue: 'lightGreen',
    bus: 'critical',
    priority: 95,
    durationSeconds: 0.5,
    variationCount: 1,
    pitchJitter: 0,
    minCooldownSeconds: 0.2,
    duckRules: [{ targetBus: 'music', duckDb: -6, holdSeconds: 0.2, releaseSeconds: 0.4 }],
  },
  falseStart: {
    cue: 'falseStart',
    bus: 'critical',
    priority: 96,
    durationSeconds: 0.45,
    variationCount: 1,
    pitchJitter: 0,
    minCooldownSeconds: 0.3,
    duckRules: [{ targetBus: 'music', duckDb: -6, holdSeconds: 0.2, releaseSeconds: 0.4 }],
  },
  boostReady: {
    cue: 'boostReady',
    bus: 'ui',
    priority: 55,
    durationSeconds: 0.25,
    variationCount: 1,
    pitchJitter: 0.02,
    minCooldownSeconds: 0.3,
    duckRules: [],
  },
  firework: {
    cue: 'firework',
    bus: 'sfx',
    priority: 62,
    durationSeconds: 1.2,
    variationCount: 3,
    pitchJitter: 0.09,
    minCooldownSeconds: 0.12,
    duckRules: [
      { targetBus: 'music', duckDb: -3, holdSeconds: 0.12, releaseSeconds: 0.4 },
    ],
  },
  timeout: {
    cue: 'timeout',
    bus: 'critical',
    priority: 96,
    durationSeconds: 0.8,
    variationCount: 2,
    pitchJitter: 0.02,
    minCooldownSeconds: 0.5,
    duckRules: [
      { targetBus: 'music', duckDb: -9, holdSeconds: 0.35, releaseSeconds: 0.55 },
      { targetBus: 'vehicle', duckDb: -6, holdSeconds: 0.3, releaseSeconds: 0.45 },
    ],
  },
  cleanLanding: {
    cue: 'cleanLanding',
    bus: 'critical',
    priority: 90,
    durationSeconds: 0.48,
    variationCount: 4,
    pitchJitter: 0.035,
    minCooldownSeconds: 0.14,
    duckRules: [
      { targetBus: 'music', duckDb: -4.5, holdSeconds: 0.1, releaseSeconds: 0.32 },
      { targetBus: 'ambience', duckDb: -3.5, holdSeconds: 0.08, releaseSeconds: 0.25 },
    ],
  },
  landing: {
    cue: 'landing',
    bus: 'sfx',
    priority: 82,
    durationSeconds: 0.34,
    variationCount: 5,
    pitchJitter: 0.06,
    minCooldownSeconds: 0.1,
    duckRules: [
      { targetBus: 'music', duckDb: -3, holdSeconds: 0.06, releaseSeconds: 0.24 },
      { targetBus: 'ambience', duckDb: -3, holdSeconds: 0.06, releaseSeconds: 0.22 },
    ],
  },
  shift: {
    cue: 'shift',
    bus: 'sfx',
    priority: 76,
    durationSeconds: 0.18,
    variationCount: 5,
    pitchJitter: 0.05,
    minCooldownSeconds: 0.05,
    duckRules: [
      { targetBus: 'vehicle', duckDb: -2.2, holdSeconds: 0.03, releaseSeconds: 0.1 },
    ],
  },
  clutchPull: {
    cue: 'clutchPull',
    bus: 'sfx',
    priority: 74,
    durationSeconds: 0.13,
    variationCount: 4,
    pitchJitter: 0.045,
    minCooldownSeconds: 0.055,
    duckRules: [
      { targetBus: 'vehicle', duckDb: -1.4, holdSeconds: 0.02, releaseSeconds: 0.08 },
    ],
  },
  clutchRelease: {
    cue: 'clutchRelease',
    bus: 'sfx',
    priority: 77,
    durationSeconds: 0.16,
    variationCount: 4,
    pitchJitter: 0.045,
    minCooldownSeconds: 0.055,
    duckRules: [
      { targetBus: 'vehicle', duckDb: -2.0, holdSeconds: 0.03, releaseSeconds: 0.1 },
    ],
  },
  checkpoint: {
    cue: 'checkpoint',
    bus: 'sfx',
    priority: 84,
    durationSeconds: 0.42,
    variationCount: 3,
    pitchJitter: 0.025,
    minCooldownSeconds: 0.25,
    duckRules: [
      { targetBus: 'music', duckDb: -3.5, holdSeconds: 0.08, releaseSeconds: 0.25 },
    ],
  },
  wheelie: {
    cue: 'wheelie',
    bus: 'sfx',
    priority: 78,
    durationSeconds: 0.36,
    variationCount: 4,
    pitchJitter: 0.04,
    minCooldownSeconds: 0.3,
    duckRules: [
      { targetBus: 'music', duckDb: -2.5, holdSeconds: 0.06, releaseSeconds: 0.2 },
    ],
  },
  boost: {
    cue: 'boost',
    bus: 'sfx',
    priority: 80,
    durationSeconds: 0.4,
    variationCount: 4,
    pitchJitter: 0.05,
    minCooldownSeconds: 0.22,
    duckRules: [
      { targetBus: 'music', duckDb: -3, holdSeconds: 0.08, releaseSeconds: 0.25 },
    ],
  },
  decelPop: {
    cue: 'decelPop',
    bus: 'vehicle',
    priority: 58,
    durationSeconds: 0.14,
    variationCount: 5,
    pitchJitter: 0.08,
    minCooldownSeconds: 0.09,
    duckRules: [],
  },
  uiNav: {
    cue: 'uiNav',
    bus: 'ui',
    priority: 60,
    durationSeconds: 0.07,
    variationCount: 4,
    pitchJitter: 0.04,
    minCooldownSeconds: 0.035,
    duckRules: [],
  },
  uiConfirm: {
    cue: 'uiConfirm',
    bus: 'ui',
    priority: 68,
    durationSeconds: 0.16,
    variationCount: 3,
    pitchJitter: 0.03,
    minCooldownSeconds: 0.05,
    duckRules: [],
  },
  uiBack: {
    cue: 'uiBack',
    bus: 'ui',
    priority: 65,
    durationSeconds: 0.12,
    variationCount: 3,
    pitchJitter: 0.035,
    minCooldownSeconds: 0.05,
    duckRules: [],
  },
  uiMode: {
    cue: 'uiMode',
    bus: 'ui',
    priority: 68,
    durationSeconds: 0.2,
    variationCount: 3,
    pitchJitter: 0.03,
    minCooldownSeconds: 0.08,
    duckRules: [],
  },
};

export function dbToGain(db: number): number {
  return Math.pow(10, db / 20);
}
