/**
 * One official address: https://mdnahiduzzamandipu.top. Called first by functions/_middleware.js.
 *
 *   www.mdnahiduzzamandipu.top      → 301 to the same path on the official domain, always
 *   mdnahiduzzaman-dipu.pages.dev   → OLD_DOMAIN_MODE below
 *   <hash>.…pages.dev previews, localhost → untouched
 */
export const PRIMARY_HOST = "mdnahiduzzamandipu.top";
export const WWW_HOST = `www.${PRIMARY_HOST}`;
export const OLD_HOST = "mdnahiduzzaman-dipu.pages.dev";

/** "notice" shows the "We've moved" page; "redirect" sends a permanent 301, keeping path and query. */
export const OLD_DOMAIN_MODE = "notice";

const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

export function handleDomain(request, mode = OLD_DOMAIN_MODE) {
  const url = new URL(request.url);
  const host = url.hostname.toLowerCase();
  if (host !== WWW_HOST && host !== OLD_HOST) return null;

  const target = `https://${PRIMARY_HOST}${url.pathname}${url.search}`;
  const reading = request.method === "GET" || request.method === "HEAD";
  const permanent = () => new Response(null, { status: 301, headers: { Location: target, "Cache-Control": "public, max-age=3600" } });

  // A form sent from a page opened before the move still goes through: a 301 would drop its contents.
  if (!reading) return host === WWW_HOST ? new Response(null, { status: 308, headers: { Location: target } }) : null;
  if (host === WWW_HOST || mode === "redirect") return permanent();

  // Notice stage. Links already emailed (review confirmation, sign-in) carry on at the new domain.
  if (url.pathname.startsWith("/api/")) return new Response(null, { status: 302, headers: { Location: target, "Cache-Control": "no-store" } });
  // Files keep working for pages that embed them; robots.txt and the sitemaps already name the new domain.
  if (url.pathname.startsWith("/static/") || url.pathname.startsWith("/media/") || /\.(txt|xml|ico|pdf|json)$/.test(url.pathname)) return null;
  return movedPage(url, target, request.method === "HEAD");
}

function movedPage(url, target, headOnly) {
  const nonce = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(16))));
  const home = `https://${PRIMARY_HOST}`;
  const deep = url.pathname !== "/";
  const headers = {
    "Content-Type": "text/html; charset=utf-8",
    "Cache-Control": "no-cache",
    "Content-Security-Policy": `default-src 'none'; style-src 'nonce-${nonce}' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; script-src 'nonce-${nonce}'; img-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`,
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "Strict-Transport-Security": "max-age=31536000",
  };
  return new Response(headOnly ? null : render({ target: esc(target), path: deep ? esc(url.pathname) : "", home, nonce }), { status: 200, headers });
}

function render({ target, path, home, nonce }) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>We've Moved to a New Home! | MD Nahiduzzaman Dipu</title>
<meta name="description" content="MD Nahiduzzaman Dipu has a new official portfolio domain: ${home}">
<link rel="canonical" href="${target}">
<meta property="og:title" content="MD Nahiduzzaman Dipu has a new official portfolio domain">
<meta property="og:url" content="${target}">
<meta name="theme-color" content="#ffffff">
<link rel="icon" href="/favicon.ico">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Manrope:wght@500;700;800&amp;display=swap">
<style nonce="${nonce}">
:root{--ink:#12211B;--soft:#4B5B54;--green:#0B7A4B;--green-2:#0A6540;--mint:#E8F5EE;--blue:#2C6BD6;--sky:#E9F1FD;--line:#DCE6E1}
*{box-sizing:border-box;margin:0}
body{min-height:100vh;min-height:100dvh;display:flex;flex-direction:column;color:var(--ink);background:#fff;font:500 16px/1.6 Manrope,system-ui,-apple-system,"Segoe UI",sans-serif;-webkit-font-smoothing:antialiased}
main{flex:1;width:min(1080px,100% - 48px);margin:auto;padding:48px 0 32px;display:grid;grid-template-columns:minmax(0,1.05fr) minmax(0,.95fr);gap:56px;align-items:center;align-content:center}
h1{font-size:clamp(34px,4.6vw,54px);line-height:1.08;letter-spacing:-.03em;font-weight:800;text-wrap:balance}
.sub{margin-top:16px;font-size:clamp(16px,1.6vw,19px);line-height:1.5;font-weight:700;color:var(--green)}
.text{margin-top:12px;max-width:50ch;color:var(--soft)}
.domain{display:flex;align-items:center;gap:12px;width:fit-content;max-width:100%;margin-top:26px;padding:14px 18px;border:1.5px solid #B9DECB;border-radius:12px;background:var(--mint);color:var(--green-2);font-size:clamp(14.5px,1.9vw,19px);font-weight:800;letter-spacing:-.01em;text-decoration:none;transition:border-color .2s,background .2s}
.domain span{overflow-wrap:anywhere}
.domain:hover{border-color:var(--green);background:#DDF0E6}
.domain svg{flex:none}
.row{display:flex;flex-wrap:wrap;gap:10px;margin-top:18px}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:9px;min-height:48px;padding:0 24px;border:1.5px solid var(--green);border-radius:12px;background:var(--green);color:#fff;font-family:inherit;font-size:15px;font-weight:700;line-height:1;text-decoration:none;cursor:pointer;transition:background .2s,border-color .2s,transform .2s}
.btn:hover{background:var(--green-2)}
.btn:active{transform:translateY(1px)}
.btn--line{border-color:#C3D5F2;background:#fff;color:var(--blue)}
.btn--line:hover{background:var(--sky);border-color:var(--blue)}
a:focus-visible,button:focus-visible{outline:3px solid #8DB4F0;outline-offset:3px}
.same{margin-top:14px;font-size:14px;color:var(--soft);overflow-wrap:anywhere}
.art svg{display:block;width:100%;height:auto}
footer{padding:18px 24px 22px;text-align:center;font-size:13px;color:#5F6F68}
@media (prefers-reduced-motion:no-preference){
.new{animation:arrive .8s cubic-bezier(.16,1,.3,1) both .15s}
.trail{stroke-dashoffset:0;animation:flow 1.6s linear infinite}
.copy>*{animation:up .6s cubic-bezier(.16,1,.3,1) both}
.copy>:nth-child(2){animation-delay:.06s}.copy>:nth-child(3){animation-delay:.12s}.copy>:nth-child(4){animation-delay:.18s}.copy>:nth-child(n+5){animation-delay:.24s}
}
@keyframes arrive{from{opacity:0;transform:translate(-26px,14px)}}
@keyframes flow{to{stroke-dashoffset:-24}}
@keyframes up{from{opacity:0;transform:translateY(12px)}}
@media (max-width:820px){main{grid-template-columns:minmax(0,1fr);gap:20px;padding:28px 0 20px;width:min(560px,100% - 40px)}.art{order:-1;max-width:380px}.domain{width:100%;margin-top:20px}}
@media (max-width:480px){.btn{flex:1 1 100%}.art{max-width:220px}.text{font-size:15px}.domain{gap:9px;padding:13px 12px;font-size:clamp(12.5px,4vw,17px)}}
</style>
</head>
<body>
<main>
  <div class="copy">
    <h1>We've Moved to a New Home!</h1>
    <p class="sub">MD Nahiduzzaman Dipu has a new official portfolio domain.</p>
    <p class="text">Our portfolio has moved to a new domain. Visit our new website to explore my projects, development services, experience and latest updates.</p>
    <a class="domain" href="${home}/"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.6 3.7 5.6 3.7 9s-1.200 6.400-3.700 9c-2.500-2.600-3.700-5.600-3.700-9S9.500 5.600 12 3Z"/></svg><span>${home}</span></a>
    <div class="row">
      <a class="btn" href="${target}">Visit New Website <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg></a>
      <button class="btn btn--line" type="button" id="copy" data-domain="${home}">Copy New Domain</button>
    </div>
    ${path ? `<p class="same">The button opens the page you were looking for: ${path}</p>` : ""}
  </div>
  <div class="art" aria-hidden="true">
    <svg viewBox="0 0 480 380" fill="none">
      <g opacity=".9"><rect x="14" y="200" width="196" height="136" rx="12" fill="#F6F8FA" stroke="#D5DDE3" stroke-width="2"/><path d="M14 226h196" stroke="#D5DDE3" stroke-width="2"/><circle cx="30" cy="213" r="3.500" fill="#C6D0D7"/><circle cx="42" cy="213" r="3.500" fill="#C6D0D7"/><rect x="58" y="207" width="136" height="12" rx="6" fill="#E6EBEF"/><rect x="34" y="246" width="92" height="10" rx="5" fill="#DDE4E9"/><rect x="34" y="266" width="146" height="7" rx="3.500" fill="#E6EBEF"/><rect x="34" y="280" width="122" height="7" rx="3.500" fill="#E6EBEF"/><rect x="34" y="302" width="54" height="16" rx="8" fill="#DDE4E9"/></g>
      <path class="trail" d="M112 186C112 106 146 74 198 74" stroke="#2C6BD6" stroke-width="3" stroke-linecap="round" stroke-dasharray="2 10"/><path d="M190 64l12 10-12 10" stroke="#2C6BD6" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
      <g class="new"><rect x="164" y="104" width="302" height="216" rx="16" fill="#fff" stroke="#0B7A4B" stroke-width="2.500"/><path d="M164 142h302" stroke="#CFE6DA" stroke-width="2"/><circle cx="184" cy="123" r="4.500" fill="#0B7A4B"/><circle cx="200" cy="123" r="4.500" fill="#7CC3A0"/><circle cx="216" cy="123" r="4.500" fill="#A9C6F3"/><rect x="236" y="112" width="214" height="22" rx="11" fill="#E8F5EE"/><path d="M249 121.500v-2a3.500 3.500 0 0 1 7 0v2M247.500 121.500h10v7h-10z" stroke="#0B7A4B" stroke-width="1.800" stroke-linejoin="round"/><text x="266" y="127" font-family="Manrope,system-ui,sans-serif" font-size="11.500" font-weight="700" fill="#0A6540">mdnahiduzzamandipu.top</text>
      <circle cx="234" cy="226" r="46" fill="#E8F5EE"/><path d="M210 226l24-21 24 21M216.500 221.500V246h35v-24.500" stroke="#0B7A4B" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/><path d="M228.500 246v-13h11v13" stroke="#0B7A4B" stroke-width="4" stroke-linejoin="round"/>
      <rect x="304" y="186" width="126" height="13" rx="6.500" fill="#12211B"/><rect x="304" y="211" width="140" height="8" rx="4" fill="#D8E3DE"/><rect x="304" y="227" width="112" height="8" rx="4" fill="#D8E3DE"/><rect x="304" y="250" width="72" height="22" rx="8" fill="#0B7A4B"/><rect x="384" y="250" width="50" height="22" rx="8" fill="#E9F1FD"/></g>
    </svg>
  </div>
</main>
<footer>© 2026 MD Nahiduzzaman Dipu</footer>
<script nonce="${nonce}">
(function(){
  var b=document.getElementById("copy"),label=b.textContent,timer;
  function say(t){b.textContent=t;clearTimeout(timer);timer=setTimeout(function(){b.textContent=label},2200)}
  function fallback(t){var a=document.createElement("textarea");a.value=t;a.setAttribute("readonly","");document.body.appendChild(a);a.select();var ok=false;try{ok=document.execCommand("copy")}catch(e){}a.remove();b.focus();return ok}
  b.setAttribute("aria-live","polite");
  b.addEventListener("click",function(){
    var t=b.getAttribute("data-domain"),done=function(ok){say(ok?"Copied!":"Press and hold the address to copy")};
    if(navigator.clipboard&&window.isSecureContext)navigator.clipboard.writeText(t).then(function(){done(true)},function(){done(fallback(t))});
    else done(fallback(t));
  });
})();
</script>
</body>
</html>`;
}
