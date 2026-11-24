from django.db import migrations


class Migration(migrations.Migration):
    """
    Originally loaded the starter content. Content loading now happens in
    0004_sync_content, after the case-study fields exist, so this is a no-op
    kept only to preserve the migration history of existing databases.
    """

    dependencies = [("portfolio", "0001_initial")]
    operations = [migrations.RunPython(migrations.RunPython.noop, migrations.RunPython.noop)]
