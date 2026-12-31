/**
 * GET /freelancing/ — serves the static page and fills in its live parts on the server:
 * approved reviews (always) and the projects/services list when edited in the dashboard.
 * Without KV, or on any error, the static page (built from portfolio/freelance.py) is served unchanged.
 */
import { loadCatalog } from "../../functions-lib/freelance.js";
import { renderProjects, renderReviews, renderScope, renderServices } from "../../functions-lib/render.js";

const inner = (html) => ({ element(el) { el.setInnerContent(html, { html: true }); } });

export async function onRequestGet(context) {
  const { env, request } = context;
  const response = await context.next();
  if (!env.FREELANCE || !(response.headers.get("Content-Type") || "").includes("text/html")) return response;
  try {
    const [publicRaw, { catalog, source }] = await Promise.all([env.FREELANCE.get("reviews:public"), loadCatalog(env, request)]);
    const reviews = publicRaw ? JSON.parse(publicRaw) : [];
    let rewriter = new HTMLRewriter()
      .on('[data-fl-slot="reviews"]', inner(renderReviews(reviews)));
    if (source === "admin") {
      let art = [];
      try { art = (await (await env.ASSETS.fetch(new URL("/freelancing/catalog.json", request.url))).json()).yours || []; } catch { /* card without art */ }
      rewriter = rewriter
        .on('[data-fl-slot="services"]', inner(renderServices(catalog.services || [])))
        .on('[data-fl-slot="scope"]', inner(renderScope(catalog.services || [])))
        .on('[data-fl-slot="projects"]', inner(renderProjects(catalog.projects || [], art)));
    }
    const out = rewriter.transform(response);
    const headers = new Headers(out.headers);
    headers.set("Cache-Control", "no-cache");
    return new Response(out.body, { status: out.status, headers });
  } catch (err) {
    console.error("freelancing page: live render failed", err);
    return response;
  }
}
