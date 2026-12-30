"""
Django settings for the MD Nahiduzzaman Dipu portfolio.

Everything environment-specific is read from environment variables (or a
`.env` file next to manage.py). Copy `.env.example` to `.env` to start.
"""

import os
from pathlib import Path
from urllib.parse import parse_qs, unquote, urlparse

BASE_DIR = Path(__file__).resolve().parent.parent

try:  # optional — lets you keep settings in a .env file
    from dotenv import load_dotenv

    load_dotenv(BASE_DIR / ".env")
except ImportError:  # pragma: no cover
    pass


def env_bool(name: str, default: bool = False) -> bool:
    return os.environ.get(name, str(default)).strip().lower() in {"1", "true", "yes", "on"}


def env_list(name: str, default: str = "") -> list[str]:
    return [v.strip() for v in os.environ.get(name, default).split(",") if v.strip()]


# --------------------------------------------------------------------------- #
# Core
# --------------------------------------------------------------------------- #

DEBUG = env_bool("DJANGO_DEBUG", True)

SECRET_KEY = os.environ.get("DJANGO_SECRET_KEY", "")
if not SECRET_KEY:
    if not DEBUG:
        raise RuntimeError("Set DJANGO_SECRET_KEY when DJANGO_DEBUG is off.")
    SECRET_KEY = "dev-only-insecure-key-change-me"

ALLOWED_HOSTS = env_list("DJANGO_ALLOWED_HOSTS", "localhost,127.0.0.1,[::1]")
CSRF_TRUSTED_ORIGINS = env_list("DJANGO_CSRF_TRUSTED_ORIGINS")
USE_X_FORWARDED_HOST = env_bool("USE_X_FORWARDED_HOST", False)
SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")

# Set to 1 when running behind a reverse proxy (Render, Railway, nginx…).
TRUST_X_FORWARDED_FOR = env_bool("TRUST_X_FORWARDED_FOR", False)

# The ONE place the public address is configured. Canonical URLs, Open Graph,
# structured data, robots.txt and the sitemaps are all built from it. Set it in
# .env (or pass --site-url to `manage.py build_site`). Moving to a custom domain
# later = change this value and rebuild.
SITE_URL = (os.environ.get("SITE_URL") or os.environ.get("RENDER_EXTERNAL_URL")
            or "http://127.0.0.1:8000").rstrip("/")

# True while `manage.py build_site` renders the static version for Cloudflare Pages.
STATIC_BUILD = env_bool("STATIC_BUILD", False)

# Where the contact form posts in the static build (a Cloudflare Pages Function).
STATIC_CONTACT_ENDPOINT = os.environ.get("STATIC_CONTACT_ENDPOINT", "/api/contact")

# True while `build_site --with-media` copies admin-uploaded images and the CV
# into the static build, so the published Pages site shows what the CMS shows.
STATIC_EXPORT_MEDIA = env_bool("STATIC_EXPORT_MEDIA", False)

# On the Django host (Render), send public visitors to the published site at
# SITE_URL. The admin, static files and APIs stay here; the signed-in owner can
# still preview public pages on this host. Off by default (local development).
PUBLIC_SITE_REDIRECT = env_bool("PUBLIC_SITE_REDIRECT", False)

# "Publish site" in the admin dashboard starts the GitHub Actions workflow that
# rebuilds the static site and deploys it to Cloudflare Pages. The token needs
# only "Actions: read and write" on this one repository. Server-side only.
GITHUB_PUBLISH_TOKEN = os.environ.get("GITHUB_PUBLISH_TOKEN", "").strip()
GITHUB_PUBLISH_REPO = os.environ.get("GITHUB_PUBLISH_REPO", "NahiduzzamanDipu/MDNahiduzzamanDipu-portfolio").strip()
GITHUB_PUBLISH_WORKFLOW = os.environ.get("GITHUB_PUBLISH_WORKFLOW", "publish-pages.yml").strip()
GITHUB_PUBLISH_REF = os.environ.get("GITHUB_PUBLISH_REF", "main").strip()

# Optional integrations — each one is only added to the page when its value is set.
GA4_MEASUREMENT_ID = (os.environ.get("GA4_MEASUREMENT_ID", "").strip()
                      or "G-9J0E4ZY9ZZ")
GOOGLE_SITE_VERIFICATION = (os.environ.get("GOOGLE_SITE_VERIFICATION", "").strip()
                            or "n_wHd8GZ4xTCQvQzSz_ogLVdHbLLGMGxrav2ZsBwi5M")
BING_SITE_VERIFICATION = os.environ.get("BING_SITE_VERIFICATION", "").strip()
TURNSTILE_SITE_KEY = os.environ.get("TURNSTILE_SITE_KEY", "").strip()          # Cloudflare Turnstile (public key)
TURNSTILE_SECRET_KEY = os.environ.get("TURNSTILE_SECRET_KEY", "").strip()

INSTALLED_APPS = [
    "django.contrib.admin",
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "django.contrib.messages",
    "django.contrib.staticfiles",
    "django.contrib.sitemaps",
    "storages",
    "portfolio",
]

MIDDLEWARE = [
    "django.middleware.security.SecurityMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "django.contrib.messages.middleware.MessageMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
    "portfolio.middleware.CMSAdminAccessMiddleware",
    "portfolio.middleware.PublicSiteRedirectMiddleware",
    "portfolio.middleware.SiteMaintenanceMiddleware",
]

try:  # WhiteNoise serves static files in production without nginx.
    import whitenoise  # noqa: F401

    MIDDLEWARE.insert(1, "whitenoise.middleware.WhiteNoiseMiddleware")
    HAS_WHITENOISE = True
except ImportError:  # pragma: no cover
    HAS_WHITENOISE = False

ROOT_URLCONF = "config.urls"

TEMPLATES = [
    {
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        "DIRS": [BASE_DIR / "templates"],
        "APP_DIRS": True,
        "OPTIONS": {
            "context_processors": [
                "django.template.context_processors.request",
                "django.contrib.auth.context_processors.auth",
                "django.contrib.messages.context_processors.messages",
                "portfolio.context_processors.site",
            ],
        },
    },
]

WSGI_APPLICATION = "config.wsgi.application"

DATABASE_URL = os.environ.get("DATABASE_URL", "").strip()
if DATABASE_URL:
    parsed_db = urlparse(DATABASE_URL.replace("postgres://", "postgresql://", 1))
    if parsed_db.scheme not in {"postgresql", "postgresql+psycopg"}:
        raise RuntimeError("DATABASE_URL must use PostgreSQL.")
    db_options = parse_qs(parsed_db.query)
    DATABASES = {"default": {
        "ENGINE": "django.db.backends.postgresql",
        "NAME": unquote(parsed_db.path.lstrip("/")),
        "USER": unquote(parsed_db.username or ""),
        "PASSWORD": unquote(parsed_db.password or ""),
        "HOST": parsed_db.hostname or "",
        "PORT": parsed_db.port or 5432,
        "CONN_MAX_AGE": int(os.environ.get("DB_CONN_MAX_AGE", "60")),
        "CONN_HEALTH_CHECKS": True,
        "OPTIONS": {k: v[-1] for k, v in db_options.items() if k in {"sslmode", "application_name"}},
    }}
else:
    if not DEBUG and env_bool("REQUIRE_POSTGRES", True):
        raise RuntimeError("Set DATABASE_URL to a persistent PostgreSQL database in production.")
    # SQLITE_PATH lets the publish pipeline build from a snapshot of the D1 content database.
    DATABASES = {"default": {"ENGINE": "django.db.backends.sqlite3", "NAME": os.environ.get("SQLITE_PATH") or BASE_DIR / "db.sqlite3"}}

AUTH_PASSWORD_VALIDATORS = [
    {"NAME": "django.contrib.auth.password_validation.UserAttributeSimilarityValidator"},
    {"NAME": "django.contrib.auth.password_validation.MinimumLengthValidator"},
    {"NAME": "django.contrib.auth.password_validation.CommonPasswordValidator"},
    {"NAME": "django.contrib.auth.password_validation.NumericPasswordValidator"},
]

LANGUAGE_CODE = "en-us"
TIME_ZONE = "Asia/Dhaka"
USE_I18N = True
USE_TZ = True

DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"

# --------------------------------------------------------------------------- #
# Static & media
# --------------------------------------------------------------------------- #

STATIC_URL = "static/"
STATICFILES_DIRS = [BASE_DIR / "static"]
STATIC_ROOT = BASE_DIR / "staticfiles"

MEDIA_URL = "media/"
MEDIA_ROOT = BASE_DIR / "media"

STORAGES = {
    "default": {"BACKEND": "django.core.files.storage.FileSystemStorage", "OPTIONS": {"location": MEDIA_ROOT}},
    "staticfiles": {
        "BACKEND": (
            "whitenoise.storage.CompressedManifestStaticFilesStorage"
            if HAS_WHITENOISE and not DEBUG
            else "django.contrib.staticfiles.storage.StaticFilesStorage"
        )
    },
}

# Uploaded portfolio media uses a private Cloudflare R2 bucket in production.
# R2 credentials are S3-compatible and never exposed to browsers.
R2_ACCOUNT_ID = os.environ.get("R2_ACCOUNT_ID", "").strip()
R2_BUCKET = os.environ.get("R2_BUCKET", "").strip()
R2_ACCESS_KEY_ID = os.environ.get("R2_ACCESS_KEY_ID", "").strip()
R2_SECRET_ACCESS_KEY = os.environ.get("R2_SECRET_ACCESS_KEY", "").strip()
R2_CONFIGURED = all((R2_ACCOUNT_ID, R2_BUCKET, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY))
if R2_CONFIGURED:
    STORAGES["default"] = {
        "BACKEND": "storages.backends.s3.S3Storage",
        "OPTIONS": {
            "bucket_name": R2_BUCKET,
            "endpoint_url": f"https://{R2_ACCOUNT_ID}.r2.cloudflarestorage.com",
            "access_key": R2_ACCESS_KEY_ID,
            "secret_key": R2_SECRET_ACCESS_KEY,
            "region_name": "auto",
            "default_acl": None,
            "querystring_auth": True,
            "file_overwrite": False,
            "addressing_style": "path",
            "object_parameters": {"CacheControl": "private, max-age=0, no-store"},
        },
    }
elif not DEBUG and env_bool("REQUIRE_R2", True):
    raise RuntimeError("Configure private Cloudflare R2 storage before running the production CMS.")

# --------------------------------------------------------------------------- #
# Cache — used for rate limiting the contact form and the assistant.
# --------------------------------------------------------------------------- #

CACHES = {"default": {
    "BACKEND": ("django.core.cache.backends.db.DatabaseCache" if not DEBUG
                 else "django.core.cache.backends.locmem.LocMemCache"),
    **({"LOCATION": "django_cache"} if not DEBUG else {}),
}}

# --------------------------------------------------------------------------- #
# AI assistant
#
# With ANTHROPIC_API_KEY set, the assistant uses Claude to write answers from
# passages retrieved out of the portfolio's knowledge base. Without it, the
# assistant still works: it answers directly from the retrieved passages and
# the UI says so. The key is only ever read here, on the server.
# --------------------------------------------------------------------------- #

# The assistant needs a running Python server, so it is off by default and is
# never included in the static (Cloudflare Pages) build.
ASSISTANT_ENABLED = env_bool("ASSISTANT_ENABLED", False)
ANTHROPIC_API_KEY = os.environ.get("ANTHROPIC_API_KEY", "").strip()
ASSISTANT_LLM_ENABLED = env_bool("ASSISTANT_LLM_ENABLED", True)
ASSISTANT_MODEL = os.environ.get("ASSISTANT_MODEL", "claude-opus-5-5").strip()
ASSISTANT_EFFORT = os.environ.get("ASSISTANT_EFFORT", "low").strip()        # low | medium | high
ASSISTANT_MAX_TOKENS = int(os.environ.get("ASSISTANT_MAX_TOKENS", "3000"))  # hard ceiling per answer
ASSISTANT_TIMEOUT = float(os.environ.get("ASSISTANT_TIMEOUT", "30"))        # seconds
ASSISTANT_DAILY_LIMIT = int(os.environ.get("ASSISTANT_DAILY_LIMIT", "300"))  # model calls per day; 0 = unlimited
ASSISTANT_RATE_LIMIT = int(os.environ.get("ASSISTANT_RATE_LIMIT", "12"))    # questions per minute per IP

# Conversation history lives in the session; keep sessions short-lived.
SESSION_COOKIE_AGE = 60 * 60 * 8
SESSION_COOKIE_SAMESITE = "Lax"
SESSION_SAVE_EVERY_REQUEST = True
SESSION_COOKIE_HTTPONLY = True
CSRF_COOKIE_SAMESITE = "Lax"
LOGIN_URL = "/admin/login"
CMS_OWNER_EMAIL = os.environ.get("CMS_OWNER_EMAIL", "mdnahiduzzamandipu@gmail.com").strip().lower()
CMS_BOOTSTRAP_ENABLED = env_bool("CMS_BOOTSTRAP_ENABLED", False)

# --------------------------------------------------------------------------- #
# Email — contact form delivery
#
# Resend uses HTTPS and works on hosts that block SMTP. SMTP remains available
# for local or self-hosted installs. Production email is reported as failed
# unless one of these providers accepts the message.
# --------------------------------------------------------------------------- #

EMAIL_HOST = os.environ.get("EMAIL_HOST", "")
RESEND_API_KEY = os.environ.get("RESEND_API_KEY", "").strip()
RESEND_FROM = os.environ.get("RESEND_FROM", "Portfolio Contact <onboarding@resend.dev>").strip()
if EMAIL_HOST:
    EMAIL_BACKEND = "django.core.mail.backends.smtp.EmailBackend"
    EMAIL_PORT = int(os.environ.get("EMAIL_PORT", "587"))
    EMAIL_HOST_USER = os.environ.get("EMAIL_HOST_USER", "")
    EMAIL_HOST_PASSWORD = os.environ.get("EMAIL_HOST_PASSWORD", "")
    EMAIL_USE_TLS = env_bool("EMAIL_USE_TLS", True)
    EMAIL_TIMEOUT = 10
else:
    EMAIL_BACKEND = "django.core.mail.backends.console.EmailBackend"

DEFAULT_FROM_EMAIL = os.environ.get("DEFAULT_FROM_EMAIL") or "Portfolio <noreply@localhost>"
CONTACT_TO = os.environ.get("CONTACT_TO", "")  # defaults to the profile email

# --------------------------------------------------------------------------- #
# Production hardening (only when DEBUG is off)
# --------------------------------------------------------------------------- #

if not DEBUG:
    SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")
    SECURE_SSL_REDIRECT = env_bool("DJANGO_SECURE_SSL_REDIRECT", True)
    SESSION_COOKIE_SECURE = True
    CSRF_COOKIE_SECURE = True
    SECURE_HSTS_SECONDS = 60 * 60 * 24 * 30
    SECURE_CONTENT_TYPE_NOSNIFF = True
    SECURE_REFERRER_POLICY = "strict-origin-when-cross-origin"
    SECURE_HSTS_INCLUDE_SUBDOMAINS = True
    SECURE_HSTS_PRELOAD = True
    X_FRAME_OPTIONS = "DENY"
