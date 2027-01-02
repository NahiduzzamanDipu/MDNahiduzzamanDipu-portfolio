"""
Apply portfolio/project_catalog_2027.py to the current database and, with --sql, write the same
changes as guarded SQL for Cloudflare D1.

    python manage.py sync_project_catalog                      # local database
    SQLITE_PATH=<copy of a D1 snapshot> python manage.py sync_project_catalog --sql out.sql

The SQL is safe to run more than once and never overwrites edits: each new project is inserted only
if its slug is still free, each link only if that project has no link with the same URL yet, and each
gallery is replaced only if it still equals the value the snapshot had (so an admin edit made after the
snapshot wins).
"""
import json
from pathlib import Path

from django.core.management.base import BaseCommand
from django.db import connection

from portfolio.models import Project, ProjectLink
from portfolio.project_catalog_2027 import sync

q = lambda v: "NULL" if v is None else str(int(v)) if isinstance(v, bool) else str(v) if isinstance(v, (int, float)) else "'" + str(v).replace("'", "''") + "'"  # noqa: E731


def row(table, pk):
    with connection.cursor() as c:
        c.execute(f'SELECT * FROM "{table}" WHERE id = %s', [pk])
        cols = [d[0] for d in c.description]
        return dict(zip(cols, c.fetchone()))


class Command(BaseCommand):
    help = "Add the 2027 project catalogue (covers + 25 projects); optionally write SQL for D1."

    def add_arguments(self, parser):
        parser.add_argument("--sql", help="write guarded SQL for D1 to this file")

    def handle(self, *args, **opts):
        before = {p.slug: json.dumps(p.gallery, ensure_ascii=False) for p in Project.objects.all()}
        raw_before = {}
        with connection.cursor() as c:
            c.execute('SELECT slug, gallery FROM portfolio_project')
            raw_before = dict(c.fetchall())
        counts = sync(Project, ProjectLink)
        self.stdout.write(f"covers added: {counts['covers']}, projects created: {counts['created']}, links: {counts['links']}")
        if not opts["sql"]:
            return
        out = ["PRAGMA defer_foreign_keys = on;"]
        for p in Project.objects.order_by("order", "id"):
            if p.slug in before:
                if json.dumps(p.gallery, ensure_ascii=False) != before[p.slug]:
                    new = row("portfolio_project", p.id)["gallery"]
                    out.append(f"UPDATE portfolio_project SET gallery = {q(new)} WHERE slug = {q(p.slug)} AND gallery = {q(raw_before[p.slug])};")
                continue
            r = row("portfolio_project", p.id)
            r.pop("id")
            cols = ", ".join(f'"{k}"' for k in r)
            vals = ", ".join(q(v) for v in r.values())
            out.append(f"INSERT INTO portfolio_project ({cols}) SELECT {vals} WHERE NOT EXISTS (SELECT 1 FROM portfolio_project WHERE slug = {q(p.slug)});")
            for link in p.links.order_by("order", "id"):
                out.append(
                    'INSERT INTO portfolio_projectlink ("order", project_id, label, url) '
                    f"SELECT {link.order}, id, {q(link.label)}, {q(link.url)} FROM portfolio_project WHERE slug = {q(p.slug)} "
                    f"AND NOT EXISTS (SELECT 1 FROM portfolio_projectlink l JOIN portfolio_project pp ON pp.id = l.project_id "
                    f"WHERE pp.slug = {q(p.slug)} AND l.url = {q(link.url)});")
        out.append("INSERT INTO cms_state (key, value, updated_at) VALUES ('last_change', 'Project catalogue 2027: covers and new projects', "
                   "strftime('%Y-%m-%dT%H:%M:%fZ','now')) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at;")
        Path(opts["sql"]).write_text("\n".join(out) + "\n", encoding="utf-8")
        self.stdout.write(f"Wrote {opts['sql']} ({len(out) - 2} statements)")
