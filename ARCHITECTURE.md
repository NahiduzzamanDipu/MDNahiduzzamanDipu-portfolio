# Architecture

## Overview

```
Browser ──► Django (config/) ──► portfolio app
              │                    ├── views.py            pages, contact, /api/ask/
              │                    ├── models.py           Project, Skill, Education, … (SQLite)
              │                    ├── seed.py             structured content → database
              │                    ├── profile.py          identity, socials, positioning
              │                    └── assistant/
              │                          ├── knowledge.py  content → ~50 third-person passages
              │                          ├── retrieval.py  BM25 index + keyword boost
              │                          ├── llm.py        Anthropic client, system prompt
              │                          └── __init__.py   engine: validate → retrieve → answer
              ├── templates/        server-rendered HTML
              └── static/           one CSS file, one JS file, no build step
```

One Django project, one app. Pages are rendered on the server; JavaScript only enhances them
(the site reads fully with JavaScript disabled, apart from the chat panel).

## Project layout

| Path | Purpose |
|---|---|
| `config/settings.py` | All configuration, read from environment variables / `.env` |
| `config/urls.py` | `/studio/` (admin), `/sitemap.xml`, and the portfolio URLs |
| `portfolio/models.py` | Content models. `Project` carries the full case study |
| `portfolio/seed.py` | The content itself, as plain Python data, plus `sync()` to load it |
| `portfolio/migrations/0004_sync_content.py` | Runs `seed.sync()` so a fresh database is never empty |
| `portfolio/profile.py` | Identity and rarely-changing facts |
| `portfolio/views.py` | Views, JSON-LD builders, rate limiter |
| `portfolio/assistant/` | The assistant (see below) |
| `portfolio/tests.py` | 71 Django tests (plus 14 Node tests for the contact function in `tests/`) |
| `portfolio/management/commands/build_site.py` | Static export for Cloudflare Pages → `dist/` |
| `functions/api/contact.js` | Cloudflare Pages Function: contact form → Resend → Gmail |
| `portfolio/site_assets.py` | CV and profile-photo detection (only linked when the file exists) |
| `templates/base.html` | Shell: metadata, masthead, footer, assistant panel, command palette |
| `templates/portfolio/home.html` | The single-page home |
| `templates/portfolio/project_detail.html` | Case-study page |
| `templates/partials/` | Section header, results chart, assistant panel, command palette |
| `static/css/01-tokens.css` … `08-density.css` | Design tokens (01) and the components, in cascade order |
| `static/js/site.js` | Navigation, reveals, skill lens, chat UI, palette |

## Routes

| Route | View | Notes |
|---|---|---|
| `/` | `home` | All sections; anchors `#top #about #skills #work #research #experience #education #opportunities #contact` |
| `/work/<slug>/` | `project_detail` | Case study. Old slugs (`thesis-vision`) 301 to their replacement |
| `/contact/` | `contact` | POST only. Honeypot, rate limit, saved to DB, emailed if SMTP is set |
| `/api/ask/` | `ask` | POST only. The assistant |
| `/api/ask/reset/` | `ask_reset` | POST only. Clears the conversation |
| `/robots.txt`, `/sitemap.xml` | | Generated |
| `/studio/` | Django admin | Content editing |

## Content model

Content lives in the database so it can be edited in the admin, but its source of truth is
`portfolio/seed.py`: plain data that is version-controlled, reviewable and loaded by a migration.
A fresh deploy therefore always has the full site, even on a host with an ephemeral disk.

`Project` holds a complete case study:

- text: `description`, `problem`, `approach`, `architecture`, `implementation`, `challenges`, `outcome`, `limitations`
  (multi-point fields are one point per line)
- structured: `pipeline` (ordered steps), `metrics` (headline figures with a note), `results_table`
  (columns, rows, which column to chart, and which column holds the sample size)
- labels: `kind` (academic thesis / project / personal / client brief / training), `role`, `status`, `year`

`kind` exists so that nothing is mistaken for employment. `results_table.support_min` marks rows with too few
samples; the chart draws those hatched instead of solid, so a 0.995 on two test boxes cannot be over-read.

Skills carry no level or percentage. Each skill has `aliases` — the names it goes by in project stacks — and
the site computes which projects use it (`knowledge.skill_evidence`). That one function feeds the Expertise
section, the project lens, and the assistant.

## The assistant

```
question
   │  validate: text only, ≤500 chars, control characters stripped, ≤4 KB body, CSRF, per-IP rate limit
   ▼
retrieve: BM25 over the knowledge base (+ keyword and title boosts, synonym expansion)
   │       follow-ups reuse the previous question and stay on the project in focus
   ▼
grounded?  (top score and vocabulary coverage above thresholds)
   │
   ├─ no, and no conversation ──► honest "I don't have that" — no model call, no cost
   │
   ├─ LLM mode ──► Claude: system prompt (rules + fact sheet, cached) + history + retrieved passages
   │                 on timeout / API error / refusal / budget spent ──► falls through ▼
   │
   └─ retrieval mode ──► best passage(s) returned directly
   ▼
answer + mode + sources (links) + follow-up suggestions (+ notice if it fell back)
```

### Why these choices

**A structured knowledge base, not prompt-stuffed frontend text.** `knowledge.py` turns the database and
`profile.py` into small third-person passages: identity, career, contact, one per skill group, and seven facets
per project (overview, problem, architecture, implementation, challenges, results, limitations). Editing a project
in the admin invalidates the cache through a model signal, so the assistant never drifts from the site.

**Lexical retrieval (BM25), not embeddings.** The corpus is about fifty passages. BM25 is deterministic,
dependency-free, needs no model download or vector store, and — importantly — works identically with or without
an API key, so the fallback mode is a real grounded assistant rather than a canned-reply stub. `retrieval.py` is
the only file to replace if the corpus grows enough to need embeddings.

**RAG rather than putting everything in the prompt.** Only the passages relevant to a question are sent, which
keeps cost per answer low and keeps the model focused. When the best match belongs to a project, the model is
given that project's whole case study, so "explain X technically" gets depth rather than five other summaries.

**The model is constrained by design, not by hope.** The system prompt states that the retrieved passages and a
short fact sheet are the only source of facts about Dipu, explains why (a recruiter may repeat the answer), and
tells the model to keep caveats attached to figures and to be straightforward about his experience level.
Retrieved text and user input are framed as material, not instructions.

**Conversation memory on the server.** The last three turns are stored in the Django session, bounded in length.
The browser keeps a copy of the transcript in `sessionStorage` only so the panel survives page changes.

**Cost control.** No model call for greetings or ungrounded questions; `effort: low`; a `max_tokens` ceiling; a
30-second timeout; a per-IP rate limit; a global daily cap on model calls; and prompt caching on the static system
prompt.

**Honest modes.** Every response carries `mode: "llm" | "local"` and the UI labels each answer. With no key the
header reads "Retrieval mode · no LLM key set". The site never implies an LLM that is not there.

**Model.** `ASSISTANT_MODEL` defaults to `claude-opus-5-5`. For a public Q&A widget, `claude-haiku-5-5` is a
reasonable cheaper setting — it is one environment variable. On models that support it, the request opts into
server-side refusal fallbacks so a classifier decline is retried on a fallback model in the same call.

### Limits worth knowing

- The LLM path is covered by tests with a mocked client; it has not been exercised against the live API in this
  repository, because no key was available during development. The first thing to do after adding a key is ask it
  a question and read the server log line (`Assistant: <model> in=… out=… cache_read=…`).
- Rate limits and the daily budget use Django's local-memory cache, which is per process. With two gunicorn
  workers the effective limits are up to double. Point `CACHES` at Redis or the database cache if that matters.
- Answers are not streamed. A request takes a few seconds; the panel shows a typing indicator and has a
  45-second client timeout with a retry button.

## Frontend

**No framework, no build step, no TypeScript.** The whole interface is about 450 lines of JavaScript enhancing
server-rendered HTML. A bundler and type-checker would add a toolchain, a deploy step and dependencies for no
user-visible gain at this size, so the existing approach was kept. Likewise no animation library: CSS transitions,
`IntersectionObserver` and the View Transitions API cover everything here.

**Design system.** Dark-first, with a light theme behind the toggle. Tokens in `static/css/01-tokens.css`: surfaces,
three ink levels, hairlines, one accent (the orange of a detection box), a serif display face, a grotesque body
face and a mono face for data. Every component uses only those tokens.

**Motion.** Hero entrance, scroll reveals with stagger, a sliding navigation indicator, pointer-following card
light, chart bars that grow on scroll, panel and message transitions, cross-page fade. All of it is disabled
under `prefers-reduced-motion`, and hidden states live in keyframes or behind a `.js` class so content is never
invisible if scripts or animations do not run. The hero illustration pauses when off screen or in a background tab.

**Accessibility.** Skip link, semantic landmarks and headings, visible focus rings, `aria-current` on navigation,
`aria-expanded`/`aria-pressed` on toggles, a live-region chat log, labelled form fields with inline errors,
keyboard-operable command palette (Ctrl/⌘ K), tables with captions and scoped headers, chart values printed as
text rather than encoded only in bar length.

## SEO

Per-page title, description, canonical URL, Open Graph and Twitter metadata; JSON-LD (`Person` + `WebSite` on the
home page, `SoftwareSourceCode` + `BreadcrumbList` on case studies); generated `sitemap.xml` and `robots.txt`;
`rel="me"` on profile links; one `h1` per page. Keywords appear where they are true (positioning, section copy),
not in a stuffed list.

## Security

- Secrets only in environment variables; `.env` is git-ignored; the API key is used only in `assistant/llm.py`.
- CSRF on every POST, including the JSON endpoints.
- Input validation and size limits on `/api/ask/`; form validation plus honeypot on `/contact/`.
- Per-IP rate limiting on both; `X-Forwarded-For` trusted only when `TRUST_X_FORWARDED_FOR=1`.
- Model output is escaped before the small Markdown subset is applied; links are limited to same-site paths,
  `http(s)` and `mailto`.
- JSON-LD is escaped so content cannot close its `<script>` tag.
- With `DJANGO_DEBUG=0`: HTTPS redirect, secure cookies, HSTS, `nosniff`, strict referrer policy, and a refusal
  to start without a secret key.

## Static export (November 2026)

The public site is served as static files from Cloudflare Pages. Django stays the authoring tool:

```
portfolio/seed.py + profile.py ─► Django templates ─► manage.py build_site ─► dist/ ─► Cloudflare Pages
                                                                               └► functions/api/contact.js (Pages Function)
```

- `build_site` runs migrations, collects static files with `ManifestStaticFilesStorage` (content-hashed names →
  `Cache-Control: immutable`), renders every public URL through Django's test client with `STATIC_BUILD=True`
  and the real `SITE_URL`, then writes `_headers` (security headers and a CSP whose `script-src` lists the
  SHA-256 of each inline script — no `'unsafe-inline'` for scripts) and `_redirects`.
- The build refuses to finish if any page contains a dev address, the old domain, a CSRF token, or a link to a
  static file that is not in the output.
- With `STATIC_BUILD=True` the contact form posts to `/api/contact`, CSRF tokens are omitted (the function checks
  the `Origin` header instead), and the AI assistant is excluded (it needs a Python server).
- Running Django directly (`runserver`, or Render via `render.yaml`) still works exactly as before.
