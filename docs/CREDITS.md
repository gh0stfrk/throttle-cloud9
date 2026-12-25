# Credits

Third-party material in this repository and its license. Add a row for every font, sound, image or other file that was not made for this project.

## Agent skills

Copied unchanged into `.agents/skills/`. Each folder keeps its upstream `LICENSE`, and the Apache-2.0 folders also keep the upstream `NOTICE`.

| Skill | Folder | Source | Commit | License |
|---|---|---|---|---|
| pixijs | `.agents/skills/pixijs` | [pixijs/pixijs-skills](https://github.com/pixijs/pixijs-skills/tree/2760d8c8b8430f903fc0629b42d9b4ae4aa4d7e0/skills/pixijs) | `2760d8c8b8430f903fc0629b42d9b4ae4aa4d7e0` | MIT |
| level-design | `.agents/skills/level-design` | [gamedev-skills/awesome-gamedev-agent-skills](https://github.com/gamedev-skills/awesome-gamedev-agent-skills/tree/47ad654288b1dfa9056d8109af64e0e337e9e4d9/skills/disciplines/level-design) | `47ad654288b1dfa9056d8109af64e0e337e9e4d9` | Apache-2.0 |
| game-feel | `.agents/skills/game-feel` | [gamedev-skills/awesome-gamedev-agent-skills](https://github.com/gamedev-skills/awesome-gamedev-agent-skills/tree/47ad654288b1dfa9056d8109af64e0e337e9e4d9/skills/disciplines/game-feel) | `47ad654288b1dfa9056d8109af64e0e337e9e4d9` | Apache-2.0 |
| web-game-playtest | `.agents/skills/web-game-playtest` | [gamedev-skills/awesome-gamedev-agent-skills](https://github.com/gamedev-skills/awesome-gamedev-agent-skills/tree/47ad654288b1dfa9056d8109af64e0e337e9e4d9/skills/web-engines/web-game-playtest) | `47ad654288b1dfa9056d8109af64e0e337e9e4d9` | Apache-2.0 |
| game-ui-ux | `.agents/skills/game-ui-ux` | [gamedev-skills/awesome-gamedev-agent-skills](https://github.com/gamedev-skills/awesome-gamedev-agent-skills) | installed via `skills` CLI | Apache-2.0 |

## Fonts, sounds and images

| Asset | Package / Path | Source | License |
|---|---|---|---|
| Chakra Petch (600, 700, 700-italic) | `@fontsource/chakra-petch` | [Fontsource / Google Fonts](https://fontsource.org/fonts/chakra-petch) | SIL OFL-1.1 |
| JetBrains Mono (600, 700) | `@fontsource/jetbrains-mono` | [Fontsource / JetBrains](https://fontsource.org/fonts/jetbrains-mono) | SIL OFL-1.1 |
| Fictional MotoGP-style test sponsors (VELOCE MOTO, KAZE RACING, STAHLWERK, SURGE RUSH, NITRO WAVE, HYPERBOLT, TORQUEX, SLIPSTREAM, AURUM FLOW) | `public/sponsors/<id>-banner.png` | Made-up brands, logos drawn as SVG by `scripts/sponsor-boards/generate.py` from `scripts/sponsor-boards/brands.json` and rendered to PNG with headless Chrome; text set in the OFL fonts above. Not real companies | MIT |

All other art is drawn in code/SVG and all sound is generated with Web Audio.
