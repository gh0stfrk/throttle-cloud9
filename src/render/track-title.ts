import { TRACK_TITLE } from '../config';
import type { SimulationSnapshot } from '../sim/sim';

/** The bike is staged on the start line: the run is live but the clock has not started yet. */
export function isOnStartLine(snapshot: Pick<SimulationSnapshot, 'runStatus' | 'runTimeSeconds'>): boolean {
  return snapshot.runStatus === 'racing' && snapshot.runTimeSeconds <= 0;
}

/**
 * Moves the title opacity toward its target at a fixed rate. Visual only: driven by
 * the render frame delta and never fed back into the simulation.
 */
export function stepTrackTitleAlpha(current: number, show: boolean, dtSeconds: number): number {
  const dt = Math.max(0, dtSeconds);
  if (show) {
    return Math.min(1, current + dt / TRACK_TITLE.fadeInSeconds);
  }
  return Math.max(0, current - dt / TRACK_TITLE.fadeOutSeconds);
}
