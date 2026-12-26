import { describe, expect, it } from 'vitest';
import { ASSET_MANIFEST, ANIMATED_ASSET_MANIFEST } from '../src/assets/manifest';
import { recolorSvg } from '../src/assets/recolor';
import { MANUAL_STYLE } from '../src/config';

const BLUES = Object.keys(MANUAL_STYLE.svgRecolor);

function hexes(svg: string): string[] {
  return (svg.match(/#[0-9a-fA-F]{6}\b/g) ?? []).map((h) => h.toUpperCase());
}

describe('Manual mode neon-red look', () => {
  it('swaps colours case-insensitively in one pass and leaves others alone', () => {
    const svg = '<path fill="#00aeef" stroke="#06101F"/><stop stop-color="#00AEEF"/>';
    expect(recolorSvg(svg, { '#00AEEF': '#FF1F45' })).toBe(
      '<path fill="#FF1F45" stroke="#06101F"/><stop stop-color="#FF1F45"/>',
    );
    // A chain A->B, B->C must not turn A into C.
    expect(recolorSvg('#111111', { '#111111': '#222222', '#222222': '#333333' })).toBe('#222222');
    expect(recolorSvg('#123456', {})).toBe('#123456');
  });

  it('has no Auto blue left in the Manual bike, rider or flame art', () => {
    const manualParts = [
      'bikeCafeBody', 'bikeCafeWheel', 'bikeCafeFork', 'bikeCafeSwingarm',
      'bikeRiderManual', 'exhaustFlameManual', 'exhaustFlameManual2', 'exhaustFlameManual3',
    ] as const;
    for (const id of manualParts) {
      const colours = hexes(ASSET_MANIFEST[id].rawSvg);
      for (const blue of BLUES) expect(colours, `${id} still has ${blue}`).not.toContain(blue);
      expect(colours, `${id} has no neon red`).toContain('#FF1F45');
    }
    // Manual flame body is hot red-orange, not amber.
    expect(hexes(ASSET_MANIFEST.exhaustFlameManual.rawSvg)).not.toContain('#FFB547');
  });

  it('keeps the Auto bike, rider and flame blue', () => {
    for (const id of ['bikeBody', 'bikeRider', 'exhaustFlame'] as const) {
      expect(hexes(ASSET_MANIFEST[id].rawSvg)).toContain('#00AEEF');
    }
  });

  it('animates the Manual flame from its own red frames', () => {
    expect(ANIMATED_ASSET_MANIFEST.exhaustFlameManualAnim.frames).toEqual([
      'exhaustFlameManual', 'exhaustFlameManual2', 'exhaustFlameManual3',
    ]);
  });
});

describe('boost flame', () => {
  it('mixes Auto blue and Manual red, unlike either normal flame', async () => {
    const { ASSET_MANIFEST, ANIMATED_ASSET_MANIFEST } = await import('../src/assets/manifest');
    const colours = (svg: string): string[] => (svg.toUpperCase().match(/#[0-9A-F]{6}/g) ?? []);
    for (const id of ['exhaustFlameBoost', 'exhaustFlameBoost2', 'exhaustFlameBoost3'] as const) {
      const c = colours(ASSET_MANIFEST[id].rawSvg);
      expect(c).toContain('#00AEEF');
      expect(c).toContain('#FF1F45');
      expect(c).not.toContain('#FFB547');
    }
    expect(ANIMATED_ASSET_MANIFEST.exhaustFlameBoostAnim.frames).toEqual([
      'exhaustFlameBoost', 'exhaustFlameBoost2', 'exhaustFlameBoost3',
    ]);
  });
});
