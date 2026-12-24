import { describe, expect, it } from 'vitest';
import { AUDIO, ENGINE } from '../src/config';
import { MixController, VoiceAllocator, type AudioTelemetry } from '../src/audio/mix-controller';
import { AUDIO_BUSES, CUE_SPECS } from '../src/audio/sound-spec';

function makeTelemetry(overrides: Partial<AudioTelemetry> = {}): AudioTelemetry {
  return {
    rpm: 2200,
    throttle: 0,
    brake: 0,
    clutch: 0,
    gear: 1,
    speed: 0,
    lean: 0,
    rearWheelGrounded: true,
    frontWheelGrounded: true,
    airClearanceMeters: 0,
    wheelie: false,
    crashed: false,
    stalled: false,
    boost: false,
    runStatus: 'racing',
    modalOpen: false,
    cleanLandingStreak: 0,
    ...overrides,
  };
}

describe('VoiceAllocator (voice limits, priority stealing, runtime variation)', () => {
  it('enforces per-bus and global voice caps with priority-based stealing', () => {
    const pool = new VoiceAllocator(4);

    // Fill all 4 slots with concurrently active voices of varying priorities
    const v1 = pool.allocate('decelPop', 0.0);    // prio 58, ends 0.14
    const v2 = pool.allocate('shift', 0.01);      // prio 76, ends 0.19
    const v3 = pool.allocate('landing', 0.02);    // prio 82, ends 0.36
    const v4 = pool.allocate('checkpoint', 0.03); // prio 84, ends 0.45
    expect([v1, v2, v3, v4].every((v) => v !== null)).toBe(true);
    expect(pool.activeCount).toBe(4);

    // Higher-priority crash (prio 100) steals lowest-priority voice (decelPop, id = v1.id)
    const crashVoice = pool.allocate('crash', 0.04);
    expect(crashVoice).not.toBeNull();
    expect(crashVoice!.stolenVoiceId).toBe(v1!.id);
    expect(pool.activeCount).toBe(4);

    // Lower-priority decelPop (prio 58) fails gracefully while all 4 higher-priority voices are active
    const rejected = pool.allocate('decelPop', 0.1);
    expect(rejected).toBeNull();
  });

  it('never repeats the same variation twice in a row and keeps pitch jitter within bounds', () => {
    const pool = new VoiceAllocator(20);
    const spec = CUE_SPECS.landing;
    let prevVariation = -1;
    let t = 0;

    // Even with a constant RNG returning 0, round-robin guarantees non-repeating variations
    for (let i = 0; i < 10; i++) {
      const voice = pool.allocate('landing', t, () => 0);
      expect(voice).not.toBeNull();
      expect(voice!.variationIndex).not.toBe(prevVariation);
      expect(voice!.pitchMultiplier).toBeGreaterThanOrEqual(1 - spec.pitchJitter - 1e-6);
      expect(voice!.pitchMultiplier).toBeLessThanOrEqual(1 + spec.pitchJitter + 1e-6);
      prevVariation = voice!.variationIndex;
      t += spec.minCooldownSeconds + 0.05;
    }
  });
});

describe('MixController (priority ducking, powertrain synthesis, adaptive music)', () => {
  it('ducks lower-priority buses on critical crash and recovers smoothly', () => {
    const mix = new MixController();
    const cruising = makeTelemetry({ rpm: 6500, throttle: 0.7, speed: 22 });

    // Settle baseline gains
    for (let i = 0; i < 20; i++) mix.update(cruising, 0.05);
    const baseline = mix.update(cruising, 0.016);

    mix.triggerCue('crash');
    // Step 100ms into the duck hold
    for (let i = 0; i < 6; i++) mix.update(cruising, 0.016);
    const ducked = mix.update(cruising, 0.016);

    expect(ducked.busGains.music).toBeLessThan(baseline.busGains.music * 0.55);
    expect(ducked.busGains.ambience).toBeLessThan(baseline.busGains.ambience * 0.65);
    expect(ducked.busGains.vehicle).toBeLessThan(baseline.busGains.vehicle * 0.75);
    // Critical bus itself stays un-ducked
    expect(ducked.busGains.critical).toBeCloseTo(AUDIO_BUSES.critical.baseGain, 2);

    // After 1.5s, duck envelopes finish and buses recover near baseline
    for (let i = 0; i < 40; i++) mix.update(cruising, 0.04);
    const recovered = mix.update(cruising, 0.04);
    expect(recovered.busGains.music).toBeGreaterThan(baseline.busGains.music * 0.92);
    expect(recovered.busGains.vehicle).toBeGreaterThan(baseline.busGains.vehicle * 0.92);
  });

  it('attenuates riding buses and low-passes engine in menus while keeping UI bus crisp', () => {
    const mix = new MixController();
    const modal = makeTelemetry({ rpm: 4000, speed: 12, modalOpen: true });

    for (let i = 0; i < 30; i++) mix.update(modal, 0.03);
    const frame = mix.update(modal, 0.03);

    expect(frame.busGains.vehicle).toBeLessThan(AUDIO_BUSES.vehicle.baseGain * 0.25);
    expect(frame.busGains.ambience).toBeLessThan(AUDIO_BUSES.ambience.baseGain * 0.35);
    expect(frame.vehicleModalCutoffHz).toBeLessThan(1200);
    expect(frame.busGains.ui).toBeCloseTo(AUDIO_BUSES.ui.baseGain, 2);
  });

  it('drives realistic powertrain harmonics, rev-limiter stutter, decel pops, and surface/aero cues', () => {
    const mix = new MixController();

    const idle = mix.update(makeTelemetry({ rpm: ENGINE.idleRpm, throttle: 0, speed: 0 }), 0.016);
    const wot = mix.update(
      makeTelemetry({ rpm: ENGINE.redlineRpm + 200, throttle: 1, speed: 34, gear: 5 }),
      0.016,
    );

    expect(wot.engine.firingHz).toBeGreaterThan(idle.engine.firingHz * 3);
    expect(wot.engine.harmonic3Gain).toBeGreaterThan(idle.engine.harmonic3Gain);
    expect(wot.engine.limiterActive).toBe(true);
    expect(wot.environment.tireRumbleGain).toBeGreaterThan(0.15);
    expect(wot.environment.windGain).toBeGreaterThan(idle.environment.windGain + 0.15);

    // Snapping throttle shut from high RPM triggers an exhaust decel pop
    const decel = mix.update(
      makeTelemetry({ rpm: AUDIO.decelPopMinRpm + 1000, throttle: 0, speed: 28 }),
      0.016,
    );
    expect(decel.engine.triggerDecelPop).toBe(true);

    // Lifting off the ground drops tire rumble to 0 and adds airborne wind lift
    const airborne = mix.update(
      makeTelemetry({
        rpm: 8500,
        throttle: 0.5,
        speed: 30,
        rearWheelGrounded: false,
        frontWheelGrounded: false,
        airClearanceMeters: 4.5,
      }),
      0.016,
    );
    expect(airborne.environment.tireRumbleGain).toBe(0);
    expect(airborne.environment.windGain).toBeGreaterThan(0.25);

    // Hard braking at speed on the ground produces brake bite
    const braking = mix.update(
      makeTelemetry({ rpm: 5000, throttle: 0, brake: 0.95, speed: 22 }),
      0.016,
    );
    expect(braking.environment.brakeSquealGain).toBeGreaterThan(0.08);
  });

  it('scales adaptive vertical music layers with riding intensity and respects mute/music toggles', () => {
    const mix = new MixController();

    // Idle state: pad + light bass, no lead
    const idleTel = makeTelemetry({ rpm: ENGINE.idleRpm, speed: 0 });
    for (let i = 0; i < 40; i++) mix.update(idleTel, 0.04);
    const idleFrame = mix.update(idleTel, 0.04);
    expect(idleFrame.music.padGain).toBeGreaterThan(0.2);
    expect(idleFrame.music.percussionGain).toBe(0);
    expect(idleFrame.music.leadGain).toBe(0);

    // High-speed airborne stunt with streak: percussion and lead both engage
    const hypeTel = makeTelemetry({
      rpm: 10500,
      throttle: 1,
      speed: 36,
      rearWheelGrounded: false,
      frontWheelGrounded: false,
      airClearanceMeters: 3.2,
      boost: true,
      cleanLandingStreak: 2,
    });
    for (let i = 0; i < 60; i++) mix.update(hypeTel, 0.04);
    const hypeFrame = mix.update(hypeTel, 0.04);
    expect(hypeFrame.music.percussionGain).toBeGreaterThan(0.25);
    expect(hypeFrame.music.leadGain).toBeGreaterThan(0.15);

    // Music toggle zeroes only the music bus
    mix.toggleMusic();
    for (let i = 0; i < 20; i++) mix.update(hypeTel, 0.04);
    const noMusic = mix.update(hypeTel, 0.04);
    expect(noMusic.busGains.music).toBeLessThan(0.005);
    expect(noMusic.busGains.vehicle).toBeGreaterThan(0.5);

    // Master mute zeroes all buses
    mix.toggleMute();
    for (let i = 0; i < 20; i++) mix.update(hypeTel, 0.04);
    const muted = mix.update(hypeTel, 0.04);
    expect(muted.busGains.vehicle).toBeLessThan(0.005);
    expect(muted.busGains.critical).toBeLessThan(0.005);
  });

  it('gives Pro mode cafe racer a distinct single-cylinder thumper engine voice compared to Rookie sportbike', () => {
    const rookieMix = new MixController();
    const proMix = new MixController();

    const rookieIdle = rookieMix.update(
      makeTelemetry({ mode: 'rookie', rpm: ENGINE.idleRpm, throttle: 0.2, clutch: 1 }),
      0.016,
    );
    const proIdle = proMix.update(
      makeTelemetry({ mode: 'pro', rpm: ENGINE.idleRpm, throttle: 0.2, clutch: 1 }),
      0.016,
    );

    const rookieWot = rookieMix.update(
      makeTelemetry({ mode: 'rookie', rpm: 9500, throttle: 1, speed: 28, gear: 4, clutch: 1 }),
      0.016,
    );
    const proWot = proMix.update(
      makeTelemetry({ mode: 'pro', rpm: 9500, throttle: 1, speed: 28, gear: 4, clutch: 1 }),
      0.016,
    );

    // Pro single-cylinder thumper fires lower, pushes heavier sub/fundamental, warms the exhaust formant/cutoff, and pulses rhythmically
    expect(proIdle.engine.engineStyle).toBe('pro');
    expect(proIdle.engine.firingHz).toBeLessThan(rookieIdle.engine.firingHz * 0.75);
    expect(proWot.engine.firingHz).toBeLessThan(rookieWot.engine.firingHz * 0.7);
    expect(proIdle.engine.subGain).toBeGreaterThan(rookieIdle.engine.subGain);
    expect(proWot.engine.harmonic3Gain).toBeLessThan(rookieWot.engine.harmonic3Gain);
    expect(proWot.engine.formantHz).toBeLessThan(rookieWot.engine.formantHz);
    expect(proWot.engine.filterCutoffHz).toBeLessThan(rookieWot.engine.filterCutoffHz);
    expect(rookieIdle.engine.thumpDepth).toBe(0);
    expect(proIdle.engine.thumpDepth).toBeGreaterThan(0.2);
    expect(proIdle.engine.thumpRateHz).toBeGreaterThan(6);
    expect(proWot.engine.thumpRateHz).toBeGreaterThan(proIdle.engine.thumpRateHz);
  });

  it('triggers realistic clutch pull/release cues, continuous basket chatter, and RPM-scaled bite intensity in Pro mode', () => {
    const mix = new MixController();

    // Start in Rookie then switch to Pro: mode transition must not falsely fire a clutch cue
    mix.update(makeTelemetry({ mode: 'rookie', rpm: 3000, clutch: 0.3 }), 0.016);
    const switched = mix.update(makeTelemetry({ mode: 'pro', rpm: 3000, clutch: 1 }), 0.016);
    expect(switched.engine.triggerClutchCue).toBeNull();
    expect(switched.engine.clutchChatterGain).toBe(0);

    // Pulling clutch lever in (engagement 1 -> 0) fires 'pull' once and starts basket chatter
    const pulled = mix.update(makeTelemetry({ mode: 'pro', rpm: 4500, throttle: 0.2, clutch: 0 }), 0.016);
    expect(pulled.engine.triggerClutchCue).toBe('pull');
    expect(pulled.engine.clutchChatterGain).toBeGreaterThan(0.03);

    // Holding clutch in does not re-trigger 'pull', while chatter stays active
    const held = mix.update(makeTelemetry({ mode: 'pro', rpm: 5000, throttle: 0.3, clutch: 0.05 }), 0.016);
    expect(held.engine.triggerClutchCue).toBeNull();
    expect(held.engine.clutchChatterGain).toBeGreaterThan(0.03);

    // Releasing clutch at high RPM + throttle fires 'release' with strong bite intensity and stops chatter
    const highRpmRelease = mix.update(
      makeTelemetry({ mode: 'pro', rpm: 9200, throttle: 0.9, clutch: 1 }),
      0.016,
    );
    expect(highRpmRelease.engine.triggerClutchCue).toBe('release');
    expect(highRpmRelease.engine.clutchChatterGain).toBe(0);

    // Compare against gentle idle clutch release
    mix.update(makeTelemetry({ mode: 'pro', rpm: ENGINE.idleRpm, throttle: 0, clutch: 0 }), 0.016);
    const idleRelease = mix.update(
      makeTelemetry({ mode: 'pro', rpm: ENGINE.idleRpm, throttle: 0, clutch: 1 }),
      0.016,
    );
    expect(idleRelease.engine.triggerClutchCue).toBe('release');
    expect(highRpmRelease.engine.clutchIntensity).toBeGreaterThan(idleRelease.engine.clutchIntensity);

    // Clutch cues allocate cleanly with non-repeating variations
    const vPull = mix.triggerCue('clutchPull', () => 0);
    const vRel = mix.triggerCue('clutchRelease', () => 0);
    expect(vPull).not.toBeNull();
    expect(vRel).not.toBeNull();
    expect(CUE_SPECS.clutchPull.variationCount).toBeGreaterThanOrEqual(3);
    expect(CUE_SPECS.clutchRelease.variationCount).toBeGreaterThanOrEqual(3);
  });
});
