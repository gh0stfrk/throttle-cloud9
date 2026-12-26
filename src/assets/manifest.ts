import bikeBodySvg from './svg/bike-body.svg?raw';
import bikeCafeBodySvg from './svg/bike-cafe-body.svg?raw';
import bikeCafeForkSvg from './svg/bike-cafe-fork.svg?raw';
import bikeCafeSwingarmSvg from './svg/bike-cafe-swingarm.svg?raw';
import bikeCafeWheelSvg from './svg/bike-cafe-wheel.svg?raw';
import bikeForkSvg from './svg/bike-fork.svg?raw';
import bikeRiderSvg from './svg/bike-rider.svg?raw';
import bikeSwingarmSvg from './svg/bike-swingarm.svg?raw';
import bikeWheelSvg from './svg/bike-wheel.svg?raw';
import brandLogoSvg from './svg/brand-logo.svg?raw';
import doodleTileSvg from './svg/doodle-tile.svg?raw';
import exhaustFlameSvg from './svg/exhaust-flame.svg?raw';
import exhaustFlame2Svg from './svg/exhaust-flame-2.svg?raw';
import exhaustFlame3Svg from './svg/exhaust-flame-3.svg?raw';
import rampChevron1Svg from './svg/ramp-chevron-1.svg?raw';
import rampChevron2Svg from './svg/ramp-chevron-2.svg?raw';
import starSparkleSvg from './svg/star-sparkle.svg?raw';
import sponsorsData from './sponsors.json';
import detailedSponsorsData from './sponsors-detailed.json';
import type { TrackId } from '../sim/course';
import { BOOST_FLAME_STYLE, MANUAL_STYLE } from '../config';
import { recolorSvg } from './recolor';

/** Manual mode's neon-red version of a shared blue drawing. */
const manualRed = (raw: string): string => recolorSvg(raw, MANUAL_STYLE.svgRecolor);
/** Neon-red exhaust flame: accents plus the amber body. */
const manualFlame = (raw: string): string =>
  recolorSvg(raw, { ...MANUAL_STYLE.svgRecolor, ...MANUAL_STYLE.flameRecolor });
/** Boost flame (both modes): blue outer flame with a neon-red body. */
const boostFlame = (raw: string): string => recolorSvg(raw, BOOST_FLAME_STYLE.flameRecolor);

export type AssetId =
  | 'bikeBody'
  | 'bikeCafeBody'
  | 'bikeRider'
  | 'bikeRiderManual'
  | 'bikeWheel'
  | 'bikeCafeWheel'
  | 'bikeFork'
  | 'bikeCafeFork'
  | 'bikeSwingarm'
  | 'bikeCafeSwingarm'
  | 'doodleTile'
  | 'starSparkle'
  | 'exhaustFlame'
  | 'exhaustFlame2'
  | 'exhaustFlame3'
  | 'exhaustFlameManual'
  | 'exhaustFlameManual2'
  | 'exhaustFlameManual3'
  | 'exhaustFlameBoost'
  | 'exhaustFlameBoost2'
  | 'exhaustFlameBoost3'
  | 'rampChevron1'
  | 'rampChevron2'
  | 'brandLogo';

export type AnimatedAssetId = 'exhaustFlameAnim' | 'exhaustFlameManualAnim' | 'exhaustFlameBoostAnim' | 'rampChevronAnim';

export interface AnimatedAssetDefinition {
  readonly id: AnimatedAssetId;
  readonly frames: readonly AssetId[];
  readonly fps: number;
  readonly anchor: { readonly x: number; readonly y: number };
  readonly worldSize: { readonly width: number; readonly height: number };
}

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

export interface DetailedSponsorBanner {
  readonly id: string;
  readonly name: string;
  readonly tagline: string;
  readonly tier: 'headline' | 'partner';
  readonly accent: string;
  readonly background: string;
  /** Optional relative path to a .jpg/.png banner photo in public/ (e.g. "/sponsors/my-banner.png"). */
  readonly image: string | null;
  readonly widthMeters: number;
  readonly heightMeters: number;
  readonly elevationMeters: number;
  readonly tracks: 'all' | readonly TrackId[];
}

export interface DetailedSponsorsConfig {
  readonly title: string;
  readonly subtitle: string;
  readonly banners: readonly DetailedSponsorBanner[];
}

export const SPONSORS: readonly SponsorEntry[] = sponsorsData;

export const DETAILED_SPONSORS: DetailedSponsorsConfig = detailedSponsorsData as DetailedSponsorsConfig;

export function getDetailedBannersForTrack(trackId: TrackId): DetailedSponsorBanner[] {
  return DETAILED_SPONSORS.banners.filter(
    (banner) => banner.tracks === 'all' || banner.tracks.includes(trackId),
  );
}

export const ASSET_MANIFEST: Record<AssetId, AssetDefinition> = {
  bikeBody: {
    id: 'bikeBody',
    rawSvg: bikeBodySvg,
    resolution: 3,
    anchor: { x: 0.5, y: 0.62 },
    worldSize: { width: 1.88, height: 0.94 },
  },
  bikeCafeBody: {
    id: 'bikeCafeBody',
    rawSvg: manualRed(bikeCafeBodySvg),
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
  bikeRiderManual: {
    id: 'bikeRiderManual',
    rawSvg: manualRed(bikeRiderSvg),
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
  bikeCafeWheel: {
    id: 'bikeCafeWheel',
    rawSvg: manualRed(bikeCafeWheelSvg),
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
  bikeCafeFork: {
    id: 'bikeCafeFork',
    rawSvg: manualRed(bikeCafeForkSvg),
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
  bikeCafeSwingarm: {
    id: 'bikeCafeSwingarm',
    rawSvg: manualRed(bikeCafeSwingarmSvg),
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
  exhaustFlameManual: {
    id: 'exhaustFlameManual',
    rawSvg: manualFlame(exhaustFlameSvg),
    resolution: 2,
    anchor: { x: 0.96, y: 0.5 },
    worldSize: { width: 0.72, height: 0.28 },
  },
  exhaustFlameBoost: {
    id: 'exhaustFlameBoost',
    rawSvg: boostFlame(exhaustFlameSvg),
    resolution: 2,
    anchor: { x: 0.96, y: 0.5 },
    worldSize: { width: 0.72, height: 0.28 },
  },
  exhaustFlameBoost2: {
    id: 'exhaustFlameBoost2',
    rawSvg: boostFlame(exhaustFlame2Svg),
    resolution: 2,
    anchor: { x: 0.96, y: 0.5 },
    worldSize: { width: 0.72, height: 0.28 },
  },
  exhaustFlameBoost3: {
    id: 'exhaustFlameBoost3',
    rawSvg: boostFlame(exhaustFlame3Svg),
    resolution: 2,
    anchor: { x: 0.96, y: 0.5 },
    worldSize: { width: 0.72, height: 0.28 },
  },
  exhaustFlame2: {
    id: 'exhaustFlame2',
    rawSvg: exhaustFlame2Svg,
    resolution: 2,
    anchor: { x: 0.96, y: 0.5 },
    worldSize: { width: 0.72, height: 0.28 },
  },
  exhaustFlameManual2: {
    id: 'exhaustFlameManual2',
    rawSvg: manualFlame(exhaustFlame2Svg),
    resolution: 2,
    anchor: { x: 0.96, y: 0.5 },
    worldSize: { width: 0.72, height: 0.28 },
  },
  exhaustFlame3: {
    id: 'exhaustFlame3',
    rawSvg: exhaustFlame3Svg,
    resolution: 2,
    anchor: { x: 0.96, y: 0.5 },
    worldSize: { width: 0.72, height: 0.28 },
  },
  exhaustFlameManual3: {
    id: 'exhaustFlameManual3',
    rawSvg: manualFlame(exhaustFlame3Svg),
    resolution: 2,
    anchor: { x: 0.96, y: 0.5 },
    worldSize: { width: 0.72, height: 0.28 },
  },
  rampChevron1: {
    id: 'rampChevron1',
    rawSvg: rampChevron1Svg,
    resolution: 2,
    anchor: { x: 0.5, y: 0.5 },
    worldSize: { width: 1.5, height: 0.75 },
  },
  rampChevron2: {
    id: 'rampChevron2',
    rawSvg: rampChevron2Svg,
    resolution: 2,
    anchor: { x: 0.5, y: 0.5 },
    worldSize: { width: 1.5, height: 0.75 },
  },
  brandLogo: {
    id: 'brandLogo',
    rawSvg: brandLogoSvg,
    resolution: 3,
    anchor: { x: 0.5, y: 0 },
    worldSize: { width: 5, height: 1 },
  },
};

export const ANIMATED_ASSET_MANIFEST: Record<AnimatedAssetId, AnimatedAssetDefinition> = {
  exhaustFlameAnim: {
    id: 'exhaustFlameAnim',
    frames: ['exhaustFlame', 'exhaustFlame2', 'exhaustFlame3'],
    fps: 18,
    anchor: { x: 0.96, y: 0.5 },
    worldSize: { width: 0.76, height: 0.3 },
  },
  exhaustFlameManualAnim: {
    id: 'exhaustFlameManualAnim',
    frames: ['exhaustFlameManual', 'exhaustFlameManual2', 'exhaustFlameManual3'],
    fps: 18,
    anchor: { x: 0.96, y: 0.5 },
    worldSize: { width: 0.76, height: 0.3 },
  },
  exhaustFlameBoostAnim: {
    id: 'exhaustFlameBoostAnim',
    frames: ['exhaustFlameBoost', 'exhaustFlameBoost2', 'exhaustFlameBoost3'],
    fps: 18,
    anchor: { x: 0.96, y: 0.5 },
    worldSize: { width: 0.76, height: 0.3 },
  },
  rampChevronAnim: {
    id: 'rampChevronAnim',
    frames: ['rampChevron1', 'rampChevron2'],
    fps: 5,
    anchor: { x: 0.5, y: 0.5 },
    worldSize: { width: 1.5, height: 0.75 },
  },
};

export const ASSET_IDS = Object.keys(ASSET_MANIFEST) as AssetId[];
export const ANIMATED_ASSET_IDS = Object.keys(ANIMATED_ASSET_MANIFEST) as AnimatedAssetId[];

export function svgToDataUrl(rawSvg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(rawSvg.trim())}`;
}
