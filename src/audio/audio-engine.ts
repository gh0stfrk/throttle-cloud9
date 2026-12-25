import { VOLUME } from '../config';
import { AdaptiveMusicEngine } from './adaptive-music';
import { EngineAndEnvSynth } from './engine-synth';
import { MixController, type AudioTelemetry } from './mix-controller';
import { createSharedAudioBuffers } from './noise-buffers';
import { LayeredSfxBank, type CueContext } from './sfx-bank';
import { AUDIO_BUSES, CUE_SPECS, type AudioBusId, type SoundCue } from './sound-spec';
import { clampVolume, volumeToGain } from './volume';

export type { AudioTelemetry, CueContext, SoundCue };

/**
 * Full priority-mixed Web Audio engine for Throttle.
 *
 * Bus graph:
 *   [critical, sfx, vehicle (-> modalFilter), ui, music, ambience]
 *     -> masterGain -> DynamicsCompressorNode (soft-limiter) -> destination
 */
export class AudioEngine {
  readonly mix = new MixController();

  private context: AudioContext | null = null;
  private busGains: Record<AudioBusId, GainNode> | null = null;
  private vehicleModalFilter: BiquadFilterNode | null = null;
  private engineSynth: EngineAndEnvSynth | null = null;
  private sfxBank: LayeredSfxBank | null = null;
  private musicEngine: AdaptiveMusicEngine | null = null;
  private masterGain: GainNode | null = null;
  private volumeLevel: number = VOLUME.defaultLevel;

  get isMuted(): boolean {
    return this.mix.isMuted;
  }

  get isMusicEnabled(): boolean {
    return this.mix.isMusicEnabled;
  }

  async resume(): Promise<void> {
    if (!this.ensureAudioGraph()) return;
    if (this.context?.state === 'suspended') {
      await this.context.resume();
    }
  }

  toggleMute(): boolean {
    return this.mix.toggleMute();
  }

  setMuted(muted: boolean): void {
    this.mix.setMuted(muted);
  }

  get volume(): number {
    return this.volumeLevel;
  }

  /** Master volume, 0..1 (see VOLUME in config). Safe to call before audio is unlocked. */
  setVolume(level: number): number {
    this.volumeLevel = clampVolume(level);
    if (this.context && this.masterGain) {
      // Short ramp so dragging the slider never clicks.
      this.masterGain.gain.setTargetAtTime(volumeToGain(this.volumeLevel), this.context.currentTime, 0.03);
    }
    return this.volumeLevel;
  }

  toggleMusic(): boolean {
    return this.mix.toggleMusic();
  }

  resetRun(): void {
    this.mix.reset();
  }

  update(telemetry: AudioTelemetry, dtSeconds: number): void {
    const state = this.mix.update(telemetry, dtSeconds);

    // Fire off-throttle exhaust decel pop automatically when MixController detects a high-RPM throttle chop
    if (state.engine.triggerDecelPop) {
      this.trigger('decelPop', {
        pan: state.environment.spatialPan,
        bikeStyle: state.engine.engineStyle,
      });
    }

    // Fire realistic mechanical clutch pull/release sounds when operating the manual clutch
    if (state.engine.triggerClutchCue === 'pull') {
      this.trigger('clutchPull', {
        intensity: state.engine.clutchIntensity,
        pan: state.environment.spatialPan,
        bikeStyle: state.engine.engineStyle,
      });
    } else if (state.engine.triggerClutchCue === 'release') {
      this.trigger('clutchRelease', {
        intensity: state.engine.clutchIntensity,
        pan: state.environment.spatialPan,
        bikeStyle: state.engine.engineStyle,
      });
    }

    if (!this.context || !this.busGains || !this.engineSynth || !this.musicEngine) return;

    const now = this.context.currentTime;
    const busIds: readonly AudioBusId[] = ['critical', 'sfx', 'vehicle', 'ui', 'music', 'ambience'];
    for (const id of busIds) {
      this.busGains[id].gain.setTargetAtTime(state.busGains[id], now, 0.025);
    }

    if (this.vehicleModalFilter) {
      this.vehicleModalFilter.frequency.setTargetAtTime(state.vehicleModalCutoffHz, now, 0.05);
    }

    this.engineSynth.apply(state.engine, state.environment);
    this.musicEngine.update(state.music, this.mix.isMusicEnabled && !this.mix.isMuted);
  }

  trigger(cue: string, ctx: CueContext = {}): void {
    if (!(cue in CUE_SPECS)) return;
    const typedCue = cue as SoundCue;
    const voice = this.mix.triggerCue(typedCue);
    if (!voice) return;

    if (!this.ensureAudioGraph() || !this.sfxBank) return;
    if (this.context?.state !== 'running') return;
    this.sfxBank.play(voice, ctx);
  }

  private ensureAudioGraph(): boolean {
    if (this.context) return true;
    const Context = typeof window !== 'undefined' ? window.AudioContext : undefined;
    if (!Context) return false;

    const ctx = new Context();
    this.context = ctx;

    // Master bus with transparent soft-limiter so layered impacts never clip
    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -10;
    compressor.knee.value = 12;
    compressor.ratio.value = 6;
    compressor.attack.value = 0.004;
    compressor.release.value = 0.14;

    const master = ctx.createGain();
    master.gain.value = volumeToGain(this.volumeLevel);
    this.masterGain = master;
    master.connect(compressor);
    compressor.connect(ctx.destination);

    // Create 6 priority buses
    const busGains = {} as Record<AudioBusId, GainNode>;
    const busInputs = {} as Record<AudioBusId, AudioNode>;
    const busIds: readonly AudioBusId[] = ['critical', 'sfx', 'vehicle', 'ui', 'music', 'ambience'];

    for (const id of busIds) {
      const gain = ctx.createGain();
      gain.gain.value = AUDIO_BUSES[id].baseGain;
      gain.connect(master);
      busGains[id] = gain;
      busInputs[id] = gain;
    }

    // Route vehicle bus through a modal lowpass filter (opens to 18 kHz while riding, warms to 680 Hz in menus)
    const modalFilter = ctx.createBiquadFilter();
    modalFilter.type = 'lowpass';
    modalFilter.frequency.value = 18000;
    modalFilter.Q.value = 0.7;
    modalFilter.connect(busGains.vehicle);
    busInputs.vehicle = modalFilter;
    this.vehicleModalFilter = modalFilter;

    this.busGains = busGains;

    const buffers = createSharedAudioBuffers(ctx);
    this.engineSynth = new EngineAndEnvSynth(ctx, buffers, busInputs.vehicle, busInputs.ambience);
    this.sfxBank = new LayeredSfxBank(ctx, buffers, busInputs);
    this.musicEngine = new AdaptiveMusicEngine(ctx, buffers, busInputs.music);

    return true;
  }
}
