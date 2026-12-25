import * as planck from 'planck';
import { BIKE, BRAKES, PHYSICS, RIDER, RUN_RULES, SCORING, SKILLS } from '../config';
import { calculateDrivetrain } from './drivetrain';
import { createEngineState, stepEngine, type EngineState } from './engine';
import { createGearboxState, stepGearbox, type GearboxState } from './gearbox';
import { clampInput, NEUTRAL_INPUT, type InputState, type RideMode } from './input';
import { applyBrakeTorque, createBike, readGroundContacts, type BikeParts, type GroundContactState } from './bike';
import {
  courseHeightAt,
  courseSlopeAt,
  DEFAULT_TRACK_ID,
  getNextTrackId,
  getTrack,
  sampleLoopPoints,
  type TrackDefinition,
  type TrackId,
} from './course';
import { computeScoreBreakdown, type ScoreBreakdown } from './scoring';

export type SimulationEvent =
  | 'shift'
  | 'shiftBlocked'
  | 'landing'
  | 'cleanLanding'
  | 'crash'
  | 'wheelie'
  | 'nosie'
  | 'backflip'
  | 'frontflip'
  | 'checkpoint'
  | 'finish'
  | 'timeout';

export type RunStatus = 'racing' | 'finished' | 'timeout';

type LoopPhase = 'entry' | 'upper' | 'exit' | 'done';

interface LoopRuntime {
  readonly centerX: number;
  readonly baseY: number;
  readonly radius: number;
  phase: LoopPhase;
  readonly entryFixtures: planck.Fixture[];
  readonly topFixtures: planck.Fixture[];
  readonly exitFixtures: planck.Fixture[];
}

export interface SimulationSnapshot {
  mode: RideMode;
  trackId: TrackId;
  trackName: string;
  trackFinishX: number;
  runStatus: RunStatus;
  runTimeSeconds: number;
  finishTimeSeconds: number;
  score: number;
  scoreBreakdown: ScoreBreakdown;
  checkpointsPassed: number;
  cleanLandings: number;
  wheelies: number;
  nosies: number;
  backflips: number;
  frontflips: number;
  crashCount: number;
  position: { x: number; y: number };
  velocity: { x: number; y: number };
  angle: number;
  speed: number;
  rpm: number;
  gear: number;
  clutch: number;
  lean: number;
  rearWheelAngle: number;
  frontWheelAngle: number;
  rearWheelGrounded: boolean;
  frontWheelGrounded: boolean;
  stalled: boolean;
  crashed: boolean;
  wheelie: boolean;
  nosie: boolean;
}

export class Simulation {
  world: planck.World;
  bike: BikeParts;
  mode: RideMode;
  track: TrackDefinition;
  engine: EngineState;
  gearbox: GearboxState;
  events: SimulationEvent[] = [];
  contacts: GroundContactState = { rearWheel: false, frontWheel: false, headOrTorso: false };
  crashed = false;
  wheelie = false;
  nosie = false;
  simTimeSeconds = 0;
  runStatus: RunStatus = 'racing';
  runTimeSeconds = 0;
  finishTimeSeconds = 0;

  private runStarted = false;
  private clutchEngagement = 1;
  private airTimeSeconds = 0;
  private airRotationRad = 0;
  private prevFrameAngle = 0;
  private wheelieTimeSeconds = 0;
  private nosieTimeSeconds = 0;
  private wasAirborne = false;
  /**
   * True from a spawn or respawn until the wheels first touch the road. The bike is
   * placed above the course, and that drop must not score as a jump or clean landing.
   */
  private settlingAfterSpawn = true;
  private crashRespawnTimer = 0;

  // Score & run tracking
  private maxDistanceMeters = 0;
  private wheelieCount = 0;
  private totalWheelieSeconds = 0;
  private nosieCount = 0;
  private totalNosieSeconds = 0;
  private backflipCount = 0;
  private frontflipCount = 0;
  private cleanLandingCount = 0;
  private cleanLandingStreak = 0;
  private cleanLandingComboPoints = 0;
  private checkpointsPassed = 0;
  private lastCheckpointX: number;
  private crashCount = 0;
  private loops: LoopRuntime[] = [];

  constructor(mode: RideMode = 'rookie', trackId: TrackId = DEFAULT_TRACK_ID) {
    this.mode = mode;
    this.track = getTrack(trackId);
    this.lastCheckpointX = BIKE.spawnPosition.x;
    this.world = planck.World({ gravity: new planck.Vec2(PHYSICS.gravity.x, PHYSICS.gravity.y) });
    this.createCourse();
    this.bike = createBike(this.world);
    this.engine = createEngineState();
    this.gearbox = createGearboxState();
  }

  step(rawInput: InputState = NEUTRAL_INPUT): void {
    const clampedInput = clampInput(rawInput);
    const input: InputState = this.runStatus === 'racing'
      ? clampedInput
      : {
        ...NEUTRAL_INPUT,
        brake: RUN_RULES.finishAutoBrake,
      };

    this.events = [];
    const dt = PHYSICS.stepSeconds;
    this.contacts = readGroundContacts(this.world);

    if (
      this.runStatus === 'racing'
      && !this.runStarted
      && (input.throttle > 0.02 || this.bike.frame.getPosition().x >= this.track.startX)
    ) {
      this.runStarted = true;
    }

    const gearChange = stepGearbox(this.gearbox, {
      mode: this.mode,
      rpm: this.engine.rpm,
      clutch: input.clutch,
      shiftUp: input.shiftUp,
      shiftDown: input.shiftDown,
      deltaSeconds: dt,
    });
    this.gearbox = gearChange.state;
    if (gearChange.shifted) this.events.push('shift');
    else if (gearChange.blockedByClutch) this.events.push('shiftBlocked');

    const position = this.bike.frame.getPosition();
    const velocity = this.bike.frame.getLinearVelocity();
    const speed = Math.hypot(velocity.x, velocity.y);
    const inActiveLoop = this.updateLoops(position);
    const relativePitch = wrapAngle(this.bike.frame.getAngle() - courseSlopeAt(position.x, this.track.points));
    const limitRookieThrottle = this.mode === 'rookie'
      && !inActiveLoop
      && !this.contacts.frontWheel
      && Math.abs(relativePitch) > RIDER.rookieAirLeanThresholdRad;
    const throttle = limitRookieThrottle ? Math.min(input.throttle, RIDER.rookieAirLeanThrottle) : input.throttle;
    const output = calculateDrivetrain({
      rpm: this.engine.rpm,
      gear: this.gearbox.gear,
      rearWheelAngularVelocity: this.bike.rearWheel.getAngularVelocity(),
      vehicleSpeed: speed,
      throttle,
      clutch: input.clutch,
      mode: this.mode,
      limiterActive: this.engine.limiterActive || this.engine.stalled,
      shiftCutActive: this.gearbox.shiftCutRemainingSeconds > 0,
    });

    this.bike.rearJoint.enableMotor(output.maxMotorTorque > 0);
    this.bike.rearJoint.setMotorSpeed(output.motorSpeed);
    this.bike.rearJoint.setMaxMotorTorque(output.maxMotorTorque);
    this.clutchEngagement = output.clutchEngagement;
    this.bike.frame.applyTorque(
      input.lean * (this.contacts.rearWheel || this.contacts.frontWheel ? RIDER.leanGroundTorqueNm : RIDER.leanAirTorqueNm),
      true,
    );
    applyBrakeTorque(this.bike.frontWheel, this.bike.frame, input.brake, BRAKES.frontTorqueNm, dt);
    applyBrakeTorque(this.bike.rearWheel, this.bike.frame, input.brake, BRAKES.rearTorqueNm, dt);

    this.engine = stepEngine(this.engine, {
      throttle,
      clutchEngagement: output.clutchEngagement,
      clutchLoadTorque: output.clutchLoadTorque,
      mode: this.mode,
      deltaSeconds: dt,
    });

    this.world.step(dt, PHYSICS.velocityIterations, PHYSICS.positionIterations);
    this.simTimeSeconds += dt;
    if (this.runStatus === 'racing' && this.runStarted) {
      this.runTimeSeconds += dt;
    }

    this.updateContactsAndSkills();
    this.updateRunProgress();
  }

  restart(): void {
    const mode = this.mode;
    const track = this.track;
    this.world = planck.World({ gravity: new planck.Vec2(PHYSICS.gravity.x, PHYSICS.gravity.y) });
    this.createCourse();
    this.bike = createBike(this.world);
    this.engine = createEngineState();
    this.gearbox = createGearboxState();
    this.events = [];
    this.contacts = { rearWheel: false, frontWheel: false, headOrTorso: false };
    this.crashed = false;
    this.wheelie = false;
    this.nosie = false;
    this.simTimeSeconds = 0;
    this.runStatus = 'racing';
    this.runStarted = false;
    this.runTimeSeconds = 0;
    this.finishTimeSeconds = 0;
    this.airTimeSeconds = 0;
    this.airRotationRad = 0;
    this.prevFrameAngle = 0;
    this.wheelieTimeSeconds = 0;
    this.nosieTimeSeconds = 0;
    this.wasAirborne = false;
    this.settlingAfterSpawn = true;
    this.crashRespawnTimer = 0;
    this.clutchEngagement = 1;
    this.maxDistanceMeters = 0;
    this.wheelieCount = 0;
    this.totalWheelieSeconds = 0;
    this.nosieCount = 0;
    this.totalNosieSeconds = 0;
    this.backflipCount = 0;
    this.frontflipCount = 0;
    this.cleanLandingCount = 0;
    this.cleanLandingStreak = 0;
    this.cleanLandingComboPoints = 0;
    this.checkpointsPassed = 0;
    this.lastCheckpointX = BIKE.spawnPosition.x;
    this.crashCount = 0;
    this.mode = mode;
    this.track = track;
  }

  setTrack(trackId: TrackId): void {
    this.track = getTrack(trackId);
    this.restart();
  }

  nextTrack(): TrackId {
    const nextId = getNextTrackId(this.track.id);
    this.setTrack(nextId);
    return nextId;
  }

  switchMode(): void {
    this.mode = this.mode === 'rookie' ? 'pro' : 'rookie';
    this.restart();
  }

  getScoreBreakdown(): ScoreBreakdown {
    return computeScoreBreakdown(
      {
        mode: this.mode,
        maxDistanceMeters: this.maxDistanceMeters,
        wheelieCount: this.wheelieCount,
        wheelieSeconds: this.totalWheelieSeconds,
        nosieCount: this.nosieCount,
        nosieSeconds: this.totalNosieSeconds,
        backflipCount: this.backflipCount,
        frontflipCount: this.frontflipCount,
        cleanLandingCount: this.cleanLandingCount,
        cleanLandingComboPoints: this.cleanLandingComboPoints,
        checkpointsPassed: this.checkpointsPassed,
        crashCount: this.crashCount,
        finished: this.runStatus === 'finished',
        finishTimeSeconds: this.runStatus === 'finished' ? this.finishTimeSeconds : this.runTimeSeconds,
      },
      this.track,
    );
  }

  getSnapshot(): SimulationSnapshot {
    const position = this.bike.frame.getPosition();
    const velocity = this.bike.frame.getLinearVelocity();
    const scoreBreakdown = this.getScoreBreakdown();
    return {
      mode: this.mode,
      trackId: this.track.id,
      trackName: this.track.name,
      trackFinishX: this.track.finishX,
      runStatus: this.runStatus,
      runTimeSeconds: this.runTimeSeconds,
      finishTimeSeconds: this.finishTimeSeconds,
      score: scoreBreakdown.totalPoints,
      scoreBreakdown,
      checkpointsPassed: this.checkpointsPassed,
      cleanLandings: this.cleanLandingCount,
      wheelies: this.wheelieCount,
      nosies: this.nosieCount,
      backflips: this.backflipCount,
      frontflips: this.frontflipCount,
      crashCount: this.crashCount,
      position: { x: position.x, y: position.y },
      velocity: { x: velocity.x, y: velocity.y },
      angle: this.bike.frame.getAngle(),
      speed: Math.hypot(velocity.x, velocity.y),
      rpm: this.engine.rpm,
      gear: this.gearbox.gear,
      clutch: this.clutchEngagement,
      lean: wrapAngle(this.bike.frame.getAngle() - courseSlopeAt(position.x, this.track.points)),
      rearWheelAngle: this.bike.rearWheel.getAngle(),
      frontWheelAngle: this.bike.frontWheel.getAngle(),
      rearWheelGrounded: this.contacts.rearWheel,
      frontWheelGrounded: this.contacts.frontWheel,
      stalled: this.engine.stalled,
      crashed: this.crashed,
      wheelie: this.wheelie,
      nosie: this.nosie,
    };
  }

  private createCourse(): void {
    const points = this.track.points;
    const ground = this.world.createBody();
    for (let index = 0; index < points.length - 1; index += 1) {
      const start = points[index];
      const end = points[index + 1];
      const edge = new planck.EdgeShape(new planck.Vec2(start.x, start.y), new planck.Vec2(end.x, end.y));
      if (index > 0) edge.setPrevVertex(new planck.Vec2(points[index - 1].x, points[index - 1].y));
      if (index + 2 < points.length) edge.setNextVertex(new planck.Vec2(points[index + 2].x, points[index + 2].y));
      ground.createFixture(edge, { friction: BIKE.groundFriction, userData: 'ground' });
    }

    // Solid start backstop and finish-runoff stop barrier so the bike can never fly into infinity
    const first = points[0];
    const backWall = new planck.EdgeShape(
      new planck.Vec2(first.x + 2, first.y),
      new planck.Vec2(first.x + 2, first.y + 18),
    );
    ground.createFixture(backWall, { friction: 0.4, userData: 'barrier' });

    const endY = courseHeightAt(this.track.runoffEndX, points);
    const finishBarrier = new planck.EdgeShape(
      new planck.Vec2(this.track.runoffEndX, endY),
      new planck.Vec2(this.track.runoffEndX, endY + 24),
    );
    ground.createFixture(finishBarrier, { friction: 0.5, userData: 'barrier' });

    // Vertical 360° loop ramps with phase-switched entry/exit collision arcs
    this.loops = [];
    for (const loopDef of this.track.loops ?? []) {
      const baseY = courseHeightAt(loopDef.centerX, points);
      const pts = sampleLoopPoints(loopDef, baseY);
      const segments = pts.length - 1;
      const entryFixtures: planck.Fixture[] = [];
      const topFixtures: planck.Fixture[] = [];
      const exitFixtures: planck.Fixture[] = [];

      for (let i = 0; i < segments; i += 1) {
        const start = pts[i];
        const end = pts[i + 1];
        const prev = pts[(i - 1 + segments) % segments];
        const next = pts[(i + 2) % segments];
        const edge = new planck.EdgeShape(new planck.Vec2(start.x, start.y), new planck.Vec2(end.x, end.y));
        edge.setPrevVertex(new planck.Vec2(prev.x, prev.y));
        edge.setNextVertex(new planck.Vec2(next.x, next.y));

        const midPhi = ((i + 0.5) / segments) * Math.PI * 2;
        const isExit = midPhi >= Math.PI * 1.45;
        const fixture = ground.createFixture(edge, {
          friction: BIKE.groundFriction,
          userData: 'ground',
          filterCategoryBits: 0x0001,
          filterMaskBits: isExit ? 0x0000 : 0xffff,
        });

        if (midPhi <= Math.PI * 0.55) {
          entryFixtures.push(fixture);
        } else if (midPhi < Math.PI * 1.45) {
          topFixtures.push(fixture);
        } else {
          exitFixtures.push(fixture);
        }
      }

      this.loops.push({
        centerX: loopDef.centerX,
        baseY,
        radius: loopDef.radius,
        phase: 'entry',
        entryFixtures,
        topFixtures,
        exitFixtures,
      });
    }
  }

  private updateLoops(position: { readonly x: number; readonly y: number }): boolean {
    let inActiveLoop = false;
    for (const loop of this.loops) {
      const dx = position.x - loop.centerX;
      const dy = position.y - loop.baseY;
      const withinBounds = Math.abs(dx) <= loop.radius + 1.8 && dy >= -0.8 && dy <= loop.radius * 2 + 2.5;
      let nextPhase: LoopPhase = loop.phase;

      if (loop.phase === 'entry') {
        if (withinBounds && dy >= loop.radius * 1.15) {
          nextPhase = 'upper';
        }
      } else if (loop.phase === 'upper') {
        if (dx < -loop.radius * 0.15 && dy < loop.radius * 1.05) {
          nextPhase = 'exit';
        } else if (dy < loop.radius * 0.45 && dx >= -loop.radius * 0.2) {
          // Rider dropped back down before cresting the top; reopen clean entry
          nextPhase = 'entry';
        }
      } else if (loop.phase === 'exit') {
        if (dx > loop.radius + 2.0) {
          nextPhase = 'done';
        } else if (dx < -loop.radius - 2.0) {
          nextPhase = 'entry';
        }
      } else if (loop.phase === 'done') {
        if (dx < -loop.radius - 2.0) {
          nextPhase = 'entry';
        }
      }

      if (nextPhase !== loop.phase) {
        loop.phase = nextPhase;
        this.applyLoopPhase(loop);
      }

      if (
        withinBounds
        && (
          loop.phase === 'upper'
          || loop.phase === 'exit'
          || (loop.phase === 'entry' && dx > -0.5 && dy > 0.65)
        )
      ) {
        inActiveLoop = true;
      }
    }
    return inActiveLoop;
  }

  private applyLoopPhase(loop: LoopRuntime): void {
    const entrySolid = loop.phase === 'entry' || loop.phase === 'upper';
    const topSolid = loop.phase === 'entry' || loop.phase === 'upper' || loop.phase === 'exit';
    const exitSolid = loop.phase === 'upper' || loop.phase === 'exit';

    setFixturesSolid(loop.entryFixtures, entrySolid);
    setFixturesSolid(loop.topFixtures, topSolid);
    setFixturesSolid(loop.exitFixtures, exitSolid);
  }

  private updateContactsAndSkills(): void {
    this.contacts = readGroundContacts(this.world);
    const airborne = !this.contacts.rearWheel && !this.contacts.frontWheel;
    const position = this.bike.frame.getPosition();
    const speed = this.bike.frame.getLinearVelocity();
    const linearSpeed = Math.hypot(speed.x, speed.y);
    const frameAngle = this.bike.frame.getAngle();
    const angleDelta = wrapAngle(frameAngle - this.prevFrameAngle);
    this.prevFrameAngle = frameAngle;

    const movingFastEnough = linearSpeed > SKILLS.wheelieSpeedMetersPerSecond;
    const isWheelie = this.runStatus === 'racing'
      && !this.crashed
      && this.contacts.rearWheel
      && !this.contacts.frontWheel
      && movingFastEnough;
    this.wheelieTimeSeconds = isWheelie ? this.wheelieTimeSeconds + PHYSICS.stepSeconds : 0;
    const wheelieNow = this.wheelieTimeSeconds >= SKILLS.wheelieDurationSeconds;
    if (wheelieNow && !this.wheelie) {
      this.events.push('wheelie');
      this.wheelieCount += 1;
    }
    if (wheelieNow) {
      this.totalWheelieSeconds += PHYSICS.stepSeconds;
    }
    this.wheelie = wheelieNow;

    const isNosie = this.runStatus === 'racing'
      && !this.crashed
      && this.contacts.frontWheel
      && !this.contacts.rearWheel
      && linearSpeed > SKILLS.nosieSpeedMetersPerSecond;
    this.nosieTimeSeconds = isNosie ? this.nosieTimeSeconds + PHYSICS.stepSeconds : 0;
    const nosieNow = this.nosieTimeSeconds >= SKILLS.nosieDurationSeconds;
    if (nosieNow && !this.nosie) {
      this.events.push('nosie');
      this.nosieCount += 1;
    }
    if (nosieNow) {
      this.totalNosieSeconds += PHYSICS.stepSeconds;
    }
    this.nosie = nosieNow;

    if (airborne) {
      this.airTimeSeconds += PHYSICS.stepSeconds;
      if (this.runStatus === 'racing' && !this.crashed && !this.settlingAfterSpawn) {
        this.airRotationRad += angleDelta;
        while (this.airRotationRad >= SKILLS.flipRotationRad) {
          this.airRotationRad -= Math.PI * 2;
          this.backflipCount += 1;
          this.events.push('backflip');
        }
        while (this.airRotationRad <= -SKILLS.flipRotationRad) {
          this.airRotationRad += Math.PI * 2;
          this.frontflipCount += 1;
          this.events.push('frontflip');
        }
      }
    }
    if (this.wasAirborne && !airborne && this.settlingAfterSpawn) {
      // Spawn / respawn drop: settle quietly, no landing cue and no stunt points.
      this.airTimeSeconds = 0;
      this.airRotationRad = 0;
    } else if (this.wasAirborne && !airborne) {
      this.events.push('landing');
      const pitch = wrapAngle(frameAngle - courseSlopeAt(position.x, this.track.points));
      if (
        this.runStatus === 'racing'
        && this.airTimeSeconds > SKILLS.cleanLandingAirSeconds
        && Math.abs(pitch) <= SKILLS.cleanLandingAngleRad
      ) {
        this.events.push('cleanLanding');
        this.cleanLandingCount += 1;
        this.cleanLandingComboPoints += this.cleanLandingStreak * SCORING.cleanLandingComboStep;
        this.cleanLandingStreak += 1;
      }
      this.airTimeSeconds = 0;
      this.airRotationRad = 0;
    }
    this.wasAirborne = airborne;
    if (!airborne) this.settlingAfterSpawn = false;

    if (this.contacts.headOrTorso && !this.crashed && this.runStatus === 'racing') {
      this.events.push('crash');
      this.crashed = true;
      this.crashCount += 1;
      this.cleanLandingStreak = 0;
      this.crashRespawnTimer = RUN_RULES.crashRespawnDelaySeconds;
    }

    // Auto-respawn upright at last checkpoint after crash delay (per DESIGN.md)
    if (this.crashed && this.runStatus === 'racing') {
      this.crashRespawnTimer -= PHYSICS.stepSeconds;
      if (this.crashRespawnTimer <= 0) {
        this.respawnAtLastCheckpoint();
      }
    }
  }

  private updateRunProgress(): void {
    if (this.runStatus !== 'racing') return;

    const x = this.bike.frame.getPosition().x;
    const distanceFromStart = Math.max(0, x - this.track.startX);
    if (distanceFromStart > this.maxDistanceMeters) {
      this.maxDistanceMeters = distanceFromStart;
    }

    // Checkpoints
    while (
      this.checkpointsPassed < this.track.checkpoints.length
      && x >= this.track.checkpoints[this.checkpointsPassed]
    ) {
      this.lastCheckpointX = this.track.checkpoints[this.checkpointsPassed];
      this.checkpointsPassed += 1;
      this.events.push('checkpoint');
    }

    // Finish line crossing
    if (x >= this.track.finishX) {
      this.runStatus = 'finished';
      this.finishTimeSeconds = this.runTimeSeconds;
      this.maxDistanceMeters = this.track.finishX - this.track.startX;
      this.events.push('finish');
      return;
    }

    // 60 s run time cap
    if (this.runTimeSeconds >= this.track.maxRunSeconds) {
      this.runStatus = 'timeout';
      this.finishTimeSeconds = this.track.maxRunSeconds;
      this.events.push('timeout');
    }
  }

  private respawnAtLastCheckpoint(): void {
    // Destroy old bike bodies/joints and spawn upright at the last checkpoint
    this.world.destroyJoint(this.bike.rearJoint);
    this.world.destroyJoint(this.bike.frontJoint);
    this.world.destroyBody(this.bike.rearWheel);
    this.world.destroyBody(this.bike.frontWheel);
    this.world.destroyBody(this.bike.frame);

    const respawnX = this.lastCheckpointX;
    const respawnY = courseHeightAt(respawnX, this.track.points) + 1.15;
    this.bike = createBike(this.world, { x: respawnX, y: respawnY });
    this.engine = createEngineState();
    this.gearbox = createGearboxState();
    this.crashed = false;
    this.wheelie = false;
    this.nosie = false;
    this.airTimeSeconds = 0;
    this.airRotationRad = 0;
    this.prevFrameAngle = 0;
    this.wheelieTimeSeconds = 0;
    this.nosieTimeSeconds = 0;
    this.wasAirborne = false;
    this.settlingAfterSpawn = true;
    this.crashRespawnTimer = 0;
    this.contacts = { rearWheel: false, frontWheel: false, headOrTorso: false };
    for (const loop of this.loops) {
      loop.phase = 'entry';
      this.applyLoopPhase(loop);
    }
  }
}

function setFixturesSolid(fixtures: readonly planck.Fixture[], solid: boolean): void {
  const filter = {
    groupIndex: 0,
    categoryBits: 0x0001,
    maskBits: solid ? 0xffff : 0x0000,
  };
  for (const fixture of fixtures) {
    fixture.setFilterData(filter);
  }
}

function wrapAngle(angle: number): number {
  return Math.atan2(Math.sin(angle), Math.cos(angle));
}