import * as planck from 'planck';
import { BIKE } from '../config';

export interface BikeParts {
  frame: planck.Body;
  torsoFixture: planck.Fixture;
  headFixture: planck.Fixture;
  rearWheel: planck.Body;
  frontWheel: planck.Body;
  rearWheelFixture: planck.Fixture;
  frontWheelFixture: planck.Fixture;
  rearJoint: planck.WheelJoint;
  frontJoint: planck.WheelJoint;
}

export interface GroundContactState {
  rearWheel: boolean;
  frontWheel: boolean;
  headOrTorso: boolean;
}

export function createBike(
  world: planck.World,
  spawnPosition: { readonly x: number; readonly y: number } = BIKE.spawnPosition,
): BikeParts {
  const origin = spawnPosition;
  const frame = world.createBody({
    type: 'dynamic',
    position: new planck.Vec2(origin.x, origin.y),
    angularDamping: BIKE.angularDamping,
  });
  frame.createFixture(new planck.BoxShape(BIKE.frameHalfWidth, BIKE.frameHalfHeight), {
    density: BIKE.frameDensity,
    friction: BIKE.frameFriction,
    filterGroupIndex: -1,
    userData: 'frame',
  });

  const torsoFixture = frame.createFixture(
    new planck.BoxShape(BIKE.torsoHalfWidth, BIKE.torsoHalfHeight, BIKE.torsoOffset, BIKE.torsoAngle),
    {
      density: BIKE.torsoDensity,
      friction: BIKE.torsoFriction,
      filterGroupIndex: -1,
      userData: 'torso',
    },
  );
  const headFixture = frame.createFixture(
    new planck.CircleShape(new planck.Vec2(BIKE.headOffset.x, BIKE.headOffset.y), BIKE.headRadius),
    {
      isSensor: true,
      filterGroupIndex: -1,
      userData: 'head',
    },
  );

  const rearWheel = createWheel(world, frame, BIKE.rearWheelOffset, 'rear-wheel');
  const frontWheel = createWheel(world, frame, BIKE.frontWheelOffset, 'front-wheel');
  const rearJoint = createWheelJoint(world, frame, rearWheel.body, BIKE.rearWheelOffset, { x: 0, y: 1 }, BIKE.rearSuspensionHz, BIKE.rearSuspensionDamping, true);
  const frontJoint = createWheelJoint(world, frame, frontWheel.body, BIKE.frontWheelOffset, BIKE.frontSuspensionAxis, BIKE.frontSuspensionHz, BIKE.frontSuspensionDamping, false);

  return {
    frame,
    torsoFixture,
    headFixture,
    rearWheel: rearWheel.body,
    frontWheel: frontWheel.body,
    rearWheelFixture: rearWheel.fixture,
    frontWheelFixture: frontWheel.fixture,
    rearJoint,
    frontJoint,
  };
}

export function readGroundContacts(world: planck.World): GroundContactState {
  const state: GroundContactState = { rearWheel: false, frontWheel: false, headOrTorso: false };
  for (let contact = world.getContactList(); contact; contact = contact.getNext()) {
    if (!contact.isTouching()) continue;
    const a = contact.getFixtureA().getUserData();
    const b = contact.getFixtureB().getUserData();
    if (a !== 'ground' && b !== 'ground') continue;
    const part = a === 'ground' ? b : a;
    if (part === 'rear-wheel') state.rearWheel = true;
    if (part === 'front-wheel') state.frontWheel = true;
    if (part === 'head' || part === 'torso') state.headOrTorso = true;
  }
  return state;
}

export function applyBrakeTorque(
  wheel: planck.Body,
  chassis: planck.Body,
  brake: number,
  maxTorque: number,
  deltaSeconds: number,
): void {
  const angularVelocity = wheel.getAngularVelocity();
  if (angularVelocity === 0 || brake <= 0) return;
  const torqueNeededToStop = Math.abs(angularVelocity) * wheel.getInertia() / deltaSeconds;
  const torqueMagnitude = Math.min(maxTorque * brake, torqueNeededToStop);
  const torque = Math.sign(-angularVelocity) * torqueMagnitude;
  wheel.applyTorque(torque, true);
  chassis.applyTorque(-torque, true);
}

function createWheel(
  world: planck.World,
  frame: planck.Body,
  offset: { x: number; y: number },
  tag: string,
): { body: planck.Body; fixture: planck.Fixture } {
  const position = frame.getPosition();
  const body = world.createBody({
    type: 'dynamic',
    position: new planck.Vec2(position.x + offset.x, position.y + offset.y),
  });
  const fixture = body.createFixture(new planck.CircleShape(BIKE.wheelRadius), {
    density: BIKE.wheelDensity,
    friction: BIKE.wheelFriction,
    filterGroupIndex: -1,
    userData: tag,
  });
  return { body, fixture };
}

function createWheelJoint(
  world: planck.World,
  frame: planck.Body,
  wheel: planck.Body,
  anchor: { x: number; y: number },
  axis: { x: number; y: number },
  frequencyHz: number,
  dampingRatio: number,
  enableMotor: boolean,
): planck.WheelJoint {
  const joint = new planck.WheelJoint({
    bodyA: frame,
    bodyB: wheel,
    localAnchorA: new planck.Vec2(anchor.x, anchor.y),
    localAnchorB: new planck.Vec2(0, 0),
    localAxisA: new planck.Vec2(axis.x, axis.y),
    frequencyHz,
    dampingRatio,
    enableMotor,
    maxMotorTorque: 0,
    motorSpeed: 0,
  });
  world.createJoint(joint);
  return joint;
}