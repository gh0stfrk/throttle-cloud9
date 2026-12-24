---
sessionId: session-261224-145159-15tl
---

# Requirements

### Overview & Goals
A 3:00 YouTube video for hackathon judges. It explains and demonstrates THROTTLE, a side-view night motorcycle time trial that runs in the browser and is built for an event booth. Judges should come away knowing three things: it is fun to play, the physics is real, and it was built with AI in a disciplined way.

### Scope
- In scope: a timed script with narration and on-screen shot notes, a shot list, and a recording checklist.
- Out of scope: recording, editing, and any code changes. The game is described as it is. Unbuilt features (start lights, ghost rider, boost meter, attract mode) are not shown as working.

### Functional Requirements
- Total length is 2:50 to 3:00, at about 130 words per minute. That is roughly 380 words of narration.
- The script uses only facts from the README and docs.
- The script shows what you couldn't check yourself, as AGENTS.md asks: controller feel, rumble and sound are untested. Say this honestly.
- Show no real brand logos.

# Script

### Script (target 3:00)

**0:00–0:15 Hook** (screen: a Skyline Jump run with a big jump, a wheelie, then a crash and respawn)
> "Twist the throttle, beat the clock. This is THROTTLE, a neon night motorcycle time trial that runs in your browser and is built for an event booth."

**0:15–0:35 The problem and the idea** (screen: title and track select; a webcam shot of you with a controller if you have one)
> "Booth games have to be understood in ten seconds, survive a hundred fans in a day, and work with no Wi-Fi. So a fan walks up, picks a track and a mode, and rides. Every run is capped at sixty seconds."

**0:35–1:15 Gameplay demo** (screen: Neon Sprint on Rookie, with the HUD showing speed, rpm, gear and timer)
> "There are three tracks: Neon Sprint, Skyline Jump and Apex Ridge. In Rookie mode gears are automatic and you can't stall. Throttle on the right trigger, brake on the left, and lean with the stick to control wheelies and landings. Crash by hitting your head or torso on the ground, and you respawn at the last checkpoint, but the clock keeps running. Land clean and you get stickers and points."

(Cut to Pro mode: clutch, shifting, a launch.)
> "Pro mode is for the show-offs. Manual gears and a clutch, and you can stall. Hold the clutch, rev up, ease it out to launch."

**1:15–1:40 Scoring and leaderboard** (screen: results screen with grade and breakdown, then initials entry and the Top 10)
> "Score comes from distance, stunts, checkpoints, finish and time bonuses, a Pro bonus, minus crash penalties. You get an S, A, B or C, enter three initials, and the Top 10 for each track and mode is saved on the machine."

**1:40–2:20 Under the hood** (screen: the F1 debug panel, then the architecture diagram from the README, then a terminal with `npm test` passing)
> "The bike isn't faked. Planck.js simulates the bodies and sprung wheels. The engine has a torque curve, a rev limiter and stall. Power goes through a clutch and a six-speed gearbox into the rear wheel. Physics runs at a fixed one-hundred-twentieth of a second, so frame rate never changes a result. A test replays the same inputs twice and expects identical results. The simulation never imports PixiJS, sound or the browser, so it is tested on its own. PixiJS only draws snapshots."

**2:20–2:45 Built with AI, with rules** (screen: `docs/`, `AGENTS.md`, `prompts/` folder, and `BUILD_LOG.md` in the editor)
> "We wrote the design and physics specs first, then fed an agent eight prompts one at a time. AGENTS.md set the rules: strict TypeScript, deterministic physics, no real brands, offline only, and tests and build must pass. We pinned four agent skills, and logged every session in a build log, with a person deciding what shipped. All art is drawn in code and all sound is generated live."

**2:45–3:00 Close and honesty** (screen: a final run ending in an S grade, then the repo URL and logo)
> "What we couldn't verify automatically: controller feel, rumble and sound, which we tuned by hand. Next up: start lights, a ghost rider and an attract mode for the booth. THROTTLE: pick up a controller and beat the clock. Thanks for watching."

### Shot and recording checklist
- Record at 1080p or higher with a controller if possible. Use `game-screenshots` or a screen recorder.
- Rehearse a clean run on each track, one deliberate crash, and one Pro launch.
- Record the voice-over separately and cut the footage to fit.
- Check that no real brand names or logos are on screen.
- Add captions and chapter timestamps in the YouTube description.

# Delivery Steps

### ✓ Step 1: Finalize narration and timing
A narration script is locked at about 380 words with timestamps.

- Review the draft sections against README and docs for accuracy.
- Trim or expand each section so the total is 2:50 to 3:00.
- Make sure Pro-mode and AI-process claims match docs/BUILD_LOG.md and docs/AI_STORY.md.

### ✓ Step 2: Prepare shot list and recording checklist
Every script section has a matching shot and a rehearsal note.

- Map each timestamp to a track, mode, or screen to capture.
- List the runs to rehearse: clean run, crash and respawn, Pro launch, results, leaderboard.
- Add notes for captions, YouTube description, chapters and the repo link.