/** GET /api/freelance/verify?id=…&t=… — the link in the review confirmation email. */
import { owner, sendEmail, sha256 } from "../../../functions-lib/freelance.js";
import { ownerReviewEmail } from "./review.js";

const back = (origin, state) => Response.redirect(`${origin}/freelancing/?review=${state}#reviews`, 303);

export async function onRequestGet({ request, env }) {
  const url = new URL(request.url);
  const id = url.searchParams.get("id") || "";
  const token = url.searchParams.get("t") || "";
  const kv = env.FREELANCE;
  if (!kv || !id || token.length < 20 || id.length > 60) return back(url.origin, "invalid");
  const raw = await kv.get(`review:${id}`);
  if (!raw) return back(url.origin, "invalid");
  const r = JSON.parse(raw);
  if (r.email_verified) return back(url.origin, "confirmed");
  if (!r.verify_hash || Date.now() > r.verify_expires || (await sha256(token)) !== r.verify_hash) {
    return back(url.origin, "expired");
  }
  r.email_verified = true;
  r.verified_at = new Date().toISOString();
  r.verify_hash = null;
  if (r.status === "unverified") r.status = "pending";
  await kv.put(`review:${id}`, JSON.stringify(r));
  await sendEmail(env, {
    to: owner(env), replyTo: r.email, idempotencyKey: `review-confirmed-${id}`,
    ...ownerReviewEmail(r, { headline: "Review confirmed — ready to moderate", dashboard: `${url.origin}/freelancing/admin/#reviews`, verifySent: true }),
  });
  return back(url.origin, "confirmed");
}
