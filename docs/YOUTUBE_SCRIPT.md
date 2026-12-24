# THROTTLE: 3-minute YouTube demo script

Target length 2:50 to 3:00. Narration is about 350 words (about 130 words per minute, plus short pauses on action shots). Every claim comes from `README.md`, `docs/BUILD_LOG.md` and `docs/AI_STORY.md`. Unbuilt features (start lights, ghost rider, boost meter, attract mode) are never shown as working.

## Script

| Time | Screen | Narration |
|---|---|---|
| 0:00-0:12 Hook | Skyline Jump, Rookie: big jump, a wheelie, a crash, respawn | "Twist the throttle, beat the clock. This is THROTTLE, a neon night motorcycle time trial that runs in your browser." |
| 0:12-0:30 Idea | Track select; optional webcam shot of you with a controller | "Booth games must be understood in seconds and work with no Wi-Fi. A fan picks a track and a mode, and rides. Every run is capped at sixty seconds." |
| 0:30-1:08 Gameplay | Neon Sprint, Rookie, HUD visible (speed, rpm, gear, timer); show one crash and respawn; then cut to Pro: hold clutch, rev, launch | "Three tracks: Neon Sprint, Skyline Jump and Apex Ridge. Rookie mode shifts gears for you and can't stall. Right trigger is throttle, left is brake, and the stick leans you to control wheelies and landings. Hit the ground with your head or torso and you crash, respawning at the last checkpoint while the clock keeps running." *(cut to Pro)* "Pro mode is for show-offs: manual gears, a clutch, and you can stall. Hold the clutch, rev up, ease it out to launch." |
| 1:08-1:28 Scoring | Results screen with grade and breakdown, initials entry, Top 10 | "Score adds distance, stunts, checkpoints, finish and time bonuses, plus a Pro bonus, minus crash penalties. You earn an S, A, B or C, enter three initials, and the Top 10 for each track and mode is saved on the machine." |
| 1:28-2:08 Under the hood | `F1` debug panel, then the README architecture diagram, then terminal with `npm test` passing | "The bike isn't faked. Planck.js simulates the bodies and sprung wheels. The engine has a torque curve, a rev limiter and stall, and power flows through a clutch and six-speed gearbox to the rear wheel. Physics runs at a fixed one-hundred-twentieth of a second, so frame rate never changes a result, and a test proves identical inputs give identical results. The simulation never touches PixiJS, sound or the browser, so it's tested on its own." |
| 2:08-2:36 Built with AI | `docs/`, `AGENTS.md`, `prompts/` and `docs/BUILD_LOG.md` in the editor | "We wrote the design and physics specs first, then fed an agent eight prompts, one at a time. AGENTS.md set the rules: strict TypeScript, deterministic physics, no real brands, offline only, tests and build must pass. Four pinned agent skills, a build log of every session, and a person deciding what shipped. All art is drawn in code, all sound is generated live." |
| 2:36-2:58 Close | A final clean run ending on a grade, then the THROTTLE logo and repo URL | "What we couldn't verify automatically: controller feel, rumble and sound. Still to build: start lights, a ghost rider and a booth attract mode. THROTTLE: pick up a controller and beat the clock." |

Edits from the first draft: removed "tuned by hand" (not in the docs), removed "land clean and you get stickers" and "survive a hundred fans" (not stated as such), and trimmed about 90 words to fit the time.

## Shot list and rehearsal

| Section | Capture | Rehearse |
|---|---|---|
| Hook | Skyline Jump (`2`), Rookie | One big jump, a wheelie, one deliberate crash and respawn |
| Idea | Track select (`T`) | Clean menu, no stray overlays |
| Gameplay | Neon Sprint (`1`), Rookie; then press `M` for Pro | One clean run, one crash with the clock visibly running, one Pro launch (clutch, rev, release) |
| Scoring | Finish a run, then results, initials, `L` for leaderboard | Finish a run so the grade and breakdown show; enter initials |
| Under the hood | `F1` panel while riding; README diagram; `npm test` output | Run `npm test` beforehand and keep the passing output on screen |
| Built with AI | Editor on `docs/`, `AGENTS.md`, `prompts/`, `docs/BUILD_LOG.md` | Scroll slowly; about 5 seconds per file |
| Close | Best run on any track, then logo and URL | Use the `game-screenshots` skill or a screen recorder for stills |

## Recording checklist

- 1080p or higher; a gamepad if you have one (README lists the Xbox layout), otherwise keyboard.
- Record the voice-over separately, then cut footage to the timings above.
- Press `V` (reduced motion) only if flashes are a concern; otherwise leave it off.
- Check that no real brand names or logos are on screen (sponsor slots are placeholders).
- Do not show boost, start lights, ghost rider or attract mode as working.

## YouTube description and chapters

```text
THROTTLE: a neon night motorcycle time trial that runs in your browser, built for an event booth.
Repo: <paste repo URL>

0:00 Hook
0:12 The idea
0:30 Gameplay: Rookie and Pro
1:08 Scoring and leaderboard
1:28 Under the hood: real physics
2:08 Built with AI, with rules
2:36 What we couldn't verify, and what's next
```

- Add captions (upload the narration as a subtitle file or use auto-captions and correct them).
- Keep the first line of the description to one sentence; put the repo link on its own line.
