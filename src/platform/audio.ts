import { AUDIO, ENGINE } from '../config';

type AudioCue = 'shift' | 'landing' | 'crash' | 'checkpoint' | 'finish' | 'timeout';

export class AudioEngine {
  private context: AudioContext | null = null;
  private engineOscillator: OscillatorNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private engineGain: GainNode | null = null;

  async resume(): Promise<void> {
    if (!this.ensureAudioGraph()) return;
    if (this.context?.state === 'suspended') await this.context.resume();
  }

  update(rpm: number, throttle: number, stalled: boolean): void {
    if (!this.context || !this.engineOscillator || !this.engineFilter || !this.engineGain) return;
    const revs = Math.max(0, Math.min(1, rpm / ENGINE.limiterCutRpm));
    const openness = Math.max(0, Math.min(1, throttle));
    this.engineOscillator.frequency.setTargetAtTime(
      AUDIO.engineBaseHz + revs * AUDIO.engineMaxHz,
      this.context.currentTime,
      0.05,
    );
    this.engineFilter.frequency.setTargetAtTime(
      AUDIO.engineFilterClosedHz + openness * (AUDIO.engineFilterOpenHz - AUDIO.engineFilterClosedHz),
      this.context.currentTime,
      0.06,
    );
    this.engineGain.gain.setTargetAtTime(stalled ? 0.001 : 0.025 + openness * 0.07, this.context.currentTime, 0.05);
  }

  trigger(cue: string): void {
    if (
      cue !== 'shift'
      && cue !== 'landing'
      && cue !== 'crash'
      && cue !== 'checkpoint'
      && cue !== 'finish'
      && cue !== 'timeout'
    ) return;
    if (!this.ensureAudioGraph() || !this.context) return;
    const settings = cueSettings(cue);
    const oscillator = this.context.createOscillator();
    const gain = this.context.createGain();
    const now = this.context.currentTime;
    oscillator.type = settings.wave;
    oscillator.frequency.setValueAtTime(settings.startHz, now);
    oscillator.frequency.exponentialRampToValueAtTime(settings.endHz, now + AUDIO.effectDurationSeconds);
    gain.gain.setValueAtTime(settings.gain, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + AUDIO.effectDurationSeconds);
    oscillator.connect(gain);
    gain.connect(this.context.destination);
    oscillator.start(now);
    oscillator.stop(now + AUDIO.effectDurationSeconds);
  }

  private ensureAudioGraph(): boolean {
    if (this.context) return true;
    const Context = window.AudioContext;
    if (!Context) return false;
    this.context = new Context();
    this.engineOscillator = this.context.createOscillator();
    this.engineFilter = this.context.createBiquadFilter();
    this.engineGain = this.context.createGain();
    this.engineOscillator.type = 'sawtooth';
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = AUDIO.engineFilterClosedHz;
    this.engineGain.gain.value = 0.001;
    this.engineOscillator.connect(this.engineFilter);
    this.engineFilter.connect(this.engineGain);
    this.engineGain.connect(this.context.destination);
    this.engineOscillator.start();
    return true;
  }
}

function cueSettings(cue: AudioCue): { wave: OscillatorType; startHz: number; endHz: number; gain: number } {
  switch (cue) {
    case 'shift':
      return { wave: 'square', startHz: 260, endHz: 120, gain: 0.08 };
    case 'landing':
      return { wave: 'triangle', startHz: 390, endHz: 90, gain: 0.12 };
    case 'crash':
      return { wave: 'sawtooth', startHz: 150, endHz: 38, gain: 0.18 };
    case 'checkpoint':
      return { wave: 'triangle', startHz: 520, endHz: 780, gain: 0.11 };
    case 'finish':
      return { wave: 'triangle', startHz: 440, endHz: 880, gain: 0.16 };
    case 'timeout':
      return { wave: 'sawtooth', startHz: 320, endHz: 110, gain: 0.14 };
  }
}