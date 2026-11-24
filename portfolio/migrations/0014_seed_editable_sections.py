from django.db import migrations


SECTIONS = {
    "top": ("01", "Home", "Building practical software with Python, Django and AI", "Computer Science graduate in Bangladesh, focused on backend development and machine learning."),
    "pillars": ("", "Highlights", "Practical software, thoughtful engineering", ""),
    "about": ("01", "About me", "I like software that does a job for someone.", ""),
    "skills": ("02", "Technical skills", "Skills, with the evidence attached.", "No percentages or progress bars. Each skill links to the projects that use it."),
    "work": ("03", "Featured projects", "Real projects, with their results and their limits.", "Explore the problem, implementation, technologies and current status of each project."),
    "research": ("04", "Thesis and research", "Teaching a camera to describe a footpath.", ""),
    "experience": ("05", "Experience", "Professional experience.", "Internship and project experience."),
    "education": ("06", "Education and training", "Education and training.", ""),
    "opportunities": ("07", "Career opportunities", "What I am looking for.", "I am applying for junior Python, Django and machine learning roles."),
    "askband": ("", "Assistant", "", ""),
    "contact": ("08", "Contact", "Have a role or project in mind?", "I welcome job opportunities, internships and technical collaboration."),
}


def seed_sections(apps, schema_editor):
    Section = apps.get_model("portfolio", "PortfolioSection")
    for section_id, values in SECTIONS.items():
        section = Section.objects.filter(section_id=section_id).first()
        if not section:
            continue
        section.number, section.eyebrow, section.heading, section.description = values
        section.save(update_fields=["number", "eyebrow", "heading", "description"])

    Experience = apps.get_model("portfolio", "Experience")
    Project = apps.get_model("portfolio", "Project")
    pos = Project.objects.filter(slug="pos-odelltech").first()
    for experience in Experience.objects.filter(company="O'dell Tech Ltd."):
        fields = []
        if pos and experience.project_id is None:
            experience.project_id = pos.pk
            fields.append("project")
        if not experience.repository_url:
            experience.repository_url = "https://github.com/NahiduzzamanDipu/pos_system_odelltech"
            fields.append("repository_url")
        if fields:
            experience.save(update_fields=fields)


class Migration(migrations.Migration):
    dependencies = [("portfolio", "0013_mediaasset_renditions_portfoliosection_description_and_more")]
    operations = [migrations.RunPython(seed_sections, migrations.RunPython.noop)]
