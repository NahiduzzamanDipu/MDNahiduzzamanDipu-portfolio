# Admin panel and analytics

The admin panel lives at **/admin/** (sign-in: **/admin/login/**). It runs on Cloudflare only:
Pages Functions for the API, **D1** (Cloudflare's SQLite database) for storage. There is no
separate server, no Render and no public sign-up.

## Status

| Phase | Scope | State |
|---|---|---|
| 1 | Accounts and security, dashboard, website analytics, live visitors, contact messages, admin users, activity log | **Live** |
| 2 | Every public section editable from the panel (homepage, about, projects, skills, experience, education, certifications, SEO, navigation, settings), media library, draft → Publish (rebuilds the static site) | Next |
| 3 | Freelancing page, services, inquiries and reviews moved into this panel (today at /freelancing/admin/) | After phase 2 |

## First sign-in (one time)

Run this on your own computer, from the project folder, after `wrangler login`:

```powershell
node tools/provision-admin.mjs
```

It creates the owner account `mdnahiduzzamandipu@gmail.com` with a random 20-character temporary
password and prints that password **once, in your terminal only**. Only a PBKDF2 hash is stored in D1
(sent through a temporary SQL file, so the password never appears in a command line or in history).
Sign in at /admin/login/; the panel refuses everything except "change password" until you replace it.
The temporary password stops working the moment you change it.

Lost access? Use "Forgot password?" on the sign-in page (one-time link by email, 30 minutes), or run
`node tools/provision-admin.mjs --reset`.

## Security

- Passwords: PBKDF2-SHA256, 100,000 iterations, 16-byte random salt. Policy: 12+ characters with three
  character types, or 16+; no email name, no common words.
- Brute force: 5 wrong passwords lock the account for 15 minutes; 10 sign-in attempts per network per
  15 minutes; reset and password-change endpoints are rate-limited too.
- Sessions: random 256-bit token in a `Secure; HttpOnly; SameSite=Strict` cookie scoped to `/api/admin`;
  only its SHA-256 is stored. 12 hours idle, 7 days maximum. Password changes and resets sign out
  other sessions.
- CSRF: every write must be same-origin and carry `X-Admin-Request: 1`, on top of SameSite=Strict.
- Roles: **owner** (everything, including users) and **editor** (content and messages). Server-side
  checks on every route; there must always be one active owner; you can't deactivate yourself.
- Audit log: sign-ins (success, failure, lockout), password changes and resets, user changes,
  message actions — with time, account and IP.

## API (all under /api/admin/, JSON)

| Method & path | Purpose |
|---|---|
| `POST auth/login` `{email, password}` | Sign in (sets the cookie) |
| `POST auth/forgot` `{email}` · `POST auth/reset` `{token, password}` | Email reset link · set new password |
| `POST auth/password` `{current, password}` | Change password (allowed before the first change) |
| `POST auth/logout` · `GET me` | Sign out · current account |
| `GET sessions` · `POST sessions/revoke-others` | Your sessions |
| `GET dashboard` | Headline numbers, live, 14-day trend, recent activity |
| `GET analytics?from=YYYY-MM-DD&to=YYYY-MM-DD` | Full report for a date range |
| `GET live` | Active visitors right now |
| `GET messages?status=` · `POST messages/<id>` `{status}` · `DELETE messages/<id>` | Contact messages |
| `GET audit?action=&q=&before=<id>` | Activity log (100 per page) |
| `GET users` · `POST users` · `POST users/<id>` | Admin users (owner only) |

Public: `POST /api/a/collect` — the analytics beacon.

## Database

Schema: `d1/migrations/0001_admin_analytics.sql` (tables `admin_user`, `admin_session`, `admin_reset`,
`rate_limit`, `audit_log`, `an_visitor`, `an_session`, `an_pageview`, `an_live`, `contact_message`,
with indexes on time and status columns). Apply new migrations with:

```powershell
npx wrangler d1 migrations apply portfolio --remote
```

## Analytics methodology

- **Visitor**: a random id in the browser's localStorage. No cookies, no fingerprinting, no third parties.
- **Session**: a random id in sessionStorage; a new one starts after 30 minutes without activity.
- **Page view**: one per page load. **Heartbeat**: every 30 s while the tab is visible.
- **Live**: a session is active for 100 s after its last page view or heartbeat; leaving the page removes it.
- **New vs returning**: a session is "new" when its visitor id has never been seen before.
- **Session duration**: last activity − session start (accurate to ~30 s thanks to heartbeats).
- **Bounce**: one page view and under 10 s of activity.
- **Source**: `utm_source` if present, otherwise the referrer (search engines, social networks, GitHub, other sites) or Direct.
- **Country**: Cloudflare's approximate network location. **Device/browser**: from the user agent.
- Not counted: bots and headless browsers, /admin and /api pages, Do Not Track and Global Privacy Control.
- Days are Dhaka days (UTC+6). Raw page views older than 400 days are pruned.
- Numbers start from the day this was deployed (31 December 2026); there is no earlier history.

## Environment

| Name | Where | Purpose |
|---|---|---|
| `DB` | `wrangler.toml` (D1 binding) | Admin + analytics database `portfolio` |
| `RESEND_API_KEY` | Pages secret | Emails: contact form, password resets |
| `CONTACT_TO`, `CONTACT_FROM` | Pages variables (optional) | Recipient / sender |
| `FREELANCE`, `CONTACT_RATE_LIMIT` | `wrangler.toml` (KV) | Freelancing data, contact rate limit |

Password-reset emails reach any admin address only after a domain is verified in Resend; with the
default sender they reach only the Resend account owner (`mdnahiduzzamandipu@gmail.com`).

## Tests

`node --test tests/` runs the Functions against a real SQLite database built from `d1/migrations`
(first sign-in and forced change, lockout, rate limits, CSRF, reset, roles, messages, analytics), and
`python manage.py test` covers the Django site.

Local: `npx wrangler d1 migrations apply portfolio --local`, `node tools/provision-admin.mjs --local`,
then `npx wrangler pages dev dist --d1 DB=5afbb887-8aef-4775-809f-eb973ee39fa8 --kv FREELANCE --kv CONTACT_RATE_LIMIT`.
