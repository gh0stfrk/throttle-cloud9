import { describe, expect, it } from 'vitest';
import { CELEBRATION } from '../src/config';
import { confettiLaunchVelocity, createFireworkSchedule, stepParticle } from '../src/render/celebration';

/** Small deterministic PRNG so the visual helpers can be tested repeatably. */
function seeded(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

describe('finish-line celebration', () => {
  it('schedules the configured fireworks in launch order, on screen, within the span', () => {
    const plans = createFireworkSchedule(CELEBRATION.fireworkCount, CELEBRATION.fireworkSpanSeconds, 6, seeded(7));
    expect(plans).toHaveLength(CELEBRATION.fireworkCount);
    for (let i = 1; i < plans.length; i += 1) expect(plans[i].launchAt).toBeGreaterThanOrEqual(plans[i - 1].launchAt);
    for (const plan of plans) {
      expect(plan.launchAt).toBeGreaterThanOrEqual(0);
      expect(plan.launchAt).toBeLessThanOrEqual(CELEBRATION.fireworkSpanSeconds + 0.1);
      expect(plan.xFraction).toBeGreaterThanOrEqual(0.12);
      expect(plan.xFraction).toBeLessThanOrEqual(0.88);
      // Bursts happen in the upper part of the screen, above the bike and HUD.
      expect(plan.burstYFraction).toBeGreaterThan(0.1);
      expect(plan.burstYFraction).toBeLessThan(0.4);
      expect(Number.isInteger(plan.colorIndex)).toBe(true);
      expect(plan.colorIndex).toBeGreaterThanOrEqual(0);
      expect(plan.colorIndex).toBeLessThan(6);
    }
  });

  it('alternates firework sides so bursts do not stack', () => {
    const plans = createFireworkSchedule(4, 2, 6, () => 0.5);
    const sides = plans.map((p) => Math.sign(p.xFraction - 0.5));
    expect(new Set(sides).size).toBe(2);
  });

  it('steps particles with gravity and drag, independent of frame splitting', () => {
    const a = { x: 0, y: 0, vx: 100, vy: -200 };
    const b = { ...a };
    // The layer clamps frame time to 0.05 s; compare one such step with five small ones.
    stepParticle(a, 0.05, 500, 1.5);
    for (let i = 0; i < 5; i += 1) stepParticle(b, 0.01, 500, 1.5);
    expect(a.vy).toBeGreaterThan(-200);
    expect(a.vx).toBeLessThan(100);
    // Close enough for visuals at different frame rates.
    expect(Math.abs(a.x - b.x)).toBeLessThan(1.5);
    expect(Math.abs(a.y - b.y)).toBeLessThan(3);
  });

  it('fires confetti up and inward from each bottom corner', () => {
    const left = confettiLaunchVelocity(true, 1000, () => 0.5);
    const right = confettiLaunchVelocity(false, 1000, () => 0.5);
    expect(left.vx).toBeGreaterThan(0);
    expect(right.vx).toBeLessThan(0);
    expect(left.vy).toBeLessThan(0);
    expect(right.vy).toBeLessThan(0);
    expect(Math.hypot(left.vx, left.vy)).toBeCloseTo(1000);
  });

  it('keeps the results screen back long enough to see the show, but not for a timeout', () => {
    expect(CELEBRATION.resultsDelaySeconds).toBeGreaterThan(CELEBRATION.fireworkSpanSeconds);
    expect(CELEBRATION.timeoutResultsDelaySeconds).toBeLessThan(CELEBRATION.resultsDelaySeconds);
  });
});
