export const GAME_NAME = 'Throttle';

export const PHYSICS = {
  stepSeconds: 1 / 120,
  maxStepsPerFrame: 30,
  velocityIterations: 8,
  positionIterations: 3,
  gravity: { x: 0, y: -10 },
} as const;

export const BIKE = {
  frameHalfWidth: 0.7,
  frameHalfHeight: 0.16,
  frameDensity: 310,
  frameFriction: 0.5,
  torsoHalfWidth: 0.14,
  torsoHalfHeight: 0.3,
  torsoOffset: { x: -0.15, y: 0.55 },
  torsoAngle: -0.3,
  torsoDensity: 450,
  torsoFriction: 0.6,
  headRadius: 0.13,
  headOffset: { x: 0, y: 0.98 },
  wheelRadius: 0.32,
  rearWheelOffset: { x: -0.68, y: -0.22 },
  frontWheelOffset: { x: 0.72, y: -0.22 },
  wheelDensity: 37,
  wheelFriction: 1.15,
  groundFriction: 0.9,
  angularDamping: 0.3,
  rearSuspensionHz: 3.8,
  rearSuspensionDamping: 0.8,
  frontSuspensionHz: 3.6,
  frontSuspensionDamping: 0.75,
  frontSuspensionAxis: { x: -0.2873478856, y: 0.9578262852 },
  spawnPosition: { x: 3, y: 2.2 },
} as const;

export const ENGINE = {
  idleRpm: 1300,
  redlineRpm: 11500,
  limiterCutRpm: 12000,
  limiterReturnRpm: 11550,
  stallRpm: 650,
  torqueLowRpm: 800,
  torqueLowNm: 20,
  torquePeakRpm: 9000,
  torquePeakNm: 42,
  torqueLimiterRpm: 12000,
  torqueLimiterNm: 33,
  engineBrakeBaseNm: 2,
  engineBrakePerRpmNm: 0.0011,
  inertia: 0.07,
  proClutchCapacityNm: 110,
  rookieClutchCapacityNm: 55,
  lockedSpeedDifferenceRadPerSecond: 15,
  clutchSlipGain: 0.55,
  restartClutchSeconds: 0.5,
  idleRecoveryGain: 0.012,
} as const;

export const GEARBOX = {
  ratios: [2.65, 1.95, 1.55, 1.3, 1.12, 1] as const,
  finalDrive: 8.6,
  shiftCutSeconds: 0.11,
  rookieShiftUpRpm: 11000,
  rookieShiftDownRpm: 4300,
} as const;

export const RIDER = {
  leanGroundTorqueNm: 360,
  leanAirTorqueNm: 520,
  rookieAirLeanThrottle: 0.25,
  rookieAirLeanThresholdRad: 0.55,
  rookieClutchEngageSpeed: 3,
  rookieClutchMinimum: 0.12,
} as const;

export const BRAKES = {
  frontTorqueNm: 650,
  rearTorqueNm: 300,
} as const;

export const SKILLS = {
  wheelieSpeedMetersPerSecond: 1.5,
  wheelieDurationSeconds: 0.3,
  cleanLandingAirSeconds: 0.35,
  cleanLandingAngleRad: 0.35,
} as const;

export const RUN_RULES = {
  maxRunSeconds: 60,
  crashRespawnDelaySeconds: 1.1,
  finishAutoBrake: 0.82,
} as const;

export const SCORING = {
  pointsPerMeter: 2,
  wheelieTriggerPoints: 150,
  wheeliePointsPerSecond: 80,
  cleanLandingPoints: 250,
  cleanLandingComboStep: 75,
  checkpointPoints: 100,
  completionBonus: 1000,
  timeBonusPerSecondLeft: 50,
  parBeatBonus: 500,
  cleanRunBonus: 500,
  crashPenalty: 100,
  proBonusMultiplier: 0.25,
} as const;

export const CAMERA = {
  /** Target vertical world span (in meters) visible at rest; keeps the bike hero-sized across screen sizes. */
  visibleMetersHeight: 9.2,
  minPixelsPerMeter: 56,
  maxPixelsPerMeter: 130,
  baseZoom: 1.0,
  speedZoomOut: 0.30,
  airZoomOut: 0.10,
  speedForFullZoomOut: 38,
  lookAheadSeconds: 0.28,
  maxLookAheadMeters: 6.5,
  anchorScreenX: 0.32,
  anchorScreenY: 0.68,
  smoothLambda: 8.5,
  zoomSmoothLambda: 4.5,
} as const;

export const GAME_FEEL = {
  traumaDecayPerSecond: 1.8,
  maxShakeOffsetX: 14,
  maxShakeOffsetY: 10,
  maxShakeRollRad: 0.028,
  maxFlashesPerSecond: 3,
  cleanLandingHitStopSeconds: 0.045,
  crashHitStopSeconds: 0.09,
  hitStopSlowScale: 0.06,
  squashDurationSeconds: 0.2,
} as const;

export const RUMBLE = {
  engineLowFrequency: 0.08,
  engineHighFrequency: 0.35,
  landingDurationMs: 120,
  crashDurationMs: 300,
} as const;

export const AUDIO = {
  engineBaseHz: 55,
  engineMaxHz: 210,
  engineFilterClosedHz: 420,
  engineFilterOpenHz: 2400,
  effectDurationSeconds: 0.16,
} as const;

export const DISPLAY = {
  palette: {
    nightNavy: 0x06101f,
    midNavy: 0x0b2a4a,
    deepSlate: 0x091a33,
    farRidge: 0x081d38,
    nearRidge: 0x0e345c,
    roadBody: 0x081529,
    roadRib: 0x0f2544,
    blue: 0x00aeef,
    white: 0xffffff,
    amber: 0xffb547,
    pink: 0xff318c,
    mutedText: 0x8fb4d8,
  },
  background: 0x06101f,
} as const;