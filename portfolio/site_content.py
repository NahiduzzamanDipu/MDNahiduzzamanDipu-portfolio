"""Resolve editable CMS content, with the original curated profile as fallback."""

from copy import deepcopy
from urllib.parse import urlsplit

from django.conf import settings as django_settings
from django.templatetags.static import static
from django.urls import reverse
from django.utils.text import slugify

from . import profile, site_assets
from .models import (CareerOpportunity, Experience, NavigationItem, PortfolioPillar,
                     PortfolioSection, SiteSettings, SocialLink, ProfileLanguage,
                     ProfileInterest, LearningTopic)


def current_content():
    settings_row = SiteSettings.objects.filter(pk=1).first()
    identity = deepcopy(profile.IDENTITY)
    contact = dict(profile.CONTACT)
    site = dict(profile.SITE)
    socials = [dict(item) for item in profile.SOCIALS if not item.get("hidden")]
    sections = list(profile.SECTIONS)
    careers = list(profile.CAREER)
    pillars = list(profile.PILLARS)
    flags = {}
    section_content = {}
    section_order_map = {section_id: i for i, (section_id, _label) in enumerate([
        ("top", "Home"), ("pillars", "Highlights"), ("about", "About"), ("skills", "Skills"),
        ("work", "Projects"), ("github", "GitHub stars"), ("research", "Thesis & research"), ("experience", "Experience"),
        ("education", "Education"), ("opportunities", "Career opportunities"),
        ("askband", "Assistant"), ("contact", "Contact")])}
    languages = list(profile.LANGUAGES)
    interests = list(profile.INTERESTS)
    learning = list(profile.LEARNING)

    if settings_row:
        identity.update({
            "name": settings_row.name,
            "short_name": settings_row.short_name,
            "initials": settings_row.initials,
            "headline": settings_row.headline,
            "tagline": settings_row.tagline,
            "statement": settings_row.introduction,
            "bio": settings_row.biography_paragraphs,
            "roles": settings_row.roles or [],
            "projects_cta_label": settings_row.projects_cta_label,
            "projects_cta_href": settings_row.projects_cta_href,
            "contact_cta_label": settings_row.contact_cta_label,
            "contact_cta_href": settings_row.contact_cta_href,
            "availability": {"open": settings_row.availability_open and settings_row.open_to_work,
                             "label": settings_row.availability_label,
                             "detail": settings_row.availability_detail},
        })
        contact.update({"email": settings_row.email, "phone": settings_row.phone,
                        "show_phone": settings_row.show_phone, "location": settings_row.location,
                        "timezone": settings_row.timezone})
        site.update({"title": settings_row.site_title or site["title"],
                     "description": settings_row.site_description or site["description"]})
        if SocialLink.objects.exists():
            socials = [{"id": slugify(link.label), "label": link.label, "handle": link.handle,
                        "href": link.url, "primary": link.primary, "description": link.description}
                       for link in SocialLink.objects.filter(visible=True)]
        nav_rows = list(NavigationItem.objects.filter(visible=True))
        if nav_rows:
            sections = [{"id": item.section_id, "label": item.label, "num": f"{i:02d}",
                         "is_contact_button": item.is_contact_button,
                         "href": _safe_nav_url(item.custom_url) or f"#{item.section_id}"}
                        for i, item in enumerate(nav_rows)]
        section_rows = list(PortfolioSection.objects.all())
        flags = {item.section_id: item.visible for item in section_rows}
        section_content = {item.section_id: {"eyebrow": item.eyebrow, "heading": item.heading,
                                             "description": item.description, "number": item.number}
                           for item in section_rows}
        ordered_sections = list(PortfolioSection.objects.values_list("section_id", flat=True))
        if ordered_sections:
            section_order_map = {section_id: i for i, section_id in enumerate(ordered_sections)}
        if ProfileLanguage.objects.exists():
            languages = [{"name": item.name, "level": item.level}
                         for item in ProfileLanguage.objects.filter(visible=True)]
        if ProfileInterest.objects.exists():
            interests = [{"label": item.label, "body": item.body}
                         for item in ProfileInterest.objects.filter(visible=True)]
        if LearningTopic.objects.exists():
            learning = [{"title": item.title, "body": item.body}
                        for item in LearningTopic.objects.filter(visible=True)]
        if CareerOpportunity.objects.exists():
            careers = [{"title": item.title, "icon": item.icon, "body": item.description,
                        "evidence": item.evidence, "href": item.project_slug}
                       for item in CareerOpportunity.objects.filter(visible=True)]
        if PortfolioPillar.objects.exists():
            pillars = [{"index": f"{i:02d}", "title": item.title, "body": item.body, "href": item.project_slug}
                       for i, item in enumerate(PortfolioPillar.objects.filter(visible=True), 1)]
        experiences = list(Experience.objects.filter(visible=True).select_related("project", "logo"))
    else:
        experiences = []

    profile_path = static(profile.PROFILE_PHOTOS["folder"] + "/" + profile.PROFILE_PHOTOS["main"])
    profile_header_path = static(profile.PROFILE_PHOTOS["folder"] + "/md-nahiduzzaman-dipu-header.webp")
    profile_alt = profile.PROFILE_PHOTOS["alt"]
    share = None
    favicon = static("img/favicon.ico")
    logo = ""
    cv_url = static(site["resume"])
    cv_available = site_assets.cv_available()
    if settings_row and not django_settings.STATIC_BUILD:
        if settings_row.profile_image_id:
            profile_path = reverse("portfolio:media_file", args=[settings_row.profile_image_id])
            profile_header_path = profile_path
            profile_alt = settings_row.profile_image.alt_text or profile_alt
        if settings_row.default_social_image_id:
            share = {"path": reverse("portfolio:media_file", args=[settings_row.default_social_image_id]),
                     "width": settings_row.default_social_image.width or 1200,
                     "height": settings_row.default_social_image.height or 630,
                     "alt": settings_row.default_social_image.alt_text}
        if settings_row.favicon_image_id:
            favicon = reverse("portfolio:media_file", args=[settings_row.favicon_image_id])
        if settings_row.logo_image_id:
            logo = reverse("portfolio:media_file", args=[settings_row.logo_image_id])
        if settings_row.resume_file:
            cv_url = reverse("portfolio:resume_download")
            cv_available = True

    # The public writing feature has been retired; keep stale CMS navigation rows
    # from reintroducing a link to the unavailable static /blog/ route.
    sections = [section for section in sections if section.get("id") != "writing"]

    return {"settings_row": settings_row, "identity": identity, "contact": contact,
            "site": site, "socials": socials, "sections": sections, "section_flags": flags,
            "careers": careers, "pillars": pillars, "languages": languages,
            "interests": interests, "learning": learning,
            "experiences": experiences,
            "hidden_sections": [key for key, visible in flags.items() if not visible],
            "announcement_enabled": settings_row.announcement_enabled if settings_row else False,
            "announcement_text": settings_row.announcement_text if settings_row else "",
            "announcement_url": settings_row.announcement_url if settings_row else "",
            "brand_color": _safe_color(settings_row.brand_color) if settings_row else "",
            "accent_color": _safe_color(settings_row.accent_color) if settings_row else "",
            "section_content": section_content,
            "section_order_map": section_order_map,
            "profile_photo": profile_path,
            "profile_photo_header": profile_header_path,
            "logo": logo,
            "profile_photo_alt": profile_alt, "share": share, "favicon": favicon,
            "cv_url": cv_url, "cv_available": cv_available}


def _safe_nav_url(value):
    value = (value or "").strip()
    if value.startswith("#") or (value.startswith("/") and not value.startswith("//")):
        return value
    parts = urlsplit(value)
    if parts.scheme in {"https", "mailto", "tel"} and (parts.netloc or parts.scheme in {"mailto", "tel"}):
        return value
    return ""


def _safe_color(value):
    import re
    return value if re.fullmatch(r"#[0-9a-fA-F]{6}", value or "") else ""

