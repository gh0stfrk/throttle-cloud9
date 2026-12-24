import { describe, expect, it } from 'vitest';
import { DISPLAY, ENGINE } from '../src/config';
import {
  buildTachSegments,
  computeHudLayout,
  computeTachDisplayState,
  type HudRect,
} from '../src/render/hud-layout';

function rectsOverlap(a: HudRect, b: HudRect): boolean {
  return (
    a.x < b.x + b.width &&
    a.x + a.width > b.x &&
    a.y < b.y + b.height &&
    a.y + a.height > b.y
  );
}

describe('MotoGP Telemetry Arc HUD layout & tachometer', () => {
  it('keeps all HUD zones inside the safe area and non-overlapping across 25%–200% zoom and 720p–4K', () => {
    const viewports: Array<[number, number]> = [
      [960, 540],
      [1280, 720],
      [1920, 1080],
      [2560, 1080],
      [3840, 2160],
      [7680, 4320],
    ];

    for (const [w, h] of viewports) {
      const m = computeHudLayout(w, h);

      // Pure proportional scaling relative to 1920x1080 reference (no artificial 1.25x cap)
      const expectedScale = Math.min(w / DISPLAY.hud.referenceWidth, h / DISPLAY.hud.referenceHeight);
      expect(m.scale).toBeCloseTo(expectedScale, 4);

      // Safe-area containment for top & bottom-right telemetry
      expect(m.scoreBlock.x).toBeGreaterThanOrEqual(m.safeLeft);
      expect(m.scoreBlock.y).toBeGreaterThanOrEqual(m.safeTop);
      expect(m.timerBlock.x + m.timerBlock.width).toBeLessThanOrEqual(m.safeRight);
      expect(m.timerBlock.y).toBeGreaterThanOrEqual(m.safeTop);
      expect(m.progressBar.x).toBeGreaterThan(m.scoreBlock.x + m.scoreBlock.width);
      expect(m.progressBar.x + m.progressBar.width).toBeLessThan(m.timerBlock.x);
      expect(m.tachBounds.x + m.tachBounds.width).toBeLessThanOrEqual(m.safeRight);
      expect(m.tachBounds.y + m.tachBounds.height).toBeLessThanOrEqual(m.safeBottom + 1);

      // No overlapping top elements or tachometer collision
      expect(rectsOverlap(m.scoreBlock, m.progressBar)).toBe(false);
      expect(rectsOverlap(m.progressBar, m.timerBlock)).toBe(false);
      expect(rectsOverlap(m.scoreBlock, m.timerBlock)).toBe(false);
      expect(rectsOverlap(m.timerBlock, m.tachBounds)).toBe(false);
    }
  });

  it('builds 28 radial tachometer segments with normal, powerband, and redline zones', () => {
    const segments = buildTachSegments(112, 90);
    expect(segments.length).toBe(DISPLAY.hud.tachSegmentCount);

    let normalCount = 0;
    let powerbandCount = 0;
    let redlineCount = 0;
    for (let i = 0; i < segments.length; i += 1) {
      const seg = segments[i];
      expect(seg.polygon.length).toBe(8);
      if (i > 0) {
        expect(seg.startRad).toBeGreaterThan(segments[i - 1].startRad);
      }
      if (seg.zone === 'normal') normalCount += 1;
      else if (seg.zone === 'powerband') powerbandCount += 1;
      else redlineCount += 1;
    }

    expect(normalCount).toBeGreaterThan(0);
    expect(powerbandCount).toBeGreaterThan(0);
    expect(redlineCount).toBeGreaterThan(0);
  });

  it('maps RPM to tachometer segments and sequential shift lights cleanly', () => {
    const idle = computeTachDisplayState(ENGINE.idleRpm);
    expect(idle.litSegments).toBeGreaterThan(0);
    expect(idle.litShiftLights).toBe(0);
    expect(idle.nearRedline).toBe(false);
    expect(idle.atLimiter).toBe(false);

    const redline = computeTachDisplayState(ENGINE.redlineRpm);
    expect(redline.litSegments).toBeGreaterThan(idle.litSegments);
    expect(redline.litShiftLights).toBeGreaterThan(0);
    expect(redline.nearRedline).toBe(true);

    const limiter = computeTachDisplayState(ENGINE.limiterCutRpm);
    expect(limiter.litSegments).toBe(DISPLAY.hud.tachSegmentCount);
    expect(limiter.litShiftLights).toBe(DISPLAY.hud.shiftLightCount);
    expect(limiter.atLimiter).toBe(true);
  });
});
