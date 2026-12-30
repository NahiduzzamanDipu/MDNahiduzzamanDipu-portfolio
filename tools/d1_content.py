"""
Move the site's Django content between SQLite files and Cloudflare D1.

    python tools/d1_content.py seed OUT.sql
        Fresh database from the migrations (the repository's content) → SQL that creates and fills the
        Django tables in D1. Run once, then:  npx wrangler d1 execute portfolio --remote --file OUT.sql

    python tools/d1_content.py load D1_EXPORT.sql OUT.sqlite3
        A `wrangler d1 export` file → a SQLite database with only the Django tables, for build_site.
        (Admin accounts, sessions, analytics and messages are dropped — they never reach the build.)

    python tools/d1_content.py schema-sql SNAPSHOT.sqlite3 OUT.sql
        SQL for Django migrations the snapshot (and so D1) hasn't applied yet; empty file if none.
        Schema operations only — data migrations (RunPython) don't run on D1.
"""
import os
import sqlite3
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PY = sys.executable
# Tables that belong to the Cloudflare side, never to Django.
NON_DJANGO = ("admin_", "an_", "rate_limit", "audit_log", "contact_message", "cms_", "_cf_", "d1_", "sqlite_")


def is_django(table: str) -> bool:
    return not table.startswith(NON_DJANGO)


def manage(*args, db: Path):
    env = {**os.environ, "SQLITE_PATH": str(db), "DJANGO_DEBUG": "1", "REQUIRE_POSTGRES": "0", "DATABASE_URL": ""}
    subprocess.run([PY, str(ROOT / "manage.py"), *args], check=True, env=env, cwd=ROOT)


def dump(db: Path) -> str:
    con = sqlite3.connect(db)
    out = ["PRAGMA defer_foreign_keys = on;"]
    creates, rows, indexes = [], [], []
    skip_tables = {"django_session", "sqlite_sequence"}
    current = None
    for line in con.iterdump():
        if line in ("BEGIN TRANSACTION;", "COMMIT;") or line.startswith("PRAGMA"):
            continue
        if line.startswith('CREATE TABLE "') or line.startswith("CREATE TABLE "):
            current = line.split('"')[1] if '"' in line else line.split()[2]
        elif line.startswith('INSERT INTO "'):
            current = line.split('"')[1]
        elif line.startswith(("CREATE INDEX", "CREATE UNIQUE INDEX")) and " ON " in line:
            current = line.split(" ON ", 1)[1].split("(")[0].strip().strip('"')
        if current in skip_tables or current and not is_django(current):
            continue
        if 'sqlite_sequence' in line:
            continue
        (creates if line.startswith("CREATE TABLE") else indexes if line.startswith("CREATE") else rows).append(line)
    con.close()
    # Tables first (rows may reference tables that sort later), then rows, then indexes.
    return "\n".join(out + creates + rows + indexes) + "\n"


def seed(out: Path):
    with tempfile.TemporaryDirectory() as tmp:
        db = Path(tmp) / "seed.sqlite3"
        manage("migrate", "--noinput", "-v", "0", db=db)
        # The migrations attach the bundled photos and CV as "uploads". Drop those links so the published
        # site keeps using the optimised static files until something is really uploaded in the admin.
        con = sqlite3.connect(db)
        con.executescript("""
            UPDATE portfolio_sitesettings SET profile_image_id = NULL, logo_image_id = NULL, favicon_image_id = NULL,
                   default_social_image_id = NULL, resume_file = '';
            UPDATE portfolio_pageseo SET social_image_id = NULL;
            UPDATE portfolio_experience SET logo_id = NULL;
            DELETE FROM portfolio_projectimage;
            DELETE FROM portfolio_mediaasset;
            DELETE FROM portfolio_mediadocument;
        """)
        con.commit()
        con.close()
        out.write_text(dump(db), encoding="utf-8")
    print(f"Wrote {out}")


def load(export: Path, out: Path):
    if out.exists():
        out.unlink()
    con = sqlite3.connect(out)
    con.executescript(export.read_text(encoding="utf-8"))
    tables = [r[0] for r in con.execute("SELECT name FROM sqlite_master WHERE type='table'")]
    for t in tables:
        if not is_django(t) and not t.startswith("sqlite_"):
            con.execute(f'DROP TABLE "{t}"')
    con.commit()
    con.execute("VACUUM")
    con.close()
    print(f"Wrote {out} ({sum(1 for t in tables if is_django(t))} Django tables)")


def schema_sql(snapshot: Path, out: Path):
    """SQL for unapplied migrations, computed by Django against the snapshot."""
    code = r"""
import os, django, json, sys
os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")
django.setup()
from django.db import connection
from django.db.migrations.executor import MigrationExecutor
from django.utils import timezone
ex = MigrationExecutor(connection)
plan = ex.migration_plan(ex.loader.graph.leaf_nodes())
plan = [(m, b) for m, b in plan if not b]
sql = []
for migration, _ in plan:
    state = ex.loader.project_state((migration.app_label, migration.name), at_end=False)
    with connection.schema_editor(collect_sql=True, atomic=False) as editor:
        migration.apply(state, editor, collect_sql=True)
    sql.extend(s if s.rstrip().endswith(";") else s + ";" for s in editor.collected_sql if not s.lstrip().startswith("--"))
    sql.append("INSERT INTO django_migrations (app, name, applied) VALUES ('%s', '%s', '%s');" % (migration.app_label, migration.name, timezone.now().isoformat()))
sys.stdout.write("\n".join(sql))
"""
    env = {**os.environ, "SQLITE_PATH": str(snapshot), "DJANGO_DEBUG": "1", "REQUIRE_POSTGRES": "0", "DATABASE_URL": ""}
    result = subprocess.run([PY, "-c", code], env=env, cwd=ROOT, capture_output=True, text=True)
    if result.returncode:
        raise SystemExit("schema-sql failed:\n" + result.stderr[-3000:])
    out.write_text(result.stdout, encoding="utf-8")
    print(f"Wrote {out} ({result.stdout.count('INSERT INTO django_migrations')} migration(s))")


if __name__ == "__main__":
    cmd, *rest = sys.argv[1:] or ["help"]
    if cmd == "seed" and len(rest) == 1:
        seed(Path(rest[0]))
    elif cmd == "load" and len(rest) == 2:
        load(Path(rest[0]), Path(rest[1]))
    elif cmd == "schema-sql" and len(rest) == 2:
        schema_sql(Path(rest[0]), Path(rest[1]))
    else:
        print(__doc__)
        sys.exit(1)
