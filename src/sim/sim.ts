import * as planck from 'planck';
import { BIKE, BRAKES, PHYSICS, RIDER, SKILLS } from '../config';
import { calculateDrivetrain } from './drivetrain';
import { createEngineState, stepEngine, type EngineState } from './engine';
import { createGearboxState, stepGearbox, type GearboxState } from './gearbox';
import { clampInput, NEUTRAL_INPUT, type InputState, type RideMode } from './input';
import { applyBrakeTorque, createBike, readGroundContacts, type BikeParts, type GroundContactState } from './bike';
import { courseSlopeAt, COURSE_POINTS } from './course';

export type SimulationEvent = 'shift' | 'landing' | 'cleanLanding' | 'crash' | 'wheelie';

export interface SimulationSnapshot {
  mode: RideMode;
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
}

export class Simulation {
  world: planck.World;
  bike: BikeParts;
  mode: RideMode;
  engine: EngineState;
  gearbox: GearboxState;
  events: SimulationEvent[] = [];
  contacts: GroundContactState = { rearWheel: false, frontWheel: false, headOrTorso: false };
  crashed = false;
  wheelie = false;
  simTimeSeconds = 0;
  private clutchEngagement = 1;
  private airTimeSeconds = 0;
  private wheelieTimeSeconds = 0;
  private wasAirborne = false;

  constructor(mode: RideMode = 'rookie') {
    this.mode = mode;
    this.world = planck.World({ gravity: new planck.Vec2(PHYSICS.gravity.x, PHYSICS.gravity.y) });
    this.createCourse();
    this.bike = createBike(this.world);
    this.engine = createEngineState();
    this.gearbox = createGearboxState();
  }

  step(rawInput: InputState = NEUTRAL_INPUT): void {
    const input = clampInput(rawInput);
    this.events = [];
    const dt = PHYSICS.stepSeconds;
    this.contacts = readGroundContacts(this.world);

    const gearChange = stepGearbox(this.gearbox, {
      mode: this.mode,
      rpm: this.engine.rpm,
      shiftUp: input.shiftUp,
      shiftDown: input.shiftDown,
      deltaSeconds: dt,
    });
    this.gearbox = gearChange.state;
    if (gearChange.shifted) this.events.push('shift');

    const position = this.bike.frame.getPosition();
    const velocity = this.bike.frame.getLinearVelocity();
    const speed = Math.hypot(velocity.x, velocity.y);
    const relativePitch = wrapAngle(this.bike.frame.getAngle() - courseSlopeAt(position.x));
    const limitRookieThrottle = this.mode === 'rookie'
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
    this.updateContactsAndSkills();
  }

  restart(): void {
    const mode = this.mode;
    this.world = planck.World({ gravity: new planck.Vec2(PHYSICS.gravity.x, PHYSICS.gravity.y) });
    this.createCourse();
    this.bike = createBike(this.world);
    this.engine = createEngineState();
    this.gearbox = createGearboxState();
    this.events = [];
    this.contacts = { rearWheel: false, frontWheel: false, headOrTorso: false };
    this.crashed = false;
    this.wheelie = false;
    this.simTimeSeconds = 0;
    this.airTimeSeconds = 0;
    this.wheelieTimeSeconds = 0;
    this.wasAirborne = false;
    this.clutchEngagement = 1;
    this.mode = mode;
  }

  switchMode(): void {
    this.mode = this.mode === 'rookie' ? 'pro' : 'rookie';
    this.restart();
  }

  getSnapshot(): SimulationSnapshot {
    const position = this.bike.frame.getPosition();
    const velocity = this.bike.frame.getLinearVelocity();
    return {
      mode: this.mode,
      position: { x: position.x, y: position.y },
      velocity: { x: velocity.x, y: velocity.y },
      angle: this.bike.frame.getAngle(),
      speed: Math.hypot(velocity.x, velocity.y),
      rpm: this.engine.rpm,
      gear: this.gearbox.gear,
      clutch: this.clutchEngagement,
      lean: wrapAngle(this.bike.frame.getAngle() - courseSlopeAt(position.x)),
      rearWheelAngle: this.bike.rearWheel.getAngle(),
      frontWheelAngle: this.bike.frontWheel.getAngle(),
      rearWheelGrounded: this.contacts.rearWheel,
      frontWheelGrounded: this.contacts.frontWheel,
      stalled: this.engine.stalled,
      crashed: this.crashed,
      wheelie: this.wheelie,
    };
  }

  private createCourse(): void {
    const ground = this.world.createBody();
    for (let index = 0; index < COURSE_POINTS.length - 1; index += 1) {
      const start = COURSE_POINTS[index];
      const end = COURSE_POINTS[index + 1];
      const edge = new planck.EdgeShape(new planck.Vec2(start.x, start.y), new planck.Vec2(end.x, end.y));
      if (index > 0) edge.setPrevVertex(new planck.Vec2(COURSE_POINTS[index - 1].x, COURSE_POINTS[index - 1].y));
      if (index + 2 < COURSE_POINTS.length) edge.setNextVertex(new planck.Vec2(COURSE_POINTS[index + 2].x, COURSE_POINTS[index + 2].y));
      ground.createFixture(edge, { friction: BIKE.groundFriction, userData: 'ground' });
    }
  }

  private updateContactsAndSkills(): void {
    this.contacts = readGroundContacts(this.world);
    const airborne = !this.contacts.rearWheel && !this.contacts.frontWheel;
    const position = this.bike.frame.getPosition();
    const speed = this.bike.frame.getLinearVelocity();
    const movingFastEnough = Math.hypot(speed.x, speed.y) > SKILLS.wheelieSpeedMetersPerSecond;
    const isWheelie = this.contacts.rearWheel && !this.contacts.frontWheel && movingFastEnough;
    this.wheelieTimeSeconds = isWheelie ? this.wheelieTimeSeconds + PHYSICS.stepSeconds : 0;
    const wheelieNow = this.wheelieTimeSeconds >= SKILLS.wheelieDurationSeconds;
    if (wheelieNow && !this.wheelie) this.events.push('wheelie');
    this.wheelie = wheelieNow;

    if (airborne) this.airTimeSeconds += PHYSICS.stepSeconds;
    if (this.wasAirborne && !airborne) {
      this.events.push('landing');
      const pitch = wrapAngle(this.bike.frame.getAngle() - courseSlopeAt(position.x));
      if (this.airTimeSeconds > SKILLS.cleanLandingAirSeconds && Math.abs(pitch) <= SKILLS.cleanLandingAngleRad) {
        this.events.push('cleanLanding');
      }
      this.airTimeSeconds = 0;
    }
    this.wasAirborne = airborne;

    if (this.contacts.headOrTorso && !this.crashed) this.events.push('crash');
    this.crashed ||= this.contacts.headOrTorso;
  }
}

function wrapAngle(angle: number): number {
  return Math.atan2(Math.sin(angle), Math.cos(angle));
}