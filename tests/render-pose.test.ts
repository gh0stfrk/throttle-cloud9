import { describe, expect, it } from 'vitest';
import { blendRenderPose, RENDER_POSE_SNAP_DISTANCE, type RenderPose } from '../src/render/render-pose';

const pose = (x: number, angle = 0, wheel = 0): RenderPose => ({
  x, y: 1, angle, rearX: x - 0.7, rearY: 0.3, frontX: x + 0.7, frontY: 0.3, rearWheelAngle: wheel, frontWheelAngle: wheel,
});

describe('drawing between physics steps', () => {
  it('draws the bike part way between the last two steps', () => {
    const mid = blendRenderPose(pose(10, 0, 0), pose(11, 0.2, -1), 0.25);
    expect(mid.x).toBeCloseTo(10.25);
    expect(mid.rearX).toBeCloseTo(9.55);
    expect(mid.angle).toBeCloseTo(0.05);
    expect(mid.rearWheelAngle).toBeCloseTo(-0.25);
  });

  it('clamps the blend to the two steps', () => {
    expect(blendRenderPose(pose(10), pose(11), -1).x).toBeCloseTo(10);
    expect(blendRenderPose(pose(10), pose(11), 3).x).toBeCloseTo(11);
  });

  it('turns the short way round through a flip', () => {
    const mid = blendRenderPose(pose(0, Math.PI - 0.1), pose(0.1, -Math.PI + 0.1), 0.5);
    expect(Math.abs(Math.abs(mid.angle) - Math.PI)).toBeLessThan(1e-6);
  });

  it('snaps after a respawn or restart instead of sliding across the track', () => {
    const snapped = blendRenderPose(pose(50), pose(50 - RENDER_POSE_SNAP_DISTANCE - 5), 0.1);
    expect(snapped.x).toBeCloseTo(50 - RENDER_POSE_SNAP_DISTANCE - 5);
  });
});
