"""
Photo gallery.

Drop image files into static/img/photos/ and they appear on /photos/, in the
image sitemap and in the structured data — no database, no upload step, and
they deploy with the rest of the site.

Search engines learn who is in a picture from three things: the file name,
the alt text, and the words on the page around it. So:

  * name files after yourself:  md-nahiduzzaman-dipu-01.jpg, md-nahiduzzaman-dipu-graduation.jpg
  * give each one a caption in profile.PHOTO_CAPTIONS (optional but worth it)

Images must be visible on a public page to be indexed. A picture hidden with
CSS, or one that only crawlers can see, is ignored by Google Images and can
get a site penalised — which is why the gallery is a real page, simply kept
out of the main navigation.
"""

from __future__ import annotations

import re

from django.conf import settings

from . import profile

EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp"}
FOLDER = "img/photos"


def list_photos() -> list[dict]:
    root = settings.BASE_DIR / "static" / FOLDER
    if not root.is_dir():
        return []
    name = profile.IDENTITY["name"]
    captions = getattr(profile, "PHOTO_CAPTIONS", {})
    photos = []
    for i, f in enumerate(sorted(p for p in root.iterdir() if p.suffix.lower() in EXTENSIONS), start=1):
        caption = captions.get(f.name, "")
        if not caption:
            # Fall back to the file name: "md-nahiduzzaman-dipu-graduation.jpg" → "graduation"
            words = re.sub(r"[-_]+", " ", f.stem)
            words = re.sub(r"(?i)\b(md|nahiduzzaman|dipu|photo|img|image)\b|\d+", " ", words).strip()
            caption = re.sub(r"\s+", " ", words).capitalize()
        photos.append({
            "path": f"{FOLDER}/{f.name}",
            "file": f.name,
            "caption": caption,
            # Alt text always carries the full name — it is what ties the image to a name search.
            "alt": f"{name} — {caption}" if caption else f"{name}, Machine Learning Engineer from Dhaka, Bangladesh (photo {i})",
            "title": f"{name} — {caption}" if caption else f"{name} — photo {i}",
        })
    return photos
