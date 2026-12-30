"""
Write functions-lib/cms-schema.json: the editable content models, described from the Django models,
so the Cloudflare admin edits the D1 copy of these tables with exactly the site's own fields,
types, lengths and choices.

    python manage.py export_cms_schema          (run after changing content models; a test checks it is current)
"""
import json
from pathlib import Path

from django.conf import settings
from django.core.management.base import BaseCommand
from django.db import models

from portfolio import models as m

EDITABLE = [
    m.SiteSettings, m.SocialLink, m.NavigationItem, m.PortfolioSection, m.PageSEO,
    m.Project, m.ProjectLink, m.ProjectImage, m.SkillGroup, m.Skill,
    m.Experience, m.Education, m.Certification, m.Achievement, m.JourneyEntry,
    m.CareerOpportunity, m.PortfolioPillar, m.ProfileLanguage, m.ProfileInterest, m.LearningTopic,
    m.MediaAsset, m.MediaDocument,
]
# Set by the server, never by the form.
SERVER_FIELDS = {"id", "updated_at", "uploaded_at", "renditions", "size_bytes", "width", "height"}
ON_DELETE = {models.CASCADE: "cascade", models.SET_NULL: "set_null", models.PROTECT: "protect", models.SET_DEFAULT: "set_default",
             models.DO_NOTHING: "nothing", models.RESTRICT: "protect"}


def jsonable(value):
    if value is models.NOT_PROVIDED or callable(value):
        return None
    try:
        json.dumps(value)
        return value
    except TypeError:
        return str(value)


def describe(model):
    fields = []
    for f in model._meta.concrete_fields:
        item = {
            "name": f.column,
            "type": f.get_internal_type(),
            "cls": type(f).__name__,
            "label": str(f.verbose_name)[:1].upper() + str(f.verbose_name)[1:],
            "help": str(f.help_text or ""),
            "null": f.null,
            "blank": f.blank,
            "max_length": getattr(f, "max_length", None),
            "default": jsonable(f.default) if f.has_default() else None,
            "has_default": f.has_default(),
            "unique": f.unique and not f.primary_key,
            "server": f.column in SERVER_FIELDS or f.primary_key,
        }
        if f.default is dict or f.default is list:
            item["default"] = {} if f.default is dict else []
            item["has_default"] = True
        if f.choices:
            item["choices"] = [[str(v), str(label)] for v, label in f.flatchoices]
        if f.is_relation:
            item["fk"] = {"table": f.related_model._meta.db_table, "on_delete": ON_DELETE.get(f.remote_field.on_delete, "protect")}
        fields.append(item)
    children = []
    for rel in model._meta.related_objects:
        if rel.related_model in EDITABLE or rel.related_model._meta.app_label == "portfolio":
            children.append({"table": rel.related_model._meta.db_table, "column": rel.field.column,
                             "on_delete": ON_DELETE.get(rel.on_delete, "protect"),
                             "editable": rel.related_model in EDITABLE})
    return {
        "model": model.__name__,
        "table": model._meta.db_table,
        "label": str(model._meta.verbose_name).capitalize(),
        "label_plural": str(model._meta.verbose_name_plural).capitalize(),
        "ordering": [o for o in (model._meta.ordering or []) if isinstance(o, str)],
        "fields": fields,
        "children": children,
    }


class Command(BaseCommand):
    help = "Export the editable content schema for the Cloudflare admin."

    def handle(self, *args, **opts):
        out = Path(settings.BASE_DIR) / "functions-lib" / "cms-schema.json"
        data = {m_.__name__: describe(m_) for m_ in EDITABLE}
        out.write_text(json.dumps(data, indent=1, ensure_ascii=False) + "\n", encoding="utf-8")
        self.stdout.write(f"Wrote {out} ({len(data)} models)")
