import { courseSlopeAt, type TrackDefinition } from './course';
import { NEUTRAL_INPUT, type InputState } from './input';
import type { SimulationSnapshot } from './sim';

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function wrapAngle(angle: number): number {
  return Math.atan2(Math.sin(angle), Math.cos(angle));
}

function isApproachingOrInsideLoop(x: number, track: TrackDefinition): boolean {
  if (!track.loops?.length) return false;
  for (const loop of track.loops) {
    if (x >= loop.centerX - loop.radius - 16 && x <= loop.centerX + loop.radius + 4) {
      return true;
    }
  }
  return false;
}

/**
 * Pure, deterministic autopilot for Booth Attract Mode.
 * Rides the live course with smooth pitch stabilization, clean landings,
 * and full-power loop approaches without any browser or random dependencies.
 */
export function computeAttractPilotInput(
  snapshot: SimulationSnapshot,
  track: TrackDefinition,
): InputState {
  if (snapshot.runStatus !== 'racing' || snapshot.crashed) {
    return NEUTRAL_INPUT;
  }

  const x = snapshot.position.x;
  const grounded = snapshot.rearWheelGrounded || snapshot.frontWheelGrounded;
  const airborne = !grounded;
  const nearLoop = isApproachingOrInsideLoop(x, track);

  const localSlope = courseSlopeAt(x, track.points);
  const lookAheadSlope = courseSlopeAt(x + 6, track.points);
  const farSlope = courseSlopeAt(x + 12, track.points);
  const relAngle = wrapAngle(snapshot.angle - localSlope);

  let throttle = 0.96;
  let lean = 0;
  let boost = false;

  if (nearLoop) {
    // Full commitment into and through vertical neon loops
    throttle = 1;
    boost = snapshot.speed < 21;
    lean = grounded ? clamp(-relAngle * 0.8, -0.35, 0.35) : 0;
  } else if (airborne) {
    // Match bike pitch smoothly to the upcoming landing deck for clean landings
    const targetSlope = clamp((lookAheadSlope + farSlope) * 0.5, -0.45, 0.35);
    const angleError = wrapAngle(targetSlope - snapshot.angle);
    // In simulation physics, positive lean pitches nose up (+angle), negative pitches nose down (-angle)
    lean = clamp(angleError * 1.9, -0.85, 0.85);
    throttle = 0.55;
  } else {
    // Grounded riding: fast pace with proactive anti-backflip pitch stabilization
    if (relAngle > 0.36) {
      lean = -clamp((relAngle - 0.25) * 1.8, 0.25, 0.95);
      throttle = 0.72;
    } else if (relAngle < -0.28) {
      lean = clamp((-relAngle - 0.18) * 1.5, 0.2, 0.75);
      throttle = 0.95;
    } else {
      // Gentle speed-tuck on approaches, occasional crisp wheelie on flat straightaways
      const isFlatStraight = Math.abs(localSlope) < 0.05 && Math.abs(lookAheadSlope) < 0.05;
      const inShowcaseWindow = x > 18 && x < track.finishX - 45 && ((Math.floor(x / 55) % 2) === 0);
      if (isFlatStraight && inShowcaseWindow && snapshot.speed > 10 && snapshot.speed < 19 && relAngle < 0.18) {
        lean = 0.35;
      } else {
        lean = -0.18;
      }
      throttle = 0.98;
      boost = isFlatStraight && snapshot.speed > 8 && snapshot.speed < 20;
    }
  }

  return {
    throttle,
    brake: 0,
    lean,
    shiftUp: false,
    shiftDown: false,
    clutch: 0,
    boost,
  };
}
