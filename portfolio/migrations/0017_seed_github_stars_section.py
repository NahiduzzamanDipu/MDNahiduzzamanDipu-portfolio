from django.db import migrations, models


def add_github_section(apps, schema_editor):
    Section = apps.get_model("portfolio", "PortfolioSection")
    existing = Section.objects.filter(section_id="github").first()
    if existing:
        return
    Section.objects.filter(order__gte=5).update(order=models.F("order") + 1)
    Section.objects.create(
        section_id="github",
        label="GitHub stars",
        eyebrow="On GitHub",
        heading="Projects I have starred",
        description="A live shelf of public repositories from GitHub.",
        number="GH",
        visible=True,
        order=5,
    )


class Migration(migrations.Migration):
    dependencies = [("portfolio", "0016_alter_portfoliosection_heading")]

    operations = [migrations.RunPython(add_github_section, migrations.RunPython.noop)]
