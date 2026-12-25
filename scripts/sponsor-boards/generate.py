"""Draw sponsor logo boards and (optionally) rewrite the game's sponsor config from brands.json.

Standard library only. Rendering uses a locally installed Chrome or Edge in headless mode,
with the project's own OFL fonts from node_modules/@fontsource (run `npm install` first).

Usage (from the repo root):
  python scripts/sponsor-boards/generate.py                  # draw every board into public/sponsors/
  python scripts/sponsor-boards/generate.py --write-config   # also rewrite src/assets/sponsors*.json
  python scripts/sponsor-boards/generate.py --only torquex   # draw one board
  python scripts/sponsor-boards/generate.py --config-only    # rewrite config, draw nothing
  python scripts/sponsor-boards/generate.py --chrome "C:/path/to/chrome.exe"

See docs/SPONSORS.md for the full guide.
"""
import argparse
import json
import os
import pathlib
import shutil
import subprocess
import sys
import tempfile
from html import escape

HERE = pathlib.Path(__file__).resolve().parent
REPO = HERE.parent.parent
BRANDS_FILE = HERE / 'brands.json'
OUT_DIR = REPO / 'public' / 'sponsors'
CHIPS_FILE = REPO / 'src' / 'assets' / 'sponsors.json'
DETAILED_FILE = REPO / 'src' / 'assets' / 'sponsors-detailed.json'

# Board image size in pixels. Keep the ratio close to the board size in meters below (~2.7:1).
W, H = 960, 360
# Trackside board size in meters by tier: (width, height, elevation above the road).
BOARD_METERS = {'headline': (9.2, 3.4, 2.4), 'partner': (8.8, 3.3, 2.3)}
EMBLEMS = ('shield', 'ring', 'chevron', 'bolt', 'wave', 'drop')
TRACK_IDS = ('neon-sprint', 'skyline-jump', 'apex-ridge')

CHROME_CANDIDATES = [
    r'C:\Program Files\Google\Chrome\Application\chrome.exe',
    r'C:\Program Files (x86)\Google\Chrome\Application\chrome.exe',
    r'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
]
CHROME_NAMES = ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser', 'chrome', 'msedge']


def find_chrome(explicit: str | None) -> str:
    if explicit:
        return explicit
    for path in CHROME_CANDIDATES:
        if os.path.exists(path):
            return path
    for name in CHROME_NAMES:
        found = shutil.which(name)
        if found:
            return found
    sys.exit('Chrome/Edge not found. Pass --chrome "<path to chrome executable>".')


def emblem(kind: str, fg: str, accent: str) -> str:
    """Simple geometric marks in a 200x200 box placed at (40, 80)."""
    g = '<g transform="translate(40 80)">'
    if kind == 'shield':
        g += (f'<path d="M100 8 L180 36 V104 C180 150 146 182 100 196 C54 182 20 150 20 104 V36 Z" fill="none" stroke="{fg}" stroke-width="12"/>'
              f'<path d="M62 62 L100 150 L138 62" fill="none" stroke="{accent}" stroke-width="18"/>')
    elif kind == 'ring':
        g += (f'<circle cx="100" cy="100" r="84" fill="none" stroke="{fg}" stroke-width="12"/>'
              f'<path d="M40 82 H150 M56 104 H170 M40 126 H140" stroke="{accent}" stroke-width="12" stroke-linecap="round"/>')
    elif kind == 'chevron':
        g += (f'<path d="M24 40 L104 100 L24 160" fill="none" stroke="{accent}" stroke-width="22"/>'
              f'<path d="M84 40 L164 100 L84 160" fill="none" stroke="{fg}" stroke-width="22"/>')
    elif kind == 'bolt':
        g += (f'<circle cx="100" cy="100" r="88" fill="{accent}" opacity="0.16"/>'
              f'<path d="M116 12 L44 112 H96 L80 188 L158 80 H106 Z" fill="{accent}" stroke="{fg}" stroke-width="5" stroke-linejoin="round"/>')
    elif kind == 'wave':
        g += (f'<circle cx="100" cy="100" r="86" fill="none" stroke="{accent}" stroke-width="10"/>'
              f'<path d="M30 92 C55 62 80 62 100 92 S145 122 170 92" fill="none" stroke="{fg}" stroke-width="12" stroke-linecap="round"/>'
              f'<path d="M30 124 C55 94 80 94 100 124 S145 154 170 124" fill="none" stroke="{accent}" stroke-width="12" stroke-linecap="round"/>')
    elif kind == 'drop':
        g += (f'<path d="M100 10 C130 60 166 96 166 132 C166 170 136 194 100 194 C64 194 34 170 34 132 C34 96 70 60 100 10 Z" fill="{accent}"/>'
              f'<path d="M70 136 C70 154 82 166 100 168" fill="none" stroke="{fg}" stroke-width="10" stroke-linecap="round" opacity="0.85"/>')
    return g + '</g>'


def board_svg(b: dict) -> str:
    c = b['colors']
    bg, bg2, fg, accent = c['background'], c['background2'], c['text'], c['accent']
    name = escape(b['name'])
    # Shrink long names so they always fit beside the emblem.
    name_size = min(118, int(620 / (max(1, len(b['name'])) * 0.6)))
    return f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}">
  <defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="{bg}"/><stop offset="1" stop-color="{bg2}"/>
  </linearGradient></defs>
  <rect width="{W}" height="{H}" fill="url(#bg)"/>
  <path d="M700 0 H760 L600 {H} H540 Z" fill="{accent}" opacity="0.10"/>
  <path d="M790 0 H820 L660 {H} H630 Z" fill="{accent}" opacity="0.16"/>
  <path d="M850 0 H{W} V{H} H690 Z" fill="{fg}" opacity="0.05"/>
  {emblem(b['emblem'], fg, accent)}
  <text x="272" y="64" class="mono" font-size="22" letter-spacing="6" fill="{accent}">{escape(b['category'])}</text>
  <text x="268" y="{int(196 + name_size * 0.05)}" class="display" font-size="{name_size}" fill="{fg}">{name}</text>
  <rect x="272" y="232" width="96" height="8" fill="{accent}"/>
  <text x="272" y="290" class="mono" font-size="30" letter-spacing="7" fill="{fg}" opacity="0.88">{escape(b['tagline'])}</text>
  <rect y="{H - 14}" width="{W}" height="14" fill="{accent}"/>
</svg>'''


def page_html(svg: str) -> str:
    fonts = REPO / 'node_modules' / '@fontsource'
    display = fonts / 'chakra-petch' / 'files' / 'chakra-petch-latin-700-italic.woff2'
    mono = fonts / 'jetbrains-mono' / 'files' / 'jetbrains-mono-latin-700-normal.woff2'
    for f in (display, mono):
        if not f.exists():
            sys.exit(f'Missing font {f}. Run `npm install` first.')
    return f'''<!DOCTYPE html><html><head><meta charset="utf-8"><style>
@font-face {{ font-family: Display; src: url("{display.as_uri()}") format("woff2"); font-weight: 700; font-style: italic; }}
@font-face {{ font-family: Mono; src: url("{mono.as_uri()}") format("woff2"); font-weight: 700; }}
html, body {{ margin: 0; padding: 0; overflow: hidden; background: #000; }}
.display {{ font-family: Display; font-weight: 700; font-style: italic; }}
.mono {{ font-family: Mono; font-weight: 700; }}
</style></head><body>{svg}</body></html>'''


def render(brands: list[dict], chrome: str) -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as tmp:
        tmp_path = pathlib.Path(tmp)
        for b in brands:
            page = tmp_path / f"{b['id']}.html"
            page.write_text(page_html(board_svg(b)), encoding='utf-8')
            out = OUT_DIR / f"{b['id']}-banner.png"
            subprocess.run([
                chrome, '--headless=new', '--disable-gpu', '--hide-scrollbars',
                '--force-device-scale-factor=1', f'--window-size={W},{H}',
                '--virtual-time-budget=3000', f'--user-data-dir={tmp_path / "profile"}',
                f'--screenshot={out}', page.as_uri(),
            ], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
            print(f'drew {out.relative_to(REPO)}')


def write_config(data: dict) -> None:
    brands = data['brands']
    chips = [{'id': b['id'], 'name': b['name'], 'tagline': b['chipTagline'], 'accent': b['colors']['chip']} for b in brands]
    banners = []
    for b in brands:
        w, h, elev = BOARD_METERS[b['tier']]
        banners.append({
            'id': f"{b['id']}-banner",
            'name': b['name'],
            'tagline': b['tagline'],
            'tier': b['tier'],
            'accent': b['colors']['accent'],
            'background': b['colors']['background2'],
            'image': b.get('image', f"/sponsors/{b['id']}-banner.png"),
            'widthMeters': w,
            'heightMeters': h,
            'elevationMeters': elev,
            'tracks': b['tracks'],
        })
    detailed = {'title': data['title'], 'subtitle': data['subtitle'], 'banners': banners}
    CHIPS_FILE.write_text(json.dumps(chips, indent=2) + '\n', encoding='utf-8', newline='\n')
    DETAILED_FILE.write_text(json.dumps(detailed, indent=2) + '\n', encoding='utf-8', newline='\n')
    print(f'wrote {CHIPS_FILE.relative_to(REPO)} and {DETAILED_FILE.relative_to(REPO)}')
    for track in TRACK_IDS:
        lineup = [b['name'] for b in brands if b['tracks'] == 'all' or track in b['tracks']]
        print(f'  {track}: {", ".join(lineup) or "(no boards)"}')


def validate(data: dict) -> None:
    seen = set()
    for b in data['brands']:
        bid = b['id']
        assert bid not in seen, f'duplicate id {bid}'
        seen.add(bid)
        assert b['emblem'] in EMBLEMS, f'{bid}: emblem must be one of {EMBLEMS}'
        assert b['tier'] in BOARD_METERS, f'{bid}: tier must be headline or partner'
        assert b['tracks'] == 'all' or all(t in TRACK_IDS for t in b['tracks']), f'{bid}: unknown track in {b["tracks"]}'
        image = b.get('image')
        if image:
            assert (REPO / 'public' / image.lstrip('/')).exists(), f'{bid}: image file public{image} not found'
        for key, value in b['colors'].items():
            assert len(value) == 7 and value.startswith('#'), f'{bid}: colors.{key} must be #RRGGBB'


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--write-config', action='store_true', help='also rewrite src/assets/sponsors*.json')
    ap.add_argument('--config-only', action='store_true', help='rewrite config without drawing boards')
    ap.add_argument('--only', action='append', metavar='ID', help='draw only this brand id (repeatable)')
    ap.add_argument('--chrome', help='path to a Chrome or Edge executable')
    args = ap.parse_args()

    data = json.loads(BRANDS_FILE.read_text(encoding='utf-8'))
    validate(data)

    if not args.config_only:
        # Brands with their own "image" (e.g. a real logo file) are not drawn.
        drawable = [b for b in data['brands'] if 'image' not in b]
        if args.only:
            drawable = [b for b in drawable if b['id'] in args.only]
        render(drawable, find_chrome(args.chrome))
    if args.write_config or args.config_only:
        write_config(data)


if __name__ == '__main__':
    main()
