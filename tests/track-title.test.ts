import { describe, expect, it } from 'vitest';
import { TRACK_TITLE } from '../src/config';
import { isOnStartLine, stepTrackTitleAlpha } from '../src/render/track-title';

describe('track title on the start line', () => {
  it('shows only while the run is live and the clock has not started', () => {
    expect(isOnStartLine({ runStatus: 'racing', runTimeSeconds: 0 })).toBe(true);
    expect(isOnStartLine({ runStatus: 'racing', runTimeSeconds: 0.01 })).toBe(false);
    expect(isOnStartLine({ runStatus: 'finished', runTimeSeconds: 0 })).toBe(false);
    expect(isOnStartLine({ runStatus: 'timeout', runTimeSeconds: 0 })).toBe(false);
  });

  it('fades in and out at the configured rates and stays within 0..1', () => {
    expect(stepTrackTitleAlpha(0, true, TRACK_TITLE.fadeInSeconds / 2)).toBeCloseTo(0.5);
    expect(stepTrackTitleAlpha(0.9, true, 10)).toBe(1);
    expect(stepTrackTitleAlpha(1, false, TRACK_TITLE.fadeOutSeconds / 2)).toBeCloseTo(0.5);
    expect(stepTrackTitleAlpha(0.1, false, 10)).toBe(0);
    expect(stepTrackTitleAlpha(0.4, true, -1)).toBe(0.4);
  });
});
