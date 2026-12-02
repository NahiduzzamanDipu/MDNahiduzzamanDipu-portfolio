# Deployment

Two services, one public site:

| Address | What it is | Who uses it |
|---|---|---|
| `https://mdnahiduzzaman-dipu.pages.dev` | Static build on Cloudflare Pages, plus the contact-form Function in `functions/` | Visitors and search engines |
| `https://mdnahiduzzaman-dipu.onrender.com` | The Django app on Render: admin panel (`/admin/`), APIs, the source content | You, to edit |

Edits in the admin panel are saved to the database immediately. Visitors see them after **Publish site** on the admin dashboard: it starts `.github/workflows/publish-pages.yml`, which renders the site from the production database, copies the images and CV you uploaded, and deploys to Pages (about 2–3 minutes). Pushing code to `main` runs the same workflow.

Public pages requested on the Render address redirect to the Pages address (`PUBLIC_SITE_REDIRECT=1`), so only one copy of the site is indexed. The admin, APIs, static files and `/healthz/` stay on Render, and you can preview any public page there while signed in.

## Render (admin panel and APIs)

`render.yaml` is a Render Blueprint: **New → Blueprint**, repository `NahiduzzamanDipu/MDNahiduzzamanDipu-portfolio`, branch `main`. `build.sh` installs dependencies, collects static files, runs migrations and creates the cache table.

Environment values set in the Render dashboard (never in GitHub):

- `DATABASE_URL`: Neon PostgreSQL connection string, **direct (pooling off)**, in the same region as the Render service (Oregon / `us-west-2` for the default Render region). Render's own free PostgreSQL expires after 30 days.
- `R2_ACCOUNT_ID`, `R2_BUCKET`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`: private Cloudflare R2 bucket and a token limited to it (Object Read & Write).
- `RESEND_API_KEY`: from the Resend account registered to `mdnahiduzzamandipu@gmail.com`. Used for admin login codes and contact messages. Without a verified domain, Resend's default sender only delivers to that account's own address.
- `GITHUB_PUBLISH_TOKEN`: fine-grained GitHub token, repository access **only** `MDNahiduzzamanDipu-portfolio`, permission **Actions: Read and write**. Enables the Publish button.
- `CMS_BOOTSTRAP_ENABLED`: `1` for one deploy to email the one-time owner password, then `0` again after you set a permanent password.

Set by the Blueprint: `SITE_URL` (the Pages address), `PUBLIC_SITE_REDIRECT=1`, `DJANGO_DEBUG=0`, `REQUIRE_POSTGRES=1`, `REQUIRE_R2=1`, `CMS_OWNER_EMAIL`, a generated `DJANGO_SECRET_KEY`.

The free Render service sleeps after 15 idle minutes; the first admin request afterwards can take up to a minute. `.github/workflows/keep-awake.yml` pings `/healthz/` every 10 minutes once the repository variable `KEEPALIVE_URL` is set to the Render address.

## GitHub Actions (publishing)

Repository → Settings → Secrets and variables → Actions → **Secrets**:

- `CMS_DATABASE_URL`: the same value as Render's `DATABASE_URL`.
- `R2_ACCOUNT_ID`, `R2_BUCKET`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`: the same values as Render.
- `CLOUDFLARE_API_TOKEN`: Cloudflare → My Profile → API Tokens → Create Token → template **Edit Cloudflare Workers** or a custom token with **Account → Cloudflare Pages → Edit**.
- `CLOUDFLARE_ACCOUNT_ID`: the account that owns the `mdnahiduzzaman-dipu` Pages project.

The workflow builds with `--skip-migrate` (migrations run only on Render) and `--with-media`. It fails, rather than publishing a broken site, if a page links to an uploaded file that is not public or if any page would link to a missing file.

## Cloudflare Pages (contact form)

Project `mdnahiduzzaman-dipu` → Settings → Variables and Secrets:

- `RESEND_API_KEY` (required), `CONTACT_TO` (optional, defaults to `mdnahiduzzamandipu@gmail.com`), `CONTACT_FROM`, `TURNSTILE_SECRET_KEY` (optional).

## Local verification

```powershell
python manage.py check
python manage.py makemigrations --check --dry-run
python manage.py test
node --test tests/contact-function.test.mjs
python manage.py build_site --site-url https://mdnahiduzzaman-dipu.pages.dev --with-media
```
