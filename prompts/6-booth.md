Add the booth features from docs/DESIGN.md:

- Sponsor panels on trackside boards and the attract screen, read from public/sponsors.json: name, colors and an optional image. Ship three made-up sponsors. A missing or broken file must not stop the game.
- A pause when the controller disconnects during a ride, and a clean resume when it returns.
- The automatic return to attract after 15 s without input.
- An operator control to clear today's leaderboard: hold View and Menu together for 3 s, or press Ctrl+Shift+F9, then confirm.
- An optional QR code on the score screen. Its link points to a page in this same project that shows the result, reading it only from the link. The site address is a setting. Hide the code if the address isn't set.
- An npm script called "booth" that serves the finished build on this computer with no internet.

Write docs/BOOTH_SETUP.md for event staff who aren't developers. Cover starting the game full screen in Chrome with sound allowed, opening the leaderboard on a second monitor in the same browser profile, changing sponsors, clearing scores, and fixing common problems.
