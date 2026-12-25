import { describe, expect, it } from 'vitest';
import {
  LeaderboardStore,
  MAX_PLAYER_NAME_LENGTH,
  normalizeTagInput,
  sanitizeTag,
  type StorageLike,
} from '../src/platform/leaderboard';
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

  it('awards stunt points for wheelies, nosies, backflips, and frontflips', () => {
    const track = getTrack('neon-sprint');
    const breakdown = computeScoreBreakdown(
      {
        mode: 'rookie',
        maxDistanceMeters: 0,
        wheelieCount: 1,
        wheelieSeconds: 1.0,
        nosieCount: 1,
        nosieSeconds: 1.0,
        backflipCount: 2,
        frontflipCount: 1,
        cleanLandingCount: 0,
        cleanLandingComboPoints: 0,
        checkpointsPassed: 0,
        crashCount: 0,
        finished: false,
        finishTimeSeconds: 10,
      },
      track,
    );
    // 150 + 80 (wheelie) + 175 + 90 (nosie) + 2*400 (backflips) + 450 (frontflip) = 1745
    expect(breakdown.stuntPoints).toBe(1745);
    expect(breakdown.totalPoints).toBe(1745);
  });

  it('detects backflips and frontflips in Simulation and awards stunt points', () => {
    // Backflip (+angular velocity)
    const backSim = new Simulation('rookie', 'neon-sprint');
    // Settle on the road first: the spawn drop itself never counts as a stunt.
    for (let i = 0; i < 120; i += 1) backSim.step(NEUTRAL_INPUT);
    backSim.bike.frame.setPosition({ x: 10, y: 18 } as never);
    backSim.bike.rearWheel.setPosition({ x: 9.32, y: 17.78 } as never);
    backSim.bike.frontWheel.setPosition({ x: 10.72, y: 17.78 } as never);
    backSim.bike.frame.setLinearVelocity({ x: 6, y: 4 } as never);
    backSim.bike.frame.setAngularVelocity(8.5);
    let sawBackflip = false;
    for (let i = 0; i < 140; i += 1) {
      backSim.step({ ...NEUTRAL_INPUT, lean: 1 });
      if (backSim.events.includes('backflip')) sawBackflip = true;
    }
    expect(sawBackflip).toBe(true);
    expect(backSim.getSnapshot().backflips).toBeGreaterThanOrEqual(1);
    expect(backSim.getSnapshot().scoreBreakdown.stuntPoints).toBeGreaterThanOrEqual(400);

    // Frontflip (-angular velocity)
    const frontSim = new Simulation('rookie', 'neon-sprint');
    // Settle on the road first: the spawn drop itself never counts as a stunt.
    for (let i = 0; i < 120; i += 1) frontSim.step(NEUTRAL_INPUT);
    frontSim.bike.frame.setPosition({ x: 10, y: 18 } as never);
    frontSim.bike.rearWheel.setPosition({ x: 9.32, y: 17.78 } as never);
    frontSim.bike.frontWheel.setPosition({ x: 10.72, y: 17.78 } as never);
    frontSim.bike.frame.setLinearVelocity({ x: 6, y: 4 } as never);
    frontSim.bike.frame.setAngularVelocity(-8.5);
    let sawFrontflip = false;
    for (let i = 0; i < 140; i += 1) {
      frontSim.step({ ...NEUTRAL_INPUT, lean: -1 });
      if (frontSim.events.includes('frontflip')) sawFrontflip = true;
    }
    expect(sawFrontflip).toBe(true);
    expect(frontSim.getSnapshot().frontflips).toBeGreaterThanOrEqual(1);
    expect(frontSim.getSnapshot().scoreBreakdown.stuntPoints).toBeGreaterThanOrEqual(450);
  });

  it('detects a nosie (front-wheel stoppie) in Simulation and awards stunt points', () => {
    const sim = new Simulation('rookie', 'neon-sprint');
    // Build speed on the flat straight, then hard brake + lean forward to lift rear wheel
    for (let i = 0; i < 200; i += 1) {
      sim.step({ ...NEUTRAL_INPUT, throttle: 1 });
    }
    let sawNosie = false;
    for (let i = 0; i < 180; i += 1) {
      sim.step({ ...NEUTRAL_INPUT, brake: 1, lean: -1 });
      if (sim.events.includes('nosie')) sawNosie = true;
    }
    expect(sawNosie).toBe(true);
    expect(sim.getSnapshot().nosies).toBeGreaterThanOrEqual(1);
    expect(sim.getSnapshot().scoreBreakdown.stuntPoints).toBeGreaterThanOrEqual(175);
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

  it('supports up to 10-character names and updates duplicates only when the new score is higher', () => {
    expect(MAX_PLAYER_NAME_LENGTH).toBe(10);
    expect(sanitizeTag('salman_99!!')).toBe('SALMAN_99');
    expect(sanitizeTag('superlongplayername')).toBe('SUPERLONGP');
    expect(normalizeTagInput('   ')).toBe('');
    expect(sanitizeTag('   ')).toBe('PLAYER');

    const storage = createMemoryStorage();
    const store = new LeaderboardStore(storage);

    const first = store.addEntry({
      tag: 'SALMAN',
      trackId: 'neon-sprint',
      mode: 'rookie',
      score: 5200,
      timeSeconds: 24.5,
      finished: true,
      grade: 'S',
    });
    expect(first.status).toBe('added');
    expect(first.entry.tag).toBe('SALMAN');
    expect(store.findEntryByTag('neon-sprint', 'rookie', 'salman')?.score).toBe(5200);
    expect(store.isTagTaken('neon-sprint', 'rookie', 'salman')).toBe(true);
    expect(store.isTagTaken('neon-sprint', 'pro', 'salman')).toBe(false);

    // Reusing the same name with a LOWER score must NOT overwrite the existing entry
    const lowerAttempt = store.addEntry({
      tag: 'salman',
      trackId: 'neon-sprint',
      mode: 'rookie',
      score: 4800,
      timeSeconds: 26.0,
      finished: true,
      grade: 'A',
    });
    expect(lowerAttempt.status).toBe('kept');
    expect(lowerAttempt.entry.tag).toBe('SALMAN');
    expect(lowerAttempt.entry.score).toBe(5200);
    expect(lowerAttempt.isNewRecord).toBe(false);
    expect(
      store.getEntries('neon-sprint', 'rookie').filter((e) => e.tag === 'SALMAN').length,
    ).toBe(1);

    // Reusing the same name with a HIGHER score updates the existing entry in place
    const higherAttempt = store.addEntry({
      tag: 'SALMAN',
      trackId: 'neon-sprint',
      mode: 'rookie',
      score: 6150,
      timeSeconds: 22.1,
      finished: true,
      grade: 'S',
    });
    expect(higherAttempt.status).toBe('updated');
    expect(higherAttempt.entry.tag).toBe('SALMAN');
    expect(higherAttempt.entry.score).toBe(6150);
    expect(higherAttempt.rank).toBe(1);
    expect(higherAttempt.isNewRecord).toBe(true);
    expect(
      store.getEntries('neon-sprint', 'rookie').filter((e) => e.tag === 'SALMAN').length,
    ).toBe(1);

    // Another player adding a last name / initial saves as a separate entry without overwriting SALMAN
    const differentPlayer = store.addEntry({
      tag: 'SALMAN K',
      trackId: 'neon-sprint',
      mode: 'rookie',
      score: 4950,
      timeSeconds: 25.4,
      finished: true,
      grade: 'A',
    });
    expect(differentPlayer.status).toBe('added');
    expect(differentPlayer.entry.tag).toBe('SALMAN K');
    expect(store.findEntryByTag('neon-sprint', 'rookie', 'SALMAN')?.score).toBe(6150);
    expect(store.findEntryByTag('neon-sprint', 'rookie', 'SALMAN K')?.score).toBe(4950);
  });

  it('clears all records across all tracks and modes and persists empty state on reload', () => {
    const storage = createMemoryStorage();
    const store = new LeaderboardStore(storage);
    expect(store.getTotalEntryCount()).toBeGreaterThan(0);

    store.clearAll();
    expect(store.getTotalEntryCount()).toBe(0);
    for (const track of TRACKS) {
      expect(store.getEntries(track.id, 'rookie')).toEqual([]);
      expect(store.getEntries(track.id, 'pro')).toEqual([]);
    }

    // Reloading from storage must stay empty and not re-seed defaults
    const reloaded = new LeaderboardStore(storage);
    expect(reloaded.getTotalEntryCount()).toBe(0);
    expect(reloaded.getBestEntry('neon-sprint', 'rookie')).toBeNull();
  });
});
