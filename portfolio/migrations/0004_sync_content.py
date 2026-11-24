from django.db import migrations


def sync(apps, schema_editor):
    from portfolio import seed

    seed.sync(apps)


class Migration(migrations.Migration):
    """Loads / upgrades the portfolio content defined in portfolio/seed.py."""

    dependencies = [("portfolio", "0003_case_study_fields")]
    operations = [migrations.RunPython(sync, migrations.RunPython.noop)]
