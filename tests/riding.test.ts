import { describe, expect, it } from 'vitest';
import { Simulation } from '../src/sim/sim';
import { NEUTRAL_INPUT, type InputState, type RideMode } from '../src/sim/input';

const FULL_THROTTLE: InputState = { ...NEUTRAL_INPUT, throttle: 1 };

function ride(mode: RideMode, seconds: number, input: InputState = FULL_THROTTLE): Simulation {
  const simulation = new Simulation(mode);
  // Let the bike settle on the ground first.
  for (let step = 0; step < 120; step += 1) simulation.step(NEUTRAL_INPUT);
  const steps = Math.round(seconds * 120);
  for (let step = 0; step < steps; step += 1) simulation.step(input);
  return simulation;
}

function rideProWithClutchLaunch(seconds: number): Simulation {
  const simulation = new Simulation('pro');
  for (let step = 0; step < 120; step += 1) simulation.step(NEUTRAL_INPUT);

  const revSteps = 60;
  const clutchReleaseSteps = 72;
  for (let step = 0; step < revSteps; step += 1) {
    simulation.step({ ...FULL_THROTTLE, clutch: 1 });
  }
  for (let step = 0; step < clutchReleaseSteps; step += 1) {
    const clutch = 0.9 * (1 - step / (clutchReleaseSteps - 1));
    simulation.step({ ...FULL_THROTTLE, clutch });
  }
  const remainingSteps = Math.max(0, Math.round(seconds * 120) - revSteps - clutchReleaseSteps);
  for (let step = 0; step < remainingSteps; step += 1) simulation.step(FULL_THROTTLE);
  return simulation;
}

describe('riding', () => {
  for (const mode of ['rookie', 'pro'] as const) {
    it(`drives forward on full throttle in ${mode}`, () => {
      const start = new Simulation(mode).getSnapshot().position.x;
      const simulation = mode === 'pro' ? rideProWithClutchLaunch(4.5) : ride(mode, 3);
      const snapshot = simulation.getSnapshot();
      expect(snapshot.crashed).toBe(false);
      expect(snapshot.position.x - start).toBeGreaterThan(10);
      expect(snapshot.velocity.x).toBeGreaterThan(5);
    });
  }

  it('keeps the wheels attached to the frame', () => {
    const simulation = ride('rookie', 2);
    expect(simulation.world.getJointCount()).toBe(2);
    const frame = simulation.bike.frame.getPosition();
    const rear = simulation.bike.rearWheel.getPosition();
    const front = simulation.bike.frontWheel.getPosition();
    expect(Math.hypot(rear.x - frame.x, rear.y - frame.y)).toBeLessThan(1.2);
    expect(Math.hypot(front.x - frame.x, front.y - frame.y)).toBeLessThan(1.2);
  });

  it('stays still with no input', () => {
    const start = new Simulation('rookie').getSnapshot().position.x;
    const snapshot = ride('rookie', 2, NEUTRAL_INPUT).getSnapshot();
    expect(Math.abs(snapshot.position.x - start)).toBeLessThan(1);
  });

  it('climbs a steep uphill slope from zero momentum in rookie mode (e.g. after respawn)', () => {
    const simulation = new Simulation('rookie', 'neon-sprint');
    // Place bike at zero momentum directly on the 28-degree uphill ramp (105,0) -> (120,8)
    const startX = 110;
    const startY = 3.8;
    simulation.bike.frame.setPosition({ x: startX, y: startY } as never);
    simulation.bike.rearWheel.setPosition({ x: startX - 0.68, y: startY - 0.22 } as never);
    simulation.bike.frontWheel.setPosition({ x: startX + 0.72, y: startY - 0.22 } as never);
    simulation.bike.frame.setLinearVelocity({ x: 0, y: 0 } as never);
    simulation.bike.rearWheel.setLinearVelocity({ x: 0, y: 0 } as never);
    simulation.bike.frontWheel.setLinearVelocity({ x: 0, y: 0 } as never);

    // Let wheels touch the slope briefly, then hold full throttle for 4 seconds
    for (let step = 0; step < 30; step += 1) simulation.step(NEUTRAL_INPUT);
    for (let step = 0; step < 480; step += 1) simulation.step(FULL_THROTTLE);

    const snapshot = simulation.getSnapshot();
    expect(snapshot.crashed).toBe(false);
    // Must climb up and past the ramp crest (x = 120) instead of rolling backward
    expect(snapshot.position.x).toBeGreaterThan(120);
    expect(snapshot.velocity.x).toBeGreaterThan(3);
  });

  it('does not apply rookie hill-start auto-clutch to pro mode', () => {
    const simulation = new Simulation('pro', 'neon-sprint');
    const startX = 110;
    const startY = 3.8;
    simulation.bike.frame.setPosition({ x: startX, y: startY } as never);
    simulation.bike.rearWheel.setPosition({ x: startX - 0.68, y: startY - 0.22 } as never);
    simulation.bike.frontWheel.setPosition({ x: startX + 0.72, y: startY - 0.22 } as never);
    simulation.bike.frame.setLinearVelocity({ x: 0, y: 0 } as never);
    simulation.bike.rearWheel.setLinearVelocity({ x: 0, y: 0 } as never);
    simulation.bike.frontWheel.setLinearVelocity({ x: 0, y: 0 } as never);

    for (let step = 0; step < 30; step += 1) simulation.step(NEUTRAL_INPUT);
    // In Pro mode, dumping full throttle with no clutch launch stalls or fails to climb like Rookie
    for (let step = 0; step < 240; step += 1) simulation.step(FULL_THROTTLE);
    const snapshot = simulation.getSnapshot();
    expect(snapshot.stalled || snapshot.position.x < 115).toBe(true);
  });
});
