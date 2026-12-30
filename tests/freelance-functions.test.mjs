// Tests for the freelancing Pages Functions — run with:  node --test tests/
// KV is an in-memory fake and Resend is mocked: nothing is sent or stored remotely.
import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";

import { onRequest as inquiry } from "../functions/api/freelance/inquiry.js";
import { onRequest as review } from "../functions/api/freelance/review.js";
import { onRequestGet as verify } from "../functions/api/freelance/verify.js";
import { onRequest as admin } from "../functions/api/freelance/admin/[[path]].js";
import { onRequestGet as media } from "../functions/api/freelance/media/[id].js";
import { rebuildPublicReviews, reviewStats, sanitizeCatalog } from "../functions-lib/freelance.js";
import { renderProjects, renderReviews, renderReviewSummary, renderServices } from "../functions-lib/render.js";

const ORIGIN = "https://example.pages.dev";
const OWNER = "mdnahiduzzamandipu@gmail.com";

function memoryKV() {
  const store = new Map();
  return {
    store,
    async get(k, opts) {
      const e = store.get(k);
      if (!e) return null;
      const type = typeof opts === "string" ? opts : opts?.type;
      if (type === "arrayBuffer") return e.value;
      return e.value;
    },
    async getWithMetadata(k) { const e = store.get(k); return { value: e?.value ?? null, metadata: e?.metadata ?? null }; },
    async put(k, v, opts = {}) { store.set(k, { value: v, metadata: opts.metadata }); },
    async delete(k) { store.delete(k); },
    async list({ prefix = "" } = {}) {
      return { keys: [...store.keys()].filter((k) => k.startsWith(prefix)).sort().map((name) => ({ name })), list_complete: true };
    },
  };
}

let sent, kv, env, failSend;
const realFetch = globalThis.fetch;
beforeEach(() => {
  sent = [];
  failSend = () => false;
  kv = memoryKV();
  env = { RESEND_API_KEY: "re_test", FREELANCE: kv };
  globalThis.fetch = async (url, init) => {
    const body = JSON.parse(init.body);
    sent.push({ url: String(url), headers: init.headers, body });
    if (failSend(body)) return new Response(JSON.stringify({ message: "You can only send testing emails to your own email address" }), { status: 403 });
    return new Response(JSON.stringify({ id: "x" }), { status: 200 });
  };
});
afterEach(() => { globalThis.fetch = realFetch; });

function form(path, fields, headers = {}) {
  const f = new FormData();
  for (const [k, v] of Object.entries(fields)) f.append(k, v);
  return new Request(ORIGIN + path, { method: "POST", body: f, headers: { Origin: ORIGIN, ...headers } });
}
function jsonReq(path, method, body, headers = {}) {
  return new Request(ORIGIN + path, {
    method, body: body === undefined ? undefined : JSON.stringify(body),
    headers: { Origin: ORIGIN, "Content-Type": "application/json", ...headers },
  });
}
const adminCall = (path, method = "GET", body, headers = {}) =>
  admin({ request: method === "GET" ? new Request(ORIGIN + "/api/freelance/admin/" + path, { headers }) : jsonReq("/api/freelance/admin/" + path, method, body, headers),
          env, params: { path: path.split("?")[0].split("/") } });

const goodInquiry = {
  name: "Rahim Uddin", email: "rahim@example.com", company: "Rahim Traders", project_type: "business-software",
  description: "We need an inventory and billing system for two shops.", features: "Barcode scanning\nDaily sales report",
  budget: "1000-3000", timeline: "1-3-months", additional: "We use Excel today.", website: "", elapsed: "9000",
};
const goodReview = {
  rating: "5", name: "Karim Ahmed", email: "karim@example.com", service: "Python & Django Development",
  title: "Careful and clear", body: "Dipu built our booking tool and explained every step clearly.", project_info: "Booking tool, 2027",
  website: "", elapsed: "9000",
};

/* ------------------------------------------------------------------ inquiries */

test("inquiry: saved in KV and emailed to the owner with every field and reply-to", async () => {
  const r = await inquiry({ request: form("/api/freelance/inquiry", goodInquiry), env });
  assert.equal(r.status, 200);
  assert.equal((await r.json()).ok, true);
  const saved = [...kv.store.keys()].filter((k) => k.startsWith("inquiry:"));
  assert.equal(saved.length, 1);
  const record = JSON.parse(kv.store.get(saved[0]).value);
  assert.equal(record.status, "new");
  assert.equal(record.emailed, true);
  assert.equal(sent.length, 1);
  const mail = sent[0].body;
  assert.deepEqual(mail.to, [OWNER]);
  assert.equal(mail.reply_to, "rahim@example.com");
  assert.equal(mail.subject, "New Project Inquiry — Rahim Uddin");
  for (const v of ["Rahim Uddin", "rahim@example.com", "Rahim Traders", "Custom business software", "US$1,000 – 3,000",
                   "1 – 3 months", "inventory and billing", "Barcode scanning", "We use Excel today.", "Submitted"]) {
    assert.ok(mail.text.includes(v), `text has ${v}`);
    assert.ok(mail.html.includes(v.replace("&", "&amp;")), `html has ${v}`);
  }
});

test("inquiry: empty and invalid fields are rejected server-side; nothing saved or sent", async () => {
  const r = await inquiry({ request: form("/api/freelance/inquiry", { ...goodInquiry, name: "", email: "bad@", description: "short", budget: "free", project_type: "x", timeline: "" }), env });
  assert.equal(r.status, 400);
  const body = await r.json();
  assert.deepEqual(Object.keys(body.errors).sort(), ["budget", "description", "email", "name", "project_type", "timeline"]);
  assert.equal(kv.store.size, 0);
  assert.equal(sent.length, 0);
});

test("inquiry: honeypot and too-fast posts look fine but store and send nothing", async () => {
  for (const trap of [{ website: "spam.example" }, { elapsed: "400" }]) {
    const r = await inquiry({ request: form("/api/freelance/inquiry", { ...goodInquiry, ...trap }), env });
    assert.equal(r.status, 200);
  }
  assert.equal(kv.store.size, 0);
  assert.equal(sent.length, 0);
});

test("inquiry: identical resubmission is refused; rate limit after three per hour", async () => {
  const ip = { "CF-Connecting-IP": "9.9.9.9" };
  assert.equal((await inquiry({ request: form("/api/freelance/inquiry", goodInquiry, ip), env })).status, 200);
  const dup = await inquiry({ request: form("/api/freelance/inquiry", goodInquiry, ip), env });
  assert.equal(dup.status, 409);
  assert.equal((await dup.json()).duplicate, true);
  await inquiry({ request: form("/api/freelance/inquiry", { ...goodInquiry, description: goodInquiry.description + " Two." }, ip), env });
  const limited = await inquiry({ request: form("/api/freelance/inquiry", { ...goodInquiry, description: goodInquiry.description + " Three." }, ip), env });
  assert.equal(limited.status, 429);
});

test("inquiry: cross-site posts are refused", async () => {
  const r = await inquiry({ request: form("/api/freelance/inquiry", goodInquiry, { Origin: "https://evil.example" }), env });
  assert.equal(r.status, 403);
});

test("inquiry: header injection in one-line fields is neutralised", async () => {
  await inquiry({ request: form("/api/freelance/inquiry", { ...goodInquiry, name: "Eve\r\nBcc: x@y.z" }), env });
  assert.equal(sent[0].body.subject, "New Project Inquiry — Eve Bcc: x@y.z");
  assert.ok(!sent[0].body.subject.includes("\n"));
});

test("inquiry: still saved (and flagged) when the email can't be sent", async () => {
  failSend = () => true;
  const r = await inquiry({ request: form("/api/freelance/inquiry", goodInquiry), env });
  assert.equal(r.status, 200);
  const key = [...kv.store.keys()].find((k) => k.startsWith("inquiry:"));
  assert.equal(JSON.parse(kv.store.get(key).value).emailed, false);
});

/* ------------------------------------------------------------------ reviews */

async function submitReview(fields = goodReview) {
  const r = await review({ request: form("/api/freelance/review", fields), env });
  return { r, body: await r.json() };
}
function lastLink() {
  const m = sent.map((s) => s.body.text).join("\n").match(/https:\/\/example\.pages\.dev\/api\/freelance\/verify\?id=[^\s]+/g);
  return m[m.length - 1];
}

test("review: stored unverified, confirmation sent to the reviewer, owner notified, nothing public", async () => {
  const { r, body } = await submitReview();
  assert.equal(r.status, 200);
  assert.equal(body.verify_sent, true);
  const rec = JSON.parse([...kv.store.entries()].find(([k]) => k.startsWith("review:"))[1].value);
  assert.equal(rec.status, "unverified");
  assert.equal(rec.email_verified, false);
  assert.equal(rec.verified_client, false);
  assert.deepEqual(sent[0].body.to, ["karim@example.com"]);
  assert.match(sent[0].body.text, /verify\?id=/);
  assert.deepEqual(sent[1].body.to, [OWNER]);
  assert.equal(kv.store.get("reviews:public"), undefined);
});

test("review: rating, email and length are validated on the server", async () => {
  const { r, body } = await submitReview({ ...goodReview, rating: "7", email: "nope", body: "too short", title: "" });
  assert.equal(r.status, 400);
  assert.deepEqual(Object.keys(body.errors).sort(), ["body", "email", "rating", "title"]);
});

test("review: one review per email address", async () => {
  await submitReview();
  const { r } = await submitReview({ ...goodReview, title: "Another one" });
  assert.equal(r.status, 409);
});

test("review: wrong token is refused; right token confirms and moves to pending", async () => {
  await submitReview();
  const link = lastLink();
  const bad = await verify({ request: new Request(link.replace(/t=[^&]+/, "t=" + "x".repeat(43))), env });
  assert.match(bad.headers.get("Location"), /review=expired/);
  const good = await verify({ request: new Request(link), env });
  assert.match(good.headers.get("Location"), /review=confirmed#reviews/);
  const rec = JSON.parse([...kv.store.entries()].find(([k]) => k.startsWith("review:"))[1].value);
  assert.equal(rec.status, "pending");
  assert.equal(rec.email_verified, true);
  const again = await verify({ request: new Request(link), env });
  assert.match(again.headers.get("Location"), /review=confirmed/);
});

test("review: when the confirmation email can't be sent the visitor is told honestly", async () => {
  failSend = (b) => b.to[0] !== OWNER;
  const { body } = await submitReview();
  assert.equal(body.verify_sent, false);
  assert.match(body.message, /confirm your email address with you/);
});

/* ------------------------------------------------------------------ admin */

async function signIn() {
  const r = await adminCall("login", "POST", { email: OWNER });
  assert.equal(r.status, 200);
  const link = sent.at(-1).body.text.match(/https:\/\/example\.pages\.dev\/api\/freelance\/admin\/auth\?t=\S+/)[0];
  const token = new URL(link).searchParams.get("t");
  const auth = await adminCall(`auth?t=${encodeURIComponent(token)}`);
  assert.equal(auth.status, 303);
  const cookie = auth.headers.get("Set-Cookie");
  assert.match(cookie, /HttpOnly; Secure; SameSite=Strict/);
  return { Cookie: cookie.split(";")[0] };
}

test("admin: a stranger's email gets the same answer and no email", async () => {
  const r = await adminCall("login", "POST", { email: "attacker@example.com" });
  assert.equal(r.status, 200);
  assert.equal(sent.length, 0);
});

test("admin: everything except login needs a session; sign-in links work once", async () => {
  for (const path of ["session", "inquiries", "reviews", "catalog"]) assert.equal((await adminCall(path)).status, 401);
  const cookie = await signIn();
  const s = await adminCall("session", "GET", undefined, cookie);
  assert.equal((await s.json()).email, OWNER);
  // the link was consumed
  const tokenless = [...kv.store.keys()].filter((k) => k.startsWith("auth:link:"));
  assert.equal(tokenless.length, 0);
});

test("admin: unverified reviews can't be approved; verified ones publish without the email", async () => {
  const cookie = await signIn();
  await submitReview();
  const id = [...kv.store.keys()].find((k) => k.startsWith("review:")).slice(7);
  const blocked = await adminCall(`reviews/${id}`, "POST", { action: "approve" }, cookie);
  assert.equal(blocked.status, 409);
  await verify({ request: new Request(lastLink()), env });
  const ok = await adminCall(`reviews/${id}`, "POST", { action: "approve" }, cookie);
  assert.equal(ok.status, 200);
  const published = JSON.parse(kv.store.get("reviews:public").value);
  assert.equal(published.length, 1);
  assert.equal(published[0].verified_client, false);
  assert.equal(published[0].email, undefined);
  await adminCall(`reviews/${id}`, "POST", { action: "verified-client" }, cookie);
  assert.equal(JSON.parse(kv.store.get("reviews:public").value)[0].verified_client, true);
  await adminCall(`reviews/${id}`, "POST", { action: "hide" }, cookie);
  assert.equal(JSON.parse(kv.store.get("reviews:public").value).length, 0);
});

test("admin: a fresh confirmation link can be issued for manual sending", async () => {
  const cookie = await signIn();
  failSend = (b) => b.to[0] !== OWNER;
  await submitReview();
  const id = [...kv.store.keys()].find((k) => k.startsWith("review:")).slice(7);
  const r = await adminCall(`reviews/${id}`, "POST", { action: "new-link" }, cookie);
  const { link } = await r.json();
  const v = await verify({ request: new Request(link), env });
  assert.match(v.headers.get("Location"), /confirmed/);
});

test("admin: inquiry status and notes update; delete removes it", async () => {
  const cookie = await signIn();
  await inquiry({ request: form("/api/freelance/inquiry", goodInquiry), env });
  const list = await (await adminCall("inquiries", "GET", undefined, cookie)).json();
  const id = list.items[0].id;
  const upd = await adminCall(`inquiries/${id}`, "POST", { status: "contacted", note: "Called on Sunday" }, cookie);
  const item = (await upd.json()).item;
  assert.equal(item.status, "contacted");
  assert.equal(item.note, "Called on Sunday");
  assert.equal((await adminCall(`inquiries/${id}`, "POST", { status: "won" }, cookie)).status, 400);
  assert.equal((await adminCall(`inquiries/${id}`, "DELETE", undefined, cookie)).status, 200);
  assert.equal((await (await adminCall("inquiries", "GET", undefined, cookie)).json()).items.length, 0);
});

test("admin: writes from another site are refused even with a session", async () => {
  const cookie = await signIn();
  const r = await adminCall("catalog", "PUT", { projects: [], services: [] }, { ...cookie, Origin: "https://evil.example" });
  assert.equal(r.status, 403);
});

test("admin: catalog save is sanitised (unsafe links dropped, enums enforced)", async () => {
  const cookie = await signIn();
  const r = await adminCall("catalog", "PUT", {
    projects: [{ name: "Shop site", group: "weird", status: "done", live: "javascript:alert(1)", github: "https://github.com/x/y", stack: "Django, HTMX" }],
    services: [{ title: "Websites", offers: "A\nB" }],
  }, cookie);
  assert.equal(r.status, 200);
  const saved = JSON.parse(kv.store.get("catalog").value);
  assert.equal(saved.projects[0].live, "");
  assert.equal(saved.projects[0].group, "personal");
  assert.equal(saved.projects[0].status, "completed");
  assert.deepEqual(saved.projects[0].stack, ["Django", "HTMX"]);
  assert.deepEqual(saved.services[0].offers, ["A", "B"]);
  assert.throws(() => sanitizeCatalog({ projects: [{ name: "" }] }), /needs a name/);
});

test("admin: image upload checks type and content, and is served with safe headers", async () => {
  const cookie = await signIn();
  const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
  const up = async (bytes, type) => {
    const f = new FormData();
    f.append("file", new Blob([bytes], { type }), "shot.png");
    return admin({ request: new Request(ORIGIN + "/api/freelance/admin/media", { method: "POST", body: f, headers: { Origin: ORIGIN, ...cookie } }),
                   env, params: { path: ["media"] } });
  };
  assert.equal((await up(new Uint8Array([1, 2, 3, 4]), "image/png")).status, 400);  // not really a PNG
  assert.equal((await up(png, "image/svg+xml")).status, 400);
  const ok = await (await up(png, "image/png")).json();
  assert.match(ok.src, /^\/api\/freelance\/media\/.+\.png$/);
  const served = await media({ params: { id: ok.src.split("/").pop() }, env });
  assert.equal(served.headers.get("Content-Type"), "image/png");
  assert.equal(served.headers.get("X-Content-Type-Options"), "nosniff");
});

/* ------------------------------------------------------------------ rendering */

test("ratings: average and distribution", () => {
  const s = reviewStats([{ rating: 5 }, { rating: 4 }, { rating: 5 }]);
  assert.equal(s.count, 3);
  assert.equal(s.average, 4.7);
  assert.deepEqual(s.distribution, { 5: 2, 4: 1, 3: 0, 2: 0, 1: 0 });
  assert.match(renderReviewSummary([{ rating: 5 }, { rating: 4 }]), /4\.5/);
  assert.match(renderReviewSummary([{ rating: 5 }, { rating: 4 }]), /Based on 2 published reviews/);
  assert.equal(renderReviewSummary([]), "");
});

test("rendering escapes admin-entered text", () => {
  const html = renderProjects([{ slug: "x", name: "<img src=x onerror=alert(1)>", group: "personal", status: "completed", overview: "ok", images: [] }]);
  assert.ok(!html.includes("<img src=x"));
  assert.ok(html.includes("&lt;img"));
});

test("project cards: badge, case study link or details window, long text clipped", () => {
  const base = { group: "ongoing", status: "active", kind: "Product", stack: ["a", "b", "c", "d", "e"], images: [] };
  const html = renderProjects([
    { ...base, slug: "one", name: "One", overview: "x".repeat(400), case_study: "/work/one/" },
    { ...base, slug: "two", name: "Two", overview: "Long", brief: "Short", features: ["<b>f</b>"] },
    { ...base, slug: "gone", name: "Gone", overview: "", visible: false },
  ]);
  assert.match(html, /fl-status--ongoing">Ongoing</);
  assert.match(html, /href="\/work\/one\/">Case Study/);
  assert.ok(!html.includes('id="details-one"'));
  assert.match(html, /data-dialog-open="details-two"/);
  assert.match(html, /<dialog class="fl-dialog" id="details-two"/);
  assert.match(html, /fl-card__brief">Short</);
  assert.ok(!html.includes("x".repeat(171)));
  assert.ok(html.includes("&lt;b&gt;f"));
  assert.ok(!html.includes("Gone") && !html.includes("<li>e</li>"));
});

test("reviews and services: escaped, verified badge only when confirmed", () => {
  const r = { rating: 5, name: "A", title: "<i>t</i>", body: "ok", service: "Website", created: "2026-12-30T00:00:00Z" };
  assert.ok(!renderReviews([r]).includes("Verified client"));
  assert.ok(renderReviews([{ ...r, verified_client: true }]).includes("Verified client"));
  assert.ok(!renderReviews([r]).includes("<i>"));
  assert.match(renderServices([{ slug: "ml", title: "ML", summary: "s", tech: [] }]), /data-project-type="ml">Discuss Project/);
});

const manyReviews = (n) => Array.from({ length: n }, (_, i) => ({
  rating: 4, name: `R${i + 1}`, title: "T", body: "B", service: "S", featured: i === 0, created: `2027-01-${String(i + 1).padStart(2, "0")}T00:00:00Z`,
}));
const names = (html) => [...html.matchAll(/fl-quote__name">(R\d+)</g)].map((m) => m[1]);

test("reviews: newest three first, the others in the scroll box, featured does not jump the queue", () => {
  const [visible, box] = renderReviews(manyReviews(5)).split("data-reviews-more");
  assert.deepEqual(names(visible), ["R5", "R4", "R3"]);
  assert.deepEqual(names(box), ["R2", "R1"]);
  assert.match(visible, /Show All Reviews/);
});

test("reviews: no Show All button up to three, an empty state with none", () => {
  for (const n of [1, 2, 3]) {
    const html = renderReviews(manyReviews(n));
    assert.equal(names(html).length, n);
    assert.ok(!html.includes("Show All Reviews") && !html.includes("data-reviews-more"));
  }
  const empty = renderReviews([]);
  assert.match(empty, /No reviews published yet/);
  assert.ok(!empty.includes("★") && !empty.includes("fl-quote"));
});

test("reviews: only approved and confirmed ones reach the public list", async () => {
  const base = { rating: 5, name: "N", title: "T", body: "B", service: "S", email: "x@example.com", created: "2027-01-01T00:00:00Z" };
  const add = (id, extra) => kv.put(`review:${id}`, JSON.stringify({ id, ...base, ...extra }));
  await add("ok", { status: "approved", email_verified: true });
  await add("newer", { status: "approved", email_verified: true, created: "2027-02-01T00:00:00Z" });
  await add("unconfirmed", { status: "approved", email_verified: false });
  for (const status of ["pending", "rejected", "hidden", "spam", "unverified"]) await add(status, { status, email_verified: true });
  assert.deepEqual((await rebuildPublicReviews(kv)).map((r) => r.id), ["newer", "ok"]);
  assert.ok(!kv.store.get("reviews:public").value.includes("x@example.com"));
});
