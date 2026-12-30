#!/usr/bin/env node
/**
 * One-time admin provisioning for the Cloudflare D1 admin panel.
 *
 *   node tools/provision-admin.mjs                     create the owner account (mdnahiduzzamandipu@gmail.com) on the live database
 *   node tools/provision-admin.mjs --reset             give an existing account a new temporary password
 *   node tools/provision-admin.mjs --email x@y.z       another address
 *   node tools/provision-admin.mjs --local             the local development database (wrangler pages dev)
 *
 * A cryptographically random temporary password is generated here, hashed with PBKDF2 (same format as the
 * Workers code), and only the hash is sent to D1 — through a temporary SQL file, so it never appears in a
 * command line or shell history. The password is printed once, to this terminal only, and is never written
 * to disk or logged. The account must change it at first sign-in before it can do anything else.
 */
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { generatePassword, hashPassword, passwordProblem } from "../functions-lib/admin.js";

const args = process.argv.slice(2);
const flag = (name) => args.includes(name);
const value = (name, fallback) => {
  const i = args.indexOf(name);
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
};
const email = value("--email", "mdnahiduzzamandipu@gmail.com").trim().toLowerCase();
const where = flag("--local") ? "--local" : "--remote";
const persist = flag("--local") ? ["--persist-to", ".wrangler/state"] : [];

if (!/^[^\s@'"]+@[^\s@'"]+\.[^\s@'"]{2,}$/.test(email)) {
  console.error("That email address doesn't look valid.");
  process.exit(1);
}

/** Read-only queries: --command returns rows (with --remote, --file only returns an upload summary). */
function d1read(sql) {
  const win = process.platform === "win32";
  const r = spawnSync("npx", ["-y", "wrangler@4", "d1", "execute", "portfolio", where, ...persist, "--command", win ? `"${sql}"` : sql, "--json"],
    { encoding: "utf8", shell: win });
  if (r.status !== 0) {
    console.error((r.stderr || r.stdout || "").split("\n").filter((l) => /error|✘/i.test(l)).join("\n") || "wrangler failed");
    process.exit(1);
  }
  return JSON.parse(r.stdout.slice(r.stdout.indexOf("[")));
}

/** Writes go through a temporary SQL file so the password hash never appears in a command line. */
function d1(sql) {
  const dir = mkdtempSync(join(tmpdir(), "adm-"));
  const file = join(dir, "q.sql");
  try {
    writeFileSync(file, sql, { mode: 0o600 });
    const r = spawnSync("npx", ["-y", "wrangler@4", "d1", "execute", "portfolio", where, ...persist, "--file", file, "--json", "--yes"],
      { encoding: "utf8", shell: process.platform === "win32" });
    if (r.status !== 0) {
      console.error((r.stderr || r.stdout || "").split("\n").filter((l) => /error|✘/i.test(l)).join("\n") || "wrangler failed");
      process.exit(1);
    }
    const start = r.stdout.indexOf("[");
    return JSON.parse(r.stdout.slice(start));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const existing = d1read(`SELECT id, role FROM admin_user WHERE email = '${email}'`)[0]?.results?.[0];
if (flag("--check")) {
  console.log(existing ? `Account exists for ${email} (${existing.role}).` : `No account for ${email} yet.`);
  process.exit(0);
}
if (existing && !flag("--reset")) {
  console.error(`An admin account for ${email} already exists. Use --reset to give it a new temporary password,`);
  console.error("or use “Forgot password” on the sign-in page.");
  process.exit(1);
}

let password = generatePassword();
while (passwordProblem(password, email)) password = generatePassword();
const hash = await hashPassword(password);
const now = new Date().toISOString();

if (existing) {
  d1(`UPDATE admin_user SET password_hash = '${hash}', must_change_password = 1, failed_logins = 0, locked_until = 0, is_active = 1 WHERE id = ${existing.id};
DELETE FROM admin_session WHERE user_id = ${existing.id};
DELETE FROM admin_reset WHERE user_id = ${existing.id};
INSERT INTO audit_log (at, user_email, action, target, detail) VALUES ('${now}', 'provisioning script', 'password.temporary_issued', '${email}', '${where}');`);
} else {
  const role = (d1read("SELECT COUNT(*) AS n FROM admin_user")[0]?.results?.[0]?.n || 0) === 0 ? "owner" : "editor";
  d1(`INSERT INTO admin_user (email, name, role, password_hash, must_change_password, created_at) VALUES ('${email}', 'MD Nahiduzzaman Dipu', '${role}', '${hash}', 1, '${now}');
INSERT INTO audit_log (at, user_email, action, target, detail) VALUES ('${now}', 'provisioning script', 'user.provisioned', '${email}', '${role} ${where}');`);
}

const site = flag("--local") ? "http://localhost:8788" : "https://mdnahiduzzaman-dipu.pages.dev";
console.log("");
console.log("  Admin account ready:", email);
console.log("  Temporary password (shown once — copy it now):");
console.log("");
console.log("      " + password);
console.log("");
console.log(`  Sign in at ${site}/admin/login/ — you'll have to choose a new password before anything else.`);
console.log("  The temporary password stops working as soon as you change it.");
console.log("");
password = "";
