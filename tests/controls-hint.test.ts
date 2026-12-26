import { describe, expect, it } from 'vitest';
import { AUTO_STYLE, CONTROLS_HINT, MANUAL_STYLE } from '../src/config';
import {
  getControlHints,
  getModeBadge,
  getStartPrompt,
  shouldShowControlsHint,
  showsControlInfo,
  stepControlsHintAlpha,
} from '../src/render/controls-hint';

describe('start-of-run control hints', () => {
  it('shows keyboard keys for keyboard players and pad buttons for controller players', () => {
    const kb = getControlHints('keyboard', 'rookie');
    const pad = getControlHints('gamepad', 'rookie');
    // One key per action, plus BOOST, to keep the row short.
    expect(kb.map((h) => h.label)).toEqual(['THROTTLE', 'BRAKE', 'LEAN', 'BOOST']);
    expect(kb[0].keys).toEqual(['W']);
    expect(kb[3].keys).toEqual(['SHIFT']);
    expect(pad[3].keys).toEqual(['B']);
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
    expect(manualKb.find((h) => h.label === 'CLUTCH')?.keys).toEqual(['SPACE']);
    expect(manualPad.find((h) => h.label === 'SHIFT')?.keys).toEqual(['LB', 'RB']);
    expect(manualPad.find((h) => h.label === 'CLUTCH')?.keys).toEqual(['A']);
  });

  it('prompts the throttle for the active device', () => {
    expect(getStartPrompt('keyboard').key).toBe('W');
    expect(getStartPrompt('gamepad').key).toBe('RT');
  });

  it('asks the rider to say READY before the lights: Ctrl on keyboard, A on controller (held in Manual)', () => {
    const ready = { phase: 'ready' as const, lit: 0, total: 3, falseStart: false };
    expect(getStartPrompt('keyboard', 'rookie', ready)).toMatchObject({ before: 'PRESS', key: 'CTRL', after: 'WHEN READY', tone: 'ready' });
    expect(getStartPrompt('gamepad', 'rookie', ready)).toMatchObject({ key: 'A', tone: 'ready' });
    expect(getStartPrompt('keyboard', 'pro', ready)).toMatchObject({ before: 'PRESS', key: 'CTRL' });
    expect(getStartPrompt('gamepad', 'pro', ready)).toMatchObject({ before: 'HOLD', key: 'A' });
  });

  it('shows the mode and controls while getting ready, then clears them for the lights', () => {
    expect(showsControlInfo('ready')).toBe(true);
    expect(showsControlInfo('off')).toBe(true);
    expect(showsControlInfo('red')).toBe(false);
    expect(showsControlInfo('green')).toBe(false);
  });

  it('follows the start lights: wait on red, GO! on green, and calls a false start', () => {
    const red = { phase: 'red' as const, lit: 2, total: 3, falseStart: false };
    expect(getStartPrompt('keyboard', 'rookie', red)).toMatchObject({ key: 'W', tone: 'wait' });
    expect(getStartPrompt('gamepad', 'rookie', red)).toMatchObject({ key: 'RT', tone: 'wait' });
    // Manual goes on the clutch release.
    expect(getStartPrompt('keyboard', 'pro', red)).toMatchObject({ key: 'SPACE', tone: 'wait' });
    expect(getStartPrompt('gamepad', 'pro', red)).toMatchObject({ key: 'A', tone: 'wait' });
    const jumped = getStartPrompt('keyboard', 'rookie', { ...red, falseStart: true });
    expect(jumped.tone).toBe('falseStart');
    expect(jumped.before).toContain('FALSE START');
    expect(jumped.before).toContain('+0.50');
    expect(getStartPrompt('keyboard', 'rookie', { ...red, phase: 'green', lit: 3 })).toMatchObject({ before: 'GO!', key: null, tone: 'go' });
    expect(getStartPrompt('keyboard', 'rookie', { ...red, phase: 'off' }).tone).toBe('idle');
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

  it('tags the start line with the ride mode in the bike colour', () => {
    const auto = getModeBadge('rookie');
    const manual = getModeBadge('pro');
    expect(auto.title).toBe('AUTO');
    expect(manual.title).toBe('MANUAL');
    expect(auto.color).toBe(AUTO_STYLE.accent);
    expect(manual.color).toBe(MANUAL_STYLE.accent);
    expect(manual.detail).toContain('CLUTCH');
    expect(manual.detail).toContain('+25% SCORE');
    expect(auto.detail).toContain('AUTOMATIC');
  });

  it('marks shift and clutch as Manual-only controls', () => {
    const manual = getControlHints('gamepad', 'pro');
    expect(manual.filter((h) => h.manualOnly).map((h) => h.label)).toEqual(['SHIFT', 'CLUTCH']);
    expect(getControlHints('keyboard', 'rookie').some((h) => h.manualOnly)).toBe(false);
  });
});
