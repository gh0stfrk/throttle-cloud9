<div align="center">

<img src="src/assets/svg/brand-logo.svg" alt="THROTTLE" width="480" />

**A side-view night-time motorcycle time trial for the browser, built for an event booth.**

Pick up a controller, twist the throttle, beat the clock.

![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)
![PixiJS](https://img.shields.io/badge/PixiJS-8-E91E63)
![Planck.js](https://img.shields.io/badge/Planck.js-physics-4CAF50)
![Vite](https://img.shields.io/badge/Vite-6-646CFF?logo=vite&logoColor=white)
![Vitest](https://img.shields.io/badge/Vitest-tested-6E9F18?logo=vitest&logoColor=white)
![Offline](https://img.shields.io/badge/works-offline-111111)

</div>

---

### Contents

- [The game in 30 seconds](#the-game-in-30-seconds)
- [Quick start](#quick-start)
- [Controls](#controls)
- [Repository map](#repository-map)
- [How the code fits together](#how-the-code-fits-together)
- [Tests](#tests)
- [Docs and prompts](#docs-and-prompts)
- [How we built it with AI](#how-we-built-it-with-ai)
- [Status](#status)
- [Credits and license](#credits-and-license)

---

### The game in 30 seconds

A fan steps up to the booth, picks a track and a mode, and rides left to right through a neon night course. Each run is capped at **60 seconds**.

| | |
|---|---|
| **Genre** | Physics-based motorcycle time trial (side view) |
| **Tracks** | `NEON SPRINT` (standard, par 32 s) · `SKYLINE JUMP` (stunt, par 38 s) · `APEX RIDGE` (pro, par 42 s) |
| **Modes** | **Rookie**: automatic gears, can't stall · **Pro**: manual gears and clutch, can stall |
| **Crashes** | The rider's head or torso touches the ground. The bike respawns at the last checkpoint and the clock keeps running |
| **Score** | Distance, stunts (wheelies, clean landings), checkpoints, finish and time bonuses, a Pro bonus and crash penalties, graded **S / A / B / C** |
| **Leaderboard** | Top 10 per track and mode, saved in the browser with 3-letter initials |
| **Look** | Bold flat night-racing style drawn in code, with a six-colour palette and no clouds anywhere |

---

### Quick start

You need **Node.js 20.19+ or 22.12+** and npm.

```bash
npm install      # install dependencies
npm run dev      # start the game (open the URL Vite prints)
npm test         # run the test suite
npm run build    # type check and production build into dist/
```

The game makes no network calls while playing. Everything, including art and sound, ships in the bundle.

---

### Controls

Every action works on both a standard gamepad (Xbox layout) and the keyboard.

| Action | Controller | Keyboard |
|---|---|---|
| Throttle | `RT` | `W` / `↑` |
| Brake | `LT` | `S` / `↓` |
| Lean back / forward | Left stick | `A` `D` / `←` `→` |
| Shift down / up *(Pro)* | `LB` / `RB` | `Q` / `E` |
| Clutch *(Pro)* | `A` | `Space` |
| Boost | `B` | `B` |

**Booth and debug keys**

| Key | Does |
|---|---|
| `R` | Restart the run |
| `M` | Switch between Rookie and Pro |
| `T` | Open track select |
| `1` `2` `3` | Jump straight to a track |
| `N` | Next track (after a run ends) |
| `L` | Open the leaderboard |
| `V` | Reduced motion (turns off screen shake and flashes) |
| `F1` | Physics and engine debug panel |
| `Esc` | Close the open panel |

> **Pro tip:** in Pro mode, hold the clutch, rev up, and ease the clutch out to launch.

---

### Repository map

```text
throttle-cloud9/
├── index.html               Page shell that mounts the game
├── src/
│   ├── main.ts              Entry point: fixed-step game loop, keys, wiring
│   ├── config.ts            Every tuning number in one place, plus GAME_NAME
│   ├── style.css            Overlay menus, results and leaderboard styling
│   │
│   ├── sim/                 Pure simulation: no drawing, sound or browser code
│   │   ├── sim.ts           Simulation: world, 1/120 s step, run state, events
│   │   ├── bike.ts          Planck bodies, sprung wheel joints, brakes, crash sensors
│   │   ├── engine.ts        Torque curve, limiter, engine braking, stall
│   │   ├── gearbox.ts       6-speed box, shift cut, Rookie auto-shift
│   │   ├── drivetrain.ts    Clutch slip / lock, rear-wheel motor drive
│   │   ├── course.ts        The three tracks: terrain, checkpoints, finish, par
│   │   ├── scoring.ts       Points breakdown and grade
│   │   └── input.ts         Device-independent InputState
│   │
│   ├── platform/            Browser adapters
│   │   ├── input.ts         Gamepad and keyboard to InputState, rumble
│   │   ├── audio.ts         Web Audio engine note, shifts, landings, crashes
│   │   └── leaderboard.ts   Offline Top 10 boards in localStorage
│   │
│   ├── render/              PixiJS 8 drawing (reads simulation snapshots only)
│   │   ├── game-view.ts     Scene root, follow camera, speed zoom
│   │   ├── sky-layer.ts     Night sky and parallax skyline
│   │   ├── road-layer.ts    Track surface, speed streaks, checkpoints, finish
│   │   ├── bike-rig.ts      Articulated bike and rider, exhaust flame
│   │   ├── hud-layer.ts     Speed, rpm, gear, timer, sticker pop-ups
│   │   ├── feedback.ts      Screen shake, hit-stop, squash and stretch, flash cap
│   │   └── overlay-ui.ts    Track select, results, initials entry, leaderboard
│   │
│   └── assets/              Original code-made SVG art (no third-party images)
│       ├── manifest.ts      Asset list
│       ├── registry.ts      Loads SVGs into Pixi textures and animations
│       ├── sponsors.json    Placeholder sponsor slots (no real brands)
│       └── svg/             Bike parts, rider, flames, ramp chevrons, doodles
│
├── tests/                   Vitest suites (run headless, no browser needed)
├── docs/                    Design, physics spec, build log, credits, AI story
├── prompts/                 The step-by-step prompts used to build the game
├── .agents/skills/          Pinned third-party agent skills used during the build
├── AGENTS.md                Project rules every AI agent must follow
└── CLAUDE.md                Points to AGENTS.md
```

---

### How the code fits together

The project is split into three layers. The simulation never imports PixiJS, Web Audio or the DOM, so all of its rules can be tested headless.

```mermaid
flowchart LR
    Pad[Gamepad / Keyboard] --> PI[platform/input.ts]
    PI -->|InputState| SIM[sim/ Simulation<br/>fixed 1/120 s step]
    SIM -->|snapshot| R[render/ PixiJS view]
    SIM -->|events: shift, land, crash, finish| AU[platform/audio.ts]
    SIM -->|events| PI
    SIM -->|score| LB[platform/leaderboard.ts]
```

**Design rules we hold ourselves to (from [`AGENTS.md`](AGENTS.md)):**

- **Deterministic physics.** Physics steps at exactly 1/120 s through an accumulator in `main.ts`, so frame rate can never change a result. A test replays the same inputs twice and expects identical states.
- **Randomness is cosmetic only.** It may touch visuals and sound, never the bike, the course or the score.
- **One home for tuning.** Every physics, engine, camera, scoring and feel number is a named constant in [`src/config.ts`](src/config.ts).
- **Works offline.** No CDN links, no network calls, art drawn in code.
- **No real brands.** Sponsor slots are placeholders only.

**How the rear wheel is driven:** engine torque goes through the clutch and gearbox into the motor on the rear wheel joint rather than as raw torque, which keeps the solver stable at high gear ratios. The full model (torque curve, limiter at 12 000 rpm, stall under 650 rpm, clutch slip) is specified in [`docs/PHYSICS.md`](docs/PHYSICS.md).

---

### Tests

```bash
npm test
```

| Suite | What it proves |
|---|---|
| `engine.test.ts` | Rev limiter cut and recovery, Pro stall, Rookie can't stall, torque curve endpoints |
| `gearbox.test.ts` | Rookie auto up- and down-shifts, Pro manual gear limits, shift cut timing |
| `riding.test.ts` | Full throttle really moves the bike in Rookie and Pro, wheels stay attached, the bike stays still with no input |
| `determinism.test.ts` | The same recorded inputs give the same result every time |
| `tracks-and-scoring.test.ts` | Three distinct tracks, finish detection and runoff stop, track switching, points and crash penalties, Top 10 leaderboard |
| `level-design.test.ts` | Course pacing curve, and the real bike can clear the opening hill |
| `feedback.test.ts` | Overlapping hit-stops, shake decay, squash and stretch, flash cap and reduced motion |
| `assets.test.ts` | Valid offline SVG assets and animations, placeholder sponsors with no real brand names |

---

### Docs and prompts

| File | Read it for |
|---|---|
| [`docs/DESIGN.md`](docs/DESIGN.md) | What we're building, booth flow, art direction and palette |
| [`docs/PHYSICS.md`](docs/PHYSICS.md) | How the bike must ride, with starting numbers |
| [`docs/BUILD_LOG.md`](docs/BUILD_LOG.md) | Dated record of every tool and agent that did work, and what a person decided |
| [`docs/AI_STORY.md`](docs/AI_STORY.md) | The story of how AI tools were used |
| [`docs/CREDITS.md`](docs/CREDITS.md) | Third-party material and licenses |
| [`prompts/1-…8-*.md`](prompts) | The eight build stages, from riding to submission |
| [`prompts/design/`](prompts/design) | Full design brief and image-generator prompt |
| [`prompts/when-something-is-wrong.md`](prompts/when-something-is-wrong.md) | Our recovery prompt when an agent goes off track |

---

### How we built it with AI

- **Spec first.** The design and physics docs were written before any code, then fed to the agent one prompt at a time (`prompts/1` to `prompts/8`).
- **Rules for agents.** [`AGENTS.md`](AGENTS.md) holds the stack, the simulation and determinism rules, the asset and brand rules, and a definition of done (tests and build pass, a build log row, no AI commits).
- **Pinned skills.** Four agent skills (`pixijs`, `level-design`, `game-feel`, `web-game-playtest`) are vendored into `.agents/skills/` at fixed commits with their licenses.
- **Honest log.** Every session is recorded in [`docs/BUILD_LOG.md`](docs/BUILD_LOG.md): which tool did what, and what a person changed.

---

### Status

| Area | State |
|---|---|
| Bike physics, engine, clutch, gearbox, Rookie and Pro | ✅ Built and tested |
| Three tracks with checkpoints, crash respawn, finish runoff | ✅ Built and tested |
| Points scoring, grades, Top 10 leaderboards with initials | ✅ Built and tested |
| Code-drawn art, parallax, speed streaks, stickers, screen feel | ✅ Built |
| Keyboard and gamepad input, rumble, Web Audio sound | ✅ Built (controller feel, rumble and sound are not covered by tests) |
| Start lights and false start, ghost rider, boost meter | 🛠️ Designed in `docs/DESIGN.md`, not yet built |
| Attract mode and idle reset for the booth | 🛠️ Planned (`prompts/6-booth.md`) |

---

### Credits and license

- Code is released under the [MIT License](LICENSE).
- All art is original and drawn in code or as hand-written SVG. All sound is generated live with Web Audio.
- Agent skills come from [pixijs/pixijs-skills](https://github.com/pixijs/pixijs-skills) (MIT) and [gamedev-skills/awesome-gamedev-agent-skills](https://github.com/gamedev-skills/awesome-gamedev-agent-skills) (Apache-2.0). See [`docs/CREDITS.md`](docs/CREDITS.md).
- Built with [PixiJS](https://pixijs.com), [Planck.js](https://piqnt.com/planck.js/), [Vite](https://vite.dev) and [Vitest](https://vitest.dev).
