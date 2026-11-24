"""
Generate static/img/og.png — the 1200×630 card shown when the site is shared
(LinkedIn, WhatsApp, X, Slack…) and you have not added a social photo yet.

    python tools/make_og_image.py

Uses fonts that ship with Windows (Georgia, Consolas). On another OS pass
--fonts with a folder containing georgia.ttf, georgiai.ttf and consola.ttf.
Text comes from portfolio/profile.py, so re-run this after changing it.
"""

from __future__ import annotations

import argparse
import os
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")

from portfolio import profile  # noqa: E402  (plain module, no Django setup needed)

W, H = 1200, 630
BG, INK, INK2, INK3, LINE, ACCENT = "#0b0c0f", "#edebe5", "#a8a9ae", "#74767e", "#1d2027", "#ff6a33"


def main() -> None:
    p = argparse.ArgumentParser()
    p.add_argument("--fonts", default=r"C:\Windows\Fonts")
    p.add_argument("--out", default=str(ROOT / "static" / "img" / "og.png"))
    a = p.parse_args()
    f = Path(a.fonts)
    serif = ImageFont.truetype(str(f / "georgia.ttf"), 66)
    serif_i = ImageFont.truetype(str(f / "georgiai.ttf"), 66)
    mono = ImageFont.truetype(str(f / "consola.ttf"), 22)
    mono_s = ImageFont.truetype(str(f / "consola.ttf"), 20)

    im = Image.new("RGB", (W, H), BG)
    d = ImageDraw.Draw(im)
    for x in range(0, W, 56):  # faint measurement grid, as on the site
        d.line([(x, 0), (x, H)], fill=LINE)
    for y in range(0, H, 56):
        d.line([(0, y), (W, y)], fill=LINE)

    # detection-box corners around the text block
    x0, y0, x1, y1, c = 64, 64, W - 64, H - 64, 34
    for (cx, cy, dx, dy) in [(x0, y0, 1, 1), (x1, y0, -1, 1), (x0, y1, 1, -1), (x1, y1, -1, -1)]:
        d.line([(cx, cy), (cx + dx * c, cy)], fill=ACCENT, width=4)
        d.line([(cx, cy), (cx, cy + dy * c)], fill=ACCENT, width=4)

    name = profile.IDENTITY["name"].upper()
    tag_w = d.textlength(name, font=mono) + 28
    d.rectangle([100, 104, 100 + tag_w, 140], fill=ACCENT)
    d.text((114, 109), name, font=mono, fill=BG)

    # headline with the accent words in italic orange
    lines = [[("Building practical software", serif, INK)],
             [("with ", serif, INK), ("Python", serif_i, ACCENT), (", ", serif, INK), ("Django", serif_i, ACCENT),
              (" & AI.", serif, INK)]]
    y = 200
    for line in lines:
        x = 100
        for text, font, fill in line:
            d.text((x, y), text, font=font, fill=fill)
            x += d.textlength(text, font=font)
        y += 86

    d.text((100, 420), "Junior Python Developer · Junior Django Developer · Junior ML Engineer", font=mono_s, fill=INK2)
    d.text((100, 452), "Computer Science graduate · Bangladesh", font=mono_s, fill=INK3)
    d.ellipse([100, 512, 112, 524], fill="#4cc477")
    d.text((124, 506), profile.IDENTITY["availability"]["label"], font=mono_s, fill=INK2)

    im.save(a.out, optimize=True)
    print(f"wrote {a.out}  {Path(a.out).stat().st_size // 1024} KB")


if __name__ == "__main__":
    main()
