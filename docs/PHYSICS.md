# How the bike rides

These numbers come from a working prototype (Planck.js, 1/120 s step, 8 velocity and 3 position iterations). Start from them, then tune by riding. Units are metres, kilograms, seconds and N·m. The bike faces +x and gravity is -10.

## Body

| Part | Shape, relative to the chassis centre | Density | Friction |
|---|---|---|---|
| Frame | Box, half-size 0.70 x 0.16 | 310 | 0.5 |
| Rider torso | Box, half-size 0.14 x 0.30, at (-0.15, 0.55), angle -0.3 rad | 450 | 0.6 |
| Head | Circle, radius 0.13, at (0, 0.98), sensor | 0 | - |
| Wheels | Circle, radius 0.32, at (-0.68, -0.22) and (0.72, -0.22) | 37 | 1.15 |

- All bike parts share one negative collision group. Ground friction is 0.9. Chassis angular damping is 0.3.
- Wheels hang on wheel joints. Rear: axis (0, 1), 3.8 Hz, damping 0.8. Front: axis (-0.3, 1) normalized, 3.6 Hz, damping 0.75.
- A crash is the head or torso touching the ground.

## Engine and gears

- Idle 1300 rpm, redline 11500, limiter cuts at 12000 and returns at 11550, stall below 650.
- Full-throttle torque: 20 at 800 rpm, rising smoothly to 42 at 9000, then falling in a line to 33 at 12000.
- Engine braking torque: `2 + rpm * 0.0011`, scaled by how closed the throttle is.
- Gears 1-6: 2.65, 1.95, 1.55, 1.30, 1.12, 1.00. Final drive 8.6. A shift cuts power for 0.11 s.
- Engine inertia 0.07. A slipping clutch passes up to 110 in Pro and 55 in Rookie.
- The clutch counts as locked when it's fully engaged and the two sides are within 15 rad/s.

**Drive the rear wheel with the joint's motor** (a target speed plus a torque limit). Pushing raw torque through these gear ratios makes the simulation unstable.

## Rookie and Pro

- **Rookie:** shifts up near 11000 rpm and down near 4300. The clutch is automatic and it can't stall. If the front wheel is up and the bike is pitched more than 0.55 rad from the slope, throttle drops to 25%.
- **Pro:** starts in 1st with the clutch held by the player at the lights. Letting the clutch out with too few revs stalls the engine, and holding the clutch for 0.5 s restarts it.

## Rider and brakes

- Lean is a torque on the chassis: 360 on the ground, 520 in the air.
- Full brake: 650 front, 300 rear, with the equal and opposite torque on the chassis. Never let braking reverse a wheel's spin.

## Skills

- **Wheelie:** rear wheel down, front up, moving faster than 1.5 m/s, for longer than 0.3 s.
- **Clean landing:** more than 0.35 s in the air, landing within 0.35 rad of the slope.

## What the prototype showed

- Full throttle in Rookie reached 144 km/h in about 150 m and took off over a crest.
- Dropping the clutch at high revs doesn't lift the front wheel unless the rider also leans back.
- Holding full throttle and full lean back flips the bike in about a second. Lean torque may need to come down.
- Sound, rumble and controller feel still need checking by a person.
