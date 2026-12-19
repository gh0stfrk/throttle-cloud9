import { describe, expect, it } from 'vitest';
import { GEARBOX } from '../src/config';
import { createGearboxState, stepGearbox } from '../src/sim/gearbox';

describe('gearbox', () => {
  it('automatically shifts up near 11000 rpm and down near 4300 rpm in Rookie', () => {
    const up = stepGearbox(createGearboxState(1), {
      mode: 'rookie', rpm: GEARBOX.rookieShiftUpRpm, shiftUp: false, shiftDown: false, deltaSeconds: 1 / 120,
    });
    expect(up.state.gear).toBe(2);
    expect(up.shifted).toBe(true);
    expect(up.state.shiftCutRemainingSeconds).toBe(GEARBOX.shiftCutSeconds);

    const down = stepGearbox({ ...up.state, shiftCutRemainingSeconds: 0 }, {
      mode: 'rookie', rpm: GEARBOX.rookieShiftDownRpm, shiftUp: false, shiftDown: false, deltaSeconds: 1 / 120,
    });
    expect(down.state.gear).toBe(1);
  });

  it('honors manual shifts and limits gears to the available range in Pro', () => {
    const up = stepGearbox(createGearboxState(6), {
      mode: 'pro', rpm: 8000, shiftUp: true, shiftDown: false, deltaSeconds: 1 / 120,
    });
    expect(up.state.gear).toBe(6);
    expect(up.shifted).toBe(false);

    const down = stepGearbox(createGearboxState(2), {
      mode: 'pro', rpm: 8000, shiftUp: false, shiftDown: true, deltaSeconds: 1 / 120,
    });
    expect(down.state.gear).toBe(1);
  });

  it('prevents another shift until the shift cut expires', () => {
    const state = { gear: 2, shiftCutRemainingSeconds: GEARBOX.shiftCutSeconds };
    const held = stepGearbox(state, {
      mode: 'pro', rpm: 8000, shiftUp: true, shiftDown: false, deltaSeconds: 1 / 120,
    });
    expect(held.state.gear).toBe(2);
    expect(held.shifted).toBe(false);
  });
});