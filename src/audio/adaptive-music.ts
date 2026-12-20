import { AUDIO } from '../config';
import type { AdaptiveMusicParams } from './mix-controller';
import type { SharedAudioBuffers } from './noise-buffers';

// D minor / Dorian motorsport chord progression (4 bars x 16 steps = 64 steps)
// Bar 0: Dm, Bar 1: Bb, Bar 2: C, Bar 3: Am
const BASS_ROOTS_HZ = [73.42, 58.27, 65.41, 55.0] as const; // D2, Bb1, C2, A1
const PAD_CHORDS_HZ: readonly (readonly number[])[] = [
  [146.83, 220.0, 261.63], // Dm7
  [116.54, 174.61, 220.0], // Bbmaj7
  [130.81, 196.0, 261.63], // C5/9
  [110.0, 164.81, 220.0],  // Am
];
const LEAD_ARP_RATIOS = [1, 1.5, 2, 1.189, 1.5, 2, 2.378, 1.5] as const;

/**
 * Offline procedural adaptive vertical-layer music engine.
 * Runs a 16th-note lookahead scheduler driving 4 independent vertical stems:
 * - pad (always-on dark-arena synth bed)
 * - bass (driving 16th-note analog bassline)
 * - percussion (tight kick + crisp hi-hat groove)
 * - lead (energetic neon arpeggio that blooms at high speed / air / streaks)
 *
 * Layer gains and master music filter are smoothly modulated in real time by MixController.
 */
export class AdaptiveMusicEngine {
  private readonly context: AudioContext;
  private readonly buffers: SharedAudioBuffers;
  private readonly musicFilter: BiquadFilterNode;
  private readonly padBus: GainNode;
  private readonly bassBus: GainNode;
  private readonly percBus: GainNode;
  private readonly leadBus: GainNode;

  private stepIndex = 0;
  private nextStepTime = 0;
  private started = false;
  private lastParams: AdaptiveMusicParams = {
    intensity: 0.15,
    padGain: 0.35,
    bassGain: 0.1,
    percussionGain: 0,
    leadGain: 0,
    filterCutoffHz: 1800,
  };

  constructor(
    context: AudioContext,
    buffers: SharedAudioBuffers,
    musicBus: AudioNode,
  ) {
    this.context = context;
    this.buffers = buffers;

    this.musicFilter = context.createBiquadFilter();
    this.musicFilter.type = 'lowpass';
    this.musicFilter.frequency.value = 1800;
    this.musicFilter.Q.value = 0.8;
    this.musicFilter.connect(musicBus);

    this.padBus = context.createGain();
    this.bassBus = context.createGain();
    this.percBus = context.createGain();
    this.leadBus = context.createGain();

    this.padBus.gain.value = 0.25;
    this.bassBus.gain.value = 0.08;
    this.percBus.gain.value = 0.001;
    this.leadBus.gain.value = 0.001;

    this.padBus.connect(this.musicFilter);
    this.bassBus.connect(this.musicFilter);
    this.percBus.connect(this.musicFilter);
    this.leadBus.connect(this.musicFilter);
  }

  update(params: AdaptiveMusicParams, enabled: boolean): void {
    this.lastParams = params;
    const now = this.context.currentTime;

    this.padBus.gain.setTargetAtTime(enabled ? params.padGain : 0.0001, now, 0.18);
    this.bassBus.gain.setTargetAtTime(enabled ? params.bassGain : 0.0001, now, 0.14);
    this.percBus.gain.setTargetAtTime(enabled ? params.percussionGain : 0.0001, now, 0.12);
    this.leadBus.gain.setTargetAtTime(enabled ? params.leadGain : 0.0001, now, 0.15);
    this.musicFilter.frequency.setTargetAtTime(params.filterCutoffHz, now, 0.12);

    if (!enabled || this.context.state !== 'running') {
      this.started = false;
      return;
    }

    const stepDuration = 60 / AUDIO.musicBpm / 4; // 16th note
    if (!this.started || this.nextStepTime < now - 0.2) {
      this.started = true;
      this.nextStepTime = now + 0.03;
    }

    const lookaheadSeconds = 0.14;
    while (this.nextStepTime < now + lookaheadSeconds) {
      this.scheduleStep(this.stepIndex, this.nextStepTime, stepDuration);
      this.nextStepTime += stepDuration;
      this.stepIndex = (this.stepIndex + 1) % 64;
    }
  }

  private scheduleStep(step: number, time: number, stepDur: number): void {
    const bar = Math.floor(step / 16) % 4;
    const beatStep = step % 16;
    const rootHz = BASS_ROOTS_HZ[bar];

    // Layer 1: Warm dark-arena pad retriggered cleanly on bar lines
    if (beatStep === 0 && this.lastParams.padGain > 0.01) {
      const chord = PAD_CHORDS_HZ[bar];
      const padDuration = stepDur * 16.5;
      for (const hz of chord) {
        this.schedulePadVoice(hz, time, padDuration);
      }
    }

    // Layer 2: Driving 16th-note synth bass with octave accents
    if (this.lastParams.bassGain > 0.02) {
      const isOffbeatAccent = beatStep % 4 === 2;
      const bassHz = isOffbeatAccent ? rootHz * 2 : rootHz;
      const accent = beatStep % 4 === 0 ? 1.0 : 0.72;
      this.scheduleBassNote(bassHz, time, stepDur * 0.85, accent);
    }

    // Layer 3: Percussion (kick on 4-on-the-floor + crisp hi-hats + snare clap on 4 & 12)
    if (this.lastParams.percussionGain > 0.03) {
      if (beatStep % 4 === 0) {
        this.scheduleKick(time);
      }
      if (beatStep === 4 || beatStep === 12) {
        this.scheduleSnare(time);
      }
      if (beatStep % 2 === 1) {
        this.scheduleHat(time, beatStep % 4 === 3 ? 0.14 : 0.08);
      }
    }

    // Layer 4: High-energy neon arpeggio lead
    if (this.lastParams.leadGain > 0.02 && beatStep % 2 === 0) {
      const arpIdx = (beatStep / 2) % LEAD_ARP_RATIOS.length;
      const leadHz = rootHz * 4 * LEAD_ARP_RATIOS[arpIdx];
      this.scheduleLeadNote(leadHz, time, stepDur * 1.4);
    }
  }

  private schedulePadVoice(hz: number, time: number, duration: number): void {
    const osc = this.context.createOscillator();
    const gain = this.context.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(hz, time);
    osc.detune.setValueAtTime((Math.random() - 0.5) * 6, time);
    gain.gain.setValueAtTime(0.001, time);
    gain.gain.linearRampToValueAtTime(0.075, time + 0.25);
    gain.gain.setValueAtTime(0.07, time + duration - 0.3);
    gain.gain.exponentialRampToValueAtTime(0.001, time + duration);
    osc.connect(gain);
    gain.connect(this.padBus);
    osc.start(time);
    osc.stop(time + duration + 0.02);
  }

  private scheduleBassNote(hz: number, time: number, duration: number, accent: number): void {
    const osc = this.context.createOscillator();
    const filter = this.context.createBiquadFilter();
    const gain = this.context.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(hz, time);
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(620 * accent + 180, time);
    filter.frequency.exponentialRampToValueAtTime(160, time + duration);
    gain.gain.setValueAtTime(0.14 * accent, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + duration);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.bassBus);
    osc.start(time);
    osc.stop(time + duration + 0.015);
  }

  private scheduleKick(time: number): void {
    const osc = this.context.createOscillator();
    const gain = this.context.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(130, time);
    osc.frequency.exponentialRampToValueAtTime(42, time + 0.11);
    gain.gain.setValueAtTime(0.28, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.14);
    osc.connect(gain);
    gain.connect(this.percBus);
    osc.start(time);
    osc.stop(time + 0.16);
  }

  private scheduleSnare(time: number): void {
    const src = this.context.createBufferSource();
    src.buffer = this.buffers.whiteNoise;
    const filter = this.context.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1950, time);
    filter.Q.value = 1.4;
    const gain = this.context.createGain();
    gain.gain.setValueAtTime(0.14, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.1);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.percBus);
    src.start(time, Math.random() * 0.6, 0.11);
  }

  private scheduleHat(time: number, level: number): void {
    const src = this.context.createBufferSource();
    src.buffer = this.buffers.whiteNoise;
    const filter = this.context.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.setValueAtTime(6800, time);
    const gain = this.context.createGain();
    gain.gain.setValueAtTime(level, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.045);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.percBus);
    src.start(time, Math.random() * 0.8, 0.05);
  }

  private scheduleLeadNote(hz: number, time: number, duration: number): void {
    const osc = this.context.createOscillator();
    const filter = this.context.createBiquadFilter();
    const gain = this.context.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(hz, time);
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(2600, time);
    filter.frequency.exponentialRampToValueAtTime(900, time + duration);
    gain.gain.setValueAtTime(0.085, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + duration);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.leadBus);
    osc.start(time);
    osc.stop(time + duration + 0.015);
  }
}
