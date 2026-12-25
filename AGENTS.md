# Project rules

A browser motorcycle time trial that fans play with a controller at an event booth. Read these before changing anything:

- `docs/DESIGN.md`: what we're building and how it looks
- `docs/PHYSICS.md`: how the bike must ride, with starting numbers

## Stack

TypeScript in strict mode, Vite, PixiJS 8 for drawing, Planck.js for physics, Vitest for tests. Ask before adding any other dependency.

## Commands

- `npm run dev`: start the game
- `npm test`: run the tests
- `npm run build`: type check and production build

## Code rules

- Keep the simulation (engine, bike, course, run rules) free of drawing, sound and browser code, so it can be tested on its own.
- Physics runs at a fixed 1/120 s step. Frame rate must never change a result.
- Randomness is for visuals, sound and the start-light delay only. It must never affect the bike, course or score.
- The game works offline: no CDN links and no network calls while playing.
- Keep tuning numbers together in named constants.

## Assets and brands

- No real logos or names from Cloud9, JetBrains, Riot or any sponsor in the game. Use placeholders.
- Draw art in code where possible. Any font, sound or image needs a license that allows a public repo. Record it in `docs/CREDITS.md`.
- To change sponsors (made-up or real), follow `docs/SPONSORS.md`.

## Skills

Read the matching SKILL.md in .agents/skills/ before starting:
- pixijs: any drawing code
- level-design: the course
- game-feel: effects, impact, landings and crashes
- web-game-playtest: testing the game in a browser

Some examples use Godot or Unity. Apply the idea with PixiJS and Planck.js. If a skill disagrees with this file or the docs folder, this project's files win.

## Finishing a task

1. `npm test` and `npm run build` both pass.
2. Say what you couldn't check yourself, such as controller feel, rumble or sound.
3. Add a row to `docs/BUILD_LOG.md`. Name the tool and agent that did the work, and leave the "person" column for the developer.
4. Don't commit. The developer reviews and commits, with no AI co-author lines.
