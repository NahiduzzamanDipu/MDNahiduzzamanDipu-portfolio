from pathlib import Path

from django.core.files import File
from django.db import migrations


def refresh_owner_files(apps, schema_editor):
    root = Path(__file__).resolve().parents[2]
    MediaAsset = apps.get_model("portfolio", "MediaAsset")
    SiteSettings = apps.get_model("portfolio", "SiteSettings")
    assets = (
        ("md-nahiduzzaman-dipu-profile", "static/images/profile/md-nahiduzzaman-dipu.jpg",
         "Professional portrait of MD Nahiduzzaman Dipu, a Python and Django developer from Bangladesh.", "seo"),
        ("md-nahiduzzaman-dipu-favicon", "static/img/favicon.png",
         "Portrait icon of MD Nahiduzzaman Dipu.", "private"),
    )
    by_slug = {}
    for slug, relative, alt, publication in assets:
        source = root / relative
        asset = MediaAsset.objects.filter(slug=slug).first()
        if asset and source.is_file():
            asset.alt_text = alt
            asset.publication = publication
            with source.open("rb") as stream:
                asset.file.save(source.name, File(stream), save=False)
            asset.save()
            by_slug[slug] = asset

    resume = root / "static/files/MD-Nahiduzzaman-Dipu-CV.pdf"
    site = SiteSettings.objects.filter(pk=1).first()
    if site and resume.is_file():
        with resume.open("rb") as stream:
            site.resume_file.save("MD-Nahiduzzaman-Dipu-CV.pdf", File(stream), save=False)
    if site and "md-nahiduzzaman-dipu-profile" in by_slug:
        site.profile_image_id = by_slug["md-nahiduzzaman-dipu-profile"].pk
    if site and "md-nahiduzzaman-dipu-favicon" in by_slug:
        site.favicon_image_id = by_slug["md-nahiduzzaman-dipu-favicon"].pk
    if site:
        site.save()


class Migration(migrations.Migration):
    dependencies = [("portfolio", "0014_seed_editable_sections")]
    operations = [migrations.RunPython(refresh_owner_files, migrations.RunPython.noop)]
