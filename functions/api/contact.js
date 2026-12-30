/**
 * POST /api/contact — Cloudflare Pages Function.
 *
 * Receives the portfolio contact form and emails it to you through Resend
 * (https://resend.com, free tier). Secrets live in Cloudflare, never in the page:
 *
 *   RESEND_API_KEY        required  — Resend API key (re_…)
 *   CONTACT_TO            optional  — recipient, default mdnahiduzzamandipu@gmail.com
 *   CONTACT_FROM          optional  — sender, default "Portfolio Contact <onboarding@resend.dev>"
 *   TURNSTILE_SECRET_KEY  optional  — enables Cloudflare Turnstile verification
 *   CONTACT_RATE_LIMIT    optional  — KV namespace binding; enables 5 messages / 10 min per IP
 *                                     and blocks identical resubmissions for 10 min
 *
 * Validation rules match portfolio/forms.py.
 */

const DEFAULT_TO = "mdnahiduzzamandipu@gmail.com";
const DEFAULT_FROM = "Portfolio Contact <onboarding@resend.dev>";
const MAX_BODY = 20000; // bytes
const MIN_FILL_MS = 2500;
const RATE = { limit: 5, windowSeconds: 600 };
const OPPORTUNITIES = {
  job: "Job Opportunity",
  internship: "Internship",
  freelance: "Freelance Project",
  collaboration: "Technical Collaboration",
  general: "General Inquiry",
};
const LIMITS = { name: [2, 120], subject: [3, 160], company: [0, 160], message: [20, 4000] };
const EMAIL = /^[^\s@<>"',;]+@[^\s@<>"',;]+\.[^\s@<>"',;]{2,}$/;
const CONTROL = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g;

const json = (status, body) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
  });

const oneLine = (v) => String(v ?? "").replace(CONTROL, " ").replace(/\s+/g, " ").trim();
const multiLine = (v) => String(v ?? "").replace(CONTROL, " ").replace(/\r\n?/g, "\n").trim();
const escapeHtml = (s) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

export function validate(raw) {
  const data = {
    name: oneLine(raw.name),
    email: oneLine(raw.email).toLowerCase(),
    subject: oneLine(raw.subject),
    opportunity: oneLine(raw.opportunity),
    company: oneLine(raw.company),
    message: multiLine(raw.message),
  };
  const errors = {};
  for (const [field, [min, max]] of Object.entries(LIMITS)) {
    const n = data[field].length;
    if (n === 0 && min > 0) errors[field] = ["This field is required."];
    else if (n < min) errors[field] = [`Please write at least ${min} characters.`];
    else if (n > max) errors[field] = [`Please keep this under ${max} characters.`];
  }
  if (!data.email) errors.email = ["This field is required."];
  else if (data.email.length > 200 || !EMAIL.test(data.email)) errors.email = ["Enter a valid email address."];
  if (!OPPORTUNITIES[data.opportunity]) errors.opportunity = ["Choose an opportunity type."];
  return { data, errors };
}

async function readBody(request) {
  const type = request.headers.get("Content-Type") || "";
  if (type.includes("application/json")) return await request.json();
  if (type.includes("multipart/form-data") || type.includes("application/x-www-form-urlencoded")) {
    return Object.fromEntries(await request.formData());
  }
  throw new Error("unsupported content type");
}

async function rateLimited(env, ip) {
  const kv = env.CONTACT_RATE_LIMIT;
  if (!kv || !ip) return false;
  const key = `contact:${ip}`;
  const count = parseInt((await kv.get(key)) || "0", 10);
  if (count >= RATE.limit) return true;
  await kv.put(key, String(count + 1), { expirationTtl: RATE.windowSeconds });
  return false;
}

async function turnstileOk(env, token, ip) {
  if (!env.TURNSTILE_SECRET_KEY) return true;
  if (!token) return false;
  const form = new FormData();
  form.append("secret", env.TURNSTILE_SECRET_KEY);
  form.append("response", token);
  if (ip) form.append("remoteip", ip);
  const r = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", { method: "POST", body: form });
  const out = await r.json().catch(() => ({}));
  return out.success === true;
}

/** Same text + email within the window counts as a duplicate (double click, resubmit, refresh). */
async function fingerprint(d) {
  const bytes = new TextEncoder().encode(`${d.email}\n${d.subject}\n${d.message}`);
  const hash = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, "0")).join("").slice(0, 40);
}

function formatWhen(date) {
  const dhaka = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Dhaka", weekday: "short", day: "numeric", month: "long", year: "numeric",
    hour: "2-digit", minute: "2-digit", hour12: false,
  }).format(date);
  return `${dhaka} (Dhaka, UTC+6) · ${date.toISOString().replace(/\.\d+Z$/, "Z")}`;
}

/** Builds the notification email: every submitted field, plus when and where it was sent from. */
export function compose(d, meta = {}) {
  const label = OPPORTUNITIES[d.opportunity];
  const when = formatWhen(meta.date || new Date());
  const fields = [
    ["Full name", d.name],
    ["Email", d.email],
    ["Opportunity", label],
    ["Company", d.company || "—"],
    ["Subject", d.subject],
  ];
  const extra = [
    ["Submitted", when],
    ...(meta.page ? [["Page", meta.page]] : []),
    ...(meta.country ? [["Country", meta.country]] : []),
    ...(meta.userAgent ? [["Browser", meta.userAgent]] : []),
  ];
  const pad = (k) => `${k}:`.padEnd(13);
  const text = [
    `New portfolio inquiry`,
    ``,
    ...fields.map(([k, v]) => `${pad(k)}${v}`),
    ``,
    `Message`,
    `-------`,
    d.message,
    ``,
    ...extra.map(([k, v]) => `${pad(k)}${v}`),
    ``,
    `Reply to this email to answer ${d.name} directly (${d.email}).`,
  ].join("\n");

  const reply = `mailto:${encodeURIComponent(d.email)}?subject=${encodeURIComponent(`Re: ${d.subject}`)}`;
  const row = ([k, v], small) =>
    `<tr><td style="padding:7px 18px 7px 0;color:#6B6158;font-size:${small ? 12 : 13}px;white-space:nowrap;vertical-align:top">${k}</td>` +
    `<td style="padding:7px 0;color:#1C1714;font-size:${small ? 12 : 15}px;word-break:break-word">${k === "Email" ? `<a href="mailto:${escapeHtml(v)}" style="color:#5E1A26">${escapeHtml(v)}</a>` : escapeHtml(v)}</td></tr>`;
  const html = `<!doctype html><html><body style="margin:0;padding:24px 12px;background:#F5F0E6">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;margin:0 auto;background:#FBF8F2;border:1px solid #E4DCCB;font-family:Georgia,'Times New Roman',serif">
<tr><td style="padding:22px 28px;background:#1C1714;color:#F5F0E6">
<div style="font:600 11px/1.4 Arial,sans-serif;letter-spacing:.14em;text-transform:uppercase;color:#D9BC86">Portfolio · new inquiry</div>
<div style="font-size:24px;line-height:1.25;margin-top:6px">${escapeHtml(d.name)}</div>
<div style="font:14px/1.4 Arial,sans-serif;color:#D9BC86;margin-top:4px">${escapeHtml(label)}${d.company ? ` · ${escapeHtml(d.company)}` : ""}</div>
</td></tr>
<tr><td style="padding:22px 28px 6px;font-family:Arial,sans-serif">
<table role="presentation" cellpadding="0" cellspacing="0" style="border-collapse:collapse;width:100%">${fields.map((f) => row(f)).join("")}</table>
</td></tr>
<tr><td style="padding:10px 28px 4px">
<div style="font:600 11px/1.4 Arial,sans-serif;letter-spacing:.14em;text-transform:uppercase;color:#7A5D31;margin-bottom:8px">Message</div>
<div style="white-space:pre-wrap;font:15px/1.6 Arial,sans-serif;color:#1C1714;border-left:3px solid #A8844E;padding:2px 0 2px 14px">${escapeHtml(d.message)}</div>
</td></tr>
<tr><td style="padding:22px 28px">
<a href="${escapeHtml(reply)}" style="display:inline-block;background:#5E1A26;color:#FBF8F2;text-decoration:none;font:600 14px/1 Arial,sans-serif;padding:13px 20px">Reply to ${escapeHtml(d.name.split(" ")[0])}</a>
<div style="font:12px/1.5 Arial,sans-serif;color:#6B6158;margin-top:8px">Or just press Reply: it goes to ${escapeHtml(d.email)}.</div>
</td></tr>
<tr><td style="padding:14px 28px 20px;border-top:1px solid #E4DCCB;font-family:Arial,sans-serif">
<table role="presentation" cellpadding="0" cellspacing="0" style="border-collapse:collapse">${extra.map((f) => row(f, true)).join("")}</table>
</td></tr>
</table></body></html>`;
  return { subject: `New Portfolio Inquiry — ${d.name}`.slice(0, 200), text, html };
}

/** Keeps a copy in the admin panel (D1). Never blocks or breaks the reply to the visitor. */
async function saveMessage(env, request, d, emailed) {
  if (!env.DB) return;
  try {
    let page = "";
    try { page = new URL(request.headers.get("Referer") || "").pathname; } catch { /* none */ }
    await env.DB.prepare(
      "INSERT INTO contact_message (created_at, name, email, company, opportunity, subject, message, status, emailed, country, page) VALUES (?, ?, ?, ?, ?, ?, ?, 'unread', ?, ?, ?)")
      .bind(new Date().toISOString(), d.name, d.email, d.company, OPPORTUNITIES[d.opportunity] || d.opportunity, d.subject, d.message,
            emailed ? 1 : 0, request.cf?.country || "", page.slice(0, 200)).run();
  } catch (err) {
    console.error("contact: saving to D1 failed", err);
  }
}

export async function onRequest(context) {
  const { request, env } = context;

  if (request.method !== "POST") {
    return json(405, { ok: false, message: "Use POST." });
  }

  // Same-origin only: browsers always send Origin on a cross-site POST.
  const origin = request.headers.get("Origin");
  if (origin) {
    let sameHost = false;
    try { sameHost = new URL(origin).host === new URL(request.url).host; } catch { /* "null" or junk */ }
    if (!sameHost) return json(403, { ok: false, message: "Forbidden." });
  }

  const length = parseInt(request.headers.get("Content-Length") || "0", 10);
  if (length > MAX_BODY) return json(413, { ok: false, message: "That message is too large." });

  let raw;
  try {
    raw = await readBody(request);
  } catch {
    return json(400, { ok: false, message: "Invalid request." });
  }
  if (!raw || typeof raw !== "object") return json(400, { ok: false, message: "Invalid request." });

  // Spam traps: hidden field filled in, or the form submitted faster than a person can type.
  // Answer as if it worked, so bots learn nothing.
  const elapsed = parseInt(raw.elapsed || "", 10);
  if (oneLine(raw.website) || (Number.isFinite(elapsed) && elapsed < MIN_FILL_MS)) {
    return json(200, { ok: true, message: "Thanks — your message has been sent." });
  }

  const { data, errors } = validate(raw);
  if (Object.keys(errors).length) {
    return json(400, { ok: false, message: "Please check the highlighted fields.", errors });
  }

  const ip = request.headers.get("CF-Connecting-IP") || "";
  if (await rateLimited(env, ip)) {
    return json(429, { ok: false, message: "Too many messages from your connection. Please try again in a few minutes." });
  }
  if (!(await turnstileOk(env, raw["cf-turnstile-response"], ip))) {
    return json(400, { ok: false, message: "Please complete the verification and try again." });
  }

  const to = env.CONTACT_TO || DEFAULT_TO;
  if (!env.RESEND_API_KEY) {
    console.error("contact: RESEND_API_KEY is not set");
    return json(503, { ok: false, message: `The form isn't connected yet. Please email ${to} directly.` });
  }

  const kv = env.CONTACT_RATE_LIMIT;
  const print = await fingerprint(data);
  if (kv && (await kv.get(`sent:${print}`))) {
    return json(409, { ok: false, duplicate: true, message: "This message was already sent a moment ago. No need to send it again." });
  }

  let page = "";
  try { page = new URL(request.headers.get("Referer") || "").pathname; } catch { /* no referer */ }
  const mail = compose(data, {
    date: new Date(),
    page: page ? `${new URL(request.url).host}${page}` : "",
    country: request.cf?.country || "",
    userAgent: oneLine(request.headers.get("User-Agent")).slice(0, 160),
  });
  let response;
  try {
    response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.RESEND_API_KEY}`,
        "Content-Type": "application/json",
        // Resend drops a repeat of the same key within 24 h, so a retried request can't send twice.
        "Idempotency-Key": `contact-${print}`,
      },
      body: JSON.stringify({ from: env.CONTACT_FROM || DEFAULT_FROM, to: [to], reply_to: data.email, ...mail }),
    });
  } catch (err) {
    console.error("contact: Resend request failed", err);
    await saveMessage(env, request, data, false);
    return json(502, { ok: false, message: `Couldn't send right now. Please email ${to} directly.` });
  }
  if (!response.ok) {
    console.error("contact: Resend returned", response.status, await response.text().catch(() => ""));
    await saveMessage(env, request, data, false);
    return json(502, { ok: false, message: `Couldn't send right now. Please email ${to} directly.` });
  }

  await saveMessage(env, request, data, true);
  if (kv) await kv.put(`sent:${print}`, "1", { expirationTtl: RATE.windowSeconds });
  const first = data.name.split(" ")[0];
  return json(200, { ok: true, message: `Thanks, ${first} — your message has been sent. I'll reply to ${data.email} soon.` });
}
