"""
GitHub contribution calendar, fetched at build time.

GitHub serves every public profile's calendar as HTML at
https://github.com/users/<name>/contributions — no token needed. `refresh()`
reads it and saves a compact copy to portfolio/data/contributions.json; the
site renders from that file, so a build without network access (or a GitHub
outage) still shows the last saved calendar with its date.
"""

from __future__ import annotations

import datetime as dt
import json
import re
from pathlib import Path
from urllib.error import URLError
from urllib.request import Request, urlopen

USERNAME = "NahiduzzamanDipu"
DATA_FILE = Path(__file__).with_name("data") / "contributions.json"
URL = "https://github.com/users/{}/contributions"

_DAY = re.compile(r'<td\b[^>]*\bdata-date="(\d{4}-\d{2}-\d{2})"[^>]*\bid="([^"]+)"[^>]*\bdata-level="(\d)"')
_TIP = re.compile(r'<tool-tip\b[^>]*\bfor="([^"]+)"[^>]*>\s*(No|[\d,]+) contributions?\b')
_TOTAL = re.compile(r'([\d,]+)\s+contributions?\s+in the last year')


def parse(html: str) -> dict:
    counts = {day_id: (0 if n == "No" else int(n.replace(",", ""))) for day_id, n in _TIP.findall(html)}
    days = sorted(({"date": date, "level": int(level), "count": counts.get(day_id, 0)}
                   for date, day_id, level in _DAY.findall(html)), key=lambda d: d["date"])
    if len(days) < 300:
        raise ValueError(f"expected about a year of days, found {len(days)}")
    total = _TOTAL.search(html)
    return {"username": USERNAME, "days": days,
            "total": int(total.group(1).replace(",", "")) if total else sum(d["count"] for d in days)}


def refresh(timeout: float = 15) -> tuple[bool, str]:
    """Fetch the calendar and save it. Returns (updated, message); never raises."""
    try:
        request = Request(URL.format(USERNAME), headers={"User-Agent": "portfolio-static-build"})
        with urlopen(request, timeout=timeout) as response:
            data = parse(response.read().decode("utf-8", "replace"))
    except (URLError, TimeoutError, OSError, ValueError) as exc:
        return False, f"kept the saved calendar ({exc.__class__.__name__}: {exc})"
    data["fetched"] = dt.date.today().isoformat()
    DATA_FILE.parent.mkdir(exist_ok=True)
    DATA_FILE.write_text(json.dumps(data, separators=(",", ":")) + "\n", encoding="utf-8")
    return True, f"{data['total']} contributions, {len(data['days'])} days"


def calendar() -> dict | None:
    """The saved calendar shaped for the template: weeks of 7 days, plus a summary."""
    try:
        data = json.loads(DATA_FILE.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return None
    days = data["days"]
    first = dt.date.fromisoformat(days[0]["date"])
    lead = (first.weekday() + 1) % 7  # GitHub weeks start on Sunday
    cells = [None] * lead + days
    weeks = [cells[i:i + 7] for i in range(0, len(cells), 7)]
    months, last = [], None
    for index, week in enumerate(weeks):
        day = next((d for d in week if d), None)
        if day:
            month = dt.date.fromisoformat(day["date"]).strftime("%b")
            if month != last:
                months.append({"column": index + 1, "label": month})
                last = month
    if len(months) > 1 and months[1]["column"] - months[0]["column"] < 3:
        months.pop(0)  # a partial first month: its label would overlap the next one
    active = [d for d in days if d["count"]]
    streak = best = 0
    for d in days:
        streak = streak + 1 if d["count"] else 0
        best = max(best, streak)
    busiest = max(days, key=lambda d: d["count"])
    return {
        "username": data["username"], "fetched": data.get("fetched", ""),
        "total": data["total"], "active_days": len(active), "longest_streak": best,
        "busiest": busiest if busiest["count"] else None,
        "weeks": weeks, "months": months, "week_count": len(weeks),
        "first": days[0]["date"], "last": days[-1]["date"],
    }
