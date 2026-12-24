import { describe, expect, it } from 'vitest';
import { ENGINE, RUMBLE } from '../src/config';
import { HapticsController, type HapticTelemetry } from '../src/platform/haptics';

function makeTelemetry(overrides: Partial<HapticTelemetry> = {}): HapticTelemetry {
  return {
    mode: 'rookie',
    rpm: 6000,
    throttle: 0.8,
    brake: 0,
    speed: 18,
    boost: false,
    rearWheelGrounded: true,
    frontWheelGrounded: true,
    stalled: false,
    crashed: false,
    runStatus: 'racing',
    paused: false,
    reducedMotion: false,
    ...overrides,
  };
}

function settleContinuous(
  controller: HapticsController,
  telemetry: HapticTelemetry,
  startMs = 0,
  steps = 8,
) {
  let last = null;
  for (let i = 0; i < steps; i += 1) {
    const cmd = controller.updateContinuous(telemetry, startMs + i * RUMBLE.continuousIntervalMs);
    if (cmd) last = cmd;
  }
  return last;
}

describe('HapticsController', () => {
  it('keeps high-RPM continuous haptics subtle and fades heavy-motor buzz instead of shaking aggressively', () => {
    const midCtrl = new HapticsController();
    const midCmd = settleContinuous(
      midCtrl,
      makeTelemetry({ rpm: 6500, throttle: 1, speed: 22 }),
    );
    expect(midCmd).not.toBeNull();

    const highCtrl = new HapticsController();
    const highCmd = settleContinuous(
      highCtrl,
      makeTelemetry({ rpm: ENGINE.redlineRpm, throttle: 1, speed: 32 }),
    );
    expect(highCmd).not.toBeNull();

    // Must stay strictly below the gentle ceilings (far below the old 0.18 strong / 0.35 weak)
    expect(highCmd!.strongMagnitude).toBeLessThanOrEqual(RUMBLE.maxContinuousStrong * RUMBLE.masterScale + 1e-6);
    expect(highCmd!.weakMagnitude).toBeLessThanOrEqual(RUMBLE.maxContinuousWeak * RUMBLE.masterScale + 1e-6);
    expect(highCmd!.strongMagnitude).toBeLessThan(0.06);
    expect(highCmd!.weakMagnitude).toBeLessThan(0.11);

    // Heavy motor fades down at redline compared to mid-RPM torque band so palms never buzz
    expect(highCmd!.strongMagnitude).toBeLessThan(midCmd!.strongMagnitude);
  });

  it('produces a soft rhythmic shift-point pulse near redline instead of a flat buzz', () => {
    const controller = new HapticsController();
    const samples: number[] = [];
    const telemetry = makeTelemetry({ rpm: ENGINE.redlineRpm, throttle: 1, speed: 26 });
    // Warm up smoothing first, then sample across multiple redline pulse phases
    for (let i = 0; i < 20; i += 1) {
      const cmd = controller.updateContinuous(telemetry, i * RUMBLE.continuousIntervalMs);
      if (i >= 6 && cmd) samples.push(cmd.weakMagnitude);
    }
    expect(samples.length).toBeGreaterThan(5);
    const minWeak = Math.min(...samples);
    const maxWeak = Math.max(...samples);
    expect(maxWeak - minWeak).toBeGreaterThan(0.008);
    expect(maxWeak).toBeLessThan(0.11);
  });

  it('dampens continuous rumble while airborne so jumps feel weightless', () => {
    const groundedCtrl = new HapticsController();
    const grounded = settleContinuous(
      groundedCtrl,
      makeTelemetry({ rpm: 8000, throttle: 0.9, speed: 24, rearWheelGrounded: true, frontWheelGrounded: true }),
    );

    const airCtrl = new HapticsController();
    const airborne = settleContinuous(
      airCtrl,
      makeTelemetry({ rpm: 8000, throttle: 0.9, speed: 24, rearWheelGrounded: false, frontWheelGrounded: false }),
    );

    expect(grounded).not.toBeNull();
    expect(airborne).not.toBeNull();
    expect(airborne!.weakMagnitude).toBeLessThan(grounded!.weakMagnitude * 0.45);
    expect(airborne!.strongMagnitude).toBeLessThan(grounded!.strongMagnitude * 0.45);
  });

  it('protects active discrete event impulses from being stomped by continuous ticks or lower-priority events', () => {
    const controller = new HapticsController();
    const landing = controller.triggerEvent('landing', 1000, { intensity: 0.7 });
    expect(landing).not.toBeNull();
    expect(landing!.duration).toBe(RUMBLE.landingDurationMs);

    // Continuous ticks during the landing impulse must not overwrite it
    expect(controller.updateContinuous(makeTelemetry(), 1020)).toBeNull();
    expect(controller.updateContinuous(makeTelemetry(), 1080)).toBeNull();

    // Lower-priority event (checkpoint/shift) during landing is ignored
    expect(controller.triggerEvent('checkpoint', 1030)).toBeNull();
    expect(controller.triggerEvent('shift', 1040)).toBeNull();

    // Higher-priority event (crash) CAN interrupt landing immediately
    const crash = controller.triggerEvent('crash', 1050, { intensity: 0.8 });
    expect(crash).not.toBeNull();
    expect(crash!.duration).toBe(RUMBLE.crashDurationMs);
    expect(crash!.strongMagnitude).toBeLessThan(0.75);

    // Once crash expires, continuous rumble resumes smoothly
    const resumed = controller.updateContinuous(makeTelemetry(), 1050 + RUMBLE.crashDurationMs + RUMBLE.continuousIntervalMs);
    expect(resumed).not.toBeNull();
  });

  it('scales landing intensity by impact velocity and gives Pro mode a warmer thump/shift feel', () => {
    const lightCtrl = new HapticsController();
    const softLanding = lightCtrl.triggerEvent('landing', 100, { intensity: 0.15 });
    const hardCtrl = new HapticsController();
    const hardLanding = hardCtrl.triggerEvent('landing', 100, { intensity: 0.95 });

    expect(softLanding).not.toBeNull();
    expect(hardLanding).not.toBeNull();
    expect(hardLanding!.strongMagnitude).toBeGreaterThan(softLanding!.strongMagnitude * 1.8);
    expect(hardLanding!.strongMagnitude).toBeLessThan(0.5);

    const rookieShift = new HapticsController().triggerEvent('shift', 100, { mode: 'rookie' });
    const proShift = new HapticsController().triggerEvent('shift', 100, { mode: 'pro' });
    expect(proShift!.strongMagnitude).toBeGreaterThan(rookieShift!.strongMagnitude);
  });

  it('silences continuous rumble when paused, stalled, finished, or in reduced-motion mode', () => {
    const controller = new HapticsController();
    const active = settleContinuous(controller, makeTelemetry({ rpm: 7000, throttle: 0.9 }), 0, 5);
    expect(active).not.toBeNull();
    expect(active!.weakMagnitude).toBeGreaterThan(0);

    // Transitioning to paused emits a single clean zero-stop command, then stays silent
    const stopCmd = controller.updateContinuous(makeTelemetry({ paused: true }), 500);
    expect(stopCmd).toEqual({ duration: 1, strongMagnitude: 0, weakMagnitude: 0 });
    expect(controller.updateContinuous(makeTelemetry({ paused: true }), 600)).toBeNull();

    // Reduced motion keeps continuous silent and attenuates discrete events
    expect(controller.updateContinuous(makeTelemetry({ reducedMotion: true }), 700)).toBeNull();
    const normalShift = new HapticsController().triggerEvent('shift', 100, { reducedMotion: false });
    const reducedShift = new HapticsController().triggerEvent('shift', 100, { reducedMotion: true });
    expect(reducedShift!.strongMagnitude).toBeLessThan(normalShift!.strongMagnitude * 0.5);
  });
});
