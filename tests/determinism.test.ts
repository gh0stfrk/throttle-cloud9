import { describe, expect, it } from 'vitest';
import { Simulation } from '../src/sim/sim';
import type { InputState } from '../src/sim/input';

describe('simulation determinism', () => {
  it('replays the same recorded inputs to exactly the same state', () => {
    const recording: InputState[] = Array.from({ length: 720 }, (_, index) => ({
      throttle: index < 620 ? 0.85 : 0.2,
      brake: index > 650 ? 0.4 : 0,
      lean: index % 180 < 90 ? 0.08 : -0.08,
      shiftUp: index === 210 || index === 410,
      shiftDown: false,
      clutch: 0,
      boost: false,
    }));
    const first = new Simulation('rookie');
    const second = new Simulation('rookie');

    for (const input of recording) {
      first.step(input);
      second.step(input);
    }

    expect(first.getSnapshot()).toEqual(second.getSnapshot());
  });
});