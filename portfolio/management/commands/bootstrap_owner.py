import secrets

from django.conf import settings
from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction

from portfolio.models import AdminSecurity
from portfolio.email_delivery import send_email


class Command(BaseCommand):
    help = "Create or rotate the one-time owner administrator password and deliver it by email."

    def add_arguments(self, parser):
        parser.add_argument("--rotate", action="store_true", help="Rotate the temporary password for the existing owner.")
        parser.add_argument("--if-needed", action="store_true",
                            help="Skip bootstrap when an owner already exists (for guarded service startup).")

    def handle(self, *args, **options):
        if not settings.CMS_BOOTSTRAP_ENABLED:
            raise CommandError("Set CMS_BOOTSTRAP_ENABLED=1 only for this one-time command, then disable it immediately.")
        if not (settings.RESEND_API_KEY or
                (settings.EMAIL_HOST and settings.EMAIL_HOST_USER and settings.EMAIL_HOST_PASSWORD)):
            raise CommandError("Configure Resend or SMTP before bootstrapping; the generated password is never printed.")
        User = get_user_model()
        email = settings.CMS_OWNER_EMAIL.casefold()
        existing_staff = User.objects.filter(is_staff=True).exclude(email__iexact=email).exists()
        if existing_staff:
            raise CommandError("A different staff account already exists. Remove it manually before bootstrap.")
        owner = User.objects.filter(email__iexact=email).first()
        if owner and options["if_needed"] and not options["rotate"]:
            self.stdout.write("Owner account already exists; no password was changed.")
            return
        if owner and not options["rotate"]:
            raise CommandError("The owner account already exists. Use --rotate only to reissue its one-time password.")
        if owner and not owner.is_superuser:
            raise CommandError("The configured owner email belongs to a non-admin account; no changes were made.")

        password = secrets.token_urlsafe(32)
        try:
            with transaction.atomic():
                if owner:
                    owner.set_password(password)
                    owner.is_active = True
                    owner.is_staff = True
                    owner.is_superuser = True
                    owner.save()
                else:
                    owner = User.objects.create_superuser(username=email, email=email, password=password)
                AdminSecurity.objects.update_or_create(user=owner, defaults={
                    "must_change_password": True,
                    "temporary_password_consumed": False,
                    "otp_enabled": True,
                })
                send_email(
                    subject="Your one-time portfolio CMS password",
                    body=("A one-time password was generated for the portfolio CMS.\n\n"
                          f"Email: {email}\nTemporary password: {password}\n\n"
                          "Sign in at /admin-panel/. You must verify your email and choose a new password. "
                          "This password can be used only once. If you did not request this, contact the site owner."),
                    to=[email],
                )
        except Exception as exc:
            raise CommandError("Owner bootstrap could not be completed or the email could not be delivered. Check SMTP configuration and retry.") from exc
        self.stdout.write(self.style.SUCCESS("Owner account bootstrapped; the temporary password was delivered by email. No password was printed."))
