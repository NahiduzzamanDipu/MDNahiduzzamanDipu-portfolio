// Domain move: www and the old pages.dev address (functions-lib/domains.js). Run: node --test tests/
import assert from "node:assert/strict";
import { test } from "node:test";

import { onRequest } from "../functions/_middleware.js";
import { handleDomain, OLD_HOST, PRIMARY_HOST } from "../functions-lib/domains.js";

const NEW = `https://${PRIMARY_HOST}`;
const get = (url, method = "GET") => new Request(url, { method });

test("the official domain, previews and localhost are served normally", async () => {
  for (const host of [PRIMARY_HOST, "a1b2c3d4.mdnahiduzzaman-dipu.pages.dev", "localhost:8788"]) {
    assert.equal(handleDomain(get(`https://${host}/freelancing/`)), null, host);
  }
  const served = await onRequest({ request: get(`${NEW}/`), env: {}, next: async () => new Response("site") });
  assert.equal(await served.text(), "site");
});

test("www goes to the official domain for good, keeping path and query", async () => {
  const r = await onRequest({ request: get(`https://www.${PRIMARY_HOST}/work/turfbari/?ref=a&b=1`), env: {}, next: () => assert.fail("not reached") });
  assert.equal(r.status, 301);
  assert.equal(r.headers.get("Location"), `${NEW}/work/turfbari/?ref=a&b=1`);
});

test("old address, notice stage: the announcement links to the same page on the new domain", async () => {
  const r = handleDomain(get(`https://${OLD_HOST}/freelancing/?ref=cv`), "notice");
  const html = await r.text();
  assert.equal(r.status, 200);
  for (const text of ["We've Moved to a New Home!", "MD Nahiduzzaman Dipu has a new official portfolio domain.", "Visit New Website",
    "Copy New Domain", "© 2026 MD Nahiduzzaman Dipu", `href="${NEW}/"`, `href="${NEW}/freelancing/?ref=cv"`,
    `<link rel="canonical" href="${NEW}/freelancing/?ref=cv">`]) assert.ok(html.includes(text), text);
  const nonce = r.headers.get("Content-Security-Policy").match(/script-src 'nonce-([^']+)'/)[1];
  assert.ok(html.includes(`<script nonce="${nonce}">`));
});

test("old address, notice stage: the requested path can't inject markup", async () => {
  const html = await handleDomain(get(`https://${OLD_HOST}/x"><script>alert(1)</script>?q="><img src=x>`), "notice").text();
  assert.ok(!html.includes("<script>alert") && !html.includes("<img src=x"));
});

test("old address, notice stage: files and form posts still work, emailed links move on", () => {
  for (const path of ["/static/files/cv.pdf", "/robots.txt", "/sitemap.xml", "/favicon.ico", "/resume.pdf"]) assert.equal(handleDomain(get(`https://${OLD_HOST}${path}`), "notice"), null, path);
  assert.equal(handleDomain(get(`https://${OLD_HOST}/api/contact`, "POST"), "notice"), null);
  const r = handleDomain(get(`https://${OLD_HOST}/api/freelance/verify?id=1&t=abc`), "notice");
  assert.equal(r.status, 302);
  assert.equal(r.headers.get("Location"), `${NEW}/api/freelance/verify?id=1&t=abc`);
});

test("old address, redirect stage: permanent, path and query kept, files included", () => {
  for (const path of ["/", "/work/pos-odelltech/?a=1&b=%20x", "/sitemap.xml", "/static/files/cv.pdf"]) {
    const r = handleDomain(get(`https://${OLD_HOST}${path}`), "redirect");
    assert.equal(r.status, 301);
    assert.equal(r.headers.get("Location"), NEW + path);
  }
  assert.equal(handleDomain(get(`https://${OLD_HOST}/api/contact`, "POST"), "redirect"), null);
});
