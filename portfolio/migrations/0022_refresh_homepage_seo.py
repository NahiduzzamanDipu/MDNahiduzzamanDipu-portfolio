from django.db import migrations


OLD_TITLE = "MD Nahiduzzaman Dipu — Python, Django & Machine Learning Developer"
NEW_TITLE = "MD Nahiduzzaman Dipu | Python & Django Web Developer"
NEW_DESCRIPTION = (
    "MD Nahiduzzaman Dipu is a Bangladesh-based CSE graduate and early-career Python/Django developer. "
    "Explore web software, machine-learning and computer-vision projects, internship and education. "
    "Open to junior roles and freelance work."
)
OLD_INTRODUCTION = (
    "I'm MD Nahiduzzaman Dipu, a Computer Science graduate from Bangladesh focused on backend development, "
    "machine learning, and building practical software solutions."
)
NEW_INTRODUCTION = (
    "I'm MD Nahiduzzaman Dipu, an early-career software developer and Computer Science graduate in Bangladesh. "
    "I build web and backend projects with Python and Django, alongside applied machine-learning and computer-vision work."
)
OLD_AVAILABILITY = (
    "I'm looking for junior Python, Django or machine learning roles, and entry-level AI work. "
    "Based in Bangladesh — open to on-site, hybrid and remote positions."
)
NEW_AVAILABILITY = (
    "I'm looking for junior Python, Django or machine learning roles, and entry-level AI work. "
    "I'm also open to suitable freelance projects and collaborations. Based in Bangladesh, I can work "
    "on-site, hybrid or remotely."
)


def refresh_homepage_seo(apps, schema_editor):
    SiteSettings = apps.get_model("portfolio", "SiteSettings")
    PageSEO = apps.get_model("portfolio", "PageSEO")

    SiteSettings.objects.filter(pk=1, site_title=OLD_TITLE).update(
        site_title=NEW_TITLE,
        site_description=NEW_DESCRIPTION,
    )
    SiteSettings.objects.filter(pk=1, introduction=OLD_INTRODUCTION).update(
        introduction=NEW_INTRODUCTION,
    )
    SiteSettings.objects.filter(pk=1, availability_detail=OLD_AVAILABILITY).update(
        availability_detail=NEW_AVAILABILITY,
    )
    PageSEO.objects.filter(page_key="home", title=OLD_TITLE).update(
        title=NEW_TITLE,
        description=NEW_DESCRIPTION,
    )


class Migration(migrations.Migration):
    dependencies = [("portfolio", "0021_olive_cream_palette")]

    operations = [migrations.RunPython(refresh_homepage_seo, migrations.RunPython.noop)]
