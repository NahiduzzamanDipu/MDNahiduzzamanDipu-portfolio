/**
 * Shared code for the freelancing features (Cloudflare Pages Functions).
 *
 * Storage is the FREELANCE Workers KV namespace — no database:
 *   catalog                     admin edits to projects + services (absent = the defaults baked into the build)
 *   review:<id>                 every submitted review, any status
 *   review-email:<sha>          one review per email address
 *   reviews:public              approved reviews, public fields only (what the page shows)
 *   inquiry:<id>                project inquiries
 *   media:<id>                  screenshots uploaded from the admin dashboard
 *   auth:link:<sha> / auth:session:<sha>   admin sign-in links (15 min) and sessions (7 days)
 *   rl:<bucket>:<ip>            rate-limit counters
 *
 * Secrets stay in Cloudflare: RESEND_API_KEY (email), optional CONTACT_TO / CONTACT_FROM.
 */

export const OWNER_DEFAULT = "mdnahiduzzamandipu@gmail.com";
export const FROM_DEFAULT = "Portfolio <onboarding@resend.dev>";
export const MAX_BODY = 40000;
export const MIN_FILL_MS = 2500;

const CONTROL = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g;
export const EMAIL = /^[^\s@<>"',;]+@[^\s@<>"',;]+\.[^\s@<>"',;]{2,}$/;

export const json = (status, body, headers = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...headers },
  });

export const oneLine = (v) => String(v ?? "").replace(CONTROL, " ").replace(/\s+/g, " ").trim();
export const multiLine = (v) =>
  String(v ?? "").replace(CONTROL, " ").replace(/\r\n?/g, "\n").replace(/\n{4,}/g, "\n\n\n").trim();
export const escapeHtml = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

export const owner = (env) => (env.CONTACT_TO || OWNER_DEFAULT).toLowerCase();
export const clientIp = (request) => request.headers.get("CF-Connecting-IP") || "";

/** Browsers send Origin on every cross-site POST; refuse any that isn't this site. */
export function sameOrigin(request) {
  const origin = request.headers.get("Origin");
  if (!origin) return true;
  try {
    return new URL(origin).host === new URL(request.url).host;
  } catch {
    return false;
  }
}

export async function readBody(request) {
  const length = parseInt(request.headers.get("Content-Length") || "0", 10);
  if (length > MAX_BODY) throw new Error("too large");
  const type = request.headers.get("Content-Type") || "";
  if (type.includes("application/json")) return await request.json();
  if (type.includes("multipart/form-data") || type.includes("application/x-www-form-urlencoded")) {
    return Object.fromEntries(await request.formData());
  }
  throw new Error("unsupported content type");
}

/** Hidden field filled in, or the form sent faster than a person can type. */
export function isSpamTrap(raw) {
  const elapsed = parseInt(raw.elapsed || "", 10);
  return Boolean(oneLine(raw.website)) || (Number.isFinite(elapsed) && elapsed < MIN_FILL_MS);
}

export function randomToken(bytes = 32) {
  const a = crypto.getRandomValues(new Uint8Array(bytes));
  return btoa(String.fromCharCode(...a)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export async function sha256(text) {
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** Sortable id: newest first when listed in reverse. */
export function newId() {
  return `${Date.now().toString(36).padStart(9, "0")}-${randomToken(6)}`;
}

/** Fixed-window counter. Returns true when the limit is already reached. */
export async function rateLimited(kv, bucket, ip, limit, windowSeconds) {
  if (!kv || !ip) return false;
  const key = `rl:${bucket}:${ip}`;
  const count = parseInt((await kv.get(key)) || "0", 10);
  if (count >= limit) return true;
  await kv.put(key, String(count + 1), { expirationTtl: Math.max(60, windowSeconds) });
  return false;
}

export function formatWhen(date) {
  const dhaka = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Dhaka", weekday: "short", day: "numeric", month: "long", year: "numeric",
    hour: "2-digit", minute: "2-digit", hour12: false,
  }).format(date);
  return `${dhaka} (Dhaka, UTC+6) · ${date.toISOString().replace(/\.\d+Z$/, "Z")}`;
}

export function formatDate(iso) {
  try {
    return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Dhaka" })
      .format(new Date(iso));
  } catch {
    return "";
  }
}

/**
 * Sends through Resend. Returns { ok, status, detail }.
 * With Resend's default sender (onboarding@resend.dev) mail only reaches the account owner's own address;
 * sending to anyone else needs a domain verified in Resend (then set CONTACT_FROM).
 */
export async function sendEmail(env, { to, subject, html, text, replyTo, idempotencyKey }) {
  if (!env.RESEND_API_KEY) return { ok: false, status: 0, detail: "RESEND_API_KEY is not set" };
  const headers = { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json" };
  if (idempotencyKey) headers["Idempotency-Key"] = idempotencyKey;
  try {
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers,
      body: JSON.stringify({
        from: env.CONTACT_FROM || FROM_DEFAULT,
        to: [to],
        subject: oneLine(subject).slice(0, 200),
        html,
        text,
        ...(replyTo ? { reply_to: replyTo } : {}),
      }),
    });
    if (r.ok) return { ok: true, status: r.status, detail: "" };
    return { ok: false, status: r.status, detail: (await r.text().catch(() => "")).slice(0, 300) };
  } catch (err) {
    return { ok: false, status: 0, detail: String(err).slice(0, 300) };
  }
}

/* ------------------------------------------------------------------ email layout */

/** One Atelier-styled email: eyebrow, title, labelled rows, optional long text, optional button, footnote rows. */
export function emailLayout({ eyebrow, title, subtitle = "", rows = [], blocks = [], button = null, foot = [], note = "" }) {
  const row = ([k, v, isEmail], small) =>
    `<tr><td style="padding:7px 18px 7px 0;color:#6B6158;font-size:${small ? 12 : 13}px;white-space:nowrap;vertical-align:top">${escapeHtml(k)}</td>` +
    `<td style="padding:7px 0;color:#1C1714;font-size:${small ? 12 : 15}px;word-break:break-word">` +
    (isEmail ? `<a href="mailto:${escapeHtml(v)}" style="color:#5E1A26">${escapeHtml(v)}</a>` : escapeHtml(v)) + `</td></tr>`;
  const block = ([label, body]) =>
    `<tr><td style="padding:10px 28px 4px">` +
    `<div style="font:600 11px/1.4 Arial,sans-serif;letter-spacing:.14em;text-transform:uppercase;color:#7A5D31;margin-bottom:8px">${escapeHtml(label)}</div>` +
    `<div style="white-space:pre-wrap;font:15px/1.6 Arial,sans-serif;color:#1C1714;border-left:3px solid #A8844E;padding:2px 0 2px 14px">${escapeHtml(body)}</div>` +
    `</td></tr>`;
  return `<!doctype html><html><body style="margin:0;padding:24px 12px;background:#F5F0E6">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:620px;margin:0 auto;background:#FBF8F2;border:1px solid #E4DCCB;font-family:Georgia,'Times New Roman',serif">
<tr><td style="padding:22px 28px;background:#1C1714;color:#F5F0E6">
<div style="font:600 11px/1.4 Arial,sans-serif;letter-spacing:.14em;text-transform:uppercase;color:#D9BC86">${escapeHtml(eyebrow)}</div>
<div style="font-size:24px;line-height:1.25;margin-top:6px">${escapeHtml(title)}</div>
${subtitle ? `<div style="font:14px/1.4 Arial,sans-serif;color:#D9BC86;margin-top:4px">${escapeHtml(subtitle)}</div>` : ""}
</td></tr>
${rows.length ? `<tr><td style="padding:22px 28px 6px;font-family:Arial,sans-serif"><table role="presentation" cellpadding="0" cellspacing="0" style="border-collapse:collapse;width:100%">${rows.map((r) => row(r)).join("")}</table></td></tr>` : ""}
${blocks.filter(([, b]) => b).map(block).join("")}
${button ? `<tr><td style="padding:22px 28px"><a href="${escapeHtml(button.href)}" style="display:inline-block;background:#5E1A26;color:#FBF8F2;text-decoration:none;font:600 14px/1 Arial,sans-serif;padding:13px 20px">${escapeHtml(button.label)}</a>${note ? `<div style="font:12px/1.5 Arial,sans-serif;color:#6B6158;margin-top:8px">${escapeHtml(note)}</div>` : ""}</td></tr>` : ""}
${foot.length ? `<tr><td style="padding:14px 28px 20px;border-top:1px solid #E4DCCB;font-family:Arial,sans-serif"><table role="presentation" cellpadding="0" cellspacing="0" style="border-collapse:collapse">${foot.map((r) => row(r, true)).join("")}</table></td></tr>` : ""}
</table></body></html>`;
}

export function emailText(title, rows = [], blocks = [], foot = [], tail = "") {
  const pad = (k) => `${k}:`.padEnd(14);
  return [
    title, "",
    ...rows.map(([k, v]) => `${pad(k)}${v}`),
    ...blocks.filter(([, b]) => b).flatMap(([label, body]) => ["", label, "-".repeat(label.length), body]),
    "",
    ...foot.map(([k, v]) => `${pad(k)}${v}`),
    ...(tail ? ["", tail] : []),
  ].join("\n");
}

export function requestMeta(request) {
  let page = "";
  try { page = new URL(request.headers.get("Referer") || "").pathname; } catch { /* none */ }
  return [
    ["Submitted", formatWhen(new Date())],
    ...(page ? [["Page", `${new URL(request.url).host}${page}`]] : []),
    ...(request.cf?.country ? [["Country", request.cf.country]] : []),
    ...(request.headers.get("User-Agent") ? [["Browser", oneLine(request.headers.get("User-Agent")).slice(0, 160)]] : []),
  ];
}

/* ------------------------------------------------------------------ validation */

/** rules: { field: [min, max, multiline?] }. Returns { data, errors }. */
export function validateFields(raw, rules) {
  const data = {};
  const errors = {};
  for (const [field, [min, max, multi]] of Object.entries(rules)) {
    const value = multi ? multiLine(raw[field]) : oneLine(raw[field]);
    data[field] = value;
    const n = value.length;
    if (n === 0 && min > 0) errors[field] = ["This field is required."];
    else if (n > 0 && n < min) errors[field] = [`Please write at least ${min} characters.`];
    else if (n > max) errors[field] = [`Please keep this under ${max} characters.`];
  }
  return { data, errors };
}

export function checkEmail(data, errors) {
  data.email = (data.email || "").toLowerCase();
  if (!data.email) errors.email = ["This field is required."];
  else if (data.email.length > 200 || !EMAIL.test(data.email)) errors.email = ["Enter a valid email address."];
}

/* ------------------------------------------------------------------ catalog */

export async function loadCatalog(env, request) {
  const kv = env.FREELANCE;
  if (kv) {
    const stored = await kv.get("catalog");
    if (stored) {
      try { return { catalog: JSON.parse(stored), source: "admin" }; } catch { /* fall back */ }
    }
  }
  try {
    const r = await env.ASSETS.fetch(new URL("/freelancing/catalog.json", request.url));
    if (r.ok) return { catalog: await r.json(), source: "default" };
  } catch { /* no assets binding in tests */ }
  return { catalog: { services: [], projects: [] }, source: "empty" };
}

const GROUPS = ["completed", "ongoing", "personal"];
const STATUSES = ["completed", "active", "in-development", "maintenance"];
/** Icons a service may use: names in templates/partials/icons.html. Empty = the default for its slug. */
export const SERVICE_ICON_CHOICES = ["layout", "server", "briefcase", "cpu", "plug", "wrench", "code", "eye", "graduation", "send", "lock", "github"];
const safeUrl = (v) => {
  const s = oneLine(v);
  if (!s) return "";
  if (s.startsWith("/") && !s.startsWith("//")) return s.slice(0, 500);
  try {
    const u = new URL(s);
    return u.protocol === "https:" || u.protocol === "http:" ? u.href.slice(0, 500) : "";
  } catch {
    return "";
  }
};
const lines = (v, max = 20, len = 400) =>
  (Array.isArray(v) ? v : String(v ?? "").split("\n")).map(oneLine).filter(Boolean).slice(0, max).map((s) => s.slice(0, len));
const slugify = (s) => oneLine(s).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60);

/** Cleans a catalog sent from the admin dashboard. Throws Error(message) when it can't be used. */
export function sanitizeCatalog(input) {
  if (!input || typeof input !== "object") throw new Error("Catalog must be an object.");
  const projects = Array.isArray(input.projects) ? input.projects : [];
  const services = Array.isArray(input.services) ? input.services : [];
  if (projects.length > 60 || services.length > 20) throw new Error("Too many items.");
  const seen = new Set();
  const unique = (slug, fallback) => {
    let s = slug || fallback || "item";
    while (seen.has(s)) s += "-2";
    seen.add(s);
    return s;
  };
  const cleanProjects = projects.map((p, i) => {
    const name = oneLine(p.name).slice(0, 120);
    if (!name) throw new Error(`Project ${i + 1} needs a name.`);
    return {
      slug: unique(slugify(p.slug || name), `project-${i + 1}`),
      name,
      group: GROUPS.includes(p.group) ? p.group : "personal",
      status: STATUSES.includes(p.status) ? p.status : "completed",
      kind: oneLine(p.kind).slice(0, 60),
      client: oneLine(p.client).slice(0, 120),
      year: oneLine(p.year).slice(0, 20),
      brief: oneLine(p.brief).slice(0, 170),
      overview: multiLine(p.overview).slice(0, 1500),
      objectives: lines(p.objectives),
      problems: lines(p.problems),
      features: lines(p.features),
      building: lines(p.building),
      stack: lines(Array.isArray(p.stack) ? p.stack : String(p.stack ?? "").split(","), 30, 60),
      timeline: oneLine(p.timeline).slice(0, 120),
      progress: oneLine(p.progress).slice(0, 160),
      expected: oneLine(p.expected).slice(0, 80),
      live: safeUrl(p.live),
      live_label: oneLine(p.live_label).slice(0, 60),
      github: safeUrl(p.github),
      case_study: safeUrl(p.case_study),
      images: (Array.isArray(p.images) ? p.images : []).slice(0, 8).map((im) => ({
        src: safeUrl(im?.src),
        alt: oneLine(im?.alt).slice(0, 200),
        w: Math.max(0, Math.min(8000, parseInt(im?.w, 10) || 0)),
        h: Math.max(0, Math.min(8000, parseInt(im?.h, 10) || 0)),
      })).filter((im) => im.src),
      featured: Boolean(p.featured),
      visible: p.visible !== false,
    };
  });
  seen.clear();
  const cleanServices = services.map((s, i) => {
    const title = oneLine(s.title).slice(0, 120);
    if (!title) throw new Error(`Service ${i + 1} needs a title.`);
    return {
      slug: unique(slugify(s.slug || title), `service-${i + 1}`),
      title,
      summary: multiLine(s.summary).slice(0, 800),
      offers: lines(s.offers),
      delivers: lines(s.delivers),
      tech: lines(Array.isArray(s.tech) ? s.tech : String(s.tech ?? "").split(","), 30, 60),
      cta: oneLine(s.cta).slice(0, 60) || "Discuss Project",
      icon: SERVICE_ICON_CHOICES.includes(s.icon) ? s.icon : "",
      visible: s.visible !== false,
    };
  });
  return { version: 1, updated: new Date().toISOString(), projects: cleanProjects, services: cleanServices };
}

/* ------------------------------------------------------------------ reviews */

export const REVIEW_RULES = {
  name: [2, 80],
  email: [3, 200],
  service: [2, 120],
  title: [3, 100],
  body: [30, 2000, true],
  project_info: [0, 300, true],
};

export function publicReview(r) {
  return {
    id: r.id,
    rating: r.rating,
    name: r.name,
    title: r.title,
    body: r.body,
    service: r.service,
    created: r.created,
    verified_client: Boolean(r.verified_client),
    featured: Boolean(r.featured),
  };
}

/** Rebuilds the list the public page reads: approved and email-confirmed only, newest first. */
export async function rebuildPublicReviews(kv) {
  const all = await listRecords(kv, "review:");
  const approved = all
    .filter((r) => r.status === "approved" && r.email_verified)
    .sort((a, b) => String(b.created).localeCompare(String(a.created)))
    .map(publicReview);
  await kv.put("reviews:public", JSON.stringify(approved));
  return approved;
}

export function reviewStats(reviews) {
  const dist = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
  let sum = 0;
  for (const r of reviews) {
    const n = Math.min(5, Math.max(1, parseInt(r.rating, 10) || 0));
    dist[n] += 1;
    sum += n;
  }
  const count = reviews.length;
  return { count, average: count ? Math.round((sum / count) * 10) / 10 : 0, distribution: dist };
}

export async function listRecords(kv, prefix, limit = 1000) {
  const out = [];
  let cursor;
  do {
    const page = await kv.list({ prefix, cursor, limit: Math.min(1000, limit) });
    const values = await Promise.all(page.keys.map((k) => kv.get(k.name)));
    for (const v of values) {
      if (!v) continue;
      try { out.push(JSON.parse(v)); } catch { /* skip */ }
    }
    cursor = page.list_complete ? undefined : page.cursor;
  } while (cursor && out.length < limit);
  return out;
}

/* ------------------------------------------------------------------ admin auth */

export const SESSION_COOKIE = "fl_admin";
export const SESSION_SECONDS = 7 * 24 * 3600;

export function readCookie(request, name) {
  const header = request.headers.get("Cookie") || "";
  for (const part of header.split(";")) {
    const [k, ...rest] = part.trim().split("=");
    if (k === name) return rest.join("=");
  }
  return "";
}

export async function adminSession(env, request) {
  const kv = env.FREELANCE;
  const token = readCookie(request, SESSION_COOKIE);
  if (!kv || !token || token.length < 30) return null;
  const raw = await kv.get(`auth:session:${await sha256(token)}`);
  if (!raw) return null;
  try { return JSON.parse(raw); } catch { return null; }
}

export function sessionCookie(token, maxAge = SESSION_SECONDS) {
  return `${SESSION_COOKIE}=${token}; Path=/api/freelance/admin; HttpOnly; Secure; SameSite=Strict; Max-Age=${maxAge}`;
}

/* ------------------------------------------------------------------ inquiry options (keep in step with portfolio/freelance.py) */

export const BUDGETS = {
  "under-300": "Under US$300",
  "300-1000": "US$300 – 1,000",
  "1000-3000": "US$1,000 – 3,000",
  "3000-plus": "Over US$3,000",
  discuss: "Not sure yet — let's discuss",
};
export const TIMELINES = {
  asap: "As soon as possible",
  "1-month": "Within a month",
  "1-3-months": "1 – 3 months",
  "3-plus-months": "More than 3 months",
  flexible: "Flexible",
};
export const PROJECT_TYPES = {
  website: "Custom website",
  django: "Python & Django application",
  "business-software": "Custom business software",
  ml: "Machine learning solution",
  integration: "API & system integration",
  maintenance: "Website maintenance & improvement",
  other: "Something else",
};
