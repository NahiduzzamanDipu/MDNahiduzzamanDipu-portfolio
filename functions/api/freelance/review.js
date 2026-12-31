/**
 * POST /api/freelance/review — a visitor rates their experience.
 *
 * Nothing is published automatically:
 *   1. saved as "unverified" and a confirmation link is emailed to the reviewer;
 *   2. the link marks the email verified → "pending";
 *   3. the owner approves (or rejects / hides) it in the dashboard → only then is it public.
 * One review per email address; rate-limited per IP; honeypot + minimum fill time.
 */
import {
  REVIEW_RULES, checkEmail, clientIp, emailLayout, emailText, isSpamTrap, json, newId, owner, randomToken,
  rateLimited, readBody, requestMeta, sameOrigin, sendEmail, sha256, validateFields,
} from "../../../functions-lib/freelance.js";

export const VERIFY_DAYS = 7;

export function validateReview(raw) {
  const { data, errors } = validateFields(raw, REVIEW_RULES);
  checkEmail(data, errors);
  const rating = Number(raw.rating);
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) errors.rating = ["Choose a rating from 1 to 5 stars."];
  data.rating = rating;
  return { data, errors };
}

export function verifyEmail(r, link) {
  const rows = [["Rating", `${r.rating} out of 5`], ["Title", r.title], ["Service", r.service]];
  return {
    subject: "Confirm your review for MD Nahiduzzaman Dipu",
    html: emailLayout({
      eyebrow: "Confirm your review",
      title: `Thank you, ${r.name.split(" ")[0]}`,
      subtitle: "One click confirms this is your email address.",
      rows,
      blocks: [["Your review", r.body]],
      button: { href: link, label: "Confirm my review" },
      note: `The link works for ${VERIFY_DAYS} days. After you confirm, I read the review before it is published. If you didn't write this, ignore this email.`,
    }),
    text: emailText("Confirm your review", rows, [["Your review", r.body]], [],
      `Confirm it here (valid ${VERIFY_DAYS} days): ${link}\nIf you didn't write this, ignore this email.`),
  };
}

export function ownerReviewEmail(r, { headline, dashboard, verifySent, meta = [] }) {
  const rows = [
    ["Rating", `${"★".repeat(r.rating)}${"☆".repeat(5 - r.rating)} (${r.rating}/5)`],
    ["Name", r.name],
    ["Email", r.email, true],
    ["Service", r.service],
    ["Title", r.title],
    ["Email verified", r.email_verified ? "Yes" : verifySent ? "Not yet — confirmation link sent" : "No — the confirmation email could not be sent"],
  ];
  const blocks = [["Review", r.body], ["Project details", r.project_info]];
  return {
    subject: `${headline} — ${r.name} (${r.rating}★)`,
    html: emailLayout({
      eyebrow: "Freelancing · review",
      title: headline,
      subtitle: r.name,
      rows, blocks, foot: meta,
      button: { href: dashboard, label: "Open the review dashboard" },
      note: "Nothing is public until you approve it.",
    }),
    text: emailText(headline, rows, blocks, meta, `Moderate it here: ${dashboard}`),
  };
}

export async function onRequest({ request, env }) {
  if (request.method !== "POST") return json(405, { ok: false, message: "Use POST." });
  if (!sameOrigin(request)) return json(403, { ok: false, message: "Forbidden." });
  let raw;
  try { raw = await readBody(request); } catch { return json(400, { ok: false, message: "Invalid request." }); }
  if (!raw || typeof raw !== "object") return json(400, { ok: false, message: "Invalid request." });
  if (isSpamTrap(raw)) return json(200, { ok: true, message: "Thank you — your review has been received." });

  const { data, errors } = validateReview(raw);
  if (Object.keys(errors).length) return json(400, { ok: false, message: "Please check the highlighted fields.", errors });

  const kv = env.FREELANCE;
  if (!kv) return json(503, { ok: false, message: "Reviews aren't open yet. Please try again later." });
  if (await rateLimited(kv, "review", clientIp(request), 3, 3600)) {
    return json(429, { ok: false, message: "Too many reviews from your connection. Please try again later." });
  }
  const emailKey = `review-email:${await sha256(data.email)}`;
  const existingId = await kv.get(emailKey);
  if (existingId) {
    const existing = JSON.parse((await kv.get(`review:${existingId}`)) || "null");
    if (existing && existing.status !== "rejected") {
      return json(409, { ok: false, duplicate: true,
        message: "A review from this email address has already been submitted. Thank you — one review per person keeps the ratings fair." });
    }
  }

  const id = newId();
  const token = randomToken();
  const origin = new URL(request.url).origin;
  const meta = requestMeta(request);
  const record = {
    id, ...data,
    status: "unverified",
    email_verified: false,
    verify_hash: await sha256(token),
    verify_expires: Date.now() + VERIFY_DAYS * 86400000,
    verify_sent: false,
    verified_client: false,
    featured: false,
    created: new Date().toISOString(),
    meta: Object.fromEntries(meta),
  };
  await kv.put(`review:${id}`, JSON.stringify(record));
  await kv.put(emailKey, id);

  const link = `${origin}/api/freelance/verify?id=${encodeURIComponent(id)}&t=${encodeURIComponent(token)}`;
  const sent = await sendEmail(env, { to: data.email, replyTo: owner(env), idempotencyKey: `review-verify-${id}`, ...verifyEmail(record, link) });
  if (sent.ok) {
    record.verify_sent = true;
    await kv.put(`review:${id}`, JSON.stringify(record));
  } else {
    console.error("review: confirmation email failed", sent.status, sent.detail);
  }
  await sendEmail(env, {
    to: owner(env), replyTo: data.email, idempotencyKey: `review-new-${id}`,
    ...ownerReviewEmail(record, { headline: "New review submitted", dashboard: `${origin}/freelancing/admin/#reviews`,
                                  verifySent: sent.ok, meta }),
  });

  const first = data.name.split(" ")[0];
  return json(200, {
    ok: true,
    verify_sent: sent.ok,
    message: sent.ok
      ? `Thank you, ${first}. Please check ${data.email} and click the confirmation link. Once confirmed, I'll read your review before it is published.`
      : `Thank you, ${first} — your review is saved. I'll confirm your email address with you before it is published.`,
  });
}
