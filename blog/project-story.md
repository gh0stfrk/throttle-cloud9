# Throttle

## Inspiration

I'm learning to ride a motorcycle right now. A real one. And nobody told me how much is going on at once: your right hand is on the throttle, your left is feeding out the clutch, your foot is looking for the next gear, and you're still trying to stay upright.

I got hooked on it straight away, and I wanted to put some of that feeling into a game.

I also pictured where it would be played: at an event booth, by someone who has never seen it before. They should be able to pick up the controller and be having fun within seconds. If they actually ride, there should be a clutch waiting for them.

## What it does

Throttle is a side-scrolling motorcycle time trial that runs in your browser. You get 60 seconds. Ride through a neon city at night, hit the ramps, hold your wheelies, land clean and beat the clock.

There are two ways to play:

- **Rookie** does the shifting and clutch work for you and helps you balance wheelies. One trigger, one stick, go.
- **Pro** gives you a 6-speed gearbox and a manual clutch. Let the revs drop too low and the bike stalls, just like mine does. You get 25% more points for the trouble.

And three tracks:

- **Neon Sprint** (par 32 s) is the friendly one, with rollers and tabletops.
- **Skyline Jump** (par 38 s) is all about big air.
- **Apex Ridge** (par 42 s) is a technical climb followed by a very fast way down.

Tricks, clean landings and leftover time earn points, and crashes take them away. Every run gets a grade from S to C. Make the top 10 and you get to enter your three initials, arcade style.

It works with Xbox, PlayStation and Switch Pro controllers, menus included, or with just a keyboard. Once it's loaded, it doesn't need the internet at all.

One thing I'd ask: **play it with the sound on.** There isn't a single audio file in the game. The engine, the exhaust pops, the wind and the synthwave soundtrack are all generated live by code while you ride.

## How I built it

The game is written in TypeScript, with PixiJS drawing everything and Planck.js handling the physics. The art is all SVG and code, including the bike, the rider and the exhaust flames.

The decision that helped me most was keeping the physics completely separate from the graphics. The simulation runs 120 times a second and has no idea a screen exists. That means I can test the bike without opening the game, and the same inputs always give the same run.

### Working with AI

AI wrote most of the code, and I want to be upfront about that. My job was deciding what the game should be, writing the specs, reviewing the changes and riding the thing over and over to see if it felt right.

I started with a rough prototype and a design brief made with Claude, then moved into JetBrains WebStorm for the real build, using Air and Junie.

I often had two sessions open side by side on different models. While one worked on tracks and graphics, the other took care of docs and checks.

![Two AI sessions running different models side by side in WebStorm](img/multi-agent-sessions-with-different-llms.png)
*Claude Opus and Gemini working in split tabs.*

For bigger changes I used Junie CLI in Plan Mode, so I could argue with the plan before any code got touched.

![Junie CLI running in WebStorm's terminal](img/junie-cli-terminal.png)
*Junie CLI in Plan Mode, inside WebStorm's terminal.*

Some of the diffs were huge. One was `+5359 -775`. Being able to review them file by file in WebStorm, and keep an eye on my AI usage in the same place, made that manageable.

![WebStorm's Agent Sessions panel with usage tracking and a multi-file diff](img/tracking-total-usage.png)
*Reviewing a big change and checking my usage.*

Every session also had to follow the same rules, written down in an `AGENTS.md` file: tests pass, the build passes, and whatever happened goes in the build log.

## Challenges I ran into

I write software for a living, but I had never made a game before. It showed.

**The bike that couldn't move.** Early on, the engine was making power and none of it was reaching the road. It turned out the wheels had never been properly connected to the physics world. I fixed it, then wrote tests so it could never quietly come back.

**The bike that moved too much.** Next, sending realistic engine torque through six gears made the physics unstable. I stopped pushing raw force into the wheel and instead gave it a target speed and a limit on how hard it could pull. That settled it down.

**Jumping blind.** On Skyline Jump you'd fly off a ramp with no idea where the ground was. Now the camera works out where you're going to land while you're still in the air, and zooms out to show you both the bike and the landing.

**Menus.** I thought controller support meant riding with a controller. Then I closed a menu, and the same button press grabbed the clutch. Making every screen behave properly on a gamepad was a job of its own.

**Making it fun.** This was the hardest one, because no test can tell you whether a game is fun. I'd change the suspension, ride, change how the bike leans in the air, ride again. The goal was a 60-second run that makes you say "okay, one more."

## Accomplishments that I'm proud of

I made a game! My first one, in a few days, and I enjoy playing it.

I'm also proud of what's underneath. There are 44 automated tests covering everything from gear shifts to camera framing, and they let me keep changing things without being scared of breaking the bike.

And I'm a little attached to the THROTTLE logo, which is made out of tyre tread.

## What I learned

**Know your game before you prompt.** When I could describe exactly how the bike should ride, AI got me there quickly. When my idea was fuzzy, so was the result.

**Settle the architecture early.** Two AI sessions can work on one codebase without tripping over each other, but only if the boundaries are clear from the start.

**Sound matters far more than I expected.** The game came alive the moment the engine note started following the throttle.

**Play it after every change.** Tests told me the bike worked. Only riding it told me whether it was any good.

## What's next for Throttle

- **Ghost racing**, so you can chase your own best run or the track record
- **Start lights**, with a time penalty if you jump the start
- **A boost meter** that fills up from wheelies and clean landings
- **A proper booth mode** that resets itself between players and shows a live leaderboard on a second screen
- **More tracks**, and a lot more time watching real people play

I still have plenty to learn on the real bike too. At least in this one, crashing only costs me points.
