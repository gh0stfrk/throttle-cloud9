# Devpost Submission — Additional Info

Ready-to-paste answers for the Devpost **Additional info** (judges & organizers) section for **THROTTLE**. Fields marked with `[Fill in]` depend on personal details or your hosted demo URL.

---

## Upload a File

Optional — leave blank unless attaching a zipped offline build (`dist/`) or PDF export of `project-story.md`.

## Submitter Type

`Individual` *(change to `Team` or `Organization` if submitting with teammates)*

## Organization Name (if applicable)

`N/A`

## Submitter Country of Residence

`[Fill in your country of residence]`

## If you or any team members reside in Canada, please indicate the province below.

`N/A` *(or `[Fill in your province]` if you reside in Canada)*

## Which category are you submitting for?

`[Select the matching game / interactive fan-experience category from the Devpost dropdown]`

## Is your project new, or did it exist before November 17, 2026?

`New` *(started on December 18, 2026, entirely during the submission period)*

## If it existed before, explain what already existed and what you built or changed during the submission period.

`N/A — built from scratch during the submission period (starting December 18, 2026).`

## Provide a URL to your public code repository on GitHub, GitLab or Bitbucket.

`https://github.com/gh0stfrk/throttle-cloud9`

> **Pre-submission check:** Update line 3 of `LICENSE` from `Copyright (c) 2026 YOUR NAME` to your actual name.

## Provide a URL to a working demo, hosted application or test build of your project.

`[Paste your hosted demo URL here — e.g., GitHub Pages, Vercel, or Netlify deployment of npm run build (dist/)]`

## Testing instructions or credentials the judges need to test your project, if any.

No login or credentials required. Everything runs 100% offline in any modern desktop browser (Chrome, Edge, Firefox).

**Option 1 — Hosted Demo:** Open the demo URL above and start riding immediately.

**Option 2 — Run Locally:**

```bash
git clone https://github.com/gh0stfrk/throttle-cloud9.git
cd throttle-cloud9
npm install
npm run dev
```

Open the local URL printed by Vite (default `http://localhost:5173`). To run the automated headless test suite (15 suites, 75 tests) and verify the production build:

```bash
npm test
npm run build
```

**Controls (Xbox / PlayStation / Switch Pro Gamepad or Keyboard):**
*(On-screen control prompts automatically adapt to whichever input device you used last; the Attract Mode waiting screen displays both as ready.)*

- **Throttle / Brake:** `RT` / `LT` (or `W` / `S`)
- **Lean Back / Forward (wheelies, nosies & air flips):** `Left Stick` (or `A` / `D`)
- **Clutch (Manual mode — required to shift; hold 0.5 s to restart after stall):** `A` (or `Space`)
- **Shift Down / Up (Manual mode — hold Clutch):** `LB` / `RB` (or `Q` / `E`)
- **Boost:** `B` (or `F` / `B`)
- **Restart Run:** `X` (or `R`)
- **Toggle Auto / Manual Mode:** `Y` (or `M`)
- **Track Select (`NEON SPRINT`, `SKYLINE JUMP`, `APEX RIDGE`):** `Start` (or `T` / `1`–`3`)
- **Top 5 Leaderboard:** `View` (or `L`)
- **Sound / Music / Reduced Motion:** `R3` / `U` (sound mute), `K` (music toggle), `V` (reduced shake/flash/rumble)

**What to try:**

1. On boot, watch **Booth Attract Mode** run a live background autopilot across all 3 tracks with `TIME TO BEAT`, `OFFICIAL EVENT SPONSORS`, and dual controller/keyboard badges — press any key or controller button to wake into Track Select (and leave any menu idle for 15 s to see automatic booth reset).
2. Ride `NEON SPRINT` in **Auto** mode first (sportbike, automatic gears, hill-start assist), cross the finish line to see the auto-braking runoff, curved Finish Results breakdown, grade (`S`/`A`/`B`/`C`), and **Top 5** 10-character name entry (try submitting an existing name to see the duplicate-score confirmation & rename popup, or open `TOP 5 STANDINGS` to see the `DELETE`-gated `CLEAR ALL` option).
3. Press `T` (`Start`) to try `SKYLINE JUMP` (ballistic landing-aware camera + slope-aligned landing guide) and `APEX RIDGE` (4 big-air launch ramps & 2 vertical 360° loops), pulling wheelies, nosies, backflips, and frontflips for bonus points.
4. Press `M` (`Y`) to switch to **Manual** mode to ride the Hunter 350–inspired cafe racer (`"9"` fuel tank) with its distinct single-cylinder thumper audio, clutch-gated 6-speed shifting, mechanical clutch sound, realistic stalling, and a `+25%` score multiplier.

---

## Explain how your project meets the main technology requirement.

Throttle was built and orchestrated primarily using **JetBrains WebStorm (2026.3)**, **JetBrains Air**, and the **JetBrains Junie** AI coding agent (including **Junie CLI** inside WebStorm's integrated terminal):

- **JetBrains WebStorm 2026.3:** Served as the primary IDE for TypeScript strict-mode development, multi-file diff review before commits, integrated terminal workflows, Vitest test execution, and Agent Sessions tracking.
- **JetBrains Air:** Enabled running parallel multi-agent sessions with different LLMs side by side inside WebStorm (e.g., running Claude and Gemini concurrently across split tabs to develop graphics, courses, audio, HUD, and documentation in parallel) while tracking session diffs and usage.
- **JetBrains Junie (IDE agent & Junie CLI):** Executed the core implementation from our written specs (`docs/DESIGN.md`, `docs/PHYSICS.md`, `AGENTS.md`) across every major subsystem—building the `1/120 s` Planck.js riding foundation and fixing wheel-joint registration, installing and applying domain Agent Skills (`pixijs`, `level-design`, `game-feel`, `web-game-playtest`, `game-ui-ux`), creating the offline SVG & multi-frame animation pipeline (including distinct Auto sportbike and Manual cafe-racer bikes), adding 3 tracks with finish runoff plus APEX RIDGE big-air launch ramps & 360° loops, expanding stunt scoring (wheelies, nosies, backflips, frontflips) and clutch-gated shifting, building Booth Attract Mode with a live 3-track autopilot and 15 s idle reset, designing curved Top 5 leaderboards (10-character names, duplicate-score confirmation, `DELETE`-gated Clear All), mapping full controller gameplay/menu navigation with last-used input hints and tuned priority-layered haptics, engineering the ballistic landing-aware `CameraController` and full-game viewport/zoom invariance (25%–200%), synthesizing the 6-bus procedural Web Audio engine (Auto sportbike + Manual thumper + clutch sound) and adaptive synthwave music, redesigning the frameless MotoGP Telemetry Arc HUD, custom `THROTTLE` emblem, configurable JSON/PNG sponsor banners, and minimal architectural tracks, writing 15 Vitest suites (75 tests), and building a zero-dependency headless CDP `game-screenshots` skill.

## Which JetBrains tools did you use?

- `WebStorm`
- `Air`
- `Junie`

## Did you utilize the JetBrains Junie AI coding agent during your project development?

`Yes`

## Did you use JetBrains IDEs with JetBrains Air to build or orchestrate your project?

`Yes`

---

## Methodology Write-up

Throttle was built with a **spec-first, simulation-isolated, test-verified methodology** designed to deliver a pick-up-and-play booth motorcycle time trial in the browser without external assets or network dependencies:

1. **Clear Architecture Before Code:** We wrote `docs/DESIGN.md`, `docs/PHYSICS.md`, and `AGENTS.md` up front, enforcing a strict three-layer separation:
   - **Pure headless simulation (`src/sim/`):** Fixed `1/120 s` Planck.js rigid-body physics (sprung suspension, 20–42 N·m torque curve across 800–12,000 rpm, clutch-gated 6-speed gearbox, clutch slip/lock, Auto hill-start assist, crash sensors, 3 courses with launch ramps, phase-switched 360° loop arcs and runoff barriers, deterministic stunt scoring for wheelies/nosies/flips/clean landings, and a live Booth Attract Mode autopilot) with zero DOM, canvas, or audio imports so physics is frame-rate independent and fully unit-testable.
   - **Offline PixiJS 8 renderer (`src/render/` & `src/assets/`):** Minimal architectural night tracks, hand-crafted offline SVG assets (Auto sportbike, Manual cafe racer, custom `THROTTLE` emblem) plus configurable JSON/PNG stadium sponsor banners, a ballistic `CameraController` that predicts jump trajectories to eliminate blind landings, full-game viewport & browser-zoom invariance (25%–200% zoom, 720p–4K), a `FeedbackController` (trauma shake, hit-stop, squash-and-stretch, WCAG flash cap, reduced-motion mode), and a frameless MotoGP Telemetry Arc HUD with locally bundled SIL OFL motorsport fonts.
   - **Reactive Web Audio & platform adapters (`src/audio/` & `src/platform/`):** 100% procedural engine synthesis (distinct Auto sportbike & Manual single-cylinder thumper voices, rev-limiter stutter, decel pops, mechanical clutch pull/release & basket chatter), layered round-robin SFX, 6 priority-ducked buses with a master soft-limiter, 4-layer adaptive 128 BPM synthwave music, full W3C Gamepad + keyboard controls with last-used device hints and priority-layered haptics, 15 s Attract Mode idle reset, and offline `localStorage` Top 5 leaderboards (10-char names, duplicate-score confirmation, `DELETE`-gated Clear All).
2. **Booth-First Accessibility + Skill Ceiling:** **Auto** mode (sportbike) removes shifting/clutch friction with hill-start assist so anyone at an event booth can play in seconds, while **Manual** mode (cafe racer) unlocks clutch-gated 6-speed shifting, mechanical clutch control, stalling, single-cylinder audio, and a `+25%` score multiplier for repeat runs.
3. **Disciplined Multi-Agent JetBrains Workflow:** Inside WebStorm with Air and Junie, we used vendored domain Agent Skills, parallel LLM sessions, Plan Mode reviews, and mandatory `npm test` (75 headless tests across 15 suites) + `npm run build` gates on every change, logging every step transparently in `docs/BUILD_LOG.md`.

---

## Are you submitting for the bonus prize?

`Yes`

## Bonus Prize URL

`https://github.com/gh0stfrk/throttle-cloud9/blob/main/blog/project-story.md` *(replace with your published Dev.to / Medium / LinkedIn / X URL if also published externally)*

## Which AI tools have you leveraged while working on this project?

- **JetBrains Junie** (IDE agent & Junie CLI inside WebStorm / JetBrains Air, using Gemini and Claude models)
- **Claude Code** & **Claude web chat** (used initially on Dec 18–19 for the early riding prototype, design brief, and physics spec before moving full development into WebStorm/Air/Junie)

## How much did this hackathon help you develop new skills or knowledge?

`[Select your rating on the form]`

## How likely are you to use JetBrains tools again, at work or in your personal projects?

`[Select your rating on the form]`

## Eligibility Checkboxes

- [ ] I, and, if applicable, all of my teammates, are at least the age of majority where I reside (e.g. 18 in the US).
- [ ] I, and, if applicable, all of my teammates, are from an eligible jurisdiction to compete.
- [ ] I, and, if applicable, all of my teammates, are not employees, representatives nor agents of the Promotion Entities of this hackathon (sponsor, administrator, or any affiliates).

---

## Pre-Submission Checklist

1. Update `LICENSE` line 3 from `YOUR NAME` to your actual name.
2. Deploy `dist/` (e.g., Vercel, Netlify, or GitHub Pages) and paste the live URL into the working demo field.
3. Fill in the remaining `[Fill in]` / `[Select ...]` personal fields above before pasting into Devpost.
