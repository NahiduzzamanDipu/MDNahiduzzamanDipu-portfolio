import hashlib
import hmac
import logging
import secrets
from datetime import timedelta

from django.conf import settings
from django.contrib import messages
from django.contrib.auth import authenticate, login, logout, update_session_auth_hash
from django.contrib.auth.decorators import user_passes_test
from django.contrib.auth.hashers import check_password, make_password
from django.contrib.auth.models import User
from django.contrib.sessions.models import Session
from django.db import transaction
from django.http import HttpResponseForbidden
from django.shortcuts import redirect, render
from django.utils import timezone
from django.views.decorators.http import require_POST

from .admin_forms import OTPForm, OwnerLoginForm, OwnerPasswordChangeForm
from .models import AdminLoginEvent, AdminOTPChallenge, AdminSecurity, CMSAuditLog
from .email_delivery import send_email

log = logging.getLogger(__name__)
OWNER = settings.CMS_OWNER_EMAIL.casefold()
OTP_TTL = timedelta(minutes=5)
OTP_RESEND = timedelta(seconds=60)
OTP_MAX_ATTEMPTS = 5
LOGIN_WINDOW = timedelta(minutes=15)
LOGIN_MAX = 10


def owner_only(user):
    return bool(user.is_authenticated and user.is_staff and user.is_superuser
                and user.email.casefold() == OWNER)


def _ip(request):
    value = request.META.get("HTTP_X_FORWARDED_FOR", "").split(",")[0].strip() if settings.TRUST_X_FORWARDED_FOR else request.META.get("REMOTE_ADDR", "")
    return value if value and value != "unknown" else None


def _audit_attempt(request, email, outcome, user=None):
    fingerprint = hmac.new(settings.SECRET_KEY.encode(), email.strip().casefold().encode(), hashlib.sha256).hexdigest()
    AdminLoginEvent.objects.create(user=user, email_fingerprint=fingerprint, ip_address=_ip(request),
                                   user_agent=request.META.get("HTTP_USER_AGENT", "")[:300], outcome=outcome)


def _limited(request):
    ip = _ip(request)
    if not ip:
        return False
    return AdminLoginEvent.objects.filter(ip_address=ip, created_at__gte=timezone.now() - LOGIN_WINDOW).count() >= LOGIN_MAX


def _email_ready():
    return bool(settings.RESEND_API_KEY or
                (settings.EMAIL_HOST and settings.EMAIL_HOST_USER and settings.EMAIL_HOST_PASSWORD))


def _issue_otp(request, user, resend=False):
    now = timezone.now()
    last = AdminOTPChallenge.objects.filter(user=user).order_by("-created_at").first()
    if last and now - last.created_at < OTP_RESEND:
        return False, max(1, int((OTP_RESEND - (now - last.created_at)).total_seconds()))
    if not _email_ready():
        return None, 0
    code = f"{secrets.randbelow(1_000_000):06d}"
    with transaction.atomic():
        AdminOTPChallenge.objects.filter(user=user, used_at__isnull=True).update(used_at=now)
        challenge = AdminOTPChallenge.objects.create(user=user, code_hash=make_password(code),
                                                     expires_at=now + OTP_TTL, ip_address=_ip(request))
        try:
            send_email(
                subject="Your portfolio admin verification code",
                body=f"Your sign-in code is {code}. It expires in 5 minutes. If you did not request it, ignore this email.",
                to=[settings.CMS_OWNER_EMAIL],
            )
        except Exception:
            challenge.used_at = now
            challenge.save(update_fields=["used_at"])
            log.warning("Portfolio admin OTP email could not be delivered.")
            return None, 0
    return challenge, 0


def login_view(request):
    if request.user.is_authenticated and owner_only(request.user) and request.session.get("cms_otp_verified"):
        return redirect("portfolio:cms_dashboard")
    form = OwnerLoginForm(request.POST or None)
    error = ""
    if request.method == "POST" and form.is_valid():
        email = form.cleaned_data["email"].strip().casefold()
        if _limited(request):
            _audit_attempt(request, email, "rate-limited")
            error = "Unable to sign in right now. Please wait and try again."
        else:
            candidate = User.objects.filter(email__iexact=email, is_staff=True, is_superuser=True).first()
            username = candidate.get_username() if candidate else email
            user = authenticate(request, username=username, password=form.cleaned_data["password"])
            if not candidate or email != OWNER or not user or not owner_only(user):
                _audit_attempt(request, email, "bad-credentials", candidate)
                error = "The sign-in details could not be verified."
            else:
                security, _ = AdminSecurity.objects.get_or_create(user=user)
                if security.must_change_password and security.temporary_password_consumed:
                    _audit_attempt(request, email, "temporary-password-consumed", user)
                    error = "The temporary password has already been used. Contact the owner for a new setup code."
                    return render(request, "admin_panel/login.html", {"form": form, "error": error})
                challenge, wait = _issue_otp(request, user)
                if challenge is False:
                    error = f"Please wait {wait} seconds before requesting another code."
                elif challenge is None:
                    _audit_attempt(request, email, "otp-delivery-failed", user)
                    error = "Email verification is unavailable. Configure SMTP before using admin sign-in."
                else:
                    request.session.cycle_key()
                    request.session["cms_pending_user"] = user.pk
                    request.session["cms_pending_challenge"] = challenge.pk
                    request.session["cms_otp_verified"] = False
                    request.session.set_expiry(OTP_TTL.seconds)
                    _audit_attempt(request, email, "otp-sent", user)
                    return redirect("portfolio:cms_verify")
    return render(request, "admin_panel/login.html", {"form": form, "error": error})


def verify_view(request):
    user_id = request.session.get("cms_pending_user")
    challenge_id = request.session.get("cms_pending_challenge")
    if not user_id or not challenge_id:
        return redirect("portfolio:cms_login")
    challenge = AdminOTPChallenge.objects.filter(pk=challenge_id, user_id=user_id).first()
    if not challenge:
        request.session.flush()
        return redirect("portfolio:cms_login")
    form = OTPForm(request.POST or None)
    error = ""
    if request.method == "POST" and form.is_valid():
        now = timezone.now()
        if challenge.used_at or challenge.expires_at <= now or challenge.attempts >= OTP_MAX_ATTEMPTS:
            error = "That code has expired or can no longer be used. Request a new one."
        else:
            challenge.attempts += 1
            if check_password(form.cleaned_data["code"], challenge.code_hash):
                challenge.used_at = now
                challenge.save(update_fields=["attempts", "used_at"])
                user = challenge.user
                if not owner_only(user):
                    request.session.flush()
                    return HttpResponseForbidden("Not authorized.")
                login(request, user, backend="django.contrib.auth.backends.ModelBackend")
                security, _ = AdminSecurity.objects.get_or_create(user=user)
                if security.must_change_password:
                    security.temporary_password_consumed = True
                    security.save(update_fields=["temporary_password_consumed", "updated_at"])
                request.session["cms_otp_verified"] = True
                request.session.set_expiry(settings.SESSION_COOKIE_AGE)
                AdminSecurity.objects.get_or_create(user=user)
                _audit_attempt(request, user.email, "otp-verified", user)
                return redirect("portfolio:cms_password_change" if user.portfolio_security.must_change_password else "portfolio:cms_dashboard")
            challenge.save(update_fields=["attempts"])
            _audit_attempt(request, challenge.user.email, "bad-otp", challenge.user)
            error = "The verification code did not match."
    return render(request, "admin_panel/verify.html", {"form": form, "error": error})


@require_POST
def resend_view(request):
    user_id = request.session.get("cms_pending_user")
    if not user_id:
        return redirect("portfolio:cms_login")
    user = User.objects.filter(pk=user_id, email__iexact=OWNER, is_staff=True, is_superuser=True).first()
    if not user:
        request.session.flush()
        return redirect("portfolio:cms_login")
    challenge, wait = _issue_otp(request, user, resend=True)
    if challenge:
        request.session["cms_pending_challenge"] = challenge.pk
        messages.success(request, "A new verification code has been sent.")
    elif challenge is False:
        messages.error(request, f"Please wait {wait} seconds before requesting another code.")
    else:
        messages.error(request, "Email verification is temporarily unavailable.")
    return redirect("portfolio:cms_verify")


@require_POST
def logout_view(request):
    if request.user.is_authenticated:
        _audit_attempt(request, request.user.email, "logout", request.user)
    logout(request)
    return redirect("portfolio:cms_login")


@user_passes_test(owner_only, login_url=settings.LOGIN_URL)
def password_change_view(request):
    form = OwnerPasswordChangeForm(request.POST or None, user=request.user)
    if request.method == "POST" and form.is_valid():
        request.user.set_password(form.cleaned_data["new_password"])
        request.user.save(update_fields=["password"])
        AdminSecurity.objects.update_or_create(user=request.user, defaults={
            "must_change_password": False, "temporary_password_consumed": True,
        })
        update_session_auth_hash(request, request.user)
        current_key = request.session.session_key
        for session in Session.objects.filter(expire_date__gt=timezone.now()):
            if session.session_key != current_key and str(session.get_decoded().get("_auth_user_id")) == str(request.user.pk):
                session.delete()
        CMSAuditLog.objects.create(user=request.user, action="password-changed", ip_address=_ip(request))
        messages.success(request, "Password updated. Other active sessions have been signed out.")
        return redirect("portfolio:cms_dashboard")
    return render(request, "admin_panel/password_change.html", {"form": form})


@user_passes_test(owner_only, login_url=settings.LOGIN_URL)
@require_POST
def logout_all_view(request):
    current_id = str(request.user.pk)
    for session in Session.objects.filter(expire_date__gt=timezone.now()):
        if str(session.get_decoded().get("_auth_user_id")) == current_id:
            session.delete()
    CMSAuditLog.objects.create(user=request.user, action="all-sessions-revoked", ip_address=_ip(request))
    logout(request)
    return redirect("portfolio:cms_login")
