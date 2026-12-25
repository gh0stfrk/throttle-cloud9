import { describe, expect, it } from 'vitest';
import { AUDIO, VOLUME } from '../src/config';
import {
  clampVolume,
  formatVolume,
  loadVolume,
  saveVolume,
  stepVolume,
  volumeToGain,
} from '../src/audio/volume';

function memoryStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
    data,
  };
}

describe('master volume', () => {
  it('clamps to 0..1 and rounds to whole percent', () => {
    expect(clampVolume(-1)).toBe(0);
    expect(clampVolume(2)).toBe(1);
    expect(clampVolume(0.456)).toBe(0.46);
    expect(clampVolume(Number.NaN)).toBe(VOLUME.defaultLevel);
  });

  it('steps by the configured amount without drifting past the ends', () => {
    expect(stepVolume(0.5, 1)).toBeCloseTo(0.5 + VOLUME.step);
    expect(stepVolume(0.5, -1)).toBeCloseTo(0.5 - VOLUME.step);
    expect(stepVolume(0.95, 1)).toBe(1);
    expect(stepVolume(0.05, -1)).toBe(0);
    // Ten small steps land exactly on a clean value (no floating-point creep).
    let level = 0;
    for (let i = 0; i < 10; i += 1) level = stepVolume(level, 1);
    expect(level).toBe(1);
  });

  it('maps the slider to gain on a squared curve, silent at 0 and full at 1', () => {
    expect(volumeToGain(0)).toBe(0);
    expect(volumeToGain(1)).toBeCloseTo(AUDIO.masterGain);
    expect(volumeToGain(0.5)).toBeCloseTo(AUDIO.masterGain * 0.25);
  });

  it('formats as a percentage', () => {
    expect(formatVolume(0.8)).toBe('80%');
    expect(formatVolume(0)).toBe('0%');
  });

  it('saves and loads the level, falling back to the default on missing or bad data', () => {
    const storage = memoryStorage();
    expect(loadVolume(storage)).toBe(VOLUME.defaultLevel);
    saveVolume(storage, 0.3);
    expect(loadVolume(storage)).toBe(0.3);
    expect(loadVolume(memoryStorage({ [VOLUME.storageKey]: 'loud' }))).toBe(VOLUME.defaultLevel);
    expect(loadVolume(memoryStorage({ [VOLUME.storageKey]: '7' }))).toBe(1);
    expect(loadVolume(null)).toBe(VOLUME.defaultLevel);
    const throwing = {
      getItem: () => { throw new Error('blocked'); },
      setItem: () => { throw new Error('blocked'); },
    };
    expect(loadVolume(throwing)).toBe(VOLUME.defaultLevel);
    expect(() => saveVolume(throwing, 0.5)).not.toThrow();
  });
});
