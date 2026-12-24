import { describe, expect, it } from 'vitest';
import { GEARBOX } from '../src/config';
import { createGearboxState, stepGearbox } from '../src/sim/gearbox';
import { NEUTRAL_INPUT } from '../src/sim/input';
import { Simulation } from '../src/sim/sim';

describe('gearbox', () => {
  it('automatically shifts up near 11000 rpm and down near 4300 rpm in Rookie', () => {
    const up = stepGearbox(createGearboxState(1), {
      mode: 'rookie', rpm: GEARBOX.rookieShiftUpRpm, clutch: 0, shiftUp: false, shiftDown: false, deltaSeconds: 1 / 120,
    });
    expect(up.state.gear).toBe(2);
    expect(up.shifted).toBe(true);
    expect(up.blockedByClutch).toBe(false);
    expect(up.state.shiftCutRemainingSeconds).toBe(GEARBOX.shiftCutSeconds);

    const down = stepGearbox({ ...up.state, shiftCutRemainingSeconds: 0 }, {
      mode: 'rookie', rpm: GEARBOX.rookieShiftDownRpm, clutch: 0, shiftUp: false, shiftDown: false, deltaSeconds: 1 / 120,
    });
    expect(down.state.gear).toBe(1);
    expect(down.shifted).toBe(true);
  });

  it('blocks manual gear changes in Pro when the clutch is not held', () => {
    const blockedUp = stepGearbox(createGearboxState(1), {
      mode: 'pro', rpm: 8000, clutch: 0, shiftUp: true, shiftDown: false, deltaSeconds: 1 / 120,
    });
    expect(blockedUp.state.gear).toBe(1);
    expect(blockedUp.shifted).toBe(false);
    expect(blockedUp.blockedByClutch).toBe(true);

    const partialClutch = stepGearbox(createGearboxState(2), {
      mode: 'pro', rpm: 8000, clutch: 0.3, shiftUp: false, shiftDown: true, deltaSeconds: 1 / 120,
    });
    expect(partialClutch.state.gear).toBe(2);
    expect(partialClutch.shifted).toBe(false);
    expect(partialClutch.blockedByClutch).toBe(true);
  });

  it('honors manual shifts when clutch is held and limits gears to the available range in Pro', () => {
    const up = stepGearbox(createGearboxState(6), {
      mode: 'pro', rpm: 8000, clutch: 1, shiftUp: true, shiftDown: false, deltaSeconds: 1 / 120,
    });
    expect(up.state.gear).toBe(6);
    expect(up.shifted).toBe(false);
    expect(up.blockedByClutch).toBe(false);

    const down = stepGearbox(createGearboxState(2), {
      mode: 'pro', rpm: 8000, clutch: 1, shiftUp: false, shiftDown: true, deltaSeconds: 1 / 120,
    });
    expect(down.state.gear).toBe(1);
    expect(down.shifted).toBe(true);
    expect(down.blockedByClutch).toBe(false);
  });

  it('prevents another shift until the shift cut expires', () => {
    const state = { gear: 2, shiftCutRemainingSeconds: GEARBOX.shiftCutSeconds };
    const held = stepGearbox(state, {
      mode: 'pro', rpm: 8000, clutch: 1, shiftUp: true, shiftDown: false, deltaSeconds: 1 / 120,
    });
    expect(held.state.gear).toBe(2);
    expect(held.shifted).toBe(false);
  });

  it('enforces clutch-gated shifting inside Pro Simulation and emits shiftBlocked / shift events', () => {
    const sim = new Simulation('pro', 'neon-sprint');
    sim.step({ ...NEUTRAL_INPUT, clutch: 0, shiftUp: true });
    expect(sim.gearbox.gear).toBe(1);
    expect(sim.events).toContain('shiftBlocked');

    sim.step({ ...NEUTRAL_INPUT, clutch: 1, shiftUp: true });
    expect(sim.gearbox.gear).toBe(2);
    expect(sim.events).toContain('shift');
  });
});