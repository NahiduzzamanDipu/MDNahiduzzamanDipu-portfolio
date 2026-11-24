const STATIC_PREFIXES = ["/static/", "/_next/", "/assets/"];

export async function onRequest(context) {
  const { request, env, next } = context;
  const url = new URL(request.url);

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
