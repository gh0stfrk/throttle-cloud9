import { GAMEPAD } from '../config';
import type { InputState } from '../sim/input';
import {
  applyStickDeadZone,
  GamepadActionTracker,
  getGamepadButtonValue,
  hasGamepadActivity,
  isGamepadButtonPressed,
  type GamepadAction,
  type InputDevice,
} from './gamepad-actions';
import {
  HapticsController,
  type HapticCommand,
  type HapticEvent,
  type HapticEventOptions,
  type HapticTelemetry,
} from './haptics';

interface RumbleActuator {
  playEffect(
    type: string,
    parameters: { duration: number; strongMagnitude: number; weakMagnitude: number },
  ): Promise<unknown>;
  reset?(): Promise<unknown>;
}

export class InputController {
  private readonly keys = new Set<string>();
  private readonly actionTracker = new GamepadActionTracker();
  private readonly haptics = new HapticsController();
  private readonly suppressedPadButtons = new Set<number>();
  private shiftUpPending = false;
  private shiftDownPending = false;
  private padShiftUpHeld = false;
  private padShiftDownHeld = false;
  private lastInputDevice: InputDevice = 'keyboard';

  constructor() {
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.clearKeys);
  }

  isGamepadConnected(): boolean {
    return this.getGamepad() !== null;
  }

  getLastInputDevice(): InputDevice {
    return this.lastInputDevice;
  }

  markKeyboardUsed(): void {
    this.lastInputDevice = 'keyboard';
  }

  isAnyGamepadInputActive(): boolean {
    const active = hasGamepadActivity(this.getGamepad(), GAMEPAD.menuAxisThreshold);
    if (active) this.lastInputDevice = 'gamepad';
    return active;
  }

  readMenuActions(dtSeconds: number): GamepadAction[] {
    const pad = this.getGamepad();
    const actions = this.actionTracker.poll(pad, dtSeconds);
    if (actions.length > 0 || hasGamepadActivity(pad, GAMEPAD.menuAxisThreshold)) {
      this.lastInputDevice = 'gamepad';
    }
    return actions;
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
    if (
      padThrottle > 0.08
      || padBrake > 0.08
      || Math.abs(padLean) > 0
      || padClutch > 0.08
      || padBoost
      || padShiftUp
      || padShiftDown
    ) {
      this.lastInputDevice = 'gamepad';
    }
    const lean = Math.abs(keyboardLean) > Math.abs(padLean) ? keyboardLean : padLean;
    const input: InputState = {
      throttle: Math.max(Number(this.keys.has('KeyW') || this.keys.has('ArrowUp')), padThrottle),
      brake: Math.max(Number(this.keys.has('KeyS') || this.keys.has('ArrowDown')), padBrake),
      lean,
      shiftUp: this.shiftUpPending || padShiftUp,
      shiftDown: this.shiftDownPending || padShiftDown,
      clutch: Math.max(Number(this.keys.has('Space')), padClutch),
      // Boost: Shift (either side) or B; F kept as an alias.
      boost: this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.keys.has('KeyB') || this.keys.has('KeyF') || padBoost,
    };
    this.shiftUpPending = false;
    this.shiftDownPending = false;
    return input;
  }

  triggerHapticEvent(event: HapticEvent, options?: HapticEventOptions): void {
    const command = this.haptics.triggerEvent(event, performance.now(), options);
    if (command) this.sendHapticCommand(command);
  }

  updateHaptics(telemetry: HapticTelemetry): void {
    const command = this.haptics.updateContinuous(telemetry, performance.now());
    if (command) this.sendHapticCommand(command);
  }

  stopHaptics(): void {
    this.haptics.reset();
    const actuator = this.getActuator();
    if (!actuator) return;
    try {
      if (actuator.reset) {
        void actuator.reset().catch(() => undefined);
      } else {
        void actuator
          .playEffect('dual-rumble', { duration: 1, strongMagnitude: 0, weakMagnitude: 0 })
          .catch(() => undefined);
      }
    } catch {
      // Some browser gamepad implementations expose a nonfunctional actuator.
    }
  }

  destroy(): void {
    this.stopHaptics();
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.clearKeys);
  }

  private getActuator(): RumbleActuator | null {
    const pad = this.getGamepad();
    const actuator = pad
      ? (pad as unknown as { vibrationActuator?: RumbleActuator }).vibrationActuator
      : undefined;
    return actuator?.playEffect ? actuator : null;
  }

  private sendHapticCommand(command: HapticCommand): void {
    const actuator = this.getActuator();
    if (!actuator) return;
    try {
      if (command.strongMagnitude === 0 && command.weakMagnitude === 0 && actuator.reset) {
        void actuator.reset().catch(() => undefined);
        return;
      }
      void actuator
        .playEffect('dual-rumble', {
          duration: command.duration,
          strongMagnitude: command.strongMagnitude,
          weakMagnitude: command.weakMagnitude,
        })
        .catch(() => undefined);
    } catch {
      // Some browser gamepad implementations expose a nonfunctional actuator.
    }
  }

  private getGamepad(): Gamepad | null {
    if (!navigator.getGamepads) return null;
    return Array.from(navigator.getGamepads()).find((pad): pad is Gamepad => Boolean(pad?.connected)) ?? null;
  }

  private handleKeyDown = (event: KeyboardEvent): void => {
    this.lastInputDevice = 'keyboard';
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