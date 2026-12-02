# Deployment

GitHub → Cloudflare Pages. No server, no database.

```
push to main ──► GitHub Actions (.github/workflows/publish-pages.yml)
                   1. run the tests
                   2. build the static site from this repository's content
                   3. deploy dist/ + functions/ to Cloudflare Pages
                   4. check the live home page answers 200
                 ──► https://mdnahiduzzaman-dipu.pages.dev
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
| `TURNSTILE_SECRET_KEY` (optional) | spam protection; pair with `TURNSTILE_SITE_KEY` in `.env` |

A failed test or a broken link stops the workflow before deploying, so the live site is never replaced by a broken build.

## Local preview

```powershell
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
python manage.py test
python manage.py build_site --local      # then serve dist/ on http://localhost:8732
```

`python manage.py runserver` also works for local editing; the Django admin at `/admin/` is available locally only and is not part of the published site.
