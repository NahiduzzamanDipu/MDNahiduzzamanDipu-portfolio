"""Generate a 1200 x 630 Open Graph card using the real profile portrait.

    python tools/make_og_image.py

The source portrait is static/images/profile/md-nahiduzzaman-dipu.jpg. The
output path matches PROFILE_PHOTOS["social"], so Open Graph and X cards use it
automatically on the next static build.
"""

from __future__ import annotations

import argparse
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
W, H = 1200, 630
CREAM, OLIVE, GREEN, ORANGE, BROWN = "#fefae0", "#606c38", "#283618", "#dda15e", "#bc6c25"


def cover_crop(image: Image.Image, size: tuple[int, int]) -> Image.Image:
    width, height = size
    scale = max(width / image.width, height / image.height)
    image = image.resize((round(image.width * scale), round(image.height * scale)), Image.Resampling.LANCZOS)
    left = (image.width - width) // 2
    top = (image.height - height) // 2
    return image.crop((left, top, left + width, top + height))


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--fonts", default=r"C:\Windows\Fonts")
    parser.add_argument("--out", default=str(ROOT / "static" / "images" / "profile" / "md-nahiduzzaman-dipu-social.jpg"))
    args = parser.parse_args()

    fonts = Path(args.fonts)
    serif = ImageFont.truetype(str(fonts / "georgia.ttf"), 52)
    mono = ImageFont.truetype(str(fonts / "consola.ttf"), 18)
    mono_small = ImageFont.truetype(str(fonts / "consola.ttf"), 16)

    image = Image.new("RGB", (W, H), CREAM)
    draw = ImageDraw.Draw(image)

    # Photo panel on the right, using the same supplied portrait as the site.
    photo_path = ROOT / "static" / "images" / "profile" / "md-nahiduzzaman-dipu.jpg"
    with Image.open(photo_path) as portrait:
        photo = cover_crop(portrait.convert("RGB"), (438, 590))
    draw.rounded_rectangle((733, 20, 1171, 610), radius=18, fill=OLIVE)
    mask = Image.new("L", photo.size, 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, 437, 589), radius=14, fill=255)
    image.paste(photo, (733, 20), mask)

    draw.rectangle((60, 70, 72, 104), fill=BROWN)
    draw.text((90, 75), "PORTFOLIO  /  BANGLADESH", font=mono, fill=OLIVE)
    draw.text((60, 145), "MD Nahiduzzaman", font=serif, fill=GREEN)
    draw.text((60, 207), "Dipu", font=serif, fill=GREEN)
    draw.line((60, 295, 670, 295), fill=ORANGE, width=4)
    draw.text((60, 330), "Python & Django Web Developer", font=mono, fill=OLIVE)
    draw.text((60, 368), "Software projects · Applied ML · Computer Vision", font=mono_small, fill=GREEN)
    draw.rounded_rectangle((60, 490, 670, 548), radius=10, fill=GREEN)
    draw.ellipse((82, 513, 94, 525), fill=ORANGE)
    draw.text((108, 505), "OPEN TO JUNIOR ROLES + FREELANCE", font=mono_small, fill=CREAM)

    output = Path(args.out)
    output.parent.mkdir(parents=True, exist_ok=True)
    image.save(output, "JPEG", quality=88, optimize=True, progressive=True)
    print(f"wrote {output} ({image.width}x{image.height}, {output.stat().st_size // 1024} KB)")


if __name__ == "__main__":
    main()
