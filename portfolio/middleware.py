from urllib.parse import urlsplit

from django.conf import settings
from django.contrib.auth import logout
from django.db.utils import DatabaseError
from django.http import HttpResponse, HttpResponseRedirect
from django.shortcuts import redirect
from django.template.loader import render_to_string


class SiteMaintenanceMiddleware:
    """Show a truthful 503 page when the owner enables maintenance in site settings."""

    EXEMPT_PREFIXES = ("/admin/", "/admin-panel/", "/studio/", "/static/", "/media/", "/healthz/")

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        if not request.path_info.startswith(self.EXEMPT_PREFIXES):
            try:
                from .models import SiteSettings
                row = SiteSettings.objects.only("maintenance_mode", "maintenance_message").filter(pk=1).first()
            except DatabaseError:
                row = None
            if row and row.maintenance_mode:
                body = render_to_string("portfolio/maintenance.html", {"message": row.maintenance_message})
                response = HttpResponse(body, status=503, content_type="text/html; charset=utf-8")
                response["Cache-Control"] = "no-store"
                response["Retry-After"] = "3600"
                return response
        return self.get_response(request)


class PublicSiteRedirectMiddleware:
    """
    On the Django host, send public visitors to the published site at SITE_URL.

    The Render service exists for the admin panel and the APIs; visitors and search
    engines should see one site, the published one on Cloudflare Pages. Admin routes,
    static and media files, APIs and the health check keep working here, and the
    signed-in owner can still preview every public page on this host.
    """

    KEEP_PREFIXES = ("/admin", "/studio/", "/static/", "/media/", "/healthz/", "/api/", "/contact/",
                     "/resume.pdf", "/favicon.ico")

    def __init__(self, get_response):
        self.get_response = get_response
        target = urlsplit(settings.SITE_URL)
        self.target_host = target.netloc.lower()
        self.enabled = settings.PUBLIC_SITE_REDIRECT and target.scheme == "https" and bool(self.target_host)

    def __call__(self, request):
        if (self.enabled
                and request.method in ("GET", "HEAD")
                and not request.path_info.startswith(self.KEEP_PREFIXES)
                and request.get_host().lower() != self.target_host
                and not self._is_verified_owner(request)):
            response = HttpResponseRedirect(settings.SITE_URL + request.get_full_path())
            response["Cache-Control"] = "no-store"
            response["X-Robots-Tag"] = "noindex"
            return response
        return self.get_response(request)

    @staticmethod
    def _is_verified_owner(request) -> bool:
        user = getattr(request, "user", None)
        return bool(user and user.is_authenticated and user.is_staff and user.is_superuser
                    and request.session.get("cms_otp_verified"))


class CMSAdminAccessMiddleware:
    """Require the owner identity and a verified email-OTP session for every CMS route."""

    LOGIN_PATHS = {
        "/admin/login",
        "/admin/login/",
        "/admin-panel/login/",
        "/admin-panel/verify/",
        "/admin-panel/resend/",
        "/studio/login/",
    }
    PASSWORD_PATH = "/admin-panel/security/password/"

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        path = request.path_info
        protected = path.startswith("/studio/") or path.startswith("/admin-panel/") or path.startswith("/admin/")
        if protected and path not in self.LOGIN_PATHS:
            user = request.user
            owner = (user.is_authenticated and user.is_staff and user.is_superuser
                     and user.email.casefold() == settings.CMS_OWNER_EMAIL.casefold())
            if not owner or not request.session.get("cms_otp_verified"):
                if user.is_authenticated:
                    logout(request)
                return redirect(f"{settings.LOGIN_URL}?next={path}")
            try:
                security = user.portfolio_security
            except Exception:
                security = None
            if security and security.must_change_password and path != self.PASSWORD_PATH:
                return redirect(self.PASSWORD_PATH)
        return self.get_response(request)
