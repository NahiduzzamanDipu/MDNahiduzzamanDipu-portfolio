# MD Nahiduzzaman Dipu — Developer Portfolio

Personal portfolio for **MD Nahiduzzaman Dipu**, a Computer Science graduate in Bangladesh seeking junior Python, Django and machine-learning roles. It presents his projects, experience, skills, education, profile photo and supplied resume.

## Architecture

- **Django 5.2** provides server-rendered pages, editable content models, owner-only CMS, project case studies, contact handling and SEO metadata.
- **Cloudflare Pages** serves the existing `mdnahiduzzaman-dipu.pages.dev` website and static assets. `python manage.py build_site` makes the safe static fallback.
- An optional Pages middleware proxies dynamic routes to Django when the Pages environment variable `CMS_ORIGIN` is configured. It passes through static assets and leaves the current static deployment working while that variable is absent.
- **PostgreSQL** is required for production CMS data. **Private Cloudflare R2** stores uploaded media. **Resend over HTTPS** is the recommended email provider for the contact form and owner OTP.
- No frontend framework or npm build is used.

The hosted Pages site is currently the static version until a Django origin, PostgreSQL, R2 credentials and email provider are configured and tested. Admin routes are available on the Django origin and through Pages only after the proxy is enabled.

## Getting started locally

```powershell
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
copy .env.example .env
python manage.py migrate
python manage.py runserver
```

Open `http://127.0.0.1:8000/`. The database-backed owner console is `/admin-panel/`; the advanced Django editor is `/studio/`. Production admin login requires the configured owner email, email OTP and a changed password. Run `bootstrap_owner` only after configuring mail.

## Build and test

```powershell
python manage.py check
python manage.py makemigrations --check --dry-run
python manage.py test
node --test tests/
python manage.py build_site
```

The static output goes to `dist/`. The build includes the profile header thumbnail, photo favicon, resume, project pages, sitemaps, `robots.txt`, headers and redirects.

## Content management

Once the Django origin is configured and proxied, open `/admin/` (short route) or `/admin-panel/` for the owner dashboard. Both use the existing single-owner sign-in, email OTP, and password-change flow. The CMS manages the profile, homepage sections and order, projects and screenshots, skills, experience, education, certificates, achievements, Markdown blog posts, contact messages, social/navigation links, SEO, image/PDF libraries, appearance, and maintenance mode. `/studio/` is the detailed Django editor. Draft content is private; owners can preview unpublished project and blog pages. Saves write to the database and appear immediately on the dynamic Django origin. The static Pages export still requires a fresh build and deploy after content changes.

Production visitor totals are intentionally not fabricated. A GA4 measurement ID enables collection, but showing visitor/unique visitor history inside the CMS requires an additional Google Analytics Reporting API service-account integration, which is not configured. Content revisions and audit entries are read-only; no one-click restore UI is provided.

The first owner account is created with `python manage.py bootstrap_owner`. The command sends a single-use password by email. Sign in, pass the email OTP, choose a permanent password, then turn `CMS_BOOTSTRAP_ENABLED` back off. Do not create additional staff accounts.

See [PORTFOLIO_SETUP_GUIDE.md](PORTFOLIO_SETUP_GUIDE.md) for the CMS deployment prerequisites, admin routes, backup workflow, photo and resume management, email delivery, and Search Console steps.

## GitHub stars showcase

`/github/` reads the public stars on `NahiduzzamanDipu`'s GitHub profile and shows searchable, language-filterable repository cards. Opening a card loads its public repository details and GitHub-rendered README into a styled on-site reader. The list refreshes from GitHub and is cached in the visitor's browser for 15 minutes. No GitHub token or other secret is shipped to the browser. Starred repositories must be public; GitHub's unauthenticated API limits requests, so visitors may occasionally see a retry message. The CMS/static Pages build allows API calls to `api.github.com` and README images only from an explicit GitHub image host allowlist.

## User-provided media

- Resume: `static/files/MD-Nahiduzzaman-Dipu-CV.pdf`, available at `/resume.pdf`.
- Profile photo: `static/images/profile/md-nahiduzzaman-dipu.jpg`; the small header rendition is next to it.
- Photo favicon: `static/img/favicon.ico`, `static/img/favicon.png` and `static/img/apple-touch-icon.png`.
- Project screenshots: `static/img/projects/<slug>/` or real images uploaded through the Media library.

## Deploy

```powershell
python manage.py build_site
npx wrangler pages deploy dist --project-name mdnahiduzzaman-dipu --branch main
```

This publishes the static site and keeps the `pages.dev` URL. To activate the dynamic CMS, first configure an HTTPS Django service, persistent PostgreSQL, private R2 storage and Resend. Then set the documented backend environment variables, migrate and bootstrap the owner, verify OTP and email delivery, and finally set the Pages `CMS_ORIGIN` variable. The middleware falls back to the static Pages build when `CMS_ORIGIN` is blank.

## Project documentation

- [PORTFOLIO_SETUP_GUIDE.md](PORTFOLIO_SETUP_GUIDE.md) — operations, deployment and CMS setup
- [CMS_AUDIT_REPORT.md](CMS_AUDIT_REPORT.md) — original architecture audit and rollout constraints
- [ARCHITECTURE.md](ARCHITECTURE.md) — existing Django and static-export design
- [DEPLOYMENT.md](DEPLOYMENT.md) — Pages deployment quick reference
- [.env.example](.env.example) — variable names only; never put secrets in the repository

