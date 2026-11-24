"""Prepare the supplied portrait for the portfolio and its browser icons."""

from pathlib import Path
import sys

from PIL import Image, ImageOps


source = Path(sys.argv[1])
root = Path(__file__).resolve().parents[1]
profile_dir = root / "static" / "images" / "profile"
icons_dir = root / "static" / "img"
profile_dir.mkdir(parents=True, exist_ok=True)

with Image.open(source) as original:
    image = ImageOps.exif_transpose(original).convert("RGB")
    image.thumbnail((1200, 1500), Image.Resampling.LANCZOS)
    image.save(profile_dir / "md-nahiduzzaman-dipu.jpg", "JPEG", quality=86, optimize=True)
    header = image.copy()
    header.thumbnail((240, 300), Image.Resampling.LANCZOS)
    header.save(profile_dir / "md-nahiduzzaman-dipu-header.webp", "WEBP", quality=82, method=6)

    side = min(*original.size, 1500)
    # Center the square on the face and hair for a readable small favicon.
    left = max(0, min(original.width - side, (original.width - side) // 2))
    top = max(0, min(original.height - side, 300))
    square = original.crop((left, top, left + side, top + side)).convert("RGB")
    square = ImageOps.fit(square, (512, 512), method=Image.Resampling.LANCZOS)
    square.resize((256, 256), Image.Resampling.LANCZOS).save(
        icons_dir / "favicon.png", "PNG", optimize=True
    )
    square.resize((180, 180), Image.Resampling.LANCZOS).save(
        icons_dir / "apple-touch-icon.png", "PNG", optimize=True
    )
    square.save(icons_dir / "favicon.ico", format="ICO", sizes=[(16, 16), (32, 32), (48, 48)])

print("Prepared profile portrait and favicon assets")
