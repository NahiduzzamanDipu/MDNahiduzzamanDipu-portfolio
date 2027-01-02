"""
Publish the website from the admin panel's content (Cloudflare D1) — the one way to deploy.

    python tools/publish.py                 export D1 → build → deploy to Cloudflare Pages
    python tools/publish.py --no-deploy     stop after building dist/
    python tools/publish.py --publish-id N  mark admin publish request N as done/failed (set by the GitHub workflow)

Steps:
  1. `wrangler d1 export` the live database (content + admin tables) to a temporary file.
  2. Apply any Django schema migrations D1 hasn't seen yet (schema only) to D1.
  3. Keep only the Django tables in a temporary SQLite file (accounts, analytics and messages never reach the build).
  4. Download the files uploaded in the admin (CMS_MEDIA KV) into media/.
  5. `manage.py build_site --with-media` from that SQLite file, then `wrangler pages deploy`.

Needs wrangler to be signed in (`npx wrangler login`) or CLOUDFLARE_API_TOKEN + CLOUDFLARE_ACCOUNT_ID.
The temporary export contains password hashes; it lives in a private temp folder and is deleted at the end.
"""
import argparse
import json
import os
import shutil
import sqlite3
import subprocess
import sys
import tempfile
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "tools"))
import d1_content  # noqa: E402

PROJECT = "mdnahiduzzaman-dipu"
SITE_URL = os.environ.get("SITE_URL", "https://mdnahiduzzamandipu.top")
WIN = os.name == "nt"
SCHEMA = json.loads((ROOT / "functions-lib" / "cms-schema.json").read_text(encoding="utf-8"))
CMS_MEDIA_ID = "f6335ffd39274c9ba5da70a70f9963a8"


def wrangler(*args, capture=False):
    cmd = ["npx", "-y", "wrangler@4", *args]
    result = subprocess.run(cmd, cwd=ROOT, shell=WIN, capture_output=capture, text=not capture)
    if result.returncode != 0:
        if capture:
            sys.stderr.write((result.stderr or b"").decode("utf-8", "replace")[-2000:])
        raise SystemExit(f"wrangler {' '.join(args[:3])} failed")
    return result.stdout if capture else None


def d1_sql(sql: str):
    with tempfile.TemporaryDirectory() as tmp:
        f = Path(tmp) / "q.sql"
        f.write_text(sql, encoding="utf-8")
        wrangler("d1", "execute", "portfolio", "--remote", "--file", str(f), "--yes")


def media_paths(db: Path) -> set[str]:
    """Every file path stored in a FileField of an editable model."""
    con = sqlite3.connect(db)
    paths = set()
    for model in SCHEMA.values():
        for field in model["fields"]:
            if field["type"] in ("FileField", "ImageField"):
                for (value,) in con.execute(f'SELECT "{field["name"]}" FROM "{model["table"]}" WHERE "{field["name"]}" != \'\''):
                    if value:
                        paths.add(value)
    con.close()
    return paths


def fetch_media(paths: set[str]):
    media = ROOT / "media"
    fetched = 0
    for rel in sorted(paths):
        target = media / rel
        if target.exists():
            continue
        target.parent.mkdir(parents=True, exist_ok=True)
        body = wrangler("kv", "key", "get", f"file:{rel}", "--namespace-id", CMS_MEDIA_ID, "--remote", capture=True)
        if not body:
            raise SystemExit(f"Uploaded file missing from the media library: {rel}")
        target.write_bytes(body)
        fetched += 1
    print(f"Media: {len(paths)} file(s) in use, {fetched} downloaded")


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--no-deploy", action="store_true")
    parser.add_argument("--publish-id", type=int, default=0)
    parser.add_argument("--commit", default="")
    args = parser.parse_args()
    started = datetime.now(timezone.utc).isoformat()

    tmp = Path(tempfile.mkdtemp(prefix="publish-"))
    try:
        if args.publish_id:
            d1_sql(f"UPDATE cms_publish SET status = 'running' WHERE id = {int(args.publish_id)};")
        export = tmp / "d1.sql"
        wrangler("d1", "export", "portfolio", "--remote", "--output", str(export))
        snapshot = tmp / "content.sqlite3"
        d1_content.load(export, snapshot)
        export.unlink()

        pending = tmp / "schema.sql"
        d1_content.schema_sql(snapshot, pending)
        sql = pending.read_text(encoding="utf-8").strip()
        if sql:
            print("Applying new Django schema migrations to D1 …")
            d1_sql("PRAGMA defer_foreign_keys = on;\n" + sql)
            con = sqlite3.connect(snapshot)
            con.executescript(sql)
            con.commit()
            con.close()

        fetch_media(media_paths(snapshot))

        env = {**os.environ, "SQLITE_PATH": str(snapshot), "DJANGO_DEBUG": "1", "REQUIRE_POSTGRES": "0", "DATABASE_URL": ""}
        subprocess.run([sys.executable, "manage.py", "build_site", "--with-media", "--skip-migrate", "--site-url", SITE_URL],
                       cwd=ROOT, env=env, check=True)
        if args.no_deploy:
            print("Built dist/ (not deployed).")
            return
        commit = args.commit or subprocess.run(["git", "-c", "safe.directory=*", "rev-parse", "HEAD"], cwd=ROOT,
                                               capture_output=True, text=True).stdout.strip()
        wrangler("pages", "deploy", "dist", "--project-name", PROJECT, "--branch", "main",
                 *(["--commit-hash", commit] if commit else []), "--commit-dirty=true")
        d1_sql(f"INSERT INTO cms_state (key, value, updated_at) VALUES ('last_publish', '{started}', '{started}') "
               f"ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at;"
               + (f"\nUPDATE cms_publish SET status = 'done', finished_at = '{datetime.now(timezone.utc).isoformat()}' WHERE id = {int(args.publish_id)};"
                  if args.publish_id else "")
               # Requests queued before this publish started are covered by it (e.g. a push published them).
               + f"\nUPDATE cms_publish SET status = 'done', finished_at = '{datetime.now(timezone.utc).isoformat()}', "
                 f"detail = 'Included in a publish started at {started[:19]}Z' "
                 f"WHERE status = 'requested' AND requested_at < '{started[:23]}';")
        print("Published.")
    except BaseException:
        if args.publish_id:
            try:
                d1_sql(f"UPDATE cms_publish SET status = 'failed', finished_at = '{datetime.now(timezone.utc).isoformat()}' WHERE id = {int(args.publish_id)};")
            except BaseException:
                pass
        raise
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


if __name__ == "__main__":
    main()
