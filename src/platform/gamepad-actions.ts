import { GAMEPAD } from '../config';

export type InputDevice = 'keyboard' | 'gamepad';

export type GamepadAction =
  | 'confirm'
  | 'back'
  | 'restart'
  | 'mode'
  | 'tracks'
  | 'leaderboard'
  | 'mute'
  | 'prevTab'
  | 'nextTab'
  | 'navUp'
  | 'navDown'
  | 'navLeft'
  | 'navRight';

export interface GamepadButtonLike {
  readonly pressed?: boolean;
  readonly value?: number;
}

export interface GamepadSnapshot {
  readonly buttons: readonly (GamepadButtonLike | undefined)[];
  readonly axes: readonly number[];
}

type DirectionAction = 'navUp' | 'navDown' | 'navLeft' | 'navRight';

const EDGE_BUTTON_MAP: readonly { readonly index: number; readonly action: GamepadAction }[] = [
  { index: GAMEPAD.buttons.confirm, action: 'confirm' },
  { index: GAMEPAD.buttons.back, action: 'back' },
  { index: GAMEPAD.buttons.restart, action: 'restart' },
  { index: GAMEPAD.buttons.mode, action: 'mode' },
  { index: GAMEPAD.buttons.tracks, action: 'tracks' },
  { index: GAMEPAD.buttons.leaderboard, action: 'leaderboard' },
  { index: GAMEPAD.buttons.mute, action: 'mute' },
  { index: GAMEPAD.buttons.shiftDown, action: 'prevTab' },
  { index: GAMEPAD.buttons.shiftUp, action: 'nextTab' },
];

export function isGamepadButtonPressed(button: GamepadButtonLike | undefined): boolean {
  return Boolean(button?.pressed || (button?.value ?? 0) > 0.5);
}

export function getGamepadButtonValue(button: GamepadButtonLike | undefined): number {
  return button?.value ?? Number(Boolean(button?.pressed));
}

export function applyStickDeadZone(value: number, deadZone: number = GAMEPAD.rideDeadZone): number {
  if (Math.abs(value) <= deadZone) return 0;
  return (Math.sign(value) * (Math.abs(value) - deadZone)) / (1 - deadZone);
}

/**
 * Returns true if any button is pressed or any analog trigger/stick exceeds deadzone.
 */
export function hasGamepadActivity(
  pad: GamepadSnapshot | null,
  axisThreshold: number = GAMEPAD.menuAxisThreshold,
): boolean {
  if (!pad) return false;
  for (const button of pad.buttons ?? []) {
    if (isGamepadButtonPressed(button) || getGamepadButtonValue(button) > 0.15) {
      return true;
    }
  }
  for (const axis of pad.axes ?? []) {
    if (Math.abs(axis) >= axisThreshold) return true;
  }
  return false;
}

/**
 * Tracks Standard Gamepad button edges and directional repeat for menus and global actions.
 * Pure & browser-free so it can be deterministically unit-tested.
 */
export class GamepadActionTracker {
  private readonly heldButtons = new Set<number>();
  private activeDirection: DirectionAction | null = null;
  private directionHoldSeconds = 0;
  private directionNextRepeatAt = 0;

  poll(pad: GamepadSnapshot | null, dtSeconds: number): GamepadAction[] {
    if (!pad) {
      this.reset();
      return [];
    }

    const actions: GamepadAction[] = [];
    const buttons = pad.buttons ?? [];
    const axes = pad.axes ?? [];

    for (const entry of EDGE_BUTTON_MAP) {
      const pressed = isGamepadButtonPressed(buttons[entry.index]);
      const wasPressed = this.heldButtons.has(entry.index);
      if (pressed && !wasPressed) {
        actions.push(entry.action);
      }
      if (pressed) {
        this.heldButtons.add(entry.index);
      } else {
        this.heldButtons.delete(entry.index);
      }
    }

    const dir = readDirection(buttons, axes);
    if (dir === null) {
      this.activeDirection = null;
      this.directionHoldSeconds = 0;
      this.directionNextRepeatAt = 0;
    } else if (dir !== this.activeDirection) {
      this.activeDirection = dir;
      this.directionHoldSeconds = 0;
      this.directionNextRepeatAt = GAMEPAD.menuRepeatDelaySeconds;
      actions.push(dir);
    } else {
      this.directionHoldSeconds += Math.max(0, dtSeconds);
      if (this.directionHoldSeconds >= this.directionNextRepeatAt) {
        actions.push(dir);
        this.directionNextRepeatAt += GAMEPAD.menuRepeatIntervalSeconds;
      }
    }

    return actions;
  }

  reset(): void {
    this.heldButtons.clear();
    this.activeDirection = null;
    this.directionHoldSeconds = 0;
    this.directionNextRepeatAt = 0;
  }
}

function readDirection(
  buttons: readonly (GamepadButtonLike | undefined)[],
  axes: readonly number[],
): DirectionAction | null {
  const threshold = GAMEPAD.menuAxisThreshold;
  const axisX = axes[GAMEPAD.axes.leftX] ?? 0;
  const axisY = axes[GAMEPAD.axes.leftY] ?? 0;

  const left = isGamepadButtonPressed(buttons[GAMEPAD.buttons.dpadLeft]) || axisX < -threshold;
  const right = isGamepadButtonPressed(buttons[GAMEPAD.buttons.dpadRight]) || axisX > threshold;
  const up = isGamepadButtonPressed(buttons[GAMEPAD.buttons.dpadUp]) || axisY < -threshold;
  const down = isGamepadButtonPressed(buttons[GAMEPAD.buttons.dpadDown]) || axisY > threshold;

  // Prefer horizontal if both axes are tilted diagonally, unless vertical is strictly stronger.
  if ((left || right) && (up || down)) {
    if (Math.abs(axisY) > Math.abs(axisX)) {
      return up ? 'navUp' : 'navDown';
    }
    return left ? 'navLeft' : 'navRight';
  }
  if (left && !right) return 'navLeft';
  if (right && !left) return 'navRight';
  if (up && !down) return 'navUp';
  if (down && !up) return 'navDown';
  return null;
}
