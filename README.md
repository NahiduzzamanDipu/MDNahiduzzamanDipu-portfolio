# MD Nahiduzzaman Dipu — Developer Portfolio

Personal portfolio for **MD Nahiduzzaman Dipu**, a Computer Science graduate in Bangladesh seeking junior Python, Django and machine-learning roles. It presents his projects, experience, skills, education, profile photo and supplied resume.

## Architecture

- **Django 5.2** provides server-rendered pages, editable content models, owner-only CMS, project case studies, contact handling and SEO metadata.
- The existing public deployment is the static Cloudflare Pages export at `mdnahiduzzaman-dipu.pages.dev`. The Render Blueprint is configured to serve the complete Django site, including public and admin routes, directly from Render when deployed.
- `python manage.py build_site` creates a static fallback export. This source update does not deploy to a host.
- **PostgreSQL** is required for production CMS data. **Private Cloudflare R2** stores uploaded media. **Resend over HTTPS** is the recommended email provider for the contact form and owner OTP.
- No frontend framework or npm build is used.
- The public design uses a warm cream, olive and amber palette with a matching forest-green dark theme.

The hosted Pages site remains the static version. The Django CMS is implemented here but is not active on a production host. Render derives its canonical site URL from `RENDER_EXTERNAL_URL`; production still needs PostgreSQL, private media storage, and email configured before the CMS login can be initialized.

## Getting started locally

```powershell
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
copy .env.example .env
python manage.py migrate
python manage.py runserver
```

Open `http://127.0.0.1:8000/`. Admin login is `/admin/login`, the owner dashboard is `/admin/`, and the advanced Django editor is `/studio/`. Production admin login requires the configured owner email, email OTP and a changed password. Run `bootstrap_owner` only after configuring mail.

## Build and test

```powershell
python manage.py check
python manage.py makemigrations --check --dry-run
python manage.py test
node --test tests/
python manage.py build_site
```

The static output goes to `dist/`. The build includes the profile header thumbnail, photo favicon, resume, project pages, sitemaps, `robots.txt`, headers and redirects. Render serves the Django app directly instead of this static export.

## Content management

The single-owner CMS at `/admin/` uses `/admin/login`, email OTP, and a forced password change for the bootstrap password. It manages the profile, homepage sections and ordering, projects and screenshots, skills, experience, education, certificates, achievements, Markdown blog posts, contact messages, social/navigation links, SEO, image/PDF libraries, appearance, and maintenance mode. `/studio/` is the detailed Django editor. Draft content is private; owners can preview unpublished project and blog pages. Saves appear on the public site when Django serves requests. Historical revisions can be reviewed and restored with confirmation; uploaded files and inline child records need to be reattached separately when required.

Production visitor totals are intentionally not fabricated. A GA4 measurement ID enables collection, but showing visitor/unique visitor history inside the CMS requires an additional Google Analytics Reporting API service-account integration, which is not configured. Homepage sections can be reordered with pointer drag or keyboard controls, and the dashboard theme toggle remembers the owner's preference.

The first owner account is created with `python manage.py bootstrap_owner`. The command sends a single-use password by email. Sign in, pass the email OTP, choose a permanent password, then turn `CMS_BOOTSTRAP_ENABLED` back off. Do not create additional staff accounts.

See [PORTFOLIO_SETUP_GUIDE.md](PORTFOLIO_SETUP_GUIDE.md) for the CMS deployment prerequisites, admin routes, backup workflow, photo and resume management, email delivery, and Search Console steps.

## GitHub stars showcase

`/github/` reads the public stars on `NahiduzzamanDipu`'s GitHub profile and shows searchable, language-filterable repository cards. Opening a card loads its public repository details and GitHub-rendered README into a styled on-site reader. The list refreshes from GitHub and is cached in the visitor's browser for 15 minutes. No GitHub token or other secret is shipped to the browser. Starred repositories must be public; GitHub's unauthenticated API limits requests, so visitors may occasionally see a retry message. The CMS/static Pages build allows API calls to `api.github.com` and README images only from an explicit GitHub image host allowlist.

## User-provided media

- Resume: `static/files/MD-Nahiduzzaman-Dipu-CV.pdf`, available at `/resume.pdf`.
- Profile photo: `static/images/profile/md-nahiduzzaman-dipu.jpg`; the small header rendition is next to it.
- Photo favicon: `static/img/favicon.ico`, `static/img/favicon.png` and `static/img/apple-touch-icon.png`.
- Project screenshots: `static/img/projects/<slug>/` or real images uploaded through the Media library.

## Deployment status

The existing live site remains on Cloudflare Pages. `render.yaml` prepares Render to serve the complete Django site, including the public portfolio and CMS, but this source update does not create or deploy a Render service. See [DEPLOYMENT.md](DEPLOYMENT.md) for the Render prerequisites and deployment steps. Do not deploy until persistent PostgreSQL, private media storage and email delivery are configured.

## Project documentation

- [PORTFOLIO_SETUP_GUIDE.md](PORTFOLIO_SETUP_GUIDE.md) — operations, deployment and CMS setup
- [CMS_AUDIT_REPORT.md](CMS_AUDIT_REPORT.md) — original architecture audit and rollout constraints
- [ARCHITECTURE.md](ARCHITECTURE.md) — existing Django and static-export design
- [DEPLOYMENT.md](DEPLOYMENT.md) — full Django deployment on Render
- [.env.example](.env.example) — variable names only; never put secrets in the repository
