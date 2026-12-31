// The admin panel's own endpoints: counts, analytics comparisons, profile, sessions, email status and the freelancing area.
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { afterEach, beforeEach, test } from "node:test";

import { onRequest as admin } from "../functions/api/admin/[[path]].js";
import { hashPassword } from "../functions-lib/admin.js";
import { sanitizeCatalog } from "../functions-lib/freelance.js";

const ORIGIN = "https://example.pages.dev", DAY = 86400000, PASSWORD = "Test-only-password-1";
const HASH = await hashPassword(PASSWORD);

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
  return { raw: db, prepare: (sql) => new Stmt(sql), async batch(stmts) { const o = []; for (const s of stmts) o.push(/^\s*(select|with)/i.test(s.sql) ? await s.all() : await s.run()); return o; } };
}
function memoryKV() {
  const store = new Map();
  return {
    store,
    async get(k, o) { const v = store.get(k)?.value ?? null; return v && (o === "json" || o?.type === "json") && typeof v === "string" ? JSON.parse(v) : v; },
    async getWithMetadata(k) { const e = store.get(k); return { value: e?.value ?? null, metadata: e?.metadata ?? null }; },
    async put(k, value, o = {}) { store.set(k, { value, metadata: o.metadata }); },
    async delete(k) { store.delete(k); },
    async list({ prefix = "" } = {}) { return { keys: [...store.keys()].filter((k) => k.startsWith(prefix)).sort().map((name) => ({ name })), list_complete: true }; },
  };
}

let env, sent, owner, editor;
const realFetch = globalThis.fetch;
async function call(path, { method = "GET", body, cookie = "", headers = {} } = {}) {
  const h = { Cookie: cookie, "CF-Connecting-IP": "203.0.113.9", "User-Agent": "Mozilla/5.0 Chrome/140 Windows", ...(method === "GET" ? {} : { Origin: ORIGIN, "X-Admin-Request": "1", "Content-Type": "application/json" }), ...headers };
  const waits = [];
  const r = await admin({ request: new Request(`${ORIGIN}/api/admin/${path}`, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body) }), env, params: { path: path.split("?")[0].split("/") }, waitUntil: (p) => waits.push(p) });
  await Promise.all(waits);
  return { status: r.status, d: await r.json().catch(() => ({})), cookie: (r.headers.get("Set-Cookie") || "").split(";")[0] };
}
const login = async (email) => (await call("auth/login", { method: "POST", body: { email, password: PASSWORD } })).cookie;

beforeEach(async () => {
  sent = [];
  env = { DB: d1(), FREELANCE: memoryKV(), CMS_MEDIA: memoryKV(), CONTACT_RATE_LIMIT: memoryKV(), RESEND_API_KEY: "re_secret_value" };
  globalThis.fetch = async (url, init) => { sent.push({ url: String(url), body: init?.body }); return new Response("{}", { status: 200 }); };
  const now = new Date().toISOString(), add = env.DB.raw.prepare("INSERT INTO admin_user (email, name, role, password_hash, must_change_password, created_at) VALUES (?, ?, ?, ?, 0, ?)");
  add.run("owner@example.test", "Owner", "owner", HASH, now); add.run("editor@example.test", "Editor", "editor", HASH, now);
  owner = await login("owner@example.test"); editor = await login("editor@example.test");
});
afterEach(() => { globalThis.fetch = realFetch; });

function visit(id, at, { visitor = id, path = "/", source = "Direct", views = 1 } = {}) {
  const db = env.DB.raw;
  db.prepare("INSERT OR IGNORE INTO an_visitor VALUES (?, ?, ?)").run(visitor, at, at);
  db.prepare("INSERT INTO an_session (id, visitor_id, started_at, last_seen, pageviews, is_new, entry_path, source, device) VALUES (?, ?, ?, ?, ?, 1, ?, ?, 'Desktop')").run(id, visitor, at, at + 60000, views, path, source);
  for (let i = 0; i < views; i++) db.prepare("INSERT INTO an_pageview (session_id, visitor_id, at, path, title) VALUES (?, ?, ?, ?, 'T')").run(id, visitor, at + i, path);
}
const day = (t) => new Date(t + 6 * 3600000).toISOString().slice(0, 10); // the panel counts days in Dhaka time

test("every new endpoint needs a session, and writes need the panel's header and origin", async () => {
  for (const p of ["pulse", "profile", "email", "analytics/sources", "freelance/options", "freelance/inquiries", "freelance/reviews", "freelance/catalog"]) assert.equal((await call(p)).status, 401, p);
  assert.equal((await call("profile", { method: "POST", cookie: owner, body: { name: "x" }, headers: { "X-Admin-Request": "" } })).status, 403);
  assert.equal((await call("profile", { method: "POST", cookie: owner, body: { name: "x" }, headers: { Origin: "https://other.example" } })).status, 403);
  assert.equal((await call("freelance/catalog", { method: "PUT", cookie: owner, body: {}, headers: { Origin: "https://other.example" } })).status, 403);
});

test("pulse counts messages from D1, and inquiries and reviews only when asked", async () => {
  env.DB.raw.prepare("INSERT INTO contact_message (created_at, name, email, message, emailed) VALUES (?, 'A', 'a@example.com', 'hi', 0)").run(new Date().toISOString());
  const light = (await call("pulse", { cookie: editor })).d;
  assert.equal(light.unread, 1); assert.equal(light.undelivered, 1); assert.equal(light.active, 0); assert.ok(!("inquiries" in light));
  const full = (await call("pulse?full=1", { cookie: editor })).d;
  assert.equal(full.inquiries, 0); assert.equal(full.reviews, 0);
});

test("analytics compares with the previous period only when tracking covered it", async () => {
  const now = Date.now();
  visit("a", now - 1 * DAY); visit("b", now - 2 * DAY, { views: 3, source: "Google", path: "/work/" });
  const q = `from=${day(now - 6 * DAY)}&to=${day(now)}`;
  let d = (await call(`analytics?${q}`, { cookie: owner })).d;
  assert.equal(d.previous, null);
  visit("old", now - 20 * DAY); visit("c", now - 9 * DAY);
  d = (await call(`analytics?${q}`, { cookie: owner })).d;
  assert.equal(d.previous.visitors, 1);
  const hours = (await call(`analytics?from=${day(now)}&to=${day(now)}`, { cookie: owner })).d.hours.length;
  assert.ok(hours >= 1 && hours <= 24); // today runs up to the current hour
  const s = (await call(`analytics/sources?${q}`, { cookie: owner })).d;
  assert.equal(s.sessions, 2); assert.deepEqual(s.sources.map((x) => x.label).sort(), ["Direct", "Google"]);
});

test("dashboard metrics come from stored data", async () => {
  const d = (await call("dashboard", { cookie: owner })).d;
  assert.equal(d.projects.total, env.DB.raw.prepare("SELECT COUNT(*) n FROM portfolio_project").get().n);
  assert.equal(d.reviews.published, 0); assert.equal(d.reviews.average, null); assert.equal(d.inquiries.pending, 0);
});

test("profile: name can change, the password hash is never returned", async () => {
  assert.equal((await call("profile", { method: "POST", cookie: editor, body: { name: "  New Name " } })).d.name, "New Name");
  const text = JSON.stringify((await call("profile", { cookie: editor })).d);
  assert.match(text, /New Name/); assert.doesNotMatch(text, /pbkdf2|password_hash/);
});

test("sessions: one can be signed out by id, but not another account's", async () => {
  const second = await login("owner@example.test");
  const { items } = (await call("sessions", { cookie: owner })).d, other = items.find((x) => !x.current);
  assert.equal(items.length, 2); assert.match(other.id, /^[0-9a-f]{16}$/);
  await call("sessions/revoke", { method: "POST", cookie: editor, body: { id: other.id } });
  assert.equal((await call("me", { cookie: second })).status, 200);
  assert.equal((await call("sessions/revoke", { method: "POST", cookie: owner, body: { id: other.id } })).status, 200);
  assert.equal((await call("me", { cookie: second })).status, 401);
  assert.equal((await call("me", { cookie: owner })).status, 200);
});

test("email: status hides the key; only the owner sends a test, five an hour", async () => {
  const s = (await call("email", { cookie: owner })).d;
  assert.equal(s.configured, true); assert.doesNotMatch(JSON.stringify(s), /re_secret/);
  assert.equal((await call("email/test", { method: "POST", cookie: editor })).status, 403);
  for (let i = 0; i < 5; i++) assert.equal((await call("email/test", { method: "POST", cookie: owner })).status, 200);
  assert.equal((await call("email/test", { method: "POST", cookie: owner })).status, 429);
  assert.equal(sent.length, 5);
});

test("freelancing: a chosen icon is kept, an unknown one is dropped, and saves are logged", async () => {
  const catalog = { projects: [], services: [{ title: "One", icon: "lock" }, { title: "Two", icon: "<script>" }] };
  const r = await call("freelance/catalog", { method: "PUT", cookie: editor, body: catalog });
  assert.equal(r.status, 200); assert.equal(r.d.catalog.services[0].icon, "lock"); assert.notEqual(r.d.catalog.services[1].icon, "<script>");
  assert.ok(env.DB.raw.prepare("SELECT 1 FROM audit_log WHERE action LIKE '%freelance%' AND user_email = 'editor@example.test'").get());
  assert.ok(sanitizeCatalog(r.d.catalog));
});

test("content: long text is saved, and an oversized body is refused instead of ignored", async () => {
  const { items } = (await call("content/Project", { cookie: owner })).d, id = items[0].id, long = "Long text. ".repeat(3000);
  assert.equal((await call(`content/Project/${id}`, { method: "PUT", cookie: owner, body: { data: { description: long } } })).status, 200);
  assert.equal(env.DB.raw.prepare("SELECT description FROM portfolio_project WHERE id = ?").get(id).description.length, long.trim().length);
  assert.equal((await call(`content/Project/${id}`, { method: "PUT", cookie: owner, body: { data: { description: "x".repeat(300000) } } })).status, 413);
});
