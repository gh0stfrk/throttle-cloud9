import bikeBodySvg from './svg/bike-body.svg?raw';
import bikeForkSvg from './svg/bike-fork.svg?raw';
import bikeRiderSvg from './svg/bike-rider.svg?raw';
import bikeSwingarmSvg from './svg/bike-swingarm.svg?raw';
import bikeWheelSvg from './svg/bike-wheel.svg?raw';
import doodleTileSvg from './svg/doodle-tile.svg?raw';
import exhaustFlameSvg from './svg/exhaust-flame.svg?raw';
import starSparkleSvg from './svg/star-sparkle.svg?raw';
import sponsorsData from './sponsors.json';

export type AssetId =
  | 'bikeBody'
  | 'bikeRider'
  | 'bikeWheel'
  | 'bikeFork'
  | 'bikeSwingarm'
  | 'doodleTile'
  | 'starSparkle'
  | 'exhaustFlame';

export interface AssetDefinition {
  readonly id: AssetId;
  readonly rawSvg: string;
  readonly resolution: number;
  readonly anchor: { readonly x: number; readonly y: number };
  /** Size in simulation meters when placed in worldLayer. */
  readonly worldSize: { readonly width: number; readonly height: number };
}

export interface SponsorEntry {
  readonly id: string;
  readonly name: string;
  readonly tagline: string;
  readonly accent: string;
}

export const SPONSORS: readonly SponsorEntry[] = sponsorsData;

export const ASSET_MANIFEST: Record<AssetId, AssetDefinition> = {
  bikeBody: {
    id: 'bikeBody',
    rawSvg: bikeBodySvg,
    resolution: 3,
    anchor: { x: 0.5, y: 0.62 },
    worldSize: { width: 1.88, height: 0.94 },
  },
  bikeRider: {
    id: 'bikeRider',
    rawSvg: bikeRiderSvg,
    resolution: 3,
    anchor: { x: 0.52, y: 0.62 },
    worldSize: { width: 1.05, height: 1.16 },
  },
  bikeWheel: {
    id: 'bikeWheel',
    rawSvg: bikeWheelSvg,
    resolution: 3,
    anchor: { x: 0.5, y: 0.5 },
    worldSize: { width: 0.64, height: 0.64 },
  },
  bikeFork: {
    id: 'bikeFork',
    rawSvg: bikeForkSvg,
    resolution: 3,
    anchor: { x: 0.5, y: 0.08 },
    worldSize: { width: 0.14, height: 0.48 },
  },
  bikeSwingarm: {
    id: 'bikeSwingarm',
    rawSvg: bikeSwingarmSvg,
    resolution: 3,
    anchor: { x: 0.88, y: 0.5 },
    worldSize: { width: 0.58, height: 0.17 },
  },
  doodleTile: {
    id: 'doodleTile',
    rawSvg: doodleTileSvg,
    resolution: 2,
    anchor: { x: 0, y: 0 },
    worldSize: { width: 0.8, height: 0.8 },
  },
  starSparkle: {
    id: 'starSparkle',
    rawSvg: starSparkleSvg,
    resolution: 2,
    anchor: { x: 0.5, y: 0.5 },
    worldSize: { width: 0.5, height: 0.5 },
  },
  exhaustFlame: {
    id: 'exhaustFlame',
    rawSvg: exhaustFlameSvg,
    resolution: 2,
    anchor: { x: 0.96, y: 0.5 },
    worldSize: { width: 0.72, height: 0.28 },
  },
};

export const ASSET_IDS = Object.keys(ASSET_MANIFEST) as AssetId[];

export function svgToDataUrl(rawSvg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(rawSvg.trim())}`;
}
