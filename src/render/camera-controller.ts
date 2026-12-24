import { BIKE, CAMERA, PHYSICS } from '../config';
import { courseHeightAt, courseSlopeAt, type CoursePoint } from '../sim/course';
import type { SimulationSnapshot } from '../sim/sim';

export interface PredictedLanding {
  readonly x: number;
  readonly y: number;
  readonly slopeRad: number;
  readonly timeToImpactSeconds: number;
}

export interface CameraFrameState {
  readonly x: number;
  readonly y: number;
  readonly zoom: number;
  readonly scale: number;
  readonly anchorScreenX: number;
  readonly anchorScreenY: number;
  readonly airborne: boolean;
  readonly airClearanceMeters: number;
  readonly predictedLanding: PredictedLanding | null;
}

const LANDING_PREDICT_STEP_SECONDS = 0.05;
const LANDING_PREDICT_MAX_SECONDS = 2.8;
const RESTING_CHASSIS_HEIGHT = BIKE.wheelRadius - BIKE.rearWheelOffset.y;

/**
 * Predicts where the bike's ballistic trajectory will intersect the track surface.
 * Uses the exact simulation gravity so the camera and landing cue stay aligned with physics.
 */
export function predictLanding(
  position: { readonly x: number; readonly y: number },
  velocity: { readonly x: number; readonly y: number },
  trackPoints: readonly CoursePoint[],
): PredictedLanding | null {
  const g = PHYSICS.gravity.y;
  let prevT = 0;
  let prevDiff = position.y - (courseHeightAt(position.x, trackPoints) + BIKE.wheelRadius);

  for (
    let t = LANDING_PREDICT_STEP_SECONDS;
    t <= LANDING_PREDICT_MAX_SECONDS;
    t += LANDING_PREDICT_STEP_SECONDS
  ) {
    const px = position.x + velocity.x * t;
    const py = position.y + velocity.y * t + 0.5 * g * t * t;
    const groundY = courseHeightAt(px, trackPoints);
    const diff = py - (groundY + BIKE.wheelRadius);

    if (diff <= 0) {
      const denom = prevDiff - diff;
      const frac = denom > 1e-5 ? Math.max(0, Math.min(1, prevDiff / denom)) : 1;
      const impactT = prevT + frac * (t - prevT);
      const impactX = position.x + velocity.x * impactT;
      return {
        x: impactX,
        y: courseHeightAt(impactX, trackPoints),
        slopeRad: courseSlopeAt(impactX, trackPoints),
        timeToImpactSeconds: impactT,
      };
    }

    prevT = t;
    prevDiff = diff;
  }

  return null;
}

/**
 * Pure, browser-free 2D stunt/trials camera controller.
 *
 * - Keeps the bike hero-sized at rest and on the start line.
 * - Pulls back smoothly in Action Mode (high speed, wheelies, steep pitch, airborne).
 * - When jumping, solves a two-point framing box that keeps BOTH the bike (with headroom)
 *   and the predicted landing slope simultaneously inside the HUD-safe viewport band.
 * - Uses fast zoom-out, post-landing hold hysteresis, and gentle zoom-in to prevent camera pumping.
 * - Clamps look-ahead to guarantee the bike never crops off the left edge on any aspect ratio.
 */
export class CameraController {
  private initialized = false;
  private smoothX = 0;
  private smoothY = 0;
  private smoothZoom: number = CAMERA.baseZoom;
  private airHoldRemaining = 0;
  private heldZoom: number = CAMERA.baseZoom;

  reset(): void {
    this.initialized = false;
    this.smoothX = 0;
    this.smoothY = 0;
    this.smoothZoom = CAMERA.baseZoom;
    this.airHoldRemaining = 0;
    this.heldZoom = CAMERA.baseZoom;
  }

  update(
    snapshot: SimulationSnapshot,
    trackPoints: readonly CoursePoint[],
    viewportWidth: number,
    viewportHeight: number,
    dtSeconds: number,
    reducedMotion = false,
  ): CameraFrameState {
    const dt = Math.max(0, Math.min(0.05, dtSeconds));
    const width = Math.max(1, viewportWidth);
    const height = Math.max(1, viewportHeight);

    const proportionalPpm = Math.min(
      height / CAMERA.visibleMetersHeight,
      width / CAMERA.minVisibleMetersWidth,
    );
    const basePixelsPerMeter = Math.max(
      CAMERA.minPixelsPerMeter,
      Math.min(CAMERA.maxPixelsPerMeter, proportionalPpm),
    );

    const groundBelowY = courseHeightAt(snapshot.position.x, trackPoints);
    const probeAheadDistance = Math.max(8, Math.min(20, Math.abs(snapshot.velocity.x) * 0.55));
    const groundAheadY = courseHeightAt(snapshot.position.x + probeAheadDistance, trackPoints);
    const airClearanceMeters = Math.max(0, snapshot.position.y - (groundBelowY + RESTING_CHASSIS_HEIGHT));
    const airborne = !snapshot.rearWheelGrounded && !snapshot.frontWheelGrounded;
    const predictedLanding = (airborne || airClearanceMeters > 0.7)
      ? predictLanding(snapshot.position, snapshot.velocity, trackPoints)
      : null;

    // 1. Action-mode baseline pullback (speed + wheelie/stunt pitch + airborne)
    const speedFraction = clamp(snapshot.speed / CAMERA.speedForFullZoomOut, 0, 1);
    const pitchStuntFraction = clamp((Math.abs(snapshot.angle) - 0.22) / 0.75, 0, 1);
    const stuntZoomOut = (snapshot.wheelie ? CAMERA.stuntZoomOut : 0) + pitchStuntFraction * 0.06;
    const actionZoom = CAMERA.baseZoom
      - CAMERA.speedZoomOut * speedFraction
      - stuntZoomOut
      - (airborne ? CAMERA.airZoomOut : 0);

    // 2. Dynamic bike + landing framing box when airborne or cresting a drop
    const topWorldY = snapshot.position.y + CAMERA.airHeadroomMeters;
    let bottomWorldY = Math.min(
      snapshot.position.y - 2.0,
      groundBelowY - 2.0,
      groundAheadY - 1.6,
    );
    if (predictedLanding) {
      bottomWorldY = Math.min(
        bottomWorldY,
        predictedLanding.y - CAMERA.landingGroundMarginMeters,
      );
    }

    const requiredSpanY = Math.max(CAMERA.visibleMetersHeight, topWorldY - bottomWorldY);
    const zoomForVerticalFit = (height * CAMERA.usableHeightFraction)
      / (basePixelsPerMeter * requiredSpanY);

    let zoomForHorizontalFit: number = CAMERA.baseZoom;
    if (predictedLanding && predictedLanding.x > snapshot.position.x) {
      const requiredAheadX = Math.max(
        8,
        predictedLanding.x + CAMERA.landingAheadMarginMeters - snapshot.position.x,
      );
      zoomForHorizontalFit = (width * CAMERA.usableAheadFraction)
        / (basePixelsPerMeter * requiredAheadX);
    }

    const fitWeight = airborne
      ? 1
      : clamp((airClearanceMeters - 0.6) / 1.8, 0, 1);

    const dynamicFitZoom = Math.min(zoomForVerticalFit, zoomForHorizontalFit);
    const rawTargetZoom = Math.min(
      actionZoom,
      CAMERA.baseZoom - (CAMERA.baseZoom - dynamicFitZoom) * fitWeight,
    );

    let targetZoom = clamp(
      reducedMotion ? Math.min(CAMERA.reducedMotionZoom, rawTargetZoom) : rawTargetZoom,
      CAMERA.minZoom,
      CAMERA.baseZoom,
    );

    // Post-landing zoom-out hold so consecutive ramps don't cause disorienting camera pumping
    const inAirOrHigh = airborne || airClearanceMeters > 1.2;
    if (inAirOrHigh) {
      this.airHoldRemaining = CAMERA.airHoldSeconds;
    } else if (this.airHoldRemaining > 0) {
      this.airHoldRemaining = Math.max(0, this.airHoldRemaining - dt);
      targetZoom = Math.min(targetZoom, this.heldZoom);
    } else {
      this.heldZoom = CAMERA.baseZoom;
    }

    // Compute scale using the target zoom for vertical framing stability, then smooth zoom
    const effectiveScaleForTarget = basePixelsPerMeter * (this.initialized ? this.smoothZoom : targetZoom);
    const visibleWidthMeters = width / effectiveScaleForTarget;
    const visibleHeightMeters = height / effectiveScaleForTarget;

    // 3. Safe horizontal look-ahead: show maximum track ahead without pushing bike off left edge
    const rawLookAhead = clamp(
      snapshot.velocity.x * CAMERA.lookAheadSeconds,
      -1.5,
      CAMERA.maxLookAheadMeters,
    );
    const maxSafeLookAhead = Math.max(
      0,
      (CAMERA.anchorScreenX - CAMERA.minBikeScreenX) * visibleWidthMeters,
    );
    const safeLookAhead = Math.min(rawLookAhead, maxSafeLookAhead);
    const targetX = snapshot.position.x + safeLookAhead;

    // 4. Vertical target: blend smoothly from grounded road-follow to midpoint(bike, landing)
    const downhillDropBias = groundAheadY < snapshot.position.y - 1.8
      ? clamp((groundAheadY - snapshot.position.y) * 0.25, -2.4, 0)
      : 0;
    const groundedTargetY = snapshot.position.y + 0.6 + downhillDropBias;

    const midWorldY = 0.5 * (topWorldY + bottomWorldY);
    // Solve for camY so midWorldY sits at 50% screen height given anchorScreenY
    const airborneTargetY = midWorldY - (CAMERA.anchorScreenY - 0.5) * visibleHeightMeters;

    const verticalAirBlend = airborne
      ? Math.max(0.45, clamp(airClearanceMeters / 2.2, 0, 1))
      : clamp((airClearanceMeters - 0.7) / 2.0, 0, 1);

    const targetY = groundedTargetY + (airborneTargetY - groundedTargetY) * verticalAirBlend;

    // 5. Frame-rate independent exponential smoothing (fast zoom-out, gentle zoom-in)
    if (!this.initialized) {
      this.smoothX = targetX;
      this.smoothY = targetY;
      this.smoothZoom = targetZoom;
      this.initialized = true;
    } else {
      const posAlpha = 1 - Math.exp(-CAMERA.smoothLambda * dt);
      const zoomLambda = reducedMotion
        ? CAMERA.reducedMotionZoomLambda
        : (targetZoom < this.smoothZoom ? CAMERA.zoomOutLambda : CAMERA.zoomInLambda);
      const zoomAlpha = 1 - Math.exp(-zoomLambda * dt);

      this.smoothX += (targetX - this.smoothX) * posAlpha;
      this.smoothY += (targetY - this.smoothY) * posAlpha;
      this.smoothZoom += (targetZoom - this.smoothZoom) * zoomAlpha;
    }

    if (inAirOrHigh) {
      this.heldZoom = Math.min(this.heldZoom, this.smoothZoom);
    }

    const scale = basePixelsPerMeter * this.smoothZoom;

    return {
      x: this.smoothX,
      y: this.smoothY,
      zoom: this.smoothZoom,
      scale,
      anchorScreenX: CAMERA.anchorScreenX,
      anchorScreenY: CAMERA.anchorScreenY,
      airborne,
      airClearanceMeters,
      predictedLanding,
    };
  }
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}
