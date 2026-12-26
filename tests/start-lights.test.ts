import { describe, expect, it } from 'vitest';
import { START_LIGHTS, PHYSICS } from '../src/config';
import { NEUTRAL_INPUT, type InputState, type RideMode } from '../src/sim/input';
import { Simulation, type SimulationEvent } from '../src/sim/sim';

const HOLD = 1.5;
const GREEN_AT = START_LIGHTS.buildSeconds + HOLD;
const GREEN_STEP = Math.round(GREEN_AT / PHYSICS.stepSeconds);

function staged(mode: RideMode = 'rookie', hold = HOLD): Simulation {
  const sim = new Simulation(mode);
  sim.setStartHoldProvider(() => hold);
  sim.restart();
  // Player read the screen and pressed READY.
  sim.signalReady();
  return sim;
}

function run(sim: Simulation, steps: number, input: InputState = NEUTRAL_INPUT): SimulationEvent[] {
  const events: SimulationEvent[] = [];
  for (let i = 0; i < steps; i += 1) {
    sim.step(input);
    events.push(...sim.events);
  }
  return events;
}

const THROTTLE: InputState = { ...NEUTRAL_INPUT, throttle: 1 };

describe('start lights', () => {
  it('lights the reds one by one, then goes green and starts the clock', () => {
    const sim = staged();
    const beforeGreen = run(sim, GREEN_STEP - 2);
    expect(beforeGreen.filter((e) => e === 'lightRed')).toHaveLength(START_LIGHTS.lightCount);
    expect(beforeGreen).not.toContain('lightGreen');
    let snap = sim.getSnapshot();
    expect(snap.startLights.phase).toBe('red');
    expect(snap.startLights.lit).toBe(START_LIGHTS.lightCount);
    expect(snap.runTimeSeconds).toBe(0);

    const atGreen = run(sim, 4);
    expect(atGreen).toContain('lightGreen');
    snap = sim.getSnapshot();
    expect(snap.startLights.phase).toBe('green');
    expect(snap.runTimeSeconds).toBeGreaterThan(0);
    expect(snap.falseStart).toBe(false);
  });

  it('holds the bike on the line during the reds', () => {
    const sim = staged('pro');
    const startX = sim.getSnapshot().position.x;
    // Manual rider revs with the clutch in: legal, and the bike must not creep.
    run(sim, GREEN_STEP - 5, { ...THROTTLE, clutch: 1 });
    const snap = sim.getSnapshot();
    expect(Math.abs(snap.position.x - startX)).toBeLessThan(0.05);
    expect(snap.falseStart).toBe(false);
    expect(snap.rpm).toBeGreaterThan(3000);
  });

  it('calls a false start for throttle before green in Auto and adds 0.50 s', () => {
    const sim = staged('rookie');
    run(sim, 60);
    const early = run(sim, 10, THROTTLE);
    expect(early).toContain('falseStart');
    expect(sim.getSnapshot().position.x).toBeCloseTo(sim.getSnapshot().position.x);
    run(sim, GREEN_STEP, THROTTLE);
    const snap = sim.getSnapshot();
    expect(snap.falseStart).toBe(true);
    expect(snap.reactionTimeSeconds).toBe(0);
    // Clock = penalty + ride time.
    expect(snap.runTimeSeconds - snap.rideTimeSeconds).toBeCloseTo(START_LIGHTS.falseStartPenaltySeconds, 6);
  });

  it('measures reaction time from green to the first throttle', () => {
    const sim = staged('rookie');
    run(sim, GREEN_STEP + 1);
    expect(sim.getSnapshot().reactionTimeSeconds).toBeNull();
    const wait = 36; // 0.3 s
    run(sim, wait - 1);
    run(sim, 1, THROTTLE);
    const snap = sim.getSnapshot();
    expect(snap.reactionTimeSeconds).not.toBeNull();
    expect(snap.reactionTimeSeconds!).toBeGreaterThan(0.25);
    expect(snap.reactionTimeSeconds!).toBeLessThan(0.35);
    expect(snap.falseStart).toBe(false);
    expect(snap.runTimeSeconds).toBeCloseTo(snap.rideTimeSeconds, 6);
  });

  it('in Manual, the go is the clutch release with throttle on', () => {
    const sim = staged('pro');
    run(sim, GREEN_STEP + 24, { ...THROTTLE, clutch: 1 });
    expect(sim.getSnapshot().reactionTimeSeconds).toBeNull();
    run(sim, 1, THROTTLE);
    const snap = sim.getSnapshot();
    expect(snap.falseStart).toBe(false);
    expect(snap.reactionTimeSeconds).toBeGreaterThan(0.1);
  });

  it('with no hold (attract demo, default) goes green on the first step with no lights', () => {
    const sim = new Simulation('rookie');
    const events = run(sim, 2);
    expect(events).not.toContain('lightRed');
    expect(events).not.toContain('lightGreen');
    expect(sim.getSnapshot().startLights.phase).toBe('off');
    expect(sim.getSnapshot().runTimeSeconds).toBeGreaterThan(0);
  });

  it('is deterministic for the same hold and inputs', () => {
    const a = staged('rookie', 2.1);
    const b = staged('rookie', 2.1);
    for (const sim of [a, b]) {
      run(sim, 100);
      run(sim, 400, THROTTLE);
    }
    expect(a.getSnapshot().position).toEqual(b.getSnapshot().position);
    expect(a.getSnapshot().runTimeSeconds).toBe(b.getSnapshot().runTimeSeconds);
  });

  it('waits on a READY step: no lights, no clock and no false start until the player is ready', () => {
    const sim = new Simulation('rookie');
    sim.setStartHoldProvider(() => HOLD);
    sim.restart();
    const startX = sim.getSnapshot().position.x;
    // Long read of the screen, even with throttle on: nothing starts, nothing is penalised.
    const waiting = run(sim, 600, THROTTLE);
    expect(waiting).not.toContain('lightRed');
    expect(waiting).not.toContain('falseStart');
    let snap = sim.getSnapshot();
    expect(snap.startLights.phase).toBe('ready');
    expect(snap.runTimeSeconds).toBe(0);
    expect(Math.abs(snap.position.x - startX)).toBeLessThan(0.05);
    expect(sim.isWaitingForReady).toBe(true);

    expect(sim.signalReady()).toBe(true);
    expect(sim.signalReady()).toBe(false);
    expect(run(sim, 2)).toContain('lightRed');
    snap = sim.getSnapshot();
    expect(snap.startLights.phase).toBe('red');
  });

  it('has no READY step in the attract demo (no lights)', () => {
    const sim = new Simulation('rookie');
    expect(sim.signalReady()).toBe(false);
    expect(sim.getSnapshot().startLights.phase).toBe('off');
  });

  it('re-arms the lights on every restart', () => {
    const sim = staged('rookie');
    run(sim, GREEN_STEP + 10, THROTTLE);
    sim.restart();
    const snap = sim.getSnapshot();
    expect(snap.startLights.phase).toBe('ready');
    expect(snap.falseStart).toBe(false);
    expect(snap.reactionTimeSeconds).toBeNull();
    expect(snap.runTimeSeconds).toBe(0);
  });
});
