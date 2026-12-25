# Sponsors: how to change them

This guide is for anyone, human or agent, who needs to swap the game's sponsors: new made-up brands, or real sponsor data for an event. No game code needs to change. Sponsors live in two JSON files and a folder of images.

## Where sponsors show up

| Place in the game | Comes from | How it is filled |
|---|---|---|
| Front (attract) screen chips | `src/assets/sponsors.json` | The **first 4** entries, in file order |
| Small trackside boards (name + tagline, drawn in code) | `src/assets/sponsors.json` | Every entry, cycled across each map's 6 board slots |
| Big trackside image boards | `src/assets/sponsors-detailed.json` | Entries whose `tracks` include that map, in **file order**, into the map's slots. If a map has more slots than entries, the list repeats |

Big board slots per map (from `bannerPositions` in `src/sim/course.ts`):

| Map id | Name | Big board slots |
|---|---|---|
| `neon-sprint` | NEON SPRINT | 4 |
| `skyline-jump` | SKYLINE JUMP | 4 |
| `apex-ridge` | APEX RIDGE | 5 |

## Files

| File | What it is |
|---|---|
| `scripts/sponsor-boards/brands.json` | **Source of truth.** One entry per brand: name, taglines, colours, emblem, tier and maps |
| `scripts/sponsor-boards/generate.py` | Draws a 960x360 PNG board per brand into `public/sponsors/` and can rewrite both JSON configs from `brands.json` |
| `src/assets/sponsors.json` | Front-screen chips and small trackside boards (generated) |
| `src/assets/sponsors-detailed.json` | Big image boards (generated) |
| `public/sponsors/<id>-banner.png` | Board images, served at `/sponsors/<id>-banner.png` |
| `docs/CREDITS.md` | Where every image's source and license must be recorded |

The JSON configs can also be edited by hand. If you do, don't run the generator with `--write-config` afterwards, because it overwrites them from `brands.json`.

## Option A: made-up sponsors (recommended for the public repo)

1. Edit `scripts/sponsor-boards/brands.json`. Each brand looks like this:

   ```json
   {
     "id": "torquex",
     "name": "TORQUEX",
     "tagline": "SYNTHETIC MOTOR OIL",
     "chipTagline": "MOTOR OIL",
     "category": "OFFICIAL LUBRICANT",
     "emblem": "drop",
     "tier": "headline",
     "colors": {
       "background": "#0B0B0C",
       "background2": "#1D1A12",
       "text": "#FFFFFF",
       "accent": "#F2B705",
       "chip": "#F2B705"
     },
     "tracks": ["neon-sprint"]
   }
   ```

   | Field | Meaning |
   |---|---|
   | `id` | Unique, lowercase, hyphens. The image becomes `public/sponsors/<id>-banner.png` |
   | `name` | Big name on the board and chip. Keep it to about 12 characters; longer names are drawn smaller |
   | `tagline` | Line under the name on the big board |
   | `chipTagline` | Short line on the front-screen chip and small trackside board |
   | `category` | Small label at the top of the big board, e.g. `OFFICIAL ENERGY DRINK` |
   | `emblem` | Logo shape: `shield`, `ring`, `chevron`, `bolt`, `wave` or `drop` |
   | `tier` | `headline` (bigger board, "HEADLINE SPONSOR" tag) or `partner` |
   | `colors` | `#RRGGBB` values. `background`/`background2` is the board gradient (`background2` also tints the board frame in game), `text` the name, `accent` the emblem/stripes/tagline in game, `chip` the dot on the front-screen chip |
   | `tracks` | Map ids from the table above, or `"all"` |
   | `image` | Optional. Set it to use your own image file instead of a drawn board (see Option B) |

   `title` and `subtitle` at the top of the file set the heading of the front-screen sponsor panel.

2. From the repo root, with `npm install` already run and Chrome or Edge installed:

   ```bash
   python scripts/sponsor-boards/generate.py --write-config
   ```

   It checks the file, draws every board, rewrites both JSON configs and prints each map's line-up. Pass `--chrome "<path>"` if Chrome isn't found automatically, or `--only <id>` to redraw one board. It uses only Python's standard library and the project's own OFL fonts.

3. Delete PNGs in `public/sponsors/` for brands you removed. Update the sponsor row in `docs/CREDITS.md`, then do the checks below.

## Option B: real sponsor data (event build)

Read this first. `AGENTS.md` says no real logos or names from Cloud9, JetBrains, Riot or any sponsor in this repo, and every image here needs a license that allows a public repo. Real sponsor logos are trademarks: you need the sponsor's permission to use them, and they should **not** be committed to this public repo. Keep real data on your machine or in a private fork or branch, and get the brand owner's OK. `tests/assets.test.ts` also fails on purpose if a Cloud9, JetBrains or Riot name appears in the sponsor files.

With permission in hand:

1. Get each logo board as a PNG or JPG, **960x360** or any image of about 2.7:1. It is stretched to fill the board, so a different ratio looks squashed. Put it in `public/sponsors/`. The tests require the path to match `/sponsors/<name>.png|jpg|jpeg`.
2. Either:
   - **Through brands.json:** add `"image": "/sponsors/your-file.png"` to the brand. The generator then skips drawing it and writes that path into the config. Run `python scripts/sponsor-boards/generate.py --write-config`. Brands without `image` are still drawn, so you can mix real and made-up ones.
   - **By hand:** edit `src/assets/sponsors-detailed.json` (set `image`, `name`, `tagline`, `accent`, `background`, `tier`, `tracks`) and `src/assets/sponsors.json` (chips).
3. No image yet? Set `"image": null` in `sponsors-detailed.json`. The board then falls back to the name and tagline drawn in code. A missing or broken image file falls back the same way.
4. Record where each image came from and its terms in `docs/CREDITS.md`.

## Rules the config must keep

Checked by `tests/assets.test.ts`:

- At least 4 entries in `sponsors.json` and 3 in `sponsors-detailed.json`.
- Every `accent` and `background` is `#RRGGBB`, and sizes are positive.
- `image` is `null` or `/sponsors/<file>.png|jpg|jpeg`, and **at least 3** big boards have an image.
- **Every map gets at least 3 big boards** through its `tracks` lists.
- No Cloud9, JetBrains or Riot names.

Not checked by tests, so check them yourself (the generator checks the first three):

- Ids are unique.
- `tracks` only uses the map ids above.
- The image file really exists in `public/sponsors/`. A missing file quietly falls back to the text board.
- Different categories sit next to each other in file order, so a map doesn't show two oil boards in a row.
- No network images. The game must run offline at the booth.

## Checks after any change

```bash
npm test        # config rules above
npm run build   # type check and production build
npm run dev     # look at the front screen and ride each map past the boards
```

Then add a row to `docs/BUILD_LOG.md`.
