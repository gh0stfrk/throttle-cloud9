# Build log

A truthful record of what was built, with which tool, and what a person had to fix. It feeds the required tooling explanation and the AI workflow bonus prize, so add an entry the same day.

Screenshots and short clips of the tools at work are worth saving too.

| Date | Tool | What it did | What a person changed or decided |
|---|---|---|---|
| 2026-12-18 | Claude Code in VS Code (not a JetBrains tool) | Wrote the whole riding prototype: engine and gearbox, bike physics, sound, drawing | Chose the bike idea and the browser; tried it and asked for a stronger look |
| 2026-12-19 | Claude web chat | Helped draft the design brief | Brought the brief into the repo |
| 2026-12-19 | Claude Code in VS Code (not a JetBrains tool) | Wrote the design, physics spec and starting prompts for WebStorm | |
| 2026-12-19 | WebStorm 2026.3 / Junie (agent: Junie) | Built the Throttle riding-only foundation: project setup, physics, controls, Pixi rendering and Web Audio | |
| 2026-12-19 | WebStorm 2026.3 / Junie (agent: Junie) | Installed four agent skills (pixijs, level-design, game-feel, web-game-playtest) into `.agents/skills/` from pinned commits with their LICENSE/NOTICE files, reviewed them, added the Skills section to AGENTS.md and created docs/CREDITS.md. No game code changed | |
| 2026-12-19 | WebStorm 2026.3 / Junie (agent: Junie) | Registered the front and rear wheel joints with the physics world so engine torque reaches the road; added Rookie/Pro ride regressions and joint-count coverage | |
| 2026-12-19 | Air / Junie (agent: Junie) | Built an offline SVG asset pipeline (`src/assets/` manifest, registry, 8 standalone SVG assets, placeholder `sponsors.json`) and upgraded the renderer (`SkyLayer`, `RoadLayer`, `BikeRig`, `HudLayer`, `GameView`) to the `docs/DESIGN.md` palette with articulated suspension, drifting fairing doodles, parallax depth layers, neon speed streaks, and sticker pop-ups | |
| 2026-12-19 | Air / Junie (agent: Junie) | Added multi-frame SVG `AnimatedSprite` asset support (`exhaustFlameAnim`, `rampChevronAnim`), tightened responsive close-up camera framing with dynamic speed/airborne zoom-out, animated bike/world/sky/HUD elements, added real-time `FeedbackController` (trauma shake, overlapping-safe hit-stop, squash-and-stretch, WCAG flash cap, `[V]` reduced-motion toggle), and added headless `feedback` and `level-design` tests | |
| 2026-12-19 | Air / Junie (agent: Junie) | Fixed floating rider seating & layering in `BikeRig`, added 3 selectable tracks (`NEON SPRINT`, `SKYLINE JUMP`, `APEX RIDGE`) with finish-line detection, auto-braking runoff and stop barriers, implemented deterministic points scoring (`src/sim/scoring.ts`), built an offline `localStorage` Top 10 leaderboard (`src/platform/leaderboard.ts`) with Track Select / Leaderboard / Finish Results + 3-initials UI (`src/render/overlay-ui.ts`), and added `tests/tracks-and-scoring.test.ts` | |
| 2026-12-19 | WebStorm 2026.3 / Junie (agent: Junie) | Wrote `README.md` for judges: game overview, quick start, controls, annotated repository map, architecture diagram, test suites, docs guide, AI workflow and built/planned status | |

## Entry to copy

| Date | Tool | What it did | What a person changed or decided |
|---|---|---|---|
| YYYY-MM-DD | WebStorm / Junie / Air (name the agent) | | |
