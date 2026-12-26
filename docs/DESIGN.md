# Game design

Title: **Throttle**. Keep the name in one constant (`GAME_NAME` in `src/config.ts`).

A fan walks up to an event booth, picks up a controller, and races a motorcycle over a fixed course against the clock and a ghost rider. A ride lasts up to 60 seconds. Anyone can play with one trigger and one stick. Experts gain time with manual gears and clutch.

**The problem it solves:** booth staff need something that draws a crowd, keeps the line moving, needs no explaining, and resets itself between players.

## The run

1. **Attract:** the ghost rides the course while the screen shows the time to beat. Any button continues.
2. **Mode:** Rookie (automatic) or Pro (manual). Each has its own leaderboard and ghost.
3. **Ready, then start lights:** the start line first shows the track name, ride mode and controls, and waits until the rider presses READY (Ctrl on keyboard; A on controller, held as the clutch in Pro). Then red lights, a random 1-2.5 s wait, then green. The clock starts at green.
4. **Ride:** hills, ramps and a finish line. Side view, left to right, the same course every time.
5. **End:** cross the finish line or reach 60 s. Finishing sets off confetti and fireworks before the results open.
6. **Score:** score, time, rank and reaction time. Top 10 enter three initials.
7. Back to attract. After 15 s without input, the start line, Tracks and Leaderboard screens return to attract by itself. The results / name entry screen and the pause menu never do, so nobody loses a run.

### Rules

- **Reaction time:** from green to the first throttle in Rookie, or the clutch release in Pro. Going before green is a false start and adds 0.50 s.
- **Crash:** after about 1 s, the rider restarts upright and stopped at the last checkpoint. The clock keeps running. Checkpoints are about 100 m apart, on flat ground.
- **Boost:** fired with B (controller) or Shift / B (keyboard) in both modes when the meter is full. The meter starts each run full, refills slowly over time and faster from wheelies, clean landings and, in Pro, shifts made close to the redline. It adds about 30% drive for 1.5 s, and the exhaust flame turns red-and-blue in both modes while it burns.
- **Ghost:** the top-scoring finished run per track and mode (score already rewards time; time only breaks a tie), saved offline, replays as a see-through bike. Players who find it distracting can switch it off in the pause menu (GHOST RIDER); the choice is saved.
- **Ranking:** finishers by time, then non-finishers by distance.
- **Course length:** tuned so a clean Rookie ride takes 45-50 s.

## Controls

| Action | Controller | Keyboard | Mode |
|---|---|---|---|
| Throttle (analog) | RT | W / Up | Both |
| Brake (analog) | LT | S / Down | Both |
| Lean back / forward | Left stick | A D / Left Right | Both |
| Shift up / down | RB / LB | E / Q | Pro |
| Clutch (hold) | A | Space | Pro |
| Boost | B | Shift / B | Both |
| Ready (start line) | A | Ctrl | Both |
| Ghost rider on / off (saved) | Pause menu | G / pause menu | Both |
| Confirm in menus | A | Enter | Both |
| Pause / resume (pause menu also has Exit to demo) | View | Esc | Both |
| Volume | Pause menu: VOLUME row, D-pad left/right | - / = (or the volume slider in the bottom bar) | Both |

While the bike waits on the start line, these riding controls show under the track name for the device the player last used. They fade out slowly once the rider moves off.

A second-screen live leaderboard (`leaderboard.html`, opened from the 2ND SCREEN button) rotates through one tab per track, showing the Auto and Manual top 5 side by side, for a booth TV.

## Look

Bold, punchy and full of motion, for a young crowd. **No clouds anywhere.**

| Name | Hex | Use |
|---|---|---|
| Blue | `#00AEEF` | Road lines, UI accents, bike panels |
| White | `#FFFFFF` | Bike body, text |
| Night navy | `#06101F` | Sky, background |
| Mid navy | `#0B2A4A` | Depth layers |
| Amber | `#FFB547` | Boost, new best, score |
| Pink | `#FF318C` | New record moments only |
| Neon red | `#FF1F45` | Manual mode only: bike accents, rider suit and helmet, headlight, exhaust flame, start-line MANUAL tag |

- **Road:** a thick road face under the wheels, with glowing blue lines that stretch into streaks as speed rises.
- **Bike:** white body, blue panels, a big race number 9, hand-drawn doodles drifting slowly across the fairing, a varsity-patch badge on the tank. All original drawings.
- **Sky:** navy with twinkling four-point stars and two or three depth layers of simple shapes. It turns bluer while the player is ahead of the ghost.
- **Pop-ups:** tilted stickers such as "CLEAN LANDING!" and "+20 BOOST".
- **Effects:** screen shake and color offset in short bursts only, never constant. Provide one setting that turns both off.
- **Type:** JetBrains Mono for numbers, a varsity-style font for GO, FINISH and the leaderboard.
- Text must be readable from 3 metres away.

## Booth features

- Full screen, fully offline, and ready in under 5 minutes.
- A second window shows the live leaderboard on another monitor of the same computer.
- Sponsor panels on trackside boards and the attract screen come from one JSON file. We ship made-up placeholder sponsors.
- A hidden operator control clears today's leaderboard, with a confirmation.
- Unplugging the controller during a ride pauses the game until it's back.
- The score screen can show a QR code whose link holds the result. The booth itself needs no internet and stores no personal data beyond initials.
