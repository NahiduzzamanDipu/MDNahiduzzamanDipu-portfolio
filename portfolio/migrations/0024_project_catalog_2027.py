"""Covers for every project and 25 new projects (portfolio/project_catalog_2027.py).

Idempotent and non-destructive: covers are prepended only when missing, new projects are created
only when their slug is free. The live site's content is in Cloudflare D1, which this migration does
not touch: see `python manage.py sync_project_catalog --sql`.
"""
from django.db import migrations


def forwards(apps, schema_editor):
    from portfolio.project_catalog_2027 import sync
    sync(apps.get_model("portfolio", "Project"), apps.get_model("portfolio", "ProjectLink"))


class Migration(migrations.Migration):
    dependencies = [("portfolio", "0023_creative_it_certificate_link")]
    operations = [migrations.RunPython(forwards, migrations.RunPython.noop)]
