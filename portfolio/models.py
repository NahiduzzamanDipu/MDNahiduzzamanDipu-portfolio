"""
Content that changes often lives in the database so it can be edited from the
admin (/studio/). Identity, socials and other rarely-changing facts live in
`portfolio/profile.py`.

Rule of the house, carried over from the original site: never write a claim
you would not defend in an interview. Anything flagged `placeholder` is shown
with a visible "replace me" treatment and is hidden from the assistant.
"""

from django.db import models
from django.conf import settings
from django.urls import reverse
from django.core.exceptions import ValidationError


def validate_document_upload(value):
    if not value.name.lower().endswith(".pdf") or value.size > 12 * 1024 * 1024:
        raise ValidationError("Upload a PDF document no larger than 12 MB.")
    position = value.tell() if hasattr(value, "tell") else 0
    try:
        if value.read(5) != b"%PDF-":
            raise ValidationError("The file must be a valid PDF document.")
    finally:
        if hasattr(value, "seek"):
            value.seek(position)


def media_upload_path(instance, filename):
    from pathlib import Path
    from django.utils import timezone
    from django.utils.text import slugify

    extension = Path(filename).suffix.lower() or ".jpg"
    label = slugify(instance.slug or instance.title)[:180] or "portfolio-image"
    return f"portfolio/{timezone.now():%Y/%m}/{label}{extension}"


class Ordered(models.Model):
    order = models.PositiveIntegerField(default=0, help_text="Lower comes first.")

    class Meta:
        abstract = True
        ordering = ["order", "id"]


class Project(Ordered):
    class Category(models.TextChoices):
        AI_ML = "ai-ml", "AI / Machine Learning"
        FULL_STACK = "full-stack", "Full-Stack"
        WEB = "web", "Web"
        AUTOMATION = "automation", "Automation"
        DESIGN = "design", "Design"
        MARKETING = "marketing", "Digital Marketing"

    class Status(models.TextChoices):
        LIVE = "live", "Live"
        IN_PROGRESS = "in-progress", "In progress"
        ARCHIVED = "archived", "Archived"
        CONCEPT = "concept", "Concept"
        BUILT = "built", "Built"

    class Kind(models.TextChoices):
        """Where the work comes from. Shown on the site so nothing is mistaken for employment."""

        THESIS = "thesis", "Academic thesis"
        PROJECT = "project", "Project"
        PERSONAL = "personal", "Personal project"
        INTERNSHIP = "internship", "Internship project"
        CLIENT = "client", "Client-brief project"
        TRAINING = "training", "Training work"

    slug = models.SlugField(unique=True)
    title = models.CharField(max_length=200)
    short_title = models.CharField(max_length=60, blank=True, help_text="Short name for cards and the assistant.")
    category = models.CharField(max_length=20, choices=Category.choices)
    kind = models.CharField(max_length=20, choices=Kind.choices, default=Kind.PROJECT)
    role = models.CharField(max_length=200, blank=True, help_text="What you did. Leave blank to hide.")
    tagline = models.CharField(max_length=200, help_text="One line, shown on the index.")
    description = models.TextField(help_text="2–4 sentences.")
    problem = models.TextField(blank=True)
    approach = models.TextField(blank=True)
    architecture = models.TextField(blank=True, help_text="How the parts fit together. One paragraph per line.")
    implementation = models.TextField(blank=True, help_text="One point per line.")
    challenges = models.TextField(blank=True, help_text="One point per line.")
    outcome = models.TextField(blank=True, help_text="Results / where it stands.")
    limitations = models.TextField(blank=True, help_text="One point per line. Honest limits read as maturity.")
    pipeline = models.JSONField(
        default=list, blank=True,
        help_text='Architecture steps: [{"title": "Camera", "detail": "Threaded capture"}, …]',
    )
    metrics = models.JSONField(
        default=list, blank=True,
        help_text='Headline figures: [{"label": "mAP@50", "value": "0.419", "note": "held-out test split"}, …]. '
                  "Only measured values.",
    )
    results_table = models.JSONField(
        default=dict, blank=True,
        help_text='{"caption": "…", "columns": ["Class", "mAP@50"], "rows": [["person", 0.837]], "bar_column": 1}',
    )
    highlights = models.JSONField(
        default=list, blank=True,
        help_text='Three or four key features, shown on the project card: ["Atomic sales with row locks", …]',
    )
    gallery = models.JSONField(
        default=list, blank=True,
        help_text='Real screenshots kept in static/: [{"src": "img/projects/<slug>/<name>", "widths": [800, 1600], '
                  '"w": 1900, "h": 1450, "alt": "…", "caption": "…"}]. Files are <src>-<width>.webp.',
    )
    stack = models.CharField(max_length=400, blank=True, help_text="Comma-separated.")
    year = models.CharField(max_length=20, blank=True)
    started_on = models.DateField(null=True, blank=True)
    completed_on = models.DateField(null=True, blank=True)
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.BUILT)
    featured = models.BooleanField(default=False)
    is_research = models.BooleanField(
        default=False, help_text="Shown in the dedicated Research section instead of the index."
    )
    placeholder = models.BooleanField(
        default=False, help_text="Untick once the project is real. Placeholders are hidden from the assistant."
    )
    cover = models.FileField(upload_to="projects/", blank=True, help_text="Optional image (16:10 works best).")
    published = models.BooleanField(default=True)
    seo_title = models.CharField(max_length=200, blank=True)
    seo_description = models.CharField(max_length=320, blank=True)
    canonical_url = models.URLField(blank=True)
    noindex = models.BooleanField(default=False)

    class Meta(Ordered.Meta):
        pass

    def __str__(self) -> str:
        return self.title

    def get_absolute_url(self) -> str:
        return reverse("portfolio:project", args=[self.slug])

    @property
    def stack_list(self) -> list[str]:
        return [s.strip() for s in self.stack.split(",") if s.strip()]

    @property
    def name(self) -> str:
        return self.short_title or self.title

    @staticmethod
    def _lines(text: str) -> list[str]:
        return [ln.strip() for ln in text.splitlines() if ln.strip()]

    @property
    def architecture_lines(self) -> list[str]:
        return self._lines(self.architecture)

    @property
    def implementation_lines(self) -> list[str]:
        return self._lines(self.implementation)

    @property
    def challenge_lines(self) -> list[str]:
        return self._lines(self.challenges)

    @property
    def limitation_lines(self) -> list[str]:
        return self._lines(self.limitations)

    @property
    def results_rows(self) -> list[dict]:
        """Rows of the results table, with a 0–100 bar width for the chosen numeric column."""
        table = self.results_table or {}
        rows = table.get("rows") or []
        bar = table.get("bar_column")
        support = table.get("support_column")
        support_min = table.get("support_min", 0)
        out = []
        for row in rows:
            width, value = None, ""
            if isinstance(bar, int) and bar < len(row):
                value = row[bar]
                try:
                    width = max(0.0, min(1.0, float(row[bar]))) * 100
                except (TypeError, ValueError):
                    width = None
            n = row[support] if isinstance(support, int) and support < len(row) else None
            out.append({
                "cells": row,
                "label": row[0] if row else "",
                "value": value,
                "bar": width,
                "support": n,
                # Too few samples to mean anything — drawn differently so nobody over-reads it.
                "thin": isinstance(n, (int, float)) and n < support_min,
            })
        return out

    @property
    def bar_label(self) -> str:
        table = self.results_table or {}
        cols, bar = table.get("columns") or [], table.get("bar_column")
        return cols[bar] if isinstance(bar, int) and bar < len(cols) else ""

    @property
    def cover_image(self) -> dict | None:
        """The first real screenshot, used on the project card and as the page's share image."""
        from .site_assets import uploads_public

        if uploads_public():
            image = self.uploaded_images.select_related("asset").order_by("order", "id").first()
            if image and image.asset.file:
                return {"url": reverse("portfolio:media_file", args=[image.asset_id]),
                        "w": image.asset.width or 1200, "h": image.asset.height or 750,
                        "alt": image.alt_text or image.asset.alt_text, "caption": image.caption}
        return self.gallery[0] if self.gallery else None

    @property
    def repo_url(self) -> str:
        for link in self.links.all():
            if "github.com" in link.url:
                return link.url
        return ""


class ProjectLink(Ordered):
    project = models.ForeignKey(Project, related_name="links", on_delete=models.CASCADE)
    label = models.CharField(max_length=60)
    url = models.URLField()

    class Meta(Ordered.Meta):
        pass

    def __str__(self) -> str:
        return f"{self.project} → {self.label}"


class SkillGroup(Ordered):
    slug = models.SlugField(unique=True)
    label = models.CharField(max_length=80)
    blurb = models.TextField(blank=True)

    class Meta(Ordered.Meta):
        pass

    def __str__(self) -> str:
        return self.label


class Skill(Ordered):
    class Level(models.TextChoices):
        LEARNING = "learning", "Learning"
        WORKING = "working", "Working"
        STRONG = "strong", "Strong"

    group = models.ForeignKey(SkillGroup, related_name="skills", on_delete=models.CASCADE)
    name = models.CharField(max_length=80)
    icon = models.CharField(max_length=40, blank=True, help_text="Optional icon name from the site's existing icon set.")
    level = models.CharField(max_length=10, choices=Level.choices, default=Level.WORKING)
    aliases = models.CharField(
        max_length=200, blank=True,
        help_text="Comma-separated names this skill goes by in project stacks (e.g. 'YOLO11, YOLOv8, Ultralytics YOLO').",
    )

    class Meta(Ordered.Meta):
        pass

    def __str__(self) -> str:
        return self.name

    @property
    def level_number(self) -> int:
        return {"learning": 1, "working": 2, "strong": 3}[self.level]


class Education(Ordered):
    institution = models.CharField(max_length=200)
    credential = models.CharField(max_length=200)
    field = models.CharField(max_length=200, blank=True)
    start = models.CharField(max_length=20)
    end = models.CharField(max_length=20)
    ongoing = models.BooleanField(default=False)
    summary = models.TextField(blank=True)
    result = models.CharField(max_length=80, blank=True, help_text="Optional CGPA or result, only if you want it public.")
    document = models.FileField(upload_to="education/", blank=True, validators=[validate_document_upload])
    url = models.URLField(blank=True)

    class Meta(Ordered.Meta):
        verbose_name_plural = "education"

    def __str__(self) -> str:
        return f"{self.credential} — {self.institution}"


class Certification(Ordered):
    provider = models.CharField(max_length=200)
    title = models.CharField(max_length=200)
    start = models.CharField(max_length=20)
    end = models.CharField(max_length=20)
    ongoing = models.BooleanField(default=False)
    summary = models.TextField(blank=True)
    credential_url = models.URLField(blank=True, help_text="A verification link is worth more than a scan.")
    credential_id = models.CharField(max_length=160, blank=True)
    scan = models.FileField(upload_to="certificates/", blank=True, validators=[validate_document_upload], help_text="Optional PDF certificate, up to 12 MB.")
    visible = models.BooleanField(default=True)

    class Meta(Ordered.Meta):
        pass

    def __str__(self) -> str:
        return f"{self.title} — {self.provider}"

    @property
    def scan_is_image(self) -> bool:
        return bool(self.scan) and self.scan.name.lower().endswith((".jpg", ".jpeg", ".png", ".webp"))


class JourneyEntry(Ordered):
    period = models.CharField(max_length=40)
    title = models.CharField(max_length=200)
    body = models.TextField()
    tag = models.CharField(max_length=40)

    class Meta(Ordered.Meta):
        verbose_name_plural = "journey entries"

    def __str__(self) -> str:
        return f"{self.period} · {self.title}"


class ContactMessage(models.Model):
    class Opportunity(models.TextChoices):
        JOB = "job", "Job Opportunity"
        INTERNSHIP = "internship", "Internship"
        FREELANCE = "freelance", "Freelance Project"
        COLLABORATION = "collaboration", "Technical Collaboration"
        GENERAL = "general", "General Inquiry"

    name = models.CharField(max_length=120)
    email = models.EmailField(max_length=200)
    subject = models.CharField(max_length=160, blank=True)
    opportunity = models.CharField(max_length=20, choices=Opportunity.choices, default=Opportunity.GENERAL)
    company = models.CharField(max_length=160, blank=True)
    message = models.TextField(max_length=4000)
    created_at = models.DateTimeField(auto_now_add=True)
    ip = models.GenericIPAddressField(null=True, blank=True)
    emailed = models.BooleanField(default=False, help_text="Whether delivery by email succeeded.")
    handled = models.BooleanField(default=False)
    state = models.CharField(max_length=12, choices=[("unread", "Unread"), ("read", "Read"), ("archived", "Archived")], default="unread")

    class Meta:
        ordering = ["-created_at"]

    def __str__(self) -> str:
        return f"{self.name} <{self.email}>"


class MediaAsset(models.Model):
    """Uploaded image. Files live in private storage; public views check publication state."""

    class Publication(models.TextChoices):
        PRIVATE = "private", "Private"
        UNPUBLISHED = "unpublished", "Unpublished"
        SEO = "seo", "SEO published"

    class Indexing(models.TextChoices):
        NOT_SUBMITTED = "not-submitted", "Not submitted"
        SUBMITTED = "submitted", "Submitted for indexing"
        CONFIRMED = "confirmed", "Google confirmed indexed"
        EXCLUDED = "excluded", "Excluded / not indexed"

    class Category(models.TextChoices):
        PROFILE = "profile", "Profile"
        PROJECT = "project", "Project"
        EVENT = "event", "Event"
        RESEARCH = "research", "Research"
        OTHER = "other", "Other"

    title = models.CharField(max_length=200)
    slug = models.SlugField(max_length=220, unique=True, blank=True)
    width = models.PositiveIntegerField(default=0)
    height = models.PositiveIntegerField(default=0)
    size_bytes = models.PositiveBigIntegerField(default=0)
    renditions = models.JSONField(default=dict, blank=True)
    file = models.ImageField(upload_to=media_upload_path, max_length=500, width_field="width", height_field="height")
    alt_text = models.CharField(max_length=300, blank=True)
    description = models.TextField(blank=True)
    keywords = models.CharField(max_length=500, blank=True, help_text="Comma-separated; use only accurate terms.")
    category = models.CharField(max_length=20, choices=Category.choices, default=Category.OTHER)
    creator = models.CharField(max_length=200, blank=True)
    copyright_notice = models.CharField(max_length=300, blank=True)
    location = models.CharField(max_length=200, blank=True)
    publication = models.CharField(max_length=15, choices=Publication.choices, default=Publication.PRIVATE)
    indexing_status = models.CharField(max_length=20, choices=Indexing.choices, default=Indexing.NOT_SUBMITTED)
    uploaded_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-uploaded_at"]

    def __str__(self) -> str:
        return self.title

    def save(self, *args, **kwargs):
        if not self.slug:
            from django.utils.text import slugify
            base = slugify(self.title)[:200] or "image"
            candidate, suffix = base, 2
            while type(self).objects.exclude(pk=self.pk).filter(slug=candidate).exists():
                candidate = f"{base[:195]}-{suffix}"
                suffix += 1
            self.slug = candidate
        if self.file and hasattr(self.file, "size"):
            self.size_bytes = self.file.size
        super().save(*args, **kwargs)

    def clean(self):
        from pathlib import Path
        super().clean()
        if self.file:
            ext = Path(self.file.name).suffix.lower()
            if ext not in {".jpg", ".jpeg", ".png", ".webp"}:
                raise ValidationError({"file": "Upload a JPEG, PNG, or WebP image."})
            if getattr(self.file, "size", 0) > 10 * 1024 * 1024:
                raise ValidationError({"file": "Images must be 10 MB or smaller."})

    @property
    def public_url(self) -> str:
        if self.publication != self.Publication.SEO:
            return ""
        return reverse("portfolio:seo_image", args=[self.slug])


class MediaDocument(models.Model):
    class Category(models.TextChoices):
        RESUME = "resume", "Resume / CV"
        CERTIFICATE = "certificate", "Certificate"
        EXPERIENCE = "experience", "Experience document"
        PROJECT = "project", "Project document"
        OTHER = "other", "Other"

    title = models.CharField(max_length=200)
    category = models.CharField(max_length=20, choices=Category.choices, default=Category.OTHER)
    file = models.FileField(upload_to="portfolio/library/", max_length=500, validators=[validate_document_upload])
    description = models.CharField(max_length=400, blank=True)
    uploaded_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-updated_at", "title"]

    def __str__(self):
        return self.title

    @property
    def size_bytes(self):
        try:
            return self.file.size
        except (OSError, ValueError):
            return 0


class ProjectImage(Ordered):
    project = models.ForeignKey(Project, related_name="uploaded_images", on_delete=models.CASCADE)
    asset = models.ForeignKey(MediaAsset, related_name="project_uses", on_delete=models.PROTECT)
    alt_text = models.CharField(max_length=300, blank=True)
    caption = models.CharField(max_length=300, blank=True)

    class Meta(Ordered.Meta):
        unique_together = [("project", "asset")]

    def __str__(self) -> str:
        return f"{self.project}: {self.asset.title}"


class SiteSettings(models.Model):
    """Editable single-row identity and site-wide settings."""

    name = models.CharField(max_length=160, default="MD Nahiduzzaman Dipu")
    short_name = models.CharField(max_length=80, default="Dipu")
    initials = models.CharField(max_length=8, default="ND")
    headline = models.CharField(max_length=220, blank=True)
    tagline = models.CharField(max_length=160, blank=True)
    introduction = models.TextField(blank=True)
    biography = models.TextField(blank=True, help_text="Separate paragraphs with a blank line.")
    projects_cta_label = models.CharField(max_length=80, default="View projects")
    projects_cta_href = models.CharField(max_length=200, default="#work")
    contact_cta_label = models.CharField(max_length=80, default="Contact me")
    contact_cta_href = models.CharField(max_length=200, default="#contact")
    roles = models.JSONField(default=list, blank=True, help_text="JSON list, in career-priority order.")
    availability_open = models.BooleanField(default=True)
    availability_label = models.CharField(max_length=120, blank=True)
    availability_detail = models.TextField(blank=True)
    location = models.CharField(max_length=120, default="Bangladesh")
    email = models.EmailField(default="mdnahiduzzamandipu@gmail.com")
    phone = models.CharField(max_length=40, blank=True)
    show_phone = models.BooleanField(default=False)
    timezone = models.CharField(max_length=80, blank=True)
    site_title = models.CharField(max_length=220, blank=True)
    site_description = models.CharField(max_length=320, blank=True)
    ga4_measurement_id = models.CharField(max_length=40, blank=True)
    google_site_verification = models.CharField(max_length=200, blank=True)
    bing_site_verification = models.CharField(max_length=200, blank=True)
    footer_text = models.CharField(max_length=300, blank=True)
    copyright_text = models.CharField(max_length=220, blank=True)
    profile_image = models.ForeignKey(MediaAsset, null=True, blank=True, related_name="profile_uses",
                                      on_delete=models.PROTECT)
    default_social_image = models.ForeignKey(MediaAsset, null=True, blank=True, related_name="social_uses",
                                             on_delete=models.PROTECT)
    logo_image = models.ForeignKey(MediaAsset, null=True, blank=True, related_name="logo_uses", on_delete=models.PROTECT)
    favicon_image = models.ForeignKey(MediaAsset, null=True, blank=True, related_name="favicon_uses", on_delete=models.PROTECT)
    resume_file = models.FileField(upload_to="portfolio/documents/", max_length=500, blank=True, validators=[validate_document_upload])
    open_to_work = models.BooleanField(default=True)
    maintenance_mode = models.BooleanField(default=False)
    maintenance_message = models.CharField(max_length=300, blank=True)
    section_order = models.JSONField(default=list, blank=True)
    default_theme = models.CharField(max_length=10, choices=[("dark", "Dark"), ("light", "Light")], default="light")
    announcement_enabled = models.BooleanField(default=False)
    announcement_text = models.CharField(max_length=240, blank=True)
    announcement_url = models.URLField(blank=True)
    brand_color = models.CharField(max_length=7, default="#606c38")
    accent_color = models.CharField(max_length=7, default="#bc6c25")
    reduced_motion = models.BooleanField(default=False)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = "website settings"

    def __str__(self) -> str:
        return "Website settings"

    @classmethod
    def get_solo(cls):
        obj, _ = cls.objects.get_or_create(pk=1)
        return obj

    @property
    def biography_paragraphs(self) -> list[str]:
        return [p.strip() for p in self.biography.split("\n\n") if p.strip()]


class SocialLink(Ordered):
    label = models.CharField(max_length=80)
    handle = models.CharField(max_length=120, blank=True)
    url = models.URLField()
    description = models.CharField(max_length=240, blank=True)
    primary = models.BooleanField(default=True)
    visible = models.BooleanField(default=True)

    class Meta(Ordered.Meta):
        pass

    def __str__(self) -> str:
        return self.label


class CareerOpportunity(Ordered):
    title = models.CharField(max_length=160)
    icon = models.CharField(max_length=40, blank=True)
    description = models.TextField(blank=True)
    evidence = models.CharField(max_length=240, blank=True)
    project_slug = models.SlugField(blank=True)
    visible = models.BooleanField(default=True)

    class Meta(Ordered.Meta):
        pass

    def __str__(self) -> str:
        return self.title


class PortfolioPillar(Ordered):
    title = models.CharField(max_length=160)
    body = models.TextField()
    project_slug = models.SlugField(blank=True)
    visible = models.BooleanField(default=True)

    class Meta(Ordered.Meta):
        pass

    def __str__(self) -> str:
        return self.title


class ProfileLanguage(Ordered):
    name = models.CharField(max_length=100)
    level = models.CharField(max_length=120)
    visible = models.BooleanField(default=True)

    class Meta(Ordered.Meta):
        pass

    def __str__(self) -> str:
        return self.name


class ProfileInterest(Ordered):
    label = models.CharField(max_length=100)
    body = models.CharField(max_length=300, blank=True)
    visible = models.BooleanField(default=True)

    class Meta(Ordered.Meta):
        pass

    def __str__(self) -> str:
        return self.label


class LearningTopic(Ordered):
    title = models.CharField(max_length=160)
    body = models.TextField(blank=True)
    visible = models.BooleanField(default=True)

    class Meta(Ordered.Meta):
        pass

    def __str__(self) -> str:
        return self.title


class Experience(Ordered):
    company = models.CharField(max_length=180)
    role = models.CharField(max_length=180)
    employment_type = models.CharField(max_length=80, blank=True)
    location = models.CharField(max_length=160, blank=True)
    start_date = models.DateField(null=True, blank=True)
    end_date = models.DateField(null=True, blank=True)
    ongoing = models.BooleanField(default=False)
    summary = models.TextField(blank=True)
    responsibilities = models.JSONField(default=list, blank=True)
    technologies = models.CharField(max_length=500, blank=True)
    supporting_document = models.FileField(upload_to="experience/", blank=True, validators=[validate_document_upload])
    repository_url = models.URLField(blank=True)
    project = models.ForeignKey(Project, null=True, blank=True, related_name="experience_entries",
                                on_delete=models.SET_NULL)
    logo = models.ForeignKey(MediaAsset, null=True, blank=True, related_name="experience_uses",
                              on_delete=models.PROTECT)
    visible = models.BooleanField(default=True)

    class Meta(Ordered.Meta):
        verbose_name_plural = "experience"

    def __str__(self) -> str:
        return f"{self.role} — {self.company}"

    @property
    def technology_list(self) -> list[str]:
        return [item.strip() for item in self.technologies.split(",") if item.strip()]


class NavigationItem(Ordered):
    label = models.CharField(max_length=80)
    section_id = models.SlugField(max_length=80)
    custom_url = models.CharField(max_length=300, blank=True, help_text="Optional URL. Leave blank to link to this page section.")
    visible = models.BooleanField(default=True)
    is_contact_button = models.BooleanField(default=False)

    class Meta(Ordered.Meta):
        pass

    def __str__(self) -> str:
        return self.label


class PortfolioSection(Ordered):
    section_id = models.SlugField(max_length=80, unique=True)
    label = models.CharField(max_length=80)
    eyebrow = models.CharField(max_length=120, blank=True)
    heading = models.CharField(max_length=240, blank=True, help_text="Plain text heading; HTML is escaped for safety.")
    description = models.TextField(blank=True)
    number = models.CharField(max_length=8, blank=True)
    visible = models.BooleanField(default=True)

    class Meta(Ordered.Meta):
        pass

    def __str__(self) -> str:
        return self.label


class PageSEO(models.Model):
    page_key = models.SlugField(unique=True, help_text="For example: home, about, contact, or a page slug.")
    title = models.CharField(max_length=220, blank=True)
    description = models.CharField(max_length=320, blank=True)
    canonical_url = models.URLField(blank=True)
    social_image = models.ForeignKey(MediaAsset, null=True, blank=True, on_delete=models.PROTECT)
    noindex = models.BooleanField(default=False)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self) -> str:
        return self.page_key


class AdminSecurity(models.Model):
    user = models.OneToOneField("auth.User", on_delete=models.CASCADE, related_name="portfolio_security")
    must_change_password = models.BooleanField(default=True)
    temporary_password_consumed = models.BooleanField(default=False)
    otp_enabled = models.BooleanField(default=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self) -> str:
        return f"Security settings for {self.user.email}"


class AdminOTPChallenge(models.Model):
    user = models.ForeignKey("auth.User", on_delete=models.CASCADE, related_name="portfolio_otp_challenges")
    code_hash = models.CharField(max_length=256)
    created_at = models.DateTimeField(auto_now_add=True)
    expires_at = models.DateTimeField()
    used_at = models.DateTimeField(null=True, blank=True)
    attempts = models.PositiveSmallIntegerField(default=0)
    ip_address = models.GenericIPAddressField(null=True, blank=True)


class AdminLoginEvent(models.Model):
    user = models.ForeignKey("auth.User", null=True, blank=True, on_delete=models.SET_NULL,
                             related_name="portfolio_login_events")
    email_fingerprint = models.CharField(max_length=64, blank=True)
    ip_address = models.GenericIPAddressField(null=True, blank=True)
    user_agent = models.CharField(max_length=300, blank=True)
    outcome = models.CharField(max_length=30)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]


class CMSAuditLog(models.Model):
    user = models.ForeignKey("auth.User", null=True, on_delete=models.SET_NULL)
    action = models.CharField(max_length=80)
    model_name = models.CharField(max_length=100, blank=True)
    object_id = models.CharField(max_length=80, blank=True)
    summary = models.CharField(max_length=300, blank=True)
    ip_address = models.GenericIPAddressField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]


class ContentRevision(models.Model):
    user = models.ForeignKey("auth.User", null=True, blank=True, on_delete=models.SET_NULL)
    model_name = models.CharField(max_length=120)
    object_id = models.CharField(max_length=80)
    version = models.PositiveIntegerField()
    action = models.CharField(max_length=20, choices=[("created", "Created"), ("updated", "Updated"), ("deleted", "Deleted")])
    before = models.JSONField(default=dict, blank=True)
    after = models.JSONField(default=dict, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]
        unique_together = [("model_name", "object_id", "version")]

    def __str__(self):
        return f"{self.model_name} {self.object_id} · v{self.version}"


class Achievement(Ordered):
    title = models.CharField(max_length=200)
    issuer = models.CharField(max_length=200, blank=True)
    description = models.TextField(blank=True)
    awarded_on = models.DateField(null=True, blank=True)
    credential_id = models.CharField(max_length=160, blank=True)
    credential_url = models.URLField(blank=True)
    attachment = models.FileField(upload_to="achievements/", blank=True, validators=[validate_document_upload])
    visible = models.BooleanField(default=True)

    class Meta(Ordered.Meta):
        verbose_name_plural = "achievements"

    def __str__(self):
        return self.title


class BlogCategory(Ordered):
    name = models.CharField(max_length=100, unique=True)
    slug = models.SlugField(max_length=110, unique=True)
    description = models.CharField(max_length=240, blank=True)

    def __str__(self):
        return self.name


class BlogTag(Ordered):
    name = models.CharField(max_length=80, unique=True)
    slug = models.SlugField(max_length=90, unique=True)

    def __str__(self):
        return self.name


class BlogPost(models.Model):
    STATUS = [("draft", "Draft"), ("published", "Published"), ("scheduled", "Scheduled"), ("archived", "Archived")]
    title = models.CharField(max_length=220)
    slug = models.SlugField(max_length=240, unique=True)
    excerpt = models.CharField(max_length=360, blank=True)
    body = models.TextField(help_text="Markdown article. HTML output is sanitized before display.")
    category = models.ForeignKey(BlogCategory, null=True, blank=True, on_delete=models.SET_NULL, related_name="posts")
    tags = models.ManyToManyField(BlogTag, blank=True, related_name="posts")
    cover = models.ForeignKey(MediaAsset, null=True, blank=True, on_delete=models.PROTECT, related_name="blog_covers")
    status = models.CharField(max_length=12, choices=STATUS, default="draft")
    published_at = models.DateTimeField(null=True, blank=True)
    seo_title = models.CharField(max_length=220, blank=True)
    seo_description = models.CharField(max_length=320, blank=True)
    canonical_url = models.URLField(blank=True)
    noindex = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-published_at", "-created_at"]

    def __str__(self):
        return self.title

    def get_absolute_url(self):
        return reverse("portfolio:blog_post", args=[self.slug])

    @property
    def reading_minutes(self):
        return max(1, (len(self.body.split()) + 219) // 220)
