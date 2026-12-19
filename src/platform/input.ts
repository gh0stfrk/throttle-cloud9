import { ENGINE, RUMBLE } from '../config';
import type { InputState } from '../sim/input';

interface RumbleActuator {
  playEffect(
    type: string,
    parameters: { duration: number; strongMagnitude: number; weakMagnitude: number },
  ): Promise<unknown>;
}

export class InputController {
  private readonly keys = new Set<string>();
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

  readStepInput(): InputState {
    const pad = this.getGamepad();
    const buttons = pad?.buttons ?? [];
    const axes = pad?.axes ?? [];
    const padThrottle = buttonValue(buttons[7]);
    const padBrake = buttonValue(buttons[6]);
    const padShiftUpHeld = buttonPressed(buttons[5]);
    const padShiftDownHeld = buttonPressed(buttons[4]);
    const padShiftUp = padShiftUpHeld && !this.padShiftUpHeld;
    const padShiftDown = padShiftDownHeld && !this.padShiftDownHeld;
    this.padShiftUpHeld = padShiftUpHeld;
    this.padShiftDownHeld = padShiftDownHeld;
    const keyboardLean = Number(this.keys.has('KeyD') || this.keys.has('ArrowRight'))
      - Number(this.keys.has('KeyA') || this.keys.has('ArrowLeft'));
    const padLean = applyDeadZone(axes[0] ?? 0);
    const lean = Math.abs(keyboardLean) > Math.abs(padLean) ? keyboardLean : padLean;
    const input: InputState = {
      throttle: Math.max(Number(this.keys.has('KeyW') || this.keys.has('ArrowUp')), padThrottle),
      brake: Math.max(Number(this.keys.has('KeyS') || this.keys.has('ArrowDown')), padBrake),
      lean,
      shiftUp: this.shiftUpPending || padShiftUp,
      shiftDown: this.shiftDownPending || padShiftDown,
      clutch: Math.max(Number(this.keys.has('Space')), buttonValue(buttons[0])),
      boost: this.keys.has('KeyB') || buttonPressed(buttons[1]),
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
    this.padShiftUpHeld = false;
    this.padShiftDownHeld = false;
  };
}

function buttonValue(button: GamepadButton | undefined): number {
  return button?.value ?? Number(Boolean(button?.pressed));
}

function buttonPressed(button: GamepadButton | undefined): boolean {
  return Boolean(button?.pressed || (button?.value ?? 0) > 0.5);
}

function applyDeadZone(value: number): number {
  const deadZone = 0.12;
  if (Math.abs(value) <= deadZone) return 0;
  return Math.sign(value) * (Math.abs(value) - deadZone) / (1 - deadZone);
}

function isGameKey(code: string): boolean {
  return [
    'KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE', 'KeyB', 'Space',
    'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
  ].includes(code);
}