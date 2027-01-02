// Phase 2 admin: content CRUD, media library, publishing and maintenance — against a real SQLite
// database holding the site's actual content schema (tests/fixtures/d1-content.sql, made by
// `python tools/d1_content.py seed`) plus d1/migrations.
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { afterEach, beforeEach, test } from "node:test";

import { onRequest as adminApi } from "../functions/api/admin/[[path]].js";
import { onRequest as middleware } from "../functions/_middleware.js";
import { hashPassword } from "../functions-lib/admin.js";
import { imageSize, sniff } from "../functions-lib/cms.js";

const ORIGIN = "https://example.pages.dev";
const OWNER = "mdnahiduzzamandipu@gmail.com";

function d1() {
  const db = new DatabaseSync(":memory:");
  db.exec("PRAGMA foreign_keys = OFF");
  db.exec(readFileSync("tests/fixtures/d1-content.sql", "utf8").replace(/^PRAGMA.*$/m, ""));
  db.exec("PRAGMA foreign_keys = ON");
  for (const f of readdirSync("d1/migrations").sort()) db.exec(readFileSync(`d1/migrations/${f}`, "utf8"));
  const norm = (a) => a.map((v) => (typeof v === "boolean" ? Number(v) : v === undefined ? null : v));
  class Stmt {
    constructor(sql, args = []) { this.sql = sql; this.args = args; }
    bind(...a) { return new Stmt(this.sql, norm(a)); }
    async first(col) { const r = db.prepare(this.sql).get(...this.args); return r ? (col ? r[col] : { ...r }) : null; }
    async all() { return { results: db.prepare(this.sql).all(...this.args).map((r) => ({ ...r })) }; }
    async run() { const r = db.prepare(this.sql).run(...this.args); return { meta: { changes: r.changes, last_row_id: Number(r.lastInsertRowid) } }; }
  }
  return {
    raw: db, prepare: (sql) => new Stmt(sql),
    async batch(stmts) { db.exec("BEGIN"); try { const o = []; for (const s of stmts) o.push(await s.run()); db.exec("COMMIT"); return o; } catch (e) { db.exec("ROLLBACK"); throw e; } },
  };
}
function memoryKV() {
  const store = new Map();
  return {
    store,
    async get(k) { return store.get(k)?.value ?? null; },
    async getWithMetadata(k) { const e = store.get(k); return { value: e?.value ?? null, metadata: e?.metadata ?? null }; },
    async put(k, v, o = {}) { store.set(k, { value: v, metadata: o.metadata }); },
    async delete(k) { store.delete(k); },
  };
}

let env, fetched, realFetch;
beforeEach(async () => {
  env = { DB: d1(), CMS_MEDIA: memoryKV(), RESEND_API_KEY: "re_test" };
  fetched = [];
  realFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => { fetched.push({ url: String(url), init }); return new Response(null, { status: 204 }); };
  for (const [email, role] of [[OWNER, "owner"], ["editor@example.com", "editor"]]) {
    await env.DB.prepare("INSERT INTO admin_user (email, name, role, password_hash, must_change_password, created_at) VALUES (?, '', ?, ?, 0, ?)")
      .bind(email, role, await hashPassword("Strong-Pass-12345"), new Date().toISOString()).run();
  }
});
afterEach(() => { globalThis.fetch = realFetch; });

async function login(email = OWNER) {
  const r = await call("auth/login", { method: "POST", body: { email, password: "Strong-Pass-12345" } });
  return r.headers.get("Set-Cookie").split(";")[0];
}
function call(path, { method = "GET", body, cookie = "", form } = {}) {
  const headers = { Origin: ORIGIN, "X-Admin-Request": "1", "CF-Connecting-IP": "198.51.100.7" };
  if (cookie) headers.Cookie = cookie;
  if (body !== undefined) headers["Content-Type"] = "application/json";
  const request = new Request(`${ORIGIN}/api/admin/${path}`, { method, headers, body: form || (body === undefined ? undefined : JSON.stringify(body)) });
  return adminApi({ request, env, params: { path: path.split("?")[0].split("/") } });
}
const j = async (p) => (await p).json();

test("content is the real site content, reachable only when signed in", async () => {
  assert.equal((await call("content/Project")).status, 401);
  const cookie = await login();
  const projects = await j(call("content/Project", { cookie }));
  assert.ok(projects.items.some((p) => p.slug === "turfbari"));
  assert.equal(typeof projects.items[0].featured, "boolean");
  const settings = await j(call("content/SiteSettings/1", { cookie }));
  assert.match(settings.item.headline, /Building practical software/);
  assert.ok(Array.isArray(settings.item.roles));
  assert.equal((await call("content/AdminUser", { cookie })).status, 404, "only editable content models");
});

test("editing validates against the Django field definitions and marks the site as changed", async () => {
  const cookie = await login();
  let r = await j(call("content/SiteSettings/1", { method: "PUT", cookie, body: { data: { headline: "x".repeat(400) } } }));
  assert.equal(r.ok, false);
  assert.ok(r.errors.headline);
  r = await j(call("content/SiteSettings/1", { method: "PUT", cookie, body: { data: { headline: "A new headline", roles: ["Developer", "ML Engineer"] } } }));
  assert.equal(r.ok, true);
  assert.deepEqual(r.changed.sort(), ["headline", "roles"]);
  assert.deepEqual(r.item.roles, ["Developer", "ML Engineer"]);
  const pub = await j(call("publish", { cookie }));
  assert.equal(pub.pending, true);
  assert.equal(pub.configured, true);
  assert.equal(pub.instant, false);
  const audit = env.DB.raw.prepare("SELECT detail FROM audit_log WHERE action = 'content.updated'").get();
  assert.match(audit.detail, /headline/);
  // choices, slugs, links
  const turf = env.DB.raw.prepare("SELECT id FROM portfolio_project WHERE slug = 'turfbari'").get().id;
  assert.equal((await j(call(`content/Project/${turf}`, { method: "PUT", cookie, body: { data: { status: "nonsense" } } }))).ok, false);
  assert.equal((await j(call(`content/Project/${turf}`, { method: "PUT", cookie, body: { data: { slug: "has spaces" } } }))).ok, false);
  assert.equal((await j(call("content/SocialLink", { method: "POST", cookie, body: { data: { label: "X", url: "javascript:alert(1)" } } }))).ok, false);
});

test("create, reorder and delete follow Django's rules (cascade children, unique slugs)", async () => {
  const cookie = await login();
  const created = await j(call("content/Project", { method: "POST", cookie, body: { data: { slug: "new-thing", title: "New thing", category: "web", tagline: "A test", description: "Testing the admin." } } }));
  assert.equal(created.ok, true, created.message);
  const id = created.item.id;
  assert.equal((await j(call("content/Project", { method: "POST", cookie, body: { data: { slug: "new-thing", title: "Dup", category: "web", tagline: "t", description: "d" } } }))).ok, false, "slug is unique");
  const link = await j(call("content/ProjectLink", { method: "POST", cookie, body: { data: { project_id: id, label: "GitHub", url: "https://github.com/x/y" } } }));
  assert.equal(link.ok, true, link.message);
  const links = await j(call(`content/ProjectLink?parent_col=project_id&parent_id=${id}`, { cookie }));
  assert.equal(links.items.length, 1);
  const ids = (await j(call("content/Project", { cookie }))).items.map((p) => p.id).reverse();
  assert.equal((await call("content/Project/reorder", { method: "POST", cookie, body: { ids } })).status, 200);
  assert.equal((await j(call("content/Project", { cookie }))).items[0].id, ids[0]);
  assert.equal((await call(`content/Project/${id}`, { method: "DELETE", cookie })).status, 200);
  assert.equal(env.DB.raw.prepare("SELECT COUNT(*) AS n FROM portfolio_projectlink WHERE project_id = ?").get(id).n, 0, "links cascade");
  assert.equal((await call("content/SiteSettings/1", { method: "DELETE", cookie })).status, 400);
});

test("editors edit content but not owner-only settings", async () => {
  const cookie = await login("editor@example.com");
  assert.equal((await j(call("content/SiteSettings/1", { method: "PUT", cookie, body: { data: { tagline: "Edited by editor" } } }))).ok, true);
  const r = await call("content/SiteSettings/1", { method: "PUT", cookie, body: { data: { email: "attacker@example.com" } } });
  assert.equal(r.status, 403);
  assert.equal((await call("site/maintenance", { method: "POST", cookie, body: { on: true } })).status, 403);
});

const PNG = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52, 0, 0, 0x03, 0x20, 0, 0, 0x02, 0x58, 8, 6, 0, 0, 0]);

test("media: real type and size detection, use in settings, protected from deletion while in use", async () => {
  assert.equal(sniff(PNG), "png");
  assert.deepEqual(imageSize(PNG, "png"), { w: 800, h: 600 });
  const cookie = await login();
  const up = (bytes, name, type) => { const f = new FormData(); f.append("file", new Blob([bytes], { type }), name); f.append("title", "Portrait"); f.append("alt", "Me"); return call("media", { method: "POST", cookie, form: f }); };
  assert.equal((await up(new TextEncoder().encode("<svg></svg>"), "x.svg", "image/svg+xml")).status, 400);
  const img = await j(up(PNG, "portrait.png", "image/png"));
  assert.equal(img.ok, true, img.message);
  assert.equal(img.width, 800);
  assert.ok(env.CMS_MEDIA.store.has(`file:${img.path}`));
  const lib = await j(call("media", { cookie }));
  assert.equal(lib.images.length, 1);
  assert.equal((await j(call("content/SiteSettings/1", { method: "PUT", cookie, body: { data: { profile_image_id: img.id } } }))).ok, true);
  const blocked = await call(`media/image/${img.id}`, { method: "DELETE", cookie });
  assert.equal(blocked.status, 409);
  assert.match((await blocked.json()).message, /Profile photo/);
  await call("content/SiteSettings/1", { method: "PUT", cookie, body: { data: { profile_image_id: "" } } });
  assert.equal((await call(`media/image/${img.id}`, { method: "DELETE", cookie })).status, 200);
  assert.ok(!env.CMS_MEDIA.store.has(`file:${img.path}`));
  // file fields only accept files from the library
  assert.equal((await j(call("content/SiteSettings/1", { method: "PUT", cookie, body: { data: { resume_file: "../../etc/passwd" } } }))).ok, false);
});

test("publish asks GitHub to run the workflow when connected, one at a time", async () => {
  env.GITHUB_TOKEN = "ghp_test";
  const cookie = await login();
  const r = await j(call("publish", { method: "POST", cookie }));
  assert.equal(r.ok, true, r.message);
  assert.match(fetched[0].url, /actions\/workflows\/publish-pages\.yml\/dispatches$/);
  assert.equal(JSON.parse(fetched[0].init.body).inputs.publish_id, String(r.id));
  assert.equal((await call("publish", { method: "POST", cookie })).status, 409);
});

test("publish without a GitHub token queues the request for the scheduled workflow", async () => {
  delete env.GITHUB_TOKEN;
  const cookie = await login();
  const r = await j(call("publish", { method: "POST", cookie }));
  assert.equal(r.ok, true, r.message);
  assert.equal(r.queued, true);
  assert.equal(fetched.length, 0);
  assert.equal(env.DB.raw.prepare("SELECT status FROM cms_publish WHERE id = ?").get(r.id).status, "requested");
  assert.equal((await call("publish", { method: "POST", cookie })).status, 409);
});

test("publish stays queued when GitHub refuses the token", async () => {
  env.GITHUB_TOKEN = "github_pat_test";
  globalThis.fetch = async () => new Response("{}", { status: 403 });
  const cookie = await login();
  const r = await j(call("publish", { method: "POST", cookie }));
  assert.equal(r.ok, true, r.message);
  assert.equal(r.queued, true);
  const row = env.DB.raw.prepare("SELECT status, detail FROM cms_publish WHERE id = ?").get(r.id);
  assert.equal(row.status, "requested");
  assert.match(row.detail, /GitHub 403/);
});

test("maintenance mode: owner switch, public pages answer 503, admin keeps working", async () => {
  const cookie = await login();
  await call("site/maintenance", { method: "POST", cookie, body: { on: true, message: "Back after <b>lunch</b>" } });
  const next = () => new Response("site");
  const page = await middleware({ request: new Request(`${ORIGIN}/`), env, next });
  assert.equal(page.status, 503);
  const html = await page.text();
  assert.ok(html.includes("Back after &lt;b&gt;lunch&lt;/b&gt;"));
  assert.equal((await middleware({ request: new Request(`${ORIGIN}/admin/`), env, next })).status, 200);
  assert.equal((await middleware({ request: new Request(`${ORIGIN}/api/admin/me`), env, next })).status, 200);
  await call("site/maintenance", { method: "POST", cookie, body: { on: false } });
  assert.equal((await middleware({ request: new Request(`${ORIGIN}/`), env, next })).status, 200);
});
