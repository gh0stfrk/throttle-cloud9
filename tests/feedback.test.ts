import { describe, expect, it } from 'vitest';
import { DISPLAY, GAME_FEEL } from '../src/config';
import { FeedbackController } from '../src/render/feedback';

describe('game-feel FeedbackController', () => {
  it('handles overlapping hit-stops 30 ms apart and restores timeScale to 1.0 after the longer stop', () => {
    const feel = new FeedbackController();
    feel.triggerHitStop(0.08, 0.05);
    let state = feel.update(0.03);
    expect(state.timeScale).toBeCloseTo(0.05, 5);

    // Second overlapping hit-stop 30 ms later extends deadline to 0.03 + 0.08 = 0.11 s
    feel.triggerHitStop(0.08, 0.05);
    state = feel.update(0.06); // t = 0.09 s (past first deadline, still inside second)
    expect(state.timeScale).toBeCloseTo(0.05, 5);

    state = feel.update(0.03); // t = 0.12 s (past second deadline)
    expect(state.timeScale).toBe(1);
  });

  it('decays trauma to 0 in real time even during an active hit-stop', () => {
    const feel = new FeedbackController();
    feel.addTrauma(0.9);
    feel.triggerHitStop(0.5, 0);

    const decaySteps = Math.ceil((1 / GAME_FEEL.traumaDecayPerSecond + 0.1) / 0.02);
    let state = feel.update(0.01);
    expect(state.timeScale).toBe(0);

    for (let i = 0; i < decaySteps; i += 1) {
      state = feel.update(0.02);
    }
    expect(state.trauma).toBe(0);
    expect(state.shakeX).toBe(0);
    expect(state.shakeY).toBe(0);
  });

  it('returns squash-and-stretch to exact rest (1, 1) after duration and on reset', () => {
    const feel = new FeedbackController();
    feel.triggerSquash(1.25, 0.8, 0.2);

    const mid = feel.update(0.05);
    expect(mid.squashX).not.toBe(1);
    expect(mid.squashY).not.toBe(1);

    feel.update(0.08);
    const end = feel.update(0.08);
    expect(end.squashX).toBe(1);
    expect(end.squashY).toBe(1);

    feel.triggerSquash(1.25, 0.8, 0.2);
    feel.reset();
    const afterReset = feel.update(0.016);
    expect(afterReset.squashX).toBe(1);
    expect(afterReset.squashY).toBe(1);
    expect(afterReset.timeScale).toBe(1);
    expect(afterReset.trauma).toBe(0);
  });

  it('enforces WCAG 2.3.1 max 3 flashes/sec and respects reduced motion accessibility toggle', () => {
    const feel = new FeedbackController();
    feel.triggerFlash(DISPLAY.palette.white, 0.3, 0.1);
    feel.update(0.15);
    feel.triggerFlash(DISPLAY.palette.white, 0.3, 0.1);
    feel.update(0.15);
    feel.triggerFlash(DISPLAY.palette.white, 0.3, 0.1);
    feel.update(0.15);
    // 4th flash within 1 second must be suppressed
    feel.triggerFlash(DISPLAY.palette.white, 0.3, 0.1);
    const suppressed = feel.update(0.01);
    expect(suppressed.flashAlpha).toBe(0);

    feel.setReducedMotion(true);
    feel.triggerEvent('crash');
    const reduced = feel.update(0.016);
    expect(reduced.shakeX).toBe(0);
    expect(reduced.shakeY).toBe(0);
    expect(reduced.shakeRollRad).toBe(0);
  });
});
