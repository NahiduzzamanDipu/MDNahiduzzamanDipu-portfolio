"""
Render the whole portfolio to static files for Cloudflare Pages (or any static host).

    python manage.py build_site                       # uses SITE_URL from .env
    python manage.py build_site --site-url https://mdnahiduzzamandipu.top
    python manage.py build_site --local               # for previewing dist/ on http://localhost:8732

Output (default dist/):
    index.html, work/<slug>/index.html, 404.html     pages
    robots.txt, sitemap.xml, image-sitemap.xml       SEO files, absolute URLs from SITE_URL
    static/...                                       hashed, cache-forever assets
    _headers, _redirects                             Cloudflare Pages config (security headers, caching, old URLs)

The contact form posts to /api/contact, served by functions/api/contact.js.
"""

from __future__ import annotations

import base64
import hashlib
import json
import re
import shutil
import tempfile
from pathlib import Path
from urllib.parse import urlsplit

from django.conf import settings
from django.core.management import call_command
from django.core.management.base import BaseCommand, CommandError
from django.test import Client, override_settings

from portfolio import contributions, profile, seed, site_assets
from portfolio.sitemaps import public_pages

MEDIA_EXTENSIONS = {"image/jpeg": ".jpg", "image/png": ".png", "image/webp": ".webp", "image/gif": ".gif",
                    "image/avif": ".avif", "image/svg+xml": ".svg", "image/x-icon": ".ico",
                    "image/vnd.microsoft.icon": ".ico", "application/pdf": ".pdf"}
INLINE_SCRIPT = re.compile(r"<script(?![^>]*\bsrc=)(?![^>]*application/(?:ld\+)?json)[^>]*>(.*?)</script>", re.S)
LOCAL_URL = "http://localhost:8732"
# The admin panel's scripts, in load order: core defines window.Admin, shell starts the app.
ADMIN_SCRIPTS = [f"js/panel/{name}.js" for name in ("core", "forms", "charts", "overview", "content", "freelance", "inbox", "system", "shell")]


class Command(BaseCommand):
    help = "Render the portfolio to static files (dist/) for Cloudflare Pages."

    def add_arguments(self, parser):
        parser.add_argument("--out", default="dist", help="output folder (default: dist)")
        parser.add_argument("--site-url", default="", help="public address, e.g. https://name.pages.dev (default: SITE_URL)")
        parser.add_argument("--local", action="store_true", help=f"build for local preview at {LOCAL_URL}")
        parser.add_argument("--with-media", action="store_true",
                            help="include images and the CV uploaded in the admin (read from the configured storage)")
        parser.add_argument("--offline", action="store_true",
                            help="don't refresh the GitHub contribution calendar; use the saved copy")
        parser.add_argument("--skip-migrate", action="store_true",
                            help="don't run migrations first (use when building from the production database)")

    # ------------------------------------------------------------------ #

    def handle(self, *args, **opts):
        site_url = (LOCAL_URL if opts["local"] else (opts["site_url"] or settings.SITE_URL)).rstrip("/")
        parts = urlsplit(site_url)
        if parts.scheme not in ("http", "https") or not parts.netloc:
            raise CommandError(f"Not a valid site URL: {site_url!r}")
        if not opts["local"] and (parts.scheme != "https" or parts.hostname in ("localhost", "127.0.0.1")):
            raise CommandError(
                f"SITE_URL is {site_url!r}. Set SITE_URL in .env (or pass --site-url) to the public https:// "
                "address, or use --local to build a preview.")

        out = Path(opts["out"]).resolve()
        base = Path(settings.BASE_DIR).resolve()
        if out == base or base not in out.parents:
            raise CommandError("--out must be a folder inside the project.")

        self.stdout.write(f"Building for {site_url} -> {out}")
        if not opts["offline"]:
            updated, message = contributions.refresh()
            self.stdout.write(f"GitHub calendar: {'updated' if updated else 'not updated'} — {message}")
        if not opts["skip_migrate"]:
            call_command("migrate", interactive=False, verbosity=0)  # a fresh checkout gets its content here
        media: dict[str, tuple[str, bytes]] = {}

        with tempfile.TemporaryDirectory(prefix="portfolio-static-") as tmp:
            storage = {
                "default": settings.STORAGES["default"],
                "staticfiles": {"BACKEND": "django.contrib.staticfiles.storage.ManifestStaticFilesStorage"},
            }
            with override_settings(STATIC_ROOT=tmp, STORAGES=storage):
                call_command("collectstatic", interactive=False, verbosity=0, ignore_patterns=["admin", "*.txt", "*.md"])
                manifest = json.loads((Path(tmp) / "staticfiles.json").read_text(encoding="utf-8"))["paths"]
                with override_settings(DEBUG=False, STATIC_BUILD=True, STATIC_EXPORT_MEDIA=opts["with_media"],
                                       SITE_URL=site_url, ALLOWED_HOSTS=["testserver"], ASSISTANT_ENABLED=False,
                                       SECURE_SSL_REDIRECT=False, PUBLIC_SITE_REDIRECT=False):
                    site_assets.clear_cache()
                    pages = self.render_pages()
                    if opts["with_media"]:
                        media = self.export_media(pages, site_url)
                site_assets.clear_cache()

            # Write into a fresh folder, then swap, so a failed build never leaves a half-written dist/.
            staging = out.with_name(out.name + ".tmp")
            if staging.exists():
                shutil.rmtree(staging)
            staging.mkdir(parents=True)
            for rel, content in pages.items():
                target = staging / rel
                target.parent.mkdir(parents=True, exist_ok=True)
                target.write_text(content, encoding="utf-8")
            for hashed in sorted(set(manifest.values())):  # only fingerprinted files: safe to cache forever
                src = Path(tmp) / hashed
                dst = staging / "static" / hashed
                dst.parent.mkdir(parents=True, exist_ok=True)
                shutil.copy2(src, dst)
            for rel, (_url, body) in media.items():
                target = staging / rel
                target.parent.mkdir(parents=True, exist_ok=True)
                target.write_bytes(body)

        icon = Path(settings.BASE_DIR) / "static" / "img" / "favicon.ico"
        if icon.is_file():  # browsers and crawlers ask for /favicon.ico regardless of <link rel="icon">
            shutil.copy2(icon, staging / "favicon.ico")
        (staging / "_headers").write_text(self.headers(pages), encoding="utf-8")
        cv_static = "" if "resume.pdf" in media else manifest.get(profile.SITE["resume"], "")
        (staging / "_redirects").write_text(self.redirects(media, cv_static), encoding="utf-8")
        self.check_output(staging, site_url, media)

        if out.exists():
            shutil.rmtree(out)
        staging.rename(out)

        size = sum(f.stat().st_size for f in out.rglob("*") if f.is_file())
        html = [p for p in pages if p.endswith(".html")]
        self.stdout.write(self.style.SUCCESS(
            f"Built {len(html)} pages, {len(manifest)} static files, {len(media)} uploaded files, "
            f"{size / 1024:.0f} KB total -> {out}"))

    # ------------------------------------------------------------------ #

    def render_pages(self) -> dict[str, str]:
        client = Client()
        pages: dict[str, str] = {}

        def fetch(path: str, expect: int = 200) -> str:
            response = client.get(path)
            if response.status_code != expect:
                raise CommandError(f"{path} returned {response.status_code}, expected {expect}")
            return response.content.decode("utf-8")

        for page in public_pages():
            path = page["path"]
            pages[(path.strip("/") + "/index.html").lstrip("/")] = fetch(path)
        for name in ("robots.txt", "sitemap.xml", "image-sitemap.xml"):
            pages[name] = fetch("/" + name)
        # Not in the sitemap: the dashboard shell (noindex) and the default freelancing catalog for Pages Functions.
        pages["freelancing/admin/index.html"] = fetch("/freelancing/admin/")
        pages["freelancing/catalog.json"] = fetch("/freelancing/catalog.json")
        # The admin panel (/admin/, /admin/login/): a static app shell; everything else is behind /api/admin.
        from django.template.loader import render_to_string
        from portfolio import profile
        shell = render_to_string("admin_app/index.html", {
            "name": profile.IDENTITY["name"], "initials": profile.IDENTITY.get("initials", "ND"), "scripts": ADMIN_SCRIPTS})
        pages["admin/index.html"] = shell
        pages["admin/login/index.html"] = shell
        pages["404.html"] = fetch("/this-page-does-not-exist/", expect=404)
        return pages

    def export_media(self, pages: dict[str, str], site_url: str) -> dict[str, tuple[str, bytes]]:
        """
        Copy every admin-uploaded file the pages link to into the build.

        Files are fetched as an anonymous visitor, so only files the Django site
        already serves publicly can end up in the build. Returns
        {build path: (public URL the pages use, file bytes)}.
        """
        client = Client()
        found = set()
        prefix = re.escape(site_url)
        for content in pages.values():
            found.update(re.findall(r'(?:' + prefix + r')?(/media/file/\d+/)', content))
            if re.search(r'(?:' + prefix + r')?/resume\.pdf\b', content):
                found.add("/resume.pdf")
        exported = {}
        for url in sorted(found):
            response = client.get(url)
            if response.status_code != 200:
                raise CommandError(f"{url} returned {response.status_code}; it is linked from a page but not public")
            body = b"".join(response.streaming_content) if response.streaming else response.content
            if url == "/resume.pdf":
                exported["resume.pdf"] = (url, body)
                continue
            content_type = response.get("Content-Type", "").split(";")[0].strip()
            extension = MEDIA_EXTENSIONS.get(content_type)
            if not extension:
                raise CommandError(f"{url} has unsupported type {content_type!r}")
            asset_id = url.strip("/").rsplit("/", 1)[-1]
            exported[f"media/{asset_id}{extension}"] = (url, body)
        return exported

    def headers(self, pages: dict[str, str]) -> str:
        """Security headers + caching for Cloudflare Pages. Inline scripts are allowed by hash, not 'unsafe-inline'."""
        hashes = set()
        for content in pages.values():
            for body in INLINE_SCRIPT.findall(content):
                digest = base64.b64encode(hashlib.sha256(body.encode("utf-8")).digest()).decode()
                hashes.add(f"'sha256-{digest}'")

        script = ["'self'", *sorted(hashes)]
        connect = ["'self'", "https://api.github.com"]
        img = ["'self'", "data:", "https://avatars.githubusercontent.com",
               "https://raw.githubusercontent.com", "https://github.com",
               "https://user-images.githubusercontent.com", "https://private-user-images.githubusercontent.com",
               "https://github-production-user-asset-6210df.s3.amazonaws.com"]
        frame = []
        if site_assets.intro_video():
            frame.append("https://www.youtube-nocookie.com")
        # Google Analytics: allowed when a page actually loads the tag. The ID can come from the environment
        # or from Website Settings in the admin, so look at the rendered pages rather than one setting.
        # GA4 also sends hits to www.google.com/g/collect.
        if settings.GA4_MEASUREMENT_ID or any("googletagmanager.com/gtag/js" in c for c in pages.values()):
            script.append("https://www.googletagmanager.com")
            connect += ["https://*.google-analytics.com", "https://*.analytics.google.com",
                        "https://www.googletagmanager.com", "https://www.google.com"]
            img += ["https://*.google-analytics.com", "https://www.googletagmanager.com", "https://www.google.com"]
        # Cloudflare Web Analytics: Cloudflare injects its beacon on the custom domain by itself.
        script.append("https://static.cloudflareinsights.com")
        connect.append("https://cloudflareinsights.com")
        if settings.TURNSTILE_SITE_KEY:
            script.append("https://challenges.cloudflare.com")
            frame.append("https://challenges.cloudflare.com")
        csp = "; ".join(filter(None, [
            "default-src 'self'",
            "script-src " + " ".join(script),
            "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
            "font-src 'self' https://fonts.gstatic.com",
            "img-src " + " ".join(img),
            "connect-src " + " ".join(connect),
            ("frame-src " + " ".join(frame)) if frame else "",
            "frame-ancestors 'none'",
            "base-uri 'self'",
            "form-action 'self'",
            "object-src 'none'",
            "upgrade-insecure-requests",
        ]))
        return "\n".join([
            "/*",
            "  X-Content-Type-Options: nosniff",
            "  X-Frame-Options: DENY",
            "  Referrer-Policy: strict-origin-when-cross-origin",
            "  Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=()",
            "  Cross-Origin-Opener-Policy: same-origin",
            "  Strict-Transport-Security: max-age=31536000",
            f"  Content-Security-Policy: {csp}",
            "",
            "/static/*",
            "  Cache-Control: public, max-age=31536000, immutable",
            "",
            "/*.xml",
            "  Cache-Control: public, max-age=3600",
            "",
            "/media/*",
            "  Cache-Control: public, max-age=3600",
            "",
        ])

    def redirects(self, media: dict[str, tuple[str, bytes]] | None = None, cv_static: str = "") -> str:
        lines = []
        if cv_static:
            # /resume.pdf is the CV's stable address; without an uploaded CV it points at the bundled file.
            lines.append(f"/resume.pdf /static/{cv_static} 302")
        if media:
            # Pages keep the Django URLs (/media/file/12/); serve them from the exported files.
            lines.append("# Admin-uploaded files: Django URL → exported file (rewrite, not redirect)")
            for rel, (url, _body) in sorted(media.items()):
                if url.startswith("/media/file/"):
                    lines.append(f"{url} /{rel} 200")
                    lines.append(f"{url.rstrip('/')} /{rel} 200")
        lines.append("# Old URLs → current ones (Cloudflare Pages _redirects format)")
        for old, new in seed.RENAMED.items():
            lines.append(f"/work/{old}/ /work/{new}/ 301")
            lines.append(f"/work/{old} /work/{new}/ 301")
        lines.extend([
            "# The public writing section has been removed",
            "/blog / 301",
            "/blog/ / 301",
            "/blog/* / 301",
        ])
        return "\n".join(lines) + "\n"

    def check_output(self, root: Path, site_url: str, media: dict | None = None) -> None:
        """Fail the build if anything would leak a dev address or point at a missing file."""
        problems = []
        exported = {url for url, _body in (media or {}).values()}
        static_files = {p.relative_to(root).as_posix() for p in (root / "static").rglob("*") if p.is_file()}
        for page in root.rglob("*"):
            if page.suffix not in (".html", ".xml", ".txt") or not page.is_file():
                continue
            text = page.read_text(encoding="utf-8")
            for bad in ("testserver", "127.0.0.1", "nahiduzzaman.info", "csrfmiddlewaretoken"):
                if bad in text:
                    problems.append(f"{page.relative_to(root)} contains {bad!r}")
            for ref in re.findall(r'(?:src|href|content)="(?:' + re.escape(site_url) + r')?/(static/[^"?#\s]+)"', text):
                if ref not in static_files:
                    problems.append(f"{page.relative_to(root)} links to missing {ref}")
            for srcset in re.findall(r'srcset="([^"]+)"', text):
                for ref in re.findall(r"/(static/\S+)", srcset):
                    if ref not in static_files:
                        problems.append(f"{page.relative_to(root)} srcset links to missing {ref}")
            # Uploaded files only exist in a --with-media build; anything else would be a 404 on Pages.
            for ref in set(re.findall(r'(/media/file/\d+/|/resume\.pdf)\b', text)):
                if ref not in exported:
                    problems.append(f"{page.relative_to(root)} links to {ref}, which is not in the build")
        if problems:
            raise CommandError("Build check failed:\n  " + "\n  ".join(sorted(set(problems))))
