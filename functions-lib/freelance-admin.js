/**
 * Freelancing records behind a signed-in admin: inquiries, reviews, services/projects catalog, screenshots.
 * Used by /api/admin/freelance/* (the admin panel) and /api/freelance/admin/* (the older email-link dashboard).
 * Callers check the session and the request origin first.
 */
import {
  json, listRecords, loadCatalog, multiLine, newId, oneLine, randomToken, rebuildPublicReviews, sanitizeCatalog, sha256,
} from "./freelance.js";
import { VERIFY_DAYS } from "../functions/api/freelance/review.js";

const INQUIRY_STATUSES = ["new", "contacted", "converted", "closed"];
const IMAGE_TYPES = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" };
const MAX_IMAGE = 2.5 * 1024 * 1024;
const MAX_CATALOG = 400 * 1024;

/* ---------------------------------------------------------------- inquiries */

export async function inquiries(request, env, id) {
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

export async function reviews(request, env, id) {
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

export async function catalog(request, env, sub) {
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

export async function media(request, env, id) {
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
