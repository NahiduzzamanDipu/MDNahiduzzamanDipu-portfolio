from django.db import migrations

CERTIFICATE = "https://drive.google.com/file/d/1ksMgNZJDvxM_kG0_k0znViW_bfR3eOrB/view?usp=sharing"


def link(apps, schema_editor):
    Certification = apps.get_model("portfolio", "Certification")
    Certification.objects.filter(provider="Creative IT Institute", credential_url="").update(credential_url=CERTIFICATE)


def unlink(apps, schema_editor):
    Certification = apps.get_model("portfolio", "Certification")
    Certification.objects.filter(provider="Creative IT Institute", credential_url=CERTIFICATE).update(credential_url="")


class Migration(migrations.Migration):
    """Link the Creative IT Institute course to its certificate (Google Drive)."""

    dependencies = [("portfolio", "0022_refresh_homepage_seo")]
    operations = [migrations.RunPython(link, unlink)]
