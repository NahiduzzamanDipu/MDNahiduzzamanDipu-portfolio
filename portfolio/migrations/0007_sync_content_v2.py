from django.db import migrations


def sync(apps, schema_editor):
    from portfolio import seed

    seed.sync(apps)


class Migration(migrations.Migration):
    """Loads the November 2026 content: internship dates, ML & DL training, regrouped skills, screenshots."""

    dependencies = [("portfolio", "0006_gallery_highlights_contact_fields")]
    operations = [migrations.RunPython(sync, migrations.RunPython.noop)]
