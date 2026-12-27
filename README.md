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
- [Second-screen leaderboard](#second-screen-leaderboard)
- [Repository map](#repository-map)
- [How the code fits together](#how-the-code-fits-together)
- [Tests](#tests)
- [Docs and prompts](#docs-and-prompts)
- [How we built it with AI](#how-we-built-it-with-ai)
- [Status](#status)
- [Credits and license](#credits-and-license)

---

### The game in 30 seconds

A fan steps up to the booth, presses any button to wake the live Attract Mode demo, picks a track and ride mode, and races left to right through a minimal architectural night course. Each run is capped at **60 seconds**.

| | |
|---|---|
| **Genre** | Physics-based motorcycle time trial (side view) |
| **Tracks** | `NEON SPRINT` (standard, par 32 s) · `SKYLINE JUMP` (stunt, par 38 s) · `APEX RIDGE` (pro, par 42 s — 4 curved big-air launch ramps & 2 vertical 360° loops) |
| **Modes & Bikes** | **Auto** (blue): sportbike, automatic gears, hill-start assist, can't stall · **Manual** (neon red: bike accents, rider suit, helmet, headlight and exhaust flame): cafe racer with `"9"` tank emblem, single-cylinder thumper audio, clutch-gated 6-speed gearbox, can stall, `+25%` score bonus |
| **Crashes** | The rider's head or torso touches the ground. The bike respawns at the last checkpoint and the clock keeps running |
| **Score** | Distance, stunts (**wheelies, nosies/stoppies, backflips, frontflips**, and clean-landing combos), checkpoints, finish/speed/par/zero-crash/Manual bonuses, and crash penalties — graded **S / A / B / C** |
| **Leaderboard** | **Top 5** per track and mode, saved offline in `localStorage` with up to **10-character** player names, duplicate-name score confirmation/rename popup, a `DELETE`-confirmed **Clear All** reset, and a glass **second-screen live board** that rotates through track tabs (Auto + Manual) |
| **Booth Attract Mode** | Boots into a live autopilot demo cycling all 3 tracks with `TIME TO BEAT`, `OFFICIAL EVENT SPONSORS`, controller/keyboard readiness icons, automatic **15 s** inactivity return (never from the results / name entry screen or the pause menu, so nobody loses a run), and an **Exit to demo** option in the pause menu |
| **Finish celebration** | Crossing the line fires confetti cannons from both bottom corners and a fireworks show with firecracker crackle and pop sounds; the results screen waits **2.4 s** so the party is seen (fewer pieces with reduced motion) |
| **Start-line onboarding** | Two steps. **READY:** the track name shows huge, with one column under it: the **AUTO / MANUAL tag** in the bike's colour, one row of controls for the player's last-used device (keyboard or controller; Manual adds shift + clutch), and *PRESS [CTRL] / [A] WHEN READY* (Manual on a controller: *HOLD [A]*, the clutch). Nothing starts until then. **Lights:** the tag and controls clear away and the start lights take their place until GO!, then everything fades. The START gantry sign is dimmed while the title is up so the two don't overlap |
| **Start lights** | After READY, 3 red lights come on, a random 1–2.5 s hold, then green; the clock starts at green. Going early (Auto: throttle; Manual: clutch out with throttle) is a **false start: +0.50 s**. Reaction time (green to go) shows on the results |
| **Boost** | Press **`Shift` / `B`** (keyboard) or **B** (controller) in either mode to fire **+30% engine drive for 1.5 s**; the exhaust flame turns red-and-blue (in both modes) and grows while it burns. The amber meter beside the rev gauge starts each run full, refills over about 20 s and faster from wheelies, clean landings and Manual upshifts near the redline. Pressing early shows *BOOST CHARGING* |
| **Ghost rider** | Your **top-scoring** finished run on each track and mode (the same ranking as the leaderboard; time only breaks a tie) is saved offline and replays as a see-through bike to race. Switch it off in the pause menu (`GHOST RIDER`) or with `G` if it distracts you |
| **Look & Camera** | Minimal architectural night-racing aesthetic, frameless **MotoGP Telemetry Arc** HUD with offline motorsport fonts, ballistic landing-aware Action Mode camera, configurable JSON/PNG stadium sponsor banners, and **viewport/zoom invariance** (25%–200% zoom, 720p–4K) |
| **Audio & Haptics** | 100% procedural 6-bus Web Audio engine (distinct Auto sportbike & Manual single-cylinder voices, mechanical clutch sound, layered round-robin SFX, 4-layer adaptive synthwave music), a saved **master volume slider**, and priority-layered gamepad haptics |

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

Every riding and menu action works on both a standard gamepad (Xbox / PlayStation / Switch Pro layout) and the keyboard. On-screen control hints automatically switch to show only the **last-used input device** (while the Attract Mode waiting screen displays both as ready). At the start of every run the riding controls below appear under the track name for that device, and fade out once you ride off.

| Action | Controller | Keyboard |
|---|---|---|
| Throttle | `RT` | `W` / `↑` |
| Brake | `LT` | `S` / `↓` |
| Lean back / forward | Left stick | `A` `D` / `←` `→` |
| Clutch *(Manual — required to shift; hold 0.5 s to restart after stall)* | `A` | `Space` |
| Shift down / up *(Manual — hold Clutch)* | `LB` / `RB` | `Q` / `E` |
| Boost *(both modes, when the meter is full)* | `B` | `Shift` / `B` (`F` also works) |
| Ready *(start line)* | `A` | `Ctrl` |

On the start line, read the track and controls, then press READY (`Ctrl` on keyboard, `A` on a controller; in Manual on a controller, hold it as the clutch). Then wait for green: in Auto press throttle on green, in Manual hold the clutch, then release it (with throttle) on green. Going before green costs 0.50 s.

**Menu, booth, and audio controls**

| Action | Controller | Keyboard |
|---|---|---|
| Restart run / Race again | `X` | `R` |
| Toggle Auto / Manual mode (or Next Track on Results) | `Y` | `M` (`N` for next track) |
| Pause / resume | `View` | `Esc` |
| Open Track Select | `Start` | `T` (or `1` `2` `3` directly) |
| Open Top 5 Leaderboard | Pause menu → `TOP 5 STANDINGS` | `L` |
| Exit to the demo (attract) screen | Pause menu → `EXIT TO DEMO SCREEN` | Pause menu → `EXIT TO DEMO SCREEN` |
| Volume down / up | Pause menu → `VOLUME`, then `D-pad` ◀ ▶ | `-` / `=` (or the `VOL` slider in the bottom bar) |
| Mute / unmute sound (SFX + engine) | `R3` | `U` |
| Ghost rider on / off (saved) | Pause menu → `GHOST RIDER` | `G` (or the pause menu) |
| Open the second-screen live leaderboard | — | `2ND SCREEN` button in the bottom bar (mouse) |
| Toggle adaptive music | — | `K` |
| Reduced motion (disables shake, flashes & rumble) | — | `V` |
| Telemetry / debug panel: FPS, 1% low, estimated display refresh rate, frame-time graph, physics steps, engine, chassis and run data (works over the demo too) | — | `F1` |
| Menu navigate / tabs / confirm / back | `D-pad` / `LS` · `LB`/`RB` · `A` · `B` | `Arrows` · `Enter` · `Esc` |

> **Manual mode tip:** hold the clutch (`A` / `Space`), rev up, and ease the clutch out to launch — and keep the clutch pulled whenever shifting gears.

Volume is saved in the browser between sessions (default 80%). Turning it up while muted un-mutes the sound.

---

### Second-screen leaderboard

A live standings board for a booth TV or second monitor, in a glass style on the game's theme colours.

1. Click **2ND SCREEN** in the game's bottom bar. A new window opens with `leaderboard.html`; clicking again focuses the same window.
2. Drag that window to the second display and press `F11` for full screen.
3. It shows one tab per track, with the **Auto** and **Manual** top 5 side by side, and rotates to the next track every **10 s** (the active tab's underline shows the countdown). Click a tab or press `←` / `→` to jump.
4. New scores appear as soon as they're saved. It reads the same offline `localStorage` board, so it must be opened from the **same browser** as the game. No server or network is needed.

The rotation time and row count are `SECOND_SCREEN` in `src/config.ts`. The browser blocks pop-ups that aren't started by a click or key press, so the button works with a mouse, not a controller.

---

### Repository map

```text
throttle-cloud9/
├── index.html                  Page shell that mounts the game
├── leaderboard.html            Second-screen live leaderboard page
├── public/
│   └── sponsors/               Fictional sponsor board PNGs (see docs/SPONSORS.md)
├── scripts/
│   └── sponsor-boards/         brands.json + generate.py: draws boards, rewrites sponsor config
├── src/
│   ├── main.ts                 Entry point: fixed-step game loop, Attract/modal wiring
│   ├── config.ts               Every tuning number in one place, plus GAME_NAME & mode labels
│   ├── style.css               Curved motorsport overlays, Attract Mode, results & Top 5 UI
│   │
│   ├── sim/                    Pure simulation: no drawing, sound or browser code
│   │   ├── sim.ts              Simulation: world, 1/120 s step, 360° loop arcs, stunts, events
│   │   ├── bike.ts             Planck bodies, sprung wheel joints, brakes, crash sensors
│   │   ├── engine.ts           Torque curve, limiter, engine braking, stall
│   │   ├── gearbox.ts          6-speed box, shift cut, clutch-gated Manual shifting, Auto shift
│   │   ├── drivetrain.ts       Clutch slip / lock, Auto hill-start assist, rear-wheel drive
│   │   ├── course.ts           3 tracks: terrain, checkpoints, launch ramps, 360° loops, banners
│   │   ├── scoring.ts          Distance, wheelie/nosie/flip/landing points & S/A/B/C grade
│   │   ├── attract-pilot.ts    Deterministic background autopilot for Booth Attract Mode
│   │   └── input.ts            Device-independent InputState
│   │
│   ├── audio/                  100% procedural offline Web Audio engine
│   │   ├── audio-engine.ts     Web Audio graph, 6 priority buses, ducking & soft-limiter
│   │   ├── engine-synth.ts     Auto sportbike & Manual single-cylinder thumper + clutch chatter
│   │   ├── sfx-bank.ts         Layered round-robin SFX (shifts, clutch, stunts, landings, UI)
│   │   ├── adaptive-music.ts   128 BPM 4-layer vertical adaptive synthwave sequencer
│   │   ├── mix-controller.ts   Pure bus ducking, voice allocation & powertrain parameter brain
│   │   ├── sound-spec.ts       Bus hierarchy, ducking rules, voice limits & cue definitions
│   │   ├── volume.ts           Master volume: clamp/step, squared gain curve, save/load
│   │   └── noise-buffers.ts    Pre-generated procedural noise buffers
│   │
│   ├── platform/               Browser adapters
│   │   ├── input.ts            Gamepad & keyboard input, last-used device tracking, haptics bridge
│   │   ├── gamepad-actions.ts  Edge-triggered menu/booth gamepad action tracker
│   │   ├── haptics.ts          Priority-layered, tuned controller rumble controller
│   │   ├── audio.ts            Runtime facade over src/audio/
│   │   ├── attract-controller.ts  Attract Mode wake/idle (15 s timeout) state machine
│   │   └── leaderboard.ts      Offline Top 5 display boards (10-char names, duplicate check, Clear All)
│   │
│   ├── render/                 PixiJS 8 drawing (reads simulation snapshots only)
│   │   ├── game-view.ts        Scene root, camera & landing guide, particles, mode bike sync
│   │   ├── camera-controller.ts  Ballistic landing prediction & zoom-invariant Action Mode camera
│   │   ├── sky-layer.ts        Minimal twilight sky, stars, subtle searchlights & parallax skyline
│   │   ├── road-layer.ts       Minimal architectural deck, launch ramps, 360° loops & photo banners
│   │   ├── bike-rig.ts         Articulated Auto sportbike & Manual cafe racer with rider
│   │   ├── hud-layer.ts        Frameless MotoGP Telemetry Arc HUD & skewed callout banners
│   │   ├── hud-layout.ts       Zoom- & viewport-invariant safe-area HUD & tachometer geometry
│   │   ├── modal-layout.ts     Zoom- & viewport-invariant modal & quickbar scaling math
│   │   ├── feedback.ts         Trauma shake, hit-stop, squash and stretch, WCAG flash cap
│   │   ├── track-title*.ts     Big background track name on the start line
│   │   ├── controls-hint*.ts   Start-line riding controls for the last-used device
│   │   ├── on-screen-keyboard.ts  Controller-friendly on-screen keyboard for names
│   │   └── overlay-ui.ts       Attract Mode, Track Select, Pause (volume, exit to demo), Results, Top 5 & popups
│   │
│   ├── board/                  Second-screen leaderboard (rotating track tabs, glass UI)
│   │
│   └── assets/                 Original offline SVG art & sponsor configs
│       ├── manifest.ts         Asset list, world sizing & detailed banner helpers
│       ├── registry.ts         Loads SVGs, animations & sponsor PNG/JPG banners into Pixi textures
│       ├── sponsors.json       Trackside & Attract Mode placeholder sponsor slots
│       ├── sponsors-detailed.json  Detailed background photo banner config (.png / .jpg)
│       └── svg/                Brand logo, Auto sportbike, Manual cafe racer, rider & flames
│
├── tests/                      29 Vitest suites (153 tests, headless, no browser needed)
├── docs/                       Design, physics spec, build log, credits, screenshots & video script
├── blog/                       Project story write-up (`project-story.md`) & Devpost guide (`README.md`)
├── prompts/                    The step-by-step prompts used to build the game
├── .agents/skills/             6 agent skills (pixijs, level-design, game-feel, playtest, ui-ux, screenshots)
├── AGENTS.md                   Project rules every AI agent must follow
└── CLAUDE.md                   Points to AGENTS.md
```

---

### How the code fits together

The project is split into three layers. The simulation never imports PixiJS, Web Audio or the DOM, so all of its rules can be tested headless.

```mermaid
flowchart LR
    Pad[Gamepad / Keyboard] --> PI[platform/input.ts<br/>+ gamepad-actions & haptics]
    PI -->|InputState| SIM[sim/ Simulation<br/>fixed 1/120 s step]
    AP[sim/attract-pilot.ts] -->|Attract InputState| SIM
    SIM -->|snapshot| R[render/ PixiJS view<br/>+ CameraController & HUD]
    SIM -->|events: shift, clutch, stunt, land, crash, finish| AU[audio/ Web Audio engine<br/>+ adaptive music]
    SIM -->|events & telemetry| PI
    SIM -->|score| LB[platform/leaderboard.ts]
```

**Design rules we hold ourselves to (from [`AGENTS.md`](AGENTS.md)):**

- **Deterministic physics.** Physics steps at exactly 1/120 s through an accumulator in `main.ts`, so frame rate can never change a result. A test replays the same inputs twice and expects identical states.
- **Randomness is cosmetic only.** It may touch visuals and sound, never the bike, the course or the score.
- **One home for tuning.** Every physics, engine, camera, audio, haptics, scoring and feel number is a named constant in [`src/config.ts`](src/config.ts).
- **Works offline.** No CDN links, no network calls — SVG art, placeholder sponsor PNGs, procedural Web Audio, and SIL OFL fonts (`@fontsource/chakra-petch`, `@fontsource/jetbrains-mono`) all ship in the bundle.
- **No real brands.** Sponsor slots (`sponsors.json` & `sponsors-detailed.json`) are placeholders only.

**How the rear wheel is driven:** engine torque goes through the clutch and gearbox into the motor on the rear wheel joint rather than as raw torque, which keeps the solver stable at high gear ratios. The full model (torque curve, limiter at 12 000 rpm, stall under 650 rpm, clutch slip) is specified in [`docs/PHYSICS.md`](docs/PHYSICS.md).

---

### Tests

```bash
npm test
```

All **29 suites (153 tests)** run headlessly with Vitest:

| Suite | What it proves |
|---|---|
| `engine.test.ts` | Rev limiter cut and recovery, Manual stall, Auto can't stall, torque curve endpoints |
| `gearbox.test.ts` | Auto up- and down-shifts, Manual clutch-gated shifting & `shiftBlocked` events, shift cut timing |
| `riding.test.ts` | Full throttle moves the bike in Auto and Manual, Auto hill-start on slopes, wheels stay attached, idle stability |
| `determinism.test.ts` | Identical recorded inputs produce identical simulation states every time |
| `tracks-and-scoring.test.ts` | Three tracks, finish runoff braking, wheelie/nosie/flip/landing scoring, Top 5 10-char names, duplicate-score confirmation, Clear All |
| `level-design.test.ts` | Course pacing curve, opening hill clearance, APEX RIDGE launch ramp big-air & 360° loop traversal |
| `attract.test.ts` | Booth Attract Mode 15 s idle timeout, active-ride protection, no timeout from results or pause, demo cycling, autopilot traversal across all 3 tracks, and no instant re-wake from the button that chose Exit to demo |
| `camera.test.ts` | Ballistic landing prediction, simultaneous bike+landing framing, Action Mode pullback, and 25%–200% zoom invariance |
| `hud-layout.test.ts` | Safe-area non-overlap, curved tachometer segments, shift lights, and 25%–200% zoom / 720p–4K invariance |
| `modal-layout.test.ts` | Top 5 qualification and viewport/zoom-invariant modal & quickbar scaling across 11 booth resolutions |
| `gamepad-controls.test.ts` | Consistent riding/menu gamepad bindings (`X`/`Y`/`Start`/`View` pause/`R3`), repeat timing, deadzone, and active-device switching |
| `haptics.test.ts` | Subtle high-RPM rumble ceilings, redline shift pulse, airborne damping, priority impulse protection, and reduced-motion silence |
| `audio.test.ts` | 6-bus priority ducking, voice stealing, round-robin/pitch bounds, Auto vs. Manual thumper engine & clutch chatter, adaptive music layers |
| `feedback.test.ts` | Overlapping hit-stops, trauma shake decay, squash and stretch, WCAG flash cap, and reduced motion |
| `assets.test.ts` | Valid offline Auto sportbike & Manual cafe-racer SVGs, animations, `sponsors.json`, and `sponsors-detailed.json` photo banners (no real brands) |
| `on-screen-keyboard.test.ts` | On-screen keyboard layout, cursor movement and key input for player names |
| `track-title.test.ts` | Start-line detection and big track-title fade |
| `controls-hint.test.ts` | Keyboard vs controller hints, Manual-only shift/clutch, AUTO / MANUAL mode tag, start prompt, slow fade on launch |
| `manual-style.test.ts` | SVG recolour helper; Manual bike, rider and flame art has no Auto blue left and uses neon red; Auto art stays blue |
| `volume.test.ts` | Volume clamp/step, squared gain curve, save/load with bad or blocked storage |
| `second-screen.test.ts` | Track tabs with Auto/Manual top 5, open-slot padding, DNF format, tab rotation |
| `spawn-landing.test.ts` | The drop onto the course at start, restart and crash respawn never scores a landing or clean landing |
| `celebration.test.ts` | Finish fireworks schedule (on screen, alternating sides, in order), confetti launch direction, frame-split particle stepping, results delay vs timeout |
| `start-lights.test.ts` | READY step (nothing starts and no false start until the rider is ready), reds one by one then green, bike held on the line, false start +0.50 s (Auto throttle; Manual clutch release), reaction time, no lights in the demo, determinism, re-arm on restart |
| `boost.test.ts` | Starts full, fires on the button in both modes, CHARGING when pressed early, boosted bike out-accelerates an identical one, meter gains (passive refill, clean landing, wheelie, redline upshift), no boost before green |
| `ghost.test.ts` | Ghost recording rate, smooth replay, flip interpolation, only a higher score replaces the ghost (time breaks ties), rejects bad or old time-based saves, storage per track and mode, blocked storage, toggle saved |
| `frame-stats.test.ts` | F1 panel FPS, frame time, 1% low, physics steps per frame, refresh-rate estimate on 60 / 144 Hz with dropped frames, snapping to common rates |
| `render-pose.test.ts` | Bike drawn between physics steps (smooth on 144 Hz screens): blend, clamp, flips the short way, snap on respawn |
| `run-summary.test.ts` | Results REACTION / FALSE START chip; boost meter hint (PRESS SHIFT / B, CHARGING) |

---

### Docs and prompts

| File | Read it for |
|---|---|
| [`docs/DESIGN.md`](docs/DESIGN.md) | What we're building, booth flow, art direction and palette |
| [`docs/PHYSICS.md`](docs/PHYSICS.md) | How the bike must ride, with starting numbers |
| [`docs/BUILD_LOG.md`](docs/BUILD_LOG.md) | Dated record of every tool and agent that did work, and what a person decided |
| [`docs/AI_STORY.md`](docs/AI_STORY.md) | The story of how AI tools were used |
| [`docs/SPONSORS.md`](docs/SPONSORS.md) | How to swap in made-up or real sponsors (config, board generator, rules) |
| [`docs/CREDITS.md`](docs/CREDITS.md) | Third-party material, bundled fonts, placeholder banners and licenses |
| [`docs/YOUTUBE_SCRIPT.md`](docs/YOUTUBE_SCRIPT.md) | Timed 3-minute demo video script, shot list and recording checklist |
| [`docs/screenshots/`](docs/screenshots) | Headless-captured 1920×1080 screenshots of every screen (`node scripts/broll/screenshots.mjs` after `npm run build`) plus `docs/devpost-thumbnail.png` |
| [`blog/project-story.md`](blog/project-story.md) | Full hackathon build story with WebStorm / Air / Junie workflow screenshots |
| [`blog/README.md`](blog/README.md) | Devpost submission answers, testing instructions & methodology write-up |
| [`prompts/1-…8-*.md`](prompts) | The eight build stages, from riding to submission |
| [`prompts/design/`](prompts/design) | Full design brief and image-generator prompt |
| [`prompts/when-something-is-wrong.md`](prompts/when-something-is-wrong.md) | Our recovery prompt when an agent goes off track |

---

### How we built it with AI

- **Spec first.** The design and physics docs were written before any code, then fed to the agent one prompt at a time (`prompts/1` to `prompts/8`).
- **Rules for agents.** [`AGENTS.md`](AGENTS.md) holds the stack, the simulation and determinism rules, the asset and brand rules, and a definition of done (tests and build pass, a build log row, no AI commits).
- **Pinned & custom skills.** Five third-party skills (`pixijs`, `level-design`, `game-feel`, `web-game-playtest`, `game-ui-ux`) are vendored into `.agents/skills/` with their licenses, alongside our custom zero-dependency CDP `game-screenshots` skill.
- **Honest log.** Every session is recorded in [`docs/BUILD_LOG.md`](docs/BUILD_LOG.md): which tool did what, and what a person changed.

---

### Status

| Area | State |
|---|---|
| Bike physics, engine, clutch-gated gearbox, Auto & Manual modes | ✅ Built and tested |
| Distinct Auto sportbike & Manual cafe racer (`"9"` tank) with custom SVGs | ✅ Built and tested |
| 3 tracks with checkpoints, crash respawn, finish runoff, launch ramps & 360° loops | ✅ Built and tested |
| Expanded stunt scoring (wheelies, nosies, backflips, frontflips, clean landings) & S/A/B/C grades | ✅ Built and tested |
| Top 5 offline leaderboards (10-char names, duplicate confirmation/rename, `DELETE`-gated Clear All) | ✅ Built and tested |
| Booth Attract Mode (live 3-track autopilot, sponsors, dual input badges, 15 s idle reset) | ✅ Built and tested |
| Minimal architectural night visuals, MotoGP Telemetry Arc HUD, landing-aware camera & zoom invariance | ✅ Built and tested |
| Configurable trackside (`sponsors.json`) & stadium photo (`sponsors-detailed.json`) sponsor banners | ✅ Built and tested |
| Full keyboard & gamepad controls (riding + menus, `View` pause), last-used input hints, tuned haptics & 6-bus procedural Web Audio + adaptive music | ✅ Built and unit-tested (live controller feel, rumble & acoustic balance require manual playtest) |
| Start-line track title & device-matched control hints, master volume slider, pause → exit to demo | ✅ Built and unit-tested |
| Second-screen glass live leaderboard with rotating track tabs | ✅ Built and unit-tested |
| Start lights and false start, reaction time, boost meter, ghost rider with pause-menu toggle | ✅ Built and unit-tested (attract demo still uses the autopilot, not the ghost; the sky does not yet turn bluer when ahead of the ghost) |

---

### Credits and license

- Code is released under the [MIT License](LICENSE).
- All bike/world art is original hand-written SVG (plus original generated placeholder sponsor PNGs in `public/sponsors/`). All sound and music are generated live with Web Audio.
- Offline typography uses `@fontsource/chakra-petch` and `@fontsource/jetbrains-mono` under the SIL Open Font License 1.1.
- Agent skills come from [pixijs/pixijs-skills](https://github.com/pixijs/pixijs-skills) (MIT) and [gamedev-skills/awesome-gamedev-agent-skills](https://github.com/gamedev-skills/awesome-gamedev-agent-skills) (Apache-2.0). See [`docs/CREDITS.md`](docs/CREDITS.md).
- Built with [PixiJS](https://pixijs.com), [Planck.js](https://piqnt.com/planck.js/), [Vite](https://vite.dev) and [Vitest](https://vitest.dev).
