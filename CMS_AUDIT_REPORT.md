# Portfolio CMS: Phase 1 Audit

**Audited:** 24 November 2026  
**Current public site:** <https://mdnahiduzzaman-dipu.pages.dev/>

## Existing architecture

- Django 5.2 supplies the templates, URL routing, SEO JSON-LD, content models, and a Django admin currently mounted at `/studio/`.
- The public deployment is not running Django. `manage.py build_site` renders pages into `dist/`; Cloudflare Pages serves that static export and a Pages Function handles `/api/contact`.
- CSS and JavaScript are hand-written. Keeping them avoids a frontend rewrite.
- The database is SQLite in local development. `render.yaml` is only a sample Django host configuration; it has no PostgreSQL service or durable media configuration.
- Projects, skill groups, education, certifications, timeline entries, and contact messages already have database models. Identity, biography, socials, career cards, section/navigation structure, and internship details still come from Python configuration. Project galleries are JSON references to files in the source tree.
- `/studio/` is the built-in Django admin, but the static Pages deployment cannot serve it. There is no owner bootstrap, email OTP, CMS dashboard, PostgreSQL connection, or persistent image storage in the current production deployment.
- The Cloudflare Pages project and its public URL are in use. The repository directory does not contain a Git working tree, so deployments currently use Wrangler directly.

## Recommended production shape

1. Keep Cloudflare Pages and the existing `pages.dev` address as the public edge and static-asset host.
2. Run the existing Django application as the dynamic origin, retaining its templates and URLs. A Pages Function proxy can forward page, admin, contact, and media requests to that origin while continuing to serve fingerprinted static assets from Pages. Leave the proxy disabled until the backend is configured so the current portfolio stays live during setup.
3. Move the source-of-truth database to PostgreSQL using `DATABASE_URL`; keep SQLite for local development only.
4. Store uploaded media in a private Cloudflare R2 bucket through its S3-compatible API. Application views will expose only published media, so private files do not become public through predictable object URLs.
5. Add database-backed editable settings, experience, navigation/section controls, project image records, and image SEO publication records. Keep existing models and seed data; migrations will be additive.
6. Put the dashboard at `/admin-panel/`, use Django's permission and session machinery, require an email OTP before issuing an admin session, and restrict all management routes to the configured owner email. Keep `/studio/` behind the same checks for advanced database-backed editing.

## Deployment and data-retention constraint

The current free Django option in `render.yaml` is not suitable for the requested durable CMS: Render documents that free web services have ephemeral filesystems, and free PostgreSQL databases expire after 30 days and have no backups. [Render free-service limitations](https://render.com/docs/free). R2 currently includes 10 GB-month storage and no egress fees within its free tier, subject to operation limits. [Cloudflare R2 pricing](https://developers.cloudflare.com/r2/pricing/).

Therefore, a production setup must use a database plan with durable retention/backups, or explicitly accept and mitigate the limits of a free database. No hosting, database, storage, email, or billing account has been provisioned by this audit. The CMS will be prepared for environment-based credentials; production activation must wait until those service settings exist and a real OTP/email delivery can be verified.

## Rollout safety

- The current static deployment remains the fallback until the backend health check, database migration, owner bootstrap, OTP delivery, and Pages proxy have all been verified.
- Existing public URLs remain unchanged. Any new pages receive additive routes and sitemap entries.
- Existing data and files are preserved; schema changes use forward-only migrations.
- Backups must be in place and a restore path tested before switching the live site to the dynamic origin.

## Implementation and current access status — 21 November 2026

The CMS application layer is now implemented locally: editable Django models and migrations, owner-only dashboard at `/admin-panel/`, advanced Django editor at `/studio/`, email OTP and password-change flow, audit logging, private R2 media views, contact/SEO integrations, and a Cloudflare Pages middleware that retains the static fallback whenever `CMS_ORIGIN` is unset. The Render blueprint, environment template, backup scripts/workflow, and setup instructions are in the project.

The public site was inspected at <https://mdnahiduzzaman-dipu.pages.dev/> and serves the portfolio, photo in the header/About section, resume download, and TurfBari project. This verifies the existing public Pages site; it does **not** mean a new deployment was performed in this session or that the Django CMS is connected.

No production values are configured in the local `.env` for `DATABASE_URL`, R2 account/bucket/credentials, `RESEND_API_KEY`, or `CMS_OWNER_EMAIL`; `DJANGO_SECRET_KEY` is blank. There is no Git repository in this folder. The dynamic backend therefore has no production URL or owner account yet. Do not use `/admin-panel/` or `/studio/` on Pages as working login URLs until the backend has been deployed and proxied.

When configured, the owner username is the email `mdnahiduzzamandipu@gmail.com`. There is no password to provide now. The bootstrap command generates and emails a one-use password after mail is configured; the owner must complete email OTP and choose a permanent password, then `CMS_BOOTSTRAP_ENABLED` must be returned to `0`. The intended final dashboard URL is `https://mdnahiduzzaman-dipu.pages.dev/admin-panel/` after the backend and Pages proxy have been verified. Before that, the temporary origin URL will be `https://<actual-render-service>.onrender.com/admin-panel/`; its hostname is not known and must not be guessed.

The original deployment/access notes above describe the earlier audit state. The dated update below is authoritative for the current implementation and verification; the dynamic production CMS remains pending external service configuration.

## Superseding implementation update — 24 November 2026

The CMS implementation now includes protected `/admin/` and `/admin/login/` aliases, owner-only email-OTP authentication, project/skills/profile/experience/education/certificate/social/navigation/SEO management, achievements, a Markdown blog, contact-message read/archive states, private image and PDF libraries, announcement/theme/color/motion/maintenance settings, owner-only unpublished-content previews, project duplication, and read-only content revision snapshots alongside audit logs. Public blog routes and the homepage article list read from the same Django database and the static exporter includes published, due articles in its sitemap/pages.

Verification completed in the workspace: `manage.py check` passed; migration consistency passed; all 86 Django tests passed; and `manage.py build_site --site-url https://mdnahiduzzaman-dipu.pages.dev` built 10 pages and 35 static files. Nine focused CMS tests cover publishing/preview, Markdown safety, admin protection, project duplication, revision snapshots and maintenance mode. Production `manage.py check --deploy` still reports local-development warnings (DEBUG on and local security defaults); production settings enable secure cookies, HTTPS redirect, HSTS and nosniff when `DJANGO_DEBUG=0`.

The CMS still is **not active on a production host**. The live site continues serving its static export. Earlier deployment notes in this report have been superseded by the direct Render Blueprint, with no Cloudflare proxy required for that hosting model. See the dated updates below and §21 of `PORTFOLIO_SETUP_GUIDE.md` for current implementation and operating limits.


## Superseding source update — 25 November 2026

The admin panel now includes owner-confirmed restore for saved content revisions. A restore creates a new revision and audit entry; file fields and inline child records require separate reattachment. Read-only security, login-event and audit sections are visible to the owner. Homepage section rows support accessible pointer and keyboard reordering, and the custom CMS shell includes a remembered light/dark theme preference.

The deployment configuration and documentation now describe Render as the direct full-site host. This GitHub source update does not deploy or change any host. The current Pages site remains as-is; production CMS operation still depends on configuring a durable database, private media storage, email OTP, then bootstrapping the owner account. Analytics reporting inside the dashboard remains unimplemented because it needs a Google Analytics Reporting API service account.

Final local verification for this update: Django system checks, migration consistency, the complete Django test suite, static export generation, and JavaScript syntax checks. These checks validate the source/build only; they do not verify production email delivery, host configuration, or deployment availability.