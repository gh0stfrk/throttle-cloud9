import { GEARBOX } from '../config';
import type { RideMode } from './input';

export interface GearboxState {
  gear: number;
  shiftCutRemainingSeconds: number;
}

export interface GearboxInput {
  mode: RideMode;
  rpm: number;
  clutch: number;
  shiftUp: boolean;
  shiftDown: boolean;
  deltaSeconds: number;
}

export interface GearboxStep {
  state: GearboxState;
  shifted: boolean;
  blockedByClutch: boolean;
}

export function createGearboxState(gear = 1): GearboxState {
  return {
    gear: clamp(Math.trunc(gear), 1, GEARBOX.ratios.length),
    shiftCutRemainingSeconds: 0,
  };
}

export function stepGearbox(state: GearboxState, input: GearboxInput): GearboxStep {
  const remaining = Math.max(0, state.shiftCutRemainingSeconds - input.deltaSeconds);
  let targetGear = state.gear;
  let blockedByClutch = false;

  if (remaining === 0) {
    if (input.mode === 'rookie') {
      if (input.rpm >= GEARBOX.rookieShiftUpRpm && state.gear < GEARBOX.ratios.length) targetGear += 1;
      else if (input.rpm <= GEARBOX.rookieShiftDownRpm && state.gear > 1) targetGear -= 1;
    } else {
      const wantsShiftUp = input.shiftUp && state.gear < GEARBOX.ratios.length;
      const wantsShiftDown = input.shiftDown && state.gear > 1;
      const clutchPulled = input.clutch >= GEARBOX.minClutchToShift;
      if (wantsShiftUp || wantsShiftDown) {
        if (!clutchPulled) {
          blockedByClutch = true;
        } else if (wantsShiftUp) {
          targetGear += 1;
        } else if (wantsShiftDown) {
          targetGear -= 1;
        }
      }
    }
  }

  const shifted = targetGear !== state.gear;
  return {
    state: {
      gear: targetGear,
      shiftCutRemainingSeconds: shifted ? GEARBOX.shiftCutSeconds : remaining,
    },
    shifted,
    blockedByClutch,
  };
}

export function currentGearRatio(state: GearboxState): number {
  return GEARBOX.ratios[state.gear - 1] ?? GEARBOX.ratios[0];
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}