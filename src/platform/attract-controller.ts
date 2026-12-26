import { ATTRACT } from '../config';
import type { RunStatus } from '../sim/sim';

export interface AttractIdleUpdate {
  readonly shouldEnterAttract: boolean;
  readonly warningSecondsLeft: number | null;
}

/**
 * Screens the idle timer may NOT leave for the demo, so nobody loses a run: the results /
 * name entry after a finish, the pause menu, and a finished run waiting for its results.
 */
export function idleTimerMayReturnToDemo(
  screen: 'none' | 'attract' | 'pause' | 'tracks' | 'leaderboard' | 'results',
  runStatus: RunStatus,
): boolean {
  if (screen === 'results' || screen === 'pause') return false;
  if (screen === 'none' && runStatus !== 'racing') return false;
  return true;
}

export interface AttractDemoUpdate {
  readonly shouldCycleTrack: boolean;
}

/**
 * Pure booth idle-timeout and Attract Mode state controller.
 * Automatically returns to Attract Mode after ATTRACT.idleTimeoutSeconds (15 s)
 * without input on any screen other than an active ride.
 */
export class AttractController {
  private attractMode: boolean;
  private idleSeconds = 0;
  private demoRestartTimer = -1;
  private demoStuckSeconds = 0;
  /** False right after entering attract until every input is released once. */
  private wakeArmed = true;

  constructor(startInAttract = true) {
    this.attractMode = startInAttract;
  }

  get isAttractMode(): boolean {
    return this.attractMode;
  }

  get elapsedIdleSeconds(): number {
    return this.idleSeconds;
  }

  recordActivity(): void {
    this.idleSeconds = 0;
  }

  enterAttract(): void {
    this.attractMode = true;
    // The button that chose "Exit to demo" may still be held: don't let it wake the demo again.
    this.wakeArmed = false;
    this.idleSeconds = 0;
    this.demoRestartTimer = -1;
    this.demoStuckSeconds = 0;
  }

  /**
   * Call every attract frame with whether any controller input is held. Returns true once
   * waking is allowed: only after all input has been released since entering attract.
   */
  canWake(anyInputHeld: boolean): boolean {
    if (!this.attractMode) return false;
    if (!this.wakeArmed) {
      if (!anyInputHeld) this.wakeArmed = true;
      return false;
    }
    return true;
  }

  wakeFromAttract(): boolean {
    if (!this.attractMode) return false;
    this.attractMode = false;
    this.idleSeconds = 0;
    this.demoRestartTimer = -1;
    this.demoStuckSeconds = 0;
    return true;
  }

  updateIdle(dtSeconds: number, canAutoReturn: boolean): AttractIdleUpdate {
    if (this.attractMode) {
      return { shouldEnterAttract: false, warningSecondsLeft: null };
    }
    if (!canAutoReturn) {
      this.idleSeconds = 0;
      return { shouldEnterAttract: false, warningSecondsLeft: null };
    }

    this.idleSeconds += Math.max(0, dtSeconds);
    const remaining = ATTRACT.idleTimeoutSeconds - this.idleSeconds;
    if (remaining <= 0) {
      this.enterAttract();
      return { shouldEnterAttract: true, warningSecondsLeft: null };
    }

    const warningSecondsLeft = remaining <= ATTRACT.idleWarningSeconds
      ? Math.max(1, Math.ceil(remaining))
      : null;
    return { shouldEnterAttract: false, warningSecondsLeft };
  }

  updateDemoRun(dtSeconds: number, runStatus: RunStatus, speed: number): AttractDemoUpdate {
    if (!this.attractMode) {
      return { shouldCycleTrack: false };
    }

    const dt = Math.max(0, dtSeconds);
    if (runStatus !== 'racing') {
      if (this.demoRestartTimer < 0) {
        this.demoRestartTimer = ATTRACT.demoFinishRestartSeconds;
      } else {
        this.demoRestartTimer -= dt;
        if (this.demoRestartTimer <= 0) {
          this.demoRestartTimer = -1;
          this.demoStuckSeconds = 0;
          return { shouldCycleTrack: true };
        }
      }
      return { shouldCycleTrack: false };
    }

    this.demoRestartTimer = -1;
    if (speed < 0.8) {
      this.demoStuckSeconds += dt;
      if (this.demoStuckSeconds >= ATTRACT.demoStuckSeconds) {
        this.demoStuckSeconds = 0;
        return { shouldCycleTrack: true };
      }
    } else {
      this.demoStuckSeconds = 0;
    }

    return { shouldCycleTrack: false };
  }
}
