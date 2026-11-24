"""Create a custom-format PostgreSQL dump without putting the password in argv."""

import os
import shutil
import subprocess
import sys
from urllib.parse import unquote, urlparse


def main():
    database_url = os.environ.get("DATABASE_URL", "")
    parsed = urlparse(database_url)
    if parsed.scheme not in {"postgres", "postgresql", "postgresql+psycopg"}:
        raise SystemExit("DATABASE_URL must be a PostgreSQL URL.")
    pg_dump = shutil.which("pg_dump")
    if not pg_dump:
        raise SystemExit("Install PostgreSQL client tools so pg_dump is available.")
    env = os.environ.copy()
    env["PGPASSWORD"] = unquote(parsed.password or "")
    env["PGSSLMODE"] = "require"
    command = [pg_dump, "--format=custom", "--no-owner", "--no-acl", "--no-password",
               "--host", parsed.hostname or "", "--port", str(parsed.port or 5432),
               "--username", unquote(parsed.username or ""),
               "--dbname", unquote(parsed.path.lstrip("/")), "--file", sys.argv[1]]
    subprocess.run(command, env=env, check=True)


if __name__ == "__main__":
    if len(sys.argv) != 2:
        raise SystemExit("Usage: python tools/backup_database.py OUTPUT_FILE")
    main()
