from django.db import migrations


def sync_content(apps, schema_editor):
    from portfolio.seed import sync

    sync(apps=apps)


class Migration(migrations.Migration):
    dependencies = [("portfolio", "0007_sync_content_v2")]

    operations = [migrations.RunPython(sync_content, migrations.RunPython.noop)]
