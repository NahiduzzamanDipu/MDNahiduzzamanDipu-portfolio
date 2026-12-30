// Admin panel + analytics Functions against a real SQLite database (node:sqlite) loaded with
// d1/migrations — the same schema D1 runs. Resend is mocked; nothing leaves the machine.
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { afterEach, beforeEach, test } from "node:test";

import { onRequest as adminApi } from "../functions/api/admin/[[path]].js";
import { onRequestPost as collect } from "../functions/api/a/collect.js";
import { onRequest as contact } from "../functions/api/contact.js";
import { generatePassword, hashPassword, passwordProblem, verifyPassword } from "../functions-lib/admin.js";
import { classifyDevice, classifySource, dayStart } from "../functions-lib/analytics.js";

const ORIGIN = "https://example.pages.dev";
const OWNER = "mdnahiduzzamandipu@gmail.com";
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";
const MOBILE_UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1";

function d1() {
  const db = new DatabaseSync(":memory:");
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
    raw: db,
    prepare: (sql) => new Stmt(sql),
    async batch(stmts) {
      db.exec("BEGIN");
      try { const out = []; for (const s of stmts) out.push(await s.run()); db.exec("COMMIT"); return out; }
      catch (e) { db.exec("ROLLBACK"); throw e; }
    },
  };
}

let env, mails, realFetch;
beforeEach(() => {
  env = { DB: d1(), RESEND_API_KEY: "re_test" };
  mails = [];
  realFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => { mails.push(JSON.parse(init.body)); return new Response("{}", { status: 200 }); };
});
afterEach(() => { globalThis.fetch = realFetch; });

async function addUser(email = OWNER, password = "Temp-Pass-123456", role = "owner", mustChange = 1) {
  await env.DB.prepare("INSERT INTO admin_user (email, name, role, password_hash, must_change_password, created_at) VALUES (?, ?, ?, ?, ?, ?)")
    .bind(email, "Test", role, await hashPassword(password), mustChange, new Date().toISOString()).run();
}
function call(path, { method = "GET", body, cookie = "", headers = {} } = {}) {
  const h = { Origin: ORIGIN, "X-Admin-Request": "1", "CF-Connecting-IP": "203.0.113.9", "User-Agent": UA, ...headers };
  if (cookie) h.Cookie = cookie;
  if (body !== undefined) h["Content-Type"] = "application/json";
  const request = new Request(`${ORIGIN}/api/admin/${path}`, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body) });
  return adminApi({ request, env, params: { path: path.split("?")[0].split("/") } });
}
async function signIn(email = OWNER, password = "Temp-Pass-123456") {
  const r = await call("auth/login", { method: "POST", body: { email, password } });
  assert.equal(r.status, 200, "login should succeed");
  const cookie = r.headers.get("Set-Cookie");
  assert.match(cookie, /^adm_session=[^;]{30,}; Path=\/api\/admin; HttpOnly; Secure; SameSite=Strict/);
  return cookie.split(";")[0];
}

/* ------------------------------------------------------------------ passwords */

test("PBKDF2 hashes verify, never contain the password, and differ per salt", async () => {
  const a = await hashPassword("Correct-Horse-9!");
  const b = await hashPassword("Correct-Horse-9!");
  assert.notEqual(a, b);
  assert.ok(!a.includes("Correct"));
  assert.match(a, /^pbkdf2\$100000\$/);
  assert.equal(await verifyPassword("Correct-Horse-9!", a), true);
  assert.equal(await verifyPassword("correct-horse-9!", a), false);
});

test("generated temporary passwords are strong and unique", () => {
  const seen = new Set();
  for (let i = 0; i < 50; i++) {
    const p = generatePassword();
    assert.equal(p.length, 20);
    assert.equal(passwordProblem(p, OWNER), "");
    seen.add(p);
  }
  assert.equal(seen.size, 50);
  assert.ok(passwordProblem("short", OWNER));
  assert.ok(passwordProblem("Mdnahiduzzamandipu-2026!", OWNER), "email name is refused");
  assert.ok(passwordProblem("Password-12345", OWNER), "common words are refused");
});

/* ------------------------------------------------------------------ first login + forced change */

test("first sign-in must change the temporary password before anything else; old password then stops working", async () => {
  await addUser();
  const cookie = await signIn();
  const me = await (await call("me", { cookie })).json();
  assert.equal(me.user.must_change_password, true);
  const blocked = await call("dashboard", { cookie });
  assert.equal(blocked.status, 403);
  assert.equal((await blocked.json()).code, "password_change_required");
  assert.equal((await call("auth/password", { method: "POST", cookie, body: { current: "nope", password: "Brand-New-Pass-77" } })).status, 400);
  assert.equal((await call("auth/password", { method: "POST", cookie, body: { current: "Temp-Pass-123456", password: "weak" } })).status, 400);
  const ok = await call("auth/password", { method: "POST", cookie, body: { current: "Temp-Pass-123456", password: "Brand-New-Pass-77" } });
  assert.equal(ok.status, 200);
  assert.equal((await call("dashboard", { cookie })).status, 200);
  assert.equal((await call("auth/login", { method: "POST", body: { email: OWNER, password: "Temp-Pass-123456" } })).status, 401);
  await signIn(OWNER, "Brand-New-Pass-77");
  const log = env.DB.raw.prepare("SELECT action FROM audit_log ORDER BY id").all().map((r) => r.action);
  assert.ok(log.includes("password.initial_change"));
  assert.ok(log.includes("login.success"));
});

test("brute force: five wrong passwords lock the account; the right one is refused while locked", async () => {
  await addUser(OWNER, "Temp-Pass-123456", "owner", 0);
  for (let i = 0; i < 5; i++) assert.equal((await call("auth/login", { method: "POST", body: { email: OWNER, password: `wrong-${i}` } })).status, 401);
  assert.equal((await call("auth/login", { method: "POST", body: { email: OWNER, password: "Temp-Pass-123456" } })).status, 423);
});

test("sign-in is rate-limited per network", async () => {
  await addUser(OWNER, "Temp-Pass-123456", "owner", 0);
  let last;
  for (let i = 0; i < 11; i++) last = await call("auth/login", { method: "POST", body: { email: `x${i}@example.com`, password: "x" } });
  assert.equal(last.status, 429);
});

test("unknown accounts get the same answer as a wrong password", async () => {
  const r = await call("auth/login", { method: "POST", body: { email: "nobody@example.com", password: "whatever-123" } });
  assert.equal(r.status, 401);
  assert.match((await r.json()).message, /don't match an active admin account/);
});

/* ------------------------------------------------------------------ CSRF + access */

test("management APIs need a session, and writes need same-origin + the admin header", async () => {
  await addUser(OWNER, "Temp-Pass-123456", "owner", 0);
  for (const p of ["dashboard", "analytics", "live", "messages", "audit", "users", "sessions"]) assert.equal((await call(p)).status, 401, p);
  const cookie = await signIn();
  assert.equal((await call("sessions/revoke-others", { method: "POST", cookie, headers: { "X-Admin-Request": "" } })).status, 403);
  assert.equal((await call("sessions/revoke-others", { method: "POST", cookie, headers: { Origin: "https://evil.example" } })).status, 403);
  assert.equal((await call("sessions/revoke-others", { method: "POST", cookie })).status, 200);
  assert.equal((await call("dashboard", { cookie: "adm_session=" + "x".repeat(43) })).status, 401);
});

/* ------------------------------------------------------------------ password reset */

test("password reset: generic answer, one-time 30-minute link, signs out everywhere", async () => {
  await addUser(OWNER, "Temp-Pass-123456", "owner", 0);
  const cookie = await signIn();
  const unknown = await call("auth/forgot", { method: "POST", body: { email: "nobody@example.com" } });
  assert.equal(unknown.status, 200);
  assert.equal(mails.length, 0);
  await call("auth/forgot", { method: "POST", body: { email: OWNER } });
  assert.deepEqual(mails[0].to, [OWNER]);
  const token = new URL(mails[0].text.match(/https:\/\/\S+/)[0]).searchParams.get("reset");
  assert.equal((await call("auth/reset", { method: "POST", body: { token, password: "short" } })).status, 400);
  assert.equal((await call("auth/reset", { method: "POST", body: { token, password: "Reset-Done-Pass-42" } })).status, 200);
  assert.equal((await call("auth/reset", { method: "POST", body: { token, password: "Another-Pass-4242" } })).status, 400, "token is single-use");
  assert.equal((await call("me", { cookie })).status, 401, "old sessions are gone");
  await signIn(OWNER, "Reset-Done-Pass-42");
});

/* ------------------------------------------------------------------ users + roles */

test("roles: only owners manage users; temp passwords shown once; last owner and self are protected", async () => {
  await addUser(OWNER, "Temp-Pass-123456", "owner", 0);
  const owner = await signIn();
  const created = await (await call("users", { method: "POST", cookie: owner, body: { email: "editor@example.com", name: "Ed", role: "editor" } })).json();
  assert.equal(created.ok, true);
  assert.equal(passwordProblem(created.temporary_password, "editor@example.com"), "");
  const stored = env.DB.raw.prepare("SELECT password_hash, must_change_password FROM admin_user WHERE email = 'editor@example.com'").get();
  assert.ok(!stored.password_hash.includes(created.temporary_password));
  assert.equal(stored.must_change_password, 1);
  assert.equal((await call("users", { method: "POST", cookie: owner, body: { email: "editor@example.com" } })).status, 409);

  const editor = await signIn("editor@example.com", created.temporary_password);
  await call("auth/password", { method: "POST", cookie: editor, body: { current: created.temporary_password, password: "Editor-Own-Pass-55" } });
  assert.equal((await call("users", { cookie: editor })).status, 403);

  const ownerId = env.DB.raw.prepare("SELECT id FROM admin_user WHERE email = ?").get(OWNER).id;
  assert.equal((await call(`users/${ownerId}`, { method: "POST", cookie: owner, body: { is_active: false } })).status, 400, "can't deactivate yourself");
  assert.equal((await call(`users/${ownerId}`, { method: "POST", cookie: owner, body: { role: "editor" } })).status, 400, "last owner stays owner");
  const editorId = env.DB.raw.prepare("SELECT id FROM admin_user WHERE email = 'editor@example.com'").get().id;
  assert.equal((await call(`users/${editorId}`, { method: "POST", cookie: owner, body: { is_active: false } })).status, 200);
  assert.equal((await call("me", { cookie: editor })).status, 401, "deactivated user is signed out");
});

/* ------------------------------------------------------------------ contact messages */

test("contact form submissions are stored and manageable (read, archive, spam, delete)", async () => {
  const form = new FormData();
  for (const [k, v] of Object.entries({ name: "Jane Doe", email: "jane@example.com", subject: "Hello there", opportunity: "job", company: "",
    message: "I would like to talk about a junior Django role.", website: "", elapsed: "9000" })) form.append(k, v);
  const r = await contact({ request: new Request(`${ORIGIN}/api/contact`, { method: "POST", body: form, headers: { Origin: ORIGIN } }), env });
  assert.equal(r.status, 200);
  assert.equal(mails.length, 1, "still emailed");
  await addUser(OWNER, "Temp-Pass-123456", "owner", 0);
  const cookie = await signIn();
  const list = await (await call("messages", { cookie })).json();
  assert.equal(list.items.length, 1);
  assert.equal(list.items[0].emailed, 1);
  assert.equal(list.counts.unread, 1);
  const id = list.items[0].id;
  for (const s of ["read", "archived", "spam"]) assert.equal((await call(`messages/${id}`, { method: "POST", cookie, body: { status: s } })).status, 200);
  assert.equal((await call(`messages/${id}`, { method: "POST", cookie, body: { status: "weird" } })).status, 400);
  assert.equal((await (await call("messages", { cookie })).json()).items.length, 0, "spam hidden from inbox");
  assert.equal((await call(`messages/${id}`, { method: "DELETE", cookie })).status, 200);
  const actions = env.DB.raw.prepare("SELECT action FROM audit_log").all().map((x) => x.action);
  assert.ok(actions.includes("message.spam") && actions.includes("message.deleted"));
});

/* ------------------------------------------------------------------ analytics */

function beacon(body, ua = UA, extra = {}) {
  return collect({ request: new Request(`${ORIGIN}/api/a/collect`, { method: "POST", body: JSON.stringify(body),
    headers: { "Content-Type": "application/json", Origin: ORIGIN, "User-Agent": ua, ...extra } }), env });
}

test("analytics: page views, heartbeats, live presence, new vs returning, sources, devices", async () => {
  const v1 = "visitor-aaaa-1111", v2 = "visitor-bbbb-2222";
  await beacon({ t: "pv", vid: v1, sid: "session-a-0001", path: "/", title: "Home", ref: "https://www.google.com/" });
  await beacon({ t: "pv", vid: v1, sid: "session-a-0001", path: "/freelancing/", title: "Freelancing" });
  await beacon({ t: "hb", vid: v1, sid: "session-a-0001", path: "/freelancing/" });
  await beacon({ t: "pv", vid: v2, sid: "session-b-0001", path: "/work/turfbari/", ref: "https://www.linkedin.com/feed/" }, MOBILE_UA);
  // ignored traffic
  await beacon({ t: "pv", vid: "bot-visitor-01", sid: "bot-session-1", path: "/" }, "Mozilla/5.0 (compatible; Googlebot/2.1)");
  await beacon({ t: "pv", vid: v1, sid: "session-a-0001", path: "/admin/" });
  await beacon({ t: "hb", vid: "ghost-visitor-1", sid: "ghost-session-1", path: "/" });
  await beacon({ t: "pv", vid: v1, sid: "session-x-0001", path: "/" }, UA, { Origin: "https://evil.example" });

  assert.equal(env.DB.raw.prepare("SELECT COUNT(*) AS n FROM an_pageview").get().n, 3);
  assert.equal(env.DB.raw.prepare("SELECT COUNT(*) AS n FROM an_session").get().n, 2);

  // second session for v1 → returning
  await beacon({ t: "pv", vid: v1, sid: "session-a-0002", path: "/" });

  await addUser(OWNER, "Temp-Pass-123456", "owner", 0);
  const cookie = await signIn();
  const live = await (await call("live", { cookie })).json();
  assert.equal(live.active, 3);
  const report = await (await call("analytics", { cookie })).json();
  assert.equal(report.totals.visitors, 2);
  assert.equal(report.totals.pageviews, 4);
  assert.equal(report.totals.sessions, 3);
  assert.equal(report.totals.new_visitors, 2);
  assert.equal(report.totals.returning_visitors, 1);
  assert.equal(report.headline.today, 2);
  assert.equal(report.headline.total_visitors, 2);
  const sources = Object.fromEntries(report.sources.map((s) => [s.label, s.sessions]));
  assert.equal(sources["Search: Google"], 1);
  assert.equal(sources["Social: LinkedIn"], 1);
  assert.equal(sources.Direct, 1);
  assert.deepEqual(Object.fromEntries(report.devices.map((d) => [d.label, d.sessions])), { Desktop: 2, Mobile: 1 });
  assert.equal(report.pages[0].path, "/");
  assert.equal(report.days.at(-1).visitors, 2);

  await beacon({ t: "end", vid: v2, sid: "session-b-0001", path: "/work/turfbari/" });
  assert.equal((await (await call("live", { cookie })).json()).active, 2);
});

test("analytics helpers", () => {
  assert.equal(classifyDevice(MOBILE_UA), "Mobile");
  assert.equal(classifyDevice("Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X)"), "Tablet");
  assert.equal(classifyDevice(UA), "Desktop");
  assert.equal(classifySource("", "newsletter").source, "Campaign: newsletter");
  assert.equal(classifySource("https://github.com/x", "", "example.pages.dev").source, "GitHub");
  assert.equal(classifySource("https://example.pages.dev/x", "", "example.pages.dev").source, "Direct");
  assert.equal(classifySource("https://blog.example.org/p", "", "example.pages.dev").source, "Referral: blog.example.org");
  // Dhaka midnight boundaries
  const t = Date.parse("2026-12-31T17:59:00Z"); // 23:59 Dhaka
  assert.equal(new Date(dayStart(t)).toISOString(), "2026-12-30T18:00:00.000Z");
  assert.equal(new Date(dayStart(t + 2 * 60000)).toISOString(), "2026-12-31T18:00:00.000Z");
});
