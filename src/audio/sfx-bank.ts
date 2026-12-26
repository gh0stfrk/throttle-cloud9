import type { RideMode } from '../sim/input';
import type { AllocatedVoice } from './mix-controller';
import type { SharedAudioBuffers } from './noise-buffers';
import type { AudioBusId } from './sound-spec';

export interface CueContext {
  /** Normalized impact/event intensity in [0.25 .. 1.5]. */
  readonly intensity?: number;
  /** Clean-landing combo streak for ascending harmonic feedback. */
  readonly combo?: number;
  /** Shift direction for mechanical shift character. */
  readonly shiftDirection?: 'up' | 'down';
  /** Active bike voice style (sportbike in Rookie, cafe-racer thumper in Pro). */
  readonly bikeStyle?: RideMode;
  /** Subtle spatial pan in [-0.5 .. 0.5]. */
  readonly pan?: number;
}

/**
 * Layered procedural SFX synthesizer.
 * Every cue combines distinct transient, body, tail, and sweetener layers driven by
 * the allocated voice's round-robin variation index, pitch jitter, and gameplay intensity.
 */
export class LayeredSfxBank {
  private readonly context: AudioContext;
  private readonly buffers: SharedAudioBuffers;
  private readonly buses: Record<AudioBusId, AudioNode>;

  constructor(
    context: AudioContext,
    buffers: SharedAudioBuffers,
    buses: Record<AudioBusId, AudioNode>,
  ) {
    this.context = context;
    this.buffers = buffers;
    this.buses = buses;
  }

  play(voice: AllocatedVoice, ctx: CueContext = {}): void {
    const dest = this.createPannedDestination(this.buses[voice.bus], ctx.pan ?? 0);
    const now = this.context.currentTime;
    const p = voice.pitchMultiplier;
    const v = voice.variationIndex;
    const intensity = Math.max(0.35, Math.min(1.4, ctx.intensity ?? 1.0));

    switch (voice.cue) {
      case 'shift':
        this.playShift(dest, now, p, v, ctx.shiftDirection ?? 'up', ctx.bikeStyle ?? 'rookie');
        break;
      case 'clutchPull':
        this.playClutchPull(dest, now, p, v, intensity);
        break;
      case 'clutchRelease':
        this.playClutchRelease(dest, now, p, v, intensity);
        break;
      case 'landing':
        this.playLanding(dest, now, p, v, intensity);
        break;
      case 'cleanLanding':
        this.playCleanLanding(dest, now, p, v, intensity, ctx.combo ?? 1);
        break;
      case 'crash':
        this.playCrash(dest, now, p, v, intensity);
        break;
      case 'wheelie':
        this.playWheelie(dest, now, p, v);
        break;
      case 'checkpoint':
        this.playCheckpoint(dest, now, p, v);
        break;
      case 'finish':
        this.playFinish(dest, now, p);
        break;
      case 'lightRed':
        this.playStartBeep(dest, now, 440 * p, 0.14);
        break;
      case 'lightGreen':
        this.playStartBeep(dest, now, 880 * p, 0.42);
        break;
      case 'falseStart':
        this.playFalseStart(dest, now, p);
        break;
      case 'boostReady':
        this.toneSweep(dest, now, 0.1, { wave: 'triangle', freqStart: 660 * p, freqEnd: 880 * p, gain: 0.12 });
        this.toneSweep(dest, now + 0.1, 0.14, { wave: 'triangle', freqStart: 990 * p, freqEnd: 1320 * p, gain: 0.12 });
        break;
      case 'firework':
        this.playFirework(dest, now, p, v);
        break;
      case 'timeout':
        this.playTimeout(dest, now, p);
        break;
      case 'boost':
        this.playBoostIgnition(dest, now, p, v);
        break;
      case 'decelPop':
        this.playDecelPop(dest, now, p, v, ctx.bikeStyle ?? 'rookie');
        break;
      case 'uiNav':
        this.playUiNav(dest, now, p, v);
        break;
      case 'uiConfirm':
        this.playUiConfirm(dest, now, p);
        break;
      case 'uiBack':
        this.playUiBack(dest, now, p);
        break;
      case 'uiMode':
        this.playUiMode(dest, now, p);
        break;
    }
  }

  /** Mechanical dog-box clunk + quick-shifter ignition cut thump + exhaust pop sweetener. */
  private playShift(
    dest: AudioNode,
    now: number,
    pitch: number,
    variation: number,
    direction: 'up' | 'down',
    bikeStyle: RideMode,
  ): void {
    const dirFactor = direction === 'up' ? 1.08 : 0.88;
    const isPro = bikeStyle === 'pro';
    const toneScale = isPro ? 0.78 : 1.0;
    // Transient: metallic dog-box click
    this.noiseBurst(dest, now, isPro ? 0.038 : 0.032, {
      buffer: this.buffers.whiteNoise,
      filterType: 'bandpass',
      freqStart: (1450 + variation * 140) * pitch * dirFactor * toneScale,
      freqEnd: 780 * pitch * toneScale,
      q: isPro ? 3.2 : 3.8,
      gain: isPro ? 0.19 : 0.16,
    });
    // Body: short mechanical clunk (deeper & chunkier on the Pro cafe racer)
    this.toneSweep(dest, now, isPro ? 0.105 : 0.085, {
      wave: 'triangle',
      freqStart: (230 + variation * 15) * pitch * dirFactor * toneScale,
      freqEnd: (isPro ? 62 : 78) * pitch,
      gain: isPro ? 0.27 : 0.22,
    });
    // Sweetener: exhaust pop on shift
    this.noiseBurst(dest, now + 0.015, isPro ? 0.11 : 0.09, {
      buffer: this.buffers.pinkNoise,
      filterType: 'bandpass',
      freqStart: (380 + variation * 35) * pitch * toneScale,
      freqEnd: (isPro ? 115 : 150) * pitch,
      q: 1.5,
      gain: isPro ? 0.18 : 0.15,
    });
  }

  /** Clutch lever pull-in (disengage): cable/pivot click + pressure-plate spring unload + bearing ring. */
  private playClutchPull(
    dest: AudioNode,
    now: number,
    pitch: number,
    variation: number,
    intensity: number,
  ): void {
    // Transient: crisp metallic lever pivot & cable tension snap
    this.noiseBurst(dest, now, 0.026, {
      buffer: this.buffers.whiteNoise,
      filterType: 'bandpass',
      freqStart: (2350 + variation * 160) * pitch,
      freqEnd: 1120 * pitch,
      q: 4.2,
      gain: 0.14 * intensity,
    });
    // Body: clutch basket spring unload clack
    this.toneSweep(dest, now + 0.004, 0.06, {
      wave: 'triangle',
      freqStart: (430 + variation * 24) * pitch,
      freqEnd: 180 * pitch,
      gain: 0.16 * intensity,
    });
    // Sweetener: subtle release-bearing metallic ping
    this.toneSweep(dest, now + 0.01, 0.075, {
      wave: 'sine',
      freqStart: (1080 + variation * 45) * pitch,
      freqEnd: 740 * pitch,
      gain: 0.06 * intensity,
    });
  }

  /** Clutch lever release (engage): lever snick + friction-plate bite hiss + driveline thunk. */
  private playClutchRelease(
    dest: AudioNode,
    now: number,
    pitch: number,
    variation: number,
    intensity: number,
  ): void {
    // Transient: lever return snick
    this.noiseBurst(dest, now, 0.028, {
      buffer: this.buffers.whiteNoise,
      filterType: 'bandpass',
      freqStart: (1820 + variation * 130) * pitch,
      freqEnd: 840 * pitch,
      q: 3.4,
      gain: 0.13 * intensity,
    });
    // Body: driveline / clutch-plate lock-up thunk (meatier at high RPM)
    this.toneSweep(dest, now + 0.008, 0.115, {
      wave: 'triangle',
      freqStart: (192 + variation * 14) * pitch,
      freqEnd: 62 * pitch,
      gain: 0.25 * intensity,
    });
    this.toneSweep(dest, now + 0.008, 0.095, {
      wave: 'sine',
      freqStart: (118 + variation * 8) * pitch,
      freqEnd: 46 * pitch,
      gain: 0.19 * intensity,
    });
    // Tail: brief friction-plate slip / bite hiss
    this.noiseBurst(dest, now + 0.012, 0.09, {
      buffer: this.buffers.pinkNoise,
      filterType: 'bandpass',
      freqStart: (1320 + variation * 95) * pitch,
      freqEnd: 420 * pitch,
      q: 2.1,
      gain: 0.14 * intensity,
    });
  }

  /** Tire rubber slap + suspension compression sub-thud + metallic fork spring settle. */
  private playLanding(
    dest: AudioNode,
    now: number,
    pitch: number,
    variation: number,
    intensity: number,
  ): void {
    // Transient: tire rubber slap against asphalt
    this.noiseBurst(dest, now, 0.065, {
      buffer: this.buffers.pinkNoise,
      filterType: 'bandpass',
      freqStart: (620 + variation * 65) * pitch,
      freqEnd: 190 * pitch,
      q: 1.2,
      gain: 0.24 * intensity,
    });
    // Body: heavy suspension bottom-out punch
    this.toneSweep(dest, now, 0.2, {
      wave: 'sine',
      freqStart: (125 + variation * 8) * pitch,
      freqEnd: 38 * pitch,
      gain: 0.34 * intensity,
    });
    // Tail: fork spring metallic settle
    this.toneSweep(dest, now + 0.03, 0.14, {
      wave: 'triangle',
      freqStart: (310 + variation * 24) * pitch,
      freqEnd: 145 * pitch,
      gain: 0.07 * intensity,
    });
  }

  /** Clean landing: crisp landing impact + ascending harmonic synth triad + airy shimmer. */
  private playCleanLanding(
    dest: AudioNode,
    now: number,
    pitch: number,
    variation: number,
    intensity: number,
    combo: number,
  ): void {
    this.playLanding(dest, now, pitch, variation, intensity * 0.85);

    // Ascending combo semitone lift (capped at +7 semitones so it stays musical)
    const semitoneLift = Math.min(7, Math.max(0, combo - 1));
    const comboMult = Math.pow(2, semitoneLift / 12);
    const notes = [587.33, 880.0, 1174.66]; // D5 - A5 - D6 crisp arena triad
    notes.forEach((hz, idx) => {
      this.toneSweep(dest, now + idx * 0.035, 0.28, {
        wave: idx === 2 ? 'sine' : 'triangle',
        freqStart: hz * comboMult * pitch,
        freqEnd: hz * comboMult * pitch * 1.005,
        gain: idx === 0 ? 0.14 : 0.11,
      });
    });
  }

  /** Multi-stage crash: metallic crunch + heavy sub slam + fairing/asphalt skid tail. */
  private playCrash(
    dest: AudioNode,
    now: number,
    pitch: number,
    variation: number,
    intensity: number,
  ): void {
    // Transient: waveshaped metallic crunch
    const crunchSrc = this.context.createBufferSource();
    crunchSrc.buffer = this.buffers.whiteNoise;
    const shaper = this.context.createWaveShaper();
    shaper.curve = this.buffers.impactCrunchCurve;
    const filter = this.context.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime((920 + variation * 110) * pitch, now);
    filter.frequency.exponentialRampToValueAtTime(180, now + 0.22);
    filter.Q.value = 1.1;
    const gain = this.context.createGain();
    gain.gain.setValueAtTime(0.32 * intensity, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    crunchSrc.connect(shaper);
    shaper.connect(filter);
    filter.connect(gain);
    gain.connect(dest);
    crunchSrc.start(now, Math.random() * 0.8, 0.25);

    // Body: chest-hitting sub-bass slam
    this.toneSweep(dest, now, 0.28, {
      wave: 'sine',
      freqStart: 105 * pitch,
      freqEnd: 26,
      gain: 0.42 * intensity,
    });

    // Tail: asphalt slide / fairing scrape
    this.noiseBurst(dest, now + 0.04, 0.52, {
      buffer: this.buffers.pinkNoise,
      filterType: 'bandpass',
      freqStart: (1350 + variation * 120) * pitch,
      freqEnd: 290,
      q: 2.2,
      gain: 0.22 * intensity,
    });
  }

  /** Wheelie lock: low torque surge + bright ascending power-up harmonic. */
  private playWheelie(dest: AudioNode, now: number, pitch: number, variation: number): void {
    this.toneSweep(dest, now, 0.18, {
      wave: 'triangle',
      freqStart: (145 + variation * 10) * pitch,
      freqEnd: 290 * pitch,
      gain: 0.16,
    });
    this.toneSweep(dest, now + 0.04, 0.26, {
      wave: 'sine',
      freqStart: 440 * pitch,
      freqEnd: 659.25 * pitch, // A4 -> E5
      gain: 0.12,
    });
  }

  /** Checkpoint gate pass: airy whoosh + high-clarity two-tone beacon separated from engine mids. */
  private playCheckpoint(dest: AudioNode, now: number, pitch: number, variation: number): void {
    this.noiseBurst(dest, now, 0.16, {
      buffer: this.buffers.pinkNoise,
      filterType: 'bandpass',
      freqStart: (850 + variation * 90) * pitch,
      freqEnd: 2400 * pitch,
      q: 1.8,
      gain: 0.12,
    });
    this.toneSweep(dest, now, 0.16, {
      wave: 'sine',
      freqStart: 880 * pitch,
      freqEnd: 880 * pitch,
      gain: 0.14,
    });
    this.toneSweep(dest, now + 0.065, 0.26, {
      wave: 'triangle',
      freqStart: 1318.5 * pitch, // E6
      freqEnd: 1318.5 * pitch,
      gain: 0.13,
    });
  }

  /** Finish fanfare: triumphant D-major/sus4 synth brass chord + shimmer tail. */
  private playFinish(dest: AudioNode, now: number, pitch: number): void {
    const chord = [293.66, 440.0, 587.33, 739.99, 880.0]; // D4, A4, D5, F#5, A5
    chord.forEach((hz, idx) => {
      const osc = this.context.createOscillator();
      const filter = this.context.createBiquadFilter();
      const gain = this.context.createGain();
      osc.type = idx < 2 ? 'sawtooth' : 'triangle';
      osc.frequency.setValueAtTime(hz * pitch, now + idx * 0.045);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(2800, now + idx * 0.045);
      filter.frequency.exponentialRampToValueAtTime(900, now + 1.05);
      gain.gain.setValueAtTime(0.001, now + idx * 0.045);
      gain.gain.linearRampToValueAtTime(0.11, now + idx * 0.045 + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 1.1);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(dest);
      osc.start(now + idx * 0.045);
      osc.stop(now + 1.12);
    });
  }

  /** Start-light beep: clean square tone, like a race start gantry. */
  private playStartBeep(dest: AudioNode, now: number, hz: number, duration: number): void {
    const osc = this.context.createOscillator();
    const filter = this.context.createBiquadFilter();
    const gain = this.context.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(hz, now);
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(hz * 4, now);
    gain.gain.setValueAtTime(0.0008, now);
    gain.gain.linearRampToValueAtTime(0.1, now + 0.008);
    gain.gain.setValueAtTime(0.1, now + duration - 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + duration);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(dest);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  /** False start: two low buzzes. */
  private playFalseStart(dest: AudioNode, now: number, pitch: number): void {
    for (const at of [0, 0.2]) {
      this.toneSweep(dest, now + at, 0.16, { wave: 'sawtooth', freqStart: 140 * pitch, freqEnd: 120 * pitch, gain: 0.16 });
    }
  }

  /** Firework: deep launch-burst thump + airy boom, then a scatter of firecracker crackles. */
  private playFirework(dest: AudioNode, now: number, pitch: number, variation: number): void {
    this.toneSweep(dest, now, 0.42, {
      wave: 'sine',
      freqStart: (150 + variation * 12) * pitch,
      freqEnd: 42 * pitch,
      gain: 0.32,
    });
    this.noiseBurst(dest, now, 0.6, {
      buffer: this.buffers.pinkNoise,
      filterType: 'lowpass',
      freqStart: 1400 * pitch,
      freqEnd: 140,
      q: 0.7,
      gain: 0.3,
    });
    // Firecracker crackle: short bright clicks scattered after the burst.
    const crackles = 10 + variation * 2;
    for (let i = 0; i < crackles; i += 1) {
      const at = now + 0.28 + Math.random() * 0.7;
      this.noiseBurst(dest, at, 0.018 + Math.random() * 0.02, {
        buffer: this.buffers.whiteNoise,
        filterType: 'bandpass',
        freqStart: (3200 + Math.random() * 3000) * pitch,
        freqEnd: 2200 * pitch,
        q: 1.6,
        gain: 0.05 + Math.random() * 0.07,
      });
    }
  }

  /** Timeout horn: descending motorsport power-down + low warning pulse. */
  private playTimeout(dest: AudioNode, now: number, pitch: number): void {
    this.toneSweep(dest, now, 0.55, {
      wave: 'sawtooth',
      freqStart: 310 * pitch,
      freqEnd: 92 * pitch,
      gain: 0.16,
    });
    this.toneSweep(dest, now + 0.12, 0.45, {
      wave: 'triangle',
      freqStart: 220 * pitch,
      freqEnd: 65 * pitch,
      gain: 0.18,
    });
  }

  /** Boost ignition: nitrous valve thump + rising turbine sweep. */
  private playBoostIgnition(dest: AudioNode, now: number, pitch: number, variation: number): void {
    this.toneSweep(dest, now, 0.18, {
      wave: 'sine',
      freqStart: 135 * pitch,
      freqEnd: 52 * pitch,
      gain: 0.24,
    });
    this.noiseBurst(dest, now, 0.34, {
      buffer: this.buffers.whiteNoise,
      filterType: 'bandpass',
      freqStart: (520 + variation * 75) * pitch,
      freqEnd: 2600 * pitch,
      q: 1.9,
      gain: 0.2,
    });
  }

  /** Off-throttle exhaust decel crackle/pop (deeper megaphone burble on Pro cafe racer). */
  private playDecelPop(
    dest: AudioNode,
    now: number,
    pitch: number,
    variation: number,
    bikeStyle: RideMode,
  ): void {
    const isPro = bikeStyle === 'pro';
    const pops = isPro ? (variation % 2 === 0 ? 3 : 2) : (variation % 2 === 0 ? 2 : 1);
    const toneScale = isPro ? 0.72 : 1.0;
    for (let i = 0; i < pops; i++) {
      const t = now + i * (0.048 + variation * 0.009);
      this.noiseBurst(dest, t, isPro ? 0.07 : 0.055, {
        buffer: this.buffers.pinkNoise,
        filterType: 'bandpass',
        freqStart: (340 + variation * 45) * pitch * toneScale,
        freqEnd: (isPro ? 82 : 110) * pitch,
        q: isPro ? 1.9 : 1.6,
        gain: (i === 0 ? 0.22 : 0.14) * (isPro ? 1.1 : 1.0),
      });
      this.toneSweep(dest, t, isPro ? 0.068 : 0.05, {
        wave: 'triangle',
        freqStart: (150 + variation * 12) * pitch * toneScale,
        freqEnd: (isPro ? 44 : 58) * pitch,
        gain: isPro ? 0.18 : 0.14,
      });
    }
  }

  /** Subtle mechanical UI tick. */
  private playUiNav(dest: AudioNode, now: number, pitch: number, variation: number): void {
    this.toneSweep(dest, now, 0.045, {
      wave: 'triangle',
      freqStart: (760 + variation * 28) * pitch,
      freqEnd: 480 * pitch,
      gain: 0.11,
    });
  }

  /** Crisp two-note confirm chime. */
  private playUiConfirm(dest: AudioNode, now: number, pitch: number): void {
    this.toneSweep(dest, now, 0.08, {
      wave: 'triangle',
      freqStart: 660 * pitch,
      freqEnd: 660 * pitch,
      gain: 0.13,
    });
    this.toneSweep(dest, now + 0.045, 0.11, {
      wave: 'sine',
      freqStart: 990 * pitch,
      freqEnd: 990 * pitch,
      gain: 0.12,
    });
  }

  /** Soft descending UI back click. */
  private playUiBack(dest: AudioNode, now: number, pitch: number): void {
    this.toneSweep(dest, now, 0.09, {
      wave: 'triangle',
      freqStart: 540 * pitch,
      freqEnd: 310 * pitch,
      gain: 0.11,
    });
  }

  /** Mode switch (Rookie <-> Pro) metallic ratchet + chime. */
  private playUiMode(dest: AudioNode, now: number, pitch: number): void {
    this.toneSweep(dest, now, 0.09, {
      wave: 'triangle',
      freqStart: 440 * pitch,
      freqEnd: 587.33 * pitch,
      gain: 0.13,
    });
    this.toneSweep(dest, now + 0.055, 0.13, {
      wave: 'sine',
      freqStart: 880 * pitch,
      freqEnd: 880 * pitch,
      gain: 0.11,
    });
  }

  private createPannedDestination(bus: AudioNode, pan: number): AudioNode {
    if (Math.abs(pan) < 0.02) return bus;
    const panner = this.context.createStereoPanner();
    panner.pan.value = Math.max(-0.5, Math.min(0.5, pan));
    panner.connect(bus);
    return panner;
  }

  private toneSweep(
    dest: AudioNode,
    startTime: number,
    duration: number,
    opts: {
      wave: OscillatorType;
      freqStart: number;
      freqEnd: number;
      gain: number;
    },
  ): void {
    const osc = this.context.createOscillator();
    const gain = this.context.createGain();
    osc.type = opts.wave;
    osc.frequency.setValueAtTime(Math.max(20, opts.freqStart), startTime);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, opts.freqEnd), startTime + duration);
    gain.gain.setValueAtTime(Math.max(0.0005, opts.gain), startTime);
    gain.gain.exponentialRampToValueAtTime(0.0008, startTime + duration);
    osc.connect(gain);
    gain.connect(dest);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.015);
  }

  private noiseBurst(
    dest: AudioNode,
    startTime: number,
    duration: number,
    opts: {
      buffer: AudioBuffer;
      filterType: BiquadFilterType;
      freqStart: number;
      freqEnd: number;
      q: number;
      gain: number;
    },
  ): void {
    const src = this.context.createBufferSource();
    src.buffer = opts.buffer;
    const filter = this.context.createBiquadFilter();
    filter.type = opts.filterType;
    filter.Q.value = opts.q;
    filter.frequency.setValueAtTime(Math.max(40, opts.freqStart), startTime);
    filter.frequency.exponentialRampToValueAtTime(Math.max(40, opts.freqEnd), startTime + duration);
    const gain = this.context.createGain();
    gain.gain.setValueAtTime(Math.max(0.0005, opts.gain), startTime);
    gain.gain.exponentialRampToValueAtTime(0.0008, startTime + duration);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(dest);
    const offset = Math.random() * Math.max(0.1, opts.buffer.duration - duration - 0.05);
    src.start(startTime, offset, duration + 0.015);
  }
}
