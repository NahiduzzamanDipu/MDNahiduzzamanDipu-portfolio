"""
The assistant's knowledge base.

Every fact the assistant can state comes from here, and everything here is
built from two structured sources: the database (projects, skills, education,
certifications, timeline — see portfolio/seed.py) and portfolio/profile.py.
Nothing is hard-coded in the frontend and nothing is invented at answer time.

The content is split into small, self-contained chunks so the retriever can
hand the language model only what a question needs.
"""

from __future__ import annotations

import re
from dataclasses import dataclass, field

from django.conf import settings
from django.core.cache import cache
from django.urls import reverse

from .. import profile, seed
from ..models import Certification, Education, JourneyEntry, Project, SkillGroup

CACHE_KEY = "assistant:kb:v1"
CACHE_SECONDS = 300


@dataclass
class Chunk:
    id: str
    topic: str                     # identity | career | contact | skills | project | education | learning | meta
    title: str
    text: str                      # third person, self-contained
    keywords: list[str] = field(default_factory=list)
    url: str = ""                  # where a visitor can read more
    project: str = ""              # project slug, when the chunk belongs to one
    facet: str = ""                # overview | problem | architecture | implementation | challenges | results | limitations


# --------------------------------------------------------------------------- #
# First person → third person. Site copy is written by Dipu; the assistant
# speaks about him.
# --------------------------------------------------------------------------- #

_SWAPS = [
    (r"\bI'm\b", "he's"), (r"\bI've\b", "he has"), (r"\bI'd\b", "he would"), (r"\bI'll\b", "he will"),
    (r"\bmyself\b", "himself"), (r"\bI\b", "he"), (r"\bmy\b", "his"), (r"\bMy\b", "His"),
    (r"\bme\b", "him"), (r"\bmine\b", "his"),
]


def third_person(text: str) -> str:
    for pattern, repl in _SWAPS:
        text = re.sub(pattern, repl, text)
    # Capitalise "he"/"his" where they now start a sentence.
    return re.sub(r"(^|[.!?:]\s+|\n)(he|his)\b", lambda m: m.group(1) + m.group(2).capitalize(), text)


def _join(lines: list[str]) -> str:
    return " ".join(ln if ln.endswith((".", "!", "?")) else ln + "." for ln in lines)


def skill_evidence(skill, projects) -> list:
    """Projects whose stack actually names this skill (or one of its aliases)."""
    names = {skill.name.lower()} | {a.strip().lower() for a in skill.aliases.split(",") if a.strip()}
    return [p for p in projects if names & {s.lower() for s in p.stack_list}]


# --------------------------------------------------------------------------- #
# Builders
# --------------------------------------------------------------------------- #

def _profile_chunks() -> list[Chunk]:
    ident, contact = profile.IDENTITY, profile.CONTACT
    home = reverse("portfolio:home")
    primary = [s for s in profile.SOCIALS if s.get("primary")]
    return [
        Chunk("identity", "identity", "Who Dipu is", ident["ai_narrative"],
              ["who", "about", "introduce", "introduction", "background", "bio", "biography", "summary", "student",
               "nahiduzzaman", "dipu", "himself", "overview", "profile"], f"{home}#about"),
        Chunk("roles", "identity", "Professional positioning",
              f"He positions himself as: {', '.join(ident['roles'])}. {ident['availability']['label']}.",
              ["role", "roles", "title", "position", "positioning", "engineer", "developer"], f"{home}#about"),
        Chunk("availability", "career", "Availability", third_person(ident["availability"]["detail"]),
              ["hire", "hiring", "available", "availability", "job", "internship", "intern", "remote", "open",
               "opportunity", "opportunities", "relocate", "start", "vacancy"], f"{home}#contact"),
        Chunk("career-interests", "career", "Career interests", ident["interests_career"],
              ["career", "interest", "interests", "goal", "goals", "looking", "want", "future", "plan", "plans",
               "aspiration", "ambition"], f"{home}#contact"),
        Chunk("hiring-case", "career", "Why consider him for an ML Engineer role", _join(profile.HIRING_CASE),
              ["why", "consider", "hire", "hiring", "strength", "strengths", "fit", "candidate", "recruit",
               "recruiter", "should", "good", "suitable", "qualified", "weakness", "weaknesses", "experience level"],
              f"{home}#work"),
        Chunk("experience-level", "career", "Professional experience",
              "He has not held a full-time industry job. His professional experience is one internship: Python/"
              "Django Developer Intern at O'dell Tech Ltd. from 16 August to 19 September 2026, where he worked on "
              "the company's point-of-sale system in Python and Django, built to a written business requirement "
              "specification and covered by 281 automated tests. Beyond that, his experience is an undergraduate "
              "thesis in computer vision (PothPradarshak), Machine Learning and Deep Learning training at Creative "
              "IT Institute, and projects. The site labels each project as an academic thesis, an internship project or a "
              "personal project so nothing is mistaken for full-time employment.",
              ["experience", "professional", "employment", "employed", "job", "jobs", "work history", "worked",
               "company", "companies", "internship", "intern", "years", "industry", "employer"],
              f"{home}#experience"),
        Chunk("contact", "contact", "How to reach him",
              f"The fastest way to reach him is email: {contact['email']}. He is based in {contact['location']} "
              f"({contact['timezone']}). There is also a contact form at the bottom of the home page."
              + (f" His phone number is {contact['phone']}." if contact.get("show_phone") else ""),
              ["contact", "email", "mail", "reach", "phone", "call", "message", "touch", "location", "where",
               "based", "live", "lives", "city", "country", "timezone", "address"], f"{home}#contact"),
        Chunk("profiles", "contact", "Online profiles",
              "His technical profiles: " + "; ".join(f"{s['label']} — {s['href']}" for s in primary) + ". "
              f"His portfolio is {settings.SITE_URL}.",
              ["github", "linkedin", "kaggle", "social", "profile", "profiles", "online", "repositories", "repos",
               "repository", "code", "portfolio", "website", "links"], f"{home}#contact"),
        Chunk("languages", "identity", "Spoken languages",
              "He speaks " + ", ".join(f"{l['name']} ({l['level'].lower()})" for l in profile.LANGUAGES) + ".",
              ["language", "languages", "speak", "speaks", "bengali", "bangla", "english", "hindi", "urdu", "german"],
              f"{home}#about"),
        Chunk("interests", "identity", "Outside work",
              third_person("Outside work: " + " ".join(f"{i['label']} — {i['body']}" for i in profile.INTERESTS)),
              ["hobby", "hobbies", "photography", "travel", "travelling", "free", "outside", "personal", "fun"],
              f"{home}#about"),
        Chunk("learning", "learning", "What he is learning now",
              "What he is working on and learning right now: "
              + " ".join(f"{l['title']} ({l['tag'].lower()}) — {l['body']}" for l in profile.LEARNING),
              ["learning", "learn", "studying", "currently", "now", "improving", "next", "research", "course"],
              f"{home}#research"),
        Chunk("assistant", "meta", "About this assistant",
              "This assistant answers questions about MD Nahiduzzaman Dipu using a structured knowledge base built "
              "from his portfolio's own content: projects, skills, education and profile. It retrieves the relevant "
              "passages for each question and, when a language-model API key is configured on the server, uses "
              "Claude to write the answer from those passages only. Without a key it answers directly from the "
              "retrieved passages. It is not Dipu and does not speak for him beyond what is published here.",
              ["assistant", "chatbot", "bot", "ai", "you", "yourself", "how do you work", "model", "llm", "rag"],
              ""),
    ]


def _skill_chunks(projects: list) -> list[Chunk]:
    home = reverse("portfolio:home")
    chunks, everything = [], []
    for group in SkillGroup.objects.prefetch_related("skills"):
        parts = []
        for skill in group.skills.all():
            used = skill_evidence(skill, projects)
            if used:
                parts.append(f"{skill.name} (used in {', '.join(p.name for p in used)})")
            elif skill.name in seed.SKILL_SOURCES:
                parts.append(f"{skill.name} (from {seed.SKILL_SOURCES[skill.name]}; no public project yet)")
            else:
                parts.append(skill.name)
            everything.append(skill.name)
        kw = ["skill", "skills", "stack", "tech", "technology", "technologies", "tools", "know", "knows", "use",
              "uses", "experience", "expertise", group.slug, group.label.lower()]
        for skill in group.skills.all():
            kw.append(skill.name.lower())
            kw += [a.strip().lower() for a in skill.aliases.split(",") if a.strip()]
        chunks.append(Chunk(f"skills-{group.slug}", "skills", f"{group.label} skills",
                            f"{group.label}: {'; '.join(parts)}.", kw, f"{home}#skills"))
    chunks.append(Chunk(
        "skills-all", "skills", "Technical skills overview",
        "His technical skills, by area — "
        + " ".join(f"{g.label}: {', '.join(s.name for s in g.skills.all())}." for g in SkillGroup.objects.prefetch_related("skills"))
        + " The site does not assign skill percentages; each skill is linked to the projects that use it.",
        ["skills", "skill", "stack", "technologies", "technology", "tech", "tools", "expertise", "technical",
         "programming", "languages", "frameworks", "overall", "all"], f"{home}#skills"))
    return chunks


def _project_chunks(projects: list) -> list[Chunk]:
    home = reverse("portfolio:home")
    chunks = []
    listing = " ".join(
        f"{p.name} ({p.get_kind_display().lower()}, {p.year}) — {p.tagline}." for p in projects)
    chunks.append(Chunk(
        "projects-all", "project", "Everything he has built",
        "His projects: " + listing,
        ["projects", "project", "built", "build", "portfolio", "work", "made", "developed", "everything", "all",
         "list", "machine", "learning", "ai", "ml", "systems"], f"{home}#work"))

    ml = [p for p in projects if p.category == "ai-ml"]
    if ml:
        chunks.append(Chunk(
            "projects-ml", "project", "Machine learning and computer vision projects",
            "His machine-learning and computer-vision work: " + " ".join(
                f"{p.name} — {third_person(p.description)}" for p in ml),
            ["machine", "learning", "ml", "ai", "deep", "computer", "vision", "cv", "detection", "yolo", "models",
             "model", "projects", "neural", "artificial", "intelligence"], f"{home}#work"))

    for p in projects:
        url = p.get_absolute_url()
        base_kw = re.findall(r"[a-z0-9]+", f"{p.name} {p.title} {p.slug}".lower()) + [s.lower() for s in p.stack_list]
        if p.is_research:
            base_kw += ["thesis", "research", "visually", "impaired", "blind", "navigation", "assistive", "bengali",
                        "bangla", "voice", "poth", "pradarshak", "detection", "vision"]
        links = "; ".join(f"{l.label}: {l.url}" for l in p.links.all())

        def add(facet: str, title: str, body: str, extra: list[str]) -> None:
            if not body.strip():
                return
            chunks.append(Chunk(f"{p.slug}-{facet}", "project", f"{p.name} — {title}",
                                third_person(f"[{p.name} — {title}] {body}"), base_kw + extra,
                                f"{url}#{facet}", p.slug, facet))

        overview = (
            f"{p.title}. {p.get_kind_display()}, {p.year or 'undated'}, status: {p.get_status_display().lower()}. "
            f"{p.description} Built with {', '.join(p.stack_list)}."
            + (f" His role: {p.role}." if p.role else "")
            + (f" Links — {links}." if links else " No public link.")
        )
        add("overview", "overview", overview,
            ["what", "explain", "describe", "about", "overview", "summary", "tell", "link", "github", "repo",
             "repository", "demo", "code", "status", "technologies", "stack"])
        add("problem", "problem and approach", " ".join(x for x in (p.problem, p.approach) if x),
            ["problem", "problems", "solve", "solves", "why", "purpose", "goal", "approach", "motivation", "need"])
        pipeline = " → ".join(f"{s['title']} ({s['detail']})" for s in (p.pipeline or []))
        add("architecture", "architecture",
            " ".join(p.architecture_lines) + (f" Pipeline: {pipeline}." if pipeline else ""),
            ["architecture", "design", "pipeline", "technical", "technically", "how", "works", "work", "structure",
             "components", "system", "flow", "diagram", "modules"])
        add("implementation", "implementation details", _join(p.implementation_lines),
            ["implementation", "implement", "implemented", "details", "technical", "technically", "how", "training",
             "trained", "dataset", "data", "labels", "epochs", "code", "security", "testing", "tests"])
        add("challenges", "challenges", _join(p.challenge_lines),
            ["challenge", "challenges", "difficult", "difficulty", "hard", "hardest", "problem", "obstacle",
             "learned", "lessons", "struggle"])
        metrics = "; ".join(f"{m['label']} {m['value']} ({m['note']})" if m.get("note") else f"{m['label']} {m['value']}"
                            for m in (p.metrics or []))
        table = p.results_table or {}
        table_text = ""
        if table.get("rows"):
            cols = table["columns"]
            table_text = " " + table.get("caption", "") + " " + " ".join(
                "[" + ", ".join(f"{c} {v}" for c, v in zip(cols, row)) + "]" for row in table["rows"])
            if table.get("footnote"):
                table_text += " " + table["footnote"]
        add("results", "results",
            (p.outcome + (f" Headline figures: {metrics}." if metrics else "") + table_text).strip(),
            ["result", "results", "metric", "metrics", "accuracy", "accurate", "map", "precision", "recall",
             "performance", "fps", "evaluation", "evaluate", "numbers", "score", "outcome", "good", "well",
             "tests", "status"])
        add("limitations", "limitations", _join(p.limitation_lines),
            ["limitation", "limitations", "limit", "weakness", "weaknesses", "fail", "fails", "failure", "wrong",
             "improve", "improvement", "future", "next", "missing", "cannot", "drawback", "drawbacks"])
    return chunks


def _credential_chunks() -> list[Chunk]:
    home = reverse("portfolio:home")
    chunks = []
    edu = list(Education.objects.all())
    if edu:
        chunks.append(Chunk(
            "education", "education", "Education",
            "His education: " + " ".join(
                f"{e.credential} at {e.institution} ({e.start}–{e.end}). {e.summary}" for e in edu),
            ["education", "study", "studies", "studied", "studying", "university", "degree", "college", "school",
             "cse", "bsc", "academic", "graduate", "graduation", "green", "student"], f"{home}#education"))
    certs = list(Certification.objects.all())
    if certs:
        chunks.append(Chunk(
            "certifications", "education", "Courses and certifications",
            "His training: " + " ".join(
                f"{c.title} at {c.provider} ({c.start}{'–' + c.end if c.end != c.start else ''}"
                f"{', ongoing' if c.ongoing else ''}). {c.summary}" for c in certs),
            ["certificate", "certificates", "certification", "certifications", "course", "courses", "training",
             "creative", "institute", "dream"], f"{home}#education"))
    journey = list(JourneyEntry.objects.all())
    if journey:
        chunks.append(Chunk(
            "journey", "career", "His path so far",
            third_person("His path so far: " + " ".join(f"{j.period} ({j.tag}): {j.title} — {j.body}" for j in journey)),
            ["journey", "story", "history", "timeline", "path", "trajectory", "started", "began", "background"],
            f"{home}#experience"))
    return chunks


def build_chunks() -> list[Chunk]:
    projects = list(Project.objects.filter(published=True, placeholder=False).prefetch_related("links"))
    return _profile_chunks() + _skill_chunks(projects) + _project_chunks(projects) + _credential_chunks()


def get_chunks() -> list[Chunk]:
    chunks = cache.get(CACHE_KEY)
    if chunks is None:
        chunks = build_chunks()
        cache.set(CACHE_KEY, chunks, CACHE_SECONDS)
    return chunks


def invalidate(**_kwargs) -> None:
    cache.delete(CACHE_KEY)


def core_facts() -> str:
    """A short, always-included fact sheet so the model never lacks the basics."""
    ident, contact = profile.IDENTITY, profile.CONTACT
    projects = Project.objects.filter(published=True, placeholder=False)
    lines = [
        f"Name: {ident['name']} (goes by {ident['short_name']}).",
        f"Positioning: {', '.join(ident['roles'])}.",
        f"Location: {contact['location']} ({contact['timezone']}).",
        f"Email: {contact['email']}.",
        "Profiles: " + ", ".join(f"{s['label']} {s['href']}" for s in profile.SOCIALS if s.get("primary")) + ".",
        f"Status: {ident['availability']['label']}.",
        "Projects: " + "; ".join(f"{p.name} ({p.get_kind_display().lower()}) — site page {p.get_absolute_url()}"
                                 for p in projects) + ".",
    ]
    return "\n".join(lines)
