from urllib.parse import urlsplit

from django.conf import settings
from django.templatetags.static import static
from django.urls import reverse
from .models import PageSEO

from . import assistant, profile, site_assets
from .site_content import current_content


def site(request):
    assistant_on = settings.ASSISTANT_ENABLED and not settings.STATIC_BUILD
    content = current_content()
    match = getattr(request, "resolver_match", None)
    view_name = getattr(match, "url_name", "")
    page_key = "home" if view_name == "home" else (getattr(match, "kwargs", {}) or {}).get("slug", "")
    page_seo = PageSEO.objects.filter(page_key=page_key).select_related("social_image").first() if page_key else None
    share = content["share"] or site_assets.share_image()
    if page_seo and page_seo.social_image_id and site_assets.uploads_public():
        asset = page_seo.social_image
        share = {"path": reverse("portfolio:media_file", args=[asset.pk]),
                 "width": asset.width or 1200, "height": asset.height or 630, "alt": asset.alt_text}
    share_url = (settings.SITE_URL + share["path"] if share["path"].startswith("/")
                 else site_assets.absolute(share["path"]))
    cv = content["cv_available"] if content["settings_row"] else site_assets.cv_available()
    cv_url = content["cv_url"] if cv else ""
    if cv_url and not cv_url.startswith("/") and not cv_url.startswith("http"):
        cv_url = static(cv_url)
    cms_settings = content["settings_row"]
    analytics = {
        "ga4": (cms_settings.ga4_measurement_id if cms_settings else "") or settings.GA4_MEASUREMENT_ID,
        "google_verification": (cms_settings.google_site_verification if cms_settings else "")
        or settings.GOOGLE_SITE_VERIFICATION,
        "bing_verification": (cms_settings.bing_site_verification if cms_settings else "")
        or settings.BING_SITE_VERIFICATION,
        "turnstile": settings.TURNSTILE_SITE_KEY,
    }
    return {
        "IDENTITY": content["identity"],
        "CONTACT": content["contact"],
        "SOCIALS": content["socials"],
        "PROFILES": [s for s in content["socials"] if s.get("primary")],
        "SITE": content["site"],
        "SECTIONS": content["sections"],
        "SECTION_FLAGS": content["section_flags"],
        "HIDDEN_SECTION_IDS": content["hidden_sections"],
        "SECTION_ORDER_MAP": content["section_order_map"],
        "SECTION_CONTENT": content["section_content"],
        "SITE_SETTINGS": content["settings_row"],
        "ANNOUNCEMENT": {"enabled": content["announcement_enabled"], "text": content["announcement_text"], "url": content["announcement_url"]},
        "BRAND_COLOR": content["brand_color"],
        "ACCENT_COLOR": content["accent_color"],
        "REDUCED_MOTION": bool(content["settings_row"] and content["settings_row"].reduced_motion),
        "PAGE_SEO": page_seo,
        "SITE_URL": settings.SITE_URL,
        "SITE_HOST": urlsplit(settings.SITE_URL).netloc,
        "STATIC_BUILD": settings.STATIC_BUILD,
        "CONTACT_ENDPOINT": settings.STATIC_CONTACT_ENDPOINT if settings.STATIC_BUILD else reverse("portfolio:contact"),
        "CV": {
            "available": cv,
            "url": cv_url,
            # Until the PDF exists, the button opens an email asking for the CV instead of a broken download.
            "request_href": f"mailto:{profile.CONTACT['email']}?subject=CV%20request",
        },
        "SHARE_IMAGE": {**share, "url": share_url},
        "INTRO_VIDEO": site_assets.intro_video(),
        "PROFILE_PHOTO": content["profile_photo"],
        "PROFILE_PHOTO_HEADER": content["profile_photo_header"],
        "PROFILE_PHOTO_ALT": content["profile_photo_alt"],
        "SITE_LOGO": content["logo"],
        "FOOTER_TEXT": (content["settings_row"].footer_text if content["settings_row"] else ""),
        "COPYRIGHT_TEXT": (content["settings_row"].copyright_text if content["settings_row"] else ""),
        "FAVICON_URL": content["favicon"],
        "PROFILE_LANGUAGES": content["languages"],
        "PROFILE_INTERESTS": content["interests"],
        "LEARNING_TOPICS": content["learning"],
        "PHOTO_GALLERY_PUBLIC": profile.PHOTO_GALLERY_PUBLIC,
        "ANALYTICS": analytics,
        "ASSISTANT_ENABLED": assistant_on,
        "ASSISTANT": assistant.status() if assistant_on else {},
        "ASSISTANT_SUGGESTIONS": assistant.SUGGESTIONS if assistant_on else [],
    }
