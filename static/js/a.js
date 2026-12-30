/* First-party, cookieless analytics: a page view on load and a heartbeat every 30 s while visible.
   Respects Do Not Track and Global Privacy Control. See functions-lib/analytics.js for the method. */
(function () {
  "use strict";
  try {
    if (navigator.doNotTrack === "1" || window.doNotTrack === "1" || navigator.globalPrivacyControl) return;
    if (/(^|\/)(admin|api)(\/|$)/.test(location.pathname) || navigator.webdriver) return;
    var ls = window.localStorage, ss = window.sessionStorage;
    var uuid = function () {
      return (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 12));
    };
    var vid = ls.getItem("a_vid"); if (!vid) { vid = uuid(); ls.setItem("a_vid", vid); }
    var now = Date.now(), last = parseInt(ss.getItem("a_last") || "0", 10), sid = ss.getItem("a_sid");
    if (!sid || now - last > 30 * 60 * 1000) { sid = uuid(); ss.setItem("a_sid", sid); }
    var touch = function () { ss.setItem("a_last", String(Date.now())); };
    var utm = new URLSearchParams(location.search).get("utm_source") || "";
    var send = function (t, extra) {
      var body = { t: t, vid: vid, sid: sid, path: location.pathname, title: document.title.slice(0, 200) };
      for (var k in extra) body[k] = extra[k];
      var data = JSON.stringify(body);
      touch();
      if (t === "end" && navigator.sendBeacon) { navigator.sendBeacon("/api/a/collect", new Blob([data], { type: "application/json" })); return; }
      fetch("/api/a/collect", { method: "POST", body: data, headers: { "Content-Type": "application/json" }, keepalive: true, credentials: "omit" }).catch(function () {});
    };
    send("pv", { ref: document.referrer || "", utm: utm, w: window.innerWidth });
    var timer = null;
    var start = function () { if (!timer) timer = setInterval(function () { send("hb"); }, 30000); };
    var stop = function () { clearInterval(timer); timer = null; };
    document.addEventListener("visibilitychange", function () {
      if (document.visibilityState === "visible") { send("hb"); start(); } else { stop(); }
    });
    window.addEventListener("pagehide", function () { send("end"); });
    if (document.visibilityState === "visible") start();
  } catch (e) { /* analytics must never break the page */ }
})();
