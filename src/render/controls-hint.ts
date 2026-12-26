import { AUTO_STYLE, CONTROLS_HINT, MANUAL_STYLE, SCORING, START_LIGHTS, getModeLabel } from '../config';
import type { InputDevice } from '../platform/gamepad-actions';
import type { RideMode } from '../sim/input';
import type { SimulationSnapshot, StartLightsState } from '../sim/sim';
import { isOnStartLine } from './track-title';

export interface ControlHint {
  /** Key or button names, drawn as separate keycaps (e.g. ['W', '↑']). */
  readonly keys: readonly string[];
  readonly label: string;
  /** Only exists in Manual (shift, clutch): drawn in Manual's red. */
  readonly manualOnly?: boolean;
}

/**
 * Riding controls for the device the player last used. Mirrors the bindings in
 * src/platform/input.ts and the controls table in docs/DESIGN.md. Shift and clutch
 * only matter in Manual mode, so Auto shows just the three basics.
 */
export function getControlHints(device: InputDevice, mode: RideMode): ControlHint[] {
  const pad = device === 'gamepad';
  // One key per action keeps the row short (arrow keys still work, they just aren't listed).
  const hints: ControlHint[] = [
    { keys: pad ? ['RT'] : ['W'], label: 'THROTTLE' },
    { keys: pad ? ['LT'] : ['S'], label: 'BRAKE' },
    { keys: pad ? ['L-STICK'] : ['A', 'D'], label: 'LEAN' },
  ];
  if (mode === 'pro') {
    hints.push(
      { keys: pad ? ['LB', 'RB'] : ['Q', 'E'], label: 'SHIFT', manualOnly: true },
      { keys: pad ? ['A'] : ['SPACE'], label: 'CLUTCH', manualOnly: true },
    );
  }
  hints.push({ keys: pad ? ['B'] : ['SHIFT'], label: 'BOOST' });
  return hints;
}

export interface ModeBadge {
  /** AUTO or MANUAL, drawn as a filled tag. */
  readonly title: string;
  /** One line on what the mode means for the player. */
  readonly detail: string;
  /** Blue for Auto, neon red for Manual: matches the bike's colours. */
  readonly color: number;
}

/**
 * Tag shown above the controls on the start line so the player knows which bike they
 * picked. Manual mentions its extra controls and score bonus, which is why it exists.
 */
export function getModeBadge(mode: RideMode): ModeBadge {
  if (mode === 'pro') {
    const bonus = Math.round(SCORING.proBonusMultiplier * 100);
    return {
      title: getModeLabel(mode),
      detail: `YOU SHIFT + CLUTCH  ·  +${bonus}% SCORE`,
      color: MANUAL_STYLE.accent,
    };
  }
  return {
    title: getModeLabel(mode),
    detail: 'AUTOMATIC GEARS  ·  JUST RIDE',
    color: AUTO_STYLE.accent,
  };
}

export type StartPromptTone = 'idle' | 'ready' | 'wait' | 'falseStart' | 'go';

export interface StartPrompt {
  readonly before: string;
  /** Key or button drawn as a keycap between the two texts, or null for none. */
  readonly key: string | null;
  readonly after: string;
  readonly tone: StartPromptTone;
}

const NO_LIGHTS: StartLightsState = { phase: 'off', lit: 0, total: 0, falseStart: false };

/**
 * Prompt under the controls, next to the start lights. While red it says what to do on
 * green (Auto: throttle; Manual: release the clutch), then GO! at green. A false start
 * says so with the penalty. With no lights (attract) it falls back to "PRESS W TO GO".
 */
export function getStartPrompt(
  device: InputDevice,
  mode: RideMode = 'rookie',
  lights: StartLightsState = NO_LIGHTS,
): StartPrompt {
  const pad = device === 'gamepad';
  const penalty = START_LIGHTS.falseStartPenaltySeconds.toFixed(2);
  if (lights.phase === 'green') {
    return { before: lights.falseStart ? `GO!  +${penalty} S` : 'GO!', key: null, after: '', tone: 'go' };
  }
  if (lights.phase === 'ready') {
    // Keyboard: Ctrl in both modes. Controller: A (in Manual that is also the clutch to hold).
    if (!pad) return { before: 'PRESS', key: 'CTRL', after: 'WHEN READY', tone: 'ready' };
    return mode === 'pro'
      ? { before: 'HOLD', key: 'A', after: 'WHEN READY', tone: 'ready' }
      : { before: 'PRESS', key: 'A', after: 'WHEN READY', tone: 'ready' };
  }
  if (lights.phase === 'red') {
    if (lights.falseStart) {
      return { before: `FALSE START  +${penalty} S`, key: null, after: '', tone: 'falseStart' };
    }
    return mode === 'pro'
      ? { before: 'ON GREEN, RELEASE', key: pad ? 'A' : 'SPACE', after: '', tone: 'wait' }
      : { before: 'WAIT FOR GREEN, THEN', key: pad ? 'RT' : 'W', after: '', tone: 'wait' };
  }
  return { before: 'PRESS', key: pad ? 'RT' : 'W', after: 'TO GO', tone: 'idle' };
}

/** The mode tag and controls show while the rider gets ready; the lights stage clears them away. */
export function showsControlInfo(phase: StartLightsState['phase']): boolean {
  return phase === 'off' || phase === 'ready';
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
