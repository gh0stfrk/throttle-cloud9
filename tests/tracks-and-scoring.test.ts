import { describe, expect, it } from 'vitest';
import { LeaderboardStore, sanitizeTag, type StorageLike } from '../src/platform/leaderboard';
import { courseHeightAt, getNextTrackId, getTrack, TRACKS } from '../src/sim/course';
import { NEUTRAL_INPUT, type InputState } from '../src/sim/input';
import { computeScoreBreakdown } from '../src/sim/scoring';
import { Simulation } from '../src/sim/sim';

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => { map.set(key, value); },
    removeItem: (key) => { map.delete(key); },
  };
}

describe('multi-track courses & finish-line runoff', () => {
  it('defines 3 distinct tracks with monotonic points and runoff beyond finish', () => {
    expect(TRACKS.length).toBe(3);
    for (const track of TRACKS) {
      expect(track.finishX).toBeGreaterThan(track.startX + 300);
      expect(track.runoffEndX).toBeGreaterThan(track.finishX + 50);
      const lastPoint = track.points[track.points.length - 1];
      expect(lastPoint.x).toBeGreaterThanOrEqual(track.runoffEndX);
      expect(courseHeightAt(track.startX, track.points)).toBe(0);
      expect(courseHeightAt(track.finishX, track.points)).toBe(0);

      for (let i = 1; i < track.points.length; i += 1) {
        expect(track.points[i].x).toBeGreaterThan(track.points[i - 1].x);
      }
    }
    expect(getNextTrackId('neon-sprint')).toBe('skyline-jump');
    expect(getNextTrackId('skyline-jump')).toBe('apex-ridge');
    expect(getNextTrackId('apex-ridge')).toBe('neon-sprint');
  });

  it('transitions to finished at the finish line and brakes to a halt inside runoff instead of flying into infinity', () => {
    const sim = new Simulation('rookie', 'neon-sprint');
    const track = sim.track;
    // Place the bike just before the finish line moving fast toward it
    sim.bike.frame.setPosition({ x: track.finishX - 2, y: 1.0 } as never);
    sim.bike.rearWheel.setPosition({ x: track.finishX - 2.68, y: 0.78 } as never);
    sim.bike.frontWheel.setPosition({ x: track.finishX - 1.28, y: 0.78 } as never);
    sim.bike.frame.setLinearVelocity({ x: 24, y: 0 } as never);
    sim.bike.rearWheel.setLinearVelocity({ x: 24, y: 0 } as never);
    sim.bike.frontWheel.setLinearVelocity({ x: 24, y: 0 } as never);

    const fullThrottle: InputState = { ...NEUTRAL_INPUT, throttle: 1 };
    let sawFinishEvent = false;
    for (let i = 0; i < 600; i += 1) {
      sim.step(fullThrottle);
      if (sim.events.includes('finish')) sawFinishEvent = true;
    }

    const snap = sim.getSnapshot();
    expect(sawFinishEvent).toBe(true);
    expect(snap.runStatus).toBe('finished');
    expect(snap.scoreBreakdown.completionBonus).toBeGreaterThan(0);
    // Bike must remain safely inside the runoff barrier and slow down cleanly
    expect(snap.position.x).toBeLessThanOrEqual(track.runoffEndX + 1);
    expect(snap.position.y).toBeGreaterThan(-2);
    expect(snap.speed).toBeLessThan(3);
  });

  it('switches tracks cleanly via setTrack and resets run state', () => {
    const sim = new Simulation('rookie', 'neon-sprint');
    sim.setTrack('skyline-jump');
    expect(sim.track.id).toBe('skyline-jump');
    expect(sim.getSnapshot().trackId).toBe('skyline-jump');
    expect(sim.getSnapshot().runStatus).toBe('racing');
    expect(sim.getSnapshot().score).toBe(0);
  });
});

describe('points & scoring system', () => {
  it('rewards distance, stunts, checkpoints, speed, zero crashes, and Pro mode', () => {
    const track = getTrack('neon-sprint');
    const rookie = computeScoreBreakdown(
      {
        mode: 'rookie',
        maxDistanceMeters: 429,
        wheelieCount: 2,
        wheelieSeconds: 2.5,
        cleanLandingCount: 3,
        cleanLandingComboPoints: 225,
        checkpointsPassed: 4,
        crashCount: 0,
        finished: true,
        finishTimeSeconds: 29.5,
      },
      track,
    );
    const pro = computeScoreBreakdown(
      {
        mode: 'pro',
        maxDistanceMeters: 429,
        wheelieCount: 2,
        wheelieSeconds: 2.5,
        cleanLandingCount: 3,
        cleanLandingComboPoints: 225,
        checkpointsPassed: 4,
        crashCount: 0,
        finished: true,
        finishTimeSeconds: 29.5,
      },
      track,
    );

    expect(rookie.completionBonus).toBe(1000);
    expect(rookie.parBonus).toBe(500);
    expect(rookie.cleanRunBonus).toBe(500);
    expect(rookie.proBonus).toBe(0);
    expect(pro.proBonus).toBeGreaterThan(0);
    expect(pro.totalPoints).toBeGreaterThan(rookie.totalPoints);
    expect(pro.grade).toBe('S');
  });

  it('applies crash penalties without dropping below zero', () => {
    const track = getTrack('neon-sprint');
    const breakdown = computeScoreBreakdown(
      {
        mode: 'rookie',
        maxDistanceMeters: 10,
        wheelieCount: 0,
        wheelieSeconds: 0,
        cleanLandingCount: 0,
        cleanLandingComboPoints: 0,
        checkpointsPassed: 0,
        crashCount: 5,
        finished: false,
        finishTimeSeconds: 60,
      },
      track,
    );
    expect(breakdown.crashPenalty).toBe(500);
    expect(breakdown.totalPoints).toBe(0);
    expect(breakdown.grade).toBe('C');
  });
});

describe('offline leaderboard store', () => {
  it('seeds booth rivals, ranks new high scores at #1, and caps at Top 10', () => {
    const storage = createMemoryStorage();
    const store = new LeaderboardStore(storage);

    const initial = store.getEntries('neon-sprint', 'rookie');
    expect(initial.length).toBeGreaterThan(0);

    const res = store.addEntry({
      tag: 's1!',
      trackId: 'neon-sprint',
      mode: 'rookie',
      score: 9999,
      timeSeconds: 21.5,
      finished: true,
      grade: 'S',
    });

    expect(res.rank).toBe(1);
    expect(res.isNewRecord).toBe(true);
    expect(res.entry.tag).toBe(sanitizeTag('s1!'));
    expect(store.getBestEntry('neon-sprint', 'rookie')?.score).toBe(9999);

    // Add 12 more entries and verify Top 10 cap
    for (let i = 0; i < 12; i += 1) {
      store.addEntry({
        tag: `P${i}`,
        trackId: 'neon-sprint',
        mode: 'rookie',
        score: 1000 + i * 50,
        timeSeconds: 40 - i,
        finished: true,
        grade: 'B',
      });
    }
    expect(store.getEntries('neon-sprint', 'rookie').length).toBe(10);

    // Reload from same storage and verify persistence
    const reloaded = new LeaderboardStore(storage);
    expect(reloaded.getBestEntry('neon-sprint', 'rookie')?.score).toBe(9999);
  });
});
