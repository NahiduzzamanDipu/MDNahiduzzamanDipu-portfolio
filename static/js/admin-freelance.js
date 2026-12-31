/* Admin phase 3: Freelancing projects, Services, Project Inquiries and Reviews.
   Data lives in the FREELANCE KV namespace; changes show on /freelancing/ immediately (no publish). */
(function () {
  "use strict";
  var A = window.AdminApp;
  if (!A) return;
  var api = A.api, esc = A.esc, toast = A.toast;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var OPTS = null;
  var options = function () { return OPTS ? Promise.resolve(OPTS) : api("freelance/options").then(function (d) { OPTS = d; return d; }); };
  var lines = function (v) { return String(v || "").split("\n").map(function (s) { return s.trim(); }).filter(Boolean); };
  var label = function (map, k) { return (OPTS && OPTS[map] && OPTS[map][k]) || k || "—"; };
  var LIVE_NOTE = '<p class="adm-note">Changes here appear on <a href="/freelancing/" target="_blank" rel="noopener">the freelancing page</a> straight away — no publishing needed.</p>';

  /* ---------------------------------------------------------------- nav badges */
  function badges() {
    Promise.all([api("freelance/inquiries"), api("freelance/reviews")]).then(function (r) {
      var set = function (route, n) {
        var a = $('[data-route="' + route + '"]'); if (!a) return;
        var b = $(".adm-badge", a);
        if (!b) { b = document.createElement("span"); b.className = "adm-badge"; a.appendChild(b); }
        b.hidden = !n; b.textContent = n;
      };
      set("inquiries", (r[0].items || []).filter(function (x) { return x.status === "new"; }).length);
      set("reviews", (r[1].items || []).filter(function (x) { return x.status === "pending"; }).length);
    }).catch(function () {});
  }
  var wait = setInterval(function () { if (A.me() && $('[data-route="inquiries"]')) { clearInterval(wait); badges(); setInterval(function () { if (document.visibilityState === "visible") badges(); }, 60000); } }, 1000);

  /* ---------------------------------------------------------------- inquiries */
  var inqFilter = "";
  A.views.inquiries = function (view) {
    Promise.all([options(), api("freelance/inquiries")]).then(function (res) {
      var all = res[1].items || [];
      var count = function (s) { return all.filter(function (x) { return !s || x.status === s; }).length; };
      var items = all.filter(function (x) { return !inqFilter || x.status === inqFilter; });
      var root = A.mount(view,
        '<div class="adm-toolbar"><div class="adm-seg" role="group" aria-label="Filter inquiries">' +
        [["", "All"], ["new", "New"], ["contacted", "Contacted"], ["converted", "Converted"], ["closed", "Closed"]].map(function (f) {
          return '<button type="button" data-f="' + f[0] + '" aria-pressed="' + (inqFilter === f[0]) + '">' + f[1] + " (" + count(f[0]) + ")</button>";
        }).join("") + '</div><span class="adm-muted">From the “Start a project” form. Each one was also emailed to you.</span></div>' +
        (items.length ? '<div class="adm-grid">' + items.map(function (q) {
          return '<article class="adm-msg' + (q.status === "new" ? " is-unread" : "") + '" data-id="' + esc(q.id) + '">' +
            '<div class="adm-msg__head"><h3>' + esc(q.name) + (q.company ? ' <span class="adm-muted">· ' + esc(q.company) + "</span>" : "") + "</h3>" +
            '<span class="adm-pill adm-pill--' + (q.status === "new" ? "unread" : q.status === "converted" ? "ok" : q.status === "closed" ? "archived" : "read") + '">' + esc(q.status) + "</span></div>" +
            '<p class="adm-muted"><a href="mailto:' + esc(q.email) + '">' + esc(q.email) + "</a> · " + esc(A.when(q.created)) + (q.emailed ? "" : " · <strong>email delivery failed</strong>") + "</p>" +
            '<table class="adm-table adm-table--cards"><tbody>' +
            "<tr><td>Project type</td><td>" + esc(label("project_types", q.project_type)) + "</td></tr>" +
            "<tr><td>Budget</td><td>" + esc(label("budgets", q.budget)) + "</td></tr>" +
            "<tr><td>Timeline</td><td>" + esc(label("timelines", q.timeline)) + "</td></tr>" +
            (q.meta && q.meta.Country ? "<tr><td>Country</td><td>" + esc(q.meta.Country) + "</td></tr>" : "") +
            "</tbody></table>" +
            '<details open><summary>Project description</summary><p class="adm-msg__body">' + esc(q.description) + "</p>" +
            (q.features ? '<p class="adm-card__sub" style="margin:10px 0 0">Required features</p><p class="adm-msg__body">' + esc(q.features) + "</p>" : "") +
            (q.additional ? '<p class="adm-card__sub" style="margin:10px 0 0">Additional information</p><p class="adm-msg__body">' + esc(q.additional) + "</p>" : "") + "</details>" +
            '<label class="adm-f"><span>Private note</span><textarea data-note rows="2">' + esc(q.note || "") + "</textarea></label>" +
            '<div class="adm-actions"><label class="adm-f" style="min-width:160px"><span>Status</span><select data-status>' + ["new", "contacted", "converted", "closed"].map(function (s) {
              return '<option value="' + s + '"' + (q.status === s ? " selected" : "") + ">" + s.charAt(0).toUpperCase() + s.slice(1) + "</option>";
            }).join("") + "</select></label>" +
            '<button class="adm-btn adm-btn--sm" type="button" data-save>Save note</button>' +
            '<a class="adm-btn adm-btn--sm adm-btn--solid" href="mailto:' + esc(q.email) + "?subject=" + encodeURIComponent("Re: your project inquiry") + '">Reply by email</a>' +
            '<button class="adm-btn adm-btn--sm" type="button" data-del>Delete</button></div></article>';
        }).join("") + "</div>" : '<p class="adm-empty">No inquiries here.</p>'));
      $$("[data-f]", root).forEach(function (b) { b.addEventListener("click", function () { inqFilter = b.getAttribute("data-f"); A.views.inquiries(view); }); });
      root.addEventListener("change", function (e) {
        var sel = e.target.closest("[data-status]"); if (!sel) return;
        var id = sel.closest("[data-id]").getAttribute("data-id");
        api("freelance/inquiries/" + encodeURIComponent(id), { method: "POST", body: { status: sel.value } }).then(function (r) {
          if (!r.ok) { toast(r.message, true); return; } toast("Marked " + sel.value + "."); badges(); A.views.inquiries(view);
        });
      });
      root.addEventListener("click", function (e) {
        var card = e.target.closest("[data-id]"); if (!card) return;
        var id = card.getAttribute("data-id");
        if (e.target.closest("[data-save]")) {
          api("freelance/inquiries/" + encodeURIComponent(id), { method: "POST", body: { note: $("[data-note]", card).value } }).then(function (r) { toast(r.ok ? "Note saved." : r.message, !r.ok); });
        }
        if (e.target.closest("[data-del]")) {
          A.confirmBox("Delete this inquiry?", "It's removed from the panel permanently. The email copy in your inbox stays.", "Delete").then(function (ok) {
            if (ok) api("freelance/inquiries/" + encodeURIComponent(id), { method: "DELETE" }).then(function (r) { toast(r.ok ? "Deleted." : r.message, !r.ok); badges(); A.views.inquiries(view); });
          });
        }
      });
    }).catch(function (e) { view.innerHTML = '<p class="adm-alert">' + esc((e && e.message) || "Couldn't load inquiries.") + "</p>"; });
  };

  /* ---------------------------------------------------------------- reviews */
  var revFilter = "";
  function stars(n) { return "★★★★★".slice(0, n) + '<span style="color:var(--line-strong)">' + "★★★★★".slice(0, 5 - n) + "</span>"; }
  A.views.reviews = function (view) {
    api("freelance/reviews").then(function (d) {
      var all = d.items || [];
      var pub = all.filter(function (r) { return r.status === "approved" && r.email_verified; });
      var dist = [5, 4, 3, 2, 1].map(function (n) { return { label: n + " stars", n: pub.filter(function (r) { return r.rating === n; }).length }; });
      var avg = pub.length ? (pub.reduce(function (s, r) { return s + r.rating; }, 0) / pub.length).toFixed(1) : "—";
      var items = all.filter(function (r) { return !revFilter || r.status === revFilter; });
      var count = function (s) { return all.filter(function (r) { return !s || r.status === s; }).length; };
      var root = A.mount(view, LIVE_NOTE +
        '<div class="adm-grid adm-grid--2"><div class="adm-card"><h2>Public rating</h2><p class="adm-card__sub">From published reviews only.</p>' +
        '<p class="adm-stat__value">' + avg + ' <span class="adm-muted" style="font:500 15px var(--sans)">from ' + pub.length + " review" + (pub.length === 1 ? "" : "s") + "</span></p>" +
        '<ul class="adm-bars" style="margin-top:14px">' + dist.map(function (x) {
          var pct = pub.length ? Math.round(x.n / pub.length * 100) : 0;
          return "<li><span>" + x.label + "</span><strong>" + x.n + '</strong><span class="adm-bar"><span style="width:' + pct + '%"></span></span></li>';
        }).join("") + "</ul></div>" +
        '<div class="adm-card"><h2>How moderation works</h2><ol class="adm-steps"><li>The reviewer confirms their email address from a link.</li><li>You approve it here — only then is it public.</li><li>“Verified client” appears only when you confirm you worked together.</li></ol>' +
        '<p class="adm-muted" style="margin-top:10px">Until a sending domain is verified in Resend, confirmation emails reach only your own address. For anyone else, use “Get confirmation link” and send it from Gmail.</p></div></div>' +
        '<div class="adm-toolbar"><div class="adm-seg" role="group" aria-label="Filter reviews">' +
        [["", "All"], ["pending", "To approve"], ["unverified", "Email not confirmed"], ["approved", "Published"], ["hidden", "Hidden"], ["rejected", "Rejected"], ["spam", "Spam"]].map(function (f) {
          return '<button type="button" data-f="' + f[0] + '" aria-pressed="' + (revFilter === f[0]) + '">' + f[1] + " (" + count(f[0]) + ")</button>";
        }).join("") + "</div></div>" +
        (items.length ? '<div class="adm-grid">' + items.map(function (r) {
          var b = function (act, text, solid, off) { return '<button class="adm-btn adm-btn--sm' + (solid ? " adm-btn--solid" : "") + '" type="button" data-act="' + act + '"' + (off ? ' disabled title="' + esc(off) + '"' : "") + ">" + text + "</button>"; };
          return '<article class="adm-msg' + (r.status === "pending" ? " is-unread" : "") + '" data-id="' + esc(r.id) + '"><div class="adm-msg__head"><h3>' + esc(r.title) + '</h3><span aria-label="' + r.rating + ' out of 5">' + stars(r.rating) + "</span></div>" +
            '<p class="adm-muted"><span class="adm-pill adm-pill--' + (r.status === "approved" ? "ok" : r.status === "pending" ? "unread" : r.status === "spam" || r.status === "rejected" ? "spam" : "read") + '">' + esc(r.status) + "</span> " +
            (r.email_verified ? '<span class="adm-pill adm-pill--ok">email confirmed</span> ' : '<span class="adm-pill adm-pill--archived">email not confirmed</span> ') +
            (r.verified_client ? '<span class="adm-pill adm-pill--ok">verified client</span> ' : "") + (r.featured ? '<span class="adm-pill adm-pill--ok">featured</span> ' : "") + "</p>" +
            '<p class="adm-msg__body">' + esc(r.body) + "</p>" +
            '<p class="adm-muted"><strong>' + esc(r.name) + '</strong> · <a href="mailto:' + esc(r.email) + '">' + esc(r.email) + "</a> · " + esc(r.service) + " · " + esc(A.when(r.created)) +
            (r.project_info ? "<br>" + esc(r.project_info) : "") + "</p><div data-link></div>" +
            '<div class="adm-actions">' +
            (r.status !== "approved" ? b("approve", "Approve & publish", true, r.email_verified ? "" : "Waiting for the reviewer to confirm their email") : b("hide", "Hide")) +
            (r.status !== "rejected" ? b("reject", "Reject") : "") + (r.status !== "spam" ? b("spam", "Spam") : "") +
            (r.status === "approved" ? b(r.featured ? "unfeature" : "feature", r.featured ? "Unfeature" : "Feature") : "") +
            b(r.verified_client ? "not-verified-client" : "verified-client", r.verified_client ? "Remove “Verified client”" : "Mark verified client") +
            (!r.email_verified ? b("new-link", "Get confirmation link") : "") + b("delete", "Delete") + "</div></article>";
        }).join("") + "</div>" : '<p class="adm-empty">No reviews here.</p>'));
      $$("[data-f]", root).forEach(function (bt) { bt.addEventListener("click", function () { revFilter = bt.getAttribute("data-f"); A.views.reviews(view); }); });
      root.addEventListener("click", function (e) {
        var btn = e.target.closest("[data-act]"); if (!btn) return;
        var card = btn.closest("[data-id]"), id = card.getAttribute("data-id"), act = btn.getAttribute("data-act");
        var r = all.filter(function (x) { return x.id === id; })[0] || {};
        var run = function () {
          A.busy(btn, true);
          api("freelance/reviews/" + encodeURIComponent(id), { method: "POST", body: { action: act } }).then(function (res) {
            A.busy(btn, false);
            if (!res.ok) { toast(res.message, true); return; }
            if (res.link) {
              $("[data-link]", card).innerHTML = '<p class="adm-secret" style="font-size:13px">' + esc(res.link) + '</p><p class="adm-actions"><a class="adm-btn adm-btn--sm adm-btn--solid" href="mailto:' + esc(r.email) +
                "?subject=" + encodeURIComponent("Please confirm your review") + "&body=" + encodeURIComponent("Hi " + (r.name || "") + ",\n\nThank you for your review. Please confirm it's yours by opening this link (valid 7 days):\n" + res.link + "\n\nThanks,\nDipu") + '">Send it from your email</a></p>';
              toast("New confirmation link created; the previous one stopped working.");
              return;
            }
            toast(res.deleted ? "Deleted." : "Done."); badges(); A.views.reviews(view);
          }).catch(function () { A.busy(btn, false); });
        };
        if (act === "delete" || act === "spam") {
          A.confirmBox(act === "delete" ? "Delete this review?" : "Mark as spam?", act === "delete" ? "It's removed permanently. The reviewer could then submit again." : "It's hidden for good and the email address can't review again.", act === "delete" ? "Delete" : "Mark spam")
            .then(function (ok) { if (ok) run(); });
        } else run();
      });
    }).catch(function (e) { view.innerHTML = '<p class="adm-alert">' + esc((e && e.message) || "Couldn't load reviews.") + "</p>"; });
  };

  /* ---------------------------------------------------------------- catalog editors (projects + services) */
  var catalog = null, source = "";
  function f(name, text, value, o) {
    o = o || {};
    var id = "fl-" + name + "-" + Math.random().toString(36).slice(2, 7);
    var input = o.area ? '<textarea id="' + id + '" data-k="' + name + '" rows="' + (o.rows || 3) + '">' + esc(value || "") + "</textarea>"
      : o.choices ? '<select id="' + id + '" data-k="' + name + '">' + o.choices.map(function (c) { return '<option value="' + esc(c[0]) + '"' + (c[0] === value ? " selected" : "") + ">" + esc(c[1]) + "</option>"; }).join("") + "</select>"
      : '<input id="' + id + '" data-k="' + name + '" type="' + (o.type || "text") + '" value="' + esc(value || "") + '"' + (o.max ? ' maxlength="' + o.max + '"' : "") + ">";
    return '<label class="adm-f' + (o.wide || o.area ? " is-wide" : "") + '" for="' + id + '"><span>' + esc(text) + "</span>" + input + (o.help ? "<small>" + esc(o.help) + "</small>" : "") + "</label>";
  }
  var check = function (name, text, on) { return '<label class="adm-f adm-check"><input type="checkbox" data-k="' + name + '"' + (on ? " checked" : "") + "> " + esc(text) + "</label>"; };
  var arr = function (v) { return (v || []).join("\n"); };
  function projectForm(p) {
    var statuses = Object.keys(OPTS.statuses).map(function (k) { return [k, OPTS.statuses[k]]; });
    var groups = OPTS.groups.map(function (g) { return [g.id, g.label]; });
    return '<div class="adm-fields">' +
      f("name", "Project name", p.name) + f("slug", "Address slug", p.slug) +
      f("group", "Category", p.group, { choices: groups }) + f("status", "Status", p.status, { choices: statuses }) +
      f("kind", "Where it came from", p.kind, { help: "e.g. Internship project, Academic thesis, Personal product" }) +
      f("client", "Client", p.client, { help: "Only if the client confirmed and agreed to be named." }) +
      f("year", "Year", p.year) + f("timeline", "Timeline", p.timeline) +
      f("progress", "Progress", p.progress, { help: "Only real, measurable progress — no invented percentages." }) +
      f("expected", "Expected completion", p.expected, { help: "Only if confirmed." }) +
      f("brief", "Card description", p.brief, { wide: true, max: 170, help: "One or two sentences, up to 170 characters." }) +
      f("overview", "Overview", p.overview, { area: true, rows: 4 }) +
      f("objectives", "Objectives (one per line)", arr(p.objectives), { area: true }) +
      f("problems", "Problems solved (one per line)", arr(p.problems), { area: true }) +
      f("features", "Features developed / already built (one per line)", arr(p.features), { area: true }) +
      f("building", "In development now (one per line)", arr(p.building), { area: true }) +
      f("stack", "Technologies (comma-separated)", (p.stack || []).join(", "), { wide: true }) +
      f("live", "Live URL", p.live, { type: "url" }) + f("live_label", "Live link text", p.live_label) +
      f("github", "GitHub URL", p.github, { type: "url", help: "Public repositories only." }) + f("case_study", "Case study path", p.case_study, { help: "e.g. /work/turfbari/" }) +
      '<div class="adm-f is-wide"><span>Screenshots — the first is the card image</span><div class="adm-media-grid" style="grid-template-columns:repeat(auto-fill,minmax(150px,1fr))">' +
      (p.images || []).map(function (im, j) {
        return '<figure class="adm-media"><img src="' + esc(im.src) + '" alt=""><input data-alt="' + j + '" value="' + esc(im.alt) + '" aria-label="Alt text" class="adm-input" style="min-height:36px">' +
          '<div class="adm-actions">' + (j ? '<button class="adm-btn adm-btn--sm" type="button" data-cover="' + j + '">Make cover</button>' : "") + '<button class="adm-btn adm-btn--sm" type="button" data-img-del="' + j + '">Remove</button></div></figure>';
      }).join("") + '</div><input type="file" accept="image/png,image/jpeg,image/webp" data-upload style="margin-top:8px"><small>PNG, JPEG or WebP. Large images are converted to WebP in your browser first.</small></div>' +
      check("visible", "Show on the page", p.visible !== false) + check("featured", "Featured", p.featured) + "</div>";
  }
  function serviceForm(s) {
    return '<div class="adm-fields">' + f("title", "Title", s.title) + f("slug", "Slug", s.slug, { help: "Matches the inquiry project type (website, django, business-software, ml, integration, maintenance)." }) +
      f("summary", "Card description", s.summary, { area: true, help: "Keep it to about two lines." }) +
      f("offers", "What I build (one per line)", arr(s.offers), { area: true }) + f("delivers", "What you receive (one per line)", arr(s.delivers), { area: true }) +
      f("tech", "Technologies (comma-separated)", (s.tech || []).join(", "), { wide: true }) + f("cta", "Button text", s.cta) +
      check("visible", "Show on the page", s.visible !== false) + "</div>";
  }
  function read(fs, base) {
    var out = JSON.parse(JSON.stringify(base || {}));
    $$("[data-k]", fs).forEach(function (el) {
      var k = el.getAttribute("data-k");
      if (el.type === "checkbox") out[k] = el.checked;
      else if (["objectives", "problems", "features", "building", "offers", "delivers"].indexOf(k) >= 0) out[k] = lines(el.value);
      else if (k === "stack" || k === "tech") out[k] = el.value.split(",").map(function (s) { return s.trim(); }).filter(Boolean);
      else out[k] = el.value.trim();
    });
    (out.images || []).forEach(function (im, j) { var a = $('[data-alt="' + j + '"]', fs); if (a) im.alt = a.value.trim(); });
    return out;
  }
  function optimise(file) {
    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return Promise.resolve(file);
    return createImageBitmap(file).then(function (bmp) {
      var scale = Math.min(1, 2000 / Math.max(bmp.width, bmp.height));
      if (scale === 1 && file.size < 1.2 * 1024 * 1024) return file;
      var c = document.createElement("canvas"); c.width = Math.round(bmp.width * scale); c.height = Math.round(bmp.height * scale);
      c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
      return new Promise(function (res) { c.toBlob(function (b) { res(b && b.size < file.size ? new File([b], "shot.webp", { type: "image/webp" }) : file); }, "image/webp", 0.86); });
    }).catch(function () { return file; });
  }
  function editor(kind) {
    return function (view) {
      Promise.all([options(), api("freelance/catalog")]).then(function (res) {
        catalog = res[1].catalog; source = res[1].source;
        var list = catalog[kind] || [];
        var titleOf = function (x) { return kind === "projects" ? x.name : x.title; };
        var root = A.mount(view, LIVE_NOTE +
          '<div class="adm-card adm-block"><div class="adm-block__head"><h2>' + (kind === "projects" ? "Freelancing projects" : "Services") + " (" + list.length + ')</h2><button class="adm-btn adm-btn--sm" type="button" data-add>+ Add</button></div>' +
          '<p class="adm-muted">' + (source === "admin" ? "Showing your saved version." : "Showing the starting version from the site's code. Your first save creates your own version.") + "</p>" +
          '<ul class="adm-rows">' + list.map(function (x, i) {
            return '<li class="adm-row" data-i="' + i + '"><div class="adm-row__line"><span class="adm-row__title">' + esc(titleOf(x) || "Untitled") +
              "<small>" + esc(kind === "projects" ? (OPTS.statuses[x.status] || x.status) + " · " + (x.kind || "") : x.slug || "") + "</small></span>" +
              '<span class="adm-pill adm-pill--' + (x.visible !== false ? "ok" : "inactive") + '">' + (x.visible !== false ? "shown" : "hidden") + "</span>" +
              '<span class="adm-row__tools"><button class="adm-icon-btn" type="button" data-move="-1" aria-label="Move up"' + (i ? "" : " disabled") + '>↑</button><button class="adm-icon-btn" type="button" data-move="1" aria-label="Move down"' + (i < list.length - 1 ? "" : " disabled") + ">↓</button>" +
              '<button class="adm-btn adm-btn--sm" type="button" data-edit>Edit</button><button class="adm-btn adm-btn--sm" type="button" data-del>Delete</button></span></div></li>';
          }).join("") + "</ul></div>" +
          (source === "admin" ? '<p><button class="adm-btn adm-btn--ghost" type="button" data-reset>Reset projects and services to the starting version</button></p>' : ""));
        var save = function (next, msg) {
          var body = { projects: catalog.projects, services: catalog.services };
          body[kind] = next;
          return api("freelance/catalog", { method: "PUT", body: body }).then(function (r) {
            if (!r.ok) { toast(r.message, true); return false; }
            toast(msg || "Saved — live on the freelancing page."); editor(kind)(view); return true;
          });
        };
        root.addEventListener("click", function (e) {
          if (e.target.closest("[data-reset]")) {
            A.confirmBox("Reset to the starting version?", "Your edits to freelancing projects AND services are discarded; the versions from the site's code come back.", "Reset").then(function (ok) {
              if (ok) api("freelance/catalog/reset", { method: "POST" }).then(function () { toast("Reset."); editor(kind)(view); });
            }); return;
          }
          if (e.target.closest("[data-add]")) {
            var blank = kind === "projects" ? { name: "", group: "personal", status: "in-development", visible: false, images: [], stack: [] } : { title: "", visible: false, offers: [], delivers: [], tech: [] };
            openRow(null, blank); return;
          }
          var li = e.target.closest("[data-i]"); if (!li) return;
          var i = +li.getAttribute("data-i"), next = list.slice();
          if (e.target.closest("[data-edit]")) { openRow(li, list[i], i); return; }
          if (e.target.closest("[data-del]")) {
            A.confirmBox("Delete “" + (titleOf(list[i]) || "this item") + "”?", "It disappears from the freelancing page immediately.", "Delete").then(function (ok) { if (ok) { next.splice(i, 1); save(next, "Deleted."); } });
            return;
          }
          var mv = e.target.closest("[data-move]");
          if (mv) { var j = i + +mv.getAttribute("data-move"); var t = next[i]; next[i] = next[j]; next[j] = t; save(next, "Order saved."); }
        });
        function openRow(li, item, index) {
          var open = $(".adm-row.is-open", root);
          if (open) { open.classList.remove("is-open"); var old = $(".adm-row__form", open); if (old) old.remove(); if (open === li) return; }
          if (!li) {
            li = document.createElement("li"); li.className = "adm-row";
            li.innerHTML = '<div class="adm-row__line"><span class="adm-row__title">New ' + (kind === "projects" ? "project" : "service") + "</span></div>";
            $(".adm-rows", root).insertBefore(li, $(".adm-rows", root).firstChild);
          }
          var draft = JSON.parse(JSON.stringify(item));
          li.classList.add("is-open");
          var wrap = document.createElement("div"); wrap.className = "adm-row__form";
          var paint = function () {
            wrap.innerHTML = "<form novalidate>" + (kind === "projects" ? projectForm(draft) : serviceForm(draft)) +
              '<div class="adm-form-actions"><button class="adm-btn adm-btn--solid" type="submit">Save</button><button class="adm-btn" type="button" data-cancel>Cancel</button></div></form>';
          };
          paint(); li.appendChild(wrap);
          wrap.addEventListener("click", function (e) {
            if (e.target.closest("[data-cancel]")) { li.classList.remove("is-open"); wrap.remove(); if (index === undefined) li.remove(); return; }
            var del = e.target.closest("[data-img-del]"), cov = e.target.closest("[data-cover]");
            if (del || cov) {
              draft = read(wrap, draft);
              var j = +(del || cov).getAttribute(del ? "data-img-del" : "data-cover");
              var im = draft.images.splice(j, 1)[0];
              if (cov) draft.images.unshift(im);
              paint();
            }
          });
          wrap.addEventListener("change", function (e) {
            var up = e.target.closest("[data-upload]"); if (!up || !up.files[0]) return;
            draft = read(wrap, draft);
            toast("Uploading…");
            optimise(up.files[0]).then(function (file) {
              var fd = new FormData(); fd.append("file", file);
              return fetch("/api/admin/freelance/media", { method: "POST", body: fd, credentials: "same-origin", headers: { "X-Admin-Request": "1" } }).then(function (r) { return r.json(); }).then(function (d) {
                if (!d.ok) { toast(d.message, true); return; }
                var img = new Image();
                img.onload = img.onerror = function () {
                  draft.images = draft.images || [];
                  draft.images.push({ src: d.src, alt: (draft.name || "Project") + " screenshot", w: img.naturalWidth || 0, h: img.naturalHeight || 0 });
                  paint(); toast("Uploaded. Add alt text, then Save.");
                };
                img.src = d.src;
              });
            });
          });
          wrap.addEventListener("submit", function (e) {
            e.preventDefault();
            var next = list.slice(), value = read(wrap, draft);
            if (index === undefined) next.unshift(value); else next[index] = value;
            save(next);
          });
          var first = $("input,textarea,select", wrap); if (first) first.focus();
        }
      }).catch(function (e) { view.innerHTML = '<p class="adm-alert">' + esc((e && e.message) || "Couldn't load.") + "</p>"; });
    };
  }
  A.views.freelancing = editor("projects");
  A.views.services = editor("services");
})();
