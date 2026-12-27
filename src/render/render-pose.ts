import type { Simulation } from '../sim/sim';

/**
 * Where the bike is drawn. Physics runs at a fixed 1/120 s step, but screens refresh at
 * 60, 144 or 165 Hz: drawing the last step as-is makes some frames repeat the same pose
 * (on 144 Hz about one frame in six), which reads as stutter. So we keep the pose before
 * and after the latest step and draw a blend of the two. Drawing only: the simulation and
 * every result are untouched.
 */
export interface RenderPose {
  x: number;
  y: number;
  angle: number;
  rearX: number;
  rearY: number;
  frontX: number;
  frontY: number;
  rearWheelAngle: number;
  frontWheelAngle: number;
}

/** Beyond this jump in one step (respawn, restart, track change) we snap instead of blending. */
export const RENDER_POSE_SNAP_DISTANCE = 3;

export function captureRenderPose(sim: Simulation, out?: RenderPose): RenderPose {
  const frame = sim.bike.frame.getPosition();
  const rear = sim.bike.rearWheel.getPosition();
  const front = sim.bike.frontWheel.getPosition();
  const pose = out ?? ({} as RenderPose);
  pose.x = frame.x;
  pose.y = frame.y;
  pose.angle = sim.bike.frame.getAngle();
  pose.rearX = rear.x;
  pose.rearY = rear.y;
  pose.frontX = front.x;
  pose.frontY = front.y;
  pose.rearWheelAngle = sim.bike.rearWheel.getAngle();
  pose.frontWheelAngle = sim.bike.frontWheel.getAngle();
  return pose;
}

/**
 * Blend from `prev` (before the latest step) to `curr` (after it). alpha 0..1 is how far the
 * render time has moved into the next step: the fixed-step accumulator / step length.
 */
export function blendRenderPose(prev: RenderPose, curr: RenderPose, alpha: number, out?: RenderPose): RenderPose {
  const pose = out ?? ({} as RenderPose);
  const jumped = Math.hypot(curr.x - prev.x, curr.y - prev.y) > RENDER_POSE_SNAP_DISTANCE;
  const t = jumped ? 1 : Math.max(0, Math.min(1, alpha));
  const mix = (a: number, b: number): number => a + (b - a) * t;
  pose.x = mix(prev.x, curr.x);
  pose.y = mix(prev.y, curr.y);
  pose.angle = mixAngle(prev.angle, curr.angle, t);
  pose.rearX = mix(prev.rearX, curr.rearX);
  pose.rearY = mix(prev.rearY, curr.rearY);
  pose.frontX = mix(prev.frontX, curr.frontX);
  pose.frontY = mix(prev.frontY, curr.frontY);
  pose.rearWheelAngle = mixAngle(prev.rearWheelAngle, curr.rearWheelAngle, t);
  pose.frontWheelAngle = mixAngle(prev.frontWheelAngle, curr.frontWheelAngle, t);
  return pose;
}

/** Blends the short way round, so a flip crossing +/- pi doesn't spin the wrong way. */
function mixAngle(a: number, b: number, t: number): number {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
}
