"""Private server-side mail delivery through Resend API or configured Django SMTP."""

import json
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

from django.conf import settings
from django.core.mail import EmailMessage


class EmailDeliveryError(RuntimeError):
    pass


def send_email(*, subject, body, to, reply_to=None):
    if settings.RESEND_API_KEY:
        payload = {
            "from": settings.RESEND_FROM,
            "to": list(to),
            "subject": subject,
            "text": body,
        }
        if reply_to:
            payload["reply_to"] = reply_to[0] if isinstance(reply_to, (list, tuple)) else reply_to
        request = Request(
            "https://api.resend.com/emails",
            data=json.dumps(payload).encode("utf-8"),
            headers={"Authorization": f"Bearer {settings.RESEND_API_KEY}",
                     "Content-Type": "application/json"},
            method="POST",
        )
        try:
            with urlopen(request, timeout=10) as response:
                result = json.loads(response.read(4096) or b"{}")
                if response.status not in (200, 201) or not result.get("id"):
                    raise EmailDeliveryError("Email provider did not accept the message.")
                return result
        except (HTTPError, URLError, TimeoutError, json.JSONDecodeError, OSError) as exc:
            raise EmailDeliveryError("Email provider could not deliver the message.") from exc

    if not settings.DEBUG and not (settings.EMAIL_HOST and settings.EMAIL_HOST_USER
                                   and settings.EMAIL_HOST_PASSWORD):
        raise EmailDeliveryError("Configure Resend or SMTP before sending email.")

    message = EmailMessage(subject=subject, body=body, from_email=settings.DEFAULT_FROM_EMAIL,
                           to=list(to), reply_to=list(reply_to or []))
    if not message.send(fail_silently=False):
        raise EmailDeliveryError("The SMTP server did not accept the message.")
    return {"backend": "django-email"}
