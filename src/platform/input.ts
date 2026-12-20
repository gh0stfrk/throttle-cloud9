import { ENGINE, GAMEPAD, RUMBLE } from '../config';
import type { InputState } from '../sim/input';
import {
  applyStickDeadZone,
  GamepadActionTracker,
  getGamepadButtonValue,
  isGamepadButtonPressed,
  type GamepadAction,
} from './gamepad-actions';

interface RumbleActuator {
  playEffect(
    type: string,
    parameters: { duration: number; strongMagnitude: number; weakMagnitude: number },
  ): Promise<unknown>;
}

export class InputController {
  private readonly keys = new Set<string>();
  private readonly actionTracker = new GamepadActionTracker();
  private readonly suppressedPadButtons = new Set<number>();
  private shiftUpPending = false;
  private shiftDownPending = false;
  private padShiftUpHeld = false;
  private padShiftDownHeld = false;
  private lastRumbleAt = 0;

  constructor() {
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.clearKeys);
  }

  isGamepadConnected(): boolean {
    return this.getGamepad() !== null;
  }

  readMenuActions(dtSeconds: number): GamepadAction[] {
    return this.actionTracker.poll(this.getGamepad(), dtSeconds);
  }

  /**
   * Prevents menu-confirm (A), menu-back (B), or tab (LB/RB) presses from bleeding into
   * riding controls (clutch/boost/shift) on the frame a modal closes.
   */
  suppressRidingButtonsUntilRelease(): void {
    const pad = this.getGamepad();
    const buttons = pad?.buttons ?? [];
    for (const index of [
      GAMEPAD.buttons.confirm,
      GAMEPAD.buttons.back,
      GAMEPAD.buttons.shiftDown,
      GAMEPAD.buttons.shiftUp,
    ]) {
      if (isGamepadButtonPressed(buttons[index])) {
        this.suppressedPadButtons.add(index);
      }
    }
  }

  readStepInput(): InputState {
    const pad = this.getGamepad();
    const buttons = pad?.buttons ?? [];
    const axes = pad?.axes ?? [];

    // Release any suppressed buttons once the player lifts their finger
    for (const index of Array.from(this.suppressedPadButtons)) {
      if (!isGamepadButtonPressed(buttons[index])) {
        this.suppressedPadButtons.delete(index);
      }
    }

    const padThrottle = getGamepadButtonValue(buttons[GAMEPAD.buttons.throttle]);
    const padBrake = getGamepadButtonValue(buttons[GAMEPAD.buttons.brake]);
    const padShiftUpHeld = !this.suppressedPadButtons.has(GAMEPAD.buttons.shiftUp)
      && isGamepadButtonPressed(buttons[GAMEPAD.buttons.shiftUp]);
    const padShiftDownHeld = !this.suppressedPadButtons.has(GAMEPAD.buttons.shiftDown)
      && isGamepadButtonPressed(buttons[GAMEPAD.buttons.shiftDown]);
    const padShiftUp = padShiftUpHeld && !this.padShiftUpHeld;
    const padShiftDown = padShiftDownHeld && !this.padShiftDownHeld;
    this.padShiftUpHeld = padShiftUpHeld;
    this.padShiftDownHeld = padShiftDownHeld;

    const padClutch = this.suppressedPadButtons.has(GAMEPAD.buttons.confirm)
      ? 0
      : getGamepadButtonValue(buttons[GAMEPAD.buttons.confirm]);
    const padBoost = !this.suppressedPadButtons.has(GAMEPAD.buttons.back)
      && isGamepadButtonPressed(buttons[GAMEPAD.buttons.back]);

    const keyboardLean = Number(this.keys.has('KeyD') || this.keys.has('ArrowRight'))
      - Number(this.keys.has('KeyA') || this.keys.has('ArrowLeft'));
    const padLean = applyStickDeadZone(axes[GAMEPAD.axes.leftX] ?? 0);
    const lean = Math.abs(keyboardLean) > Math.abs(padLean) ? keyboardLean : padLean;
    const input: InputState = {
      throttle: Math.max(Number(this.keys.has('KeyW') || this.keys.has('ArrowUp')), padThrottle),
      brake: Math.max(Number(this.keys.has('KeyS') || this.keys.has('ArrowDown')), padBrake),
      lean,
      shiftUp: this.shiftUpPending || padShiftUp,
      shiftDown: this.shiftDownPending || padShiftDown,
      clutch: Math.max(Number(this.keys.has('Space')), padClutch),
      boost: this.keys.has('KeyF') || this.keys.has('KeyB') || padBoost,
    };
    this.shiftUpPending = false;
    this.shiftDownPending = false;
    return input;
  }

  updateRumble(input: InputState, rpm: number, events: readonly string[]): void {
    const pad = this.getGamepad();
    const actuator = pad
      ? (pad as unknown as { vibrationActuator?: RumbleActuator }).vibrationActuator
      : undefined;
    if (!actuator?.playEffect) return;

    const now = performance.now();
    if (!events.length && now - this.lastRumbleAt < 90) return;
    let duration = 80;
    let strongMagnitude = RUMBLE.engineLowFrequency + input.throttle * 0.1;
    let weakMagnitude = RUMBLE.engineHighFrequency * Math.min(1, rpm / ENGINE.redlineRpm) * (0.25 + input.throttle * 0.75);
    if (events.includes('landing')) {
      duration = RUMBLE.landingDurationMs;
      strongMagnitude = 0.8;
      weakMagnitude = 0.8;
    }
    if (events.includes('crash')) {
      duration = RUMBLE.crashDurationMs;
      strongMagnitude = 1;
      weakMagnitude = 1;
    }
    if (input.throttle < 0.05 && rpm < 1800 && !events.length) return;

    this.lastRumbleAt = now;
    try {
      void actuator.playEffect('dual-rumble', { duration, strongMagnitude, weakMagnitude }).catch(() => undefined);
    } catch {
      // Some browser gamepad implementations expose a nonfunctional actuator.
    }
  }

  destroy(): void {
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.clearKeys);
  }

  private getGamepad(): Gamepad | null {
    if (!navigator.getGamepads) return null;
    return Array.from(navigator.getGamepads()).find((pad): pad is Gamepad => Boolean(pad?.connected)) ?? null;
  }

  private handleKeyDown = (event: KeyboardEvent): void => {
    const target = event.target;
    if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) return;
    if (isGameKey(event.code)) event.preventDefault();
    if (event.repeat) return;
    this.keys.add(event.code);
    if (event.code === 'KeyE') this.shiftUpPending = true;
    if (event.code === 'KeyQ') this.shiftDownPending = true;
  };

  private handleKeyUp = (event: KeyboardEvent): void => {
    this.keys.delete(event.code);
  };

  private clearKeys = (): void => {
    this.keys.clear();
    this.actionTracker.reset();
    this.suppressedPadButtons.clear();
    this.padShiftUpHeld = false;
    this.padShiftDownHeld = false;
  };
}

function isGameKey(code: string): boolean {
  return [
    'KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE', 'KeyF', 'KeyB', 'Space',
    'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
  ].includes(code);
}