Give the game its real look, following the Look section in docs/DESIGN.md. Don't change how the bike rides or any of the rules. If `docs/art/` has approved art, match it closely and use its files where they fit. It wins over the written description.

This step covers the world and the screens:
- The sky, stars and depth layers, including the shift to bluer while ahead of the ghost.
- The road face, with blue lines that stretch into speed streaks. Use a PixiJS shader.
- The HUD, start lights, mode choice, score screen, leaderboard and attract screen.
- Fonts from @fontsource/jetbrains-mono and @fontsource/graduate, bundled with the game. Both are under the OFL. Record them in docs/CREDITS.md.

Start with the ride screen only. Stop there, so I can look at it and send notes before you style the other screens.

It should look like a poster from any paused frame, and text must be readable from 3 metres away. Keep it at 60 fps at 1920x1080.
