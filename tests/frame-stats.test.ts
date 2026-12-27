import { describe, expect, it } from 'vitest';
import { FrameStats, snapRefreshRate } from '../src/render/frame-stats';

function feed(stats: FrameStats, ms: number, count: number, steps = 1): void {
  for (let i = 0; i < count; i += 1) stats.record(ms, steps);
}

describe('F1 panel frame stats', () => {
  it('reads FPS, frame time and a 144 Hz screen', () => {
    const stats = new FrameStats();
    feed(stats, 1000 / 144, 200);
    expect(stats.fps).toBeCloseTo(144, 0);
    expect(stats.averageMs).toBeCloseTo(6.94, 1);
    expect(stats.refresh).toEqual({ hz: 144, snapped: true });
  });

  it('still sees the screen rate when some frames drop, and the 1% low shows the drops', () => {
    const stats = new FrameStats();
    for (let i = 0; i < 200; i += 1) stats.record(i % 10 === 0 ? 1000 / 30 : 1000 / 60, 2);
    expect(stats.refresh.hz).toBe(60);
    expect(stats.fps).toBeLessThan(60);
    expect(stats.lowFps).toBeCloseTo(30, 0);
    expect(stats.stepsPerFrame).toBeCloseTo(2);
  });

  it('averages physics steps per frame (about 0.83 at 144 Hz with 120 Hz physics)', () => {
    const stats = new FrameStats();
    for (let i = 0; i < 144; i += 1) stats.record(1000 / 144, i % 6 === 5 ? 0 : 1);
    expect(stats.stepsPerFrame).toBeCloseTo(5 / 6, 2);
  });

  it('ignores long gaps (tab hidden) and waits for enough frames before guessing the rate', () => {
    const stats = new FrameStats();
    stats.record(5000, 0);
    stats.record(-1, 0);
    expect(stats.frameCount).toBe(0);
    feed(stats, 1000 / 60, 10);
    expect(stats.refresh.hz).toBe(0);
  });

  it('snaps to common refresh rates, and says when it could not', () => {
    expect(snapRefreshRate(143.2)).toEqual({ hz: 144, snapped: true });
    expect(snapRefreshRate(59.9)).toEqual({ hz: 60, snapped: true });
    expect(snapRefreshRate(164.5)).toEqual({ hz: 165, snapped: true });
    expect(snapRefreshRate(110)).toEqual({ hz: 110, snapped: false });
  });
});
