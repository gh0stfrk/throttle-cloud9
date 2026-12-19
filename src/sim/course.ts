export interface CoursePoint {
  x: number;
  y: number;
}

export const COURSE_POINTS: readonly CoursePoint[] = [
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
];

export function courseHeightAt(x: number): number {
  const index = segmentIndexAt(x);
  const start = COURSE_POINTS[index];
  const end = COURSE_POINTS[index + 1];
  const progress = (x - start.x) / (end.x - start.x);
  return start.y + (end.y - start.y) * progress;
}

export function courseSlopeAt(x: number): number {
  const index = segmentIndexAt(x);
  const start = COURSE_POINTS[index];
  const end = COURSE_POINTS[index + 1];
  return Math.atan2(end.y - start.y, end.x - start.x);
}

function segmentIndexAt(x: number): number {
  if (x <= COURSE_POINTS[0].x) return 0;
  for (let index = 0; index < COURSE_POINTS.length - 1; index += 1) {
    if (x <= COURSE_POINTS[index + 1].x) return index;
  }
  return COURSE_POINTS.length - 2;
}