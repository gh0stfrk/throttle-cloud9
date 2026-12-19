import { describe, expect, it } from 'vitest';
import { ENGINE } from '../src/config';
import { createEngineState, fullThrottleTorque, stepEngine } from '../src/sim/engine';

describe('engine', () => {
  it('cuts at 12000 rpm and returns below 11550 rpm', () => {
    const atLimiter = stepEngine(createEngineState(11990), {
      throttle: 1,
      clutchEngagement: 0,
      clutchLoadTorque: 0,
      mode: 'pro',
      deltaSeconds: 1 / 120,
    });
    expect(atLimiter.limiterActive).toBe(true);
    expect(atLimiter.rpm).toBeGreaterThanOrEqual(ENGINE.limiterCutRpm);

    const backBelowHysteresis = stepEngine({ ...atLimiter, rpm: ENGINE.limiterReturnRpm }, {
      throttle: 0,
      clutchEngagement: 0,
      clutchLoadTorque: 0,
      mode: 'pro',
      deltaSeconds: 1 / 120,
    });
    expect(backBelowHysteresis.limiterActive).toBe(false);
  });

  it('stalls in Pro below the stall threshold with the clutch engaged', () => {
    const next = stepEngine(createEngineState(660), {
      throttle: 0,
      clutchEngagement: 1,
      clutchLoadTorque: 0,
      mode: 'pro',
      deltaSeconds: 0.2,
    });
    expect(next.stalled).toBe(true);
    expect(next.rpm).toBe(0);
  });

  it('cannot stall in Rookie and retains the specified torque curve endpoints', () => {
    const next = stepEngine(createEngineState(700), {
      throttle: 0,
      clutchEngagement: 1,
      clutchLoadTorque: 110,
      mode: 'rookie',
      deltaSeconds: 0.2,
    });
    expect(next.stalled).toBe(false);
    expect(next.rpm).toBeGreaterThanOrEqual(ENGINE.idleRpm);
    expect(fullThrottleTorque(800)).toBe(20);
    expect(fullThrottleTorque(9000)).toBe(42);
    expect(fullThrottleTorque(12000)).toBe(33);
  });
});