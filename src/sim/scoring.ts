import { SCORING } from '../config';
import type { TrackDefinition } from './course';
import type { RideMode } from './input';

export type ScoreGrade = 'S' | 'A' | 'B' | 'C';

export interface ScoreStats {
  readonly mode: RideMode;
  readonly maxDistanceMeters: number;
  readonly wheelieCount: number;
  readonly wheelieSeconds: number;
  readonly nosieCount?: number;
  readonly nosieSeconds?: number;
  readonly backflipCount?: number;
  readonly frontflipCount?: number;
  readonly cleanLandingCount: number;
  readonly cleanLandingComboPoints: number;
  readonly checkpointsPassed: number;
  readonly crashCount: number;
  readonly finished: boolean;
  readonly finishTimeSeconds: number;
}

export interface ScoreBreakdown {
  readonly distancePoints: number;
  readonly stuntPoints: number;
  readonly checkpointPoints: number;
  readonly completionBonus: number;
  readonly timeBonus: number;
  readonly parBonus: number;
  readonly cleanRunBonus: number;
  readonly proBonus: number;
  readonly crashPenalty: number;
  readonly totalPoints: number;
  readonly grade: ScoreGrade;
}

export function computeScoreBreakdown(stats: ScoreStats, track: TrackDefinition): ScoreBreakdown {
  const trackLength = Math.max(1, track.finishX - track.startX);
  const clampedDistance = Math.max(0, Math.min(trackLength, stats.maxDistanceMeters));
  const distancePoints = Math.round(clampedDistance * SCORING.pointsPerMeter);

  const wheeliePoints =
    stats.wheelieCount * SCORING.wheelieTriggerPoints
    + Math.round(stats.wheelieSeconds * SCORING.wheeliePointsPerSecond);
  const nosiePoints =
    (stats.nosieCount ?? 0) * SCORING.nosieTriggerPoints
    + Math.round((stats.nosieSeconds ?? 0) * SCORING.nosiePointsPerSecond);
  const flipPoints =
    (stats.backflipCount ?? 0) * SCORING.backflipPoints
    + (stats.frontflipCount ?? 0) * SCORING.frontflipPoints;
  const cleanLandingPoints =
    stats.cleanLandingCount * SCORING.cleanLandingPoints + stats.cleanLandingComboPoints;
  const stuntPoints = wheeliePoints + nosiePoints + flipPoints + cleanLandingPoints;

  const checkpointPoints = stats.checkpointsPassed * SCORING.checkpointPoints;
  const completionBonus = stats.finished ? SCORING.completionBonus : 0;

  const secondsLeft = stats.finished
    ? Math.max(0, track.maxRunSeconds - stats.finishTimeSeconds)
    : 0;
  const timeBonus = Math.round(secondsLeft * SCORING.timeBonusPerSecondLeft);
  const parBonus = stats.finished && stats.finishTimeSeconds <= track.parTimeSeconds
    ? SCORING.parBeatBonus
    : 0;
  const cleanRunBonus = stats.finished && stats.crashCount === 0
    ? SCORING.cleanRunBonus
    : 0;

  const baseSubtotal =
    distancePoints
    + stuntPoints
    + checkpointPoints
    + completionBonus
    + timeBonus
    + parBonus
    + cleanRunBonus;

  const proBonus = stats.mode === 'pro'
    ? Math.round((stuntPoints + timeBonus + parBonus) * SCORING.proBonusMultiplier)
    : 0;

  const crashPenalty = stats.crashCount * SCORING.crashPenalty;
  const totalPoints = Math.max(0, baseSubtotal + proBonus - crashPenalty);
  const grade = computeGrade(totalPoints, stats.finished, stats.finishTimeSeconds, track.parTimeSeconds);

  return {
    distancePoints,
    stuntPoints,
    checkpointPoints,
    completionBonus,
    timeBonus,
    parBonus,
    cleanRunBonus,
    proBonus,
    crashPenalty,
    totalPoints,
    grade,
  };
}

function computeGrade(
  totalPoints: number,
  finished: boolean,
  finishTimeSeconds: number,
  parTimeSeconds: number,
): ScoreGrade {
  if (!finished) return 'C';
  if (totalPoints >= 4000 || finishTimeSeconds <= parTimeSeconds * 0.95) return 'S';
  if (totalPoints >= 3000 || finishTimeSeconds <= parTimeSeconds * 1.15) return 'A';
  if (totalPoints >= 2000) return 'B';
  return 'C';
}
