import { describe, expect, it } from 'vitest';
import { buildBoardTabs, formatRunTime, nextTabIndex, rotationProgress } from '../src/board/board-model';
import { SECOND_SCREEN } from '../src/config';
import { LeaderboardStore } from '../src/platform/leaderboard';
import { TRACKS } from '../src/sim/course';

function memoryStorage() {
  const data = new Map<string, string>();
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
    removeItem: (key: string) => void data.delete(key),
  };
}

describe('second-screen leaderboard', () => {
  it('builds one tab per track with Auto and Manual columns of a fixed row count', () => {
    const tabs = buildBoardTabs(new LeaderboardStore(memoryStorage()));
    expect(tabs.map((t) => t.trackId)).toEqual(TRACKS.map((t) => t.id));
    for (const tab of tabs) {
      expect(tab.columns.map((c) => c.label)).toEqual(['AUTO', 'MANUAL']);
      for (const column of tab.columns) {
        expect(column.rows).toHaveLength(SECOND_SCREEN.rows);
        expect(column.rows.map((r) => r.rank)).toEqual([1, 2, 3, 4, 5]);
      }
    }
  });

  it('shows real entries in rank order and pads missing places as open slots', () => {
    const store = new LeaderboardStore(memoryStorage());
    store.clearAll();
    store.addEntry({ tag: 'ZED', trackId: TRACKS[0].id, mode: 'pro', score: 4200, timeSeconds: 31.256, finished: true, grade: 'S' });
    const tab = buildBoardTabs(store)[0];
    const manual = tab.columns[1];
    expect(manual.rows[0]).toMatchObject({ rank: 1, tag: 'ZED', time: '31.26s', score: '4,200', grade: 'S' });
    expect(manual.rows[1].tag).toBeNull();
    expect(tab.columns[0].rows.every((r) => r.tag === null)).toBe(true);
  });

  it('formats unfinished runs as DNF', () => {
    expect(formatRunTime({ finished: false, timeSeconds: 60 })).toBe('DNF');
    expect(formatRunTime({ finished: true, timeSeconds: 42 })).toBe('42.00s');
  });

  it('rotates through tabs in both directions and wraps around', () => {
    expect(nextTabIndex(0, 3)).toBe(1);
    expect(nextTabIndex(2, 3)).toBe(0);
    expect(nextTabIndex(0, 3, -1)).toBe(2);
    expect(nextTabIndex(5, 3, 0)).toBe(2);
    expect(nextTabIndex(0, 0)).toBe(0);
  });

  it('reports rotation progress from 0 to 1 over the configured time', () => {
    expect(rotationProgress(0)).toBe(0);
    expect(rotationProgress(SECOND_SCREEN.rotateSeconds / 2)).toBeCloseTo(0.5);
    expect(rotationProgress(SECOND_SCREEN.rotateSeconds * 3)).toBe(1);
  });
});
