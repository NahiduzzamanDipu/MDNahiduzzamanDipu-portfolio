# Deployment — quick reference

Full, step-by-step instructions (account creation, email, Search Console, custom domain) are in
[PORTFOLIO_SETUP_GUIDE.md](PORTFOLIO_SETUP_GUIDE.md) §9–§15. This page is the short version.

## Recommended: Cloudflare Pages (free, static)

```powershell
npx wrangler login                                                     # once; opens your browser
npx wrangler pages project create mdnahiduzzaman-dipu --production-branch main   # once
.venv\Scripts\python manage.py build_site                              # uses SITE_URL from .env
npx wrangler pages deploy dist --project-name mdnahiduzzaman-dipu --branch main
npx wrangler pages secret put RESEND_API_KEY --project-name mdnahiduzzaman-dipu  # once, then deploy again
```

Run the commands from the project folder so `functions/` (the contact form backend) is deployed with `dist/`.
The dashboard's drag-and-drop upload does not include Functions.

What `build_site` produces: HTML for every page, `404.html`, `robots.txt`, `sitemap.xml`, `image-sitemap.xml`,
content-hashed assets under `static/` (cached for a year), `_headers` (HSTS, CSP, nosniff, frame and referrer
policies) and `_redirects`. It stops with an error if any page would contain a local address or a broken asset link.

### Checklist after deploying

- [ ] `https://<project>.pages.dev/` loads over HTTPS; a case study and `/work/thesis-vision/` (→ 301) work
- [ ] `/robots.txt` and `/sitemap.xml` show the `pages.dev` address, not `localhost`
- [ ] The contact form shows a success message and the email arrives in Gmail (check Spam the first time)
- [ ] The share preview looks right at <https://www.opengraph.xyz>
- [ ] Search Console verified, both sitemaps submitted

## Alternative: Render (runs Django itself)

Only needed for features a static host can't run: the admin on the live site, the server-side contact form
with SMTP, or the AI assistant. `render.yaml` + `build.sh` are ready: Render dashboard → New → Blueprint → connect the
repository. Set `SITE_URL` to the `https://<name>.onrender.com` address it gives you, plus `EMAIL_*` secrets for mail.
The free plan sleeps after ~15 idle minutes (slow first load) and its disk is reset on each deploy.

## Django CMS (optional dynamic backend)

The static Pages deployment remains the live fallback until the private source repository is connected to Render, PostgreSQL/R2/Resend credentials are configured, and the owner OTP flow has been tested. Follow section 19 of `PORTFOLIO_SETUP_GUIDE.md`. Set Cloudflare Pages `CMS_ORIGIN` only after the backend passes those checks. Do not configure credentials or enable the proxy before that point.
