# Throttle

## Inspiration

I'm learning to ride a motorcycle right now. A real one. And nobody told me how much is going on at once: your right hand is on the throttle, your left is feeding out the clutch, your foot is looking for the next gear, and you're still trying to stay upright.

I got hooked on it straight away, and I wanted to put some of that feeling into a game.

I also pictured where it would be played: at an event booth, by someone who has never seen it before. They should be able to pick up the controller and be having fun within seconds. If they actually ride, there should be a clutch waiting for them.

## What it does

Throttle is a side-scrolling motorcycle time trial that runs in your browser. You get 60 seconds. Ride through a neon city at night, hit the ramps, hold your wheelies, land clean and beat the clock.

There are two ways to play:

- **Auto** does the shifting and clutch work for you and helps you balance wheelies. One trigger, one stick, go.
- **Manual** puts you on a red cafe racer with a thumping single-cylinder engine, a 6-speed gearbox and a real clutch. You have to pull the clutch to shift, and if the revs drop too low the bike stalls, just like mine does. You get 25% more points for the trouble.

And three tracks:

- **Neon Sprint** (par 32 s) is the friendly one, with rollers and tabletops.
- **Skyline Jump** (par 38 s) is all about big air.
- **Apex Ridge** (par 44 s) is a technical climb with big launch ramps and two full 360° loops, followed by a very fast way down.

Every run starts like a real race. You line up and press READY, three red lights come on, and after a random pause the lights go out. Go too early and you lose half a second. Your reaction time is on the results screen.

On the way you can pull wheelies, nose wheelies, backflips and frontflips. Stunts and clean landings fill a **boost** meter that gives you a short burst of extra power. A see-through **ghost rider** replays your best run on that track, so there's always someone to chase.

Stunts, clean landings and leftover time earn points, and crashes take them away. Every run gets a grade from S to C. Make the top 5 and you get to put your name on the board. The finish line has confetti and fireworks.

It was built for a booth, so it acts like one. When nobody is playing, a live demo rides itself across all three tracks and shows the time to beat. Any button wakes it up, and if a player walks away it goes back to the demo by itself. A second screen can show a live leaderboard for every track.

It works with Xbox, PlayStation and Switch Pro controllers, menus included, or with just a keyboard. Once it's loaded, it doesn't need the internet at all.

**You can play it right now at [gh0stfrk.github.io/throttle-cloud9](https://gh0stfrk.github.io/throttle-cloud9/).** There's no server behind it, so your scores and your ghost are saved only in your own browser, and the game says so on the front screen and next to the leaderboard.

One thing I'd ask: **play it with the sound on.** There isn't a single audio file in the game. The engine, the exhaust pops, the clutch, the fireworks, the wind and the synthwave soundtrack are all generated live by code while you ride.

## How I built it

The game is written in TypeScript, with PixiJS drawing everything and Planck.js handling the physics. The art is all SVG and code, including both bikes, the rider and the exhaust flames.

The decision that helped me most was keeping the physics completely separate from the graphics. The simulation runs 120 times a second and has no idea a screen exists. That means I can test the bike without opening the game, and the same inputs always give the same run. Even the random pause before the start lights comes from outside the simulation, so the bike itself never gets a random number.

There are two builds. The booth build stays on `main` and runs from a laptop with no internet. The website build lives on its own branch, and every push to it runs the tests, builds the game and publishes it to GitHub Pages. Putting it in a subfolder broke the sponsor boards at first, because their images pointed at the root of the site, so now every file path goes through the site's base address, and a test checks it.

Even the screenshots and video clips for this page came from code. A script opens the game in a headless browser at 1920x1080, plugs in a virtual controller, lets the demo autopilot ride, and waits for moments like the start lights, a loop or a crash before it takes the shot. When the game changes, I run it again instead of chasing a good frame by hand.

### Working with AI

AI wrote most of the code, and I want to be upfront about that. My job was deciding what the game should be, writing the specs, reviewing the changes and riding the thing over and over to see if it felt right.

I started with a rough prototype and a design brief made with Claude, then moved into JetBrains WebStorm for the real build, using Air and Junie. For the last stretch (start lights, boost, the ghost, the second screen and the final polish) I mostly used Claude Code inside Air.

I often had two sessions open side by side on different models. While one worked on tracks and graphics, the other took care of docs and checks.

![Two AI sessions running different models side by side in WebStorm](img/multi-agent-sessions-with-different-llms.png)
*Claude Opus and Gemini working in split tabs.*

For bigger changes I used Junie CLI in Plan Mode, so I could argue with the plan before any code got touched.

![Junie CLI running in WebStorm's terminal](img/junie-cli-terminal.png)
*Junie CLI in Plan Mode, inside WebStorm's terminal.*

Some of the diffs were huge. One was `+5359 -775`. Being able to review them file by file in WebStorm, and keep an eye on my AI usage in the same place, made that manageable.

![WebStorm's Agent Sessions panel with usage tracking and a multi-file diff](img/tracking-total-usage.png)
*Reviewing a big change and checking my usage.*

Every session also had to follow the same rules, written down in an `AGENTS.md` file: tests pass, the build passes, and whatever happened goes in the build log. No AI agent commits anything. I review every change and commit it myself.

## Challenges I ran into

I write software for a living, but I had never made a game before. It showed.

**The bike that couldn't move.** Early on, the engine was making power and none of it was reaching the road. It turned out the wheels had never been properly connected to the physics world. I fixed it, then wrote tests so it could never quietly come back.

**The bike that moved too much.** Next, sending realistic engine torque through six gears made the physics unstable. I stopped pushing raw force into the wheel and instead gave it a target speed and a limit on how hard it could pull. That settled it down.

**The boost that did nothing, twice.** The first version of boost raised that pull limit, which does nothing when the wheel is already at its target speed. It looked finished on screen, but a test with two identical bikes, one boosted and one not, showed they finished level. The fix was to add the extra power in the engine itself. Then I played it and couldn't tell boost was there: in Auto it fired by itself, and in Manual the meter started empty. The test said it worked. Only playing it showed that a stranger at a booth would never find it. Now there's a button in both modes, and the meter starts each run full.

**The stutter only my screen could see.** One day the bike started to stutter, and the obvious suspects were the features I'd just added. Instead of changing them, I had the agent measure first. Every number matched the older build. The real cause was my new 144 Hz monitor: the physics runs 120 steps a second, so about one frame in six had nothing new to draw. The game now draws the bike between the last two physics steps, and the results stay exactly the same at any frame rate. I also got a proper telemetry panel (F1) out of it, so I'll see the next problem like this straight away.

**Jumping blind.** On Skyline Jump you'd fly off a ramp with no idea where the ground was. Now the camera works out where you're going to land while you're still in the air, and zooms out to show you both the bike and the landing.

**Menus.** I thought controller support meant riding with a controller. Then I closed a menu, and the same button press grabbed the clutch. Making every screen behave properly on a gamepad was a job of its own. It kept happening, too: choosing "Exit to demo" with the A button sent you straight back to track select, because the demo screen saw that A was still held down and woke up.

**Making it fun.** This was the hardest one, because no test can tell you whether a game is fun. I'd change the suspension, ride, change how the bike leans in the air, ride again. The goal was a 60-second run that makes you say "okay, one more."

## Accomplishments that I'm proud of

I made a game! My first one, in a little over a week, and I enjoy playing it.

I'm also proud of what's underneath. There are 162 automated tests covering everything from gear shifts and start lights to camera framing and the ghost rider. They let me keep changing things without being scared of breaking the bike.

It's ready for a real booth: a self-running demo, a leaderboard for a second screen, a pause menu, a volume slider, an on-screen keyboard for names, and protection against a player who wanders off halfway through. And anyone can play it online, not just people at the booth.

And I'm a little attached to the THROTTLE logo, which is made out of tyre tread.

## What I learned

**Know your game before you prompt.** When I could describe exactly how the bike should ride, AI got me there quickly. When my idea was fuzzy, so was the result.

**Settle the architecture early.** Two AI sessions can work on one codebase without tripping over each other, but only if the boundaries are clear from the start.

**Measure before you fix.** When something feels wrong, the newest change looks guilty. With the stutter it was innocent, and only measuring showed that.

**Sound matters far more than I expected.** The game came alive the moment the engine note started following the throttle.

**Play it after every change.** Tests told me the bike worked. Only riding it told me whether it was any good.

## What's next for Throttle

Most of my old wish list made it into the game: ghost racing, start lights, a boost meter, a proper booth mode and a live second-screen leaderboard. What's left:

- **A ghost in the demo**, so the attract screen races the track record
- **A sky that turns bluer** when you're ahead of your ghost
- **More tracks**, and a lot more time watching real people play

I still have plenty to learn on the real bike too. At least in this one, crashing only costs me points.
