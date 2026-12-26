import { describe, expect, it } from 'vitest';
import { ATTRACT } from '../src/config';
import { AttractController } from '../src/platform/attract-controller';
import { computeAttractPilotInput } from '../src/sim/attract-pilot';
import { TRACKS } from '../src/sim/course';
import { Simulation } from '../src/sim/sim';

describe('AttractController (booth idle timeout & demo cycling)', () => {
  it('starts in Attract Mode, wakes on input, and auto-returns after 15 s idle', () => {
    const attract = new AttractController(true);
    expect(attract.isAttractMode).toBe(true);

    expect(attract.wakeFromAttract()).toBe(true);
    expect(attract.isAttractMode).toBe(false);
    expect(attract.wakeFromAttract()).toBe(false);

    // 9.5 s idle -> no warning yet
    const early = attract.updateIdle(9.5, true);
    expect(early.shouldEnterAttract).toBe(false);
    expect(early.warningSecondsLeft).toBeNull();

    // 2.0 s more (11.5 s elapsed -> 3.5 s remaining -> warning shows 4)
    const warn = attract.updateIdle(2.0, true);
    expect(warn.shouldEnterAttract).toBe(false);
    expect(warn.warningSecondsLeft).toBe(4);

    // Activity resets the idle timer
    attract.recordActivity();
    expect(attract.elapsedIdleSeconds).toBe(0);

    // Full 15 s idle triggers return to Attract Mode
    const timeout = attract.updateIdle(ATTRACT.idleTimeoutSeconds, true);
    expect(timeout.shouldEnterAttract).toBe(true);
    expect(timeout.warningSecondsLeft).toBeNull();
    expect(attract.isAttractMode).toBe(true);
  });

  it('never interrupts an active ride when canAutoReturn is false', () => {
    const attract = new AttractController(false);
    const res = attract.updateIdle(30, false);
    expect(res.shouldEnterAttract).toBe(false);
    expect(res.warningSecondsLeft).toBeNull();
    expect(attract.isAttractMode).toBe(false);
    expect(attract.elapsedIdleSeconds).toBe(0);
  });

  it('cycles tracks after demo finish delay or if demo bike gets stuck', () => {
    const attract = new AttractController(true);

    // Riding at normal speed does not cycle
    expect(attract.updateDemoRun(1.0, 'racing', 14).shouldCycleTrack).toBe(false);

    // Finished run waits demoFinishRestartSeconds before cycling
    expect(attract.updateDemoRun(0.5, 'finished', 0).shouldCycleTrack).toBe(false);
    expect(attract.updateDemoRun(ATTRACT.demoFinishRestartSeconds + 0.1, 'finished', 0).shouldCycleTrack).toBe(true);

    // Stuck low speed for demoStuckSeconds triggers fallback cycle
    expect(attract.updateDemoRun(ATTRACT.demoStuckSeconds - 0.5, 'racing', 0.2).shouldCycleTrack).toBe(false);
    expect(attract.updateDemoRun(0.6, 'racing', 0.2).shouldCycleTrack).toBe(true);
  });
});

describe('computeAttractPilotInput (deterministic demo rider)', () => {
  it('rides forward smoothly on every track without browser or random dependencies', () => {
    for (const track of TRACKS) {
      const sim = new Simulation('rookie', track.id);
      const startX = sim.getSnapshot().position.x;

      // Simulate 8 seconds of live Attract Mode demo riding (960 fixed steps)
      for (let i = 0; i < 960; i += 1) {
        const input = computeAttractPilotInput(sim.getSnapshot(), sim.track);
        sim.step(input);
      }

      const endSnap = sim.getSnapshot();
      expect(endSnap.position.x - startX).toBeGreaterThan(60);
      expect(Number.isFinite(endSnap.position.x)).toBe(true);
      expect(Number.isFinite(endSnap.position.y)).toBe(true);
    }
  });

  it('does not wake from the button that chose Exit to demo until it is released', () => {
    const attract = new AttractController(false);
    // Player presses A on EXIT TO DEMO SCREEN: attract starts while A is still held.
    attract.enterAttract();
    expect(attract.canWake(true)).toBe(false);
    expect(attract.canWake(true)).toBe(false);
    expect(attract.isAttractMode).toBe(true);
    // A released: still no wake on this frame, but now armed.
    expect(attract.canWake(false)).toBe(false);
    // Next fresh press wakes as normal.
    expect(attract.canWake(true)).toBe(true);
    expect(attract.wakeFromAttract()).toBe(true);
    expect(attract.canWake(true)).toBe(false);
  });

  it('lets the first press wake the demo at boot', () => {
    const attract = new AttractController(true);
    expect(attract.canWake(true)).toBe(true);
  });
});

describe('idle timer never costs a player their run', () => {
  it('does not return to the demo from results (name entry) or the pause menu', async () => {
    const { idleTimerMayReturnToDemo } = await import('../src/platform/attract-controller');
    expect(idleTimerMayReturnToDemo('results', 'finished')).toBe(false);
    expect(idleTimerMayReturnToDemo('results', 'timeout')).toBe(false);
    expect(idleTimerMayReturnToDemo('pause', 'racing')).toBe(false);
    // A finished run waiting for its results screen is safe too.
    expect(idleTimerMayReturnToDemo('none', 'finished')).toBe(false);
    // Idle on the start line, Tracks or Leaderboard still returns to the demo.
    expect(idleTimerMayReturnToDemo('none', 'racing')).toBe(true);
    expect(idleTimerMayReturnToDemo('tracks', 'racing')).toBe(true);
    expect(idleTimerMayReturnToDemo('leaderboard', 'finished')).toBe(true);
  });
});
