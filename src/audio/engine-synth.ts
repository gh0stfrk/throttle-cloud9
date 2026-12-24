import type { EngineSynthParams, EnvironmentAudioParams } from './mix-controller';
import type { SharedAudioBuffers } from './noise-buffers';

/**
 * Continuous real-time motorcycle powertrain & surface/aero environment synthesizer.
 * - 4-harmonic sportbike firing stack (0.5x sub, 1x fundamental, 2x exhaust bark, 3x shriek)
 * - Soft-clipped exhaust waveshaper + resonant exhaust pipe formant + load lowpass
 * - Mechanical transmission/chain whine + boost afterburner turbine
 * - Grounded tire/asphalt rumble, brake rotor bite, aerodynamic wind rush, and arena hum
 */
export class EngineAndEnvSynth {
  private readonly context: AudioContext;

  // Engine harmonic oscillators & gains
  private readonly subOsc: OscillatorNode;
  private readonly fundOsc: OscillatorNode;
  private readonly harm2Osc: OscillatorNode;
  private readonly harm3Osc: OscillatorNode;
  private readonly subGain: GainNode;
  private readonly fundGain: GainNode;
  private readonly harm2Gain: GainNode;
  private readonly harm3Gain: GainNode;

  // Engine tone shaping & single-cylinder thump modulator
  private readonly driveGain: GainNode;
  private readonly formantFilter: BiquadFilterNode;
  private readonly toneFilter: BiquadFilterNode;
  private readonly thumpOsc: OscillatorNode;
  private readonly thumpDepthGain: GainNode;
  private readonly thumpVcaGain: GainNode;
  private readonly engineMasterGain: GainNode;
  private readonly vehiclePanner: StereoPannerNode;

  // Mechanical transmission, clutch basket chatter & boost
  private readonly mechOsc: OscillatorNode;
  private readonly mechGain: GainNode;
  private readonly clutchFilter: BiquadFilterNode;
  private readonly clutchGain: GainNode;
  private readonly clutchFlutterOsc: OscillatorNode;
  private readonly boostOsc: OscillatorNode;
  private readonly boostFilter: BiquadFilterNode;
  private readonly boostGain: GainNode;

  // Surface, brakes & aero
  private readonly tireFilter: BiquadFilterNode;
  private readonly tireGain: GainNode;
  private readonly brakeFilter: BiquadFilterNode;
  private readonly brakeGain: GainNode;
  private readonly windFilter: BiquadFilterNode;
  private readonly windGain: GainNode;
  private readonly windPanner: StereoPannerNode;
  private readonly arenaGain: GainNode;

  constructor(
    context: AudioContext,
    buffers: SharedAudioBuffers,
    vehicleBus: AudioNode,
    ambienceBus: AudioNode,
  ) {
    this.context = context;

    this.vehiclePanner = context.createStereoPanner();
    this.vehiclePanner.connect(vehicleBus);

    // 1. Multi-harmonic engine stack -> drive -> waveshaper -> formant -> lowpass -> master -> panner
    this.subOsc = context.createOscillator();
    this.subOsc.type = 'triangle';
    this.subGain = context.createGain();
    this.subOsc.connect(this.subGain);

    this.fundOsc = context.createOscillator();
    this.fundOsc.type = 'sawtooth';
    this.fundGain = context.createGain();
    this.fundOsc.connect(this.fundGain);

    this.harm2Osc = context.createOscillator();
    this.harm2Osc.type = 'sawtooth';
    this.harm2Osc.detune.value = 7; // subtle detune for natural multi-cylinder beating
    this.harm2Gain = context.createGain();
    this.harm2Osc.connect(this.harm2Gain);

    this.harm3Osc = context.createOscillator();
    this.harm3Osc.type = 'triangle';
    this.harm3Osc.detune.value = -5;
    this.harm3Gain = context.createGain();
    this.harm3Osc.connect(this.harm3Gain);

    this.driveGain = context.createGain();
    this.driveGain.gain.value = 0.6;

    const shaper = context.createWaveShaper();
    shaper.curve = buffers.exhaustSaturationCurve;
    shaper.oversample = '2x';

    this.formantFilter = context.createBiquadFilter();
    this.formantFilter.type = 'peaking';
    this.formantFilter.Q.value = 2.6;
    this.formantFilter.gain.value = 6.5;

    this.toneFilter = context.createBiquadFilter();
    this.toneFilter.type = 'lowpass';
    this.toneFilter.Q.value = 1.1;

    // Rhythmic single-cylinder combustion pulse VCA (flat 1.0 in Rookie mode, pulsing in Pro cafe-racer mode)
    this.thumpVcaGain = context.createGain();
    this.thumpVcaGain.gain.value = 1.0;
    this.thumpOsc = context.createOscillator();
    this.thumpOsc.type = 'sine';
    this.thumpOsc.frequency.value = 10;
    this.thumpDepthGain = context.createGain();
    this.thumpDepthGain.gain.value = 0;
    this.thumpOsc.connect(this.thumpDepthGain);
    this.thumpDepthGain.connect(this.thumpVcaGain.gain);

    this.engineMasterGain = context.createGain();
    this.engineMasterGain.gain.value = 0.001;

    this.subGain.connect(this.driveGain);
    this.fundGain.connect(this.driveGain);
    this.harm2Gain.connect(this.driveGain);
    this.harm3Gain.connect(this.driveGain);

    this.driveGain.connect(shaper);
    shaper.connect(this.formantFilter);
    this.formantFilter.connect(this.toneFilter);
    this.toneFilter.connect(this.thumpVcaGain);
    this.thumpVcaGain.connect(this.engineMasterGain);
    this.engineMasterGain.connect(this.vehiclePanner);

    // 2. Mechanical chain/gearbox whine
    this.mechOsc = context.createOscillator();
    this.mechOsc.type = 'triangle';
    const mechFilter = context.createBiquadFilter();
    mechFilter.type = 'bandpass';
    mechFilter.frequency.value = 1100;
    mechFilter.Q.value = 2.2;
    this.mechGain = context.createGain();
    this.mechGain.gain.value = 0.0001;
    this.mechOsc.connect(mechFilter);
    mechFilter.connect(this.mechGain);
    this.mechGain.connect(this.vehiclePanner);

    // 2b. Continuous clutch basket / release-bearing chatter when clutch lever is pulled in
    const clutchNoise = context.createBufferSource();
    clutchNoise.buffer = buffers.whiteNoise;
    clutchNoise.loop = true;
    this.clutchFilter = context.createBiquadFilter();
    this.clutchFilter.type = 'bandpass';
    this.clutchFilter.frequency.value = 1550;
    this.clutchFilter.Q.value = 6.2;
    const clutchChatterVca = context.createGain();
    clutchChatterVca.gain.value = 0.78;
    this.clutchFlutterOsc = context.createOscillator();
    this.clutchFlutterOsc.type = 'triangle';
    this.clutchFlutterOsc.frequency.value = 34;
    const clutchFlutterDepth = context.createGain();
    clutchFlutterDepth.gain.value = 0.26;
    this.clutchFlutterOsc.connect(clutchFlutterDepth);
    clutchFlutterDepth.connect(clutchChatterVca.gain);
    this.clutchGain = context.createGain();
    this.clutchGain.gain.value = 0.0001;
    clutchNoise.connect(this.clutchFilter);
    this.clutchFilter.connect(clutchChatterVca);
    clutchChatterVca.connect(this.clutchGain);
    this.clutchGain.connect(this.vehiclePanner);

    // 3. Boost afterburner turbine (noise + harmonic whistle)
    const boostNoise = context.createBufferSource();
    boostNoise.buffer = buffers.whiteNoise;
    boostNoise.loop = true;
    this.boostFilter = context.createBiquadFilter();
    this.boostFilter.type = 'bandpass';
    this.boostFilter.frequency.value = 950;
    this.boostFilter.Q.value = 1.6;
    this.boostOsc = context.createOscillator();
    this.boostOsc.type = 'sine';
    const boostOscSubGain = context.createGain();
    boostOscSubGain.gain.value = 0.25;
    this.boostGain = context.createGain();
    this.boostGain.gain.value = 0.0001;
    boostNoise.connect(this.boostFilter);
    this.boostFilter.connect(this.boostGain);
    this.boostOsc.connect(boostOscSubGain);
    boostOscSubGain.connect(this.boostGain);
    this.boostGain.connect(this.vehiclePanner);

    // 4. Grounded tire / asphalt rumble
    const tireNoise = context.createBufferSource();
    tireNoise.buffer = buffers.pinkNoise;
    tireNoise.loop = true;
    this.tireFilter = context.createBiquadFilter();
    this.tireFilter.type = 'bandpass';
    this.tireFilter.frequency.value = 180;
    this.tireFilter.Q.value = 0.9;
    this.tireGain = context.createGain();
    this.tireGain.gain.value = 0.0001;
    tireNoise.connect(this.tireFilter);
    this.tireFilter.connect(this.tireGain);
    this.tireGain.connect(this.vehiclePanner);

    // 5. Brake bite / disc hiss
    const brakeNoise = context.createBufferSource();
    brakeNoise.buffer = buffers.whiteNoise;
    brakeNoise.loop = true;
    this.brakeFilter = context.createBiquadFilter();
    this.brakeFilter.type = 'bandpass';
    this.brakeFilter.frequency.value = 1400;
    this.brakeFilter.Q.value = 5.5;
    this.brakeGain = context.createGain();
    this.brakeGain.gain.value = 0.0001;
    brakeNoise.connect(this.brakeFilter);
    this.brakeFilter.connect(this.brakeGain);
    this.brakeGain.connect(this.vehiclePanner);

    // 6. Aerodynamic wind rush -> ambience bus
    const windNoise = context.createBufferSource();
    windNoise.buffer = buffers.pinkNoise;
    windNoise.loop = true;
    this.windFilter = context.createBiquadFilter();
    this.windFilter.type = 'bandpass';
    this.windFilter.frequency.value = 520;
    this.windFilter.Q.value = 0.75;
    this.windGain = context.createGain();
    this.windGain.gain.value = 0.0001;
    this.windPanner = context.createStereoPanner();
    windNoise.connect(this.windFilter);
    this.windFilter.connect(this.windGain);
    this.windGain.connect(this.windPanner);
    this.windPanner.connect(ambienceBus);

    // 7. Subtle night-arena stadium hum -> ambience bus
    const arenaOsc1 = context.createOscillator();
    arenaOsc1.type = 'sine';
    arenaOsc1.frequency.value = 73.42; // D2 stadium resonance
    const arenaOsc2 = context.createOscillator();
    arenaOsc2.type = 'triangle';
    arenaOsc2.frequency.value = 110.0; // A2 fifth
    const arenaFilter = context.createBiquadFilter();
    arenaFilter.type = 'lowpass';
    arenaFilter.frequency.value = 210;
    this.arenaGain = context.createGain();
    this.arenaGain.gain.value = 0.02;
    arenaOsc1.connect(arenaFilter);
    arenaOsc2.connect(arenaFilter);
    arenaFilter.connect(this.arenaGain);
    this.arenaGain.connect(ambienceBus);

    // Start all continuous generators once
    const now = context.currentTime;
    this.subOsc.start(now);
    this.fundOsc.start(now);
    this.harm2Osc.start(now);
    this.harm3Osc.start(now);
    this.thumpOsc.start(now);
    this.mechOsc.start(now);
    this.clutchFlutterOsc.start(now);
    clutchNoise.start(now);
    this.boostOsc.start(now);
    boostNoise.start(now);
    tireNoise.start(now);
    brakeNoise.start(now);
    windNoise.start(now);
    arenaOsc1.start(now);
    arenaOsc2.start(now);
  }

  apply(engine: EngineSynthParams, env: EnvironmentAudioParams): void {
    const now = this.context.currentTime;
    const fast = 0.025;
    const smooth = 0.05;

    // Harmonic stack frequencies
    this.subOsc.frequency.setTargetAtTime(Math.max(20, engine.firingHz * 0.5), now, fast);
    this.fundOsc.frequency.setTargetAtTime(Math.max(25, engine.firingHz), now, fast);
    this.harm2Osc.frequency.setTargetAtTime(Math.max(50, engine.firingHz * 2.0), now, fast);
    this.harm3Osc.frequency.setTargetAtTime(Math.max(75, engine.firingHz * 3.0), now, fast);

    this.subGain.gain.setTargetAtTime(engine.subGain, now, smooth);
    this.fundGain.gain.setTargetAtTime(engine.fundamentalGain, now, smooth);
    this.harm2Gain.gain.setTargetAtTime(engine.harmonic2Gain, now, smooth);
    this.harm3Gain.gain.setTargetAtTime(engine.harmonic3Gain, now, smooth);

    this.driveGain.gain.setTargetAtTime(0.45 + engine.driveAmount * 0.75, now, smooth);
    this.formantFilter.frequency.setTargetAtTime(engine.formantHz, now, smooth);
    this.formantFilter.Q.setTargetAtTime(engine.engineStyle === 'pro' ? 3.2 : 2.6, now, smooth);
    this.formantFilter.gain.setTargetAtTime(engine.engineStyle === 'pro' ? 8.0 : 6.5, now, smooth);
    this.toneFilter.frequency.setTargetAtTime(engine.filterCutoffHz, now, fast);

    if (engine.thumpDepth > 0.001) {
      this.thumpOsc.frequency.setTargetAtTime(Math.max(4, engine.thumpRateHz), now, fast);
      this.thumpDepthGain.gain.setTargetAtTime(engine.thumpDepth, now, smooth);
      this.thumpVcaGain.gain.setTargetAtTime(1 - engine.thumpDepth * 0.35, now, smooth);
    } else {
      this.thumpDepthGain.gain.setTargetAtTime(0, now, smooth);
      this.thumpVcaGain.gain.setTargetAtTime(1.0, now, smooth);
    }

    this.engineMasterGain.gain.setTargetAtTime(engine.masterEngineGain, now, engine.limiterActive ? 0.01 : 0.035);

    this.mechOsc.frequency.setTargetAtTime(engine.mechanicalWhineHz, now, smooth);
    this.mechGain.gain.setTargetAtTime(engine.mechanicalWhineGain, now, smooth);

    this.clutchFilter.frequency.setTargetAtTime(engine.clutchChatterHz, now, fast);
    this.clutchFlutterOsc.frequency.setTargetAtTime(28 + (engine.clutchChatterHz - 1280) * 0.025, now, smooth);
    this.clutchGain.gain.setTargetAtTime(engine.clutchChatterGain, now, 0.025);

    this.boostOsc.frequency.setTargetAtTime(engine.boostPitchHz, now, fast);
    this.boostFilter.frequency.setTargetAtTime(engine.boostPitchHz * 1.4, now, fast);
    this.boostGain.gain.setTargetAtTime(engine.boostGain, now, 0.04);

    // Tires, brakes & wind
    this.tireFilter.frequency.setTargetAtTime(env.tireRumbleHz, now, smooth);
    this.tireGain.gain.setTargetAtTime(env.tireRumbleGain, now, 0.03);

    this.brakeFilter.frequency.setTargetAtTime(env.brakeSquealHz, now, fast);
    this.brakeGain.gain.setTargetAtTime(env.brakeSquealGain, now, 0.03);

    this.windFilter.frequency.setTargetAtTime(env.windCutoffHz, now, smooth);
    this.windGain.gain.setTargetAtTime(env.windGain, now, smooth);
    this.arenaGain.gain.setTargetAtTime(env.arenaAmbienceGain * 0.16, now, 0.12);

    this.vehiclePanner.pan.setTargetAtTime(env.spatialPan, now, smooth);
    this.windPanner.pan.setTargetAtTime(-env.spatialPan * 0.5, now, smooth);
  }
}
