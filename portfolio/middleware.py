from django.conf import settings
from django.contrib import messages
from django.contrib.auth import logout
from django.shortcuts import redirect
from django.db.utils import DatabaseError
from django.http import HttpResponse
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
from django.db.utils import DatabaseError
from django.http import HttpResponse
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
