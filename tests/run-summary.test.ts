import { describe, expect, it } from 'vitest';
import { boostMeterHint } from '../src/render/boost-meter';
import { reactionChip } from '../src/render/run-summary';

describe('results chips and boost hint', () => {
  it('shows reaction time, or the false-start penalty', () => {
    expect(reactionChip(0.214, false)).toEqual({ value: '0.214s', label: 'REACTION', tone: 'good' });
    expect(reactionChip(0.6, false).tone).toBe('neutral');
    expect(reactionChip(0, true)).toEqual({ value: '+0.50s', label: 'FALSE START', tone: 'warn' });
    expect(reactionChip(null, false).value).toBe('—');
  });

  it('tells every rider which button fires boost, in both modes', () => {
    for (const mode of ['rookie', 'pro'] as const) {
      expect(boostMeterHint(mode, 'keyboard', true, false)).toBe('PRESS SHIFT');
      expect(boostMeterHint(mode, 'gamepad', true, false)).toBe('PRESS B');
      expect(boostMeterHint(mode, 'keyboard', false, false)).toBe('CHARGING');
      expect(boostMeterHint(mode, 'gamepad', false, true)).toBe('BOOSTING');
    }
  });
});
