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
 *   GET  users | POST users {email, name, role} | POST users/<id> {role|is_active|reset_password}   (owner only)
 */
import {
  ABSOLUTE_MS, COOKIE, IDLE_MS, LOCK_AFTER, LOCK_MS, audit, clientIp, createSession, currentAdmin, generatePassword,
  hashPassword, hitLimit, json, nowIso, passwordProblem, publicUser, randomToken, readCookie, sessionCookie, sha256,
  verifyPassword, writeAllowed,
} from "../../../functions-lib/admin.js";
import { DAY_MS, TZ_OFFSET_MS, dayStart, headline, live, report } from "../../../functions-lib/analytics.js";
import { EMAIL, emailLayout, emailText, sendEmail } from "../../../functions-lib/freelance.js";

const RESET_MS = 30 * 60 * 1000;
const DUMMY_HASH = "pbkdf2$100000$AAAAAAAAAAAAAAAAAAAAAA==$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=";
const MESSAGE_STATUSES = ["unread", "read", "archived", "spam"];

const body = async (request) => {
  if (parseInt(request.headers.get("Content-Length") || "0", 10) > 20000) return {};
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
      const rows = (await db.prepare("SELECT token_hash, created_at, last_seen_at, expires_at, ip, user_agent FROM admin_session WHERE user_id = ? ORDER BY last_seen_at DESC")
        .bind(me.user.id).all()).results;
      return json(200, { ok: true, items: rows.map((r) => ({ current: r.token_hash === me.tokenHash, created_at: r.created_at, last_seen_at: r.last_seen_at, ip: r.ip, user_agent: r.user_agent })) });
    }
    case "dashboard": {
      const [head, now, unread, recent] = await Promise.all([
        headline(db),
        live(db),
        db.prepare("SELECT COUNT(*) AS n FROM contact_message WHERE status = 'unread'").first(),
        db.prepare("SELECT at, user_email, action, target FROM audit_log ORDER BY id DESC LIMIT 8").all(),
      ]);
      const week = await report(db, dayStart(Date.now()) - 13 * DAY_MS, Date.now() + 1);
      return json(200, { ok: true, headline: head, live: now, unread_messages: unread?.n || 0, recent: recent.results, trend: week.days, totals_14: week.totals });
    }
    case "analytics": return json(200, { ok: true, ...(await report(db, ...Object.values(parseRange(url)))), headline: await headline(db) });
    case "live": return json(200, { ok: true, ...(await live(db)) });
    case "messages": {
      if (method === "GET") {
        const status = url.searchParams.get("status");
        const rows = MESSAGE_STATUSES.includes(status)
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
    default: return json(404, { ok: false, message: "Not found." });
  }
}
