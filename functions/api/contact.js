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

function compose(d) {
  const label = OPPORTUNITIES[d.opportunity];
  const lines = [
    `New message from your portfolio contact form`,
    ``,
    `Name:        ${d.name}`,
    `Email:       ${d.email}`,
    `Opportunity: ${label}`,
    d.company ? `Company:     ${d.company}` : null,
    `Subject:     ${d.subject}`,
    ``,
    d.message,
    ``,
    `— Reply to this email to answer ${d.name} directly.`,
  ].filter((l) => l !== null);
  const rows = [["Name", d.name], ["Email", d.email], ["Opportunity", label], ...(d.company ? [["Company", d.company]] : []), ["Subject", d.subject]];
  const html =
    `<div style="font-family:system-ui,sans-serif;font-size:15px;line-height:1.55;color:#111">` +
    `<p style="color:#666;margin:0 0 12px">New message from your portfolio contact form</p>` +
    `<table style="border-collapse:collapse;margin-bottom:16px">` +
    rows.map(([k, v]) => `<tr><td style="padding:2px 16px 2px 0;color:#666">${k}</td><td>${escapeHtml(v)}</td></tr>`).join("") +
    `</table><div style="white-space:pre-wrap;border-left:3px solid #ff6a33;padding-left:12px">${escapeHtml(d.message)}</div></div>`;
  return { subject: `[Portfolio] ${label}: ${d.subject}`.slice(0, 200), text: lines.join("\n"), html };
}

export async function onRequest(context) {
  const { request, env } = context;

  if (request.method !== "POST") {
    return json(405, { ok: false, message: "Use POST." });
  }

  // Same-origin only: browsers always send Origin on a cross-site POST.
  const origin = request.headers.get("Origin");
  if (origin && new URL(origin).host !== new URL(request.url).host) {
    return json(403, { ok: false, message: "Forbidden." });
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

  const mail = compose(data);
  let response;
  try {
    response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: env.CONTACT_FROM || DEFAULT_FROM, to: [to], reply_to: data.email, ...mail }),
    });
  } catch (err) {
    console.error("contact: Resend request failed", err);
    return json(502, { ok: false, message: `Couldn't send right now. Please email ${to} directly.` });
  }
  if (!response.ok) {
    console.error("contact: Resend returned", response.status, await response.text().catch(() => ""));
    return json(502, { ok: false, message: `Couldn't send right now. Please email ${to} directly.` });
  }

  const first = data.name.split(" ")[0];
  return json(200, { ok: true, message: `Thanks, ${first} — your message has been sent. I'll reply to ${data.email} soon.` });
}
