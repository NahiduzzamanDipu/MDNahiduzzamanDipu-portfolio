/**
 * First-party analytics on D1. Methodology (also in DEPLOYMENT.md):
 *  - Visitor: a random id kept in the browser's localStorage (no cookie, no fingerprinting).
 *  - Session: a random id in sessionStorage; a new one starts after 30 minutes without activity.
 *  - Page view: one per page load. Heartbeat: every 30 s while the tab is visible.
 *  - Live: a session counts as active for 100 s after its last page view or heartbeat.
 *  - Duration: last activity − session start (heartbeats make this accurate to ~30 s).
 *  - Bounce: a session with one page view and under 10 s of activity.
 *  - Bots, headless browsers, admin pages and visitors with Do Not Track / Global Privacy Control are not counted.
 *  - Days are Dhaka days (UTC+6).
 */

export const LIVE_MS = 100 * 1000;
export const DAY_MS = 86400000;
export const TZ_OFFSET_MS = 6 * 3600 * 1000; // Asia/Dhaka, no DST

export const BOT = /bot|crawl|spider|slurp|preview|headless|lighthouse|pagespeed|curl|wget|python-requests|httpclient|facebookexternalhit|embedly|monitor|uptime/i;

export function classifyDevice(ua = "", width = 0) {
  if (/iPad|Tablet|PlayBook|Silk|(Android(?!.*Mobile))/i.test(ua)) return "Tablet";
  if (/Mobi|iPhone|iPod|Android|Windows Phone/i.test(ua)) return "Mobile";
  if (width && width < 600) return "Mobile";
  return "Desktop";
}

export function classifyBrowser(ua = "") {
  if (/Edg\//.test(ua)) return "Edge";
  if (/OPR\/|Opera/.test(ua)) return "Opera";
  if (/SamsungBrowser/.test(ua)) return "Samsung Internet";
  if (/Firefox\//.test(ua)) return "Firefox";
  if (/Chrome\//.test(ua)) return "Chrome";
  if (/Safari\//.test(ua)) return "Safari";
  return "Other";
}

const SEARCH = [["google.", "Google"], ["bing.", "Bing"], ["duckduckgo.", "DuckDuckGo"], ["yahoo.", "Yahoo"], ["yandex.", "Yandex"], ["baidu.", "Baidu"], ["ecosia.", "Ecosia"]];
const SOCIAL = [["facebook.", "Facebook"], ["fb.", "Facebook"], ["instagram.", "Instagram"], ["linkedin.", "LinkedIn"], ["lnkd.in", "LinkedIn"],
  ["t.co", "X / Twitter"], ["twitter.", "X / Twitter"], ["x.com", "X / Twitter"], ["reddit.", "Reddit"], ["youtube.", "YouTube"],
  ["whatsapp.", "WhatsApp"], ["telegram.", "Telegram"], ["t.me", "Telegram"]];

/** referrer: full URL or ""; utm: utm_source from the landing URL; host: this site's host. */
export function classifySource(referrer = "", utm = "", host = "") {
  if (utm) return { source: `Campaign: ${utm.slice(0, 40)}`, referrerHost: "" };
  let refHost = "";
  try { refHost = new URL(referrer).hostname.replace(/^www\./, ""); } catch { /* none */ }
  if (!refHost || refHost === host) return { source: "Direct", referrerHost: "" };
  const has = (needle) => refHost === needle || refHost.includes(needle);
  for (const [n, label] of SEARCH) if (has(n)) return { source: `Search: ${label}`, referrerHost: refHost };
  for (const [n, label] of SOCIAL) if (has(n)) return { source: `Social: ${label}`, referrerHost: refHost };
  if (has("github.com")) return { source: "GitHub", referrerHost: refHost };
  return { source: `Referral: ${refHost}`.slice(0, 80), referrerHost: refHost };
}

/** Start of the Dhaka day containing ts. */
export const dayStart = (ts) => Math.floor((ts + TZ_OFFSET_MS) / DAY_MS) * DAY_MS - TZ_OFFSET_MS;
export const dayKey = (ts) => new Date(dayStart(ts) + TZ_OFFSET_MS).toISOString().slice(0, 10);

const one = async (db, sql, ...args) => (await db.prepare(sql).bind(...args).first()) || {};
const all = async (db, sql, ...args) => (await db.prepare(sql).bind(...args).all()).results || [];

export async function visitorsBetween(db, from, to) {
  return (await one(db, "SELECT COUNT(DISTINCT visitor_id) AS n FROM an_session WHERE started_at >= ? AND started_at < ?", from, to)).n || 0;
}

export async function headline(db, now = Date.now()) {
  const today = dayStart(now);
  const [total, todayN, yesterday, d7, d30, d90, views] = await Promise.all([
    one(db, "SELECT COUNT(*) AS n FROM an_visitor"),
    visitorsBetween(db, today, now + 1),
    visitorsBetween(db, today - DAY_MS, today),
    visitorsBetween(db, today - 6 * DAY_MS, now + 1),
    visitorsBetween(db, today - 29 * DAY_MS, now + 1),
    visitorsBetween(db, today - 89 * DAY_MS, now + 1),
    one(db, "SELECT COUNT(*) AS n FROM an_pageview"),
  ]);
  return { total_visitors: total.n || 0, today: todayN, yesterday, last_7: d7, last_30: d30, last_90: d90, total_pageviews: views.n || 0 };
}

/** Everything for the analytics page over [from, to). */
export async function report(db, from, to) {
  const ARGS = [from, to];
  const bucket = (expr) => `((${expr}) + ${TZ_OFFSET_MS}) / ${DAY_MS}`;
  const [sessions, views, daily, dailyViews, weekly, monthly, pages, sources, devices, countries, browsers] = await Promise.all([
    one(db, `SELECT COUNT(*) AS sessions, COUNT(DISTINCT visitor_id) AS visitors,
                    COUNT(DISTINCT CASE WHEN is_new = 1 THEN visitor_id END) AS new_visitors,
                    COUNT(DISTINCT CASE WHEN is_new = 0 THEN visitor_id END) AS returning_visitors,
                    AVG(last_seen - started_at) AS avg_duration_ms,
                    SUM(CASE WHEN pageviews <= 1 AND last_seen - started_at < 10000 THEN 1 ELSE 0 END) AS bounces
               FROM an_session WHERE started_at >= ? AND started_at < ?`, ...ARGS),
    one(db, "SELECT COUNT(*) AS n FROM an_pageview WHERE at >= ? AND at < ?", ...ARGS),
    all(db, `SELECT ${bucket("started_at")} AS d, COUNT(DISTINCT visitor_id) AS visitors, COUNT(*) AS sessions
               FROM an_session WHERE started_at >= ? AND started_at < ? GROUP BY d ORDER BY d`, ...ARGS),
    all(db, `SELECT ${bucket("at")} AS d, COUNT(*) AS views FROM an_pageview WHERE at >= ? AND at < ? GROUP BY d ORDER BY d`, ...ARGS),
    all(db, `SELECT (${bucket("started_at")} + 3) / 7 AS w, MIN(started_at) AS first, COUNT(DISTINCT visitor_id) AS visitors, SUM(pageviews) AS views
               FROM an_session WHERE started_at >= ? AND started_at < ? GROUP BY w ORDER BY w`, ...ARGS),
    all(db, `SELECT strftime('%Y-%m', (started_at + ${TZ_OFFSET_MS}) / 1000, 'unixepoch') AS m, COUNT(DISTINCT visitor_id) AS visitors, SUM(pageviews) AS views
               FROM an_session WHERE started_at >= ? AND started_at < ? GROUP BY m ORDER BY m`, ...ARGS),
    all(db, `SELECT path, MAX(title) AS title, COUNT(*) AS views, COUNT(DISTINCT visitor_id) AS visitors
               FROM an_pageview WHERE at >= ? AND at < ? GROUP BY path ORDER BY views DESC LIMIT 15`, ...ARGS),
    all(db, `SELECT source AS label, COUNT(*) AS sessions FROM an_session WHERE started_at >= ? AND started_at < ? GROUP BY source ORDER BY sessions DESC LIMIT 12`, ...ARGS),
    all(db, `SELECT device AS label, COUNT(*) AS sessions FROM an_session WHERE started_at >= ? AND started_at < ? GROUP BY device ORDER BY sessions DESC`, ...ARGS),
    all(db, `SELECT CASE WHEN country = '' THEN 'Unknown' ELSE country END AS label, COUNT(*) AS sessions
               FROM an_session WHERE started_at >= ? AND started_at < ? GROUP BY label ORDER BY sessions DESC LIMIT 15`, ...ARGS),
    all(db, `SELECT browser AS label, COUNT(*) AS sessions FROM an_session WHERE started_at >= ? AND started_at < ? GROUP BY browser ORDER BY sessions DESC`, ...ARGS),
  ]);
  const byDay = new Map();
  for (const r of daily) byDay.set(r.d, { visitors: r.visitors, sessions: r.sessions, views: 0 });
  for (const r of dailyViews) byDay.set(r.d, { ...(byDay.get(r.d) || { visitors: 0, sessions: 0 }), views: r.views });
  const days = [];
  for (let t = dayStart(from); t < to; t += DAY_MS) {
    const d = Math.floor((t + TZ_OFFSET_MS) / DAY_MS);
    days.push({ day: dayKey(t), ...(byDay.get(d) || { visitors: 0, sessions: 0, views: 0 }) });
  }
  const n = sessions.sessions || 0;
  return {
    range: { from, to },
    totals: {
      visitors: sessions.visitors || 0,
      sessions: n,
      pageviews: views.n || 0,
      new_visitors: sessions.new_visitors || 0,
      returning_visitors: sessions.returning_visitors || 0,
      avg_session_seconds: Math.round((sessions.avg_duration_ms || 0) / 1000),
      bounce_rate: n ? Math.round(((sessions.bounces || 0) / n) * 1000) / 10 : null,
      pages_per_session: n ? Math.round(((views.n || 0) / n) * 10) / 10 : 0,
    },
    days,
    weeks: weekly.map((r) => ({ week_of: dayKey(r.first), visitors: r.visitors, views: r.views || 0 })),
    months: monthly.map((r) => ({ month: r.m, visitors: r.visitors, views: r.views || 0 })),
    pages, sources, devices, countries, browsers,
  };
}

/** Visitors and page views per hour for one Dhaka day, up to the current hour. */
export async function hourly(db, from, to) {
  const HOUR = 3600000;
  const [v, p] = await Promise.all([
    all(db, `SELECT (started_at - ?) / ${HOUR} AS h, COUNT(DISTINCT visitor_id) AS n FROM an_session WHERE started_at >= ? AND started_at < ? GROUP BY h`, from, from, to),
    all(db, `SELECT (at - ?) / ${HOUR} AS h, COUNT(*) AS n FROM an_pageview WHERE at >= ? AND at < ? GROUP BY h`, from, from, to),
  ]);
  const pick = (rows, h) => rows.find((r) => r.h === h)?.n || 0;
  return Array.from({ length: Math.min(24, Math.ceil((to - from) / HOUR)) }, (_, h) => (
    { hour: `${String(h).padStart(2, "0")}:00`, visitors: pick(v, h), views: pick(p, h) }));
}

/**
 * Totals for the same-length period just before [from, to), shifted by whole days so a partial today is
 * compared with the same hours. Null when tracking hadn't started by then: there is nothing real to compare.
 */
export async function previousTotals(db, from, to) {
  const shift = Math.ceil((to - from) / DAY_MS) * DAY_MS;
  const [a, b] = [from - shift, to - shift];
  const first = (await one(db, "SELECT MIN(started_at) AS n FROM an_session")).n;
  if (!first || dayStart(first) > a) return null;
  const [s, v] = await Promise.all([
    one(db, `SELECT COUNT(*) AS sessions, COUNT(DISTINCT visitor_id) AS visitors, AVG(last_seen - started_at) AS ms,
                    SUM(CASE WHEN pageviews <= 1 AND last_seen - started_at < 10000 THEN 1 ELSE 0 END) AS bounces
               FROM an_session WHERE started_at >= ? AND started_at < ?`, a, b),
    one(db, "SELECT COUNT(*) AS n FROM an_pageview WHERE at >= ? AND at < ?", a, b),
  ]);
  return { visitors: s.visitors || 0, sessions: s.sessions || 0, pageviews: v.n || 0,
           avg_session_seconds: Math.round((s.ms || 0) / 1000),
           bounce_rate: s.sessions ? Math.round(((s.bounces || 0) / s.sessions) * 1000) / 10 : null };
}

/** Where sessions came from, in detail, over [from, to). */
export async function sourcesReport(db, from, to) {
  const range = "started_at >= ? AND started_at < ?";
  const [sources, referrers, landing] = await Promise.all([
    all(db, `SELECT source AS label, COUNT(*) AS sessions, COUNT(DISTINCT visitor_id) AS visitors, SUM(pageviews) AS views,
                    AVG(last_seen - started_at) AS ms,
                    SUM(CASE WHEN pageviews <= 1 AND last_seen - started_at < 10000 THEN 1 ELSE 0 END) AS bounces
               FROM an_session WHERE ${range} GROUP BY source ORDER BY sessions DESC LIMIT 100`, from, to),
    all(db, `SELECT referrer_host AS label, COUNT(*) AS sessions FROM an_session WHERE ${range} AND referrer_host != '' GROUP BY referrer_host ORDER BY sessions DESC LIMIT 15`, from, to),
    all(db, `SELECT entry_path AS label, COUNT(*) AS sessions FROM an_session WHERE ${range} AND entry_path != '' GROUP BY entry_path ORDER BY sessions DESC LIMIT 15`, from, to),
  ]);
  const channel = (label) => (/^(Search|Social|Referral|Campaign):/.exec(label)?.[1] || (label === "GitHub" ? "Referral" : label));
  const channels = {};
  const rows = sources.map((r) => {
    const c = channel(r.label);
    channels[c] = (channels[c] || 0) + r.sessions;
    return { label: r.label, channel: c, sessions: r.sessions, visitors: r.visitors, views: r.views || 0,
             avg_session_seconds: Math.round((r.ms || 0) / 1000), bounce_rate: Math.round(((r.bounces || 0) / r.sessions) * 1000) / 10 };
  });
  return {
    sessions: rows.reduce((n, r) => n + r.sessions, 0), sources: rows, referrers, landing,
    channels: Object.entries(channels).map(([label, sessions]) => ({ label, sessions })).sort((x, y) => y.sessions - x.sessions),
  };
}

/** The latest page views of the past day. No visitor or session ids leave the database. */
export const recentViews = async (db, now = Date.now()) =>
  (await all(db, `SELECT p.at, p.path, p.title, s.device, s.country, s.source FROM an_pageview p LEFT JOIN an_session s ON s.id = p.session_id
                   WHERE p.at > ? ORDER BY p.id DESC LIMIT 20`, now - DAY_MS))
    .map(({ at, ...r }) => ({ ...r, seconds_ago: Math.max(0, Math.round((now - at) / 1000)) }));

export const liveCount = async (db, now = Date.now()) =>
  (await one(db, "SELECT COUNT(*) AS n FROM an_live WHERE last_seen > ?", now - LIVE_MS)).n || 0;

export async function live(db, now = Date.now()) {
  const rows = await all(db, `SELECT path, title, device, country, started_at, last_seen FROM an_live WHERE last_seen > ? ORDER BY last_seen DESC LIMIT 200`, now - LIVE_MS);
  const pages = {};
  for (const r of rows) pages[r.path] = (pages[r.path] || 0) + 1;
  return {
    active: rows.length,
    pages: Object.entries(pages).map(([path, count]) => ({ path, count })).sort((a, b) => b.count - a.count),
    visitors: rows.map((r) => ({ path: r.path, title: r.title, device: r.device, country: r.country,
                                 on_site_seconds: Math.round((now - r.started_at) / 1000), seen_seconds_ago: Math.round((now - r.last_seen) / 1000) })),
    at: now,
  };
}
