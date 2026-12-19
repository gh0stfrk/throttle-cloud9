Read AGENTS.md, docs/DESIGN.md and docs/PHYSICS.md. First, tell me your plan in a few lines and anything in those files that conflicts or is unclear.

Then set up the project and build the riding only:

- Vite, TypeScript, PixiJS, Planck.js and Vitest, with the npm scripts listed in AGENTS.md.
- The engine, clutch, gearbox and bike from docs/PHYSICS.md, in both Rookie and Pro.
- Controller and keyboard input, with rumble that follows the engine, landings and crashes.
- Engine sound generated with the Web Audio API: pitch follows rpm and the tone opens up with throttle. Add shift, landing and crash sounds.
- A test course with hills and ramps, a follow camera that zooms out with speed, and simple shapes for art.
- A debug panel, toggled with F1, showing speed, rpm, gear, clutch, lean and which wheels touch the ground.
- A restart key (R) and a key to switch modes (M), for testing.

Don't build menus, scoring or final art yet.

Write tests for the engine and gearbox (limiter, stall, automatic shifting), and one that rides the same recorded inputs twice and gets exactly the same result.
