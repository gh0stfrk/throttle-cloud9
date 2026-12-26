import { ENGINE, GEARBOX, RIDER } from '../config';
import { fullThrottleTorque } from './engine';
import type { RideMode } from './input';

export interface DrivetrainInput {
  rpm: number;
  gear: number;
  rearWheelAngularVelocity: number;
  vehicleSpeed: number;
  throttle: number;
  clutch: number;
  mode: RideMode;
  limiterActive: boolean;
  shiftCutActive: boolean;
  /** Boost: multiplies engine drive torque (1 = normal). */
  torqueMultiplier?: number;
}

export interface DrivetrainOutput {
  motorSpeed: number;
  maxMotorTorque: number;
  clutchEngagement: number;
  clutchLoadTorque: number;
  engineTorque: number;
  locked: boolean;
}

export function calculateDrivetrain(input: DrivetrainInput): DrivetrainOutput {
  const gearRatio = GEARBOX.ratios[input.gear - 1] ?? GEARBOX.ratios[0];
  const totalRatio = gearRatio * GEARBOX.finalDrive;
  const engineAngularVelocity = input.rpm * (Math.PI * 2 / 60);
  const motorSpeed = -engineAngularVelocity / totalRatio;
  const throttle = clamp(input.throttle, 0, 1);
  const clutchEngagement = input.mode === 'rookie'
    ? Math.min(
      1,
      Math.max(
        RIDER.rookieClutchMinimum,
        Math.abs(input.vehicleSpeed) / RIDER.rookieClutchEngageSpeed,
        throttle * RIDER.rookieThrottleClutchMax,
      ),
    )
    : 1 - clamp(input.clutch, 0, 1);
  const coupledEngineSpeed = -input.rearWheelAngularVelocity * totalRatio;
  const speedDifference = engineAngularVelocity - coupledEngineSpeed;
  const clutchCapacity = input.mode === 'rookie' ? ENGINE.rookieClutchCapacityNm : ENGINE.proClutchCapacityNm;
  const engineTorque = input.limiterActive || input.shiftCutActive
    ? 0
    : fullThrottleTorque(input.rpm) * throttle * (input.torqueMultiplier ?? 1)
      - (ENGINE.engineBrakeBaseNm + input.rpm * ENGINE.engineBrakePerRpmNm) * (1 - throttle);
  let clutchLoadTorque = clamp(
    speedDifference * ENGINE.clutchSlipGain,
    -clutchCapacity,
    clutchCapacity,
  ) * clutchEngagement;
  // In Rookie mode, prevent the auto-clutch from lugging the engine below launch RPM on hill starts
  if (input.mode === 'rookie' && throttle > 0.05 && input.rpm < RIDER.rookieLaunchRpm && engineTorque > 0) {
    clutchLoadTorque = Math.min(clutchLoadTorque, engineTorque * 0.55);
  }
  const locked = clutchEngagement >= 0.995
    && Math.abs(speedDifference) <= ENGINE.lockedSpeedDifferenceRadPerSecond;
  const maxMotorTorque = input.shiftCutActive || input.limiterActive
    ? 0
    : Math.max(0, Math.min(Math.abs(engineTorque), clutchCapacity) * totalRatio * clutchEngagement);

  return { motorSpeed, maxMotorTorque, clutchEngagement, clutchLoadTorque, engineTorque, locked };
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}