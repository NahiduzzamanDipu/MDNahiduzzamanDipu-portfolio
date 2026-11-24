# Portfolio audit — 19 November 2026

Audit of the existing project before the transformation. Nothing was deleted before this was written.

## What exists

| Area | Finding |
|---|---|
| Framework | Django 5.2, server-rendered templates, one app (`portfolio`), SQLite, WhiteNoise. Plain CSS (834 lines) and vanilla JS (474 lines), no build step, no `package.json`. |
| Content | Structured in `portfolio/seed.py` (projects, skills, education, timeline) and `portfolio/profile.py` (identity, socials). Loaded into the DB by migration; editable in the admin at `/studio/`. |
| Pages | Home (hero, pillars, about, expertise, projects, research, experience, education, AI-assistant band, contact), case study per project (`/work/<slug>/`), `/photos/` gallery, 404. |
| Features | Contact form (saved to DB, emailed if SMTP configured), AI assistant (Claude + BM25 retrieval fallback), command palette (Ctrl K), light/dark theme, scroll reveals, project "lens" on skills. |
| Tests | 53 tests, all passing. `manage.py check` clean. |
| Design | Dark-first, warm off-white type, one orange accent ("detection box"), Instrument Serif / Geist / Geist Mono. Distinctive and largely restrained; a few glow effects (drifting blurred orbs, pointer spotlight, assistant-band glow). |
| Images | `og.png` (old wording), `favicon.svg`. No project screenshots on the site, although all three featured repositories contain real ones. No profile photos. |
| CV | `static/files/md-nahiduzzaman-dipu-resume.pdf` — a 2 KB ReportLab placeholder, not a real CV. |
| Deployment | `render.yaml` + `build.sh` for Render. Everything assumes the domain `nahiduzzaman.info`, which you do not own. |

## Problems found

1. **Wrong domain everywhere.** `SITE_URL`, canonical URLs, `og:url`, sitemap, Render config and docs use `nahiduzzaman.info`.
2. **Positioning doesn't match your priorities.** The site leads with "Machine Learning Engineer · AI Engineer · Computer Vision". Your priority order is Junior Python → Junior Django → Junior ML Engineer.
3. **Internship details missing.** No title or dates; the site deliberately said so because none were supplied.
4. **Training title.** Shown as "Python Machine Learning"; you describe it as Machine Learning and Deep Learning training.
5. **Contact form** has only name / email / message — no subject, opportunity type or company; its honeypot field is *named* `company`, which clashes with the real Company field you want.
6. **Email delivery** depends on SMTP credentials that are not configured, so messages currently only reach the database.
7. **Download CV** downloads a placeholder PDF — bad for a recruiter.
8. **Photo strategy conflicts with your requirement.** `/photos/` displays photos publicly; you want photos *not* displayed.
9. **Hosting mismatch.** Cloudflare Pages (your preference) serves static files; this is a Django app. Render's free tier sleeps (30–60 s cold start), which hurts both recruiters and crawling.
10. **AI assistant** needs a running Python server and an API key, so it cannot work on a static host.
11. **Social image** `og.png` carries the old wording.
12. **Launch config** pinned port 8000, which was taken on this machine.
13. **Missing**: career-opportunities section, security headers for a static host, GA4 / Search Console / Bing verification hooks, `.gitignore` entries for build output.

## Accuracy check against your GitHub repositories

Read on 19 Nov 2026 via the GitHub API:

- **PothPradarshak** — README figures match the site exactly (2,782 verified images; P 0.645 · R 0.404 · mAP@50 0.419 · mAP@50-95 0.297; per-class table). Real UI screenshots and a per-class chart exist in `reports/figures/`.
- **CitizenCare** — React + Express + MongoDB + Socket.IO + Flask/YOLOv8, MIT licence, not deployed. Ten screenshots in `docs/screenshots/` (two show your face on a webcam and were excluded; two show a Maps error state and were excluded).
- **pos_system_odelltech** — Django POS to O'dell Tech Shopping's BRS; 281 tests; Python 3.9.2 / Django 4.0.3. 19 screenshots in `Screenshorts/Intern/`. The public repository shows commits from another account (`Rasel66`) as well as `DipuNahid822`, so the site describes your role without claiming sole authorship.
- `pos.odelltech.com` responds with a login redirect (company system) — shown as a staff-login link, never as a public demo.

## Decision: how to host for free on Cloudflare Pages

Keep Django as the authoring tool and add a **static export** (`python manage.py build_site`) that renders every page to plain HTML in `dist/`. Cloudflare Pages serves `dist/`; a small **Pages Function** (`functions/api/contact.js`) receives the contact form and sends it to your Gmail through **Resend** (free tier, API key stored as a Cloudflare secret). No framework migration; every template, the content model and the admin stay as they are. The AI assistant is switched off in the static build (kept in the code, re-enabled with one setting on a Python host).
