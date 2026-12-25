import { describe, expect, it } from 'vitest';
import { CONTROLS_HINT } from '../src/config';
import {
  getControlHints,
  getStartPrompt,
  shouldShowControlsHint,
  stepControlsHintAlpha,
} from '../src/render/controls-hint';

describe('start-of-run control hints', () => {
  it('shows keyboard keys for keyboard players and pad buttons for controller players', () => {
    const kb = getControlHints('keyboard', 'rookie');
    const pad = getControlHints('gamepad', 'rookie');
    expect(kb.map((h) => h.label)).toEqual(['THROTTLE', 'BRAKE', 'LEAN']);
    expect(kb[0].keys).toEqual(['W', '↑']);
    expect(kb[2].keys).toEqual(['A', 'D']);
    expect(pad[0].keys).toEqual(['RT']);
    expect(pad[1].keys).toEqual(['LT']);
    expect(pad[2].keys).toEqual(['L-STICK']);
  });

  it('adds shift and clutch only in Manual mode', () => {
    expect(getControlHints('keyboard', 'rookie').some((h) => h.label.includes('CLUTCH'))).toBe(false);
    const manualKb = getControlHints('keyboard', 'pro');
    const manualPad = getControlHints('gamepad', 'pro');
    expect(manualKb.find((h) => h.label === 'SHIFT')?.keys).toEqual(['Q', 'E']);
    expect(manualKb.find((h) => h.label === 'HOLD CLUTCH')?.keys).toEqual(['SPACE']);
    expect(manualPad.find((h) => h.label === 'SHIFT')?.keys).toEqual(['LB', 'RB']);
    expect(manualPad.find((h) => h.label === 'HOLD CLUTCH')?.keys).toEqual(['A']);
  });

  it('prompts the throttle for the active device', () => {
    expect(getStartPrompt('keyboard').key).toBe('W');
    expect(getStartPrompt('gamepad').key).toBe('RT');
  });

  it('shows on the start line and starts fading as soon as the rider moves off', () => {
    expect(shouldShowControlsHint({ runStatus: 'racing', runTimeSeconds: 0 })).toBe(true);
    expect(shouldShowControlsHint({ runStatus: 'racing', runTimeSeconds: 0.01 })).toBe(false);
    expect(shouldShowControlsHint({ runStatus: 'finished', runTimeSeconds: 0 })).toBe(false);
  });

  it('fades out slowly, still visible a second after moving off', () => {
    let alpha = 1;
    for (let t = 0; t < 1; t += 1 / 60) alpha = stepControlsHintAlpha(alpha, false, 1 / 60);
    expect(alpha).toBeGreaterThan(0.4);
    for (let t = 0; t < CONTROLS_HINT.fadeOutSeconds; t += 1 / 60) alpha = stepControlsHintAlpha(alpha, false, 1 / 60);
    expect(alpha).toBe(0);
  });

  it('fades within 0..1 at the configured rates', () => {
    expect(stepControlsHintAlpha(0, true, CONTROLS_HINT.fadeInSeconds / 2)).toBeCloseTo(0.5);
    expect(stepControlsHintAlpha(1, false, CONTROLS_HINT.fadeOutSeconds / 2)).toBeCloseTo(0.5);
    expect(stepControlsHintAlpha(0.95, true, 5)).toBe(1);
    expect(stepControlsHintAlpha(0.05, false, 5)).toBe(0);
  });
});
