import { describe, expect, it } from 'vitest';
import {
  ANIMATED_ASSET_IDS,
  ANIMATED_ASSET_MANIFEST,
  ASSET_IDS,
  ASSET_MANIFEST,
  DETAILED_SPONSORS,
  getDetailedBannersForTrack,
  SPONSORS,
  svgToDataUrl,
} from '../src/assets/manifest';
import { TRACKS } from '../src/sim/course';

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

  it('ships a dedicated cafe-racer asset set for Pro mode with matching world dimensions and neon-red Manual accents', () => {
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
      expect(pro.rawSvg).toContain('#FF1F45'); // Manual wears neon red, Auto stays blue
      expect(pro.rawSvg).not.toMatch(/royal\s*enfield|cloud9|jetbrains|riot/i);
    }
  });

  it('ships a detailed sponsors config with valid photo banners and places them on all maps', () => {
    expect(DETAILED_SPONSORS.title.length).toBeGreaterThan(0);
    expect(DETAILED_SPONSORS.banners.length).toBeGreaterThanOrEqual(3);
    const forbidden = /cloud9|jetbrains|riot/i;

    let photoBannerCount = 0;
    for (const banner of DETAILED_SPONSORS.banners) {
      expect(banner.id.length).toBeGreaterThan(0);
      expect(banner.name.length).toBeGreaterThan(0);
      expect(banner.tagline.length).toBeGreaterThan(0);
      expect(banner.accent).toMatch(/^#[0-9A-Fa-f]{6}$/);
      expect(banner.background).toMatch(/^#[0-9A-Fa-f]{6}$/);
      expect(banner.widthMeters).toBeGreaterThan(0);
      expect(banner.heightMeters).toBeGreaterThan(0);
      expect(banner.elevationMeters).toBeGreaterThan(0);
      expect(banner.name).not.toMatch(forbidden);
      expect(banner.tagline).not.toMatch(forbidden);

      if (banner.image) {
        photoBannerCount += 1;
        expect(banner.image).toMatch(/^\/sponsors\/.+\.(png|jpe?g)$/i);
      }
    }
    expect(photoBannerCount).toBeGreaterThanOrEqual(3);

    for (const track of TRACKS) {
      expect(track.bannerPositions.length).toBeGreaterThanOrEqual(4);
      expect(getDetailedBannersForTrack(track.id).length).toBeGreaterThanOrEqual(3);
      for (const x of track.bannerPositions) {
        expect(x).toBeGreaterThan(track.startX);
        expect(x).toBeLessThan(track.finishX);
      }
    }
  });
});
