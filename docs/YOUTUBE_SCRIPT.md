# THROTTLE: 3-minute demo video for the judges

Target length **2:50 to 3:00** (never over 3:00). About 370 words of narration at roughly 130 words per minute, with pauses on action shots. Every claim comes from `README.md` and `docs/BUILD_LOG.md`. If a feature changes before you record, change the line here first.

**What the judges should take away**, in this order:

1. It's fun and readable in seconds: a fan walks up and rides.
2. It's built for a real booth: attract demo, offline, controller or keyboard, a leaderboard, nobody loses a run.
3. There's a real skill gap: Auto for anyone, Manual (clutch and gears) for experts.
4. The bike is real physics, tested and deterministic.
5. It was built with AI in JetBrains tools, with rules, tests and a person deciding.

**Talking head.** Use **[CAM]** for full-screen you, **[PIP]** for you in a small corner over the game, and **[GAME]** / **[IDE]** for screen only. The face is used at the start and the end (to build trust) and in small windows in between. The game stays the star.

---

## Script

| Time | Shot | Narration |
|---|---|---|
| **0:00-0:08** Hook | **[GAME]** Apex Ridge, Auto: hit a launch ramp, fire boost (red-and-blue flame), ride a 360° loop | *(no voice for 2 s, engine sound only)* "This is THROTTLE: a motorcycle time trial built for an event booth." |
| **0:08-0:25** Who and why | **[CAM]** you, holding the controller | "Hi, I'm [name]. At a booth, a stranger picks up a controller and has to get it in seconds: no tutorial, no Wi-Fi, a queue behind them. So every run is sixty seconds, and the start line teaches you." |
| **0:25-0:35** Attract | **[GAME + PIP]** live attract demo: autopilot riding, TIME TO BEAT, sponsor strip. Press A | "When nobody's playing, it runs a live demo with the time to beat. Press any button and you're in." |
| **0:35-0:50** Ready and lights | **[GAME + PIP]** Track Select → Neon Sprint, Auto. Hold on the READY screen, press A, three reds, GO | "The start line shows the track, the mode and the controls for whatever you're holding, and waits until you're ready. Then three reds, a random hold, green. Jump it and you lose half a second." |
| **0:50-1:12** The run | **[GAME]** full screen: ride Neon Sprint with the see-through ghost ahead, a wheelie, a clean landing sticker, fire boost, cross the finish into confetti and fireworks | "Throttle, brake, lean. Wheelies, flips and clean landings score points and fill your boost: press B for thirty percent more drive. That faint bike is the ghost of the best-scoring run. Crash and you respawn, but the clock keeps going." |
| **1:12-1:25** Score | **[GAME + PIP]** results: grade, breakdown, reaction time, type a name, Top 5 | "You get a grade, your reaction time, and your name on the Top 5, saved on the machine." |
| **1:25-1:45** Skill gap | **[GAME]** press Y: the bike turns neon red, MANUAL tag. Hold clutch on the lights, rev, release on green, shift up through gears | "That's Auto. Manual is for experts: a red cafe racer with a clutch, six gears, and you can stall. Launch off the clutch on green, shift near the redline for extra boost, and score twenty-five percent more." |
| **1:45-2:02** Booth features | **[GAME]** pause menu (ghost toggle, exit to demo); then the second-screen leaderboard on a second monitor | "For the booth: a live leaderboard for a second screen. Fifteen idle seconds and it returns to the demo, but never from results or pause, so nobody loses a run. And the ghost can be switched off." |
| **2:02-2:22** Under the hood | **[GAME]** `F1` debug panel while riding, then **[IDE]** `src/sim/` and the terminal with `npm test` passing | "The bike isn't faked: Planck.js physics, sprung wheels, an engine with a torque curve, clutch and gearbox. A fixed hundred-and-twenty steps a second means frame rate never changes a result, and a hundred and fifty-three tests run the simulation on its own." |
| **2:22-2:48** Built with AI | **[IDE + PIP]** `AGENTS.md`, `prompts/`, `docs/BUILD_LOG.md` in the JetBrains IDE; one agent session in Air | "We wrote the design and physics docs first, then built it with AI agents in JetBrains tools: Junie in WebStorm and Air, then Claude Code. AGENTS.md is the rulebook: deterministic, offline, no real brands, tests must pass, a person decides what ships. Every session is in the build log. When boost first added no speed, a test caught it." |
| **2:48-3:00** Close | **[CAM]** you | "What we couldn't test automatically: controller feel, rumble and sound. We tuned those by playing. THROTTLE: pick up a controller and beat the clock." |

> Before recording, check two lines against the truth: the **tools line** at 2:22 (which JetBrains tools and agents you actually used; see the Tool column of `docs/BUILD_LOG.md`), and **"we tuned those by playing"** at the close (keep it only if you did).

---

## How to record it, step by step

### Step 1: Set up once

1. **Screen recorder:** [OBS Studio](https://obsproject.com) (free). Settings → Video: base and output **1920×1080, 60 fps**. Settings → Output: recording format **MKV** (survives a crash; Remux to MP4 afterwards), quality "Indistinguishable" or bitrate ~20,000 Kbps.
2. **Audio tracks:** in OBS, put the **game audio on track 1** and the **mic on track 2** (Settings → Output → Recording → Audio tracks 1 and 2; Edit → Advanced Audio Properties). Then you can turn the game down under your voice when editing.
3. **Webcam scene:** one OBS scene with only the webcam (for the [CAM] shots).
4. **Editor:** DaVinci Resolve (free), CapCut or Clipchamp. Anything that can cut clips, put the webcam in a corner and add captions.

### Step 2: Get the game ready

1. Run the production build, not the dev server, so it's smooth:
   ```bash
   npm run build
   npx vite preview
   ```
   Open the URL it prints in Chrome or Edge.
2. Browser: zoom **100%**, press **F11** for full screen, close other tabs, and turn on **Do Not Disturb** in Windows so no notifications pop up.
3. Plug in the controller **before** opening the page, and press a button so the hints show controller buttons.
4. Make a **ghost** to race: ride Neon Sprint in Auto once or twice and finish with a good score. The ghost is the top-scoring finished run on that track and mode.
5. Leaderboard: keep the sample entries so the board isn't empty, and add your own score from the practice run.
6. Volume around **80%**, music on (`K` toggles it). Don't press `V` (reduced motion), because it turns off shake and flashes.
7. If you'll show the second screen, open it now with **2ND SCREEN** in the bottom bar and put it on the second monitor in full screen.

### Step 3: Record the game footage (B-roll) first

Record each shot as its own clip, and take several of each. You'll pick the best ones when editing. Start every clip 2 s early and stop 2 s late.

| # | Clip | How to get it |
|---|---|---|
| 1 | Hook: Apex Ridge ramp, boost, loop | Press `3`, Auto. Practice until you clear a ramp with the boost flame on and ride a loop. Keep 8 s |
| 2 | Attract demo | Pause → **EXIT TO DEMO SCREEN**, wait 5 s, then press A |
| 3 | Track select → READY → lights → GO | Start on Track Select, pick Neon Sprint, **wait 3 s on the READY screen** so viewers can read it, press A |
| 4 | False start (optional) | Throttle on red, so **FALSE START +0.50 S** shows |
| 5 | Full run with ghost, boost, sticker, finish | One clean run. Wheelie, a clean landing, press B when the meter says PRESS B, cross the line, **let the confetti play** |
| 6 | Results and name entry | Type a short name and save, then show the Top 5 |
| 7 | Manual launch | Press `Y` / `M`: red bike, MANUAL tag. Hold clutch through the reds, rev, release on green, shift up 2-3 times |
| 8 | Pause menu | Press View: move to **GHOST RIDER**, toggle it, then show **EXIT TO DEMO SCREEN** (don't choose it) |
| 9 | Second-screen leaderboard | Film the second monitor, or record it as its own window |
| 10 | Telemetry panel | Press `F1` while riding for 5 s: FPS, display refresh rate, frame-time graph, live engine data |

Tip: **record with the controller.** Judges should see that it's built for a gamepad. Keyboard is fine for the shots where your hands don't matter.

### Step 4: Record the code and tool footage

1. In the JetBrains IDE you built with, use a **large font** (Settings → Editor → Font, 18-20) and the **Presentation Mode** or Zoom so code is readable on a phone.
2. Clips to record (about 5 s each, scrolling slowly):
   - `AGENTS.md`, top to bottom.
   - The `prompts/` folder with the eight build stages.
   - `docs/BUILD_LOG.md`, scrolling through the dated rows.
   - `src/sim/` in the project tree (the simulation with no drawing code).
   - A terminal running `npm test`, ending on **153 passed**.
   - If you can: a short clip of an agent session in Air or Junie doing a task. This is the strongest proof for the AI workflow judging.
3. Before recording, close anything with personal info: email, other projects, notifications, the `.env` or tokens.

### Step 5: Record the talking head (A-roll)

1. **Camera** at eye level, about an arm's length away. Phone camera or a webcam at 1080p.
2. **Light** in front of you (a window or a lamp behind the camera), never behind you.
3. **Background** plain and tidy. A clear t-shirt or one with no big logos.
4. **Mic:** a headset or lav mic close to your mouth beats the laptop mic. Record in a small room with soft things (a bed, curtains), and turn off fans.
5. **Look at the lens**, not the screen. Hold the controller in the [CAM] shots: it tells the story without words.
6. Read the narration **one section at a time**. Do each section 2-3 times and keep the best. Smile at the start of each take, and pause 1 s before and after so it's easy to cut.
7. For the voice over game shots, either keep the webcam on (for [PIP]) or record voice only. Same mic either way so it sounds consistent.

### Step 6: Edit

1. Lay down your voice first, then cut the game clips to fit it, following the times in the script.
2. **[PIP]:** webcam in the **bottom-left corner**, about 20% of the width, with a thin border. It must not cover the **HUD** (time top-right, speed and boost bottom-right) or the start-line text in the middle.
3. **Audio:** voice at about -6 dB, game around **-20 dB under the voice** and back to about -10 dB on the no-voice moments (hook, finish fireworks).
4. **Captions:** add them burned in or as a subtitle file. Many judges watch muted. Check the spellings THROTTLE, Planck.js, PixiJS, Junie, Air.
5. Optional on-screen labels (small, 2 s each): "Auto", "Manual", "+0.50 s false start", "153 tests passing".
6. End card (2-3 s): THROTTLE logo and the repo link `github.com/gh0stfrk/throttle-cloud9`.
7. Export **1080p, 60 fps (or 30), H.264 MP4**.

### Step 7: Check before uploading

- [ ] Length is **under 3:00**.
- [ ] Watch it once **muted**: the captions alone should tell the story.
- [ ] Watch it once **on a phone**: text and code are readable.
- [ ] No notifications, emails, passwords or tokens on screen.
- [ ] No real sponsor logos in the game footage (the in-game sponsors are made up; see `docs/SPONSORS.md`).
- [ ] Every feature shown works the way the narration says.

### Step 8: Upload

1. Upload to YouTube as **Public** or **Unlisted** (follow the hackathon's rule), and open the link in a private window to check that it plays when logged out.
2. Title, for example: *THROTTLE: a booth motorcycle time trial built with AI in JetBrains tools*.
3. Paste the description below, then the link into Devpost.

---

## YouTube description and chapters

```text
THROTTLE: a motorcycle time trial for an event booth that runs in the browser, offline, with a controller or keyboard.
Repo: https://github.com/gh0stfrk/throttle-cloud9

0:00 Hook
0:08 The booth problem
0:25 Attract demo
0:35 Ready, start lights, false start
0:50 A full run: ghost, boost, finish
1:12 Score and Top 5
1:25 Auto vs Manual: the skill gap
1:45 Booth features
2:02 Under the hood: real physics, 153 tests
2:22 Built with AI in JetBrains tools
2:48 What we couldn't test automatically
```

Update the chapter times after editing if a section moves.
