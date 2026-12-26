import { describe, expect, it } from 'vitest';
import { CAMERA } from '../src/config';
import { CameraController, predictLanding, type CameraFrameState } from '../src/render/camera-controller';
import { getTrack } from '../src/sim/course';
import type { SimulationSnapshot } from '../src/sim/sim';

function makeSnapshot(overrides: Partial<SimulationSnapshot> = {}): SimulationSnapshot {
  return {
    mode: 'rookie',
    trackId: 'skyline-jump',
    trackName: 'SKYLINE JUMP',
    trackFinishX: 520,
    runStatus: 'racing',
    runTimeSeconds: 5,
    finishTimeSeconds: 0,
    score: 0,
    scoreBreakdown: {
      distancePoints: 0,
      stuntPoints: 0,
      checkpointPoints: 0,
      completionBonus: 0,
      timeBonus: 0,
      parBonus: 0,
      cleanRunBonus: 0,
      proBonus: 0,
      crashPenalty: 0,
      totalPoints: 0,
      grade: 'C',
    },
    checkpointsPassed: 0,
    cleanLandings: 0,
    wheelies: 0,
    nosies: 0,
    backflips: 0,
    frontflips: 0,
    crashCount: 0,
    position: { x: 10, y: 0.7 },
    velocity: { x: 0, y: 0 },
    angle: 0,
    speed: 0,
    rpm: 1300,
    gear: 1,
    clutch: 0,
    lean: 0,
    rearWheelAngle: 0,
    frontWheelAngle: 0,
    rearWheelGrounded: true,
    frontWheelGrounded: true,
    stalled: false,
    crashed: false,
    rideTimeSeconds: 5,
    startLights: { phase: 'green', lit: 3, total: 3, falseStart: false },
    reactionTimeSeconds: 0.3,
    falseStart: false,
    boostMeter: 0,
    boostActive: false,
    boostReady: false,
    wheelie: false,
    nosie: false,
    ...overrides,
  };
}

function worldToScreen(
  cam: CameraFrameState,
  wx: number,
  wy: number,
  width: number,
  height: number,
): { x: number; y: number } {
  return {
    x: width * cam.anchorScreenX + (wx - cam.x) * cam.scale,
    y: height * cam.anchorScreenY - (wy - cam.y) * cam.scale,
  };
}

describe('CameraController action pullback and jump landing framing', () => {
  it('predicts ballistic landing point and slope on big-air jumps', () => {
    const track = getTrack('skyline-jump');
    // Launching off the x=238, y=11 tabletop down toward the y=2 landing slope (x=238..262)
    const landing = predictLanding({ x: 238, y: 13.5 }, { x: 18, y: 1.5 }, track.points);
    expect(landing).not.toBeNull();
    expect(landing!.x).toBeGreaterThan(245);
    expect(landing!.y).toBeLessThan(8);
    expect(landing!.timeToImpactSeconds).toBeGreaterThan(0.5);
  });

  it('keeps BOTH the airborne bike and the predicted landing ramp inside the HUD-safe viewport', () => {
    const track = getTrack('skyline-jump');
    const viewports = [
      { width: 1920, height: 1080 },
      { width: 1280, height: 720 },
    ];

    for (const { width, height } of viewports) {
      const camera = new CameraController();
      const jumpSnap = makeSnapshot({
        position: { x: 238, y: 14.2 },
        velocity: { x: 20, y: 1.8 },
        speed: 20.1,
        angle: 0.45,
        rearWheelGrounded: false,
        frontWheelGrounded: false,
      });

      // Settle camera over 0.45 s of airtime
      let cam = camera.update(jumpSnap, track.points, width, height, 0.016);
      for (let i = 0; i < 28; i += 1) {
        cam = camera.update(jumpSnap, track.points, width, height, 0.016);
      }

      expect(cam.predictedLanding).not.toBeNull();
      const bikeScreen = worldToScreen(cam, jumpSnap.position.x, jumpSnap.position.y, width, height);
      const landScreen = worldToScreen(
        cam,
        cam.predictedLanding!.x,
        cam.predictedLanding!.y,
        width,
        height,
      );

      // Bike must stay cleanly inside the frame (never cropped top or left)
      expect(bikeScreen.x).toBeGreaterThanOrEqual(width * 0.16);
      expect(bikeScreen.y).toBeGreaterThanOrEqual(height * 0.10);
      expect(bikeScreen.y).toBeLessThanOrEqual(height * 0.85);

      // Landing ramp must be clearly visible inside the viewport above the bottom edge
      expect(landScreen.x).toBeGreaterThan(bikeScreen.x);
      expect(landScreen.x).toBeLessThanOrEqual(width * 0.96);
      expect(landScreen.y).toBeGreaterThanOrEqual(height * 0.15);
      expect(landScreen.y).toBeLessThanOrEqual(height * 0.92);
    }
  });

  it('pulls back in Action Mode for high speed and wheelies compared to rest', () => {
    const track = getTrack('neon-sprint');
    const restCam = new CameraController();
    const restState = restCam.update(makeSnapshot({ speed: 0 }), track.points, 1920, 1080, 0.016);

    const fastCam = new CameraController();
    const fastState = fastCam.update(
      makeSnapshot({
        position: { x: 18, y: 0.7 },
        velocity: { x: 28, y: 0 },
        speed: 28,
      }),
      track.points,
      1920,
      1080,
      0.016,
    );

    const wheelieCam = new CameraController();
    const wheelieState = wheelieCam.update(
      makeSnapshot({
        position: { x: 18, y: 0.8 },
        velocity: { x: 28, y: 0 },
        speed: 28,
        angle: 0.55,
        wheelie: true,
        frontWheelGrounded: false,
      }),
      track.points,
      1920,
      1080,
      0.016,
    );

    expect(fastState.zoom).toBeLessThan(restState.zoom - 0.25);
    expect(wheelieState.zoom).toBeLessThan(fastState.zoom);
  });

  it('never pushes the bike off the left edge even at extreme speed on compact screens', () => {
    const track = getTrack('neon-sprint');
    const camera = new CameraController();
    const extremeSpeedSnap = makeSnapshot({
      position: { x: 100, y: 0.7 },
      velocity: { x: 45, y: 0 },
      speed: 45,
    });

    const width = 1024;
    const height = 768;
    let cam = camera.update(extremeSpeedSnap, track.points, width, height, 0.016);
    for (let i = 0; i < 20; i += 1) {
      cam = camera.update(extremeSpeedSnap, track.points, width, height, 0.016);
    }

    const bikeScreen = worldToScreen(cam, extremeSpeedSnap.position.x, extremeSpeedSnap.position.y, width, height);
    expect(bikeScreen.x).toBeGreaterThanOrEqual(width * (CAMERA.minBikeScreenX - 0.01));
  });

  it('zooms out faster on takeoff than it zooms back in after landing, with post-landing hold', () => {
    const track = getTrack('neon-sprint');
    const camera = new CameraController();

    // Start grounded at rest
    const start = camera.update(makeSnapshot({ position: { x: 120, y: 8.7 }, speed: 0 }), track.points, 1920, 1080, 0.016);
    expect(start.zoom).toBeCloseTo(CAMERA.baseZoom, 2);

    // Launch into big air for 0.15 s
    const airSnap = makeSnapshot({
      position: { x: 132, y: 11.5 },
      velocity: { x: 20, y: 1.5 },
      speed: 20.1,
      rearWheelGrounded: false,
      frontWheelGrounded: false,
    });
    let afterTakeoff = start;
    for (let i = 0; i < 10; i += 1) {
      afterTakeoff = camera.update(airSnap, track.points, 1920, 1080, 0.015);
    }
    const zoomOutDelta = start.zoom - afterTakeoff.zoom;
    expect(zoomOutDelta).toBeGreaterThan(0.25);

    // Immediately touch down at slow speed — hold window should prevent snapping back in
    const landSnap = makeSnapshot({
      position: { x: 150, y: 0.7 },
      velocity: { x: 6, y: 0 },
      speed: 6,
      rearWheelGrounded: true,
      frontWheelGrounded: true,
    });
    let afterShortHold = afterTakeoff;
    for (let i = 0; i < 10; i += 1) {
      afterShortHold = camera.update(landSnap, track.points, 1920, 1080, 0.015);
    }
    // Zoom should barely change during the post-landing hold
    expect(Math.abs(afterShortHold.zoom - afterTakeoff.zoom)).toBeLessThan(0.05);
  });

  it('uses a steadier wide zoom in reduced-motion accessibility mode', () => {
    const track = getTrack('neon-sprint');
    const camera = new CameraController();
    const state = camera.update(makeSnapshot({ speed: 0 }), track.points, 1920, 1080, 0.016, true);
    expect(state.zoom).toBeLessThanOrEqual(CAMERA.reducedMotionZoom);
  });

  it('keeps identical world-to-viewport framing across 25%–200% browser zoom and 720p–4K screens', () => {
    const track = getTrack('neon-sprint');
    const restSnap = makeSnapshot({ position: { x: 10, y: 0.7 }, speed: 0 });
    const viewports = [
      { name: '25% zoom (7680x4000)', width: 7680, height: 4000 },
      { name: '50% zoom (3840x2000)', width: 3840, height: 2000 },
      { name: '4K (3840x2160)', width: 3840, height: 2160 },
      { name: '1080p @ 100%', width: 1920, height: 1080 },
      { name: '720p @ 100%', width: 1280, height: 720 },
      { name: '200% zoom (960x540)', width: 960, height: 540 },
    ];

    for (const vp of viewports) {
      const camera = new CameraController();
      const cam = camera.update(restSnap, track.points, vp.width, vp.height, 0.016);
      const visibleMetersY = vp.height / cam.scale;
      expect(visibleMetersY, vp.name).toBeCloseTo(CAMERA.visibleMetersHeight, 2);
    }
  });
});
