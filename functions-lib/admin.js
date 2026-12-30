/**
 * Admin security core for Cloudflare Pages Functions + D1.
 *
 * Passwords: PBKDF2-SHA256, 100,000 iterations (the Workers runtime maximum), 16-byte random salt,
 * stored as "pbkdf2$<iterations>$<salt b64>$<hash b64>". Never stored or logged in plain text.
 * Sessions: random 32-byte token in an HttpOnly, Secure, SameSite=Strict cookie scoped to /api/admin;
 * only its SHA-256 is stored. 12 hours idle, 7 days absolute.
 */

export const COOKIE = "adm_session";
export const PBKDF2_ITERATIONS = 100000;
export const IDLE_MS = 12 * 3600 * 1000;
export const ABSOLUTE_MS = 7 * 24 * 3600 * 1000;
export const LOCK_AFTER = 5;
export const LOCK_MS = 15 * 60 * 1000;

const enc = new TextEncoder();
const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)));
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

export const json = (status, body, headers = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...headers },
  });

export function randomToken(bytes = 32) {
  const a = crypto.getRandomValues(new Uint8Array(bytes));
  return b64(a).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export async function sha256(text) {
  const hash = await crypto.subtle.digest("SHA-256", enc.encode(text));
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function pbkdf2(password, salt, iterations) {
  const key = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveBits"]);
  return crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations }, key, 256);
}

export async function hashPassword(password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const bits = await pbkdf2(password, salt, PBKDF2_ITERATIONS);
  return `pbkdf2$${PBKDF2_ITERATIONS}$${b64(salt)}$${b64(bits)}`;
}

/** Constant-time comparison of the derived key. */
export async function verifyPassword(password, stored) {
  const [scheme, iter, saltB64, hashB64] = String(stored || "").split("$");
  if (scheme !== "pbkdf2" || !iter || !saltB64 || !hashB64) return false;
  const bits = new Uint8Array(await pbkdf2(password, unb64(saltB64), parseInt(iter, 10)));
  const want = unb64(hashB64);
  if (bits.length !== want.length) return false;
  let diff = 0;
  for (let i = 0; i < bits.length; i++) diff |= bits[i] ^ want[i];
  return diff === 0;
}

const COMMON = ["password", "123456", "qwerty", "letmein", "admin", "welcome", "iloveyou", "dragon", "monkey", "portfolio"];

/** Returns an error message, or "" when the password is acceptable. */
export function passwordProblem(password, email = "") {
  const p = String(password || "");
  if (p.length < 12) return "Use at least 12 characters.";
  if (p.length > 200) return "Use at most 200 characters.";
  const classes = [/[a-z]/, /[A-Z]/, /[0-9]/, /[^A-Za-z0-9]/].filter((r) => r.test(p)).length;
  if (p.length < 16 && classes < 3) return "Mix at least three of: lowercase, uppercase, numbers, symbols — or use 16+ characters.";
  const lower = p.toLowerCase();
  const local = String(email).split("@")[0].toLowerCase();
  if (local.length >= 4 && lower.includes(local)) return "Don't include your email name in the password.";
  if (COMMON.some((w) => lower.includes(w))) return "That password contains a very common word.";
  if (/^(.)\1+$/.test(p)) return "That password is too repetitive.";
  return "";
}

/** A strong random password: 20 characters, all four character classes. */
export function generatePassword() {
  const sets = ["abcdefghijkmnpqrstuvwxyz", "ABCDEFGHJKLMNPQRSTUVWXYZ", "23456789", "!#%+=?@^_-"];
  const all = sets.join("");
  const pick = (s) => s[crypto.getRandomValues(new Uint32Array(1))[0] % s.length];
  const chars = sets.map(pick);
  while (chars.length < 20) chars.push(pick(all));
  for (let i = chars.length - 1; i > 0; i--) {
    const j = crypto.getRandomValues(new Uint32Array(1))[0] % (i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join("");
}

export const clientIp = (request) => request.headers.get("CF-Connecting-IP") || "";
export const nowIso = () => new Date().toISOString();

export function readCookie(request, name) {
  for (const part of (request.headers.get("Cookie") || "").split(";")) {
    const [k, ...rest] = part.trim().split("=");
    if (k === name) return rest.join("=");
  }
  return "";
}

export function sessionCookie(token, maxAgeSeconds) {
  return `${COOKIE}=${token}; Path=/api/admin; HttpOnly; Secure; SameSite=Strict; Max-Age=${maxAgeSeconds}`;
}

/** Writes from the admin app must be same-origin and carry the X-Admin-Request header (CSRF defence in depth). */
export function writeAllowed(request) {
  if (request.method === "GET" || request.method === "HEAD") return true;
  if (request.headers.get("X-Admin-Request") !== "1") return false;
  const origin = request.headers.get("Origin");
  if (!origin) return false;
  try {
    return new URL(origin).host === new URL(request.url).host;
  } catch {
    return false;
  }
}

/** Fixed-window counter in D1. Returns true when the limit has been reached (and counts this hit). */
export async function hitLimit(db, key, limit, windowMs) {
  const now = Date.now();
  const row = await db.prepare("SELECT count, window_start FROM rate_limit WHERE key = ?").bind(key).first();
  if (!row || now - row.window_start > windowMs) {
    await db.prepare("INSERT INTO rate_limit (key, count, window_start) VALUES (?, 1, ?) ON CONFLICT(key) DO UPDATE SET count = 1, window_start = excluded.window_start")
      .bind(key, now).run();
    return false;
  }
  if (row.count >= limit) return true;
  await db.prepare("UPDATE rate_limit SET count = count + 1 WHERE key = ?").bind(key).run();
  return false;
}

export async function audit(db, { user, action, target = "", detail = "", ip = "" }) {
  try {
    await db.prepare("INSERT INTO audit_log (at, user_id, user_email, action, target, detail, ip) VALUES (?, ?, ?, ?, ?, ?, ?)")
      .bind(nowIso(), user?.id ?? null, user?.email ?? "", action, String(target).slice(0, 300),
            (typeof detail === "string" ? detail : JSON.stringify(detail)).slice(0, 2000), ip).run();
  } catch (err) {
    console.error("audit failed", err);
  }
}

export async function createSession(db, user, request) {
  const token = randomToken();
  const now = Date.now();
  await db.prepare("INSERT INTO admin_session (token_hash, user_id, created_at, expires_at, last_seen_at, ip, user_agent) VALUES (?, ?, ?, ?, ?, ?, ?)")
    .bind(await sha256(token), user.id, now, now + IDLE_MS, now, clientIp(request),
          (request.headers.get("User-Agent") || "").slice(0, 200)).run();
  return token;
}

/** Resolves the signed-in admin, sliding the idle expiry. Returns { user, tokenHash } or null. */
export async function currentAdmin(db, request) {
  const token = readCookie(request, COOKIE);
  if (!token || token.length < 30) return null;
  const tokenHash = await sha256(token);
  const row = await db.prepare(
    `SELECT s.token_hash, s.created_at, s.expires_at, u.id, u.email, u.name, u.role, u.must_change_password, u.is_active
       FROM admin_session s JOIN admin_user u ON u.id = s.user_id WHERE s.token_hash = ?`).bind(tokenHash).first();
  const now = Date.now();
  if (!row || !row.is_active || row.expires_at < now || now - row.created_at > ABSOLUTE_MS) {
    if (row) await db.prepare("DELETE FROM admin_session WHERE token_hash = ?").bind(tokenHash).run();
    return null;
  }
  if (now - (row.expires_at - IDLE_MS) > 60000) {
    await db.prepare("UPDATE admin_session SET expires_at = ?, last_seen_at = ? WHERE token_hash = ?")
      .bind(Math.min(now + IDLE_MS, row.created_at + ABSOLUTE_MS), now, tokenHash).run();
  }
  return {
    tokenHash,
    user: { id: row.id, email: row.email, name: row.name, role: row.role, must_change_password: Boolean(row.must_change_password) },
  };
}

export const publicUser = (u) => ({
  id: u.id, email: u.email, name: u.name, role: u.role, is_active: Boolean(u.is_active ?? 1),
  must_change_password: Boolean(u.must_change_password), last_login_at: u.last_login_at || null,
  created_at: u.created_at || null, password_changed_at: u.password_changed_at || null,
});
