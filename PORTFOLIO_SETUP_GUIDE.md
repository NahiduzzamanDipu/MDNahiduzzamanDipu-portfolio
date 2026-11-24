# Portfolio setup guide

Everything you need to run, update, deploy and promote the portfolio of **MD Nahiduzzaman Dipu**.
Commands assume Windows PowerShell or Git Bash, opened in this project folder.

**Contents**

1. [Project architecture](#1-project-architecture)
2. [What was changed (November 2026)](#2-what-was-changed-november-2026)
3. [Run it locally](#3-run-it-locally)
4. [Update your personal information](#4-update-your-personal-information)
5. [Update skills](#5-update-skills)
6. [Add or edit projects (and screenshots)](#6-add-or-edit-projects-and-screenshots)
7. [Profile photos — and what Google can do with them](#7-profile-photos--and-what-google-can-do-with-them)
8. [Add your CV](#8-add-your-cv)
9. [Set up contact-form email delivery](#9-set-up-contact-form-email-delivery)
10. [Where messages arrive](#10-where-messages-arrive)
11. [Deploy to Cloudflare Pages (free)](#11-deploy-to-cloudflare-pages-free)
12. [Google Search Console](#12-google-search-console)
13. [Submit the sitemaps](#13-submit-the-sitemaps)
14. [Improve your personal SEO](#14-improve-your-personal-seo)
15. [Buy and connect a domain later](#15-buy-and-connect-a-domain-later)
16. [Optional: Google Analytics 4, Bing, Turnstile](#16-optional-google-analytics-4-bing-turnstile)
17. [Design system](#17-design-system)
18. [Suggested Git commits](#18-suggested-git-commits)
19. [Owner CMS, production services and encrypted backups](#19-owner-cms-production-services-and-encrypted-backups)
20. [Live GitHub stars and README pages](#20-live-github-stars-and-readme-pages)
21. [Admin CMS features and operating limits](#21-admin-cms-features-and-operating-limits)

---

## 1. Project architecture

```
PostgreSQL + Django CMS models  →  Django-rendered pages at the backend origin
                                        │
                                   Pages middleware (only when CMS_ORIGIN is set)
                                        │
Cloudflare Pages (same pages.dev URL, static files and safe static fallback)
                                        │
functions/api/contact.js (static fallback) → Resend → your Gmail
Private Cloudflare R2 → Django media views → only referenced/published files
```

The project stays in Django. Cloudflare Pages continues to provide the public URL and static asset delivery; the
optional middleware forwards dynamic page, admin, media and contact requests to a Django host. While `CMS_ORIGIN` is
blank, Pages serves the existing static export, so the current public site remains available during setup. Content
changes made in the admin appear on the live dynamic site after the origin is enabled. Static assets remain on Pages.

| Folder / file | Purpose |
|---|---|
| `portfolio/profile.py`, `portfolio/seed.py` | Accurate initial content and local static-build fallback |
| `portfolio/models.py` | Projects, skills, education, settings, experience, media, navigation, SEO and security records |
| `templates/portfolio/home.html` | The home page sections |
| `templates/portfolio/project_detail.html` | One case-study page per project |
| `templates/partials/` | Contact form, icons (SVG sprite), section header, results chart |
| `static/css/site.css` | Design tokens + every component (see §17) |
| `static/js/site.js` | Navigation, reveals, skill filter, contact form, copy-email |
| `static/img/projects/<slug>/` | Project screenshots (WebP) |
| `static/images/profile/` | Your profile portrait and small header rendition (see §7) |
| `static/files/` | Your CV PDF (see §8) |
| `functions/_middleware.js` | Optional request proxy to Django; disabled if `CMS_ORIGIN` is unset |
| `functions/api/contact.js` | Contact backend for the safe static Pages fallback |
| `portfolio/admin_auth.py`, `portfolio/cms_views.py` | Owner login with OTP and custom CMS dashboard |
| `portfolio/media_views.py` | Private-file access, published image pages and resume downloads |
| `.github/workflows/cms-backup.yml` | Weekly encrypted PostgreSQL and private R2 backup (runs after the workflow is pushed and secrets are set) |
| `portfolio/management/commands/build_site.py` | The static export |
| `tools/` | Image optimiser and share-card generator |
| `wrangler.toml` | Cloudflare Pages project settings (no secrets) |
| `.env` / `.env.example` | Your local settings; `.env` is never committed |
| `_archive/` | Things moved aside, not deleted: placeholder CV, old share image, database backups |

The optional AI assistant remains off by default. It needs a Django server and API key.

---

## 2. What was changed (November 2026)

- **Positioning:** leads with Junior Python → Junior Django → Junior ML Engineer, in that order. New headline
  "Building practical software with Python, Django & AI." and the intro sentence you supplied.
- **Hero:** name, headline, intro, availability badge, View projects / CV / Contact buttons, GitHub · LinkedIn · Kaggle.
  No photo.
- **About:** rewritten in your voice; a quick-facts card (location, degree, internship, training) instead of a portrait.
- **Skills:** regrouped into Backend, Machine Learning, Frontend, Tools & Databases. No percentages — each skill shows
  how many of your projects use it and links to them; training-only skills are marked as such.
- **Projects:** PothPradarshak, CitizenCare and the POS system as large feature rows with **real screenshots taken from
  your own repositories**, the problem, 4 key features, your role, stack, GitHub link and live-demo status.
  Screenshots that showed your face (CitizenCare 6, 7, 9) and an error state (4, 5) were deliberately left out.
- **Experience:** the internship as its own entry — *Python/Django Developer Intern, O'dell Tech Ltd., 16 August 2026 –
  19 September 2026* — followed by the labelled timeline.
- **Education & training:** B.Sc. in CSE (Green University of Bangladesh); "Machine Learning and Deep Learning"
  (Creative IT Institute).
- **Career opportunities:** new section with the four role types and evidence links.
- **Contact:** new form (name, email, opportunity type, optional company, subject, message), validation, loading /
  success / error states, honeypot + timing spam traps, optional Turnstile, rate limiting; plus mailto and copy-email.
  Your phone number is no longer shown (it wasn't in your public contact list); set `show_phone` in `profile.py` to
  bring it back.
- **SEO:** canonical URLs, Open Graph / X cards, Person + WebSite + ProfilePage + SoftwareSourceCode structured data,
  `sitemap.xml`, `image-sitemap.xml`, `robots.txt`, 404 page, Search Console / Bing / GA4 hooks — all built from one
  `SITE_URL`. The domain you don't own (`nahiduzzaman.info`) is gone everywhere.
- **Design:** kept your existing identity (it was already distinctive) and removed the decorative glows; added icons
  (Lucide), feature rows, internship card, role cards. Fonts no longer block the first paint.
- **Hosting:** static export + Cloudflare Pages Function. Security headers with a strict Content-Security-Policy.
- **Tests:** 71 Django tests (was 53) + 14 tests for the Cloudflare function.

---

## 3. Run it locally

```powershell
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
copy .env.example .env          # already done once on this machine
python manage.py migrate
python manage.py runserver      # http://127.0.0.1:8000
```

For the production-style owner login locally, configure an email provider (Resend API or SMTP) in `.env`, then run:

```powershell
python manage.py migrate
python manage.py bootstrap_owner
# Open http://127.0.0.1:8000/admin-panel/, enter the one-time email password,
# confirm the OTP sent to your owner email, then choose a permanent password.
```

Preview the **exact static site** that will be deployed, including the contact function:

```powershell
python manage.py build_site --local
npx wrangler pages dev dist --port 8788      # http://127.0.0.1:8788
```

Run the tests:

```powershell
python manage.py test        # Django content, SEO, email, auth, CMS, media and static-build tests
node --test tests/           # Cloudflare contact-function tests
```

---

## 4. Update your personal information

Edit **`portfolio/profile.py`**, save, then rebuild and deploy (§11).

| What | Where in `profile.py` |
|---|---|
| Name, headline, intro sentence, About paragraphs | `IDENTITY` (`statement`, `bio`) |
| Availability badge and text | `IDENTITY["availability"]` |
| Roles you want (priority order) | `IDENTITY["roles"]` and the `CAREER` cards |
| Email, phone visibility, time zone | `CONTACT` |
| GitHub / LinkedIn / Kaggle links | `SOCIALS` (`primary: True` ones appear everywhere and in `sameAs`) |
| Page title and description for Google | `SITE["title"]`, `SITE["description"]` |
| The three "what I bring" cards | `PILLARS` |
| Languages, hobbies, currently learning | `LANGUAGES`, `INTERESTS`, `LEARNING` |
| Internship details | `INTERNSHIP` in `portfolio/seed.py` |
| Education, training, timeline | `EDUCATION`, `CERTIFICATIONS`, `JOURNEY` in `portfolio/seed.py` |

After editing `seed.py`, load it into the database: `python manage.py seed_content` (the build also needs this).
If you change the headline, regenerate the share image: `python tools/make_og_image.py` (needs
`pip install -r requirements-dev.txt`).

House rule (kept from the original site): only write what you could defend in an interview.

---

## 5. Update skills

`portfolio/seed.py` → `SKILL_GROUPS`. Each entry is `("Skill name", "aliases")`. Aliases are the names that skill goes
by in a project's `stack`; that is how the site counts "used in N projects". A skill no project uses is shown dashed
with its source from `SKILL_SOURCES` (e.g. "Machine Learning and Deep Learning training, Creative IT Institute").

```python
("backend", "Backend", "One-line description.", [("Python", ""), ("Django REST Framework", "DRF")]),
```

Then `python manage.py seed_content` and rebuild.

---

## 6. Add or edit projects (and screenshots)

Projects live in `portfolio/seed.py` → `PROJECTS`. Copy an existing entry. Important fields:

| Field | Shown as |
|---|---|
| `slug` | URL: `/work/<slug>/` |
| `short_title`, `title`, `tagline`, `description` | Card and case-study header |
| `problem`, `approach`, `architecture`, `implementation`, `challenges`, `outcome`, `limitations` | Case-study sections (one point per line; empty sections are hidden) |
| `highlights` | The 3–4 tick-marked key features |
| `role` | "My role" |
| `stack` | Comma-separated technologies (drives skill counts) |
| `metrics`, `results_table` | Only measured numbers, with notes |
| `featured` | `True` = large feature row on the home page |
| `status` | `"live"` only when a public demo really exists |
| `links` | `[("GitHub", url), ("Live demo", url)]` |
| `gallery` | Screenshots (below) |

**Adding screenshots** (use real ones only):

```powershell
pip install -r requirements-dev.txt
python tools/optimize_images.py C:\path\to\screenshot.png --out static/img/projects/my-slug --name dashboard --widths 800 1600
```

Then add to the project's `gallery`:

```python
{"src": "img/projects/my-slug/dashboard", "widths": [800, 1600], "w": 1920, "h": 1080,
 "alt": "What the screenshot shows, specifically", "caption": "One sentence for the page."},
```

`w`/`h` are the original pixel size (prevents layout jumps). The first gallery image becomes the project card image
and the page's share image. Then `python manage.py seed_content`, rebuild, deploy.

---

## 7. Profile photo, favicon and search discovery

The portrait you supplied appears in the site identity/header and About section, is referenced by the `Person.image` structured data, and is included in the image sitemap because it is visible on the page. Its descriptive filename is `static/images/profile/md-nahiduzzaman-dipu.jpg`; the small WebP header rendition is in the same folder. A face crop is used for `static/img/favicon.ico`, `favicon.png` and `apple-touch-icon.png`.

The build copy is resized to at most 1200 × 1500; the conversion strips camera metadata. To replace it, provide a clear, well-lit head-and-shoulders photo (recommended source: at least 1200 × 1500 pixels, JPEG or PNG) and run:

```powershell
python tools/prepare_profile_media.py C:\path\to\your-photo.jpg
python manage.py build_site
```

Choose a photo you are comfortable making public. In the dynamic CMS, use the Media library to upload the portrait, add useful alt text and choose whether it is SEO published; then select it as the site profile image in Homepage & profile. Do not mark a private gallery image as public. Google may discover the portrait through the visible header, image sitemap and Person metadata, but inclusion in Google Images or a name search is not guaranteed.

---

## 8. CV download

Your supplied resume is published as **`static/files/MD-Nahiduzzaman-Dipu-CV.pdf`** and downloads from `/resume.pdf`. The static site uses this PDF; the dynamic CMS serves the resume selected in Homepage & profile. To update the static copy, replace that PDF and rebuild/deploy. To update the dynamic CMS, upload the PDF in Homepage & profile and save.

---

## 9. Set up contact-form email delivery

The form posts to a Cloudflare Pages Function that sends the message through **Resend** (free tier: 3,000 emails a
month, 100 a day). The API key is stored as a Cloudflare secret — it never appears in the website's code.

**Why Resend:** works from a Cloudflare Function with one HTTPS call, generous free tier, and no domain is needed to
deliver to your own inbox. The trade-off: without a verified domain, Resend only delivers to **the email address the
Resend account was created with** — so create the account with your Gmail.

1. Sign up at <https://resend.com/signup> **using `mdnahiduzzamandipu@gmail.com`**, and verify the email.
2. Resend dashboard → **API Keys** → **Create API Key** → name `portfolio`, permission **Sending access** → copy the
   key (starts with `re_`; it is shown once).
3. Store it in Cloudflare (after the project exists, §11):
   ```powershell
   npx wrangler pages secret put RESEND_API_KEY --project-name mdnahiduzzaman-dipu
   ```
   paste the key when asked. (Or dashboard: Workers & Pages → `mdnahiduzzaman-dipu` → Settings → Variables and
   Secrets → Add → type **Secret**, name `RESEND_API_KEY`.)
4. Redeploy (secrets apply to new deployments): `npx wrangler pages deploy dist --project-name mdnahiduzzaman-dipu --branch main`
5. **Test it:** open the live site, send yourself a message, and check Gmail — including **Spam** the first time
   (mark it "Not spam"). Replying to the email replies straight to the visitor (Reply-To is set to their address).

Optional variables (same place, Settings → Variables and Secrets):

| Name | Default | Purpose |
|---|---|---|
| `CONTACT_TO` | `mdnahiduzzamandipu@gmail.com` | Recipient |
| `CONTACT_FROM` | `Portfolio Contact <onboarding@resend.dev>` | Sender (needs a verified domain to change) |
| `TURNSTILE_SECRET_KEY` | — | See §16 |

**Spam protection already in place:** hidden honeypot field, a minimum time-to-fill (bots submit instantly),
server-side validation with length limits, same-origin check, and HTML-escaping of message content.
**Rate limiting** (5 messages / 10 minutes per IP) switches on when you add a KV namespace:

```powershell
npx wrangler kv namespace create CONTACT_RATE_LIMIT
```

then uncomment the `[[kv_namespaces]]` block in `wrangler.toml`, paste the id it printed, and redeploy.

If `RESEND_API_KEY` is missing or Resend is down, the visitor sees a clear message with your email address — the
form never pretends a message was sent.

---

## 10. Where messages arrive

- **Your Gmail inbox** — subject `[Portfolio] <Opportunity type>: <their subject>`, with name, email, company and
  message. Tip: create a Gmail filter on `[Portfolio]` to label them.
- **Resend dashboard → Emails** — a log of every message sent, delivered or bounced.
- **Cloudflare function logs** (for failures): `npx wrangler pages deployment tail --project-name mdnahiduzzaman-dipu`
- When running Django locally, messages are also saved in the admin (`/studio/` → Contact messages).

---

## 11. Deploy to Cloudflare Pages (free)

You need a free Cloudflare account. These steps need **your** login, so they can't be done for you.

**First time**

1. Create an account: <https://dash.cloudflare.com/sign-up> (free plan; no card needed for Pages).
2. In this folder, log the command-line tool in (opens your browser to approve):
   ```powershell
   npx wrangler login
   ```
3. Create the project. The name becomes your free address **`https://mdnahiduzzaman-dipu.pages.dev`**
   (it appeared to be unclaimed on 19 Nov 2026):
   ```powershell
   npx wrangler pages project create mdnahiduzzaman-dipu --production-branch main
   ```
   If Cloudflare reports the name is taken or gives a different `*.pages.dev` address, use that address in the next
   step (and in `wrangler.toml` → `name`).
4. Make sure `.env` has the real address — this single value feeds canonical URLs, Open Graph, structured data,
   robots.txt and the sitemaps:
   ```
   SITE_URL=https://mdnahiduzzaman-dipu.pages.dev
   ```
5. Build and deploy (run from this folder, so the `functions/` directory is included):
   ```powershell
   .venv\Scripts\python manage.py build_site
   npx wrangler pages deploy dist --project-name mdnahiduzzaman-dipu --branch main
   ```
6. Set up email delivery (§9), then redeploy once.
7. Check the live site: home page, a case study, `/robots.txt`, `/sitemap.xml`, the contact form, and paste the URL
   into <https://www.opengraph.xyz> to see the share card. HTTPS is automatic.

**Every update afterwards**

```powershell
.venv\Scripts\python manage.py seed_content     # only if you edited seed.py
.venv\Scripts\python manage.py build_site
npx wrangler pages deploy dist --project-name mdnahiduzzaman-dipu --branch main
```

**Alternative — deploy on every git push (not tested here):** push this project to GitHub, then Cloudflare dashboard
→ Workers & Pages → Create → Pages → Connect to Git. Build command
`pip install -r requirements.txt && python manage.py build_site`, output directory `dist`, environment variables
`SITE_URL=https://mdnahiduzzaman-dipu.pages.dev` and `PYTHON_VERSION=3.12`. Verify the first build log carefully.
The dashboard's drag-and-drop upload does **not** run Functions, so the contact form would not work that way.

---

## 12. Google Search Console

A `*.pages.dev` address can't use a **Domain** property (that needs DNS records you don't control). Use a
**URL-prefix** property with the HTML-tag method — already supported by the site.

1. Open <https://search.google.com/search-console> → **Add property** → **URL prefix** →
   `https://mdnahiduzzaman-dipu.pages.dev/`
2. Choose **HTML tag**. Google shows `<meta name="google-site-verification" content="abc123…">`. Copy only the
   `content` value into `.env`:
   ```
   GOOGLE_SITE_VERIFICATION=abc123…
   ```
3. Rebuild and deploy (§11), then click **Verify**.
4. **Request indexing:** URL Inspection (top search bar) → paste your home page URL → **Request indexing**. Repeat for
   the three project pages.
5. **Search queries, impressions, clicks:** Performance → Search results. Filter *Query contains* "nahiduzzaman" to
   see name searches. Data starts appearing a few days after indexing.
6. **Indexing problems:** Indexing → Pages. "Discovered – currently not indexed" is normal for a new site; give it
   time and keep the profiles linking to you (§14).
7. **Structured data:** Enhancements → *Profile page* (and any other detected types). Also test any URL at
   <https://search.google.com/test/rich-results> and <https://validator.schema.org>.
8. **Core Web Vitals:** Experience → Core Web Vitals. It needs real Chrome traffic, so it may say "not enough data"
   for weeks. Local Lighthouse on 19 Nov 2026: mobile 97 performance / 100 accessibility / 100 best practices /
   100 SEO; desktop 98 / 100 / 100 / 100; a case study 100 across the board.

If the HTML tag ever fails, the alternative is **Google Analytics** verification (if you set up GA4 with the same
Google account, §16).

---

## 13. Submit the sitemaps

Search Console → **Sitemaps** → add both:

```
sitemap.xml
image-sitemap.xml
```

`sitemap.xml` lists the home page and every project page. `image-sitemap.xml` lists the project screenshots on their
case-study pages. Both use your `SITE_URL` and update on every build. `robots.txt` points crawlers to them.

---

## 14. Improve your personal SEO

The site gives Google a clear, consistent source: your full name in the title, `h1`, description and structured data;
alternate spellings ("Nahiduzzaman Dipu", "Md. Nahiduzzaman Dipu"…) in `alternateName`; `sameAs` links to GitHub,
LinkedIn and Kaggle; one page per project. What moves rankings now happens **off** the site:

1. **Link back from every profile** — the two-way link is what ties the accounts to this site:
   - GitHub → Settings → Profile → **URL**: your site.
   - LinkedIn → your profile → **Contact info** → Website (choose "Portfolio"); also add it to the Featured section.
   - Kaggle → Edit profile → **Website**.
2. **Same name everywhere:** "MD Nahiduzzaman Dipu". Same headshot, same one-line description
   ("Python & Django developer · machine learning · Bangladesh").
3. **GitHub profile README** (repo named `NahiduzzamanDipu`): a short intro + link to the site. Add the site URL to the
   *About → Website* field of the PothPradarshak, CitizenCare and POS repositories.
4. Share the site once on LinkedIn with a short post about one project — real visits help discovery.
5. Keep it current: a new project or write-up every few months gives Google a reason to recrawl.

Be realistic: indexing takes days to weeks; ranking for your own name usually follows once the profiles link here.
No markup can guarantee a first-place ranking, a knowledge panel, or that Google shows any particular detail.

---

## 15. Buy and connect a domain later

Nothing has been purchased, and no DNS has been changed.

1. **Buy** a domain such as `nahiduzzamandipu.com` from **Cloudflare Registrar** (dashboard → Domain Registration →
   Register; sold at cost, roughly US$10/year for `.com`) or Namecheap / Porkbun. Cloudflare Registrar is simplest
   because DNS is then already on Cloudflare.
2. **Connect:** Workers & Pages → `mdnahiduzzaman-dipu` → **Custom domains** → *Set up a custom domain* → enter the
   domain (and `www.` as a second entry).
   - Domain on Cloudflare DNS: records are created for you.
   - Domain elsewhere: either move its nameservers to Cloudflare (needed for the bare `example.com`), or add a
     `CNAME` record `www → mdnahiduzzaman-dipu.pages.dev` at your registrar.
3. **HTTPS** certificates are issued automatically (minutes to a few hours).
4. **Update the canonical URL:** in `.env` set `SITE_URL=https://yourdomain.com`, then rebuild and deploy. Every
   canonical URL, Open Graph URL, structured-data URL, robots.txt and sitemap entry switches over. No code changes.
5. **Redirect the old address:** create a Cloudflare **Bulk Redirect** (dashboard → Rules → Redirect Rules / Bulk
   Redirects) from `mdnahiduzzaman-dipu.pages.dev` to `https://yourdomain.com`, 301, preserving path. Until then,
   canonical tags already tell Google which address is preferred.
6. **Search Console:** add the new domain as a **Domain** property (DNS verification now works), submit the sitemaps
   again, and use Settings → *Change of address* if it is offered for your old property.
7. Update the website field on GitHub, LinkedIn and Kaggle.

---

## 16. Optional: Google Analytics 4, Bing, Turnstile

All off by default; each is added only when its value is set in `.env`, and the build updates the
Content-Security-Policy automatically.

- **Google Analytics 4:** <https://analytics.google.com> → Admin → Create property → Web data stream for your URL →
  copy the **Measurement ID** (`G-…`) → `.env` `GA4_MEASUREMENT_ID=G-…` → rebuild, deploy. IP anonymisation is on.
  Note: analytics cookies may need a consent notice for visitors from the EU/UK; without GA4 the site sets no
  tracking cookies at all.
- **Bing Webmaster Tools:** <https://www.bing.com/webmasters> → the quickest route is **Import from Google Search
  Console**; otherwise choose the meta-tag method and put the value in `BING_SITE_VERIFICATION`. Submit
  `sitemap.xml` there too.
- **Cloudflare Turnstile** (invisible CAPTCHA, only if spam gets through): dashboard → Turnstile → Add site → your
  domain → copy the **site key** into `.env` `TURNSTILE_SITE_KEY`, and the **secret key** into Cloudflare as secret
  `TURNSTILE_SECRET_KEY`. Rebuild, deploy.

---

## 17. Design system

Defined as tokens at the top of `static/css/site.css`; every component uses them.

| | Values |
|---|---|
| Idea | An engineer's notebook: dark-first, hairline borders, one signal colour (the orange of a detection box from your thesis) |
| Colours (dark) | background `#0b0c0f` / tinted band `#0f1115`; surfaces `#14161b`, `#1a1d24`; text `#edebe5`, `#a8a9ae`, labels `#8b8d95`; accent `#ff6a33`; status green `#4cc477` |
| Colours (light) | background `#f4f2ec`; text `#15161a`; accent `#d9461a` (theme toggle in the header, choice remembered) |
| Type | Instrument Serif (headings, numbers) · Geist (body, UI) · Geist Mono (labels, data) |
| Scale | display 42–84px · section titles 34–62px · card titles 22–46px · body 16–17px · labels 11–12px mono caps |
| Spacing | 4 · 8 · 12 · 16 · 24 · 32 · 48 · 72px; sections 80–136px |
| Radius | 8px small, 14px cards, pills fully round |
| Motion | Hero entrance, scroll reveals with stagger, sliding nav indicator, chart bars, hover lifts — all disabled under `prefers-reduced-motion` |
| Breakpoints | 1100px (nav → menu), 900px (single column), 600px (phone) |
| Icons | Lucide (inline SVG sprite, `templates/partials/icons.html`); Kaggle mark from Simple Icons |

Accessibility: skip link, landmarks, one `h1` per page, visible focus rings, labelled form fields with inline errors
announced to screen readers, 4.5:1 text contrast, keyboard-operable menus.

---

## 18. Suggested Git commits

This folder is not a Git repository yet, and nothing has been pushed. When you're ready:

```powershell
git init
git add .
git status          # make sure .env, db.sqlite3, dist/, _archive/ and .venv are NOT listed
```

Logical commits (stage the listed paths for each with `git add <paths>`):

1. **"Portfolio content: junior Python/Django/ML positioning, internship, training"** — `portfolio/profile.py`,
   `portfolio/seed.py`, `portfolio/migrations/0006_*`, `portfolio/migrations/0007_*`, `portfolio/models.py`
2. **"Real project screenshots from repositories"** — `static/img/projects/`, `tools/optimize_images.py`, `requirements-dev.txt`
3. **"Redesign: hero, skills, feature projects, experience, opportunities"** — `templates/`, `static/css/site.css`,
   `static/js/`, `portfolio/templatetags/`, `portfolio/context_processors.py`, `portfolio/site_assets.py`
4. **"Contact form: new fields, validation, spam protection"** — `portfolio/forms.py`, `portfolio/views.py`,
   `templates/partials/contact_form.html`
5. **"Static export and Cloudflare Pages Function"** — `portfolio/management/commands/build_site.py`,
   `portfolio/sitemaps.py`, `config/`, `portfolio/urls.py`, `functions/`, `wrangler.toml`, `.env.example`, `.gitignore`
6. **"SEO: structured data, share image, sitemaps, favicon"** — `static/img/og.png`, `static/img/favicon.ico`,
   `tools/make_og_image.py`, `static/images/profile/README.txt`
7. **"Tests and docs"** — `portfolio/tests.py`, `tests/`, `README.md`, `PORTFOLIO_SETUP_GUIDE.md`, `ARCHITECTURE.md`,
   `DEPLOYMENT.md`, `AUDIT_REPORT.md`, `render.yaml`, `portfolio/assistant/`

Then create an empty repository on GitHub (no README) and:

```powershell
git branch -M main
git remote add origin https://github.com/NahiduzzamanDipu/portfolio.git
git push -u origin main
```

## 19. Owner CMS, production services and encrypted backups

The site currently runs as a static Cloudflare Pages export. The CMS code and Render blueprint are prepared, but the dynamic backend is not live yet. Keep `CMS_ORIGIN` unset in Cloudflare until all steps below pass; the Pages site then continues to serve the static version.

### Services and free-tier limits

1. **PostgreSQL:** Create a Supabase project at <https://supabase.com/dashboard> and use its direct PostgreSQL connection URI as Render's `DATABASE_URL`. The free plan currently includes 500 MB and may pause after a week of inactivity; it does not provide automatic backups. Check current limits before relying on it for important records: [Supabase pricing](https://supabase.com/pricing), [pausing behavior](https://supabase.com/docs/guides/platform/free-project-pausing), [backup options](https://supabase.com/docs/guides/platform/backups).
2. **Django host:** Create a private GitHub repository for this source, push only after reviewing `.gitignore` and removing local secrets/data, then connect it to Render with **New → Blueprint** and select `render.yaml`. Render's free web service sleeps after inactivity and uses an ephemeral filesystem, so expect a slow first request and do not store uploads on local disk. See [Render free-service limitations](https://render.com/docs/free).
3. **Private media:** In Cloudflare, create an R2 bucket and an API token scoped to that bucket with object read/write. Enter the account ID, bucket name, access key ID and secret access key in the Render environment. Keep the bucket private. R2's free monthly tier has usage limits; overages may be billed. Check [R2 pricing](https://developers.cloudflare.com/r2/pricing/).
4. **Email:** Create a Resend account and API key at <https://resend.com/api-keys>. On Render use the HTTPS API integration (`RESEND_API_KEY`) rather than SMTP; free Render services block outbound SMTP. Verify the account and test delivery before enabling owner OTP. The default sender is suitable only for delivery to the Resend account owner unless a domain is verified.

### Render environment

In the Render service's **Environment** settings, supply:

| Variable | Value |
|---|---|
| `DATABASE_URL` | Supabase direct PostgreSQL URI; never place it in source files |
| `DJANGO_SECRET_KEY` | Long random secret; the Render blueprint can generate it |
| `DJANGO_DEBUG` | `0` |
| `DJANGO_ALLOWED_HOSTS` | `.onrender.com,mdnahiduzzaman-dipu.pages.dev` |
| `DJANGO_CSRF_TRUSTED_ORIGINS` | `https://*.onrender.com,https://mdnahiduzzaman-dipu.pages.dev` |
| `SITE_URL` | `https://mdnahiduzzaman-dipu.pages.dev` |
| `R2_ACCOUNT_ID`, `R2_BUCKET`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` | Values from the private R2 bucket/token |
| `RESEND_API_KEY` | Resend secret API key |
| `CMS_OWNER_EMAIL` | `mdnahiduzzamandipu@gmail.com` |
| `CMS_BOOTSTRAP_ENABLED` | `1` only for first owner bootstrap; switch back to `0` after login and permanent password change |
| `REQUIRE_POSTGRES`, `REQUIRE_R2` | Keep both `1` in production |

The start command runs `bootstrap_owner --if-needed` only while `CMS_BOOTSTRAP_ENABLED=1`. It emails a one-use password. Confirm email delivery, sign in at `https://<render-service>.onrender.com/admin-panel/`, complete email OTP, set a permanent password, then change the flag to `0`. Never share the one-time password.

### Enable the Pages proxy only after verification

After the backend responds successfully at `/healthz/`, owner OTP works, database content is present, media upload remains private, and email delivery has been tested, open Cloudflare **Workers & Pages → mdnahiduzzaman-dipu → Settings → Variables and Secrets**. Add production variable `CMS_ORIGIN` with the exact `https://<render-service>.onrender.com` origin (no path or trailing slash), then redeploy Pages. Verify the homepage, projects, `/admin-panel/`, `/studio/`, `/resume.pdf`, `/sitemap.xml` and contact submission. If the backend fails, remove `CMS_ORIGIN` and redeploy; Pages returns to its static fallback.

The backend is not currently activated: this folder has no Git repository or connected Render service, and no database, R2 or Resend credentials are configured. A source repository must be created and reviewed before connecting Render. The Pages site can be deployed directly from this folder; publishing source to GitHub is separate and has not been done.

### Encrypted backups

The repository contains `.github/workflows/cms-backup.yml`, which makes weekly encrypted PostgreSQL and R2 backups after code is pushed to GitHub and Actions settings are configured. Use a **private** repository. Install `age`, run `age-keygen`, store the private key offline, and put only the public recipient in Actions variable `AGE_RECIPIENT`. Add repository Actions secrets `CMS_DATABASE_URL`, `R2_ACCOUNT_ID`, `R2_BUCKET`, `R2_ACCESS_KEY_ID`, and `R2_SECRET_ACCESS_KEY`. Run the workflow manually and confirm an encrypted artifact exists. A backup is not confirmed until a restore has been tested. Artifacts are retained for 90 days; keep an independent copy of the private decryption key. Until setup and restore testing, assume there is no dependable backup.

Never commit `.env`, database files, API tokens, the age private key, user uploads or backup artifacts. `.env.example` contains variable names only.

## 20. Live GitHub stars and README pages

The portfolio's **GitHub stars** page reads public stars from `https://api.github.com/users/NahiduzzamanDipu/starred`. Star or unstar public repositories on your GitHub account and the list updates automatically (the visitor's browser caches results for 15 minutes). The homepage shows a small preview; `/github/` has search and language filters. Selecting a repository opens its metadata and rendered README inside the portfolio, with links back to its source and live demo when GitHub supplies one.

No GitHub access token is needed or exposed in frontend code. GitHub allows unauthenticated reads of public repositories and public stars. Private profile stars are not available to visitors without authentication and therefore are intentionally not included. The public API has rate limits; the page shows an error with a direct link to GitHub if the limit is reached. README HTML is sanitized in the browser before display; a small allowlist of image hosts is permitted by the Content-Security-Policy. Repository pages use a single canonical `/github/` address, since repository content changes and is loaded live rather than being copied into the portfolio database.

After adding or removing stars, wait at most 15 minutes or use **Refresh stars** on the GitHub page. The source account is configured in `static/js/github.js` as `USER`; update that value if the GitHub username changes. Cloudflare Pages static publishing includes the `/github/` route, its stylesheet/script, and sitemap entry through `manage.py build_site`.

## 21. Admin CMS features and operating limits

### Routes and sign-in

- Dashboard: `/admin/` (alias `/admin-panel/`).
- Login: `/admin/login/` (alias `/admin-panel/login/`).
- Profile, homepage, projects, blog, skills, experience, education, certificates, achievements, messages, image/PDF media, SEO, appearance, settings and logs: `/admin/<module>/` shortcuts to the protected Django editor at `/studio/`.
- Sign-in is restricted to the configured owner. Email/password authentication is followed by email OTP; the bootstrap password must be replaced. No public registration is available.

### Content and publishing

The existing database models remain the source of truth on the Django origin. The CMS covers profile and homepage settings, visibility/order for homepage sections and navigation (use the integer **Order** field), projects, skills and groups, education/results/documents, experience/supporting PDFs, certificates, achievements, social links, contact-message states, SEO, announcements, colors, theme and maintenance mode. Project records have start/completion dates, multiple screenshot records, live/repository links, a duplicate-as-draft action and an owner-only preview link.

Blog articles support Markdown, categories/tags, featured image, SEO metadata, draft/published/scheduled/archived status, reading time and owner-only previews. The Markdown renderer escapes raw HTML and permits only a small safe set of generated elements; unsafe link schemes are displayed as text. A scheduled item is shown only after its publish date; no scheduler process is required. New public blog pages are included in the sitemap and in a small homepage article list.

Contact messages stay in the database and the protected admin only. Set their state to unread, read or archived. The image library keeps private assets private unless referenced by published content or explicitly SEO-published. The PDF library only accepts PDFs up to 12 MB and serves them through an owner-only, no-store route. CV, education, experience and certificate uploads also validate PDF type and size.

Edits on the dynamic Django origin appear on the next page request. The live Pages URL is currently a static export until an origin is actually configured; for that static mode, rerun `python manage.py build_site --site-url https://mdnahiduzzaman-dipu.pages.dev` and deploy `dist/` after content changes. Follow §19 before setting `CMS_ORIGIN` in Cloudflare. Never enable the proxy before OTP, database persistence, file privacy and email have been verified.

### Revisions, analytics and limits

The CMS records create/update/delete audit entries and before/after snapshots for edits performed through the Django editor. Revisions are read-only; a one-click restore UI is not implemented. The existing encrypted weekly PostgreSQL/R2 workflow is a configuration template and does not run until the private repository and required Actions secrets are configured; test a restore before relying on it.

The dashboard deliberately reports visitor totals as unavailable. A GA4 measurement ID can collect analytics, but real visitor/unique-visitor totals and a traffic chart require a separate Google Analytics Reporting API service-account integration, which has not been configured. There are no fabricated analytics values. Homepage ordering is controlled by integer order fields rather than drag-and-drop. Unsaved-change warnings and a rich WYSIWYG editor are not provided; blog writing uses Markdown.

### Database updates

Migrations `0018`–`0020` add achievements, blog/category/tag records, message state, custom navigation URLs, appearance fields, content revisions, PDF library and supporting content fields. Apply with:

```powershell
python manage.py migrate
python manage.py check
python manage.py makemigrations --check --dry-run
python manage.py test
```

The production deployment remains pending: no Django origin, production database/R2/email credentials or Cloudflare `CMS_ORIGIN` are currently configured. No admin username/password has been provisioned; after the backend prerequisites in §19 are in place, run the one-time owner bootstrap and receive the generated sign-in details through the configured email. Do not put a password in this guide or source code.
