/**
 * /api/freelance/admin/* — the freelancing dashboard's API (page: /freelancing/admin/).
 *
 * Sign-in has no password: POST login with the owner's email → a one-time link (15 min) is emailed to
 * CONTACT_TO → GET auth?t=… sets an HttpOnly, Secure, SameSite=Strict session cookie (7 days) scoped to
 * this path. Every other route needs that session; every write also needs a same-origin request.
 */
import {
  SESSION_SECONDS, adminSession, clientIp, emailLayout, emailText, json, listRecords, loadCatalog, newId, oneLine,
  multiLine, owner, randomToken, rateLimited, rebuildPublicReviews, sameOrigin, sanitizeCatalog, sendEmail,
  sessionCookie, sha256, readCookie, SESSION_COOKIE,
} from "../../../../functions-lib/freelance.js";
import { VERIFY_DAYS } from "../review.js";

const LINK_SECONDS = 900;
const INQUIRY_STATUSES = ["new", "contacted", "converted", "closed"];
const IMAGE_TYPES = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" };
const MAX_IMAGE = 2.5 * 1024 * 1024;
const MAX_CATALOG = 400 * 1024;

const GENERIC_LOGIN = "If that is the owner's address, a sign-in link is on its way. It works once, for 15 minutes.";

async function login(request, env) {
  const kv = env.FREELANCE;
  if (await rateLimited(kv, "admin-login", clientIp(request), 5, 3600)) {
    return json(429, { ok: false, message: "Too many sign-in attempts. Try again in an hour." });
  }
  let body = {};
  try { body = await request.json(); } catch { /* empty */ }
  const email = oneLine(body.email).toLowerCase();
  if (email && email === owner(env)) {
    const token = randomToken();
    await kv.put(`auth:link:${await sha256(token)}`, JSON.stringify({ email, created: Date.now() }), { expirationTtl: LINK_SECONDS });
    const link = `${new URL(request.url).origin}/api/freelance/admin/auth?t=${encodeURIComponent(token)}`;
    const sent = await sendEmail(env, {
      to: owner(env),
      subject: "Your freelancing dashboard sign-in link",
      html: emailLayout({
        eyebrow: "Freelancing dashboard", title: "Sign in",
        subtitle: "This link works once and expires in 15 minutes.",
        button: { href: link, label: "Sign in to the dashboard" },
        note: "If you didn't ask to sign in, ignore this email — nobody can use the dashboard without this link.",
      }),
      text: emailText("Freelancing dashboard sign-in", [], [], [], `Sign in (one use, 15 minutes): ${link}`),
    });
    if (!sent.ok) {
      console.error("admin login: email failed", sent.status, sent.detail);
      return json(502, { ok: false, message: "The sign-in email couldn't be sent. Check that RESEND_API_KEY is set." });
    }
  }
  return json(200, { ok: true, message: GENERIC_LOGIN });
}

async function consumeLink(request, env) {
  const kv = env.FREELANCE;
  const url = new URL(request.url);
  const token = url.searchParams.get("t") || "";
  const fail = () => Response.redirect(`${url.origin}/freelancing/admin/?signin=expired`, 303);
  if (token.length < 30) return fail();
  const key = `auth:link:${await sha256(token)}`;
  const raw = await kv.get(key);
  if (!raw) return fail();
  await kv.delete(key);
  const session = randomToken();
  const { email } = JSON.parse(raw);
  await kv.put(`auth:session:${await sha256(session)}`, JSON.stringify({ email, created: new Date().toISOString() }),
    { expirationTtl: SESSION_SECONDS });
  return new Response(null, {
    status: 303,
    headers: { Location: `${url.origin}/freelancing/admin/`, "Set-Cookie": sessionCookie(session), "Cache-Control": "no-store" },
  });
}

async function logout(request, env) {
  const token = readCookie(request, SESSION_COOKIE);
  if (token) await env.FREELANCE.delete(`auth:session:${await sha256(token)}`);
  return json(200, { ok: true }, { "Set-Cookie": sessionCookie("", 0) });
}

/* ---------------------------------------------------------------- inquiries */

async function inquiries(request, env, id) {
  const kv = env.FREELANCE;
  if (request.method === "GET" && !id) {
    const items = (await listRecords(kv, "inquiry:")).sort((a, b) => String(b.created).localeCompare(String(a.created)));
    return json(200, { ok: true, items });
  }
  const key = `inquiry:${id}`;
  const raw = id && (await kv.get(key));
  if (!raw) return json(404, { ok: false, message: "Inquiry not found." });
  if (request.method === "DELETE") {
    await kv.delete(key);
    return json(200, { ok: true });
  }
  if (request.method === "POST") {
    const body = await request.json().catch(() => ({}));
    const item = JSON.parse(raw);
    if (body.status !== undefined) {
      if (!INQUIRY_STATUSES.includes(body.status)) return json(400, { ok: false, message: "Unknown status." });
      item.status = body.status;
      item[`${body.status}_at`] = new Date().toISOString();
    }
    if (body.note !== undefined) item.note = multiLine(body.note).slice(0, 2000);
    await kv.put(key, JSON.stringify(item));
    return json(200, { ok: true, item });
  }
  return json(405, { ok: false, message: "Method not allowed." });
}

/* ---------------------------------------------------------------- reviews */

async function reviews(request, env, id) {
  const kv = env.FREELANCE;
  if (request.method === "GET" && !id) {
    const items = (await listRecords(kv, "review:"))
      .map(({ verify_hash, ...rest }) => rest)
      .sort((a, b) => String(b.created).localeCompare(String(a.created)));
    return json(200, { ok: true, items });
  }
  const key = `review:${id}`;
  const raw = id && (await kv.get(key));
  if (!raw) return json(404, { ok: false, message: "Review not found." });
  if (request.method !== "POST") return json(405, { ok: false, message: "Method not allowed." });
  const { action } = await request.json().catch(() => ({}));
  const r = JSON.parse(raw);
  const now = new Date().toISOString();
  let extra = {};
  switch (action) {
    case "approve":
      if (!r.email_verified) {
        return json(409, { ok: false, message: "The reviewer hasn't confirmed their email address yet, so this review can't be published." });
      }
      Object.assign(r, { status: "approved", moderated_at: now });
      break;
    case "reject": Object.assign(r, { status: "rejected", featured: false, moderated_at: now }); break;
    case "hide": Object.assign(r, { status: "hidden", featured: false, moderated_at: now }); break;
    case "spam": Object.assign(r, { status: "spam", featured: false, moderated_at: now }); break;
    case "feature": r.featured = true; break;
    case "unfeature": r.featured = false; break;
    case "verified-client": r.verified_client = true; r.verified_client_at = now; break;
    case "not-verified-client": r.verified_client = false; break;
    case "new-link": {
      if (r.email_verified) return json(400, { ok: false, message: "This email address is already confirmed." });
      const token = randomToken();
      Object.assign(r, { verify_hash: await sha256(token), verify_expires: Date.now() + VERIFY_DAYS * 86400000 });
      extra.link = `${new URL(request.url).origin}/api/freelance/verify?id=${encodeURIComponent(r.id)}&t=${encodeURIComponent(token)}`;
      break;
    }
    case "delete":
      await kv.delete(key);
      if ((await kv.get(`review-email:${await sha256(r.email)}`)) === r.id) await kv.delete(`review-email:${await sha256(r.email)}`);
      await rebuildPublicReviews(kv);
      return json(200, { ok: true, deleted: true });
    default:
      return json(400, { ok: false, message: "Unknown action." });
  }
  await kv.put(key, JSON.stringify(r));
  await rebuildPublicReviews(kv);
  const { verify_hash, ...item } = r;
  return json(200, { ok: true, item, ...extra });
}

/* ---------------------------------------------------------------- catalog + media */

async function catalog(request, env, sub) {
  const kv = env.FREELANCE;
  if (request.method === "GET" && !sub) {
    return json(200, { ok: true, ...(await loadCatalog(env, request)) });
  }
  if (request.method === "POST" && sub === "reset") {
    await kv.delete("catalog");
    return json(200, { ok: true, ...(await loadCatalog(env, request)) });
  }
  if (request.method === "PUT" && !sub) {
    const length = parseInt(request.headers.get("Content-Length") || "0", 10);
    if (length > MAX_CATALOG) return json(413, { ok: false, message: "That's too much content to save at once." });
    let clean;
    try {
      clean = sanitizeCatalog(await request.json());
    } catch (err) {
      return json(400, { ok: false, message: err.message || "Invalid catalog." });
    }
    await kv.put("catalog", JSON.stringify(clean));
    return json(200, { ok: true, catalog: clean, source: "admin" });
  }
  return json(405, { ok: false, message: "Method not allowed." });
}

async function media(request, env, id) {
  const kv = env.FREELANCE;
  if (request.method === "DELETE" && id) {
    await kv.delete(`media:${id}`);
    return json(200, { ok: true });
  }
  if (request.method !== "POST" || id) return json(405, { ok: false, message: "Method not allowed." });
  const length = parseInt(request.headers.get("Content-Length") || "0", 10);
  if (length > MAX_IMAGE + 4096) return json(413, { ok: false, message: "Images must be under 2.5 MB." });
  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  if (!file || typeof file === "string") return json(400, { ok: false, message: "Choose an image file." });
  const ext = IMAGE_TYPES[file.type];
  if (!ext) return json(400, { ok: false, message: "Use a PNG, JPEG or WebP image." });
  if (file.size > MAX_IMAGE) return json(413, { ok: false, message: "Images must be under 2.5 MB." });
  const bytes = new Uint8Array(await file.arrayBuffer());
  const magic = {
    png: [0x89, 0x50, 0x4e, 0x47], jpg: [0xff, 0xd8, 0xff], webp: [0x52, 0x49, 0x46, 0x46],
  }[ext];
  if (!magic.every((b, i) => bytes[i] === b)) return json(400, { ok: false, message: "That file isn't a valid image." });
  const mediaId = `${newId()}.${ext}`;
  await kv.put(`media:${mediaId}`, bytes, { metadata: { type: file.type, name: oneLine(file.name).slice(0, 120), size: file.size } });
  return json(200, { ok: true, src: `/api/freelance/media/${mediaId}` });
}

/* ---------------------------------------------------------------- router */

export async function onRequest({ request, env, params }) {
  if (!env.FREELANCE) return json(503, { ok: false, message: "The FREELANCE KV namespace is not bound." });
  const parts = [].concat(params.path || []).map(String);
  const [section = "", id = ""] = parts;
  const method = request.method;

  if (method !== "GET" && !sameOrigin(request)) return json(403, { ok: false, message: "Forbidden." });
  if (section === "login" && method === "POST") return login(request, env);
  if (section === "auth" && method === "GET") return consumeLink(request, env);

  const session = await adminSession(env, request);
  if (!session) return json(401, { ok: false, message: "Please sign in." });
  if (method !== "GET" && !request.headers.get("Origin")) {
    // Writes must come from the dashboard page (browsers always send Origin on fetch POST/PUT/DELETE).
    return json(403, { ok: false, message: "Forbidden." });
  }

  switch (section) {
    case "session": return json(200, { ok: true, email: session.email });
    case "logout": return method === "POST" ? logout(request, env) : json(405, { ok: false });
    case "inquiries": return inquiries(request, env, id);
    case "reviews": return reviews(request, env, id);
    case "catalog": return catalog(request, env, id);
    case "media": return media(request, env, id);
    default: return json(404, { ok: false, message: "Not found." });
  }
}
