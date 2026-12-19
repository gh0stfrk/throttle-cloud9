export type RideMode = 'rookie' | 'pro';

export interface InputState {
  throttle: number;
  brake: number;
  lean: number;
  shiftUp: boolean;
  shiftDown: boolean;
  clutch: number;
  boost: boolean;
}

export const NEUTRAL_INPUT: InputState = {
  throttle: 0,
  brake: 0,
  lean: 0,
  shiftUp: false,
  shiftDown: false,
  clutch: 0,
  boost: false,
};

export function clampInput(input: InputState): InputState {
  return {
    throttle: clamp(input.throttle, 0, 1),
    brake: clamp(input.brake, 0, 1),
    lean: clamp(input.lean, -1, 1),
    shiftUp: input.shiftUp,
    shiftDown: input.shiftDown,
    clutch: clamp(input.clutch, 0, 1),
    boost: input.boost,
  };
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}