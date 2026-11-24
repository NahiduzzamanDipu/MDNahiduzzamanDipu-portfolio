"""
Resize and convert images for the site.

    python tools/optimize_images.py SOURCE... --out static/img/projects/citizencare --widths 800 1600

Each source becomes <name>-<width>.webp for every width that is not larger than
the original, plus <name>.jpg at the largest width when --jpeg is given (use
that for profile photos: some crawlers and chat apps still prefer JPEG).
EXIF metadata (GPS position, camera serial) is dropped.

Needs Pillow:  pip install -r requirements-dev.txt
"""

from __future__ import annotations

import argparse
from pathlib import Path

from PIL import Image, ImageOps


def convert(src: Path, out: Path, widths: list[int], name: str | None, quality: int, jpeg: bool) -> list[Path]:
    out.mkdir(parents=True, exist_ok=True)
    stem = name or src.stem.lower().replace("_", "-").replace(" ", "-")
    written = []
    with Image.open(src) as im:
        im = ImageOps.exif_transpose(im)  # respect phone orientation, then drop EXIF
        if im.mode not in ("RGB", "RGBA"):
            im = im.convert("RGB")
        usable = sorted({min(w, im.width) for w in widths})
        for w in usable:
            h = round(im.height * w / im.width)
            resized = im.resize((w, h), Image.LANCZOS) if w != im.width else im.copy()
            path = out / f"{stem}-{w}.webp"
            resized.save(path, "WEBP", quality=quality, method=6)
            written.append(path)
        if jpeg:
            w = usable[-1]
            h = round(im.height * w / im.width)
            resized = im.resize((w, h), Image.LANCZOS) if w != im.width else im.copy()
            path = out / f"{stem}.jpg"
            resized.convert("RGB").save(path, "JPEG", quality=85, optimize=True, progressive=True)
            written.append(path)
    return written


def main() -> None:
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("sources", nargs="+", type=Path)
    p.add_argument("--out", type=Path, required=True)
    p.add_argument("--widths", type=int, nargs="+", default=[800, 1600])
    p.add_argument("--name", help="output base name (only with a single source)")
    p.add_argument("--quality", type=int, default=80)
    p.add_argument("--jpeg", action="store_true", help="also write a JPEG at the largest width")
    a = p.parse_args()
    if a.name and len(a.sources) > 1:
        p.error("--name only works with one source")
    for src in a.sources:
        for path in convert(src, a.out, a.widths, a.name, a.quality, a.jpeg):
            print(f"{path}  {path.stat().st_size // 1024} KB")


if __name__ == "__main__":
    main()
