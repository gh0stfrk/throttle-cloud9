import { CONTROLS_HINT } from '../config';
import type { InputDevice } from '../platform/gamepad-actions';
import type { RideMode } from '../sim/input';
import type { SimulationSnapshot } from '../sim/sim';
import { isOnStartLine } from './track-title';

export interface ControlHint {
  /** Key or button names, drawn as separate keycaps (e.g. ['W', '↑']). */
  readonly keys: readonly string[];
  readonly label: string;
}

/**
 * Riding controls for the device the player last used. Mirrors the bindings in
 * src/platform/input.ts and the controls table in docs/DESIGN.md. Shift and clutch
 * only matter in Manual mode, so Auto shows just the three basics.
 */
export function getControlHints(device: InputDevice, mode: RideMode): ControlHint[] {
  const pad = device === 'gamepad';
  const hints: ControlHint[] = [
    { keys: pad ? ['RT'] : ['W', '↑'], label: 'THROTTLE' },
    { keys: pad ? ['LT'] : ['S', '↓'], label: 'BRAKE' },
    { keys: pad ? ['L-STICK'] : ['A', 'D'], label: 'LEAN' },
  ];
  if (mode === 'pro') {
    hints.push(
      { keys: pad ? ['LB', 'RB'] : ['Q', 'E'], label: 'SHIFT' },
      { keys: pad ? ['A'] : ['SPACE'], label: 'HOLD CLUTCH' },
    );
  }
  return hints;
}

/** Prompt shown under the hints while the bike waits on the start line. */
export function getStartPrompt(device: InputDevice): { before: string; key: string; after: string } {
  return { before: 'PRESS', key: device === 'gamepad' ? 'RT' : 'W', after: 'TO GO' };
}

/**
 * Fully shown while the bike waits on the start line. As soon as the rider moves
 * off (the run clock starts) this turns false and the hints fade out slowly.
 */
export function shouldShowControlsHint(
  snapshot: Pick<SimulationSnapshot, 'runStatus' | 'runTimeSeconds'>,
): boolean {
  return isOnStartLine(snapshot);
}

/** Moves the hint opacity toward its target at a fixed rate. Visual only. */
export function stepControlsHintAlpha(current: number, show: boolean, dtSeconds: number): number {
  const dt = Math.max(0, dtSeconds);
  if (show) return Math.min(1, current + dt / CONTROLS_HINT.fadeInSeconds);
  return Math.max(0, current - dt / CONTROLS_HINT.fadeOutSeconds);
}
