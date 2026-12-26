import { GHOST } from '../config';
import type { TrackId } from './course';
import type { RideMode } from './input';

/**
 * Ghost rider: the best finished run per track and mode, recorded as bike poses on the
 * ride clock (seconds since green) and replayed as a see-through bike. Poses rather than
 * inputs, so an old ghost still rides the same line after physics tuning changes.
 * Pure: no drawing or browser code. Storage lives in src/platform/ghost-store.ts.
 */

export interface GhostPose {
  x: number;
  y: number;
  angle: number;
  rearX: number;
  rearY: number;
  frontX: number;
  frontY: number;
}

/** Numbers stored per sample, in GhostPose order. */
const FIELDS = 7;

export interface GhostRun {
  /** 2: ghosts are chosen by score. Version 1 (chosen by time) saves are dropped. */
  readonly version: 2;
  readonly trackId: TrackId;
  readonly mode: RideMode;
  /** Final score of the run: what a new run must beat to become the ghost. */
  readonly score: number;
  /** Official finish time (includes any false-start penalty); only breaks score ties. */
  readonly finishTimeSeconds: number;
  readonly sampleHz: number;
  /** Flat [x, y, angle, rearX, rearY, frontX, frontY, ...] per sample, rounded to save space. */
  readonly samples: readonly number[];
}

export class GhostRecorder {
  private samples: number[] = [];
  private nextSampleTime = 0;

  reset(): void {
    this.samples = [];
    this.nextSampleTime = 0;
  }

  get sampleCount(): number {
    return this.samples.length / FIELDS;
  }

  /** Call every physics step after green with the ride clock and the bike pose. */
  record(rideTimeSeconds: number, pose: GhostPose): void {
    const interval = 1 / GHOST.sampleHz;
    // Fill any gap so sample i always means i / sampleHz seconds.
    while (rideTimeSeconds + 1e-9 >= this.nextSampleTime) {
      this.samples.push(
        round(pose.x, 100), round(pose.y, 100), round(pose.angle, 1000),
        round(pose.rearX, 100), round(pose.rearY, 100),
        round(pose.frontX, 100), round(pose.frontY, 100),
      );
      this.nextSampleTime += interval;
    }
  }

  finish(trackId: TrackId, mode: RideMode, finishTimeSeconds: number, score: number): GhostRun | null {
    if (this.samples.length < FIELDS * 2) return null;
    return {
      version: 2,
      trackId,
      mode,
      score: Math.round(score),
      finishTimeSeconds: round(finishTimeSeconds, 1000),
      sampleHz: GHOST.sampleHz,
      samples: this.samples.slice(),
    };
  }
}

/**
 * Ghost pose at a ride time, smoothly interpolated between samples. Before the first
 * sample it waits on the line; after the last it stays at the finish.
 */
export function sampleGhost(run: GhostRun, rideTimeSeconds: number): GhostPose {
  const count = Math.floor(run.samples.length / FIELDS);
  const t = Math.max(0, rideTimeSeconds) * run.sampleHz;
  const i = Math.min(count - 1, Math.floor(t));
  const j = Math.min(count - 1, i + 1);
  const f = j === i ? 0 : t - i;
  const at = (k: number, field: number): number => run.samples[k * FIELDS + field];
  const mix = (field: number): number => at(i, field) + (at(j, field) - at(i, field)) * f;
  const a0 = at(i, 2);
  // Interpolate angles the short way round (flips cross +/- pi).
  const angle = a0 + wrapAngle(at(j, 2) - a0) * f;
  return { x: mix(0), y: mix(1), angle, rearX: mix(3), rearY: mix(4), frontX: mix(5), frontY: mix(6) };
}

/**
 * A finished run replaces the stored ghost only with a higher score (or there is none).
 * The score already rewards a fast time, so the ghost is the top-scoring run, which is
 * what the leaderboard ranks; the time only breaks an exact score tie.
 */
export function isBetterGhost(candidate: GhostRun, existing: GhostRun | null): boolean {
  if (!existing) return true;
  if (candidate.score !== existing.score) return candidate.score > existing.score;
  return candidate.finishTimeSeconds < existing.finishTimeSeconds;
}

export function encodeGhost(run: GhostRun): string {
  return JSON.stringify(run);
}

/** Parses stored text; returns null for anything missing, old, broken or for another board. */
export function decodeGhost(text: string | null, trackId: TrackId, mode: RideMode): GhostRun | null {
  if (!text) return null;
  try {
    const data = JSON.parse(text) as Partial<GhostRun>;
    if (
      data.version !== 2
      || data.trackId !== trackId
      || data.mode !== mode
      || typeof data.score !== 'number'
      || !Number.isFinite(data.score)
      || typeof data.finishTimeSeconds !== 'number'
      || !Number.isFinite(data.finishTimeSeconds)
      || typeof data.sampleHz !== 'number'
      || data.sampleHz <= 0
      || !Array.isArray(data.samples)
      || data.samples.length < FIELDS * 2
      || data.samples.length % FIELDS !== 0
      || !data.samples.every((n) => typeof n === 'number' && Number.isFinite(n))
    ) {
      return null;
    }
    return data as GhostRun;
  } catch {
    return null;
  }
}

function round(value: number, scale: number): number {
  return Math.round(value * scale) / scale;
}

function wrapAngle(angle: number): number {
  let a = angle;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}
