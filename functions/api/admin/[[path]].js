/**
 * /api/admin/* — the admin panel's API (app: /admin/). Every route is checked on the server.
 *
 *   POST auth/login {email, password}         → session cookie
 *   POST auth/forgot {email}                  → emails a reset link (same answer whether or not the account exists)
 *   POST auth/reset {token, password}         → sets a new password, signs out everywhere
 *   POST auth/logout
 *   POST auth/password {current, password}    → change password (the only write allowed before the first change)
 *   GET  me | GET sessions | POST sessions/revoke-others
 *   GET  dashboard | GET analytics?from=YYYY-MM-DD&to=YYYY-MM-DD | GET live
 *   GET  messages?status= | POST messages/<id> {status} | DELETE messages/<id>
 *   GET  audit?action=&q=&before=<id>
 *   GET  pulse[?full=1]                       → counts for the header and sidebar badges
 *   GET  analytics/sources?from=&to=          → traffic sources in detail
 *   GET  profile | POST profile {name}        → own account and security history
 *   POST sessions/revoke {id}
 *   GET  email | POST email/test              → notification email status, test message (owner only)
 *   *    freelance/{inquiries,reviews,catalog,media}   → functions-lib/freelance-admin.js
 *   GET  users | POST users {email, name, role} | POST users/<id> {role|is_active|reset_password}   (owner only)
 */
import {
  ABSOLUTE_MS, COOKIE, IDLE_MS, LOCK_AFTER, LOCK_MS, audit, clientIp, createSession, currentAdmin, generatePassword,
  hashPassword, hitLimit, json, nowIso, passwordProblem, publicUser, randomToken, readCookie, sessionCookie, sha256,
  verifyPassword, writeAllowed,
} from "../../../functions-lib/admin.js";
import {
  DAY_MS, TZ_OFFSET_MS, dayStart, headline, hourly, live, liveCount, previousTotals, recentViews, report, sourcesReport,
} from "../../../functions-lib/analytics.js";
import {
  BUDGETS, EMAIL, FROM_DEFAULT, PROJECT_TYPES, SERVICE_ICON_CHOICES, TIMELINES, emailLayout, emailText, listRecords, owner, reviewStats, sendEmail,
} from "../../../functions-lib/freelance.js";
import * as freelanceAdmin from "../../../functions-lib/freelance-admin.js";
import { BADGES, SERVICE_ICONS, STATUS_LABELS } from "../../../functions-lib/render.js";
import { CmsError, SCHEMA, create, get, list, markChanged, model as cmsModel, remove, removeMedia, reorder, update, upload, usage } from "../../../functions-lib/cms.js";

const RESET_MS = 30 * 60 * 1000;
const DUMMY_HASH = "pbkdf2$100000$AAAAAAAAAAAAAAAAAAAAAA==$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=";
const MESSAGE_STATUSES = ["unread", "read", "archived", "spam"];

const body = async (request, max = 20000) => {
  if (parseInt(request.headers.get("Content-Length") || "0", 10) > max) return {};
  try { return await request.json(); } catch { return {}; }
};
const email = (v) => String(v ?? "").trim().toLowerCase().slice(0, 200);

/* ------------------------------------------------------------------ auth */

async function login(request, env) {
  const db = env.DB;
  const ip = clientIp(request);
  if (await hitLimit(db, `login-ip:${ip}`, 10, 15 * 60 * 1000)) {
    await audit(db, { action: "login.rate_limited", ip });
    return json(429, { ok: false, message: "Too many sign-in attempts. Try again in 15 minutes." });
  }
  const b = await body(request);
  const address = email(b.email);
  const password = String(b.password ?? "");
  const fail = () => json(401, { ok: false, message: "That email and password don't match an active admin account." });
  const user = address ? await db.prepare("SELECT * FROM admin_user WHERE email = ?").bind(address).first() : null;
  if (!user || !user.is_active) {
    await verifyPassword(password || "x", DUMMY_HASH); // keep timing similar for unknown accounts
    await audit(db, { action: "login.failed", target: address, detail: "unknown or inactive account", ip });
    return fail();
  }
  if (user.locked_until > Date.now()) {
    await audit(db, { user, action: "login.locked", ip });
    return json(423, { ok: false, message: "This account is locked for 15 minutes after repeated failed sign-ins. Use “Forgot password” to unlock it now." });
  }
  if (!(await verifyPassword(password, user.password_hash))) {
    const fails = user.failed_logins + 1;
    const lock = fails >= LOCK_AFTER ? Date.now() + LOCK_MS : 0;
    await db.prepare("UPDATE admin_user SET failed_logins = ?, locked_until = ? WHERE id = ?").bind(lock ? 0 : fails, lock, user.id).run();
    await audit(db, { user, action: lock ? "login.locked_now" : "login.failed", detail: `attempt ${fails}`, ip });
    return fail();
  }
  await db.prepare("UPDATE admin_user SET failed_logins = 0, locked_until = 0, last_login_at = ? WHERE id = ?").bind(nowIso(), user.id).run();
  const token = await createSession(db, user, request);
  await audit(db, { user, action: "login.success", ip });
  return json(200, { ok: true, user: publicUser(user) }, { "Set-Cookie": sessionCookie(token, Math.floor(ABSOLUTE_MS / 1000)) });
}

async function forgot(request, env) {
  const db = env.DB;
  const ip = clientIp(request);
  const generic = json(200, { ok: true, message: "If that address belongs to an admin account, a reset link is on its way. It works once, for 30 minutes." });
  if (await hitLimit(db, `forgot-ip:${ip}`, 5, 3600 * 1000)) return json(429, { ok: false, message: "Too many reset requests. Try again in an hour." });
  const address = email((await body(request)).email);
  const user = address ? await db.prepare("SELECT id, email, is_active FROM admin_user WHERE email = ?").bind(address).first() : null;
  if (!user || !user.is_active) {
    await audit(db, { action: "password.reset_requested_unknown", target: address, ip });
    return generic;
  }
  const token = randomToken();
  await db.batch([
    db.prepare("DELETE FROM admin_reset WHERE user_id = ?").bind(user.id),
    db.prepare("INSERT INTO admin_reset (token_hash, user_id, expires_at) VALUES (?, ?, ?)").bind(await sha256(token), user.id, Date.now() + RESET_MS),
  ]);
  const link = `${new URL(request.url).origin}/admin/login/?reset=${encodeURIComponent(token)}`;
  const sent = await sendEmail(env, {
    to: user.email,
    subject: "Reset your admin password",
    html: emailLayout({
      eyebrow: "Admin panel", title: "Reset your password", subtitle: "This link works once and expires in 30 minutes.",
      button: { href: link, label: "Choose a new password" },
      note: "If you didn't ask for this, ignore this email — your password stays the same.",
    }),
    text: emailText("Reset your admin password", [], [], [], `Choose a new password (one use, 30 minutes): ${link}`),
  });
  await audit(db, { user, action: "password.reset_requested", detail: sent.ok ? "email sent" : `email failed ${sent.status}`, ip });
  return generic;
}

async function reset(request, env) {
  const db = env.DB;
  const ip = clientIp(request);
  if (await hitLimit(db, `reset-ip:${ip}`, 10, 3600 * 1000)) return json(429, { ok: false, message: "Too many attempts. Try again later." });
  const b = await body(request);
  const token = String(b.token ?? "");
  const row = token.length >= 30
    ? await db.prepare("SELECT r.user_id, r.expires_at, r.used, u.email FROM admin_reset r JOIN admin_user u ON u.id = r.user_id WHERE r.token_hash = ?").bind(await sha256(token)).first()
    : null;
  if (!row || row.used || row.expires_at < Date.now()) return json(400, { ok: false, message: "That reset link has expired or was already used. Request a new one." });
  const problem = passwordProblem(b.password, row.email);
  if (problem) return json(400, { ok: false, errors: { password: [problem] }, message: problem });
  await db.batch([
    db.prepare("UPDATE admin_user SET password_hash = ?, must_change_password = 0, failed_logins = 0, locked_until = 0, password_changed_at = ? WHERE id = ?")
      .bind(await hashPassword(String(b.password)), nowIso(), row.user_id),
    db.prepare("DELETE FROM admin_reset WHERE user_id = ?").bind(row.user_id),
    db.prepare("DELETE FROM admin_session WHERE user_id = ?").bind(row.user_id),
  ]);
  await audit(db, { user: { id: row.user_id, email: row.email }, action: "password.reset_completed", ip });
  return json(200, { ok: true, message: "Password changed. Sign in with your new password." });
}

async function changePassword(request, env, me) {
  const db = env.DB;
  const ip = clientIp(request);
  if (await hitLimit(db, `pwchange:${me.user.id}`, 10, 3600 * 1000)) return json(429, { ok: false, message: "Too many attempts. Try again later." });
  const b = await body(request);
  const user = await db.prepare("SELECT * FROM admin_user WHERE id = ?").bind(me.user.id).first();
  if (!(await verifyPassword(String(b.current ?? ""), user.password_hash))) {
    await audit(db, { user, action: "password.change_failed", detail: "wrong current password", ip });
    return json(400, { ok: false, errors: { current: ["Your current password is not correct."] }, message: "Your current password is not correct." });
  }
  const next = String(b.password ?? "");
  const problem = passwordProblem(next, user.email) || (next === b.current ? "Choose a password different from the current one." : "");
  if (problem) return json(400, { ok: false, errors: { password: [problem] }, message: problem });
  await db.batch([
    db.prepare("UPDATE admin_user SET password_hash = ?, must_change_password = 0, password_changed_at = ? WHERE id = ?")
      .bind(await hashPassword(next), nowIso(), user.id),
    db.prepare("DELETE FROM admin_session WHERE user_id = ? AND token_hash != ?").bind(user.id, me.tokenHash),
    db.prepare("DELETE FROM admin_reset WHERE user_id = ?").bind(user.id),
  ]);
  await audit(db, { user, action: user.must_change_password ? "password.initial_change" : "password.changed", ip });
  return json(200, { ok: true, message: "Password changed. Other sessions were signed out." });
}

/* ------------------------------------------------------------------ helpers for ranges */

function parseRange(url) {
  const now = Date.now();
  const toDay = (s) => (/^\d{4}-\d{2}-\d{2}$/.test(s || "") ? Date.parse(`${s}T00:00:00Z`) - TZ_OFFSET_MS : NaN);
  let from = toDay(url.searchParams.get("from"));
  let to = toDay(url.searchParams.get("to"));
  if (!Number.isFinite(to)) to = dayStart(now);
  if (!Number.isFinite(from)) from = to - 29 * DAY_MS;
  if (from > to) [from, to] = [to, from];
  if (to - from > 400 * DAY_MS) from = to - 400 * DAY_MS;
  return { from, to: Math.min(to + DAY_MS, now + 1) };
}

/* ------------------------------------------------------------------ users */

async function users(request, env, me, id) {
  const db = env.DB;
  const ip = clientIp(request);
  if (me.user.role !== "owner") return json(403, { ok: false, message: "Only the owner can manage admin users." });
  if (request.method === "GET") {
    const rows = (await db.prepare("SELECT * FROM admin_user ORDER BY id").all()).results;
    return json(200, { ok: true, items: rows.map(publicUser) });
  }
  const b = await body(request);
  if (!id) {
    const address = email(b.email);
    if (!EMAIL.test(address)) return json(400, { ok: false, errors: { email: ["Enter a valid email address."] }, message: "Enter a valid email address." });
    const role = b.role === "owner" ? "owner" : "editor";
    const exists = await db.prepare("SELECT id FROM admin_user WHERE email = ?").bind(address).first();
    if (exists) return json(409, { ok: false, message: "An admin with that email already exists." });
    const temp = generatePassword();
    await db.prepare("INSERT INTO admin_user (email, name, role, password_hash, must_change_password, created_at) VALUES (?, ?, ?, ?, 1, ?)")
      .bind(address, String(b.name ?? "").trim().slice(0, 120), role, await hashPassword(temp), nowIso()).run();
    await audit(db, { user: me.user, action: "user.created", target: address, detail: { role }, ip });
    return json(200, { ok: true, temporary_password: temp, message: "Account created. Share the temporary password privately — it is shown only once." });
  }
  const target = await db.prepare("SELECT * FROM admin_user WHERE id = ?").bind(id).first();
  if (!target) return json(404, { ok: false, message: "User not found." });
  const owners = (await db.prepare("SELECT COUNT(*) AS n FROM admin_user WHERE role = 'owner' AND is_active = 1").first()).n;
  const changes = {};
  if (b.role !== undefined) {
    if (!["owner", "editor"].includes(b.role)) return json(400, { ok: false, message: "Unknown role." });
    if (target.role === "owner" && b.role !== "owner" && owners <= 1) return json(400, { ok: false, message: "There must always be at least one active owner." });
    changes.role = b.role;
  }
  if (b.is_active !== undefined) {
    if (target.id === me.user.id) return json(400, { ok: false, message: "You can't deactivate your own account." });
    if (!b.is_active && target.role === "owner" && owners <= 1) return json(400, { ok: false, message: "There must always be at least one active owner." });
    changes.is_active = b.is_active ? 1 : 0;
  }
  let temp = null;
  if (b.reset_password) {
    temp = generatePassword();
    changes.password_hash = await hashPassword(temp);
    changes.must_change_password = 1;
  }
  const keys = Object.keys(changes);
  if (!keys.length) return json(400, { ok: false, message: "Nothing to change." });
  await db.prepare(`UPDATE admin_user SET ${keys.map((k) => `${k} = ?`).join(", ")} WHERE id = ?`).bind(...keys.map((k) => changes[k]), id).run();
  if (changes.is_active === 0 || temp) await db.prepare("DELETE FROM admin_session WHERE user_id = ?").bind(id).run();
  await audit(db, { user: me.user, action: "user.updated", target: target.email, detail: { ...changes, password_hash: undefined }, ip });
  return json(200, { ok: true, ...(temp ? { temporary_password: temp } : {}) });
}

/* ------------------------------------------------------------------ router */

export async function onRequest({ request, env, params }) {
  const db = env.DB;
  if (!db) return json(503, { ok: false, message: "The admin database (D1 binding DB) is not configured." });
  const url = new URL(request.url);
  const parts = [].concat(params.path || []).map(String);
  const [section = "", sub = ""] = parts;
  const method = request.method;

  if (!writeAllowed(request)) return json(403, { ok: false, message: "Forbidden." });

  if (section === "auth" && method === "POST") {
    if (sub === "login") return login(request, env);
    if (sub === "forgot") return forgot(request, env);
    if (sub === "reset") return reset(request, env);
  }

  const me = await currentAdmin(db, request);
  if (!me) return json(401, { ok: false, message: "Please sign in." }, { "Set-Cookie": sessionCookie("", 0) });
  const ip = clientIp(request);

  if (section === "auth" && sub === "logout" && method === "POST") {
    await db.prepare("DELETE FROM admin_session WHERE token_hash = ?").bind(me.tokenHash).run();
    await audit(db, { user: me.user, action: "logout", ip });
    return json(200, { ok: true }, { "Set-Cookie": sessionCookie("", 0) });
  }
  if (section === "auth" && sub === "password" && method === "POST") return changePassword(request, env, me);
  if (section === "me" && method === "GET") return json(200, { ok: true, user: me.user });

  // Nothing else until the temporary password has been replaced.
  if (me.user.must_change_password) {
    return json(403, { ok: false, code: "password_change_required", message: "Change your temporary password to continue." });
  }

  switch (section) {
    case "sessions": {
      if (method === "POST" && sub === "revoke-others") {
        await db.prepare("DELETE FROM admin_session WHERE user_id = ? AND token_hash != ?").bind(me.user.id, me.tokenHash).run();
        await audit(db, { user: me.user, action: "sessions.revoked_others", ip });
        return json(200, { ok: true });
      }
      if (method === "POST" && sub === "revoke") {
        const id = String((await body(request)).id ?? "");
        if (!/^[0-9a-f]{16}$/.test(id)) return json(400, { ok: false, message: "Unknown session." });
        if (me.tokenHash.startsWith(id)) return json(400, { ok: false, message: "That is this device. Use Sign out instead." });
        const gone = await db.prepare("DELETE FROM admin_session WHERE user_id = ? AND substr(token_hash, 1, 16) = ?").bind(me.user.id, id).run();
        if (!gone.meta.changes) return json(404, { ok: false, message: "That session has already ended." });
        await audit(db, { user: me.user, action: "sessions.revoked_one", ip });
        return json(200, { ok: true });
      }
      const rows = (await db.prepare("SELECT token_hash, created_at, last_seen_at, expires_at, ip, user_agent FROM admin_session WHERE user_id = ? ORDER BY last_seen_at DESC")
        .bind(me.user.id).all()).results;
      return json(200, { ok: true, items: rows.filter((r) => r.expires_at > Date.now()).map((r) => ({ id: r.token_hash.slice(0, 16), current: r.token_hash === me.tokenHash, created_at: r.created_at, last_seen_at: r.last_seen_at, ip: r.ip, user_agent: r.user_agent })) });
    }
    case "dashboard": {
      const [head, now, unread, recent] = await Promise.all([
        headline(db),
        live(db),
        db.prepare("SELECT COUNT(*) AS n FROM contact_message WHERE status = 'unread'").first(),
        db.prepare("SELECT at, user_email, action, target FROM audit_log ORDER BY id DESC LIMIT 8").all(),
      ]);
      const t = Date.now();
      const today = dayStart(t);
      const [week, dayBefore, weekBefore, week7, content] = await Promise.all([
        report(db, today - 13 * DAY_MS, t + 1), previousTotals(db, today, t + 1), previousTotals(db, today - 6 * DAY_MS, t + 1),
        db.prepare("SELECT COUNT(*) AS views FROM an_pageview WHERE at >= ?").bind(today - 6 * DAY_MS).first(), contentCounts(env),
      ]);
      const compare = { today: dayBefore && dayBefore.visitors, last_7: weekBefore && weekBefore.visitors, views_7: weekBefore && weekBefore.pageviews };
      return json(200, { ok: true, ...content, compare, views_7: week7?.views || 0, headline: head, live: now, unread_messages: unread?.n || 0, recent: recent.results, trend: week.days, totals_14: week.totals });
    }
    case "analytics": {
      const { from, to } = parseRange(url);
      if (sub === "sources") return json(200, { ok: true, ...(await sourcesReport(db, from, to)) });
      const [data, previous, hours, head] = await Promise.all([
        report(db, from, to), previousTotals(db, from, to), to - from <= DAY_MS ? hourly(db, from, to) : null, headline(db),
      ]);
      return json(200, { ok: true, ...data, previous, hours, headline: head });
    }
    case "live": return json(200, { ok: true, ...(await live(db)), ...(url.searchParams.get("recent") ? { recent: await recentViews(db) } : {}) });
    case "pulse": return pulse(env, url);
    case "profile": return profile(request, env, me);
    case "email": return emailStatus(request, env, me, sub);
    case "freelance": return freelance(request, env, me, parts.slice(1));
    case "messages": {
      if (method === "GET") {
        const status = url.searchParams.get("status");
        const rows = status === "all"
          ? (await db.prepare("SELECT * FROM contact_message ORDER BY id DESC LIMIT 500").all()).results
          : MESSAGE_STATUSES.includes(status)
          ? (await db.prepare("SELECT * FROM contact_message WHERE status = ? ORDER BY id DESC LIMIT 500").bind(status).all()).results
          : (await db.prepare("SELECT * FROM contact_message WHERE status != 'spam' ORDER BY id DESC LIMIT 500").all()).results;
        const counts = (await db.prepare("SELECT status, COUNT(*) AS n FROM contact_message GROUP BY status").all()).results;
        return json(200, { ok: true, items: rows, counts: Object.fromEntries(counts.map((c) => [c.status, c.n])) });
      }
      const id = parseInt(sub, 10);
      if (!id) return json(404, { ok: false, message: "Not found." });
      if (method === "DELETE") {
        await db.prepare("DELETE FROM contact_message WHERE id = ?").bind(id).run();
        await audit(db, { user: me.user, action: "message.deleted", target: `#${id}`, ip });
        return json(200, { ok: true });
      }
      const { status } = await body(request);
      if (!MESSAGE_STATUSES.includes(status)) return json(400, { ok: false, message: "Unknown status." });
      await db.prepare("UPDATE contact_message SET status = ? WHERE id = ?").bind(status, id).run();
      await audit(db, { user: me.user, action: `message.${status}`, target: `#${id}`, ip });
      return json(200, { ok: true });
    }
    case "audit": {
      const before = parseInt(url.searchParams.get("before") || "0", 10) || 2 ** 53;
      const action = (url.searchParams.get("action") || "").slice(0, 60);
      const q = (url.searchParams.get("q") || "").slice(0, 100);
      const rows = (await db.prepare(
        `SELECT * FROM audit_log WHERE id < ? AND (? = '' OR action LIKE ? || '%') AND (? = '' OR user_email LIKE '%' || ? || '%' OR target LIKE '%' || ? || '%' OR detail LIKE '%' || ? || '%')
         ORDER BY id DESC LIMIT 100`).bind(before, action, action, q, q, q, q).all()).results;
      return json(200, { ok: true, items: rows });
    }
    case "users": return users(request, env, me, parseInt(sub, 10) || 0);
    case "schema": return json(200, { ok: true, models: SCHEMA });
    case "content": return content(request, env, me, parts.slice(1));
    case "media": return media(request, env, me, parts.slice(1));
    case "publish": return publish(request, env, me);
    case "site": return site(request, env, me, sub);
    default: return json(404, { ok: false, message: "Not found." });
  }
}

/* ------------------------------------------------------------------ dashboard counts, badges */

/** Number of rows, or null when the table isn't there yet. */
const countOf = async (db, sql) => { try { return (await db.prepare(sql).first())?.n ?? 0; } catch { return null; } };

async function contentCounts(env) {
  const kv = env.FREELANCE;
  const [projects, published, reviewsRaw, inquiries, pendingReviews] = await Promise.all([
    countOf(env.DB, "SELECT COUNT(*) AS n FROM portfolio_project"),
    countOf(env.DB, "SELECT COUNT(*) AS n FROM portfolio_project WHERE published = 1"),
    kv ? kv.get("reviews:public") : null,
    kv ? listRecords(kv, "inquiry:") : null,
    kv ? listRecords(kv, "review:") : null,
  ]);
  const stats = reviewStats(JSON.parse(reviewsRaw || "[]"));
  return {
    projects: projects === null ? null : { total: projects, published },
    reviews: kv ? { published: stats.count, average: stats.count ? stats.average : null, pending: pendingReviews.filter((r) => r.status === "pending").length } : null,
    inquiries: kv ? { total: inquiries.length, pending: inquiries.filter((q) => q.status === "new").length } : null,
  };
}

/** Cheap (D1 only) unless ?full=1, which also lists KV records: KV lists are limited per day, so the app asks rarely. */
async function pulse(env, url) {
  const db = env.DB;
  const [active, unread, failed, state] = await Promise.all([
    liveCount(db),
    countOf(db, "SELECT COUNT(*) AS n FROM contact_message WHERE status = 'unread'"),
    countOf(db, "SELECT COUNT(*) AS n FROM contact_message WHERE emailed = 0 AND status = 'unread'"),
    db.prepare("SELECT key, value, updated_at FROM cms_state").all().then((r) => Object.fromEntries((r.results || []).map((x) => [x.key, x])), () => ({})),
  ]);
  const change = state.last_change?.updated_at || "";
  const out = { ok: true, active, unread, undelivered: failed, unpublished: Boolean(change && change > (state.last_publish?.value || "")) };
  if (url.searchParams.get("full") && env.FREELANCE) {
    const [q, r] = await Promise.all([listRecords(env.FREELANCE, "inquiry:"), listRecords(env.FREELANCE, "review:")]);
    out.inquiries = q.filter((x) => x.status === "new").length;
    out.reviews = r.filter((x) => x.status === "pending").length;
  }
  return json(200, out);
}

/* ------------------------------------------------------------------ own profile */

async function profile(request, env, me) {
  const db = env.DB;
  if (request.method === "POST") {
    const name = String((await body(request)).name ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, 120);
    await db.prepare("UPDATE admin_user SET name = ? WHERE id = ?").bind(name, me.user.id).run();
    await audit(db, { user: me.user, action: "profile.updated", ip: clientIp(request) });
    return json(200, { ok: true, name });
  }
  const user = await db.prepare("SELECT * FROM admin_user WHERE id = ?").bind(me.user.id).first();
  const history = (await db.prepare(
    `SELECT at, action, detail, ip FROM audit_log WHERE user_id = ? AND (action LIKE 'login%' OR action LIKE 'password%' OR action LIKE 'sessions%' OR action IN ('logout', 'profile.updated'))
     ORDER BY id DESC LIMIT 30`).bind(me.user.id).all()).results;
  return json(200, { ok: true, user: publicUser(user), history });
}

/* ------------------------------------------------------------------ notification emails */

async function emailStatus(request, env, me, sub) {
  const db = env.DB;
  if (request.method === "POST" && sub === "test") {
    if (me.user.role !== "owner") return json(403, { ok: false, message: "Only the owner can send a test email." });
    if (await hitLimit(db, `email-test:${me.user.id}`, 5, 3600 * 1000)) return json(429, { ok: false, message: "Too many test emails. Try again in an hour." });
    const sent = await sendEmail(env, {
      to: owner(env), subject: "Test email from your admin panel",
      html: emailLayout({ eyebrow: "Admin panel", title: "Email delivery works", subtitle: "Contact messages, project inquiries and new reviews are sent to this address." }),
      text: emailText("Test email from your admin panel", [], [], [], "Contact messages, project inquiries and new reviews are sent to this address."),
    });
    await audit(db, { user: me.user, action: "email.test", detail: sent.ok ? "sent" : `failed ${sent.status}`, ip: clientIp(request) });
    if (!sent.ok) return json(502, { ok: false, message: sent.status ? `The email service refused the message (${sent.status}).` : sent.detail });
    return json(200, { ok: true, message: `Test email sent to ${owner(env)}.` });
  }
  if (request.method !== "GET") return json(405, { ok: false, message: "Method not allowed." });
  const [messages, inquiries] = await Promise.all([
    db.prepare("SELECT id, created_at, name, email, subject, emailed FROM contact_message WHERE status != 'spam' ORDER BY id DESC LIMIT 100").all(),
    env.FREELANCE ? listRecords(env.FREELANCE, "inquiry:") : [],
  ]);
  const log = [
    ...messages.results.map((m) => ({ kind: "message", id: m.id, at: m.created_at, name: m.name, subject: m.subject, sent: Boolean(m.emailed) })),
    ...inquiries.map((q) => ({ kind: "inquiry", id: q.id, at: q.created, name: q.name, subject: PROJECT_TYPES[q.project_type] || q.project_type, sent: Boolean(q.emailed) })),
  ].sort((a, b) => String(b.at).localeCompare(String(a.at)));
  return json(200, { ok: true, configured: Boolean(env.RESEND_API_KEY), to: owner(env), from: env.CONTACT_FROM || FROM_DEFAULT,
                     default_sender: !env.CONTACT_FROM, sent: log.filter((x) => x.sent).length, failed: log.filter((x) => !x.sent).length, log: log.slice(0, 50) });
}

/* ------------------------------------------------------------------ freelancing (live, no publish needed) */

async function freelance(request, env, me, [area = "", id = ""]) {
  if (!env.FREELANCE) return json(503, { ok: false, message: "The freelancing storage (FREELANCE) is not configured." });
  if (area === "options" && request.method === "GET") {
    return json(200, { ok: true, groups: BADGES, statuses: STATUS_LABELS, budgets: BUDGETS, timelines: TIMELINES, project_types: PROJECT_TYPES,
                       icons: SERVICE_ICON_CHOICES, default_icons: SERVICE_ICONS });
  }
  const handler = { inquiries: freelanceAdmin.inquiries, reviews: freelanceAdmin.reviews, catalog: freelanceAdmin.catalog, media: freelanceAdmin.media }[area];
  if (!handler) return json(404, { ok: false, message: "Not found." });
  const what = request.method !== "GET" && request.headers.get("Content-Type")?.includes("json") ? await request.clone().json().catch(() => ({})) : {};
  const response = await handler(request, env, id);
  if (request.method !== "GET" && response.ok) {
    const verb = request.method === "DELETE" ? "deleted" : area === "reviews" ? String(what.action) : area === "catalog" ? (id === "reset" ? "reset" : "saved")
      : area === "media" ? "uploaded" : what.status ? String(what.status) : "note_saved";
    await audit(env.DB, { user: me.user, action: `${{ inquiries: "inquiry", reviews: "review" }[area] || `freelance.${area}`}.${verb}`, target: id, ip: clientIp(request) });
  }
  return response;
}

/* ------------------------------------------------------------------ content (phase 2) */

const MAX_CONTENT = 250000;
/** Refuses an oversized save out loud; body() would quietly read it as empty. */
async function contentBody(request) {
  const text = await request.text();
  if (text.length > MAX_CONTENT) throw new CmsError(413, "That's too much content to save at once.");
  try { return JSON.parse(text)?.data || {}; } catch { return {}; }
}

const cmsFail = (err) => {
  if (err instanceof CmsError) return json(err.status, { ok: false, message: err.message, errors: err.errors });
  throw err;
};

async function content(request, env, me, [name = "", id = ""]) {
  const db = env.DB;
  const ip = clientIp(request);
  const url = new URL(request.url);
  try {
    cmsModel(name);
    const method = request.method;
    if (parseInt(request.headers.get("Content-Length") || "0", 10) > MAX_CONTENT) return json(413, { ok: false, message: "That's too much content to save at once." });
    if (method === "GET" && !id) {
      return json(200, { ok: true, items: await list(db, name, { parentColumn: url.searchParams.get("parent_col") || "", parentId: url.searchParams.get("parent_id"), q: (url.searchParams.get("q") || "").slice(0, 80) }) });
    }
    if (method === "GET") return json(200, { ok: true, item: await get(db, name, id) });
    if (method === "POST" && id === "reorder") {
      await reorder(db, name, (await body(request)).ids);
      await markChanged(db, `Reordered ${name}`);
      await audit(db, { user: me.user, action: "content.reordered", target: name, ip });
      return json(200, { ok: true });
    }
    if (method === "POST" && !id) {
      const item = await create(db, name, await contentBody(request), me.user.role);
      await markChanged(db, `Added ${name} #${item.id}`);
      await audit(db, { user: me.user, action: "content.created", target: `${name} #${item.id}`, detail: item.title || item.name || item.label || "", ip });
      return json(200, { ok: true, item });
    }
    if (method === "PUT" && id) {
      const { after, changed } = await update(db, name, id, await contentBody(request), me.user.role);
      if (changed.length) {
        await markChanged(db, `Edited ${name} #${after.id}`);
        await audit(db, { user: me.user, action: "content.updated", target: `${name} #${after.id}`, detail: changed.join(", "), ip });
      }
      return json(200, { ok: true, item: after, changed });
    }
    if (method === "DELETE" && id) {
      const row = await remove(db, name, id);
      await markChanged(db, `Deleted ${name} #${row.id}`);
      await audit(db, { user: me.user, action: "content.deleted", target: `${name} #${row.id}`, detail: row.title || row.name || row.label || "", ip });
      return json(200, { ok: true });
    }
    return json(405, { ok: false, message: "Method not allowed." });
  } catch (err) { return cmsFail(err); }
}

async function media(request, env, me, [action = "", a = "", b = ""]) {
  const db = env.DB;
  const kv = env.CMS_MEDIA;
  const ip = clientIp(request);
  const url = new URL(request.url);
  if (!kv) return json(503, { ok: false, message: "The media library storage (CMS_MEDIA) is not configured." });
  try {
    if (request.method === "GET" && !action) {
      const term = `%${(url.searchParams.get("q") || "").slice(0, 80)}%`;
      const images = (await db.prepare("SELECT id, title, slug, file, width, height, size_bytes, alt_text, keywords, category, uploaded_at FROM portfolio_mediaasset WHERE title LIKE ? OR alt_text LIKE ? OR keywords LIKE ? ORDER BY uploaded_at DESC LIMIT 300").bind(term, term, term).all()).results;
      const documents = (await db.prepare("SELECT id, title, file, category, uploaded_at FROM portfolio_mediadocument WHERE title LIKE ? ORDER BY uploaded_at DESC LIMIT 300").bind(term).all()).results;
      if (documents.length) { // PDFs have no size column: it is kept with the stored file
        const sizes = new Map((await kv.list({ prefix: "file:portfolio/library/" })).keys.map((k) => [k.name.slice(5), k.metadata?.size]));
        for (const d of documents) d.size_bytes = sizes.get(d.file) || null;
      }
      return json(200, { ok: true, images, documents });
    }
    if (request.method === "GET" && action === "raw") {
      const path = url.searchParams.get("path") || "";
      const { value, metadata } = await kv.getWithMetadata(`file:${path}`, { type: "arrayBuffer" });
      if (!value) return new Response("Not found", { status: 404 });
      return new Response(value, { headers: { "Content-Type": metadata?.type || "application/octet-stream", "Cache-Control": "private, max-age=3600",
        "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "default-src 'none'; sandbox" } });
    }
    if (request.method === "GET" && action === "usage") return json(200, { ok: true, ...(await usage(db, a, parseInt(b, 10) || 0)), row: undefined });
    if (request.method === "POST" && !action) {
      if (parseInt(request.headers.get("Content-Length") || "0", 10) > 13 * 1024 * 1024) return json(413, { ok: false, message: "That file is too large." });
      const form = await request.formData().catch(() => null);
      if (!form) return json(400, { ok: false, message: "Choose a file." });
      const out = await upload(db, kv, form.get("file"), { title: form.get("title") || "", alt: form.get("alt") || "", category: form.get("category") || "" });
      await audit(db, { user: me.user, action: "media.uploaded", target: out.path, ip });
      return json(200, { ok: true, ...out });
    }
    if (request.method === "DELETE" && action) {
      const row = await removeMedia(db, kv, action, parseInt(a, 10) || 0);
      await markChanged(db, `Deleted media ${row.file}`);
      await audit(db, { user: me.user, action: "media.deleted", target: row.file, ip });
      return json(200, { ok: true });
    }
    return json(405, { ok: false, message: "Method not allowed." });
  } catch (err) { return cmsFail(err); }
}

/* ------------------------------------------------------------------ publish */

const REPO = (env) => env.GITHUB_REPO || "NahiduzzamanDipu/MDNahiduzzamanDipu-portfolio";

async function publish(request, env, me) {
  const db = env.DB;
  const state = Object.fromEntries(((await db.prepare("SELECT key, value, updated_at FROM cms_state").all()).results || []).map((r) => [r.key, r]));
  const recent = (await db.prepare("SELECT * FROM cms_publish ORDER BY id DESC LIMIT 10").all()).results || [];
  const stale = Date.now() - 40 * 60 * 1000;
  for (const r of recent) if (["requested", "running"].includes(r.status) && Date.parse(r.requested_at) < stale) r.status = "failed";
  const lastChange = state.last_change?.updated_at || null;
  const lastPublish = state.last_publish?.value || null;
  const info = { configured: Boolean(env.GITHUB_TOKEN), last_change: lastChange, last_change_summary: state.last_change?.value || "",
                 last_publish: lastPublish, pending: Boolean(lastChange && (!lastPublish || lastChange > lastPublish)), recent };
  if (request.method === "GET") return json(200, { ok: true, ...info });
  if (request.method !== "POST") return json(405, { ok: false });
  if (!env.GITHUB_TOKEN) return json(503, { ok: false, ...info, message: "Publishing from the panel isn't connected yet (GITHUB_TOKEN). Ask for the one-time setup, or run: python tools/publish.py" });
  if (recent.some((r) => ["requested", "running"].includes(r.status))) return json(409, { ok: false, ...info, message: "A publish is already running. It usually takes 3–5 minutes." });
  const row = await db.prepare("INSERT INTO cms_publish (requested_at, requested_by, source) VALUES (?, ?, 'admin')").bind(nowIso(), me.user.email).run();
  const id = row.meta.last_row_id;
  const r = await fetch(`https://api.github.com/repos/${REPO(env)}/actions/workflows/publish-pages.yml/dispatches`, {
    method: "POST",
    headers: { Authorization: `Bearer ${env.GITHUB_TOKEN}`, Accept: "application/vnd.github+json", "User-Agent": "portfolio-admin", "X-GitHub-Api-Version": "2022-11-28" },
    body: JSON.stringify({ ref: "main", inputs: { publish_id: String(id) } }),
  }).catch((e) => ({ ok: false, status: 0, text: async () => String(e) }));
  if (!r.ok) {
    // Diagnose without revealing the token: its kind (from the public prefix) and what GitHub says it needs.
    const t = String(env.GITHUB_TOKEN).trim();
    const kind = t.startsWith("github_pat_") ? "fine-grained token" : t.startsWith("ghp_") ? "classic token"
      : `unrecognised token (${t.length} chars${t !== env.GITHUB_TOKEN ? ", has extra spaces" : ""})`;
    const needs = r.headers?.get?.("x-accepted-github-permissions");
    const detail = `[${kind}${needs ? `; GitHub needs: ${needs}` : ""}] ` + (await r.text()).slice(0, 300);
    await db.prepare("UPDATE cms_publish SET status = 'failed', finished_at = ?, detail = ? WHERE id = ?").bind(nowIso(), `GitHub ${r.status}: ${detail}`, id).run();
    await audit(db, { user: me.user, action: "publish.failed", detail: `GitHub ${r.status}`, ip: clientIp(request) });
    return json(502, { ok: false, message: `GitHub refused the publish request (${r.status}). Check the GITHUB_TOKEN permissions.` });
  }
  await audit(db, { user: me.user, action: "publish.requested", target: `#${id}`, ip: clientIp(request) });
  return json(200, { ok: true, id, message: "Publishing started. The site updates in about 3–5 minutes." });
}

/* ------------------------------------------------------------------ site visibility (instant, no publish) */

async function site(request, env, me, sub) {
  if (sub !== "maintenance") return json(404, { ok: false, message: "Not found." });
  const kv = env.CMS_MEDIA;
  if (!kv) return json(503, { ok: false, message: "CMS_MEDIA storage is not configured." });
  if (request.method === "GET") return json(200, { ok: true, ...(JSON.parse((await kv.get("site:maintenance")) || "null") || { on: false, message: "" }) });
  if (me.user.role !== "owner") return json(403, { ok: false, message: "Only the owner can take the site offline." });
  const b = await body(request);
  const value = { on: Boolean(b.on), message: String(b.message ?? "").replace(/[\u0000-\u001f]/g, " ").trim().slice(0, 300), at: nowIso(), by: me.user.email };
  await kv.put("site:maintenance", JSON.stringify(value));
  await audit(env.DB, { user: me.user, action: value.on ? "site.maintenance_on" : "site.maintenance_off", detail: value.message, ip: clientIp(request) });
  return json(200, { ok: true, ...value });
}
