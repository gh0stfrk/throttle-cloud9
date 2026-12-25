export interface CoursePoint {
  readonly x: number;
  readonly y: number;
}

export interface LoopRampDefinition {
  /** World X center of the vertical 360° loop (mounted on a flat road section). */
  readonly centerX: number;
  /** Inner riding radius in meters. */
  readonly radius: number;
  /** Number of straight edge segments around the full 360° ring. */
  readonly segments?: number;
}

export interface LaunchRampDefinition {
  /** Start X of the curved takeoff kicker. */
  readonly startX: number;
  /** Takeoff lip X where the bike launches into big air. */
  readonly lipX: number;
}

export type TrackId = 'neon-sprint' | 'skyline-jump' | 'apex-ridge';

export interface TrackDefinition {
  readonly id: TrackId;
  readonly name: string;
  readonly subtitle: string;
  readonly difficulty: 'STANDARD' | 'STUNT' | 'PRO';
  readonly startX: number;
  readonly finishX: number;
  readonly runoffEndX: number;
  readonly parTimeSeconds: number;
  readonly maxRunSeconds: number;
  readonly points: readonly CoursePoint[];
  readonly checkpoints: readonly number[];
  readonly rampChevrons: readonly number[];
  readonly sponsorPositions: readonly number[];
  readonly bannerPositions: readonly number[];
  readonly loops?: readonly LoopRampDefinition[];
  readonly launchRamps?: readonly LaunchRampDefinition[];
}

export const TRACKS: readonly TrackDefinition[] = [
  {
    id: 'neon-sprint',
    name: 'NEON SPRINT',
    subtitle: 'Balanced rollers & tabletops',
    difficulty: 'STANDARD',
    startX: 6,
    finishX: 435,
    runoffEndX: 525,
    parTimeSeconds: 32,
    maxRunSeconds: 60,
    points: [
      { x: -20, y: 0 },
      { x: 0, y: 0 },
      { x: 24, y: 0 },
      { x: 40, y: 2 },
      { x: 56, y: 5 },
      { x: 72, y: 3 },
      { x: 88, y: 0 },
      { x: 105, y: 0 },
      { x: 120, y: 8 },
      { x: 130, y: 8 },
      { x: 145, y: 0 },
      { x: 170, y: 0 },
      { x: 190, y: 4 },
      { x: 208, y: 7 },
      { x: 226, y: 3 },
      { x: 244, y: 0 },
      { x: 270, y: 0 },
      { x: 286, y: 6 },
      { x: 298, y: 6 },
      { x: 312, y: 0 },
      { x: 340, y: 0 },
      { x: 360, y: 5 },
      { x: 380, y: 5 },
      { x: 398, y: 0 },
      { x: 430, y: 0 },
      { x: 450, y: 0 },
      { x: 530, y: 0 },
    ],
    checkpoints: [100, 200, 300, 400],
    rampChevrons: [32, 110, 182, 276, 350],
    sponsorPositions: [18, 96, 162, 260, 330, 412],
    bannerPositions: [26, 152, 250, 350],
  },
  {
    id: 'skyline-jump',
    name: 'SKYLINE JUMP',
    subtitle: 'Big-air ramps & step-up combos',
    difficulty: 'STUNT',
    startX: 6,
    finishX: 520,
    runoffEndX: 610,
    parTimeSeconds: 38,
    maxRunSeconds: 60,
    points: [
      { x: -20, y: 0 },
      { x: 0, y: 0 },
      { x: 30, y: 0 },
      { x: 48, y: 3.5 },
      { x: 64, y: 3.5 },
      { x: 82, y: 0 },
      { x: 108, y: 0 },
      { x: 126, y: 9.5 },
      { x: 142, y: 9.5 },
      { x: 162, y: 1.5 },
      { x: 184, y: 1.5 },
      { x: 204, y: 6.5 },
      { x: 222, y: 11 },
      { x: 238, y: 11 },
      { x: 262, y: 2 },
      { x: 292, y: 2 },
      { x: 312, y: 9 },
      { x: 328, y: 9 },
      { x: 348, y: 0 },
      { x: 380, y: 0 },
      { x: 400, y: 8.5 },
      { x: 420, y: 12 },
      { x: 438, y: 12 },
      { x: 468, y: 0 },
      { x: 520, y: 0 },
      { x: 615, y: 0 },
    ],
    checkpoints: [100, 180, 285, 375, 480],
    rampChevrons: [38, 116, 194, 302, 390],
    sponsorPositions: [20, 96, 174, 278, 365, 495],
    bannerPositions: [28, 168, 282, 405],
  },
  {
    id: 'apex-ridge',
    name: 'APEX RIDGE',
    subtitle: 'Mega launch ramps & neon loops',
    difficulty: 'PRO',
    startX: 6,
    finishX: 590,
    runoffEndX: 680,
    parTimeSeconds: 44,
    maxRunSeconds: 60,
    points: [
      { x: -20, y: 0 },
      { x: 0, y: 0 },
      // Beat 1: Opening curved launch ramp (36-54m) & smooth landing
      { x: 36, y: 0 },
      { x: 42, y: 0.8 },
      { x: 48, y: 2.8 },
      { x: 54, y: 6.2 },
      { x: 57, y: 2.0 },
      { x: 66, y: 2.0 },
      { x: 70, y: 3.6 },
      { x: 86, y: 0 },
      // Beat 2: High-speed flat run-up & exit for Loop 1 (centerX = 132, R = 5.4)
      { x: 172, y: 0 },
      // Beat 3: Sky-high mega launch ramp (192-220m) & wide downhill landing
      { x: 192, y: 0 },
      { x: 200, y: 1.4 },
      { x: 208, y: 4.4 },
      { x: 215, y: 8.6 },
      { x: 220, y: 12.2 },
      { x: 224, y: 5.5 },
      { x: 236, y: 5.5 },
      { x: 242, y: 9.2 },
      { x: 274, y: 2.0 },
      // Beat 4: Breather & Apex step-up flyoff (304-326m)
      { x: 304, y: 2.0 },
      { x: 311, y: 3.2 },
      { x: 319, y: 6.2 },
      { x: 326, y: 10.6 },
      { x: 330, y: 5.0 },
      { x: 340, y: 5.0 },
      { x: 346, y: 8.2 },
      { x: 374, y: 3.0 },
      // Beat 5: Downhill speed feeder into Mega Loop 2 (centerX = 444, R = 6.2)
      { x: 402, y: 0 },
      { x: 486, y: 0 },
      // Beat 6: Final stadium flyoff ramp (494-516m) & finish sprint
      { x: 494, y: 0 },
      { x: 501, y: 1.2 },
      { x: 509, y: 4.0 },
      { x: 516, y: 8.2 },
      { x: 520, y: 3.2 },
      { x: 530, y: 3.2 },
      { x: 536, y: 5.4 },
      { x: 562, y: 0 },
      { x: 590, y: 0 },
      { x: 685, y: 0 },
    ],
    checkpoints: [162, 285, 386, 476, 566],
    rampChevrons: [38, 46, 112, 196, 208, 308, 318, 422, 498, 508],
    sponsorPositions: [18, 102, 178, 290, 392, 574],
    bannerPositions: [26, 174, 286, 396, 558],
    loops: [
      { centerX: 132, radius: 5.4, segments: 40 },
      { centerX: 444, radius: 6.2, segments: 44 },
    ],
    launchRamps: [
      { startX: 36, lipX: 54 },
      { startX: 192, lipX: 220 },
      { startX: 304, lipX: 326 },
      { startX: 494, lipX: 516 },
    ],
  },
];

export const DEFAULT_TRACK_ID: TrackId = 'neon-sprint';

export const COURSE_POINTS: readonly CoursePoint[] = TRACKS[0].points;

export const DEFAULT_LOOP_SEGMENTS = 40;

/**
 * Samples the counter-clockwise 360° inner riding circle of a vertical loop ramp,
 * starting and ending at the bottom tangent point (centerX, baseY).
 */
export function sampleLoopPoints(
  loop: LoopRampDefinition,
  baseY: number,
): CoursePoint[] {
  const segments = Math.max(24, loop.segments ?? DEFAULT_LOOP_SEGMENTS);
  const centerY = baseY + loop.radius;
  const pts: CoursePoint[] = [];
  for (let i = 0; i <= segments; i += 1) {
    const phi = (i / segments) * Math.PI * 2;
    pts.push({
      x: loop.centerX + Math.sin(phi) * loop.radius,
      y: centerY - Math.cos(phi) * loop.radius,
    });
  }
  return pts;
}

export function getTrack(id: TrackId): TrackDefinition {
  return TRACKS.find((track) => track.id === id) ?? TRACKS[0];
}

export function getNextTrackId(current: TrackId): TrackId {
  const index = TRACKS.findIndex((track) => track.id === current);
  if (index < 0) return TRACKS[0].id;
  return TRACKS[(index + 1) % TRACKS.length].id;
}

export function courseHeightAt(x: number, points: readonly CoursePoint[] = COURSE_POINTS): number {
  const index = segmentIndexAt(x, points);
  const start = points[index];
  const end = points[index + 1];
  const progress = (x - start.x) / (end.x - start.x);
  return start.y + (end.y - start.y) * progress;
}

export function courseSlopeAt(x: number, points: readonly CoursePoint[] = COURSE_POINTS): number {
  const index = segmentIndexAt(x, points);
  const start = points[index];
  const end = points[index + 1];
  return Math.atan2(end.y - start.y, end.x - start.x);
}

function segmentIndexAt(x: number, points: readonly CoursePoint[]): number {
  if (x <= points[0].x) return 0;
  for (let index = 0; index < points.length - 1; index += 1) {
    if (x <= points[index + 1].x) return index;
  }
  return points.length - 2;
}