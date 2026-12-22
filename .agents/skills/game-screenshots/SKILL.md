---
name: game-screenshots
description: >
  Captures clean, reproducible gameplay and UI screenshots of a running browser game
  for Devpost, READMEs, and hackathon showcases using a zero-dependency headless
  Edge/Chrome CDP runner. Use when you need high-resolution screenshots of active
  gameplay, stunts/action shots, and menus without adding Playwright or extra npm
  dependencies.
---

# Game screenshots for Devpost & showcases

Capture crisp, verified screenshots of a running web game by driving real keyboard and
mouse inputs in a headless Chromium browser (Microsoft Edge, Google Chrome, or Chromium)
over the Chrome DevTools Protocol (CDP) using Node.js 22+'s built-in `WebSocket`.

## When to use

- Producing a set of polished gameplay and UI screenshots for Devpost, GitHub READMEs,
  or release notes.
- Re-capturing the exact same showcase shots after visual, HUD, or level changes.
- Verifying that the production build renders cleanly with zero console/page errors.

## Prerequisites

- **Node.js 22+** (uses built-in `WebSocket` and `fetch`; zero npm packages required).
- **Microsoft Edge**, **Google Chrome**, or **Chromium** installed locally.
- A built `dist/` folder (`npm run build`) or a running loopback dev server (`npm run dev`).

## Quick start

From the repository root:

```bash
npm run build
node .agents/skills/game-screenshots/scripts/capture-screenshots.mjs \
  --dist dist \
  --plan .agents/skills/game-screenshots/plans/throttle-devpost.json \
  --out docs/screenshots
```

Or against an already-running local dev server:

```bash
node .agents/skills/game-screenshots/scripts/capture-screenshots.mjs \
  --url http://127.0.0.1:5173 \
  --plan .agents/skills/game-screenshots/plans/throttle-devpost.json \
  --out docs/screenshots
```

Pass `--browser "<path>"` if auto-detection doesn't find your Chromium/Edge/Chrome binary.

## Writing a shot plan (`plan.json`)

A plan specifies the viewport, an optional wait selector, and a sequential list of real
input actions and screenshot captures:

```json
{
  "viewport": [1600, 900],
  "waitForSelector": "canvas",
  "settleMs": 700,
  "steps": [
    { "capture": "01-start-grid" },
    { "down": "KeyW" },
    { "wait": 900 },
    { "press": "KeyE" },
    { "down": "KeyF" },
    { "wait": 900 },
    { "capture": "02-high-speed-action" },
    { "up": "KeyF" },
    { "up": "KeyW" },
    { "press": "KeyT" },
    { "wait": 350 },
    { "capture": "03-track-select" }
  ]
}
```

### Supported step types

| Step | Parameters | Description |
| --- | --- | --- |
| `capture` | `"name"` (string) | Saves `<out>/<name>.png` using CDP `Page.captureScreenshot`. |
| `wait` | `ms` (number) | Waits for real animation/physics time to advance. |
| `down` | `code` (string, e.g. `"KeyW"`, `"ArrowRight"`) | Holds a keyboard key down until a matching `up`. |
| `up` | `code` (string) | Releases a held keyboard key. |
| `press` | `code` (string) or `{ "code": "KeyE", "holdMs": 80 }` | Dispatches `keyDown`, waits `holdMs` (default 80 ms), then `keyUp`. |
| `click` | `selector` (CSS string) | Clicks the center of the first matching visible DOM element. |

## Devpost showcase guidelines

1. **Resolution & aspect ratio**: Use `1600×900` or `1920×1080` (16:9) for gallery
   screenshots so HUD typography and telemetry arcs stay razor-sharp. Keep the separate
   project thumbnail at 3:2 (`1200×800`).
2. **Tell the full story in 4–6 shots**:
   - Opening / hero frame (bike, logo, HUD, arena)
   - High-speed action (exhaust flame, boost, speed streaks, climbing RPM)
   - Signature mechanic (airborne jump + Action Mode camera pullback + landing guide)
   - Key UI screens (Track Select, Top 10 Leaderboard / Finish Results)
3. **Always inspect the pixels**: Open every generated PNG and check `<out>/report.json`.
   Confirm zero `pageErrors` / `consoleErrors`, no black/blank frames, no clipped text,
   and that the action moment actually landed where intended. Adjust `wait` timings in
   the plan and re-run if an action shot was captured too early or too late.
