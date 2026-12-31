import { handleDomain } from "../functions-lib/domains.js";

const STATIC_PREFIXES = ["/static/", "/_next/", "/assets/"];


/** Owner-controlled "site offline" switch (admin → Website Settings). Admin, API and static files stay reachable. */
const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" })[c]);
async function maintenance(env, url) {
  if (!env.CMS_MEDIA) return null;
  const p = url.pathname;
  if (p.startsWith("/admin") || p.startsWith("/api/") || p.startsWith("/static/") || p === "/robots.txt" || p === "/favicon.ico") return null;
  let state = null;
  try { state = JSON.parse((await env.CMS_MEDIA.get("site:maintenance", { cacheTtl: 30 })) || "null"); } catch { return null; }
  if (!state || !state.on) return null;
  const message = state.message || "The site is being updated and will be back shortly.";
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>Back soon — MD Nahiduzzaman Dipu</title><style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#F5F0E6;color:#1C1714;font:16px/1.6 system-ui,sans-serif;padding:24px}main{max-width:520px}h1{font:600 44px/1.05 Georgia,serif;margin:0 0 14px}h1 em{color:#5E1A26}p{color:#4A413B}a{color:#5E1A26}</style></head><body><main><p>MD Nahiduzzaman Dipu</p><h1>Back <em>soon.</em></h1><p>${esc(message)}</p><p><a href="mailto:mdnahiduzzamandipu@gmail.com">mdnahiduzzamandipu@gmail.com</a></p></main></body></html>`;
  return new Response(html, { status: 503, headers: { "Content-Type": "text/html; charset=utf-8", "Retry-After": "3600", "Cache-Control": "no-store" } });
}

export async function onRequest(context) {
  const { request, env, next } = context;
  const url = new URL(request.url);
  const moved = handleDomain(request);
  if (moved) return moved;
  const offline = await maintenance(env, url);
  if (offline) return offline;

  // The deployed static portfolio stays fully operational until the CMS origin
  // is deliberately configured in the Pages project's environment settings.
  if (!env.CMS_ORIGIN) return next();
  // Keep the crawl rules on Pages. Some free Django hosts return a default
  // disallow-all robots file while their service is asleep.
  if (url.pathname === "/robots.txt") return next();
  if (STATIC_PREFIXES.some((prefix) => url.pathname.startsWith(prefix))) return next();

  let origin;
  try {
    origin = new URL(env.CMS_ORIGIN);
  } catch {
    return new Response("CMS origin configuration is invalid.", { status: 503 });
  }
  if (origin.protocol !== "https:") {
    return new Response("CMS origin must use HTTPS.", { status: 503 });
  }

  const target = new URL(`${url.pathname}${url.search}`, origin);
  const upstream = new Request(target, request);
  upstream.headers.set("X-Forwarded-Host", url.host);
  upstream.headers.set("X-Forwarded-Proto", "https");
  const clientIp = request.headers.get("CF-Connecting-IP");
  if (clientIp) upstream.headers.set("X-Forwarded-For", clientIp);
  return fetch(upstream, { redirect: "manual" });
}
