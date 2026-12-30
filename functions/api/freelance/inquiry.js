/**
 * POST /api/freelance/inquiry — "Start a project" form.
 * Saves the inquiry in KV (admin dashboard → Inquiries) and emails it to the owner with Reply-To set to the client.
 */
import {
  BUDGETS, PROJECT_TYPES, TIMELINES, checkEmail, clientIp, emailLayout, emailText, isSpamTrap, json, newId, owner,
  rateLimited, readBody, requestMeta, sameOrigin, sendEmail, sha256, validateFields,
} from "../../../functions-lib/freelance.js";

const RULES = {
  name: [2, 120],
  email: [3, 200],
  company: [0, 160],
  project_type: [1, 40],
  description: [30, 5000, true],
  features: [0, 3000, true],
  budget: [1, 40],
  timeline: [1, 40],
  additional: [0, 2000, true],
};

export function validateInquiry(raw) {
  const { data, errors } = validateFields(raw, RULES);
  checkEmail(data, errors);
  if (!PROJECT_TYPES[data.project_type]) errors.project_type = ["Choose a project type."];
  if (!BUDGETS[data.budget]) errors.budget = ["Choose a budget range."];
  if (!TIMELINES[data.timeline]) errors.timeline = ["Choose a timeline."];
  return { data, errors };
}

export function composeInquiry(d, meta = []) {
  const rows = [
    ["Full name", d.name],
    ["Email", d.email, true],
    ["Company", d.company || "—"],
    ["Project type", PROJECT_TYPES[d.project_type]],
    ["Budget", BUDGETS[d.budget]],
    ["Timeline", TIMELINES[d.timeline]],
  ];
  const blocks = [
    ["Project description", d.description],
    ["Required features", d.features || "—"],
    ["Additional information", d.additional || "—"],
  ];
  const reply = `mailto:${encodeURIComponent(d.email)}?subject=${encodeURIComponent(`Re: your ${PROJECT_TYPES[d.project_type].toLowerCase()} project`)}`;
  return {
    subject: `New Project Inquiry — ${d.name}`,
    html: emailLayout({
      eyebrow: "Freelancing · new project inquiry",
      title: d.name,
      subtitle: `${PROJECT_TYPES[d.project_type]}${d.company ? ` · ${d.company}` : ""}`,
      rows, blocks, foot: meta,
      button: { href: reply, label: `Reply to ${d.name.split(" ")[0]}` },
      note: `Or just press Reply: it goes to ${d.email}. The inquiry is also saved in your freelancing dashboard.`,
    }),
    text: emailText("New project inquiry", rows, blocks, meta, `Reply to this email to answer ${d.name} (${d.email}).`),
  };
}

export async function onRequest({ request, env }) {
  if (request.method !== "POST") return json(405, { ok: false, message: "Use POST." });
  if (!sameOrigin(request)) return json(403, { ok: false, message: "Forbidden." });
  let raw;
  try { raw = await readBody(request); } catch { return json(400, { ok: false, message: "Invalid request." }); }
  if (!raw || typeof raw !== "object") return json(400, { ok: false, message: "Invalid request." });
  if (isSpamTrap(raw)) return json(200, { ok: true, message: "Thank you — your project details have been received." });

  const { data, errors } = validateInquiry(raw);
  if (Object.keys(errors).length) return json(400, { ok: false, message: "Please check the highlighted fields.", errors });

  const kv = env.FREELANCE;
  if (!kv) return json(503, { ok: false, message: `The form isn't connected yet. Please email ${owner(env)} directly.` });
  if (await rateLimited(kv, "inquiry", clientIp(request), 3, 3600)) {
    return json(429, { ok: false, message: "Too many inquiries from your connection. Please try again later or email me directly." });
  }
  const print = (await sha256(`${data.email}\n${data.description}`)).slice(0, 40);
  if (await kv.get(`dup:inquiry:${print}`)) {
    return json(409, { ok: false, duplicate: true, message: "This inquiry was already sent. No need to send it again." });
  }

  const id = newId();
  const meta = requestMeta(request);
  const record = { id, ...data, status: "new", created: new Date().toISOString(), note: "", emailed: false,
                   meta: Object.fromEntries(meta) };
  try {
    await kv.put(`inquiry:${id}`, JSON.stringify(record));
  } catch (err) {
    console.error("inquiry: save failed", err);
    return json(502, { ok: false, message: `Couldn't save your inquiry. Please email ${owner(env)} directly.` });
  }
  await kv.put(`dup:inquiry:${print}`, id, { expirationTtl: 86400 });

  const mail = composeInquiry(data, meta);
  const sent = await sendEmail(env, { to: owner(env), replyTo: data.email, idempotencyKey: `inquiry-${id}`, ...mail });
  if (sent.ok) {
    record.emailed = true;
    await kv.put(`inquiry:${id}`, JSON.stringify(record));
  } else {
    console.error("inquiry: email failed", sent.status, sent.detail);
  }
  const first = data.name.split(" ")[0];
  return json(200, {
    ok: true,
    message: `Thank you, ${first} — your project details have been received. I read every inquiry personally and will reply to ${data.email}.`,
  });
}
