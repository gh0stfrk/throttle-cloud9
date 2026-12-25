import { describe, expect, it } from 'vitest';
import { GAMEPAD } from '../src/config';
import {
  applyStickDeadZone,
  GamepadActionTracker,
  hasGamepadActivity,
  type GamepadButtonLike,
  type GamepadSnapshot,
} from '../src/platform/gamepad-actions';

function makePad(
  pressedIndices: readonly number[] = [],
  axes: readonly number[] = [0, 0],
): GamepadSnapshot {
  const buttons: GamepadButtonLike[] = Array.from({ length: 16 }, (_, idx) => {
    const pressed = pressedIndices.includes(idx);
    return { pressed, value: pressed ? 1 : 0 };
  });
  return { buttons, axes };
}

describe('GamepadActionTracker', () => {
  it('maps every standard gamepad action button consistently on rising edge only', () => {
    const tracker = new GamepadActionTracker();

    expect(tracker.poll(makePad([GAMEPAD.buttons.restart]), 1 / 60)).toEqual(['restart']);
    // Holding the button does not double-fire
    expect(tracker.poll(makePad([GAMEPAD.buttons.restart]), 1 / 60)).toEqual([]);
    // Release and press again fires once more
    expect(tracker.poll(makePad([]), 1 / 60)).toEqual([]);
    expect(tracker.poll(makePad([GAMEPAD.buttons.restart]), 1 / 60)).toEqual(['restart']);

    tracker.reset();
    const allButtons = tracker.poll(
      makePad([
        GAMEPAD.buttons.confirm,
        GAMEPAD.buttons.back,
        GAMEPAD.buttons.restart,
        GAMEPAD.buttons.mode,
        GAMEPAD.buttons.tracks,
        GAMEPAD.buttons.leaderboard,
        GAMEPAD.buttons.mute,
        GAMEPAD.buttons.shiftDown,
        GAMEPAD.buttons.shiftUp,
      ]),
      1 / 60,
    );
    expect(allButtons).toEqual([
      'confirm',
      'back',
      'restart',
      'mode',
      'tracks',
      'leaderboard',
      'mute',
      'prevTab',
      'nextTab',
    ]);
  });

  it('navigates with D-pad and left stick with deadzone and controlled repeat', () => {
    const tracker = new GamepadActionTracker();

    // Small stick drift inside menu threshold is ignored
    expect(tracker.poll(makePad([], [0.3, -0.2]), 0.016)).toEqual([]);

    // Tilting right fires immediately once
    expect(tracker.poll(makePad([], [0.85, 0]), 0.016)).toEqual(['navRight']);
    // Before repeat delay, holding does not re-fire
    expect(tracker.poll(makePad([], [0.85, 0]), 0.2)).toEqual([]);
    // Crossing repeat delay fires once more
    expect(tracker.poll(makePad([], [0.85, 0]), 0.2)).toEqual(['navRight']);
    // Crossing repeat interval fires again
    expect(tracker.poll(makePad([], [0.85, 0]), GAMEPAD.menuRepeatIntervalSeconds)).toEqual(['navRight']);

    // Switching direction to D-pad Up fires immediately
    expect(tracker.poll(makePad([GAMEPAD.buttons.dpadUp], [0, 0]), 0.016)).toEqual(['navUp']);

    // Disconnecting gamepad resets state cleanly
    expect(tracker.poll(null, 0.016)).toEqual([]);
    expect(tracker.poll(makePad([GAMEPAD.buttons.dpadUp], [0, 0]), 0.016)).toEqual(['navUp']);
  });

  it('applies stick deadzone smoothly for riding lean', () => {
    expect(applyStickDeadZone(0.05)).toBe(0);
    expect(applyStickDeadZone(-0.12)).toBe(0);
    expect(applyStickDeadZone(1)).toBeCloseTo(1, 5);
    expect(applyStickDeadZone(-1)).toBeCloseTo(-1, 5);
    expect(applyStickDeadZone(0.56)).toBeGreaterThan(0.4);
  });

  it('detects gamepad activity only when buttons or sticks exceed deadzone', () => {
    expect(hasGamepadActivity(null)).toBe(false);
    expect(hasGamepadActivity(makePad([], [0.1, -0.1]))).toBe(false);
    expect(hasGamepadActivity(makePad([GAMEPAD.buttons.mute]))).toBe(true);
    expect(hasGamepadActivity(makePad([], [0.75, 0]))).toBe(true);
  });
});
