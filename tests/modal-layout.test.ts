import { describe, expect, it } from 'vitest';
import { LeaderboardStore, type StorageLike } from '../src/platform/leaderboard';
import { computeModalFitScale, computeUiScale, LEADERBOARD_DISPLAY_LIMIT } from '../src/render/modal-layout';

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => { map.set(key, value); },
    removeItem: (key) => { map.delete(key); },
  };
}

const BOOTH_VIEWPORTS = [
  { name: '1080p @ 25% zoom (7680x4000)', width: 7680, height: 4000 },
  { name: '1080p @ 50% zoom (3840x2000)', width: 3840, height: 2000 },
  { name: '4K booth TV (3840x2160 @ 100%)', width: 3840, height: 2160 },
  { name: 'QHD monitor (2560x1440 @ 100%)', width: 2560, height: 1440 },
  { name: 'Ultrawide (2560x1080 @ 100%)', width: 2560, height: 1080 },
  { name: 'FHD 1080p (1920x1080 @ 100%)', width: 1920, height: 1080 },
  { name: '1080p @ 125% zoom (1536x864)', width: 1536, height: 864 },
  { name: 'Laptop w/ browser chrome (1366x650)', width: 1366, height: 650 },
  { name: 'HD 720p (1280x720 @ 100%)', width: 1280, height: 720 },
  { name: '1080p @ 150% zoom w/ chrome (1280x620)', width: 1280, height: 620 },
  { name: '1080p @ 175% zoom (1097x540)', width: 1097, height: 540 },
  { name: '1080p @ 200% zoom (960x480)', width: 960, height: 480 },
  { name: '4:3 booth monitor (1024x768)', width: 1024, height: 768 },
] as const;

const MODAL_CANONICAL_SIZES = [
  { name: 'Finish Results (Top 5)', width: 960, height: 600 },
  { name: 'Leaderboard Standings (Top 5)', width: 860, height: 520 },
  { name: 'Track Select', width: 940, height: 400 },
  { name: 'Pause Menu', width: 560, height: 500 },
] as const;

describe('viewport- and zoom-aware modal layout', () => {
  it('displays Top 5 only and checks Top 5 qualification cleanly', () => {
    expect(LEADERBOARD_DISPLAY_LIMIT).toBe(5);

    const store = new LeaderboardStore(createMemoryStorage());
    // Seed 5 high scores on neon-sprint rookie
    for (let i = 0; i < 5; i += 1) {
      store.addEntry({
        tag: `T0${i}`,
        trackId: 'neon-sprint',
        mode: 'rookie',
        score: 8000 - i * 200,
        timeSeconds: 26 + i,
        finished: true,
        grade: 'S',
      });
    }

    // 5th place is 7200; 7250 qualifies for Top 5, 7000 does not
    expect(store.qualifiesForTopN('neon-sprint', 'rookie', 7250, true, LEADERBOARD_DISPLAY_LIMIT)).toBe(true);
    expect(store.qualifiesForTopN('neon-sprint', 'rookie', 7000, true, LEADERBOARD_DISPLAY_LIMIT)).toBe(false);
    // Still qualifies for stored Top 10 since #10 is much lower
    expect(store.qualifiesForTop10('neon-sprint', 'rookie', 7000, true)).toBe(true);
  });

  it('fits every modal inside every booth screen size and browser zoom level with invariant aspect ratio', () => {
    for (const modal of MODAL_CANONICAL_SIZES) {
      const expectedAspect = modal.width / modal.height;
      for (const vp of BOOTH_VIEWPORTS) {
        const fit = computeModalFitScale({
          viewportWidth: vp.width,
          viewportHeight: vp.height,
          contentWidth: modal.width,
          contentHeight: modal.height,
        });

        expect(fit.fitsViewport, `${modal.name} on ${vp.name}`).toBe(true);
        expect(fit.fittedWidth, `${modal.name} width on ${vp.name}`).toBeLessThanOrEqual(vp.width * 0.92 + 0.5);
        expect(fit.fittedHeight, `${modal.name} height on ${vp.name}`).toBeLessThanOrEqual(vp.height * 0.90 + 0.5);
        expect(fit.fittedWidth / fit.fittedHeight).toBeCloseTo(expectedAspect, 4);
      }
    }
  });

  it('scales down on zoomed/short viewports and scales up proportionally on 4K displays', () => {
    const zoomed = computeModalFitScale({
      viewportWidth: 1097,
      viewportHeight: 540,
      contentWidth: 960,
      contentHeight: 600,
    });
    expect(zoomed.scale).toBeLessThan(1);
    expect(zoomed.fitsViewport).toBe(true);

    const fhd = computeModalFitScale({
      viewportWidth: 1920,
      viewportHeight: 1080,
      contentWidth: 960,
      contentHeight: 600,
    });
    expect(fhd.scale).toBe(1);

    const uhd = computeModalFitScale({
      viewportWidth: 3840,
      viewportHeight: 2160,
      contentWidth: 960,
      contentHeight: 600,
    });
    expect(uhd.scale).toBeCloseTo(2, 2);
    expect(uhd.fitsViewport).toBe(true);

    const zoom25 = computeModalFitScale({
      viewportWidth: 7680,
      viewportHeight: 4320,
      contentWidth: 960,
      contentHeight: 600,
    });
    expect(zoom25.scale).toBeCloseTo(4, 2);
    expect(zoom25.fitsViewport).toBe(true);

    // Quickbar UI scale scales proportionally from 25% zoom to 200% zoom
    expect(computeUiScale(7680, 4320)).toBeCloseTo(4, 2);
    expect(computeUiScale(1920, 1080)).toBeCloseTo(1, 2);
    expect(computeUiScale(960, 540)).toBeCloseTo(0.5, 2);
  });
});
