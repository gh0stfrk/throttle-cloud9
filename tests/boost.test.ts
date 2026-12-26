import { describe, expect, it } from 'vitest';
import { BOOST, PHYSICS } from '../src/config';
import { NEUTRAL_INPUT, type InputState, type RideMode } from '../src/sim/input';
import { Simulation, type SimulationEvent } from '../src/sim/sim';

const THROTTLE: InputState = { ...NEUTRAL_INPUT, throttle: 1 };
const BOOST_PRESS: InputState = { ...THROTTLE, boost: true };
const BURN_STEPS = Math.round(BOOST.durationSeconds / PHYSICS.stepSeconds);

function run(sim: Simulation, steps: number, input: InputState = THROTTLE): SimulationEvent[] {
  const events: SimulationEvent[] = [];
  for (let i = 0; i < steps; i += 1) {
    sim.step(input);
    events.push(...sim.events);
  }
  return events;
}

type Internals = {
  wheelie: boolean;
  boostMeter: number;
  events: SimulationEvent[];
  updateBoost(input: InputState, redlineUpshift: boolean): void;
};

function rolling(mode: RideMode): Simulation {
  const sim = new Simulation(mode, 'neon-sprint');
  run(sim, 120, NEUTRAL_INPUT);
  run(sim, 120);
  return sim;
}

describe('boost', () => {
  it('starts every run full, so the first press always works', () => {
    const sim = new Simulation('rookie');
    expect(sim.getSnapshot().boostMeter).toBe(1);
    expect(sim.getSnapshot().boostReady).toBe(true);
    run(sim, 10);
    sim.restart();
    expect(sim.getSnapshot().boostMeter).toBe(1);
  });

  for (const mode of ['rookie', 'pro'] as const) {
    it(`fires on the boost button in ${mode === 'rookie' ? 'Auto' : 'Manual'} and burns for the set time`, () => {
      const sim = rolling(mode);
      // Holding throttle alone never fires it.
      expect(run(sim, 30)).not.toContain('boost');
      const events = run(sim, 1, BOOST_PRESS);
      expect(events).toContain('boost');
      expect(sim.getSnapshot().boostActive).toBe(true);
      expect(sim.getSnapshot().boostMeter).toBeLessThan(0.05);
      // Holding the button does not re-fire; the burn ends on time.
      run(sim, BURN_STEPS - 3, BOOST_PRESS);
      expect(sim.getSnapshot().boostActive).toBe(true);
      run(sim, 5, BOOST_PRESS);
      expect(sim.getSnapshot().boostActive).toBe(false);
    });
  }

  it('says it is charging when pressed before the meter is full', () => {
    const sim = rolling('rookie');
    run(sim, 1, BOOST_PRESS);
    run(sim, BURN_STEPS + 5);
    const events = run(sim, 1, BOOST_PRESS);
    expect(events).toContain('boostCharging');
    expect(events).not.toContain('boost');
  });

  it('gives more drive: a boosted bike gets further than an identical unboosted one', () => {
    const plain = rolling('rookie');
    const boosted = rolling('rookie');
    run(plain, 1);
    run(boosted, 1, BOOST_PRESS);
    run(plain, BURN_STEPS);
    run(boosted, BURN_STEPS);
    expect(boosted.getSnapshot().position.x).toBeGreaterThan(plain.getSnapshot().position.x + 0.2);
  });

  it('refills slowly over time and faster from landings, wheelies and Manual redline upshifts', () => {
    const sim = rolling('pro');
    const internal = sim as unknown as Internals;
    const passive = BOOST.passivePerSecond * PHYSICS.stepSeconds;
    const tick = (redline = false): void => internal.updateBoost(THROTTLE, redline);

    internal.boostMeter = 0;
    internal.events = [];
    tick();
    expect(internal.boostMeter).toBeCloseTo(passive);

    internal.events = ['cleanLanding'];
    tick();
    expect(internal.boostMeter).toBeCloseTo(passive * 2 + BOOST.cleanLanding);

    internal.events = [];
    internal.wheelie = true;
    tick();
    internal.wheelie = false;
    tick(true);
    expect(internal.boostMeter).toBeCloseTo(
      passive * 4 + BOOST.cleanLanding + BOOST.wheeliePerSecond * PHYSICS.stepSeconds + BOOST.redlineShift,
    );

    // Caps at full and announces it once.
    internal.boostMeter = BOOST.capacity - 1;
    internal.events = ['cleanLanding'];
    tick();
    expect(internal.boostMeter).toBe(BOOST.capacity);
    expect(internal.events).toContain('boostReady');
  });

  it('does not charge or fire before green', () => {
    const sim = new Simulation('rookie');
    sim.setStartHoldProvider(() => 2);
    sim.restart();
    sim.signalReady();
    expect(run(sim, 60, BOOST_PRESS)).not.toContain('boost');
  });
});
