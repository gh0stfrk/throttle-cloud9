import { describe, expect, it } from 'vitest';
import { GHOST } from '../src/config';
import { GhostStore, ghostStorageKey, loadGhostEnabled, saveGhostEnabled } from '../src/platform/ghost-store';
import type { StorageLike } from '../src/platform/leaderboard';
import {
  GhostRecorder,
  decodeGhost,
  encodeGhost,
  isBetterGhost,
  sampleGhost,
  type GhostPose,
  type GhostRun,
} from '../src/sim/ghost';

function memoryStorage(): StorageLike & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
    removeItem: (k) => void data.delete(k),
  };
}

function pose(x: number, angle = 0): GhostPose {
  return { x, y: 1, angle, rearX: x - 0.7, rearY: 0.3, frontX: x + 0.7, frontY: 0.3 };
}

/** Records a straight run at `speed` m/s for `seconds`, stepping at 120 Hz like the game. */
function recordRun(seconds: number, finish: number, score = 1000, speed = 10): GhostRun {
  const rec = new GhostRecorder();
  for (let step = 0; step <= Math.round(seconds * 120); step += 1) {
    const t = step / 120;
    rec.record(t, pose(10 + speed * t));
  }
  return rec.finish('neon-sprint', 'rookie', finish, score)!;
}

describe('ghost rider', () => {
  it('records at the ghost sample rate on the ride clock', () => {
    const run = recordRun(2, 2);
    expect(run.sampleHz).toBe(GHOST.sampleHz);
    expect(run.samples.length / 7).toBe(2 * GHOST.sampleHz + 1);
  });

  it('replays smoothly between samples, waits at the start and stays at the finish', () => {
    const run = recordRun(2, 2);
    expect(sampleGhost(run, 0).x).toBeCloseTo(10);
    expect(sampleGhost(run, 1.025).x).toBeCloseTo(20.25, 1);
    expect(sampleGhost(run, -1).x).toBeCloseTo(10);
    expect(sampleGhost(run, 99).x).toBeCloseTo(30);
  });

  it('turns the short way round when interpolating a flip', () => {
    const rec = new GhostRecorder();
    rec.record(0, pose(0, Math.PI - 0.1));
    rec.record(1 / GHOST.sampleHz, pose(1, -Math.PI + 0.1));
    const run = rec.finish('neon-sprint', 'rookie', 1, 100)!;
    const mid = sampleGhost(run, 0.5 / GHOST.sampleHz).angle;
    expect(Math.abs(Math.abs(mid) - Math.PI)).toBeLessThan(0.02);
  });

  it('the top score becomes the ghost, not the fastest time', () => {
    const fastLowScore = recordRun(1, 30, 900);
    const slowTopScore = recordRun(1, 40, 1400);
    expect(isBetterGhost(fastLowScore, null)).toBe(true);
    // Slower but more points (stunts, clean ride) wins.
    expect(isBetterGhost(slowTopScore, fastLowScore)).toBe(true);
    expect(isBetterGhost(fastLowScore, slowTopScore)).toBe(false);
    // Same score: the faster run breaks the tie.
    expect(isBetterGhost(recordRun(1, 39, 1400), slowTopScore)).toBe(true);
    expect(isBetterGhost(recordRun(1, 41, 1400), slowTopScore)).toBe(false);
  });

  it('rejects broken, old or mismatched saved ghosts', () => {
    const run = recordRun(1, 30);
    const text = encodeGhost(run);
    expect(decodeGhost(text, 'neon-sprint', 'rookie')).not.toBeNull();
    expect(decodeGhost(text, 'apex-ridge', 'rookie')).toBeNull();
    expect(decodeGhost(text, 'neon-sprint', 'pro')).toBeNull();
    expect(decodeGhost('{not json', 'neon-sprint', 'rookie')).toBeNull();
    // Old time-based ghosts (version 1) and saves without a score are dropped.
    expect(decodeGhost(JSON.stringify({ ...run, version: 1 }), 'neon-sprint', 'rookie')).toBeNull();
    expect(decodeGhost(JSON.stringify({ ...run, score: undefined }), 'neon-sprint', 'rookie')).toBeNull();
    expect(decodeGhost(JSON.stringify({ ...run, samples: [1, 2, 3] }), 'neon-sprint', 'rookie')).toBeNull();
    expect(decodeGhost(null, 'neon-sprint', 'rookie')).toBeNull();
  });

  it('stores the best ghost per track and mode, and clears them all', () => {
    const storage = memoryStorage();
    const store = new GhostStore(storage);
    expect(store.load('neon-sprint', 'rookie')).toBeNull();
    expect(store.saveIfBetter(recordRun(1, 40))).toBe(true);
    expect(store.saveIfBetter(recordRun(1, 41))).toBe(false);
    expect(store.load('neon-sprint', 'rookie')!.finishTimeSeconds).toBe(40);
    expect(store.load('neon-sprint', 'pro')).toBeNull();
    expect(storage.data.has(ghostStorageKey('neon-sprint', 'rookie'))).toBe(true);
    store.clearAll();
    expect(store.load('neon-sprint', 'rookie')).toBeNull();
  });

  it('keeps working when storage is missing or throws', () => {
    const throwing: StorageLike = {
      getItem: () => { throw new Error('blocked'); },
      setItem: () => { throw new Error('full'); },
      removeItem: () => { throw new Error('blocked'); },
    };
    for (const store of [new GhostStore(null), new GhostStore(throwing)]) {
      expect(store.load('neon-sprint', 'rookie')).toBeNull();
      expect(store.saveIfBetter(recordRun(1, 30))).toBe(false);
      expect(() => store.clearAll()).not.toThrow();
    }
    expect(loadGhostEnabled(throwing)).toBe(GHOST.defaultEnabled);
    expect(() => saveGhostEnabled(throwing, false)).not.toThrow();
  });

  it('remembers the pause-menu ghost toggle', () => {
    const storage = memoryStorage();
    expect(loadGhostEnabled(storage)).toBe(true);
    saveGhostEnabled(storage, false);
    expect(loadGhostEnabled(storage)).toBe(false);
    saveGhostEnabled(storage, true);
    expect(loadGhostEnabled(storage)).toBe(true);
  });
});
