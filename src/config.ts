export const GAME_NAME = 'Throttle';

export const MODE_LABELS = {
  rookie: 'AUTO',
  pro: 'MANUAL',
} as const;

export function getModeLabel(mode: 'rookie' | 'pro'): 'AUTO' | 'MANUAL' {
  return MODE_LABELS[mode];
}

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
  minClutchToShift: 0.5,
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
  rookieThrottleClutchMax: 1,
  rookieLaunchRpm: 6000,
} as const;

export const BRAKES = {
  frontTorqueNm: 650,
  rearTorqueNm: 300,
} as const;

export const SKILLS = {
  wheelieSpeedMetersPerSecond: 1.5,
  wheelieDurationSeconds: 0.3,
  nosieSpeedMetersPerSecond: 1.5,
  nosieDurationSeconds: 0.3,
  flipRotationRad: Math.PI * 1.75,
  cleanLandingAirSeconds: 0.35,
  cleanLandingAngleRad: 0.35,
} as const;

export const RUN_RULES = {
  maxRunSeconds: 60,
  crashRespawnDelaySeconds: 1.1,
  finishAutoBrake: 0.82,
} as const;

/**
 * Start lights (docs/DESIGN.md): red lights come on one by one, a random hold, then green.
 * The clock starts at green. The random hold is the only randomness allowed near a run;
 * main.ts supplies it, so the simulation itself stays deterministic.
 */
export const START_LIGHTS = {
  lightCount: 3,
  /** The red lights come on evenly over this time (0, 0.4, 0.8 s for 3 lights). */
  buildSeconds: 1.2,
  /** Random wait after the build-up before green. */
  minHoldSeconds: 1.0,
  maxHoldSeconds: 2.5,
  /** Going before green: added to the clock at green. */
  falseStartPenaltySeconds: 0.5,
  /** "Going" = throttle above this, with the clutch out in Manual (clutch input below goClutchMax). */
  goThrottle: 0.05,
  goClutchMax: 0.5,
} as const;

/**
 * Boost: fires on the boost button in both modes (keyboard Shift / B, controller B) when the
 * meter is full. Starts each run full, refills slowly over time and faster from wheelies,
 * clean landings and Manual upshifts near the redline.
 */
export const BOOST = {
  capacity: 100,
  /** Charge at the start of every run, so the first press always works. */
  startingCharge: 100,
  /** Slow background refill, so every rider gets boosts without stunts (20 s to full). */
  passivePerSecond: 5,
  /** While a wheelie is held. */
  wheeliePerSecond: 22,
  cleanLanding: 20,
  /** Manual upshift with the engine at or above this fraction of the redline. */
  redlineShiftFraction: 0.88,
  redlineShift: 15,
  /** Extra drive while boosting: rear-wheel motor torque multiplier. */
  driveMultiplier: 1.3,
  durationSeconds: 1.5,
} as const;

/** Ghost rider: best finished run per track and mode, replayed as a see-through bike. */
export const GHOST = {
  sampleHz: 20,
  storageKeyPrefix: 'throttle_ghost_v1',
  /** Pause-menu toggle, saved between visits. */
  enabledStorageKey: 'throttle.ghost',
  defaultEnabled: true,
  /** How see-through the ghost bike is. */
  alpha: 0.38,
  tint: 0xbfe9ff,
} as const;

export const LEADERBOARD = {
  maxNameLength: 10,
  maxEntriesPerBoard: 10,
  defaultName: 'PLAYER',
} as const;

export const ATTRACT = {
  /** Return to Attract Mode after this many seconds without input outside an active ride. */
  idleTimeoutSeconds: 15,
  /** Show a subtle countdown indicator during the final seconds before idle auto-return. */
  idleWarningSeconds: 5,
  /** Pause after the demo rider finishes a track before cycling to the next track. */
  demoFinishRestartSeconds: 1.8,
  /** Fallback cycle if the demo rider loses momentum for too long. */
  demoStuckSeconds: 3.5,
} as const;

export const SCORING = {
  pointsPerMeter: 2,
  wheelieTriggerPoints: 150,
  wheeliePointsPerSecond: 80,
  nosieTriggerPoints: 175,
  nosiePointsPerSecond: 90,
  backflipPoints: 400,
  frontflipPoints: 450,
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
  /** Target vertical world span (in meters) visible at rest; keeps the bike hero-sized at start. */
  visibleMetersHeight: 10.2,
  /** Minimum horizontal world span (in meters) on narrow/4:3 displays so forward sightlines stay clear. */
  minVisibleMetersWidth: 14.5,
  minPixelsPerMeter: 12,
  maxPixelsPerMeter: 2000,
  baseZoom: 1.0,
  /** Minimum zoom floor during big jumps so the bike stays readable while showing the full landing. */
  minZoom: 0.36,
  /** Action-mode pullback from forward speed. */
  speedZoomOut: 0.38,
  /** Extra pullback during wheelies and steep-angle stunts. */
  stuntZoomOut: 0.12,
  /** Baseline pullback when airborne before dynamic landing-fit pullback. */
  airZoomOut: 0.16,
  /** Steadier wide zoom ceiling when reduced-motion mode is active. */
  reducedMotionZoom: 0.68,
  speedForFullZoomOut: 32,
  lookAheadSeconds: 0.32,
  maxLookAheadMeters: 9.0,
  anchorScreenX: 0.30,
  anchorScreenY: 0.66,
  /** Minimum horizontal screen fraction for the bike so look-ahead never crops it off the left edge. */
  minBikeScreenX: 0.20,
  /** Usable vertical screen band (between top HUD and bottom HUD) for fitting bike + landing. */
  usableHeightFraction: 0.72,
  /** Usable horizontal screen band ahead of the bike for fitting predicted landing. */
  usableAheadFraction: 0.68,
  /** Vertical headroom above the bike center kept inside frame during jumps/stunts (meters). */
  airHeadroomMeters: 2.8,
  /** Road depth below the landing surface kept inside frame so the slope reads clearly (meters). */
  landingGroundMarginMeters: 2.6,
  /** Extra horizontal margin past the predicted landing point (meters). */
  landingAheadMarginMeters: 4.0,
  /** Brief post-landing zoom-out hold so consecutive rollers do not pump the camera. */
  airHoldSeconds: 0.38,
  smoothLambda: 8.5,
  zoomOutLambda: 6.5,
  zoomInLambda: 2.2,
  reducedMotionZoomLambda: 2.0,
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
  masterScale: 0.85,
  reducedMotionScale: 0.35,
  continuousIntervalMs: 50,
  continuousDurationMs: 75,
  /** Smooth exponential response rate (1/s) for continuous motor changes. */
  smoothLambda: 14,
  /** Whisper-light continuous ceilings so high-RPM riding stays engaging, never fatiguing. */
  maxContinuousStrong: 0.06,
  maxContinuousWeak: 0.11,
  /** Warm low-to-mid RPM torque thrum that fades down at high RPM. */
  engineLowBandStrong: 0.035,
  proThumpLowBandStrong: 0.055,
  /** Subtle high-frequency engine texture before the redline shift cue. */
  engineHighBandWeak: 0.065,
  /** Soft rhythmic shift-point whisper near redline instead of a loud continuous buzz. */
  redlineCueStartRatio: 0.91,
  redlinePulseHz: 11,
  redlinePulseWeak: 0.05,
  /** Subtle grounded tire texture, brake rotor bite, and boost shimmer. */
  roadTextureMaxWeak: 0.025,
  brakeBiteStrong: 0.035,
  brakeBiteWeak: 0.045,
  boostShimmerStrong: 0.02,
  boostShimmerWeak: 0.035,
  /** Airborne damping so jumps feel weightless and landings contrast cleanly. */
  airborneScale: 0.22,
  /** Below this magnitude, stay completely silent. */
  silenceThreshold: 0.008,
  /** Discrete tactile event durations (ms). */
  shiftDurationMs: 40,
  shiftBlockedDurationMs: 55,
  boostDurationMs: 75,
  /** Start lights: soft tick per red light, firmer kick at green, buzz on a false start. */
  lightRedDurationMs: 40,
  lightGreenDurationMs: 110,
  falseStartDurationMs: 160,
  boostReadyDurationMs: 60,
  stuntDurationMs: 45,
  flipDurationMs: 85,
  checkpointDurationMs: 40,
  cleanLandingDurationMs: 75,
  landingDurationMs: 95,
  finishDurationMs: 115,
  crashDurationMs: 190,
} as const;

export const GAMEPAD = {
  /** Standard W3C Gamepad button indices (Xbox / PlayStation / Switch Pro layout). */
  buttons: {
    confirm: 0,     // A / Cross (Clutch while riding)
    back: 1,        // B / Circle (Boost while riding)
    restart: 2,     // X / Square (Consistent Restart / Race Again everywhere)
    mode: 3,        // Y / Triangle (Switch Rookie/Pro mode; Next Track on Results)
    shiftDown: 4,   // LB / L1 (Prev tab in menus)
    shiftUp: 5,     // RB / R1 (Next tab in menus)
    brake: 6,       // LT / L2
    throttle: 7,    // RT / R2
    pause: 8,       // View / Back / Select (Pause menu: open / resume)
    tracks: 9,      // Menu / Start (Toggle Tracks menu)
    mute: 11,       // R3 / Right Stick Click (Toggle SFX mute)
    dpadUp: 12,
    dpadDown: 13,
    dpadLeft: 14,
    dpadRight: 15,
  },
  axes: {
    leftX: 0,
    leftY: 1,
  },
  rideDeadZone: 0.12,
  menuAxisThreshold: 0.55,
  menuRepeatDelaySeconds: 0.34,
  menuRepeatIntervalSeconds: 0.14,
} as const;

export const AUDIO = {
  masterGain: 0.85,
  engineBaseHz: 36,
  engineMaxHz: 196,
  engineFilterClosedHz: 340,
  engineFilterOpenHz: 3200,
  engineFormantMinHz: 260,
  engineFormantMaxHz: 780,
  limiterStutterHz: 23,
  // Pro mode cafe-racer single-cylinder thumper (deeper firing cadence + warm megaphone resonance)
  proEngineBaseHz: 24,
  proEngineMaxHz: 108,
  proEngineFilterClosedHz: 230,
  proEngineFilterOpenHz: 1950,
  proEngineFormantMinHz: 165,
  proEngineFormantMaxHz: 460,
  proLimiterStutterHz: 16,
  proThumpIdleHz: 7.5,
  proThumpMaxHz: 29,
  decelPopMinRpm: 7200,
  proDecelPopMinRpm: 5600,
  decelPopThrottleDrop: 0.45,
  decelPopCooldownSeconds: 0.22,
  windSpeedReference: 38,
  tireSpeedReference: 32,
  maxTotalVoices: 20,
  musicBpm: 128,
  musicBaseGain: 0.24,
  effectDurationSeconds: 0.22,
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
  fonts: {
    display: '"Chakra Petch", sans-serif',
    mono: '"JetBrains Mono", monospace',
  },
  hud: {
    referenceWidth: 1920,
    referenceHeight: 1080,
    minScale: 0.2,
    maxScale: 8.0,
    safeInsetXFraction: 0.024,
    safeInsetYFraction: 0.028,
    minSafeInsetX: 24,
    minSafeInsetY: 20,
    tachSegmentCount: 28,
    /** Sweep from lower-left (145 deg) clockwise over top to lower-right (345 deg) in canvas degrees. */
    tachStartDeg: 145,
    tachEndDeg: 345,
    tachOuterRadius: 112,
    tachInnerRadius: 90,
    tachRedlineThreshold: 0.86,
    tachPowerbandThreshold: 0.68,
    shiftLightCount: 5,
    shiftLightStartRatio: 0.78,
  },
  background: 0x06101f,
} as const;
/** Big background track name shown while the bike waits on the start line. Visual only. */
export const TRACK_TITLE = {
  /** Vertical centre of the title as a fraction of screen height (bike sits at CAMERA.anchorScreenY). */
  centerScreenY: 0.34,
  /** Font sizes in 1920x1080 reference pixels; scaled with the HUD scale. */
  nameFontSize: 210,
  kickerFontSize: 30,
  nameLetterSpacing: 14,
  kickerLetterSpacing: 10,
  /** Never wider than this fraction of the screen. */
  maxWidthFraction: 0.9,
  /** Peak opacity of the whole title so it reads as background, not HUD. */
  peakAlpha: 0.92,
  fadeInSeconds: 0.35,
  fadeOutSeconds: 0.6,
  kicker: 'NOW RIDING',
} as const;

/** Start-of-run control hints under the track title. Visual only. */
export const CONTROLS_HINT = {
  /** Vertical centre of the hint row as a fraction of screen height. */
  centerScreenY: 0.585,
  fadeInSeconds: 0.3,
  /** Slow fade that starts the moment the rider moves off the start line. */
  fadeOutSeconds: 2.0,
  /** Font sizes in 1920x1080 reference pixels; scaled with the HUD scale. */
  keyFontSize: 26,
  labelFontSize: 20,
  promptFontSize: 24,
  /** AUTO / MANUAL tag above the controls, and its one-line explanation. */
  modeTitleFontSize: 30,
  /** Start lights drawn in the prompt row. */
  lightRadius: 17,
  lightGap: 12,
  lightRed: 0xff2b3a,
  lightGreen: 0x35ff7a,
  lightOff: 0x1a2a40,
  modeDetailFontSize: 21,
  /** Never wider than this fraction of the screen. */
  maxWidthFraction: 0.92,
} as const;

/** Master volume slider. 0 is silent, 1 is the full AUDIO.masterGain. */
export const VOLUME = {
  defaultLevel: 0.8,
  /** One press of left/right (pause menu) or -/= (keyboard) moves the volume by this much. */
  step: 0.1,
  storageKey: 'throttle.volume',
} as const;

/** Second-screen leaderboard (leaderboard.html) for a booth TV or second monitor. */
export const SECOND_SCREEN = {
  /** Seconds each track tab stays up before rotating to the next. */
  rotateSeconds: 10,
  /** Entries listed per mode on each tab. */
  rows: 5,
  /** Window name, so the button focuses an already-open board instead of opening another. */
  windowName: 'throttle-second-screen',
  windowFeatures: 'popup,width=1280,height=720',
} as const;

/**
 * Website build (GitHub Pages, branch deploy-github-pages): there is no server, so the
 * leaderboard and ghost runs live only in each visitor's localStorage. This says so on the
 * front screen, the Top 5 board, the results screen and the second screen.
 * Set `enabled` to false for a booth build that doesn't need it.
 */
export const LOCAL_SAVE_NOTICE = {
  enabled: true,
  /** Front screen, Top 5 board and second screen. */
  full: 'SCORES AND GHOST RUNS ARE SAVED ONLY IN THIS BROWSER',
  /** Results screen, next to the name entry. */
  results: 'YOUR SCORE AND GHOST ARE SAVED ONLY IN THIS BROWSER',
} as const;

/** Finish-line celebration: confetti cannons + fireworks with firecracker crackle. Visual only. */
export const CELEBRATION = {
  /** Wait this long after crossing the line before the results screen covers the show. */
  resultsDelaySeconds: 2.4,
  /** A timeout has no celebration, so its results open sooner. */
  timeoutResultsDelaySeconds: 0.75,
  confettiCount: 220,
  reducedConfettiCount: 70,
  /** Confetti cannon launch speed range, in 1080p reference pixels per second. */
  confettiSpeedMin: 1500,
  confettiSpeedMax: 2250,
  confettiGravity: 1250,
  /** Fireworks launched over the first part of the show. */
  fireworkCount: 6,
  reducedFireworkCount: 3,
  fireworkSpanSeconds: 1.9,
  sparksPerBurst: 46,
  /** Burst radius driver: spark speed range in reference pixels per second. */
  sparkSpeedMin: 230,
  sparkSpeedMax: 430,
  sparkLifeSeconds: 1.35,
  /** Firecracker twinkles after each burst. */
  cracklesPerBurst: 14,
} as const;

/**
 * Manual (Pro) mode wears neon red so it reads differently from Auto's blue at a glance:
 * bike accents, rider suit and helmet, visor tint, headlight and exhaust flame.
 * Each blue in the shared SVG art maps to a red of similar brightness.
 */
export const MANUAL_STYLE = {
  /** Main neon red, also used for the headlight, wheel blur and the start-line mode tag. */
  accent: 0xff1f45,
  /** Blue (Auto) colour in the SVG art -> neon red (Manual). Upper-case #RRGGBB. */
  svgRecolor: {
    '#00AEEF': '#FF1F45', // main accent
    '#0082C8': '#C4102F', // suit shade
    '#006FA6': '#A50D29', // deep accent
    '#22C8FF': '#FF4D68', // highlight
    '#38D4FF': '#FF5A72',
    '#56D4FF': '#FF6F84',
    '#8CE8FF': '#FFA3B1', // pale glint
    '#0B2A4A': '#3A0A16', // visor mid-tint
  },
  /** Extra swaps for the exhaust flame only: amber body turns hot orange-red. */
  flameRecolor: {
    '#FFB547': '#FF5A3D',
  },
} as const;

/**
 * Exhaust flame while boost burns, in both modes: Auto's blue outer flame wrapped round
 * Manual's neon-red body, so a boost looks different from either mode's normal flame.
 */
export const BOOST_FLAME_STYLE = {
  flameRecolor: {
    '#00AEEF': '#00AEEF', // outer flame stays Auto blue
    '#FFB547': '#FF1F45', // body turns Manual neon red
  },
  /** Flame length and thickness multipliers while boosting. */
  lengthScale: 1.35,
  thicknessScale: 1.2,
} as const;

/** Auto mode accent, for the start-line mode tag. */
export const AUTO_STYLE = {
  accent: 0x00aeef,
} as const;

/** F1 debug / telemetry panel (drawing only). */
export const DEBUG_PANEL = {
  /** Panel width in 1920x1080 reference pixels; it scales with the HUD. */
  width: 360,
  /** Text and bars refresh this often, so numbers are readable and cheap. */
  updateHz: 8,
  /** Frames kept for FPS, 1% low and the frame-time graph. */
  historyFrames: 240,
  /** Frames shown in the graph. */
  graphFrames: 120,
  /** Browsers don't report the refresh rate, so it's estimated and snapped to one of these. */
  commonRefreshRates: [30, 50, 60, 75, 90, 100, 120, 144, 165, 180, 200, 240, 360] as const,
  /** Snap when within this fraction of a common rate. */
  refreshSnapTolerance: 0.04,
  /** Gaps longer than this (tab hidden, breakpoint) are ignored. */
  maxFrameMs: 250,
  colors: {
    good: 0x35ff7a,
    warn: 0xffb547,
    bad: 0xff2b3a,
  },
} as const;
