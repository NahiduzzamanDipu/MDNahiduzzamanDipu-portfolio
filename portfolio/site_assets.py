"""
Files the site uses only when you have added them: the CV PDF and profile photos.

Everything here checks whether the file actually exists in static/, so the site
never links to something that isn't there — drop the file in, rebuild, done.
"""

from __future__ import annotations

from functools import lru_cache

from django.conf import settings
from django.contrib.staticfiles import finders
from django.templatetags.static import static

from . import profile


@lru_cache(maxsize=None)
def exists(path: str) -> bool:
    return bool(path) and finders.find(path) is not None


def absolute(path: str) -> str:
    """Absolute public URL of a static file (hashed name in production builds)."""
    url = static(path)
    return url if url.startswith("http") else settings.SITE_URL + url


def cv_available() -> bool:
    return exists(profile.SITE["resume"])


def uploads_public() -> bool:
    """
    Whether pages should show files uploaded in the admin (photos, screenshots, CV).

    Always on the Django host. In the static build only with `build_site --with-media`,
    which copies those files into the build so the links work on Cloudflare Pages.
    """
    return not settings.STATIC_BUILD or settings.STATIC_EXPORT_MEDIA


def profile_photo(kind: str) -> str:
    """Static path of a profile photo ('main', 'professional', 'social'), or '' if not added yet."""
    cfg = profile.PROFILE_PHOTOS
    filename = cfg.get(kind, "")
    if not filename:
        return ""
    path = f"{cfg['folder']}/{filename}"
    return path if exists(path) else ""


def person_images() -> list[str]:
    """Absolute URLs of the photos that represent you in structured data."""
    paths = dict.fromkeys(p for p in (profile_photo("main"), profile_photo("professional")) if p)
    return [absolute(p) for p in paths]


def share_image() -> dict:
    """The image link previews use: your social photo card if present, else the generated text card."""
    path = profile_photo("social")
    if path:
        return {"path": path, "width": 1200, "height": 630, "alt": profile.PROFILE_PHOTOS["alt"]}
    return {"path": profile.SITE["og_image"], "width": 1200, "height": 630,
            "alt": f"{profile.IDENTITY['name']} — {profile.IDENTITY['tagline']}"}


def clear_cache() -> None:
    exists.cache_clear()
