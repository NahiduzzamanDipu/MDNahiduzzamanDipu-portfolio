"""
Dipu AI — the portfolio assistant.

    question ─► validate ─► retrieve (BM25 over the knowledge base)
                               │
                 ┌─────────────┴──────────────┐
                 ▼                            ▼
        LLM mode (API key set)        Local mode (no key / API down / budget spent)
        Claude writes the answer      the best passages are returned directly
        from the retrieved passages
                 └─────────────┬──────────────┘
                               ▼
              answer + sources + follow-up suggestions + mode

Both modes use the same knowledge base and the same retriever, so the
assistant is grounded either way; the response always says which mode
produced it.
"""

from __future__ import annotations

import datetime
import logging
import re

from django.conf import settings
from django.core.cache import cache
from django.templatetags.static import static

from .. import profile
from . import knowledge, llm
from .knowledge import Chunk
from .retrieval import Hit, Index, tokenize

log = logging.getLogger(__name__)

MAX_QUESTION_CHARS = 500
HISTORY_MESSAGES = 6          # three question/answer turns of context
HISTORY_CHARS = 1500          # per stored message — bounds prompt size and session size
MIN_SCORE = 3.0
MIN_COVERAGE = 0.34
SESSION_KEY = "assistant"

SUGGESTIONS = [
    "Tell me about Nahiduzzaman Dipu",
    "Explain the PothPradarshak project",
    "What is his computer vision experience?",
    "Why consider him for an ML Engineer role?",
    "What technologies does he use?",
    "How can I contact him?",
]

_CONTROL = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]")
_GREETING = re.compile(r"^\s*(hi|hello|hey|salam|assalamu alaikum|yo|good (morning|afternoon|evening))[\s!.,]*$", re.I)
_THANKS = re.compile(r"^\s*(thanks|thank you|thx|great|cool|ok|okay|nice)[\s!.,]*$", re.I)
# Words that identify a project without using its name — leave ranking to the retriever for these.
_PROJECT_HINTS = frozenset(
    "thesis pos django safety crime police cctv sos meal storefront sportswear design marketing "
    "yolo yolov8 yolo11 react mongodb mysql fastapi flask bengali voice sale".split()
)
_TECHNICAL = re.compile(r"\b(technical|technically|architecture|in depth|in detail|under the hood)\b", re.I)
_FOLLOW_UP = re.compile(r"\b(it|its|it's|that|this|they|them|those|the project|the system|the model|same)\b", re.I)


def clean(message: object) -> str:
    """Normalise untrusted input: text only, no control characters, bounded length."""
    if not isinstance(message, str):
        return ""
    return _CONTROL.sub(" ", message).strip()[:MAX_QUESTION_CHARS]


# --------------------------------------------------------------------------- #
# Conversation state (kept server-side in the visitor's session)
# --------------------------------------------------------------------------- #

def _state(session) -> dict:
    if session is None:
        return {"history": [], "focus": ""}
    data = session.get(SESSION_KEY) or {}
    return {"history": list(data.get("history", [])), "focus": data.get("focus", "")}


def _save(session, state: dict, question: str, answer: str, focus: str) -> None:
    if session is None:
        return
    history = state["history"] + [
        {"role": "user", "content": question[:HISTORY_CHARS]},
        {"role": "assistant", "content": answer[:HISTORY_CHARS]},
    ]
    session[SESSION_KEY] = {"history": history[-HISTORY_MESSAGES:], "focus": focus or state["focus"]}


def reset(session) -> None:
    if session is not None:
        session.pop(SESSION_KEY, None)


# --------------------------------------------------------------------------- #
# Cost control
# --------------------------------------------------------------------------- #

def _within_budget() -> bool:
    """A global daily cap on model calls, so a traffic spike cannot run up a bill."""
    limit = getattr(settings, "ASSISTANT_DAILY_LIMIT", 0)
    if not limit:
        return True
    key = f"assistant:llm:{datetime.date.today():%Y%m%d}"
    cache.add(key, 0, 60 * 60 * 26)
    try:
        return cache.incr(key) <= limit
    except ValueError:
        return True


# --------------------------------------------------------------------------- #
# Local (retrieval-only) answers
# --------------------------------------------------------------------------- #

def _trim(text: str, limit: int) -> str:
    if len(text) <= limit:
        return text
    cut = text[:limit]
    end = max(cut.rfind(". "), cut.rfind("? "), cut.rfind("! "))
    return (cut[: end + 1] if end > limit * 0.5 else cut.rsplit(" ", 1)[0]) + " …"


def _passage(chunk: Chunk, limit: int) -> str:
    text = re.sub(r"^\[[^\]]+\]\s*", "", chunk.text)
    body = _trim(text, limit)
    return f"**{chunk.title}**\n{body}" if chunk.project else body


def _local_answer(hits: list[Hit]) -> str:
    top = hits[0]
    parts = [_passage(top.chunk, 620)]
    if len(hits) > 1:
        second = hits[1]
        related = second.chunk.project == top.chunk.project if top.chunk.project else second.chunk.topic == top.chunk.topic
        if related and second.score >= top.score * 0.8:
            parts.append(_passage(second.chunk, 380))
    return "\n\n".join(parts)


MAX_CONTEXT_CHUNKS = 8


def _context(hits: list[Hit], index: Index) -> list[Chunk]:
    """
    Passages handed to the model. When the best match is about a project, the model gets that
    project's whole case study (problem, architecture, results, limitations…) ahead of the other
    hits — a question like "explain X" deserves X in depth, not five other projects' summaries.
    """
    chunks = [h.chunk for h in hits]
    top = chunks[0] if chunks else None
    if top and top.project:
        siblings = [c for c in index.chunks if c.project == top.project and c.id != top.id]
        rest = [c for c in chunks[1:] if c.project != top.project]
        chunks = [top] + siblings + rest
    return chunks[:MAX_CONTEXT_CHUNKS]


def _unknown() -> str:
    return (
        "I don't have anything on that in Dipu's portfolio, and I won't guess. I can tell you about his projects, "
        f"skills, education and how to reach him — or you can email him directly at {profile.CONTACT['email']}."
    )


# --------------------------------------------------------------------------- #
# Response extras
# --------------------------------------------------------------------------- #

def _sources(hits: list[Hit], limit: int = 3) -> list[dict]:
    out, seen = [], set()
    for h in hits:
        if not h.chunk.url or h.chunk.title in seen:
            continue
        seen.add(h.chunk.title)
        out.append({"title": h.chunk.title, "url": h.chunk.url})
        if len(out) == limit:
            break
    return out


def _suggestions(hits: list[Hit], asked: str) -> list[str]:
    asked_l = asked.lower()
    pool: list[str] = []
    top = hits[0].chunk if hits else None
    if top and top.project:
        name = top.title.split(" — ")[0]
        facets = {
            "architecture": f"How does {name} work technically?",
            "results": f"What were the results of {name}?",
            "limitations": f"What are the limitations of {name}?",
            "challenges": f"What was hardest about building {name}?",
            "problem": f"What problem does {name} solve?",
        }
        pool += [q for facet, q in facets.items() if facet != top.facet]
    elif top and top.topic == "skills":
        pool += ["What is his experience with PyTorch and TensorFlow?", "Which projects use YOLO?",
                 "Explain the PothPradarshak project"]
    elif top and top.topic in ("career", "identity"):
        pool += ["What machine learning projects has he built?", "What is his education?",
                 "How can I contact him?"]
    elif top and top.topic == "contact":
        pool += ["Is he open to internships?", "What machine learning projects has he built?"]
    pool += SUGGESTIONS
    out = []
    for q in pool:
        if q.lower() != asked_l and q not in out:
            out.append(q)
    return out[:3]


def _actions(question: str) -> list[dict]:
    if re.search(r"\b(resume|résumé|cv)\b", question.lower()) and "computer vision" not in question.lower():
        from .. import site_assets
        from ..models import SiteSettings
        from django.conf import settings
        from django.urls import reverse
        current_settings = SiteSettings.objects.filter(pk=1).first()
        if current_settings and current_settings.resume_file and not settings.STATIC_BUILD:
            return [{"type": "download", "href": reverse("portfolio:resume_download"), "label": "Download CV"}]
        if site_assets.cv_available():
            return [{"type": "download", "href": static(profile.SITE["resume"]), "label": "Download CV"}]
        return [{"type": "link", "href": f"mailto:{profile.CONTACT['email']}?subject=CV%20request",
                 "label": "Request CV by email"}]
    return []


def status() -> dict:
    """What the UI should say about how answers are produced."""
    live = llm.available()
    return {"live": live, "label": "Claude · grounded in this portfolio" if live else "Retrieval mode · no LLM key set"}


# --------------------------------------------------------------------------- #
# Entry point
# --------------------------------------------------------------------------- #

def answer(message: str, session=None) -> dict:
    question = clean(message)
    state = _state(session)
    base = {"mode": "local", "sources": [], "actions": [], "suggestions": SUGGESTIONS[:3], "notice": ""}

    if not question:
        return {**base, "answer": "Ask me anything about Dipu's projects, skills or background."}

    if _GREETING.match(question):
        return {**base, "answer": (
            f"Hi! I'm the assistant for {profile.IDENTITY['name']}'s portfolio. I can explain his machine-learning "
            "and computer-vision projects, his skills and background, or how to get in touch. What would you like to know?"
        )}
    if _THANKS.match(question) and state["history"]:
        return {**base, "answer": "You're welcome. Anything else you'd like to know about his work?"}

    index = Index(knowledge.get_chunks())

    # Pronoun-led questions ("what are its limitations?") lean on the previous question for retrieval.
    query = question
    previous = next((m["content"] for m in reversed(state["history"]) if m["role"] == "user"), "")
    # (Only those: "What is his education?" is short but complete, and must not inherit the last topic.)
    if previous and (not tokenize(question) or _FOLLOW_UP.search(question)):
        query = f"{question} {previous}"

    # "Tell me about Dipu" is all stop-words once his name is removed — it means "who is he".
    if not tokenize(query):
        query += " who about background introduction"

    hits = index.search(query, k=6, focus_project=state["focus"])

    # A question about "the results" or "the limitations" that names no project, with no project in
    # focus, would otherwise be decided by chunk length. Default to the flagship (first) project.
    if hits and hits[0].chunk.project and not state["focus"]:
        asked = set(tokenize(query))
        top = hits[0].chunk
        named = asked & set(tokenize(f"{top.title.split(' — ')[0]} {top.project.replace('-', ' ')}"))
        flagship = next((c.project for c in index.chunks if c.project), "")
        if not named and flagship and not any(
            asked & set(tokenize(c.title.split(" — ")[0] + " " + c.project.replace("-", " ")))
            for c in index.chunks if c.project
        ) and not asked & _PROJECT_HINTS:
            hits = index.search(query, k=6, focus_project=flagship)
            hits.sort(key=lambda h: (h.chunk.project == flagship, h.score), reverse=True)

    # "Explain one of his projects technically" names no project: lead with the flagship's architecture.
    if hits and not hits[0].chunk.project and _TECHNICAL.search(question):
        flagship = next((c for c in index.chunks if c.facet == "architecture"), None)
        if flagship:
            hits = [Hit(flagship, hits[0].score + 1, 1)] + [h for h in hits if h.chunk.id != flagship.id][:5]

    known = bool(hits) and hits[0].score >= MIN_SCORE and index.coverage(query) >= MIN_COVERAGE
    actions = _actions(question)
    focus = hits[0].chunk.project if known else ""

    text, mode, notice, model = "", "local", "", ""
    # Only spend a model call when there is something to ground it in (or a conversation to continue).
    if llm.available() and (known or state["history"]):
        if _within_budget():
            try:
                result = llm.generate(question, state["history"], _context(hits, index), knowledge.core_facts())
                text, mode, model = result.text, "llm", result.model
                if result.truncated:
                    text += "\n\n_(Answer shortened — ask a follow-up for more.)_"
            except llm.LLMUnavailable as exc:
                log.info("Assistant falling back to local mode: %s", exc)
                notice = "The language model is unavailable right now, so this answer comes straight from the portfolio's knowledge base."
        else:
            notice = "Today's language-model budget is used up, so this answer comes straight from the portfolio's knowledge base."

    if not text:
        if known:
            text = _local_answer(hits)
        elif actions:
            text = "Here is his résumé — it has the full picture on one page."
        else:
            text = _unknown()
            actions.append({"type": "navigate", "section": "contact", "label": "Go to contact"})

    _save(session, state, question, text, focus)
    return {
        "answer": text,
        "mode": mode,
        "model": model,
        "notice": notice,
        "sources": _sources(hits) if known else [],
        "actions": actions,
        "suggestions": _suggestions(hits if known else [], question),
    }
