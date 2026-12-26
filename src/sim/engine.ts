import { ENGINE, GEARBOX } from '../config';
import type { RideMode } from './input';

export interface EngineState {
  rpm: number;
  limiterActive: boolean;
  stalled: boolean;
  restartClutchSeconds: number;
}

export interface EngineStepInput {
  throttle: number;
  clutchEngagement: number;
  clutchLoadTorque: number;
  mode: RideMode;
  deltaSeconds: number;
  /** Boost: multiplies engine drive torque (1 = normal). */
  torqueMultiplier?: number;
}

export function createEngineState(rpm: number = ENGINE.idleRpm): EngineState {
  return {
    rpm: Math.max(0, rpm),
    limiterActive: rpm >= ENGINE.limiterCutRpm,
    stalled: false,
    restartClutchSeconds: 0,
  };
}

export function fullThrottleTorque(rpm: number): number {
  if (rpm <= ENGINE.torqueLowRpm) return ENGINE.torqueLowNm;
  if (rpm <= ENGINE.torquePeakRpm) {
    const progress = (rpm - ENGINE.torqueLowRpm) / (ENGINE.torquePeakRpm - ENGINE.torqueLowRpm);
    const smoothProgress = progress * progress * (3 - 2 * progress);
    return ENGINE.torqueLowNm + smoothProgress * (ENGINE.torquePeakNm - ENGINE.torqueLowNm);
  }
  const progress = Math.min(1, (rpm - ENGINE.torquePeakRpm) / (ENGINE.torqueLimiterRpm - ENGINE.torquePeakRpm));
  return ENGINE.torquePeakNm + progress * (ENGINE.torqueLimiterNm - ENGINE.torquePeakNm);
}

export function stepEngine(state: EngineState, input: EngineStepInput): EngineState {
  const throttle = clamp(input.throttle, 0, 1);
  const clutchEngagement = clamp(input.clutchEngagement, 0, 1);
  const deltaSeconds = Math.max(0, input.deltaSeconds);

  if (state.stalled && input.mode === 'pro') {
    const restartClutchSeconds = clutchEngagement < 0.1
      ? state.restartClutchSeconds + deltaSeconds
      : 0;
    if (restartClutchSeconds < ENGINE.restartClutchSeconds) {
      return { ...state, restartClutchSeconds };
    }
    return {
      rpm: ENGINE.idleRpm,
      limiterActive: false,
      stalled: false,
      restartClutchSeconds: 0,
    };
  }

  let limiterActive = state.limiterActive;
  if (!limiterActive && state.rpm >= ENGINE.limiterCutRpm) limiterActive = true;
  if (limiterActive && state.rpm <= ENGINE.limiterReturnRpm) limiterActive = false;

  const engineBrake = (ENGINE.engineBrakeBaseNm + state.rpm * ENGINE.engineBrakePerRpmNm) * (1 - throttle);
  const driveTorque = limiterActive ? 0 : fullThrottleTorque(state.rpm) * throttle * (input.torqueMultiplier ?? 1);
  const idleSupport = input.mode === 'rookie' || clutchEngagement < 0.1
    ? Math.max(0, ENGINE.idleRpm - state.rpm) * ENGINE.idleRecoveryGain
    : 0;
  const netTorque = driveTorque + idleSupport - engineBrake - input.clutchLoadTorque;
  const rpmDelta = (netTorque / ENGINE.inertia) * deltaSeconds * (60 / (2 * Math.PI));
  let rpm = Math.max(0, state.rpm + rpmDelta);

  if (input.mode === 'rookie') rpm = Math.max(ENGINE.idleRpm, rpm);
  if (input.mode === 'pro' && rpm < ENGINE.stallRpm && clutchEngagement > 0.1) {
    return { rpm: 0, limiterActive: false, stalled: true, restartClutchSeconds: 0 };
  }

  if (limiterActive && rpm <= ENGINE.limiterReturnRpm) limiterActive = false;
  if (!limiterActive && rpm >= ENGINE.limiterCutRpm) limiterActive = true;

  return { rpm, limiterActive, stalled: false, restartClutchSeconds: 0 };
}

export function wheelRpmToEngineRpm(wheelRpm: number, gear: number): number {
  const ratio = GEARBOX.ratios[clamp(Math.trunc(gear) - 1, 0, GEARBOX.ratios.length - 1)];
  return Math.abs(wheelRpm) * ratio * GEARBOX.finalDrive;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}