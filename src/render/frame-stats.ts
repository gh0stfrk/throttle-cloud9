import { DEBUG_PANEL } from '../config';

/**
 * Frame timing for the F1 panel: FPS, 1% low, frame time, physics steps per frame and an
 * estimate of the display refresh rate. Browsers have no refresh-rate API, so it's read from
 * the shortest typical gap between animation frames (the screen can't show frames faster
 * than it refreshes) and snapped to a common rate. Drawing only; never touches the ride.
 */
export class FrameStats {
  private readonly intervals: number[] = [];
  private readonly steps: number[] = [];

  constructor(private readonly capacity: number = DEBUG_PANEL.historyFrames) {}

  /** One animation frame: ms since the previous frame and physics steps run in it. */
  record(intervalMs: number, physicsSteps: number): void {
    if (!(intervalMs > 0) || intervalMs > DEBUG_PANEL.maxFrameMs) return;
    this.intervals.push(intervalMs);
    this.steps.push(physicsSteps);
    if (this.intervals.length > this.capacity) {
      this.intervals.shift();
      this.steps.shift();
    }
  }

  get frameCount(): number {
    return this.intervals.length;
  }

  /** Last `count` frame times in ms, oldest first (for the graph). */
  recent(count: number): readonly number[] {
    return this.intervals.slice(-count);
  }

  /** Mean frame time over about the last second. */
  get averageMs(): number {
    const window = this.lastSecond();
    return window.length ? window.reduce((a, b) => a + b, 0) / window.length : 0;
  }

  get maxMs(): number {
    return this.lastSecond().reduce((a, b) => Math.max(a, b), 0);
  }

  /** Frames per second over about the last second. */
  get fps(): number {
    const avg = this.averageMs;
    return avg > 0 ? 1000 / avg : 0;
  }

  /** "1% low": the FPS of the slowest 1% of frames in the history. */
  get lowFps(): number {
    if (!this.intervals.length) return 0;
    const sorted = [...this.intervals].sort((a, b) => a - b);
    const worst = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.99))];
    return 1000 / worst;
  }

  get stepsPerFrame(): number {
    return this.steps.length ? this.steps.reduce((a, b) => a + b, 0) / this.steps.length : 0;
  }

  /**
   * Estimated display refresh rate in Hz (0 until there are enough frames). Uses the 20th
   * percentile frame gap: dropped frames only make gaps longer, so the short end is the
   * screen. `snapped` is false when it isn't close to a common rate.
   */
  get refresh(): { hz: number; snapped: boolean } {
    if (this.intervals.length < 30) return { hz: 0, snapped: false };
    const sorted = [...this.intervals].sort((a, b) => a - b);
    const raw = 1000 / sorted[Math.floor(sorted.length * 0.2)];
    return snapRefreshRate(raw);
  }

  private lastSecond(): number[] {
    const out: number[] = [];
    let total = 0;
    for (let i = this.intervals.length - 1; i >= 0 && total < 1000; i -= 1) {
      out.push(this.intervals[i]);
      total += this.intervals[i];
    }
    return out;
  }
}

/** Snaps a measured rate to the nearest common refresh rate when close enough. */
export function snapRefreshRate(hz: number): { hz: number; snapped: boolean } {
  let best: number = DEBUG_PANEL.commonRefreshRates[0];
  for (const rate of DEBUG_PANEL.commonRefreshRates) {
    if (Math.abs(rate - hz) < Math.abs(best - hz)) best = rate;
  }
  return Math.abs(best - hz) / best <= DEBUG_PANEL.refreshSnapTolerance
    ? { hz: best, snapped: true }
    : { hz: Math.round(hz), snapped: false };
}
