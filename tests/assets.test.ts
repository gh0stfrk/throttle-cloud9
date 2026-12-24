import { describe, expect, it } from 'vitest';
import {
  ANIMATED_ASSET_IDS,
  ANIMATED_ASSET_MANIFEST,
  ASSET_IDS,
  ASSET_MANIFEST,
  SPONSORS,
  svgToDataUrl,
} from '../src/assets/manifest';

describe('asset manifest and sponsors', () => {
  it('defines valid offline SVG assets with positive dimensions and resolution', () => {
    expect(ASSET_IDS.length).toBeGreaterThanOrEqual(12);

    for (const id of ASSET_IDS) {
      const def = ASSET_MANIFEST[id];
      expect(def.id).toBe(id);
      expect(def.resolution).toBeGreaterThanOrEqual(1);
      expect(def.worldSize.width).toBeGreaterThan(0);
      expect(def.worldSize.height).toBeGreaterThan(0);
      expect(def.anchor.x).toBeGreaterThanOrEqual(0);
      expect(def.anchor.x).toBeLessThanOrEqual(1);
      expect(def.anchor.y).toBeGreaterThanOrEqual(0);
      expect(def.anchor.y).toBeLessThanOrEqual(1);
      expect(def.rawSvg).toContain('<svg');
      expect(def.rawSvg).toContain('viewBox=');
      expect(def.rawSvg).toContain('</svg>');

      const dataUrl = svgToDataUrl(def.rawSvg);
      expect(dataUrl.startsWith('data:image/svg+xml;charset=utf-8,')).toBe(true);
    }
  });

  it('ships placeholder sponsors with valid hex accents and no real brand names', () => {
    expect(SPONSORS.length).toBeGreaterThanOrEqual(4);
    const forbidden = /cloud9|jetbrains|riot/i;

    for (const sponsor of SPONSORS) {
      expect(sponsor.id.length).toBeGreaterThan(0);
      expect(sponsor.name.length).toBeGreaterThan(0);
      expect(sponsor.tagline.length).toBeGreaterThan(0);
      expect(sponsor.accent).toMatch(/^#[0-9A-Fa-f]{6}$/);
      expect(sponsor.name).not.toMatch(forbidden);
      expect(sponsor.tagline).not.toMatch(forbidden);
    }
  });

  it('defines multi-frame animated assets referencing valid manifest frames', () => {
    expect(ANIMATED_ASSET_IDS.length).toBeGreaterThanOrEqual(2);

    for (const id of ANIMATED_ASSET_IDS) {
      const def = ANIMATED_ASSET_MANIFEST[id];
      expect(def.id).toBe(id);
      expect(def.frames.length).toBeGreaterThanOrEqual(2);
      expect(def.fps).toBeGreaterThan(0);
      expect(def.worldSize.width).toBeGreaterThan(0);
      expect(def.worldSize.height).toBeGreaterThan(0);
      for (const frameId of def.frames) {
        expect(ASSET_MANIFEST[frameId]).toBeDefined();
      }
    }
  });

  it('ships a dedicated cafe-racer asset set for Pro mode with matching world dimensions and blue accents', () => {
    const pairs = [
      ['bikeBody', 'bikeCafeBody'],
      ['bikeWheel', 'bikeCafeWheel'],
      ['bikeFork', 'bikeCafeFork'],
      ['bikeSwingarm', 'bikeCafeSwingarm'],
    ] as const;

    for (const [rookieId, proId] of pairs) {
      const rookie = ASSET_MANIFEST[rookieId];
      const pro = ASSET_MANIFEST[proId];
      expect(pro.worldSize).toEqual(rookie.worldSize);
      expect(pro.anchor).toEqual(rookie.anchor);
      expect(pro.resolution).toBe(rookie.resolution);
      expect(pro.rawSvg).toContain('#00AEEF');
      expect(pro.rawSvg).not.toMatch(/royal\s*enfield|cloud9|jetbrains|riot/i);
    }
  });
});
