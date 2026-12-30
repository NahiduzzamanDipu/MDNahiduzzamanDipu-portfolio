// Tests for functions/api/contact.js — run with:  node --test tests/
// The Resend and Turnstile APIs are mocked: nothing is sent.
import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";

import { onRequest, validate } from "../functions/api/contact.js";

const URL_ = "https://example.pages.dev/api/contact";
const good = {
  name: "Jane Recruiter",
  email: "jane@example.com",
  subject: "Junior Django role",
  opportunity: "job",
  company: "Acme Ltd",
  message: "Hello Dipu, we have an opening that matches your profile.",
  website: "",
  elapsed: "9000",
};

let calls;
const realFetch = globalThis.fetch;
beforeEach(() => {
  calls = [];
  globalThis.fetch = async (url, init) => {
    calls.push({ url: String(url), init });
    if (String(url).includes("turnstile")) return new Response(JSON.stringify({ success: true }));
    return new Response(JSON.stringify({ id: "test-id" }), { status: 200 });
  };
});
afterEach(() => { globalThis.fetch = realFetch; });

function post(fields, { env = { RESEND_API_KEY: "re_test" }, headers = {} } = {}) {
  const form = new FormData();
  for (const [k, v] of Object.entries(fields)) form.append(k, v);
  const request = new Request(URL_, { method: "POST", body: form, headers: { Origin: "https://example.pages.dev", ...headers } });
  return onRequest({ request, env });
}

test("valid message is sent to Gmail with reply-to set to the visitor", async () => {
  const r = await post(good);
  const body = await r.json();
  assert.equal(r.status, 200);
  assert.equal(body.ok, true);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, "https://api.resend.com/emails");
  assert.equal(calls[0].init.headers.Authorization, "Bearer re_test");
  const sent = JSON.parse(calls[0].init.body);
  assert.deepEqual(sent.to, ["mdnahiduzzamandipu@gmail.com"]);
  assert.equal(sent.reply_to, "jane@example.com");
  assert.equal(sent.subject, "New Portfolio Inquiry — Jane Recruiter");
  assert.match(calls[0].init.headers["Idempotency-Key"], /^contact-[0-9a-f]{40}$/);
  for (const v of ["Jane Recruiter", "jane@example.com", "Job Opportunity", "Acme Ltd", "Junior Django role", "we have an opening"]) {
    assert.ok(sent.text.includes(v), `text has ${v}`);
    assert.ok(sent.html.includes(v), `html has ${v}`);
  }
  assert.match(sent.text, /Submitted:\s+\w{3}, \d+ \w+ 20\d\d.*UTC\+6.*Z/);
  assert.match(sent.text, /Company:\s+Acme Ltd/);
  assert.match(sent.text, /we have an opening/);
});

test("JSON bodies are accepted too", async () => {
  const request = new Request(URL_, { method: "POST", body: JSON.stringify(good), headers: { "Content-Type": "application/json" } });
  const r = await onRequest({ request, env: { RESEND_API_KEY: "re_test" } });
  assert.equal(r.status, 200);
});

test("CONTACT_TO and CONTACT_FROM override the defaults", async () => {
  await post(good, { env: { RESEND_API_KEY: "k", CONTACT_TO: "x@y.dev", CONTACT_FROM: "Me <me@y.dev>" } });
  const sent = JSON.parse(calls[0].init.body);
  assert.deepEqual(sent.to, ["x@y.dev"]);
  assert.equal(sent.from, "Me <me@y.dev>");
});

test("missing and invalid fields are reported per field, nothing is sent", async () => {
  const r = await post({ ...good, name: "", email: "not-an-email", message: "too short", opportunity: "spam" });
  const body = await r.json();
  assert.equal(r.status, 400);
  assert.deepEqual(Object.keys(body.errors).sort(), ["email", "message", "name", "opportunity"]);
  assert.equal(calls.length, 0);
});

test("company is optional", () => {
  const { errors } = validate({ ...good, company: "" });
  assert.deepEqual(errors, {});
});

test("honeypot and too-fast submissions look successful but send nothing", async () => {
  for (const trap of [{ website: "http://spam" }, { elapsed: "300" }]) {
    calls = [];
    const r = await post({ ...good, ...trap });
    assert.equal(r.status, 200);
    assert.equal((await r.json()).ok, true);
    assert.equal(calls.length, 0);
  }
});

test("cross-origin posts are refused", async () => {
  const r = await post(good, { headers: { Origin: "https://evil.example" } });
  assert.equal(r.status, 403);
  assert.equal(calls.length, 0);
});

test("GET is not allowed", async () => {
  const r = await onRequest({ request: new Request(URL_), env: {} });
  assert.equal(r.status, 405);
});

test("without an API key the visitor is told to email directly (503)", async () => {
  const r = await post(good, { env: {} });
  assert.equal(r.status, 503);
  assert.match((await r.json()).message, /mdnahiduzzamandipu@gmail\.com/);
  assert.equal(calls.length, 0);
});

test("a Resend failure returns 502 with a fallback address", async () => {
  globalThis.fetch = async () => new Response("bad key", { status: 401 });
  const r = await post(good);
  assert.equal(r.status, 502);
  assert.equal((await r.json()).ok, false);
});

test("control characters and header-style newlines are stripped from one-line fields", () => {
  const { data } = validate({ ...good, subject: "Hi\r\nBcc: victim@example.com", name: "A\u0000B" });
  assert.equal(data.subject, "Hi Bcc: victim@example.com");
  assert.equal(data.name, "A B");
});

test("message HTML is escaped", async () => {
  await post({ ...good, message: "<script>alert(1)</script> hello there friend" });
  const sent = JSON.parse(calls[0].init.body);
  assert.ok(!sent.html.includes("<script>"));
  assert.ok(sent.html.includes("&lt;script&gt;"));
});

test("rate limit: sixth message in the window is refused when KV is bound", async () => {
  const store = new Map();
  const kv = { get: async (k) => store.get(k) ?? null, put: async (k, v) => { store.set(k, v); } };
  const env = { RESEND_API_KEY: "k", CONTACT_RATE_LIMIT: kv };
  for (let i = 0; i < 5; i++) assert.equal((await post({ ...good, message: good.message + " #" + i }, { env, headers: { "CF-Connecting-IP": "1.2.3.4" } })).status, 200);
  assert.equal((await post(good, { env, headers: { "CF-Connecting-IP": "1.2.3.4" } })).status, 429);
});

test("Turnstile is enforced when its secret is configured", async () => {
  const env = { RESEND_API_KEY: "k", TURNSTILE_SECRET_KEY: "secret" };
  assert.equal((await post(good, { env })).status, 400);  // no token
  const ok = await post({ ...good, "cf-turnstile-response": "token" }, { env });
  assert.equal(ok.status, 200);
});

test("an identical resubmission is refused as a duplicate (409) and sends once", async () => {
  const store = new Map();
  const kv = { get: async (k) => store.get(k) ?? null, put: async (k, v) => { store.set(k, v); } };
  const env = { RESEND_API_KEY: "k", CONTACT_RATE_LIMIT: kv };
  assert.equal((await post(good, { env })).status, 200);
  const again = await post(good, { env });
  assert.equal(again.status, 409);
  assert.equal((await again.json()).duplicate, true);
  assert.equal(calls.length, 1);
});

test("a failed delivery is not remembered, so the visitor can retry", async () => {
  const store = new Map();
  const kv = { get: async (k) => store.get(k) ?? null, put: async (k, v) => { store.set(k, v); } };
  const env = { RESEND_API_KEY: "k", CONTACT_RATE_LIMIT: kv };
  globalThis.fetch = async () => new Response("down", { status: 500 });
  assert.equal((await post(good, { env })).status, 502);
  globalThis.fetch = async () => new Response("{}", { status: 200 });
  assert.equal((await post(good, { env })).status, 200);
});

test("an Origin of 'null' is refused instead of crashing", async () => {
  const r = await post(good, { headers: { Origin: "null" } });
  assert.equal(r.status, 403);
});

test("empty company still shows in the email as a dash", async () => {
  await post({ ...good, company: "" });
  assert.match(JSON.parse(calls[0].init.body).text, /Company:\s+—/);
});
