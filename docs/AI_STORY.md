# How we built this game with AI in JetBrains tools

<!--
Entry for the bonus prize, Best AI-Powered Workflow Story. Judges look at how clearly and
completely it shows our use of JetBrains IDEs, Junie or Air. Fill it from BUILD_LOG.md.
Every claim needs something to point at: a commit, screenshot or before/after clip.
Delete these comments before submitting.
-->

## The short version

<!-- Three sentences: what we built, how long it took, which JetBrains tools and agents did what. -->

## How we worked

<!-- The loop: design file, prompt, agent works, review the diff in WebStorm, ride it, send notes. One screenshot of each step. -->

## Three problems worth telling

### 1. The bike that couldn't move

**What went wrong.** In the first build (19 December, WebStorm with Junie), the engine was making power, but none of it was reaching the road.

**What the agent tried.** [you fill in: what Junie tried first, if anything, before the real cause was found]

**What a person noticed.** [you fill in: how you spotted it, e.g. riding it and seeing the bike go nowhere]

**What fixed it.** The wheels had never been properly connected to the physics world: their joints, including the motor that drives the rear wheel, weren't registered with it. Junie registered both wheel joints with the world. Then we added tests so it can't quietly come back: the bike must drive forward on full throttle in both modes, and the world must hold exactly two wheel joints (`tests/riding.test.ts`, *"keeps the wheels attached to the frame"*).

**Lesson.** "The bike moves when you ride it" sounds too obvious to test, until it breaks. Now it's a test of its own.

*Evidence: `docs/BUILD_LOG.md` (19 December, WebStorm / Junie), `tests/riding.test.ts`, "The bike that couldn't move" in `blog/project-story.md`.*

### 2. The boost that did nothing, twice

**What went wrong, the first time.** On 26 December the agent (Claude Code) built the boost: a meter that fills from stunts and gives 30% more drive for 1.5 seconds. Its first attempt raised the limit on how hard the rear-wheel motor may pull while boosting. On screen it looked done: a meter, a flame, a sound.

**What caught it.** A test the agent wrote alongside the feature: two identical bikes, one boosted and one not, with the same inputs. The boosted bike had to end up further ahead. It didn't, so the test failed.

**Why.** Earlier in the project we stopped pushing raw force into the wheel, because it made the physics unstable (*"The bike that moved too much"* in `blog/project-story.md`). Instead, the wheel has a **target speed** plus a limit on how hard it may pull. Raising the limit does nothing when the wheel is already at its target speed. The fix was to put the extra 30% where the power comes from: a torque multiplier in the engine and drivetrain (`src/sim/engine.ts`, `src/sim/drivetrain.ts`). The test then passed.

**What went wrong, the second time.** The test proved the boost worked, but the developer played it and said *"the boost mode doesn't seem to work."* They were right, for a reason no test checked:
- In Auto it fired by itself when the meter was full, so there was no button to press.
- In Manual the meter started empty and filled only from stunts, so a new player could press the button for a whole run and nothing happened.

**What fixed it.** A design change, not a code fix. Boost now fires on a button in both modes (Shift or B on the keyboard, B on a controller). The meter starts every run full and refills slowly by itself. Pressing too early shows *BOOST CHARGING*. While boosting, the exhaust flame turns red and blue, so you can *see* it.

**Lesson.** The test answered "does boost add drive?" Only a person playing could answer "can a stranger at a booth tell that boost exists?" We needed both.

*Evidence: `docs/BUILD_LOG.md` (26 December), `tests/boost.test.ts` (*"gives more drive: a boosted bike gets further than an identical unboosted one"*, *"starts every run full, so the first press always works"*), commit `9a54335`.*

### 3. The stutter that only one screen could see

**What went wrong.** On 27 December the developer reported that the bike was stuttering, in play and in the demo, and that it hadn't before. The night before, they had switched their monitor to 144 Hz, though at first nobody connected the two.

**What the agent tried.** It measured before changing any code, and compared the build before that day's features with the new one:
- frame times and a CPU profile in a headless browser, then in a real window;
- the bike's motion in the simulation over 40 seconds on every track.

Every number matched between the two builds. So it wasn't slowness and it wasn't the physics. That ruled out the obvious suspects: the new boost, ghost and start lights.

**What the measurements showed.** Frames were arriving every 7 ms (a 144 Hz screen), but the physics runs a fixed 120 steps a second. The game drew whatever the latest step produced, so about one frame in six had nothing new to show. The bike and camera froze for one frame, about 20 times a second. On a 60 Hz screen every frame gets exactly two steps, which is why it was never seen before.

**What fixed it.** The bike and camera are now drawn *between* the last two physics steps (`src/render/render-pose.ts`). It's drawing only, so results stay identical at any frame rate, which is a rule in `AGENTS.md`. The developer then asked for a proper telemetry panel (F1) with FPS and the estimated refresh rate. Browsers can't report the refresh rate, so it's worked out from frame timing, and the next problem like this will be visible at a glance.

**Lesson.** Measure first. The new features were the obvious suspects, and changing them would have fixed nothing. The real cause was a person's new monitor and a game loop that only ever looked right at 60 Hz.

*Evidence: `docs/BUILD_LOG.md` (27 December, two rows), `tests/render-pose.test.ts`, `tests/frame-stats.test.ts`, commit `1bcaef8`.*

## What AI did well, and what needed a person

<!-- Be specific. Riding feel, course design and taste are likely on the person side. -->

## Work done outside JetBrains tools

An early prototype, the planning documents and the starting prompts were made with Claude Code in VS Code and a Claude web chat. The game itself was then built in WebStorm.

<!-- Check that the last sentence is still true when you submit. -->
