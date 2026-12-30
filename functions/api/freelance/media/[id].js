/** GET /api/freelance/media/<id> — a screenshot uploaded from the admin dashboard. */
export async function onRequestGet({ params, env }) {
  const id = String(params.id || "");
  if (!/^[a-z0-9_-]{6,80}\.(png|jpg|webp)$/i.test(id) || !env.FREELANCE) return new Response("Not found", { status: 404 });
  const { value, metadata } = await env.FREELANCE.getWithMetadata(`media:${id}`, { type: "arrayBuffer" });
  if (!value) return new Response("Not found", { status: 404 });
  return new Response(value, {
    headers: {
      "Content-Type": metadata?.type || "application/octet-stream",
      "Cache-Control": "public, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox",
    },
  });
}
