/**
 * Content management over D1, driven by cms-schema.json (exported from the Django models with
 * `python manage.py export_cms_schema`). Every value is validated against the real field: type,
 * length, choices, required, foreign key. Deletes follow Django's on_delete rules, which SQLite
 * does not enforce for Django tables.
 */
import SCHEMA from "./cms-schema.json" with { type: "json" };

export { SCHEMA };
export const MODELS = Object.keys(SCHEMA);

/** Site settings only an owner may change (contact details, tracking ids, visibility). */
export const OWNER_ONLY_SETTINGS = new Set(["email", "phone", "show_phone", "ga4_measurement_id", "google_site_verification",
  "bing_site_verification", "maintenance_mode", "maintenance_message"]);

const IMAGE_TYPES = { png: "image/png", jpg: "image/jpeg", webp: "image/webp" };
const MAX_IMAGE = 8 * 1024 * 1024;
const MAX_DOC = 12 * 1024 * 1024;

export class CmsError extends Error {
  constructor(status, message, errors) { super(message); this.status = status; this.errors = errors; }
}

export const nowIso = () => new Date().toISOString();
const q = (name) => `"${String(name).replace(/"/g, "")}"`;

export function model(name) {
  const m = SCHEMA[name];
  if (!m) throw new CmsError(404, "Unknown content type.");
  return m;
}
const editable = (m) => m.fields.filter((f) => !f.server);
const hasOrder = (m) => m.fields.some((f) => f.name === "order");
const orderBy = (m) => (m.ordering.length ? m.ordering : ["id"]).map((o) => (o.startsWith("-") ? `${q(o.slice(1))} DESC` : q(o))).join(", ");

function defaultFor(f) {
  if (f.has_default && f.default !== null && f.default !== undefined) {
    if (f.type === "JSONField") return JSON.stringify(f.default);
    if (f.type === "BooleanField") return f.default ? 1 : 0;
    return f.default;
  }
  if (f.null) return null;
  if (f.type === "BooleanField") return 0;
  if (/Integer|Float|Decimal/.test(f.type)) return 0;
  if (f.type === "JSONField") return "[]";
  return "";
}

/** Coerces one submitted value for the database; throws CmsError(400) with a field message. */
export async function coerce(db, f, raw) {
  const fail = (msg) => { throw new CmsError(400, msg, { [f.name]: [msg] }); };
  const empty = raw === null || raw === undefined || raw === "";
  if (f.type === "BooleanField") return raw === true || raw === 1 || raw === "1" || raw === "true" || raw === "on" ? 1 : 0;
  if (f.fk) {
    if (empty) { if (!f.null) fail(`${f.label} is required.`); return null; }
    const id = parseInt(raw, 10);
    if (!Number.isInteger(id) || id <= 0) fail(`Choose a valid ${f.label.toLowerCase()}.`);
    const row = await db.prepare(`SELECT id FROM ${q(f.fk.table)} WHERE id = ?`).bind(id).first();
    if (!row) fail(`That ${f.label.toLowerCase()} no longer exists.`);
    return id;
  }
  if (f.type === "JSONField") {
    let value = raw;
    if (typeof raw === "string") {
      if (!raw.trim()) value = f.default ?? (f.null ? null : []);
      else { try { value = JSON.parse(raw); } catch { fail(`${f.label}: not valid JSON.`); } }
    }
    const text = JSON.stringify(value ?? null);
    if (text.length > 100000) fail(`${f.label} is too long.`);
    return value === null && f.null ? null : text;
  }
  if (/Integer/.test(f.type)) {
    if (empty) { if (f.null) return null; fail(`${f.label} is required.`); }
    const n = Number(raw);
    if (!Number.isInteger(n) || (/Positive/.test(f.type) && n < 0)) fail(`${f.label} must be a whole number${/Positive/.test(f.type) ? " (0 or more)" : ""}.`);
    return n;
  }
  if (f.type === "DateField") {
    if (empty) { if (f.null) return null; fail(`${f.label} is required.`); }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(raw)) || Number.isNaN(Date.parse(raw))) fail(`${f.label} must be a date (YYYY-MM-DD).`);
    return String(raw);
  }
  if (f.type === "DateTimeField") {
    if (empty) { if (f.null) return null; return nowIso(); }
    if (Number.isNaN(Date.parse(raw))) fail(`${f.label} must be a date and time.`);
    return new Date(raw).toISOString();
  }
  // text-like: CharField, TextField, SlugField, FileField, URLField, EmailField, GenericIPAddressField
  let s = String(raw ?? "").replace(/\r\n?/g, "\n");
  if (f.type !== "TextField") s = s.replace(/[\u0000-\u001f\u007f]/g, " ").trim();
  else s = s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "").trim();
  if (!s) {
    if (!f.blank && !f.null && f.type !== "FileField") fail(`${f.label} is required.`);
    return f.null && f.type !== "CharField" && f.type !== "TextField" ? null : "";
  }
  if (f.max_length && s.length > f.max_length) fail(`${f.label}: at most ${f.max_length} characters (now ${s.length}).`);
  if (f.choices && !f.choices.some(([v]) => v === s)) fail(`${f.label}: choose one of the listed options.`);
  if (f.type === "SlugField" && !/^[-a-zA-Z0-9_]+$/.test(s)) fail(`${f.label}: letters, numbers, hyphens and underscores only.`);
  if (f.cls === "EmailField" && !/^[^\s@<>"',;]+@[^\s@<>"',;]+\.[^\s@<>"',;]{2,}$/.test(s)) fail(`${f.label}: enter a valid email address.`);
  if (f.cls === "URLField") {
    try { const u = new URL(s); if (!["http:", "https:"].includes(u.protocol)) throw 0; } catch { fail(`${f.label}: enter a full https:// address.`); }
  }
  if (/href|url/.test(f.name) && f.cls !== "URLField" && /^\s*javascript:/i.test(s)) fail(`${f.label}: that link isn't allowed.`);
  if (f.type === "FileField") {
    const known = await db.prepare("SELECT 1 FROM portfolio_mediaasset WHERE file = ? UNION SELECT 1 FROM portfolio_mediadocument WHERE file = ?").bind(s, s).first();
    if (!known) fail(`${f.label}: choose a file from the media library.`);
  }
  return s;
}

function decode(m, row) {
  if (!row) return row;
  const out = { ...row };
  for (const f of m.fields) {
    if (f.type === "JSONField" && typeof out[f.name] === "string") { try { out[f.name] = JSON.parse(out[f.name]); } catch { /* leave */ } }
    if (f.type === "BooleanField") out[f.name] = Boolean(out[f.name]);
  }
  return out;
}

export async function list(db, name, { parentColumn, parentId, q: search } = {}) {
  const m = model(name);
  const where = [];
  const args = [];
  if (parentColumn) {
    if (!m.fields.some((f) => f.name === parentColumn && f.fk)) throw new CmsError(400, "Bad filter.");
    where.push(`${q(parentColumn)} = ?`); args.push(parseInt(parentId, 10) || 0);
  }
  if (search) {
    const cols = m.fields.filter((f) => ["CharField", "TextField", "SlugField"].includes(f.type)).slice(0, 6);
    if (cols.length) { where.push(`(${cols.map((c) => `${q(c.name)} LIKE ?`).join(" OR ")})`); cols.forEach(() => args.push(`%${search}%`)); }
  }
  const sql = `SELECT * FROM ${q(m.table)}${where.length ? ` WHERE ${where.join(" AND ")}` : ""} ORDER BY ${orderBy(m)} LIMIT 500`;
  return ((await db.prepare(sql).bind(...args).all()).results || []).map((r) => decode(m, r));
}

export async function get(db, name, id) {
  const m = model(name);
  const row = await db.prepare(`SELECT * FROM ${q(m.table)} WHERE id = ?`).bind(parseInt(id, 10) || 0).first();
  if (!row) throw new CmsError(404, `${m.label} not found.`);
  return decode(m, row);
}

function guardSettings(m, data, role) {
  if (m.model !== "SiteSettings" || role === "owner") return;
  const blocked = Object.keys(data).filter((k) => OWNER_ONLY_SETTINGS.has(k));
  if (blocked.length) throw new CmsError(403, `Only the owner can change: ${blocked.join(", ")}.`);
}

async function uniqueCheck(db, m, values, id = 0) {
  for (const f of m.fields) {
    if (!f.unique || values[f.name] === undefined || values[f.name] === null || values[f.name] === "") continue;
    const clash = await db.prepare(`SELECT id FROM ${q(m.table)} WHERE ${q(f.name)} = ? AND id != ?`).bind(values[f.name], id).first();
    if (clash) throw new CmsError(400, `${f.label} must be unique — another ${m.label.toLowerCase()} already uses "${values[f.name]}".`, { [f.name]: ["Already in use."] });
  }
}

export async function create(db, name, data, role) {
  const m = model(name);
  if (m.model === "SiteSettings") throw new CmsError(400, "Site settings already exist; edit them instead.");
  if (["MediaAsset", "MediaDocument"].includes(m.model)) throw new CmsError(400, "Upload files in the media library.");
  guardSettings(m, data, role);
  const values = {};
  for (const f of editable(m)) {
    values[f.name] = data[f.name] !== undefined ? await coerce(db, f, data[f.name]) : defaultFor(f);
    if (data[f.name] === undefined && !f.blank && !f.null && !f.has_default && f.type !== "BooleanField" && !f.fk) {
      throw new CmsError(400, `${f.label} is required.`, { [f.name]: ["Required."] });
    }
    if (data[f.name] === undefined && f.fk && !f.null) throw new CmsError(400, `${f.label} is required.`, { [f.name]: ["Required."] });
  }
  if (hasOrder(m) && data.order === undefined) {
    const where = Object.entries(values).filter(([k]) => m.fields.find((f) => f.name === k && f.fk));
    const max = await db.prepare(`SELECT COALESCE(MAX("order"), -1) AS n FROM ${q(m.table)}${where.length ? ` WHERE ${where.map(([k]) => `${q(k)} = ?`).join(" AND ")}` : ""}`)
      .bind(...where.map(([, v]) => v)).first();
    values.order = (max?.n ?? -1) + 1;
  }
  for (const f of m.fields) if (f.server && ["updated_at", "uploaded_at"].includes(f.name)) values[f.name] = nowIso();
  await uniqueCheck(db, m, values);
  const cols = Object.keys(values);
  const res = await db.prepare(`INSERT INTO ${q(m.table)} (${cols.map(q).join(", ")}) VALUES (${cols.map(() => "?").join(", ")})`)
    .bind(...cols.map((c) => values[c])).run();
  return get(db, name, res.meta.last_row_id);
}

export async function update(db, name, id, data, role) {
  const m = model(name);
  const before = await get(db, name, id);
  guardSettings(m, data, role);
  const values = {};
  for (const f of editable(m)) {
    if (data[f.name] === undefined) continue;
    if (["MediaAsset", "MediaDocument"].includes(m.model) && f.name === "file") continue; // files are replaced by uploading
    values[f.name] = await coerce(db, f, data[f.name]);
  }
  if (!Object.keys(values).length) return { before, after: before, changed: [] };
  for (const f of m.fields) if (f.name === "updated_at") values.updated_at = nowIso();
  await uniqueCheck(db, m, values, before.id);
  const cols = Object.keys(values);
  await db.prepare(`UPDATE ${q(m.table)} SET ${cols.map((c) => `${q(c)} = ?`).join(", ")} WHERE id = ?`).bind(...cols.map((c) => values[c]), before.id).run();
  const after = await get(db, name, id);
  const changed = cols.filter((c) => c !== "updated_at" && JSON.stringify(before[c]) !== JSON.stringify(after[c]));
  return { before, after, changed };
}

/** Deletes a row the way Django would: protect → refuse, cascade → delete children, set_null → clear. */
export async function remove(db, name, id, depth = 0) {
  const m = model(name);
  const row = await get(db, name, id);
  if (m.model === "SiteSettings") throw new CmsError(400, "Site settings can't be deleted.");
  const stmts = [];
  for (const c of m.children) {
    const n = (await db.prepare(`SELECT COUNT(*) AS n FROM ${q(c.table)} WHERE ${q(c.column)} = ?`).bind(row.id).first()).n;
    if (!n) continue;
    if (c.on_delete === "protect") throw new CmsError(409, `Still used by ${n} row(s) in ${c.table.replace("portfolio_", "")}. Remove those first.`);
    if (c.on_delete === "set_null") stmts.push(db.prepare(`UPDATE ${q(c.table)} SET ${q(c.column)} = NULL WHERE ${q(c.column)} = ?`).bind(row.id));
    if (c.on_delete === "cascade") {
      const childModel = MODELS.find((k) => SCHEMA[k].table === c.table);
      if (childModel && depth < 3) {
        const kids = (await db.prepare(`SELECT id FROM ${q(c.table)} WHERE ${q(c.column)} = ?`).bind(row.id).all()).results;
        for (const k of kids) await remove(db, childModel, k.id, depth + 1);
      } else stmts.push(db.prepare(`DELETE FROM ${q(c.table)} WHERE ${q(c.column)} = ?`).bind(row.id));
    }
  }
  stmts.push(db.prepare(`DELETE FROM ${q(m.table)} WHERE id = ?`).bind(row.id));
  await db.batch(stmts);
  return row;
}

export async function reorder(db, name, ids) {
  const m = model(name);
  if (!hasOrder(m)) throw new CmsError(400, "This list has no order.");
  if (!Array.isArray(ids) || ids.length > 500) throw new CmsError(400, "Bad order.");
  await db.batch(ids.map((id, i) => db.prepare(`UPDATE ${q(m.table)} SET "order" = ? WHERE id = ?`).bind(i, parseInt(id, 10) || 0)));
}

export async function markChanged(db, summary) {
  const now = nowIso();
  await db.prepare("INSERT INTO cms_state (key, value, updated_at) VALUES ('last_change', ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at")
    .bind(String(summary).slice(0, 200), now).run();
}

/* ------------------------------------------------------------------ media */

export function sniff(bytes) {
  const b = bytes;
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return "png";
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "jpg";
  if (b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) return "webp";
  if (b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46) return "pdf";
  return "";
}

/** Pixel size read from the file itself (PNG, JPEG, WebP). */
export function imageSize(b, kind) {
  const u16 = (i) => (b[i] << 8) | b[i + 1];
  const u32 = (i) => ((b[i] << 24) | (b[i + 1] << 16) | (b[i + 2] << 8) | b[i + 3]) >>> 0;
  if (kind === "png") return { w: u32(16), h: u32(20) };
  if (kind === "jpg") {
    let i = 2;
    while (i < b.length - 9) {
      if (b[i] !== 0xff) { i++; continue; }
      const marker = b[i + 1];
      if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) return { w: u16(i + 7), h: u16(i + 5) };
      i += 2 + u16(i + 2);
    }
    return { w: 0, h: 0 };
  }
  if (kind === "webp") {
    const chunk = String.fromCharCode(b[12], b[13], b[14], b[15]);
    if (chunk === "VP8X") return { w: 1 + (b[24] | (b[25] << 8) | (b[26] << 16)), h: 1 + (b[27] | (b[28] << 8) | (b[29] << 16)) };
    if (chunk === "VP8L") { const bits = b[21] | (b[22] << 8) | (b[23] << 16) | (b[24] << 24); return { w: (bits & 0x3fff) + 1, h: ((bits >> 14) & 0x3fff) + 1 }; }
    if (chunk === "VP8 ") return { w: (b[26] | (b[27] << 8)) & 0x3fff, h: (b[28] | (b[29] << 8)) & 0x3fff };
  }
  return { w: 0, h: 0 };
}

const slugify = (s) => String(s || "").toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 80);

export async function upload(db, kv, file, { title = "", alt = "", category = "" } = {}) {
  if (!file || typeof file === "string") throw new CmsError(400, "Choose a file.");
  const bytes = new Uint8Array(await file.arrayBuffer());
  const kind = sniff(bytes);
  if (!kind) throw new CmsError(400, "Use a JPEG, PNG or WebP image, or a PDF.");
  const isDoc = kind === "pdf";
  if (bytes.length > (isDoc ? MAX_DOC : MAX_IMAGE)) throw new CmsError(413, isDoc ? "PDFs must be under 12 MB." : "Images must be under 8 MB.");
  const now = new Date();
  const base = slugify(title || String(file.name || "").replace(/\.[^.]+$/, "")) || (isDoc ? "document" : "image");
  const rand = crypto.getRandomValues(new Uint32Array(1))[0].toString(36);
  const path = isDoc
    ? `portfolio/library/${base}-${rand}.pdf`
    : `portfolio/${now.getUTCFullYear()}/${String(now.getUTCMonth() + 1).padStart(2, "0")}/${base}-${rand}.${kind}`;
  await kv.put(`file:${path}`, bytes, { metadata: { type: isDoc ? "application/pdf" : IMAGE_TYPES[kind], size: bytes.length } });
  const iso = now.toISOString();
  const cleanTitle = String(title || file.name || base).replace(/[\u0000-\u001f]/g, " ").trim().slice(0, 200) || base;
  if (isDoc) {
    const cat = SCHEMA.MediaDocument.fields.find((f) => f.name === "category").choices.some(([v]) => v === category) ? category : "other";
    const r = await db.prepare("INSERT INTO portfolio_mediadocument (title, category, file, description, uploaded_at, updated_at) VALUES (?, ?, ?, '', ?, ?)")
      .bind(cleanTitle, cat, path, iso, iso).run();
    return { kind: "document", id: r.meta.last_row_id, path };
  }
  const { w, h } = imageSize(bytes, kind);
  const cat = SCHEMA.MediaAsset.fields.find((f) => f.name === "category").choices.some(([v]) => v === category) ? category : "other";
  let slug = slugify(cleanTitle) || "image";
  for (let i = 2; await db.prepare("SELECT 1 FROM portfolio_mediaasset WHERE slug = ?").bind(slug).first(); i++) slug = `${slugify(cleanTitle).slice(0, 190) || "image"}-${i}`;
  const r = await db.prepare(`INSERT INTO portfolio_mediaasset (title, slug, width, height, size_bytes, renditions, file, alt_text, description, keywords, category,
      creator, copyright_notice, location, publication, indexing_status, uploaded_at, updated_at)
      VALUES (?, ?, ?, ?, ?, '{}', ?, ?, '', '', ?, '', '', '', 'private', 'not-submitted', ?, ?)`)
    .bind(cleanTitle, slug, w, h, bytes.length, path, String(alt).slice(0, 300), cat, iso, iso).run();
  return { kind: "image", id: r.meta.last_row_id, path, width: w, height: h };
}

/** Where a media item is used. An item in use can't be deleted. */
export async function usage(db, kind, id) {
  const table = kind === "document" ? "portfolio_mediadocument" : "portfolio_mediaasset";
  const row = await db.prepare(`SELECT * FROM ${table} WHERE id = ?`).bind(id).first();
  if (!row) throw new CmsError(404, "File not found.");
  const uses = [];
  const add = async (label, sql, ...args) => { const r = await db.prepare(sql).bind(...args).first(); if (r && r.n) uses.push(`${label} (${r.n})`); };
  if (kind !== "document") {
    for (const [col, label] of [["profile_image_id", "Profile photo"], ["default_social_image_id", "Default sharing image"], ["logo_image_id", "Logo"], ["favicon_image_id", "Favicon"]]) {
      await add(label, `SELECT COUNT(*) AS n FROM portfolio_sitesettings WHERE ${col} = ?`, id);
    }
    await add("Project gallery", "SELECT COUNT(*) AS n FROM portfolio_projectimage WHERE asset_id = ?", id);
    await add("Page SEO image", "SELECT COUNT(*) AS n FROM portfolio_pageseo WHERE social_image_id = ?", id);
    await add("Experience logo", "SELECT COUNT(*) AS n FROM portfolio_experience WHERE logo_id = ?", id);
  }
  for (const m of Object.values(SCHEMA)) {
    for (const f of m.fields) if (f.type === "FileField" && !["portfolio_mediaasset", "portfolio_mediadocument"].includes(m.table)) {
      await add(`${m.label} · ${f.label}`, `SELECT COUNT(*) AS n FROM ${q(m.table)} WHERE ${q(f.name)} = ?`, row.file);
    }
  }
  return { row, uses };
}

export async function removeMedia(db, kv, kind, id) {
  const { row, uses } = await usage(db, kind, id);
  if (uses.length) throw new CmsError(409, `In use: ${uses.join(", ")}. Replace it there first.`);
  await db.prepare(`DELETE FROM ${kind === "document" ? "portfolio_mediadocument" : "portfolio_mediaasset"} WHERE id = ?`).bind(id).run();
  await kv.delete(`file:${row.file}`);
  return row;
}
