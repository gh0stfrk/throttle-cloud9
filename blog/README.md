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

Open the local URL printed by Vite (default `http://localhost:5173`). To run the automated headless test suite (12 suites, 44 tests) and verify the production build:

```bash
npm test
npm run build
```

**Controls (Xbox / PlayStation / Switch Pro Gamepad or Keyboard):**

- **Throttle / Brake:** `RT` / `LT` (or `W` / `S`)
- **Lean Back / Forward (wheelies & air flips):** `Left Stick` (or `A` / `D`)
- **Shift Down / Up (Pro mode):** `LB` / `RB` (or `Q` / `E`)
- **Clutch (Pro mode — hold 0.5 s to restart after stall):** `A` (or `Space`)
- **Boost:** `B` (or `F` / `B`)
- **Restart Run:** `X` (or `R`)
- **Toggle Rookie / Pro Mode:** `Y` (or `M`)
- **Track Select (`NEON SPRINT`, `SKYLINE JUMP`, `APEX RIDGE`):** `Start` (or `T` / `1`–`3`)
- **Top 10 Leaderboard:** `View` (or `L`)
- **Sound / Music / Reduced Motion:** `U` (sound mute), `K` (music toggle), `V` (reduced shake/flash)

**What to try:**

1. Ride `NEON SPRINT` in **Rookie** mode first (auto-shift, auto-clutch, wheelie assist), cross the finish line to see the auto-braking runoff, score breakdown, grade (`S`/`A`/`B`/`C`), and Top 10 3-initials entry.
2. Press `T` (`Start`) to try `SKYLINE JUMP` and watch the ballistic `CameraController` zoom out to frame both the airborne bike and the slope-aligned landing guide.
3. Press `M` (`Y`) to switch to **Pro** mode for manual 6-speed shifting, clutch control, realistic stalling, and a `+25%` score multiplier.

---

## Explain how your project meets the main technology requirement.

Throttle was built and orchestrated primarily using **JetBrains WebStorm (2026.3)**, **JetBrains Air**, and the **JetBrains Junie** AI coding agent (including **Junie CLI** inside WebStorm's integrated terminal):

- **JetBrains WebStorm 2026.3:** Served as the primary IDE for TypeScript strict-mode development, multi-file diff review before commits, integrated terminal workflows, Vitest test execution, and Agent Sessions tracking.
- **JetBrains Air:** Enabled running parallel multi-agent sessions with different LLMs side by side inside WebStorm (e.g., running Claude and Gemini concurrently across split tabs to develop graphics, courses, audio, HUD, and documentation in parallel) while tracking session diffs and usage.
- **JetBrains Junie (IDE agent & Junie CLI):** Executed the core implementation from our written specs (`docs/DESIGN.md`, `docs/PHYSICS.md`, `AGENTS.md`) across every major subsystem—building the `1/120 s` Planck.js riding foundation and fixing wheel-joint registration, installing and applying domain Agent Skills (`pixijs`, `level-design`, `game-feel`, `web-game-playtest`, `game-ui-ux`), creating the offline SVG & multi-frame animation pipeline, adding 3 tracks with finish runoff and deterministic scoring/leaderboards, mapping full controller menu navigation, engineering the ballistic landing-aware `CameraController`, synthesizing the 6-bus procedural Web Audio engine + adaptive synthwave music, redesigning the frameless MotoGP Telemetry Arc HUD and custom `THROTTLE` emblem, writing 12 Vitest suites (44 tests), and building a zero-dependency headless CDP `game-screenshots` skill.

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
   - **Pure headless simulation (`src/sim/`):** Fixed `1/120 s` Planck.js rigid-body physics (sprung suspension, 20–42 N·m torque curve across 800–12,000 rpm, 6-speed gearbox, clutch slip/lock, crash sensors, 3 courses with runoff barriers, and deterministic scoring) with zero DOM, canvas, or audio imports so physics is frame-rate independent and fully unit-testable.
   - **Offline PixiJS 8 renderer (`src/render/` & `src/assets/`):** Hand-crafted offline SVG assets and multi-frame animations, a ballistic `CameraController` that predicts jump trajectories to eliminate blind landings, a `FeedbackController` (trauma shake, hit-stop, squash-and-stretch, WCAG flash cap, reduced-motion mode), and a frameless MotoGP Telemetry Arc HUD with locally bundled SIL OFL motorsport fonts.
   - **Reactive Web Audio & platform adapters (`src/audio/` & `src/platform/`):** 100% procedural 4-harmonic engine synthesis (with rev-limiter stutter and decel pops), layered round-robin SFX, 6 priority-ducked buses with a master soft-limiter, 4-layer adaptive 128 BPM synthwave music, full W3C Gamepad + keyboard menu/riding controls with rumble, and offline `localStorage` Top 10 leaderboards.
2. **Booth-First Accessibility + Skill Ceiling:** Rookie mode removes shifting/clutch friction so anyone at an event booth can play in seconds, while Pro mode unlocks manual 6-speed shifting, clutch control, stalling, and a `+25%` score multiplier for repeat runs.
3. **Disciplined Multi-Agent JetBrains Workflow:** Inside WebStorm with Air and Junie, we used vendored domain Agent Skills, parallel LLM sessions, Plan Mode reviews, and mandatory `npm test` (44 headless tests across 12 suites) + `npm run build` gates on every change, logging every step transparently in `docs/BUILD_LOG.md`.

---

## Are you submitting for the bonus prize?

`Yes`

## Bonus Prize URL

`https://github.com/gh0stfrk/throttle-cloud9/blob/main/blog/project-story.md` *(once `blog/project-story.md` and `blog/img/` are committed and pushed to `main`, or replace with your published blog/social post URL)*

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
2. Commit & push `blog/project-story.md`, `blog/README.md`, and `blog/img/` to `main`.
3. Deploy `dist/` (e.g., Vercel, Netlify, or GitHub Pages) and paste the live URL into the working demo field.
