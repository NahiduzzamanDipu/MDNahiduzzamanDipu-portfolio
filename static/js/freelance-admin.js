/* Freelancing dashboard (/freelancing/admin/). Talks to /api/freelance/admin/* (Cloudflare Pages Functions). */
(function () {
  "use strict";
  var API = "/api/freelance/admin/";
  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };
  var esc = function (s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; });
  };
  var cfg = {};
  try { cfg = JSON.parse($("#fla-config").textContent); } catch (e) { cfg = { statuses: {}, groups: [], options: {} }; }
  var opts = cfg.options || {};
  var statusEl = $("[data-fla-status]");
  var say = function (text) { statusEl.textContent = text || ""; };
  var when = function (iso) {
    try { return new Date(iso).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" }); } catch (e) { return iso; }
  };
  var pill = function (value, label) { return '<span class="fla__pill fla__pill--' + esc(value) + '">' + esc(label || value) + "</span>"; };

  function api(path, options) {
    options = options || {};
    var init = { method: options.method || "GET", credentials: "same-origin", headers: { Accept: "application/json" } };
    if (options.json !== undefined) { init.headers["Content-Type"] = "application/json"; init.body = JSON.stringify(options.json); }
    if (options.form) init.body = options.form;
    return fetch(API + path, init).then(function (r) {
      return r.json().catch(function () { return { ok: false, message: "Unexpected response (" + r.status + ")." }; })
        .then(function (data) { data.status = r.status; return data; });
    }).then(function (data) {
      if (data.status === 401) { showLogin(); throw new Error("signed out"); }
      return data;
    });
  }

  /* ---------------------------------------------------------- sign in / out */
  var loginBox = $("[data-fla-login]"), app = $("[data-fla-app]"), who = $("[data-fla-who]");
  function showLogin() { loginBox.hidden = false; app.hidden = true; who.hidden = true; }
  function showApp(email) {
    loginBox.hidden = true; app.hidden = false; who.hidden = false;
    $("[data-fla-email]").textContent = email;
    load("inquiries"); load("reviews");
  }
  $("[data-fla-login-form]").addEventListener("submit", function (ev) {
    ev.preventDefault();
    var btn = $("button", ev.target); btn.disabled = true;
    fetch(API + "login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: ev.target.email.value }) })
      .then(function (r) { return r.json(); })
      .then(function (d) { say(d.message); })
      .catch(function () { say("Couldn't reach the server."); })
      .finally(function () { btn.disabled = false; });
  });
  $("[data-fla-logout]").addEventListener("click", function () {
    api("logout", { method: "POST" }).then(function () { say("Signed out."); showLogin(); }).catch(function () {});
  });
  if (new URLSearchParams(location.search).get("signin") === "expired") say("That sign-in link has expired or was already used. Request a new one.");
  fetch(API + "session", { credentials: "same-origin" }).then(function (r) { return r.json().then(function (d) { return [r.status, d]; }); })
    .then(function (res) { if (res[0] === 200 && res[1].ok) showApp(res[1].email); else showLogin(); })
    .catch(function () { showLogin(); say("Couldn't reach the server."); });

  /* ---------------------------------------------------------- tabs */
  var tabs = $$("[data-tab]");
  function select(name) {
    tabs.forEach(function (t) {
      var on = t.getAttribute("data-tab") === name;
      t.setAttribute("aria-selected", String(on)); t.tabIndex = on ? 0 : -1;
      $('[data-panel="' + t.getAttribute("data-tab") + '"]').hidden = !on;
    });
    if ((name === "projects" || name === "services") && !catalog) loadCatalog();
    if (history.replaceState) history.replaceState(null, "", "#" + name);
  }
  tabs.forEach(function (t, i) {
    t.addEventListener("click", function () { select(t.getAttribute("data-tab")); });
    t.addEventListener("keydown", function (ev) {
      var d = ev.key === "ArrowRight" ? 1 : ev.key === "ArrowLeft" ? -1 : 0;
      if (!d) return;
      var next = tabs[(i + d + tabs.length) % tabs.length]; next.focus(); select(next.getAttribute("data-tab"));
    });
  });
  var start = location.hash.replace("#", "");
  if (["inquiries", "reviews", "projects", "services"].indexOf(start) >= 0) select(start);

  /* ---------------------------------------------------------- inquiries + reviews */
  var data = { inquiries: [], reviews: [] };
  var filters = { inquiries: "all", reviews: "all" };
  function load(kind) {
    return api(kind).then(function (d) { data[kind] = d.items || []; render(kind); }).catch(function () {});
  }
  function counter(kind) {
    var n = data[kind].filter(function (x) { return kind === "inquiries" ? x.status === "new" : x.status === "pending"; }).length;
    var c = $('[data-count="' + kind + '"]'); c.hidden = !n; c.textContent = n;
  }
  function bar(kind, choices) {
    return '<div class="fla__bar"><label>Show <select data-filter="' + kind + '">' +
      choices.map(function (c) { return '<option value="' + c[0] + '"' + (filters[kind] === c[0] ? " selected" : "") + ">" + c[1] + "</option>"; }).join("") +
      '</select></label><button class="btn btn--sm" type="button" data-reload="' + kind + '">Refresh</button></div>';
  }
  function render(kind) {
    counter(kind);
    var panel = $('[data-panel="' + kind + '"]');
    var items = data[kind].filter(function (x) { return filters[kind] === "all" || x.status === filters[kind]; });
    var html = kind === "inquiries"
      ? bar(kind, [["all", "All"], ["new", "New"], ["contacted", "Contacted"], ["converted", "Converted"], ["closed", "Closed"]])
      : bar(kind, [["all", "All"], ["pending", "Waiting for approval"], ["unverified", "Email not confirmed"], ["approved", "Published"], ["hidden", "Hidden"], ["rejected", "Rejected"], ["spam", "Spam"]]);
    html += items.length ? '<div class="fla__list">' + items.map(kind === "inquiries" ? inquiryCard : reviewCard).join("") + "</div>"
      : '<p class="fla__empty">Nothing here yet.</p>';
    panel.innerHTML = html;
  }
  function inquiryCard(q) {
    var label = function (map, k) { return (opts[map] || {})[k] || k; };
    return '<article class="fla__item" data-id="' + esc(q.id) + '" data-kind="inquiries">' +
      "<h3>" + esc(q.name) + (q.company ? " · " + esc(q.company) : "") + "</h3>" +
      '<p class="fla__meta">' + pill(q.status) + "<span>" + esc(when(q.created)) + "</span><span>" + (q.emailed ? "Emailed to you" : "Email failed — saved here only") + "</span></p>" +
      '<dl class="fla__kv">' +
      '<dt>Email</dt><dd><a href="mailto:' + esc(q.email) + '">' + esc(q.email) + "</a></dd>" +
      "<dt>Project type</dt><dd>" + esc(label("project_types", q.project_type)) + "</dd>" +
      "<dt>Budget</dt><dd>" + esc(label("budgets", q.budget)) + "</dd>" +
      "<dt>Timeline</dt><dd>" + esc(label("timelines", q.timeline)) + "</dd>" +
      "<dt>Description</dt><dd>" + esc(q.description) + "</dd>" +
      (q.features ? "<dt>Features</dt><dd>" + esc(q.features) + "</dd>" : "") +
      (q.additional ? "<dt>Additional</dt><dd>" + esc(q.additional) + "</dd>" : "") +
      (q.meta && q.meta.Country ? "<dt>Country</dt><dd>" + esc(q.meta.Country) + "</dd>" : "") +
      "</dl>" +
      '<label style="margin-top:14px">Private note <textarea data-note rows="2">' + esc(q.note || "") + "</textarea></label>" +
      '<div class="fla__actions">' +
      '<label>Status <select data-inquiry-status>' + ["new", "contacted", "converted", "closed"].map(function (s) {
        return '<option value="' + s + '"' + (q.status === s ? " selected" : "") + ">" + s.charAt(0).toUpperCase() + s.slice(1) + "</option>";
      }).join("") + "</select></label>" +
      '<button class="btn btn--sm" type="button" data-act="save-note">Save note</button>' +
      '<a class="btn btn--sm btn--solid" href="mailto:' + esc(q.email) + "?subject=" + encodeURIComponent("Re: your project inquiry") + '">Reply by email</a>' +
      '<button class="btn btn--sm" type="button" data-act="delete">Delete</button></div></article>';
  }
  function reviewCard(r) {
    var stars = "★★★★★".slice(0, r.rating) + "☆☆☆☆☆".slice(0, 5 - r.rating);
    var b = function (act, text, solid, disabled) {
      return '<button class="btn btn--sm' + (solid ? " btn--solid" : "") + '" type="button" data-act="' + act + '"' + (disabled ? " disabled title=\"" + esc(disabled) + "\"" : "") + ">" + text + "</button>";
    };
    return '<article class="fla__item" data-id="' + esc(r.id) + '" data-kind="reviews">' +
      '<p class="fla__meta"><span aria-label="' + r.rating + ' out of 5">' + stars + "</span>" + pill(r.status) +
      pill(r.email_verified ? "yes" : "no", r.email_verified ? "Email confirmed" : "Email not confirmed") +
      (r.verified_client ? pill("approved", "Verified client") : "") + (r.featured ? pill("approved", "Featured") : "") + "</p>" +
      "<h3>" + esc(r.title) + "</h3>" +
      '<p class="fla__body">' + esc(r.body) + "</p>" +
      '<dl class="fla__kv"><dt>Name</dt><dd>' + esc(r.name) + "</dd>" +
      '<dt>Email</dt><dd><a href="mailto:' + esc(r.email) + '">' + esc(r.email) + "</a></dd>" +
      "<dt>Service</dt><dd>" + esc(r.service) + "</dd>" +
      (r.project_info ? "<dt>Project details</dt><dd>" + esc(r.project_info) + "</dd>" : "") +
      "<dt>Submitted</dt><dd>" + esc(when(r.created)) + "</dd>" +
      (!r.email_verified ? "<dt>Confirmation email</dt><dd>" + (r.verify_sent ? "Sent to the reviewer" : "Couldn't be sent automatically — use “Get confirmation link”") + "</dd>" : "") +
      "</dl><div data-link></div>" +
      '<div class="fla__actions">' +
      (r.status !== "approved" ? b("approve", "Approve & publish", true, r.email_verified ? "" : "Waiting for the reviewer to confirm their email") : b("hide", "Hide")) +
      (r.status !== "rejected" ? b("reject", "Reject") : "") +
      (r.status !== "spam" ? b("spam", "Mark as spam") : "") +
      (r.status === "approved" ? b(r.featured ? "unfeature" : "feature", r.featured ? "Unfeature" : "Feature") : "") +
      b(r.verified_client ? "not-verified-client" : "verified-client", r.verified_client ? "Remove “Verified client”" : "Confirm as verified client") +
      (!r.email_verified ? b("new-link", "Get confirmation link") : "") +
      b("delete", "Delete") + "</div></article>";
  }

  document.addEventListener("change", function (ev) {
    var f = ev.target.closest("[data-filter]");
    if (f) { filters[f.getAttribute("data-filter")] = f.value; render(f.getAttribute("data-filter")); return; }
    var s = ev.target.closest("[data-inquiry-status]");
    if (s) {
      var id = s.closest("[data-id]").getAttribute("data-id");
      api("inquiries/" + encodeURIComponent(id), { method: "POST", json: { status: s.value } }).then(function (d) {
        say(d.ok ? "Inquiry marked " + s.value + "." : d.message); if (d.ok) load("inquiries");
      }).catch(function () {});
    }
  });
  document.addEventListener("click", function (ev) {
    var reload = ev.target.closest("[data-reload]");
    if (reload) { load(reload.getAttribute("data-reload")); return; }
    var btn = ev.target.closest("[data-act]");
    if (!btn) return;
    var card = btn.closest("[data-id]"), id = card && card.getAttribute("data-id"), kind = card && card.getAttribute("data-kind");
    if (!card) return;
    var act = btn.getAttribute("data-act");
    if (act === "delete" && !window.confirm("Delete this permanently? It can't be undone.")) return;
    btn.disabled = true;
    var req;
    if (kind === "inquiries") {
      req = act === "delete" ? api("inquiries/" + encodeURIComponent(id), { method: "DELETE" })
        : api("inquiries/" + encodeURIComponent(id), { method: "POST", json: { note: $("[data-note]", card).value } });
    } else {
      req = api("reviews/" + encodeURIComponent(id), { method: "POST", json: { action: act } });
    }
    req.then(function (d) {
      btn.disabled = false;
      if (!d.ok) { say(d.message || "That didn't work."); return; }
      if (d.link) {
        var r = data.reviews.filter(function (x) { return x.id === id; })[0] || {};
        $("[data-link]", card).innerHTML = '<p class="fla__link">' + esc(d.link) + "</p>" +
          '<p class="fla__actions"><a class="btn btn--sm btn--solid" href="mailto:' + esc(r.email) + "?subject=" + encodeURIComponent("Please confirm your review") +
          "&body=" + encodeURIComponent("Hi " + (r.name || "") + ",\n\nThank you for your review. Please confirm it's yours by opening this link (valid 7 days):\n" + d.link + "\n\nThanks,\nDipu") +
          '">Send it from your email</a></p>';
        say("New confirmation link created. Send it to the reviewer — the previous one no longer works.");
        return;
      }
      say(act === "save-note" ? "Note saved." : "Done.");
      load(kind);
    }).catch(function () { btn.disabled = false; });
  });

  /* ---------------------------------------------------------- catalog editor */
  var catalog = null, source = "";
  function loadCatalog() {
    return api("catalog").then(function (d) { catalog = d.catalog; source = d.source; renderEditor("projects"); renderEditor("services"); }).catch(function () {});
  }
  var arr = function (v) { return (v || []).join("\n"); };
  function input(name, labelText, value, wide, type) {
    return '<label class="' + (wide ? "fla__wide" : "") + '">' + labelText + ' <input data-k="' + name + '" type="' + (type || "text") + '" value="' + esc(value) + '"></label>';
  }
  function area(name, labelText, value, hint) {
    return '<label class="fla__wide">' + labelText + (hint ? " <small>(" + hint + ")</small>" : "") + ' <textarea data-k="' + name + '" rows="3">' + esc(value) + "</textarea></label>";
  }
  function selectBox(name, labelText, value, choices) {
    return "<label>" + labelText + ' <select data-k="' + name + '">' + choices.map(function (c) {
      return '<option value="' + esc(c[0]) + '"' + (c[0] === value ? " selected" : "") + ">" + esc(c[1]) + "</option>";
    }).join("") + "</select></label>";
  }
  function check(name, labelText, on) {
    return '<label class="fla__check"><input type="checkbox" data-k="' + name + '"' + (on ? " checked" : "") + "> " + labelText + "</label>";
  }
  function projectFields(p, i) {
    var statuses = Object.keys(cfg.statuses || {}).map(function (k) { return [k, cfg.statuses[k]]; });
    var groups = (cfg.groups || []).map(function (g) { return [g.id, g.label]; });
    return '<fieldset data-item="' + i + '"><legend>' + esc(p.name || "New project") + "</legend>" +
      input("name", "Project name", p.name) + input("slug", "Address slug", p.slug) +
      selectBox("group", "Category", p.group, groups) + selectBox("status", "Status", p.status, statuses) +
      input("kind", "Where it came from", p.kind) + input("client", "Client (only if confirmed & permitted)", p.client) +
      input("year", "Year", p.year) + input("timeline", "Timeline", p.timeline) +
      input("progress", "Progress (only real data)", p.progress) + input("expected", "Expected completion (only if confirmed)", p.expected) +
      input("brief", "Card description (one or two sentences, up to 170 characters)", p.brief || "", true) +
      area("overview", "Overview", p.overview) +
      area("objectives", "Objectives", arr(p.objectives), "one per line") + area("problems", "Problems solved", arr(p.problems), "one per line") +
      area("features", "Features developed / already built", arr(p.features), "one per line") +
      area("building", "In development now", arr(p.building), "one per line") +
      input("stack", "Technologies", (p.stack || []).join(", "), true) +
      input("live", "Live URL", p.live, false, "url") + input("live_label", "Live link text", p.live_label) +
      input("github", "GitHub URL (public repos only)", p.github, false, "url") + input("case_study", "Case study path", p.case_study) +
      '<div class="fla__wide"><p class="fl-label">Screenshots (first one is the cover)</p><div class="fla__thumbs">' +
      (p.images || []).map(function (im, j) {
        return '<figure><img src="' + esc(im.src) + '" alt=""><input data-img-alt="' + j + '" value="' + esc(im.alt) + '" aria-label="Alt text">' +
          '<button class="btn btn--sm" type="button" data-img-remove="' + j + '">Remove</button></figure>';
      }).join("") +
      '</div><label style="margin-top:10px">Upload a screenshot (PNG, JPEG or WebP, under 2.5 MB) <input type="file" accept="image/png,image/jpeg,image/webp" data-upload></label></div>' +
      '<div class="fla__row">' + check("visible", "Show on the page", p.visible !== false) + check("featured", "Featured", p.featured) +
      '<button class="btn btn--sm" type="button" data-move="-1">Move up</button><button class="btn btn--sm" type="button" data-move="1">Move down</button>' +
      '<button class="btn btn--sm" type="button" data-remove>Delete project</button></div></fieldset>';
  }
  function serviceFields(s, i) {
    return '<fieldset data-item="' + i + '"><legend>' + esc(s.title || "New service") + "</legend>" +
      input("title", "Title", s.title) + input("slug", "Slug (matches the inquiry project type)", s.slug) +
      area("summary", "Card description (keep it to two lines)", s.summary) +
      area("offers", "What I build", arr(s.offers), "one per line") + area("delivers", "What you receive", arr(s.delivers), "one per line") +
      input("tech", "Technologies", (s.tech || []).join(", "), true) + input("cta", "Button text", s.cta) +
      '<div class="fla__row">' + check("visible", "Show on the page", s.visible !== false) +
      '<button class="btn btn--sm" type="button" data-move="-1">Move up</button><button class="btn btn--sm" type="button" data-move="1">Move down</button>' +
      '<button class="btn btn--sm" type="button" data-remove>Delete service</button></div></fieldset>';
  }
  function renderEditor(kind) {
    var panel = $('[data-panel="' + kind + '"]');
    var list = catalog[kind] || [];
    panel.innerHTML = '<p class="fla__meta" style="margin-bottom:16px">' + (source === "admin" ? "Showing your saved version." : "Showing the defaults from the site's code. Saving creates your own version.") + "</p>" +
      '<div class="fla__editor" data-editor="' + kind + '">' + list.map(kind === "projects" ? projectFields : serviceFields).join("") + "</div>" +
      '<div class="fla__save"><button class="btn btn--solid" type="button" data-save>Save ' + kind + '</button>' +
      '<button class="btn" type="button" data-add>Add ' + (kind === "projects" ? "a project" : "a service") + "</button>" +
      (source === "admin" ? '<button class="btn btn--ghost" type="button" data-reset>Reset everything to the defaults</button>' : "") + "</div>";
  }
  function readEditor(kind) {
    var lines = function (v) { return v.split("\n").map(function (s) { return s.trim(); }).filter(Boolean); };
    return $$("[data-item]", $('[data-editor="' + kind + '"]')).map(function (fs) {
      var i = +fs.getAttribute("data-item"), base = JSON.parse(JSON.stringify(catalog[kind][i] || {}));
      $$("[data-k]", fs).forEach(function (el) {
        var k = el.getAttribute("data-k");
        if (el.type === "checkbox") base[k] = el.checked;
        else if (["objectives", "problems", "features", "building", "offers", "delivers"].indexOf(k) >= 0) base[k] = lines(el.value);
        else if (k === "stack" || k === "tech") base[k] = el.value.split(",").map(function (s) { return s.trim(); }).filter(Boolean);
        else base[k] = el.value.trim();
      });
      (base.images || []).forEach(function (im, j) { var a = $('[data-img-alt="' + j + '"]', fs); if (a) im.alt = a.value.trim(); });
      return base;
    });
  }
  function sync(kind) { catalog[kind] = readEditor(kind); }
  ["projects", "services"].forEach(function (kind) {
    var panel = $('[data-panel="' + kind + '"]');
    panel.addEventListener("click", function (ev) {
      var t = ev.target;
      var fs = t.closest("[data-item]"), i = fs ? +fs.getAttribute("data-item") : -1;
      if (t.closest("[data-save]")) {
        sync(kind);
        var body = { projects: catalog.projects, services: catalog.services };
        t.disabled = true;
        api("catalog", { method: "PUT", json: body }).then(function (d) {
          t.disabled = false;
          if (!d.ok) { say(d.message); return; }
          catalog = d.catalog; source = d.source; renderEditor("projects"); renderEditor("services");
          say("Saved. The freelancing page now shows this version.");
        }).catch(function () { t.disabled = false; });
        return;
      }
      if (t.closest("[data-reset]")) {
        if (!window.confirm("Discard your saved version and go back to the defaults from the site's code?")) return;
        api("catalog/reset", { method: "POST" }).then(function (d) {
          catalog = d.catalog; source = d.source; renderEditor("projects"); renderEditor("services"); say("Back to the defaults.");
        }).catch(function () {});
        return;
      }
      if (t.closest("[data-add]")) {
        sync(kind);
        catalog[kind].push(kind === "projects"
          ? { name: "", group: "completed", status: "completed", visible: false, images: [], stack: [] }
          : { title: "", visible: false, offers: [], delivers: [], tech: [] });
        renderEditor(kind);
        var last = $$("[data-item]", panel).pop(); if (last) { last.scrollIntoView({ block: "center" }); $("input", last).focus(); }
        say("Added. It stays hidden until you tick “Show on the page” and save.");
        return;
      }
      if (i < 0) return;
      if (t.closest("[data-remove]")) {
        if (!window.confirm("Delete this from the list? (It's only gone once you save.)")) return;
        sync(kind); catalog[kind].splice(i, 1); renderEditor(kind); return;
      }
      var mv = t.closest("[data-move]");
      if (mv) {
        sync(kind);
        var j = i + +mv.getAttribute("data-move");
        if (j < 0 || j >= catalog[kind].length) return;
        var tmp = catalog[kind][i]; catalog[kind][i] = catalog[kind][j]; catalog[kind][j] = tmp;
        renderEditor(kind); return;
      }
      var rm = t.closest("[data-img-remove]");
      if (rm) { sync(kind); catalog[kind][i].images.splice(+rm.getAttribute("data-img-remove"), 1); renderEditor(kind); }
    });
    panel.addEventListener("change", function (ev) {
      var up = ev.target.closest("[data-upload]");
      if (!up || !up.files[0]) return;
      var fs = up.closest("[data-item]"), i = +fs.getAttribute("data-item"), file = up.files[0];
      var form = new FormData(); form.append("file", file);
      say("Uploading…");
      api("media", { method: "POST", form: form }).then(function (d) {
        if (!d.ok) { say(d.message); return; }
        var img = new Image();
        img.onload = img.onerror = function () {
          sync(kind);
          var p = catalog[kind][i]; p.images = p.images || [];
          p.images.push({ src: d.src, alt: (p.name || "Project") + " screenshot", w: img.naturalWidth || 0, h: img.naturalHeight || 0 });
          renderEditor(kind); say("Uploaded. Add alt text, then save.");
        };
        img.src = d.src;
      }).catch(function () {});
    });
  });
})();
