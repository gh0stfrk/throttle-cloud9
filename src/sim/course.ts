export interface CoursePoint {
  readonly x: number;
  readonly y: number;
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
  },
  {
    id: 'apex-ridge',
    name: 'APEX RIDGE',
    subtitle: 'Technical climbs & downhill sprint',
    difficulty: 'PRO',
    startX: 6,
    finishX: 580,
    runoffEndX: 670,
    parTimeSeconds: 42,
    maxRunSeconds: 60,
    points: [
      { x: -20, y: 0 },
      { x: 0, y: 0 },
      { x: 26, y: 0 },
      { x: 42, y: 3 },
      { x: 58, y: 1 },
      { x: 74, y: 4.5 },
      { x: 92, y: 0 },
      { x: 114, y: 0 },
      { x: 136, y: 7 },
      { x: 156, y: 12 },
      { x: 174, y: 12 },
      { x: 194, y: 7 },
      { x: 214, y: 7 },
      { x: 230, y: 11.5 },
      { x: 248, y: 6.5 },
      { x: 266, y: 11 },
      { x: 288, y: 4 },
      { x: 316, y: 4 },
      { x: 336, y: 10 },
      { x: 356, y: 15 },
      { x: 374, y: 15 },
      { x: 402, y: 6 },
      { x: 428, y: 6 },
      { x: 446, y: 10 },
      { x: 468, y: 2 },
      { x: 492, y: 5 },
      { x: 516, y: 0 },
      { x: 580, y: 0 },
      { x: 675, y: 0 },
    ],
    checkpoints: [108, 206, 308, 418, 530],
    rampChevrons: [34, 124, 222, 326, 438],
    sponsorPositions: [18, 104, 204, 302, 414, 548],
  },
];

export const DEFAULT_TRACK_ID: TrackId = 'neon-sprint';

export const COURSE_POINTS: readonly CoursePoint[] = TRACKS[0].points;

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