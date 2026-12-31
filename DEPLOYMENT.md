# Deployment

GitHub → Cloudflare Pages. No server, no database.

```
push to main ──► GitHub Actions (.github/workflows/publish-pages.yml)
                   1. run the tests
                   2. build the static site from this repository's content
                   3. deploy dist/ + functions/ to Cloudflare Pages
                   4. check the live home page answers 200
                 ──► https://mdnahiduzzamandipu.top
```

The build uses a throwaway SQLite database that the migrations fill from `portfolio/seed.py`. All content lives in the repository: `portfolio/seed.py` (projects, skills, education, experience), `portfolio/profile.py` (identity, links, sections), `templates/` and `static/` (CV, photos, screenshots). To change the site, edit those files and push to `main`; the live site updates in about 2–3 minutes. You can also run the workflow by hand: **Actions → Deploy to Cloudflare Pages → Run workflow**.

## One-time setup

GitHub repository → **Settings → Secrets and variables → Actions → Secrets → New repository secret**:

| Secret | Where to get it |
|---|---|
| `CLOUDFLARE_API_TOKEN` | Cloudflare → My Profile → API Tokens → Create Token → *Custom token* → permission **Account · Cloudflare Pages · Edit**, account = the one that owns the `mdnahiduzzaman-dipu` Pages project |
| `CLOUDFLARE_ACCOUNT_ID` | Cloudflare → Workers & Pages → Account ID (right-hand side) |

Cloudflare → Workers & Pages → **mdnahiduzzaman-dipu** → Settings → **Variables and Secrets** (for the contact form):

| Variable | Value |
|---|---|
| `RESEND_API_KEY` (secret, required) | API key from the Resend account registered to `mdnahiduzzamandipu@gmail.com`. Resend's default sender only delivers to that account's own address. |
| `CONTACT_TO` (optional) | defaults to `mdnahiduzzamandipu@gmail.com` |
| `CONTACT_FROM` (optional) | sender; defaults to `Portfolio Contact <onboarding@resend.dev>`. Set it only after verifying your own domain in Resend. |
| `TURNSTILE_SECRET_KEY` (optional) | spam protection; pair with `TURNSTILE_SITE_KEY` in `.env` |
| `CONTACT_RATE_LIMIT` (KV binding, in `wrangler.toml`) | per-IP limit (5 messages / 10 min) and duplicate blocking (same email + subject + message within 10 min) |

Set the key from a terminal (it prompts for the value, so it never lands in a file or shell history):

```powershell
npx wrangler pages secret put RESEND_API_KEY --project-name mdnahiduzzaman-dipu
```

How the contact form works (`functions/api/contact.js`):
- Each valid message is emailed to `CONTACT_TO` with the subject `New Portfolio Inquiry — <name>`, an HTML body and a plain-text copy. Both list every field, the submission time (Dhaka and UTC), page, country and browser. Reply-To is the visitor's address.
- Checked on the server, whatever the browser did: required fields, lengths, email format, opportunity type, same-origin request, body size. Control characters and line breaks are removed from one-line fields, so a field can't add email headers.
- Spam: a hidden honeypot field and a minimum fill time. Trapped posts get a normal-looking reply and nothing is sent.
- The visitor sees "sent" only after Resend accepts the email. If delivery fails, the form keeps their text and offers to open their own email app with it.
- Tests: `node --test tests/` (Resend mocked).

A failed test or a broken link stops the workflow before deploying, so the live site is never replaced by a broken build.

## Freelancing page and dashboard

`/freelancing/` is rendered by Django (`portfolio/freelance.py` holds the default services and projects). Its live parts run as Cloudflare Pages Functions and store everything in the `FREELANCE` Workers KV namespace (bound in `wrangler.toml`) — there is no database.

| Path | What it does |
|---|---|
| `functions/freelancing/index.js` | Fills in approved reviews, and your dashboard edits to projects/services, when the page is served. |
| `functions/api/freelance/inquiry.js` | "Start a project" form: validates, saves the inquiry, emails it to `CONTACT_TO` (subject `New Project Inquiry — <name>`, Reply-To = client). |
| `functions/api/freelance/review.js`, `verify.js` | Review form: saved as unverified, the reviewer gets a confirmation link, you approve it in the dashboard. One review per email; rate-limited; honeypot. |
| `functions/api/freelance/admin/[[path]].js` | Dashboard API. Sign-in is a one-time link emailed to `CONTACT_TO` (15 min); the session is an HttpOnly cookie (7 days). |
| `functions-lib/` | Shared validation, email layout, KV helpers and the HTML renderer. |

Dashboard: **/freelancing/admin/** → enter your email → open the link in Gmail. Tabs: Inquiries (status new/contacted/converted/closed, private notes), Reviews (approve, reject, hide, spam, delete, feature, confirm "Verified client"), Projects and Services (edit, add, reorder, hide, upload screenshots up to 2.5 MB). "Reset everything to the defaults" returns to `portfolio/freelance.py`.

Cards on the page show a short text only: a project's **Card description** (170 characters; the overview is clipped if it is empty) and a service's two-line description. A project with a case study path links to it; any other opens a details window built from its overview, features and "in development" list. The badge comes from the category (Completed, Ongoing, Personal project). The longer service lists sit under "See what each service includes". `functions-lib/render.js` and `templates/portfolio/partials/freelance_*.html` must stay in step.

The reviews section shows the average, the three newest reviews and, from the fourth on, a "Show All Reviews" box that scrolls. It is rendered on every page load from the approved, email-confirmed list, so a newly approved review appears on the next load (Workers KV can take up to a minute). Order is newest first; "Featured" adds a brass edge and does not change the order.

**Review confirmation emails need a verified domain.** With Resend's default sender (`onboarding@resend.dev`) mail only reaches your own address, so a reviewer's confirmation email can't be delivered. Until you verify a domain in Resend and set `CONTACT_FROM` (for example `Dipu <hello@yourdomain.com>`), use **Get confirmation link** in the dashboard and send it to the reviewer from Gmail. A review can only be published after its link is opened.

Tests: `node --test tests/` (Functions, with an in-memory KV) and `python manage.py test`.

Local run with KV: `npx wrangler pages dev dist --kv FREELANCE --kv CONTACT_RATE_LIMIT`.

## Local preview

```powershell
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
python manage.py test
python manage.py build_site --local      # then serve dist/ on http://localhost:8732
```

`python manage.py runserver` also works for local editing; the Django admin at `/admin/` is available locally only and is not part of the published site.

## Domains

`https://mdnahiduzzamandipu.top` is the one official address. `SITE_URL` (default in `tools/publish.py`) feeds canonical URLs, Open Graph, structured data, `robots.txt` and both sitemaps.

`functions-lib/domains.js`, called first by `functions/_middleware.js`, handles the others:

- `www.mdnahiduzzamandipu.top` always answers 301 to the same path on the official domain.
- `mdnahiduzzaman-dipu.pages.dev` follows `OLD_DOMAIN_MODE`: `"notice"` shows the "We've Moved" page, `"redirect"` answers 301 with path and query kept. Change the word, push and publish to switch.
- Preview addresses (`<hash>.mdnahiduzzaman-dipu.pages.dev`) are not touched.

DNS (Cloudflare → mdnahiduzzamandipu.top → DNS): two proxied `CNAME` records, `@` and `www`, both to `mdnahiduzzaman-dipu.pages.dev`. Do not delete the Pages project or rename it: the records point at it.
