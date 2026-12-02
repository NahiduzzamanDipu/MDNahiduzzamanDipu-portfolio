"""
Publishing the static site from the admin panel.

The public site is a static build on Cloudflare Pages. "Publish site" in the
dashboard starts the GitHub Actions workflow (.github/workflows/publish-pages.yml)
that renders the site from the production database and deploys it. The GitHub
token is read only here, on the server, and needs nothing beyond
"Actions: read and write" on this one repository.
"""

from __future__ import annotations

import json
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

from django.conf import settings
from django.core.cache import cache

API = "https://api.github.com"
TIMEOUT = 10
RUN_CACHE_KEY = "cms-publish:latest-run"


class PublishError(RuntimeError):
    """A message that is safe to show the owner."""


def configured() -> bool:
    return bool(settings.GITHUB_PUBLISH_TOKEN and settings.GITHUB_PUBLISH_REPO and settings.GITHUB_PUBLISH_WORKFLOW)


def _request(method: str, path: str, body: dict | None = None) -> tuple[int, dict]:
    request = Request(
        f"{API}/repos/{settings.GITHUB_PUBLISH_REPO}/actions/workflows/{settings.GITHUB_PUBLISH_WORKFLOW}{path}",
        data=json.dumps(body).encode("utf-8") if body is not None else None,
        method=method,
        headers={
            "Accept": "application/vnd.github+json",
            "Authorization": f"Bearer {settings.GITHUB_PUBLISH_TOKEN}",
            "X-GitHub-Api-Version": "2022-11-28",
            "Content-Type": "application/json",
            "User-Agent": "portfolio-cms",
        },
    )
    try:
        with urlopen(request, timeout=TIMEOUT) as response:
            raw = response.read(65536)
            return response.status, (json.loads(raw) if raw else {})
    except HTTPError as exc:
        if exc.code in (401, 403):
            raise PublishError("GitHub rejected the publish token. Check GITHUB_PUBLISH_TOKEN and its permissions.") from exc
        if exc.code == 404:
            raise PublishError("GitHub could not find the publish workflow. Check the repository and workflow name.") from exc
        raise PublishError(f"GitHub returned an error ({exc.code}). Try again in a minute.") from exc
    except (URLError, TimeoutError, OSError, json.JSONDecodeError) as exc:
        raise PublishError("Could not reach GitHub. Try again in a minute.") from exc


def trigger() -> None:
    """Start a publish run. Raises PublishError with an owner-readable reason."""
    if not configured():
        raise PublishError("Publishing is not set up: add GITHUB_PUBLISH_TOKEN in the Render environment.")
    status, _ = _request("POST", "/dispatches", {"ref": settings.GITHUB_PUBLISH_REF,
                                                 "inputs": {"reason": "Published from the admin panel"}})
    if status != 204:
        raise PublishError(f"GitHub did not start the publish run (status {status}).")
    cache.delete(RUN_CACHE_KEY)


def latest_run() -> dict | None:
    """The most recent publish run, or None. Never raises: the dashboard must still load."""
    if not configured():
        return None
    cached = cache.get(RUN_CACHE_KEY)
    if cached is not None:
        return cached or None
    try:
        _, data = _request("GET", "/runs?per_page=1")
    except PublishError:
        return None
    result = _summarise(data)
    cache.set(RUN_CACHE_KEY, result or {}, 20)
    return result


def _summarise(data: dict) -> dict | None:
    runs = data.get("workflow_runs") or []
    if not runs:
        return None
    run = runs[0]
    state = run.get("conclusion") or run.get("status") or "unknown"
    return {
        "state": state,
        "label": {"success": "Published", "failure": "Failed", "cancelled": "Cancelled",
                  "in_progress": "Publishing…", "queued": "Queued", "requested": "Queued",
                  "waiting": "Waiting", "pending": "Queued"}.get(state, state.replace("_", " ").capitalize()),
        "ok": state == "success",
        "running": run.get("status") in ("queued", "in_progress", "requested", "waiting", "pending"),
        "started": run.get("run_started_at") or run.get("created_at"),
        "url": run.get("html_url", ""),
    }
