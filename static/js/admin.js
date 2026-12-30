/* Admin panel (/admin/) — a small single-page app over /api/admin/*. No framework, no build step. */
(function () {
  "use strict";
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var esc = function (s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; });
  };
  var fmt = function (n) { return n == null ? "—" : Number(n).toLocaleString("en-US"); };
  var dur = function (s) { s = Math.round(s || 0); return Math.floor(s / 60) + "m " + String(s % 60).padStart(2, "0") + "s"; };
  var when = function (v) {
    if (!v) return "—";
    var d = typeof v === "number" ? new Date(v) : new Date(v);
    return d.toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
  };
  var ago = function (s) { return s < 60 ? s + "s ago" : Math.floor(s / 60) + "m ago"; };

  /* ---------------------------------------------------------------- API */
  function api(path, opts) {
    opts = opts || {};
    var init = { method: opts.method || "GET", credentials: "same-origin", headers: { Accept: "application/json", "X-Admin-Request": "1" } };
    if (opts.body !== undefined) { init.headers["Content-Type"] = "application/json"; init.body = JSON.stringify(opts.body); }
    return fetch("/api/admin/" + path, init).then(function (r) {
      return r.json().catch(function () { return { ok: false, message: "Unexpected response (" + r.status + ")." }; }).then(function (d) {
        d.status = r.status;
        if (r.status === 401 && !/^auth\//.test(path)) { showGate("login"); throw d; }
        if (d.code === "password_change_required") { showGate("change"); throw d; }
        return d;
      });
    }, function () { toast("Couldn't reach the server. Check your connection.", true); throw { ok: false }; });
  }

  var toastTimer;
  function toast(text, isError) {
    var t = $("[data-toast]");
    t.textContent = text; t.className = "adm-toast" + (isError ? " is-error" : ""); t.hidden = false;
    clearTimeout(toastTimer); toastTimer = setTimeout(function () { t.hidden = true; }, 4200);
  }
  function confirmBox(title, text, okLabel) {
    var d = $("[data-dialog]");
    $("[data-dialog-title]", d).textContent = title;
    $("[data-dialog-body]", d).textContent = text;
    $("[data-dialog-ok]", d).textContent = okLabel || "Confirm";
    // Resolve from the buttons themselves: some browsers don't fire the dialog's "close" event reliably.
    return new Promise(function (resolve) {
      var done = false;
      var finish = function (ok) {
        if (done) return; done = true;
        d.removeEventListener("click", onClick); d.removeEventListener("cancel", onCancel);
        if (d.open) d.close(); resolve(ok);
      };
      var onClick = function (e) {
        var btn = e.target.closest("button");
        if (btn) { e.preventDefault(); finish(btn.value === "ok"); }
        else if (e.target === d) finish(false); // click on the backdrop
      };
      var onCancel = function (e) { e.preventDefault(); finish(false); };
      d.addEventListener("click", onClick); d.addEventListener("cancel", onCancel);
      d.showModal();
      setTimeout(function () { var c = d.querySelector('button[value="cancel"]'); if (c) c.focus(); }, 30);
    });
  }
  /** Renders into a fresh child so listeners never pile up on the shared view. */
  function mount(view, html) { var d = document.createElement("div"); d.className = "adm-stack"; d.innerHTML = html; view.replaceChildren(d); return d; }
  function busy(btn, on) { if (!btn) return; btn.disabled = on; btn.setAttribute("aria-busy", on ? "true" : "false"); }

  /* ---------------------------------------------------------------- gate: sign in, forgot, reset, forced change */
  var gate = $("[data-gate]"), app = $("[data-app]"), me = null;
  var gateCopy = {
    login: ["Admin sign in", ""],
    forgot: ["Reset your password", "Enter your admin email. If it belongs to an account, a one-time reset link is sent to it."],
    reset: ["Choose a new password", "This signs you out everywhere else."],
    change: ["Change your password", "For security, replace your temporary password before you continue. Other sessions will be signed out."]
  };
  function gateAlert(text, ok) {
    var a = $("[data-gate-alert]");
    a.textContent = text || ""; a.hidden = !text; a.className = "adm-alert" + (ok ? " is-ok" : "");
  }
  function showGate(kind) {
    stopPolling();
    app.hidden = true; gate.hidden = false;
    $$("[data-form]", gate).forEach(function (f) { f.hidden = f.getAttribute("data-form") !== kind; });
    $("[data-gate-title]").textContent = gateCopy[kind][0];
    $("[data-gate-lede]").textContent = gateCopy[kind][1];
    var first = $('[data-form="' + kind + '"] input:not([hidden])'); if (first) setTimeout(function () { first.focus(); }, 30);
    if (kind === "change" && me) $('[data-form="change"] [name="username"]').value = me.email;
    document.title = gateCopy[kind][0] + " — Admin";
  }
  $$("[data-show]").forEach(function (b) { b.addEventListener("click", function () { gateAlert(""); showGate(b.getAttribute("data-show")); }); });
  $$("[data-strength]").forEach(function (input) {
    input.addEventListener("input", function () {
      var out = $("[data-strength-out]", input.closest("form")), p = input.value;
      var classes = [/[a-z]/, /[A-Z]/, /[0-9]/, /[^A-Za-z0-9]/].filter(function (r) { return r.test(p); }).length;
      var good = p.length >= 16 || (p.length >= 12 && classes >= 3);
      out.className = "adm-hint " + (p ? (good ? "is-good" : "is-bad") : "");
      out.textContent = !p ? "At least 12 characters, mixing letters, numbers and symbols — or 16+ characters."
        : good ? "Strong enough. (" + p.length + " characters)" : "Too weak: " + p.length + " characters, " + classes + " of 4 character types.";
    });
  });
  function submitGate(kind, handler) {
    var form = $('[data-form="' + kind + '"]');
    form.addEventListener("submit", function (ev) {
      ev.preventDefault();
      gateAlert("");
      var btn = $('button[type="submit"]', form);
      busy(btn, true);
      Promise.resolve(handler(form)).catch(function (e) { if (e && e.message) gateAlert(e.message); }).finally(function () { busy(btn, false); });
    });
  }
  submitGate("login", function (f) {
    if (!f.email.value || !f.password.value) throw { message: "Enter your email and password." };
    return api("auth/login", { method: "POST", body: { email: f.email.value, password: f.password.value } }).then(function (d) {
      if (!d.ok) throw d;
      f.password.value = ""; me = d.user;
      if (me.must_change_password) { showGate("change"); gateAlert("Signed in. Now choose your own password.", true); }
      else start();
    });
  });
  submitGate("forgot", function (f) {
    return api("auth/forgot", { method: "POST", body: { email: f.email.value } }).then(function (d) { gateAlert(d.message, d.ok); });
  });
  var resetToken = new URLSearchParams(location.search).get("reset");
  submitGate("reset", function (f) {
    if (f.password.value !== f.confirm.value) throw { message: "The two passwords don't match." };
    return api("auth/reset", { method: "POST", body: { token: resetToken, password: f.password.value } }).then(function (d) {
      if (!d.ok) throw d;
      f.reset(); history.replaceState(null, "", "/admin/login/"); resetToken = null;
      showGate("login"); gateAlert(d.message, true);
    });
  });
  submitGate("change", function (f) {
    if (f.password.value !== f.confirm.value) throw { message: "The two new passwords don't match." };
    return api("auth/password", { method: "POST", body: { current: f.current.value, password: f.password.value } }).then(function (d) {
      if (!d.ok) throw d;
      f.reset(); toast("Password changed.");
      return api("me").then(function (r) { me = r.user; start(); });
    });
  });
  $$("[data-logout]").forEach(function (b) {
    b.addEventListener("click", function () {
      api("auth/logout", { method: "POST" }).catch(function () {}).finally(function () { me = null; showGate("login"); history.replaceState(null, "", "/admin/login/"); });
    });
  });

  /* ---------------------------------------------------------------- navigation */
  var NAV = [
    ["Overview", [["dashboard", "Dashboard"], ["analytics", "Website Analytics"], ["live", "Live Visitors"]]],
    ["Website Content", [["homepage", "Homepage"], ["about", "About Me"], ["projects", "Projects"], ["freelancing", "Freelancing", 3],
      ["services", "Services", 3], ["skills", "Skills"], ["experience", "Experience & Education"], ["certifications", "Certifications"]]],
    ["Communication", [["messages", "Contact Messages"], ["inquiries", "Project Inquiries", 3], ["reviews", "Reviews & Ratings", 3]]],
    ["Website Configuration", [["publish", "Publish & History"], ["media", "Media Library"], ["seo", "SEO Management"], ["navigation", "Navigation & Footer"], ["settings", "Website Settings"]]],
    ["Security & Administration", [["users", "Admin Users"], ["security", "Password & Security"], ["activity", "Activity Logs"]]]
  ];
  var TITLES = {}, GROUP = {}, SOON = {};
  NAV.forEach(function (g) { g[1].forEach(function (i) { TITLES[i[0]] = i[1]; GROUP[i[0]] = g[0]; if (i[2]) SOON[i[0]] = i[2]; }); });
  function renderNav() {
    $("[data-nav]").innerHTML = NAV.map(function (g) {
      return '<div class="adm-nav__group"><p class="adm-nav__label">' + esc(g[0]) + "</p>" + g[1].map(function (i) {
        if (i[0] === "users" && me && me.role !== "owner") return "";
        return '<a href="#/' + i[0] + '" data-route="' + i[0] + '"' + (i[2] ? ' class="is-soon"' : "") + "><span>" + esc(i[1]) + "</span>" +
          (i[0] === "messages" ? '<span class="adm-badge" data-unread hidden></span>' : "") +
          (i[2] ? '<span class="adm-tag">Phase ' + i[2] + "</span>" : "") + "</a>";
      }).join("") + "</div>";
    }).join("");
  }
  function setMenu(open) {
    app.classList.toggle("is-menu", open);
    $("[data-scrim]").hidden = !open;
    $("[data-menu]").setAttribute("aria-expanded", String(open));
  }
  $("[data-menu]").addEventListener("click", function () { setMenu(!app.classList.contains("is-menu")); });
  $("[data-scrim]").addEventListener("click", function () { setMenu(false); });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape") setMenu(false); });

  var route = "dashboard";
  function go() {
    var r = (location.hash.replace(/^#\/?/, "") || "dashboard").split("?")[0];
    if (!TITLES[r]) r = "dashboard";
    route = r;
    stopPolling(); setMenu(false);
    $$("[data-route]").forEach(function (a) { a.toggleAttribute("aria-current", a.getAttribute("data-route") === r); if (a.getAttribute("data-route") === r) a.setAttribute("aria-current", "page"); });
    $("[data-title]").textContent = TITLES[r];
    $("[data-crumb]").textContent = GROUP[r];
    document.title = TITLES[r] + " — Admin";
    var view = $("[data-view]");
    view.innerHTML = '<div class="adm-skeleton"></div><div class="adm-skeleton"></div>';
    (VIEWS[r] || soon)(view, r);
    view.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }
  window.addEventListener("hashchange", function () { if (me) go(); });

  var polls = [];
  function poll(fn, ms) { fn(); var id = setInterval(function () { if (document.visibilityState === "visible") fn(); }, ms); polls.push(id); }
  function stopPolling() { polls.forEach(clearInterval); polls = []; }

  /* global live pill + unread badge */
  var pillTimer;
  function refreshPill() {
    api("live").then(function (d) { $("[data-live-count]").textContent = d.active; }).catch(function () {});
    api("messages?status=unread").then(function (d) {
      var b = $("[data-unread]"); if (!b) return; var n = (d.counts || {}).unread || 0; b.hidden = !n; b.textContent = n;
    }).catch(function () {});
  }

  /* ---------------------------------------------------------------- charts (SVG) */
  function lineChart(rows, series) {
    var W = 800, H = 240, P = { l: 36, r: 12, t: 14, b: 28 };
    var max = Math.max(1, Math.max.apply(null, rows.map(function (r) { return Math.max.apply(null, series.map(function (s) { return r[s.key] || 0; })); })));
    var step = Math.pow(10, Math.floor(Math.log10(max))); var top = Math.ceil(max / step) * step;
    var x = function (i) { return P.l + (rows.length <= 1 ? 0 : i * (W - P.l - P.r) / (rows.length - 1)); };
    var y = function (v) { return P.t + (H - P.t - P.b) * (1 - v / top); };
    var grid = [0, .25, .5, .75, 1].map(function (f) {
      var v = Math.round(top * f);
      return '<line class="grid" x1="' + P.l + '" x2="' + (W - P.r) + '" y1="' + y(v) + '" y2="' + y(v) + '"/><text x="' + (P.l - 6) + '" y="' + (y(v) + 4) + '" text-anchor="end">' + v + "</text>";
    }).join("");
    var every = Math.max(1, Math.ceil(rows.length / 8));
    var labels = rows.map(function (r, i) {
      return i % every === 0 || i === rows.length - 1 ? '<text x="' + x(i) + '" y="' + (H - 8) + '" text-anchor="middle">' + esc(r.label) + "</text>" : "";
    }).join("");
    var paths = series.map(function (s, si) {
      var pts = rows.map(function (r, i) { return x(i) + "," + y(r[s.key] || 0); });
      var area = si === 0 && rows.length > 1 ? '<path class="area" d="M' + x(0) + "," + y(0) + " L" + pts.join(" L") + " L" + x(rows.length - 1) + "," + y(0) + ' Z"/>' : "";
      return area + '<polyline class="' + (si === 0 ? "line" : "line2") + '" points="' + pts.join(" ") + '"/>';
    }).join("");
    var dots = rows.map(function (r, i) {
      var tip = esc(r.label) + " — " + series.map(function (s) { return s.name + ": " + fmt(r[s.key] || 0); }).join(", ");
      return '<g><rect class="hit" x="' + (x(i) - 8) + '" y="' + P.t + '" width="16" height="' + (H - P.t - P.b) + '"><title>' + tip + '</title></rect><circle class="dot" r="' + (rows.length > 45 ? 0 : 3) + '" cx="' + x(i) + '" cy="' + y(r[series[0].key] || 0) + '"/></g>';
    }).join("");
    return '<svg class="adm-chart" viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="' + esc(series.map(function (s) { return s.name; }).join(" and ")) + ' over time">' + grid + paths + dots + labels + "</svg>" +
      '<p class="adm-legend">' + series.map(function (s, i) { return "<span><i" + (i ? ' class="b"' : "") + "></i>" + esc(s.name) + "</span>"; }).join("") + "</p>";
  }
  function barChart(rows, key, labelKey) {
    if (!rows.length) return '<p class="adm-empty">No data in this range yet.</p>';
    var W = 800, H = 200, P = { l: 30, r: 8, t: 10, b: 28 }, max = Math.max(1, Math.max.apply(null, rows.map(function (r) { return r[key]; })));
    var bw = (W - P.l - P.r) / rows.length;
    return '<svg class="adm-chart" viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="Bar chart">' + rows.map(function (r, i) {
      var h = (H - P.t - P.b) * r[key] / max, xx = P.l + i * bw + bw * .15;
      return '<rect class="bar" x="' + xx + '" y="' + (H - P.b - h) + '" width="' + (bw * .7) + '" height="' + h + '"><title>' + esc(r[labelKey]) + ": " + fmt(r[key]) + "</title></rect>" +
        (rows.length <= 14 || i % Math.ceil(rows.length / 10) === 0 ? '<text x="' + (xx + bw * .35) + '" y="' + (H - 9) + '" text-anchor="middle">' + esc(String(r[labelKey]).slice(-5)) + "</text>" : "");
    }).join("") + "</svg>";
  }
  function bars(rows, labelKey, valueKey, total) {
    if (!rows || !rows.length) return '<p class="adm-empty">No data in this range yet.</p>';
    var max = total || Math.max.apply(null, rows.map(function (r) { return r[valueKey]; }));
    return '<ul class="adm-bars">' + rows.map(function (r) {
      var pct = max ? Math.round(r[valueKey] / max * 100) : 0;
      return "<li><span>" + esc(r[labelKey]) + "</span><strong>" + fmt(r[valueKey]) + (total ? ' <span class="adm-muted">' + pct + "%</span>" : "") + '</strong><span class="adm-bar"><span style="width:' + pct + '%"></span></span></li>';
    }).join("") + "</ul>";
  }
  function stat(label, value, note, dark) {
    return '<div class="adm-stat' + (dark ? " adm-stat--dark" : "") + '"><p class="adm-stat__label">' + esc(label) + '</p><p class="adm-stat__value">' + value + "</p>" + (note ? '<p class="adm-stat__note">' + note + "</p>" : "") + "</div>";
  }
  var dayLabel = function (d) { var p = d.split("-"); return p[2] + "/" + p[1]; };

  /* ---------------------------------------------------------------- views */
  var VIEWS = {};

  VIEWS.dashboard = function (view) {
    api("dashboard").then(function (d) {
      var h = d.headline;
      view.innerHTML =
        '<div class="adm-grid adm-grid--stats">' +
        stat("Live now", '<span data-dash-live>' + fmt(d.live.active) + "</span>", "active in the last 100 s", true) +
        stat("Today", fmt(h.today), "unique visitors") + stat("Yesterday", fmt(h.yesterday), "unique visitors") +
        stat("Last 7 days", fmt(h.last_7), "unique visitors") + stat("Last 30 days", fmt(h.last_30), "unique visitors") +
        stat("All time", fmt(h.total_visitors), fmt(h.total_pageviews) + " page views") +
        stat("Unread messages", fmt(d.unread_messages), '<a href="#/messages">Open messages →</a>') + "</div>" +
        '<div class="adm-card"><div class="adm-card__head"><h2>Last 14 days</h2><a href="#/analytics">Full analytics →</a></div>' +
        lineChart(d.trend.map(function (r) { return { label: dayLabel(r.day), visitors: r.visitors, views: r.views }; }), [{ key: "visitors", name: "Visitors" }, { key: "views", name: "Page views" }]) + "</div>" +
        '<div class="adm-grid adm-grid--2"><div class="adm-card"><div class="adm-card__head"><h2>On the site now</h2><a href="#/live">Live view →</a></div><div data-dash-pages></div></div>' +
        '<div class="adm-card"><div class="adm-card__head"><h2>Recent activity</h2><a href="#/activity">All activity →</a></div>' +
        (d.recent.length ? '<table class="adm-table adm-table--cards"><tbody>' + d.recent.map(function (r) {
          return "<tr><td>" + esc(r.action) + (r.target ? ' <span class="adm-muted">' + esc(r.target) + "</span>" : "") + '</td><td class="adm-muted">' + esc(when(r.at)) + "</td></tr>";
        }).join("") + "</tbody></table>" : '<p class="adm-empty">No activity yet.</p>') + "</div></div>";
      var paint = function (l) {
        $("[data-dash-live]").textContent = fmt(l.active);
        $("[data-dash-pages]").innerHTML = l.pages.length ? bars(l.pages, "path", "count") : '<p class="adm-empty">Nobody is browsing right now.</p>';
      };
      paint(d.live);
      poll(function () { api("live").then(paint).catch(function () {}); }, 15000);
    }).catch(fail(view));
  };

  var range = { preset: 30, from: "", to: "" };
  var iso = function (t) { return new Date(t + 6 * 3600000).toISOString().slice(0, 10); };
  VIEWS.analytics = function (view) {
    var now = Date.now(), to = range.to || iso(now), from = range.from || iso(now - (range.preset - 1) * 86400000);
    api("analytics?from=" + from + "&to=" + to).then(function (d) {
      var t = d.totals, h = d.headline;
      view.innerHTML =
        '<div class="adm-toolbar"><div class="adm-seg" role="group" aria-label="Date range">' + [7, 30, 90, 365].map(function (n) {
          return '<button type="button" data-preset="' + n + '" aria-pressed="' + (!range.from && range.preset === n) + '">' + (n === 365 ? "12 months" : n + " days") + "</button>";
        }).join("") + '</div><form class="adm-range" data-range><label>From <input type="date" name="from" value="' + from + '"></label><label>To <input type="date" name="to" value="' + to + '"></label><button class="adm-btn adm-btn--sm" type="submit">Apply</button></form></div>' +
        '<div class="adm-grid adm-grid--stats">' +
        stat("Today", fmt(h.today), "unique visitors", true) + stat("Yesterday", fmt(h.yesterday)) + stat("Last 7 days", fmt(h.last_7)) +
        stat("Last 30 days", fmt(h.last_30)) + stat("Last 90 days", fmt(h.last_90)) + stat("All-time visitors", fmt(h.total_visitors)) + "</div>" +
        '<div class="adm-card"><div class="adm-card__head"><h2>' + esc(from) + " → " + esc(to) + '</h2><span class="adm-muted">Dhaka time (UTC+6)</span></div><div class="adm-grid adm-grid--stats">' +
        stat("Unique visitors", fmt(t.visitors)) + stat("Page views", fmt(t.pageviews), t.pages_per_session + " per session") +
        stat("Sessions", fmt(t.sessions)) + stat("New visitors", fmt(t.new_visitors)) + stat("Returning visitors", fmt(t.returning_visitors)) +
        stat("Avg. session", dur(t.avg_session_seconds)) + stat("Bounce rate", t.bounce_rate == null ? "—" : t.bounce_rate + "%", "1 page, under 10 s") + "</div></div>" +
        '<div class="adm-card"><h2>Daily visitors and page views</h2><p class="adm-card__sub">Hover a day for exact numbers.</p>' +
        lineChart(d.days.map(function (r) { return { label: dayLabel(r.day), visitors: r.visitors, views: r.views }; }), [{ key: "visitors", name: "Visitors" }, { key: "views", name: "Page views" }]) + "</div>" +
        '<div class="adm-grid adm-grid--2"><div class="adm-card"><h2>Weekly visitors</h2><p class="adm-card__sub">Weeks start on Monday.</p>' + barChart(d.weeks, "visitors", "week_of") + "</div>" +
        '<div class="adm-card"><h2>Monthly visitors</h2><p class="adm-card__sub">&nbsp;</p>' + barChart(d.months, "visitors", "month") + "</div></div>" +
        '<div class="adm-card"><h2>Most visited pages</h2><p class="adm-card__sub">Page views and unique visitors per page.</p>' +
        (d.pages.length ? '<table class="adm-table adm-table--cards"><thead><tr><th>Page</th><th class="num">Views</th><th class="num">Visitors</th></tr></thead><tbody>' + d.pages.map(function (p) {
          return '<tr><td><span class="adm-path">' + esc(p.path) + '</span><br><span class="adm-muted">' + esc(p.title) + '</span></td><td class="num" data-label="Views">' + fmt(p.views) + '</td><td class="num" data-label="Visitors">' + fmt(p.visitors) + "</td></tr>";
        }).join("") + "</tbody></table>" : '<p class="adm-empty">No page views in this range yet.</p>') + "</div>" +
        '<div class="adm-grid adm-grid--2">' +
        '<div class="adm-card"><h2>Traffic sources</h2><p class="adm-card__sub">Where sessions came from.</p>' + bars(d.sources, "label", "sessions", t.sessions) + "</div>" +
        '<div class="adm-card"><h2>Devices</h2><p class="adm-card__sub">Sessions by device type.</p>' + bars(d.devices, "label", "sessions", t.sessions) + "</div>" +
        '<div class="adm-card"><h2>Countries</h2><p class="adm-card__sub">Approximate, from Cloudflare\'s network location.</p>' + bars(d.countries, "label", "sessions", t.sessions) + "</div>" +
        '<div class="adm-card"><h2>Browsers</h2><p class="adm-card__sub">&nbsp;</p>' + bars(d.browsers, "label", "sessions", t.sessions) + "</div></div>" +
        '<p class="adm-note">Counted with first-party analytics on this site only: no cookies, no third parties. Bots, admin pages and browsers with Do Not Track or Global Privacy Control are excluded.</p>';
      $$("[data-preset]", view).forEach(function (b) { b.addEventListener("click", function () { range = { preset: +b.getAttribute("data-preset"), from: "", to: "" }; go(); }); });
      $("[data-range]", view).addEventListener("submit", function (e) { e.preventDefault(); range = { preset: 0, from: e.target.from.value, to: e.target.to.value }; go(); });
    }).catch(fail(view));
  };

  VIEWS.live = function (view) {
    view.innerHTML = '<div class="adm-grid adm-grid--stats" data-live-stats></div><div class="adm-grid adm-grid--2"><div class="adm-card"><h2>Pages being viewed</h2><p class="adm-card__sub">Active visitors per page.</p><div data-live-pages></div></div>' +
      '<div class="adm-card"><h2>Current visitors</h2><p class="adm-card__sub">Updates every 10 seconds. A visitor drops off 100 s after their last activity.</p><ul class="adm-live-list" data-live-list></ul></div></div>';
    poll(function () {
      api("live").then(function (d) {
        var devices = {}; d.visitors.forEach(function (v) { devices[v.device] = (devices[v.device] || 0) + 1; });
        $("[data-live-stats]").innerHTML = stat("Active visitors", fmt(d.active), "updated " + new Date(d.at).toLocaleTimeString("en-GB"), true) +
          stat("Pages in use", fmt(d.pages.length)) + Object.keys(devices).map(function (k) { return stat(k, fmt(devices[k])); }).join("");
        $("[data-live-pages]").innerHTML = d.pages.length ? bars(d.pages, "path", "count", d.active) : '<p class="adm-empty">Nobody is browsing right now.</p>';
        $("[data-live-list]").innerHTML = d.visitors.length ? d.visitors.map(function (v) {
          return '<li><span class="adm-pill adm-pill--ok">' + esc(v.device) + '</span><span><span class="adm-path">' + esc(v.path) + '</span><br><span class="adm-muted">' + esc(v.title || "") + "</span></span>" +
            '<span class="adm-muted">' + esc(v.country || "—") + " · on site " + dur(v.on_site_seconds) + "<br>" + ago(v.seen_seconds_ago) + "</span></li>";
        }).join("") : '<li class="adm-empty">No active visitors.</li>';
        $("[data-live-count]").textContent = d.active;
      }).catch(function () {});
    }, 10000);
  };

  var msgFilter = "";
  VIEWS.messages = function (view) {
    api("messages" + (msgFilter ? "?status=" + msgFilter : "")).then(function (d) {
      var c = d.counts || {};
      var root = mount(view, '<div class="adm-toolbar"><div class="adm-seg" role="group" aria-label="Filter messages">' +
        [["", "Inbox"], ["unread", "Unread"], ["read", "Read"], ["archived", "Archived"], ["spam", "Spam"]].map(function (f) {
          var n = f[0] ? c[f[0]] || 0 : (c.unread || 0) + (c.read || 0) + (c.archived || 0);
          return '<button type="button" data-filter="' + f[0] + '" aria-pressed="' + (msgFilter === f[0]) + '">' + f[1] + " (" + n + ")</button>";
        }).join("") + '</div><span class="adm-muted">Every message is also emailed to you.</span></div>' +
        (d.items.length ? '<div class="adm-grid">' + d.items.map(function (m) {
          return '<article class="adm-msg' + (m.status === "unread" ? " is-unread" : "") + '" data-id="' + m.id + '"><div class="adm-msg__head"><h3>' + esc(m.subject || "(no subject)") + "</h3>" +
            '<span class="adm-pill adm-pill--' + m.status + '">' + m.status + "</span></div>" +
            '<p class="adm-muted"><strong>' + esc(m.name) + '</strong> · <a href="mailto:' + esc(m.email) + '">' + esc(m.email) + "</a>" + (m.company ? " · " + esc(m.company) : "") +
            " · " + esc(m.opportunity) + " · " + esc(when(m.created_at)) + (m.country ? " · " + esc(m.country) : "") + (m.emailed ? "" : " · <strong>email delivery failed</strong>") + "</p>" +
            '<details' + (m.status === "unread" ? "" : "") + '><summary>Read message</summary><p class="adm-msg__body">' + esc(m.message) + "</p></details>" +
            '<div class="adm-actions">' +
            '<a class="adm-btn adm-btn--sm adm-btn--solid" href="mailto:' + esc(m.email) + "?subject=" + encodeURIComponent("Re: " + (m.subject || "your message")) + '">Reply</a>' +
            (m.status === "unread" ? '<button class="adm-btn adm-btn--sm" data-set="read">Mark read</button>' : '<button class="adm-btn adm-btn--sm" data-set="unread">Mark unread</button>') +
            (m.status !== "archived" ? '<button class="adm-btn adm-btn--sm" data-set="archived">Archive</button>' : "") +
            (m.status !== "spam" ? '<button class="adm-btn adm-btn--sm" data-set="spam">Spam</button>' : "") +
            '<button class="adm-btn adm-btn--sm" data-delete>Delete</button></div></article>';
        }).join("") + "</div>" : '<p class="adm-empty">No messages here.</p>'));
      $$("[data-filter]", root).forEach(function (b) { b.addEventListener("click", function () { msgFilter = b.getAttribute("data-filter"); go(); }); });
      $$("details", root).forEach(function (det) {
        det.addEventListener("toggle", function () {
          var card = det.closest("[data-id]");
          if (det.open && card.classList.contains("is-unread")) api("messages/" + card.getAttribute("data-id"), { method: "POST", body: { status: "read" } }).then(function () { card.classList.remove("is-unread"); refreshPill(); });
        });
      });
      root.addEventListener("click", function (e) {
        var card = e.target.closest("[data-id]"); if (!card) return;
        var id = card.getAttribute("data-id"), set = e.target.closest("[data-set]"), del = e.target.closest("[data-delete]");
        if (set) { busy(set, true); api("messages/" + id, { method: "POST", body: { status: set.getAttribute("data-set") } }).then(function () { toast("Message marked " + set.getAttribute("data-set") + "."); refreshPill(); go(); }); }
        if (del) confirmBox("Delete this message?", "It is removed from the admin panel permanently. The copy in your email inbox is not affected.", "Delete").then(function (ok) {
          if (ok) api("messages/" + id, { method: "DELETE" }).then(function () { toast("Message deleted."); refreshPill(); go(); });
        });
      });
    }).catch(fail(view));
  };

  VIEWS.users = function (view) {
    api("users").then(function (d) {
      if (!d.ok) { view.innerHTML = '<p class="adm-empty">' + esc(d.message) + "</p>"; return; }
      var root = mount(view, '<div class="adm-card"><div class="adm-card__head"><h2>Administrators</h2><span class="adm-muted">There is no public sign-up. Only an owner can add people.</span></div>' +
        '<table class="adm-table adm-table--cards"><thead><tr><th>Account</th><th>Role</th><th>Status</th><th>Last sign-in</th><th></th></tr></thead><tbody>' + d.items.map(function (u) {
          var self = me && u.id === me.id;
          return '<tr data-uid="' + u.id + '"><td><strong>' + esc(u.email) + "</strong>" + (self ? ' <span class="adm-muted">(you)</span>' : "") + "<br><span class=\"adm-muted\">" + esc(u.name || "") + "</span></td>" +
            '<td data-label="Role"><span class="adm-pill adm-pill--' + u.role + '">' + u.role + "</span></td>" +
            '<td data-label="Status">' + (u.is_active ? (u.must_change_password ? "Must change password" : "Active") : '<span class="adm-pill adm-pill--inactive">deactivated</span>') + "</td>" +
            '<td data-label="Last sign-in" class="adm-muted">' + esc(when(u.last_login_at)) + "</td>" +
            '<td><div class="adm-actions">' + (self ? "" :
              '<button class="adm-btn adm-btn--sm" data-act="role" data-role="' + (u.role === "owner" ? "editor" : "owner") + '">Make ' + (u.role === "owner" ? "editor" : "owner") + "</button>" +
              '<button class="adm-btn adm-btn--sm" data-act="active" data-active="' + (u.is_active ? 0 : 1) + '">' + (u.is_active ? "Deactivate" : "Reactivate") + "</button>" +
              '<button class="adm-btn adm-btn--sm" data-act="reset">New temporary password</button>') + "</div></td></tr>";
        }).join("") + "</tbody></table></div>" +
        '<div class="adm-card"><h2>Add an administrator</h2><p class="adm-card__sub">Owners manage everything, including users and security. Editors manage content and messages.</p>' +
        '<form class="adm-form" data-add style="max-width:520px"><label>Email <input type="email" name="email" required></label><label>Name <input name="name"></label>' +
        '<label>Role <select name="role"><option value="editor">Editor</option><option value="owner">Owner</option></select></label><button class="adm-btn adm-btn--solid" type="submit">Create account</button></form><div data-secret></div></div>');
      var showSecret = function (pw, who) {
        $("[data-secret]", root).innerHTML = '<div class="adm-grid" style="margin-top:16px"><p class="adm-alert is-ok">Temporary password for ' + esc(who) + ". It is shown only now — copy it and send it privately. They must change it at first sign-in.</p><p class=\"adm-secret\">" + esc(pw) + "</p></div>";
      };
      $("[data-add]", root).addEventListener("submit", function (e) {
        e.preventDefault(); var f = e.target, btn = $("button", f); busy(btn, true);
        api("users", { method: "POST", body: { email: f.email.value, name: f.name.value, role: f.role.value } }).then(function (r) {
          busy(btn, false); if (!r.ok) { toast(r.message, true); return; }
          var who = f.email.value; f.reset(); VIEWS.users(view); setTimeout(function () { showSecret(r.temporary_password, who); }, 300);
        }).catch(function () { busy(btn, false); });
      });
      root.addEventListener("click", function (e) {
        var b = e.target.closest("[data-act]"); if (!b) return;
        var row = b.closest("[data-uid]"), id = row.getAttribute("data-uid"), email = $("strong", row).textContent, act = b.getAttribute("data-act");
        var payload = act === "role" ? { role: b.getAttribute("data-role") } : act === "active" ? { is_active: b.getAttribute("data-active") === "1" } : { reset_password: true };
        var msg = act === "reset" ? ["Issue a new temporary password?", email + "'s current password stops working and they are signed out.", "Issue password"]
          : act === "active" ? [payload.is_active ? "Reactivate this account?" : "Deactivate this account?", email + (payload.is_active ? " will be able to sign in again." : " is signed out and can't sign in."), payload.is_active ? "Reactivate" : "Deactivate"]
          : ["Change role?", email + " becomes " + payload.role + ".", "Change role"];
        confirmBox(msg[0], msg[1], msg[2]).then(function (ok) {
          if (!ok) return;
          api("users/" + id, { method: "POST", body: payload }).then(function (r) {
            if (!r.ok) { toast(r.message, true); return; }
            toast("Saved."); VIEWS.users(view);
            if (r.temporary_password) setTimeout(function () { showSecret(r.temporary_password, email); }, 300);
          });
        });
      });
    }).catch(fail(view));
  };

  VIEWS.security = function (view) {
    api("sessions").then(function (d) {
      view.innerHTML = '<div class="adm-grid adm-grid--2"><div class="adm-card"><h2>Change password</h2><p class="adm-card__sub">Changing it signs out your other sessions.</p>' +
        '<form class="adm-form" data-pw><input type="email" name="username" autocomplete="username" value="' + esc(me.email) + '" hidden>' +
        '<label>Current password <input type="password" name="current" autocomplete="current-password" required></label>' +
        '<label>New password <input type="password" name="password" autocomplete="new-password" required minlength="12"></label>' +
        '<label>Repeat new password <input type="password" name="confirm" autocomplete="new-password" required></label>' +
        '<button class="adm-btn adm-btn--solid" type="submit">Change password</button></form></div>' +
        '<div class="adm-card"><div class="adm-card__head"><h2>Your sessions</h2><button class="adm-btn adm-btn--sm" data-revoke>Sign out other sessions</button></div>' +
        '<table class="adm-table adm-table--cards"><tbody>' + d.items.map(function (s) {
          return "<tr><td>" + esc(s.user_agent.replace(/\(.*?\)/g, "").slice(0, 60) || "Unknown browser") + (s.current ? ' <span class="adm-pill adm-pill--ok">this device</span>' : "") +
            '<br><span class="adm-muted">' + esc(s.ip) + "</span></td><td class=\"adm-muted\">last active " + esc(when(s.last_seen_at)) + "</td></tr>";
        }).join("") + "</tbody></table></div></div>" +
        '<div class="adm-card"><h2>How your account is protected</h2><ul class="adm-bars" style="gap:6px">' + [
          "Passwords are stored only as PBKDF2-SHA256 hashes (100,000 rounds, random salt).",
          "Five wrong passwords lock the account for 15 minutes; sign-in is also rate-limited per network.",
          "Sessions use a Secure, HttpOnly, SameSite=Strict cookie and expire after 12 idle hours (7 days at most).",
          "Every change is checked on the server and written to the activity log."
        ].map(function (t) { return "<li><span>" + t + "</span></li>"; }).join("") + "</ul></div>";
      $("[data-pw]", view).addEventListener("submit", function (e) {
        e.preventDefault(); var f = e.target, btn = $("button", f);
        if (f.password.value !== f.confirm.value) { toast("The two new passwords don't match.", true); return; }
        busy(btn, true);
        api("auth/password", { method: "POST", body: { current: f.current.value, password: f.password.value } }).then(function (r) {
          busy(btn, false); if (!r.ok) { toast(r.message, true); return; } f.reset(); toast(r.message); VIEWS.security(view);
        }).catch(function () { busy(btn, false); });
      });
      $("[data-revoke]", view).addEventListener("click", function () {
        api("sessions/revoke-others", { method: "POST" }).then(function () { toast("Other sessions signed out."); VIEWS.security(view); });
      });
    }).catch(fail(view));
  };

  var logState = { q: "", action: "" };
  VIEWS.activity = function (view) {
    var load = function (before, append) {
      return api("audit?before=" + (before || "") + "&q=" + encodeURIComponent(logState.q) + "&action=" + encodeURIComponent(logState.action)).then(function (d) {
        var rows = d.items.map(function (r) {
          return '<tr><td class="adm-muted">' + esc(when(r.at)) + "</td><td><strong>" + esc(r.action) + "</strong>" + (r.target ? "<br>" + esc(r.target) : "") + "</td>" +
            '<td data-label="By">' + esc(r.user_email || "—") + '</td><td data-label="IP" class="adm-muted">' + esc(r.ip || "") + '</td><td class="adm-muted" style="max-width:320px;word-break:break-word">' + esc(r.detail || "") + "</td></tr>";
        }).join("");
        var tbody = $("[data-log]", view);
        if (append) tbody.insertAdjacentHTML("beforeend", rows); else tbody.innerHTML = rows || '<tr><td colspan="5" class="adm-empty">Nothing logged yet.</td></tr>';
        var more = $("[data-more]", view);
        more.hidden = d.items.length < 100;
        more.onclick = function () { load(d.items[d.items.length - 1].id, true); };
      });
    };
    view.innerHTML = '<div class="adm-toolbar"><form class="adm-range" data-logf><label>Type <select class="adm-input" name="action"><option value="">All</option><option value="login">Sign-ins</option><option value="password">Passwords</option><option value="user">Users</option><option value="message">Messages</option><option value="sessions">Sessions</option></select></label>' +
      '<label>Search <input name="q" placeholder="email, target or detail" value="' + esc(logState.q) + '"></label><button class="adm-btn adm-btn--sm" type="submit">Filter</button></form></div>' +
      '<div class="adm-card"><table class="adm-table adm-table--cards"><thead><tr><th>When</th><th>Event</th><th>By</th><th>IP</th><th>Detail</th></tr></thead><tbody data-log></tbody></table>' +
      '<p style="margin-top:14px"><button class="adm-btn adm-btn--sm" data-more hidden>Load older</button></p></div>';
    $('[name="action"]', view).value = logState.action;
    $("[data-logf]", view).addEventListener("submit", function (e) { e.preventDefault(); logState = { q: e.target.q.value, action: e.target.action.value }; load(); });
    load().catch(fail(view));
  };

  function soon(view, r) {
    var phase = SOON[r];
    var interim = r === "inquiries" || r === "reviews" || r === "freelancing" || r === "services"
      ? '<p>Until then, manage this at <a href="/freelancing/admin/">the freelancing dashboard</a> (sign-in link by email).</p>' : "";
    view.innerHTML = '<div class="adm-card"><h2>' + esc(TITLES[r]) + ' — coming in phase ' + phase + '</h2><p class="adm-card__sub">This part of the admin panel is being built.</p>' +
      '<div class="adm-grid" style="gap:10px"><p>' + (phase === 2
        ? "Phase 2 connects every section of the public site to this panel: you edit here, press Publish, and the site rebuilds with your changes. Draft changes stay private until you publish."
        : "Phase 3 brings the freelancing page — services, freelance projects, project inquiries and reviews — into this panel, so there is one admin for everything.") + "</p>" + interim + "</div></div>";
  }
  function fail(view) {
    return function (e) { if (e && e.status !== 401 && e.code !== "password_change_required") view.innerHTML = '<p class="adm-alert">' + esc((e && e.message) || "Something went wrong.") + "</p>"; };
  }

  /* Shared with admin-content.js (content modules, media library, publishing). */
  window.AdminApp = {
    api: api, esc: esc, toast: toast, confirmBox: confirmBox, mount: mount, busy: busy, when: when, fmt: fmt,
    views: VIEWS, me: function () { return me; }, go: function () { go(); }, poll: poll
  };

  /* ---------------------------------------------------------------- start */
  function start() {
    gate.hidden = true; app.hidden = false;
    if (location.pathname !== "/admin/") history.replaceState(null, "", "/admin/" + location.hash);
    $("[data-me-email]").textContent = me.email + " · " + me.role;
    renderNav(); go(); refreshPill();
    clearInterval(pillTimer); pillTimer = setInterval(function () { if (document.visibilityState === "visible" && me) refreshPill(); }, 30000);
  }
  if (resetToken) { showGate("reset"); }
  else {
    api("me").then(function (d) {
      me = d.user;
      if (me.must_change_password) showGate("change"); else start();
    }).catch(function () { if (!me) showGate("login"); });
  }
})();
