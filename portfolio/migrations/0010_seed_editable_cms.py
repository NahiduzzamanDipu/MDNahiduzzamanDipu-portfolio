from datetime import date
from pathlib import Path

from django.core.files import File
from django.db import migrations


def seed_cms(apps, schema_editor):
    from portfolio import profile, seed

    SiteSettings = apps.get_model("portfolio", "SiteSettings")
    SocialLink = apps.get_model("portfolio", "SocialLink")
    CareerOpportunity = apps.get_model("portfolio", "CareerOpportunity")
    PortfolioPillar = apps.get_model("portfolio", "PortfolioPillar")
    PortfolioSection = apps.get_model("portfolio", "PortfolioSection")
    NavigationItem = apps.get_model("portfolio", "NavigationItem")
    ProfileLanguage = apps.get_model("portfolio", "ProfileLanguage")
    ProfileInterest = apps.get_model("portfolio", "ProfileInterest")
    LearningTopic = apps.get_model("portfolio", "LearningTopic")
    Experience = apps.get_model("portfolio", "Experience")
    PageSEO = apps.get_model("portfolio", "PageSEO")
    MediaAsset = apps.get_model("portfolio", "MediaAsset")

    identity, contact, site = profile.IDENTITY, profile.CONTACT, profile.SITE
    availability = identity["availability"]
    settings_row, _ = SiteSettings.objects.get_or_create(pk=1, defaults={
        "name": identity["name"], "short_name": identity["short_name"], "initials": identity["initials"],
        "headline": identity["headline"], "tagline": identity["tagline"],
        "introduction": identity["statement"], "biography": "\n\n".join(identity["bio"]),
        "roles": identity["roles"], "availability_open": availability["open"],
        "availability_label": availability["label"], "availability_detail": availability["detail"],
        "location": contact["location"], "email": contact["email"], "phone": contact["phone"],
        "show_phone": contact["show_phone"], "timezone": contact["timezone"],
        "site_title": site["title"], "site_description": site["description"],
        "open_to_work": availability["open"], "default_theme": "dark",
        "section_order": ["top", "pillars", "about", "skills", "work", "research", "experience",
                           "education", "opportunities", "askband", "contact"],
    })

    for i, item in enumerate((entry for entry in profile.SOCIALS if not entry.get("hidden"))):
        SocialLink.objects.get_or_create(url=item["href"], defaults={
            "order": i, "label": item["label"], "handle": item.get("handle", ""),
            "description": item.get("description", ""), "primary": item.get("primary", False), "visible": True,
        })
    for i, item in enumerate(profile.CAREER):
        CareerOpportunity.objects.get_or_create(title=item["title"], defaults={
            "order": i, "icon": item.get("icon", ""), "description": item.get("body", ""),
            "evidence": item.get("evidence", ""), "project_slug": item.get("href", ""), "visible": True,
        })
    for i, item in enumerate(profile.PILLARS):
        PortfolioPillar.objects.get_or_create(title=item["title"], defaults={
            "order": i, "body": item["body"], "project_slug": item.get("href", ""), "visible": True,
        })

    all_sections = [
        ("top", "Home"), ("pillars", "Highlights"), ("about", "About"), ("skills", "Skills"),
        ("work", "Projects"), ("research", "Thesis & research"), ("experience", "Experience"),
        ("education", "Education"), ("opportunities", "Career opportunities"),
        ("askband", "Assistant"), ("contact", "Contact"),
    ]
    configured_nav = {entry["id"]: entry for entry in profile.SECTIONS}
    for i, (section_id, label) in enumerate(all_sections):
        PortfolioSection.objects.get_or_create(section_id=section_id,
            defaults={"order": i, "label": label, "visible": True})
    for i, entry in enumerate(profile.SECTIONS):
        NavigationItem.objects.get_or_create(section_id=entry["id"], defaults={
            "order": i, "label": entry["label"], "visible": True,
            "is_contact_button": entry["id"] == "contact",
        })

    for i, item in enumerate(profile.LANGUAGES):
        ProfileLanguage.objects.get_or_create(name=item["name"], defaults={"order": i, "level": item["level"]})
    for i, item in enumerate(profile.INTERESTS):
        ProfileInterest.objects.get_or_create(label=item["label"], defaults={
            "order": i, "body": item["body"], "visible": True,
        })
    for i, item in enumerate(profile.LEARNING):
        LearningTopic.objects.get_or_create(title=item["title"], defaults={
            "order": i, "body": item["body"], "visible": True,
        })

    if not Experience.objects.exists():
        Experience.objects.create(
            company=seed.INTERNSHIP["company"], role=seed.INTERNSHIP["role"], employment_type="Internship",
            start_date=date.fromisoformat(seed.INTERNSHIP["start_iso"]),
            end_date=date.fromisoformat(seed.INTERNSHIP["end_iso"]), summary=seed.INTERNSHIP["summary"],
            responsibilities=seed.INTERNSHIP["points"], technologies=", ".join(seed.INTERNSHIP["stack"]), order=0,
        )

    PageSEO.objects.get_or_create(page_key="home", defaults={"title": site["title"], "description": site["description"]})
    Project = apps.get_model("portfolio", "Project")
    for project in Project.objects.filter(published=True):
        PageSEO.objects.get_or_create(page_key=project.slug, defaults={
            "title": project.seo_title or f"{project.short_title or project.title} — {identity['name']}",
            "description": project.seo_description or project.description[:320],
        })

    root = Path(__file__).resolve().parents[2]
    def add_asset(slug, title, source, alt, publication="private", category="profile", description=""):
        source = root / source
        if not source.is_file():
            return None
        asset, _ = MediaAsset.objects.get_or_create(slug=slug, defaults={
            "title": title, "alt_text": alt, "description": description,
            "category": category, "publication": publication,
            "creator": identity["name"], "copyright_notice": f"© {identity['name']}",
        })
        if not asset.file:
            with source.open("rb") as stream:
                asset.file.save(source.name, File(stream), save=True)
        return asset

    portrait = add_asset("md-nahiduzzaman-dipu-profile", "MD Nahiduzzaman Dipu — profile portrait",
        "static/images/profile/md-nahiduzzaman-dipu.jpg", profile.PROFILE_PHOTOS["alt"], "seo", "profile",
        "Professional portrait of MD Nahiduzzaman Dipu, a Python and Django developer from Bangladesh.")
    favicon = add_asset("md-nahiduzzaman-dipu-favicon", "MD Nahiduzzaman Dipu — profile icon",
        "static/img/favicon.png", profile.PROFILE_PHOTOS["alt"], "private", "profile")
    social = add_asset("md-nahiduzzaman-dipu-social-card", "Portfolio social sharing image",
        "static/img/og.png", f"{identity['name']} — {identity['tagline']}", "private", "other")
    if portrait:
        settings_row.profile_image_id = portrait.pk
    if favicon:
        settings_row.favicon_image_id = favicon.pk
    if social:
        settings_row.default_social_image_id = social.pk
    cv_source = root / "static/files/MD-Nahiduzzaman-Dipu-CV.pdf"
    if cv_source.is_file() and not settings_row.resume_file:
        with cv_source.open("rb") as stream:
            settings_row.resume_file.save("MD-Nahiduzzaman-Dipu-CV.pdf", File(stream), save=False)
    settings_row.save()


class Migration(migrations.Migration):
    dependencies = [("portfolio", "0009_careeropportunity_learningtopic_mediaasset_and_more")]
    operations = [migrations.RunPython(seed_cms, migrations.RunPython.noop)]
