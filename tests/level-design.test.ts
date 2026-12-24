import { describe, expect, it } from 'vitest';
import { COURSE_POINTS, courseHeightAt, getTrack } from '../src/sim/course';
import { NEUTRAL_INPUT } from '../src/sim/input';
import { Simulation } from '../src/sim/sim';

interface CourseBeat {
  name: string;
  startX: number;
  endX: number;
  type: 'teach' | 'build' | 'rest' | 'peak' | 'climax';
  intensity: number;
}

const COURSE_BEATS: readonly CourseBeat[] = [
  { name: 'start_launch', startX: 0, endX: 40, type: 'teach', intensity: 0.2 },
  { name: 'first_roller', startX: 40, endX: 88, type: 'build', intensity: 0.5 },
  { name: 'first_flat_breather', startX: 88, endX: 105, type: 'rest', intensity: 0.15 },
  { name: 'big_table_1', startX: 105, endX: 145, type: 'peak', intensity: 0.85 },
  { name: 'mid_flat', startX: 145, endX: 170, type: 'rest', intensity: 0.2 },
  { name: 'double_crest', startX: 170, endX: 244, type: 'peak', intensity: 0.75 },
  { name: 'valley_breather', startX: 244, endX: 270, type: 'rest', intensity: 0.2 },
  { name: 'table_2', startX: 270, endX: 312, type: 'peak', intensity: 0.8 },
  { name: 'pre_climax_rest', startX: 312, endX: 340, type: 'rest', intensity: 0.25 },
  { name: 'final_table_sprint', startX: 340, endX: 435, type: 'climax', intensity: 0.95 },
];

function checkPacingProblems(beats: readonly CourseBeat[], high = 0.7, maxHighRun = 2): string[] {
  const problems: string[] = [];
  let highRun = 0;
  for (let i = 0; i < beats.length; i += 1) {
    const beat = beats[i];
    highRun = beat.intensity >= high ? highRun + 1 : 0;
    if (highRun > maxHighRun) {
      problems.push(`${beat.name}: ${highRun} high-intensity beats in a row`);
    }
    if (beat.type === 'climax' && (i === 0 || beats[i - 1].type !== 'rest')) {
      problems.push(`${beat.name}: missing rest beat right before climax`);
    }
  }
  if (beats.length > 0 && beats[0].type !== 'teach') {
    problems.push(`${beats[0].name}: course does not open with a teach beat`);
  }
  return problems;
}

describe('level-design course pacing and traversal metrics', () => {
  it('follows a sawtooth pacing curve with a teach start and rest before climax', () => {
    expect(checkPacingProblems(COURSE_BEATS)).toEqual([]);
    // Verify course geometry spans all authored beats continuously
    const lastCourseX = COURSE_POINTS[COURSE_POINTS.length - 1].x;
    expect(lastCourseX).toBeGreaterThanOrEqual(COURSE_BEATS[COURSE_BEATS.length - 1].endX);
    expect(courseHeightAt(6)).toBe(0);
    expect(courseHeightAt(435)).toBe(0);
  });

  it('allows the real bike controller to launch and clear the opening hill headless', () => {
    const sim = new Simulation('rookie');
    let maxHeightAboveGround = 0;
    let maxSpeed = 0;

    // Run 6 seconds (720 fixed 1/120 s steps) with throttle held
    for (let i = 0; i < 720; i += 1) {
      sim.step({
        throttle: 1,
        brake: 0,
        lean: 0,
        clutch: 0,
        shiftUp: false,
        shiftDown: false,
        boost: false,
      });
      const snap = sim.getSnapshot();
      maxSpeed = Math.max(maxSpeed, snap.speed);
      maxHeightAboveGround = Math.max(maxHeightAboveGround, snap.position.y - courseHeightAt(snap.position.x));
    }

    const finalSnap = sim.getSnapshot();
    expect(finalSnap.position.x).toBeGreaterThan(45);
    expect(maxSpeed).toBeGreaterThan(10);
    expect(maxHeightAboveGround).toBeGreaterThan(0.2);
  });

  it('defines launch ramps and vertical loop ramps on APEX RIDGE with flat loop decks', () => {
    const apex = getTrack('apex-ridge');
    expect(apex.launchRamps?.length).toBeGreaterThanOrEqual(3);
    expect(apex.loops?.length).toBeGreaterThanOrEqual(2);
    for (const loop of apex.loops ?? []) {
      const baseY = courseHeightAt(loop.centerX, apex.points);
      expect(courseHeightAt(loop.centerX - loop.radius - 4, apex.points)).toBeCloseTo(baseY, 3);
      expect(courseHeightAt(loop.centerX + loop.radius + 4, apex.points)).toBeCloseTo(baseY, 3);
    }
  });

  it('launches the bike high into the air off the opening APEX RIDGE launch ramp', () => {
    const sim = new Simulation('rookie', 'apex-ridge');
    let maxClearance = 0;
    let airborneSteps = 0;

    for (let i = 0; i < 900; i += 1) {
      sim.step({ ...NEUTRAL_INPUT, throttle: 1 });
      const snap = sim.getSnapshot();
      const groundY = courseHeightAt(snap.position.x, sim.track.points);
      const clearance = snap.position.y - groundY;
      if (clearance > maxClearance) maxClearance = clearance;
      if (!snap.rearWheelGrounded && !snap.frontWheelGrounded) airborneSteps += 1;
    }

    const finalSnap = sim.getSnapshot();
    expect(maxClearance).toBeGreaterThan(3.5);
    expect(airborneSteps).toBeGreaterThan(40);
    expect(finalSnap.position.x).toBeGreaterThan(70);
  });

  it('lets the bike ride smoothly through every 360° loop ramp on APEX RIDGE and exit cleanly', () => {
    const apex = getTrack('apex-ridge');
    for (const loop of apex.loops ?? []) {
      const sim = new Simulation('rookie', 'apex-ridge');
      const baseY = courseHeightAt(loop.centerX, apex.points);
      const startX = loop.centerX - loop.radius - 14;
      const entrySpeed = Math.sqrt(5 * 10 * loop.radius) + 6;

      sim.bike.frame.setPosition({ x: startX, y: baseY + 0.56 } as never);
      sim.bike.rearWheel.setPosition({ x: startX - 0.68, y: baseY + 0.34 } as never);
      sim.bike.frontWheel.setPosition({ x: startX + 0.72, y: baseY + 0.34 } as never);
      sim.bike.frame.setLinearVelocity({ x: entrySpeed, y: 0 } as never);
      sim.bike.rearWheel.setLinearVelocity({ x: entrySpeed, y: 0 } as never);
      sim.bike.frontWheel.setLinearVelocity({ x: entrySpeed, y: 0 } as never);
      sim.bike.rearWheel.setAngularVelocity(-entrySpeed / 0.32);
      sim.bike.frontWheel.setAngularVelocity(-entrySpeed / 0.32);

      let maxY = baseY;
      let sawCrash = false;
      for (let i = 0; i < 600; i += 1) {
        sim.step({ ...NEUTRAL_INPUT, throttle: 1 });
        const snap = sim.getSnapshot();
        if (snap.position.y > maxY) maxY = snap.position.y;
        if (snap.crashed) sawCrash = true;
        if (snap.position.x > loop.centerX + loop.radius + 10) break;
      }

      const finalSnap = sim.getSnapshot();
      // Must crest the upper arch of the 360° loop, never crash, and exit cleanly to the right
      expect(maxY).toBeGreaterThan(baseY + loop.radius * 1.6);
      expect(sawCrash).toBe(false);
      expect(finalSnap.position.x).toBeGreaterThan(loop.centerX + loop.radius + 5);
    }
  });
});
