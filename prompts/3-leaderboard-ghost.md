Add the leaderboard and ghost described in docs/DESIGN.md.

Leaderboard:
- Saved on this computer, separate for Rookie and Pro, and kept after a browser restart.
- Initials are entered with the stick and A button. Block an obvious list of offensive three-letter entries.
- A second window at /?view=board shows the live top 10, for another monitor. It updates immediately when a run ends, without internet.

Ghost:
- Record the bike's positions and angles over time, not the button presses, and smooth between samples on playback.
- Ship one ghost file per mode. Add a developer-only way to export my last run as that file, because I'll record the pace rider myself.
- Show the ghost see-through, with a live time gap to it. The ghost also rides in the attract screen.
- The game must still work if a ghost file or saved score is missing or damaged.

Test the saving, sorting and ghost playback.
