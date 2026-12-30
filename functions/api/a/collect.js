/**
 * POST /api/a/collect — first-party analytics beacon (static/js/a.js).
 * Body: { t: "pv" | "hb" | "end", vid, sid, path, title?, ref?, utm?, w? }
 * Always answers 204 quickly; invalid or bot traffic is dropped silently.
 */
import { BOT, LIVE_MS, classifyBrowser, classifyDevice, classifySource } from "../../../functions-lib/analytics.js";

const ID = /^[a-zA-Z0-9-]{8,64}$/;
const done = () => new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
const clean = (v, max) => String(v ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, max);

export async function onRequestPost({ request, env, waitUntil }) {
  const db = env.DB;
  if (!db) return done();
  const ua = request.headers.get("User-Agent") || "";
  if (!ua || BOT.test(ua)) return done();
  const origin = request.headers.get("Origin");
  const host = new URL(request.url).host;
  try { if (origin && new URL(origin).host !== host) return done(); } catch { return done(); }
  if (parseInt(request.headers.get("Content-Length") || "0", 10) > 4000) return done();

  let b;
  try { b = JSON.parse(await request.text()); } catch { return done(); }
  const { t, vid, sid } = b || {};
  if (!["pv", "hb", "end"].includes(t) || !ID.test(vid || "") || !ID.test(sid || "")) return done();
  let path = clean(b.path, 300);
  if (!path.startsWith("/") || path.startsWith("/admin") || path.includes("/admin/") || path.startsWith("/api/")) return done();
  path = path.split("?")[0].split("#")[0] || "/";
  const title = clean(b.title, 200);
  const now = Date.now();
  const country = request.cf?.country || "";
  const device = classifyDevice(ua, parseInt(b.w, 10) || 0);

  const work = (async () => {
    if (t === "end") {
      await db.batch([
        db.prepare("DELETE FROM an_live WHERE session_id = ?").bind(sid),
        db.prepare("UPDATE an_session SET last_seen = MAX(last_seen, ?) WHERE id = ?").bind(now, sid),
      ]);
      return;
    }
    const session = await db.prepare("SELECT id, pageviews, started_at FROM an_session WHERE id = ?").bind(sid).first();
    if (t === "hb") {
      if (!session) return; // heartbeats never create sessions
      await db.batch([
        db.prepare("UPDATE an_session SET last_seen = ? WHERE id = ?").bind(now, sid),
        db.prepare("UPDATE an_visitor SET last_seen = ? WHERE id = ?").bind(now, vid),
        db.prepare(`INSERT INTO an_live (session_id, visitor_id, path, title, device, country, started_at, last_seen)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                    ON CONFLICT(session_id) DO UPDATE SET path = excluded.path, title = excluded.title, last_seen = excluded.last_seen`)
          .bind(sid, vid, path, title, device, country, session.started_at, now),
      ]);
      return;
    }
    // page view
    if (session && session.pageviews >= 500) return;
    const visitor = await db.prepare("SELECT id FROM an_visitor WHERE id = ?").bind(vid).first();
    const stmts = [];
    if (!visitor) stmts.push(db.prepare("INSERT INTO an_visitor (id, first_seen, last_seen) VALUES (?, ?, ?)").bind(vid, now, now));
    else stmts.push(db.prepare("UPDATE an_visitor SET last_seen = ? WHERE id = ?").bind(now, vid));
    let started = session?.started_at ?? now;
    if (!session) {
      const { source, referrerHost } = classifySource(clean(b.ref, 500), clean(b.utm, 60), host.replace(/^www\./, ""));
      stmts.push(db.prepare(`INSERT OR IGNORE INTO an_session (id, visitor_id, started_at, last_seen, pageviews, is_new, entry_path, referrer_host, source, device, browser, country)
                             VALUES (?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?, ?)`)
        .bind(sid, vid, now, now, visitor ? 0 : 1, path, referrerHost, source, device, classifyBrowser(ua), country));
    }
    stmts.push(db.prepare("UPDATE an_session SET pageviews = pageviews + 1, last_seen = ? WHERE id = ?").bind(now, sid));
    stmts.push(db.prepare("INSERT INTO an_pageview (session_id, visitor_id, at, path, title) VALUES (?, ?, ?, ?, ?)").bind(sid, vid, now, path, title));
    stmts.push(db.prepare(`INSERT INTO an_live (session_id, visitor_id, path, title, device, country, started_at, last_seen)
                           VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                           ON CONFLICT(session_id) DO UPDATE SET path = excluded.path, title = excluded.title, last_seen = excluded.last_seen`)
      .bind(sid, vid, path, title, device, country, started, now));
    // Housekeeping, now and then: stale live rows and very old raw page views.
    if (Math.random() < 0.05) {
      stmts.push(db.prepare("DELETE FROM an_live WHERE last_seen < ?").bind(now - 2 * LIVE_MS));
      stmts.push(db.prepare("DELETE FROM an_pageview WHERE at < ?").bind(now - 400 * 86400000));
    }
    await db.batch(stmts);
  })().catch((err) => console.error("collect failed", err));

  if (typeof waitUntil === "function") waitUntil(work); else await work;
  return done();
}
