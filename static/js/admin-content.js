/* Admin phase 2: every public section, the media library and publishing.
   Forms are generated from the content schema the server exports from the Django models. */
(function () {
  "use strict";
  var A = window.AdminApp;
  if (!A) return;
  var api = A.api, esc = A.esc, toast = A.toast;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var SCHEMA = null, MEDIA = null;

  function schema() { return SCHEMA ? Promise.resolve(SCHEMA) : api("schema").then(function (d) { SCHEMA = d.models; return SCHEMA; }); }
  function mediaList(force) {
    if (MEDIA && !force) return Promise.resolve(MEDIA);
    return api("media").then(function (d) { MEDIA = d; return d; });
  }
  var raw = function (path) { return "/api/admin/media/raw?path=" + encodeURIComponent(path); };
  var field = function (m, name) { return SCHEMA[m].fields.filter(function (f) { return f.name === name; })[0]; };

  /* ---------------------------------------------------------------- module definitions */
  var SITE = "SiteSettings";
  var MODULES = {
    homepage: { intro: "The first thing visitors see: headline, introduction, buttons and which sections appear, in which order.", blocks: [
      { single: SITE, title: "Hero", fields: ["headline", "tagline", "introduction", "roles", "projects_cta_label", "projects_cta_href", "contact_cta_label", "contact_cta_href"] },
      { single: SITE, title: "Availability", fields: ["open_to_work", "availability_open", "availability_label", "availability_detail"] },
      { list: "PortfolioSection", title: "Sections — visibility and order", sub: "Hide a section or drag it up and down with the arrows.", fixed: true, badge: "visible" },
      { list: "PortfolioPillar", title: "Highlights", badge: "visible" },
      { list: "CareerOpportunity", title: "Career opportunities", badge: "visible" },
      { single: SITE, title: "Announcement bar", fields: ["announcement_enabled", "announcement_text", "announcement_url"] }
    ] },
    about: { intro: "Your story and personal details.", blocks: [
      { single: SITE, title: "Biography and personal details", fields: ["name", "short_name", "initials", "biography", "location", "timezone", "profile_image_id"] },
      { list: "JourneyEntry", title: "The path so far (timeline)" },
      { list: "ProfileLanguage", title: "Languages", badge: "visible" },
      { list: "ProfileInterest", title: "Interests", badge: "visible" },
      { list: "LearningTopic", title: "Currently learning", badge: "visible" }
    ] },
    projects: { intro: "Every project on the site, its case study, links and gallery. Featured projects lead the home page.", blocks: [
      { list: "Project", title: "Projects", badge: "featured", badge2: "published", sub2: "tagline",
        children: [{ model: "ProjectLink", fk: "project_id", title: "Links (GitHub, live demo…)" }, { model: "ProjectImage", fk: "project_id", title: "Gallery images" }] }
    ] },
    skills: { intro: "Skill groups and the skills in each. No percentages — levels are words.", blocks: [
      { list: "SkillGroup", title: "Skill groups", children: [{ model: "Skill", fk: "group_id", title: "Skills in this group" }] }
    ] },
    experience: { intro: "Work, internships and education.", blocks: [
      { list: "Experience", title: "Experience", badge: "visible", sub2: "role" },
      { list: "Education", title: "Education", sub2: "credential" }
    ] },
    certifications: { intro: "Certificates and achievements, with verification links where possible.", blocks: [
      { list: "Certification", title: "Certifications", badge: "visible", sub2: "provider" },
      { list: "Achievement", title: "Achievements", badge: "visible", sub2: "issuer" }
    ] },
    seo: { intro: "How the site appears in search results and link previews.", blocks: [
      { single: SITE, title: "Whole site", fields: ["site_title", "site_description", "default_social_image_id", "google_site_verification", "bing_site_verification", "ga4_measurement_id"] },
      { list: "PageSEO", title: "Per-page SEO", sub: "Overrides for one page: use the page key, e.g. home, or a project slug such as turfbari.", sub2: "title", badge: "noindex" }
    ] },
    navigation: { intro: "The header menu, social profiles and the footer.", blocks: [
      { list: "NavigationItem", title: "Menu items", badge: "visible" },
      { list: "SocialLink", title: "Social profiles", badge: "visible", sub2: "url" },
      { single: SITE, title: "Footer", fields: ["footer_text", "copyright_text"] }
    ] },
    settings: { intro: "Name, contact details, brand files and site-wide options.", blocks: [
      { maintenance: true },
      { single: SITE, title: "Identity and contact", fields: ["site_title", "email", "phone", "show_phone", "logo_image_id", "favicon_image_id", "resume_file"] },
      { single: SITE, title: "Appearance", fields: ["default_theme", "brand_color", "accent_color", "reduced_motion"] }
    ] }
  };
  var TITLE_KEYS = ["title", "name", "label", "company", "institution", "page_key", "section_id", "provider"];
  function rowTitle(r) { for (var i = 0; i < TITLE_KEYS.length; i++) if (r[TITLE_KEYS[i]]) return r[TITLE_KEYS[i]]; return "#" + r.id; }

  /* ---------------------------------------------------------------- field widgets */
  function isLines(f, value) {
    return f.type === "JSONField" && Array.isArray(value === undefined ? f.default : value) &&
      (value || []).every(function (v) { return typeof v === "string"; });
  }
  function widget(m, f, value, opts) {
    var id = "f-" + m + "-" + f.name + "-" + (opts.rowId || "new");
    var label = '<span>' + esc(f.label) + (f.blank || f.null || f.type === "BooleanField" ? "" : " *") + "</span>";
    var help = f.help ? "<small>" + esc(f.help) + "</small>" : "";
    var wide = f.type === "TextField" || f.type === "JSONField" ? " is-wide" : "";
    var v = value == null ? "" : value, input;
    if (f.type === "BooleanField") {
      return '<label class="adm-f adm-check"><input type="checkbox" name="' + f.name + '"' + (value ? " checked" : "") + "> " + esc(f.label) + "</label>";
    }
    if (f.fk && f.fk.table === "portfolio_mediaasset") {
      var imgs = (MEDIA && MEDIA.images) || [];
      var cur = imgs.filter(function (i) { return i.id === value; })[0];
      input = '<div class="adm-pick"><img alt="" src="' + (cur ? raw(cur.file) : "data:,") + '" data-pick-preview' + (cur ? "" : " hidden") + '><select id="' + id + '" name="' + f.name + '" data-pick><option value="">— None (use the built-in image) —</option>' +
        imgs.map(function (i) { return '<option value="' + i.id + '" data-src="' + esc(raw(i.file)) + '"' + (i.id === value ? " selected" : "") + ">" + esc(i.title) + (i.width ? " (" + i.width + "×" + i.height + ")" : "") + "</option>"; }).join("") + "</select></div>";
      help = '<small>Choose from the <a href="#/media">media library</a> (upload there first). ' + esc(f.help) + "</small>";
    } else if (f.fk) {
      input = '<select id="' + id + '" name="' + f.name + '" data-fk="' + esc(f.fk.table) + '" data-value="' + esc(v) + '"><option value="">' + (f.null ? "— None —" : "Choose…") + "</option></select>";
    } else if (f.type === "FileField") {
      var files = ((MEDIA && MEDIA.documents) || []).map(function (d) { return [d.file, d.title + " (PDF)"]; })
        .concat(((MEDIA && MEDIA.images) || []).map(function (i) { return [i.file, i.title + " (image)"]; }));
      input = '<select id="' + id + '" name="' + f.name + '"><option value="">— None —</option>' + files.map(function (o) {
        return '<option value="' + esc(o[0]) + '"' + (o[0] === v ? " selected" : "") + ">" + esc(o[1]) + "</option>";
      }).join("") + "</select>";
      help = '<small>Files come from the <a href="#/media">media library</a>. ' + esc(f.help) + "</small>";
    } else if (f.choices) {
      input = '<select id="' + id + '" name="' + f.name + '">' + (f.blank ? '<option value="">—</option>' : "") + f.choices.map(function (c) {
        return '<option value="' + esc(c[0]) + '"' + (String(v) === c[0] ? " selected" : "") + ">" + esc(c[1]) + "</option>";
      }).join("") + "</select>";
    } else if (f.type === "JSONField") {
      if (isLines(f, value)) {
        input = '<textarea id="' + id + '" name="' + f.name + '" data-lines rows="4">' + esc((value || []).join("\n")) + "</textarea>";
        help = "<small>One item per line.</small>";
      } else {
        input = '<textarea id="' + id + '" name="' + f.name + '" data-json class="is-code">' + esc(value == null ? "" : JSON.stringify(value, null, 2)) + "</textarea>";
        help = "<small>Structured data (JSON). Edit carefully — it's checked before saving.</small>";
      }
    } else if (f.type === "TextField") {
      input = '<textarea id="' + id + '" name="' + f.name + '" rows="' + (f.name === "biography" || f.name === "description" ? 7 : 4) + '">' + esc(v) + "</textarea>";
    } else {
      var type = f.type === "DateField" ? "date" : /Integer/.test(f.type) ? "number" : f.cls === "EmailField" ? "email" : f.cls === "URLField" ? "url" : "text";
      if (f.name.indexOf("color") >= 0 && /^#/.test(String(v))) type = "text";
      input = '<input id="' + id + '" name="' + f.name + '" type="' + type + '" value="' + esc(v) + '"' + (f.max_length ? ' maxlength="' + f.max_length + '"' : "") + ">";
      if (f.max_length > 160) wide = " is-wide";
    }
    return '<label class="adm-f' + wide + '" for="' + id + '">' + label + input + help + '<span class="adm-f__err" data-err="' + f.name + '"></span></label>';
  }
  function readForm(form, m) {
    var data = {};
    $$("[name]", form).forEach(function (el) {
      var f = field(m, el.name); if (!f) return;
      if (el.type === "checkbox") data[el.name] = el.checked;
      else if (el.hasAttribute("data-lines")) data[el.name] = el.value.split("\n").map(function (s) { return s.trim(); }).filter(Boolean);
      else data[el.name] = el.value;
    });
    return data;
  }
  function showErrors(form, d) {
    $$("[data-err]", form).forEach(function (e) { e.textContent = ""; e.parentNode.classList.remove("has-error"); });
    Object.keys((d && d.errors) || {}).forEach(function (k) {
      var e = $('[data-err="' + k + '"]', form); if (!e) return;
      e.textContent = [].concat(d.errors[k]).join(" "); e.parentNode.classList.add("has-error");
    });
    var first = $(".has-error input, .has-error select, .has-error textarea", form); if (first) first.focus();
  }
  /** Fills FK selects (other than media) with the rows of their table. */
  function fillSelects(root) {
    $$("select[data-fk]", root).forEach(function (sel) {
      var table = sel.getAttribute("data-fk"), name = Object.keys(SCHEMA).filter(function (k) { return SCHEMA[k].table === table; })[0];
      if (!name) return;
      api("content/" + name).then(function (d) {
        var cur = sel.getAttribute("data-value");
        sel.insertAdjacentHTML("beforeend", d.items.map(function (r) {
          return '<option value="' + r.id + '"' + (String(r.id) === cur ? " selected" : "") + ">" + esc(rowTitle(r)) + "</option>";
        }).join(""));
      });
    });
    $$("select[data-pick]", root).forEach(function (sel) {
      sel.addEventListener("change", function () {
        var img = $("[data-pick-preview]", sel.parentNode), opt = sel.selectedOptions[0];
        if (opt && opt.getAttribute("data-src")) { img.src = opt.getAttribute("data-src"); img.hidden = false; } else img.hidden = true;
      });
    });
  }
  function fieldsFor(m, names, row, opts) {
    var list = names ? names.map(function (n) { return field(m, n); }).filter(Boolean)
      : SCHEMA[m].fields.filter(function (f) { return !f.server && f.name !== "order" && !(opts.parentFk && f.name === opts.parentFk); });
    return '<div class="adm-fields">' + list.map(function (f) { return widget(m, f, row ? row[f.name] : (f.type === "JSONField" ? f.default : f.default), opts); }).join("") + "</div>";
  }

  /* ---------------------------------------------------------------- blocks */
  function singleBlock(b) {
    var el = document.createElement("section");
    el.className = "adm-card adm-block";
    api("content/" + b.single + "/1").then(function (d) {
      el.innerHTML = '<div class="adm-block__head"><h2>' + esc(b.title) + "</h2></div><form novalidate>" + fieldsFor(b.single, b.fields, d.item, { rowId: "1" }) +
        '<div class="adm-form-actions"><button class="adm-btn adm-btn--solid" type="submit">Save</button></div></form>';
      fillSelects(el);
      $("form", el).addEventListener("submit", function (e) {
        e.preventDefault(); var btn = $("[type=submit]", el); A.busy(btn, true);
        api("content/" + b.single + "/1", { method: "PUT", body: { data: readForm(e.target, b.single) } }).then(function (r) {
          A.busy(btn, false); showErrors(e.target, r);
          if (!r.ok) { toast(r.message, true); return; }
          toast(r.changed.length ? "Saved — publish to update the site." : "No changes."); refreshPublish();
        }).catch(function () { A.busy(btn, false); });
      });
    }).catch(function (e) { el.innerHTML = '<p class="adm-alert">' + esc(e.message || "Couldn't load.") + "</p>"; });
    return el;
  }

  function listBlock(b, parent) {
    var m = b.list || b.model;
    var el = document.createElement("section");
    el.className = parent ? "adm-block" : "adm-card adm-block";
    var hasOrder = SCHEMA[m].fields.some(function (f) { return f.name === "order"; });
    var q = parent ? "?parent_col=" + parent.fk + "&parent_id=" + parent.id : "";
    function load() {
      return api("content/" + m + q).then(function (d) {
        var items = d.items;
        el.innerHTML = '<div class="adm-block__head"><' + (parent ? "h3" : "h2") + ">" + esc(b.title) + " (" + items.length + ")</" + (parent ? "h3" : "h2") + ">" +
          (b.fixed ? "" : '<button class="adm-btn adm-btn--sm" type="button" data-add>+ Add</button>') + "</div>" +
          (b.sub ? '<p class="adm-muted">' + esc(b.sub) + "</p>" : "") +
          '<ul class="adm-rows">' + items.map(function (r, i) {
            var badge = function (k) {
              if (!k || r[k] === undefined) return "";
              var on = Boolean(r[k]), label = field(m, k) ? field(m, k).label : k;
              return '<span class="adm-pill adm-pill--' + (on ? "ok" : "inactive") + '">' + esc(on ? label : "not " + label.toLowerCase()) + "</span>";
            };
            return '<li class="adm-row" data-id="' + r.id + '"><div class="adm-row__line"><span class="adm-row__title">' + esc(rowTitle(r)) +
              (b.sub2 && r[b.sub2] ? "<small>" + esc(r[b.sub2]) + "</small>" : "") + "</span>" + badge(b.badge) + badge(b.badge2) +
              '<span class="adm-row__tools">' +
              (hasOrder ? '<button class="adm-icon-btn" type="button" data-move="-1" aria-label="Move up"' + (i ? "" : " disabled") + '>↑</button><button class="adm-icon-btn" type="button" data-move="1" aria-label="Move down"' + (i < items.length - 1 ? "" : " disabled") + ">↓</button>" : "") +
              '<button class="adm-btn adm-btn--sm" type="button" data-edit aria-expanded="false">Edit</button>' +
              (b.fixed ? "" : '<button class="adm-btn adm-btn--sm" type="button" data-del>Delete</button>') + "</span></div></li>";
          }).join("") + "</ul>" + (items.length ? "" : '<p class="adm-empty">Nothing here yet.</p>');
        el._items = items;
      });
    }
    function openForm(li, row) {
      var open = $(".adm-row.is-open", el);
      if (open && open !== li) { open.classList.remove("is-open"); var f0 = $(".adm-row__form", open); if (f0) f0.remove(); }
      if (li.classList.contains("is-open") && row) { li.classList.remove("is-open"); $(".adm-row__form", li).remove(); return; }
      li.classList.add("is-open");
      var wrap = document.createElement("div");
      wrap.className = "adm-row__form";
      wrap.innerHTML = '<form novalidate>' + fieldsFor(m, null, row, { rowId: row ? row.id : "new", parentFk: parent && parent.fk }) +
        '<div class="adm-form-actions"><button class="adm-btn adm-btn--solid" type="submit">' + (row ? "Save" : "Add") + '</button><button class="adm-btn" type="button" data-cancel>Cancel</button></div></form>' +
        (row && b.children ? '<div class="adm-children"></div>' : "");
      li.appendChild(wrap);
      fillSelects(wrap);
      if (row && b.children) b.children.forEach(function (c) { $(".adm-children", wrap).appendChild(listBlock({ model: c.model, title: c.title }, { fk: c.fk, id: row.id })); });
      var first = $("input, textarea, select", wrap); if (first) first.focus();
      $("[data-cancel]", wrap).addEventListener("click", function () { li.classList.remove("is-open"); wrap.remove(); if (!row) li.remove(); });
      $("form", wrap).addEventListener("submit", function (e) {
        e.preventDefault(); var btn = $("[type=submit]", wrap); A.busy(btn, true);
        var data = readForm(e.target, m);
        if (parent) data[parent.fk] = parent.id;
        (row ? api("content/" + m + "/" + row.id, { method: "PUT", body: { data: data } }) : api("content/" + m, { method: "POST", body: { data: data } })).then(function (r) {
          A.busy(btn, false); showErrors(e.target, r);
          if (!r.ok) { toast(r.message, true); return; }
          toast((row ? "Saved" : "Added") + " — publish to update the site."); refreshPublish();
          load();
        }).catch(function () { A.busy(btn, false); });
      });
    }
    el.addEventListener("click", function (e) {
      var own = e.target.closest(".adm-block") === el;
      if (!own) return;
      if (e.target.closest("[data-add]")) {
        var ul = $(".adm-rows", el), li = document.createElement("li");
        li.className = "adm-row"; li.innerHTML = '<div class="adm-row__line"><span class="adm-row__title">New ' + esc(SCHEMA[m].label.toLowerCase()) + "</span></div>";
        ul.insertBefore(li, ul.firstChild); openForm(li, null); return;
      }
      var li2 = e.target.closest("[data-id]"); if (!li2) return;
      var id = +li2.getAttribute("data-id"), row = (el._items || []).filter(function (r) { return r.id === id; })[0];
      if (e.target.closest("[data-edit]")) { api("content/" + m + "/" + id).then(function (d) { openForm(li2, d.item); }); return; }
      if (e.target.closest("[data-del]")) {
        A.confirmBox("Delete “" + rowTitle(row) + "”?", "It disappears from the site at the next publish. Items that belong to it (links, gallery images, skills) are deleted too. This can't be undone.", "Delete").then(function (ok) {
          if (!ok) return;
          api("content/" + m + "/" + id, { method: "DELETE" }).then(function (r) { if (!r.ok) { toast(r.message, true); return; } toast("Deleted."); refreshPublish(); load(); });
        });
        return;
      }
      var mv = e.target.closest("[data-move]");
      if (mv) {
        var ids = el._items.map(function (r) { return r.id; }), i = ids.indexOf(id), j = i + +mv.getAttribute("data-move");
        if (j < 0 || j >= ids.length) return;
        ids[i] = ids[j]; ids[j] = id;
        api("content/" + m + "/reorder", { method: "POST", body: { ids: ids } }).then(function () { refreshPublish(); load(); });
      }
    });
    load().catch(function (e) { el.innerHTML = '<p class="adm-alert">' + esc((e && e.message) || "Couldn't load.") + "</p>"; });
    return el;
  }

  function maintenanceBlock() {
    var el = document.createElement("section");
    el.className = "adm-card adm-block";
    api("site/maintenance").then(function (d) {
      el.innerHTML = '<div class="adm-block__head"><h2>Website visibility</h2>' + (d.on ? '<span class="adm-pill adm-pill--spam">Offline</span>' : '<span class="adm-pill adm-pill--ok">Online</span>') + "</div>" +
        '<p class="adm-muted">Takes effect within about 30 seconds, without publishing. Visitors see a short “back soon” page; this admin panel keeps working.</p>' +
        '<form class="adm-fields" novalidate><label class="adm-f is-wide"><span>Message for visitors</span><input name="message" maxlength="300" value="' + esc(d.message || "") + '" placeholder="The site is being updated and will be back shortly."></label></form>' +
        '<div class="adm-form-actions"><button class="adm-btn ' + (d.on ? "adm-btn--solid" : "adm-btn--danger") + '" type="button" data-toggle>' + (d.on ? "Bring the site back online" : "Take the site offline") + "</button></div>";
      $("[data-toggle]", el).addEventListener("click", function () {
        var turnOn = !d.on;
        (turnOn ? A.confirmBox("Take the website offline?", "Visitors will see a maintenance page until you switch it back.", "Take offline") : Promise.resolve(true)).then(function (ok) {
          if (!ok) return;
          api("site/maintenance", { method: "POST", body: { on: turnOn, message: $("[name=message]", el).value } }).then(function (r) {
            if (!r.ok) { toast(r.message, true); return; }
            toast(turnOn ? "The site is offline." : "The site is back online.");
            el.replaceWith(maintenanceBlock());
          });
        });
      });
    }).catch(function () { el.innerHTML = '<p class="adm-alert">Couldn\'t load the visibility setting.</p>'; });
    return el;
  }

  function moduleView(key) {
    return function (view) {
      Promise.all([schema(), mediaList(true)]).then(function () {
        var mod = MODULES[key];
        var root = A.mount(view, '<p class="adm-note">' + esc(mod.intro) + " Changes are saved as drafts; the public site updates when you <a href=\"#/publish\">publish</a>.</p>");
        mod.blocks.forEach(function (b) { root.appendChild(b.maintenance ? maintenanceBlock() : b.single ? singleBlock(b) : listBlock(b)); });
      }).catch(function (e) { view.innerHTML = '<p class="adm-alert">' + esc((e && e.message) || "Couldn't load.") + "</p>"; });
    };
  }
  Object.keys(MODULES).forEach(function (k) { A.views[k] = moduleView(k); });

  /* ---------------------------------------------------------------- media library */
  var MAX_EDGE = 2400;
  function optimise(file) {
    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return Promise.resolve(file);
    return createImageBitmap(file).then(function (bmp) {
      var scale = Math.min(1, MAX_EDGE / Math.max(bmp.width, bmp.height));
      if (scale === 1 && file.size < 1.5 * 1024 * 1024 && file.type === "image/webp") return file;
      var c = document.createElement("canvas");
      c.width = Math.round(bmp.width * scale); c.height = Math.round(bmp.height * scale);
      c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
      return new Promise(function (res) { c.toBlob(function (blob) { res(blob && blob.size < file.size ? new File([blob], file.name.replace(/\.\w+$/, "") + ".webp", { type: "image/webp" }) : file); }, "image/webp", 0.86); });
    }).catch(function () { return file; });
  }
  function uploadFiles(files, meta) {
    return Array.prototype.reduce.call(files, function (p, file) {
      return p.then(function () {
        return optimise(file).then(function (f) {
          var fd = new FormData(); fd.append("file", f); fd.append("title", meta.title || file.name.replace(/\.\w+$/, "")); fd.append("alt", meta.alt || ""); fd.append("category", meta.category || "");
          return fetch("/api/admin/media", { method: "POST", body: fd, credentials: "same-origin", headers: { "X-Admin-Request": "1" } }).then(function (r) { return r.json(); }).then(function (d) {
            if (!d.ok) throw d;
            toast("Uploaded " + file.name + (f !== file ? " (optimised to WebP, " + Math.round(f.size / 1024) + " KB)" : ""));
          });
        });
      });
    }, Promise.resolve());
  }
  var mediaQuery = "";
  A.views.media = function (view) {
    Promise.all([schema(), api("media" + (mediaQuery ? "?q=" + encodeURIComponent(mediaQuery) : ""))]).then(function (res) {
      var d = res[1]; MEDIA = mediaQuery ? MEDIA : d;
      var cats = field("MediaAsset", "category").choices;
      var root = A.mount(view,
        '<form class="adm-drop" data-drop novalidate><strong>Upload images or PDFs</strong><span class="adm-muted">JPEG, PNG or WebP images are resized to at most ' + MAX_EDGE + ' px and converted to WebP in your browser before uploading. PDFs up to 12 MB.</span>' +
        '<div class="adm-fields"><label class="adm-f is-wide"><span>Files</span><input type="file" name="files" multiple accept="image/jpeg,image/png,image/webp,application/pdf"></label>' +
        '<label class="adm-f"><span>Title (optional)</span><input name="title" maxlength="200"></label><label class="adm-f"><span>Alt text — what the image shows</span><input name="alt" maxlength="300"></label>' +
        '<label class="adm-f"><span>Category</span><select name="category">' + cats.map(function (c) { return '<option value="' + c[0] + '">' + esc(c[1]) + "</option>"; }).join("") + "</select></label></div>" +
        '<div><button class="adm-btn adm-btn--solid" type="submit">Upload</button></div></form>' +
        '<div class="adm-toolbar"><form class="adm-range" data-search><label>Search <input name="q" value="' + esc(mediaQuery) + '" placeholder="title, alt text, keywords"></label><button class="adm-btn adm-btn--sm" type="submit">Search</button></form>' +
        '<span class="adm-muted">' + d.images.length + " image(s), " + d.documents.length + " PDF(s)</span></div>" +
        '<section class="adm-card"><h2>Images</h2><p class="adm-card__sub">Images in use can\'t be deleted until they are replaced where they are used.</p>' +
        (d.images.length ? '<div class="adm-media-grid">' + d.images.map(function (i) {
          return '<figure class="adm-media" data-kind="image" data-id="' + i.id + '"><img src="' + esc(raw(i.file)) + '" alt="' + esc(i.alt_text) + '" loading="lazy">' +
            '<figcaption><p class="adm-media__name" title="' + esc(i.title) + '">' + esc(i.title) + '</p><p class="adm-muted">' + (i.width ? i.width + "×" + i.height + " · " : "") + Math.round((i.size_bytes || 0) / 1024) + " KB</p></figcaption>" +
            '<div class="adm-actions"><button class="adm-btn adm-btn--sm" data-rename>Edit</button><button class="adm-btn adm-btn--sm" data-usage>Where used</button><button class="adm-btn adm-btn--sm" data-remove>Delete</button></div></figure>';
        }).join("") + "</div>" : '<p class="adm-empty">No images yet.</p>') + "</section>" +
        '<section class="adm-card"><h2>Documents</h2>' + (d.documents.length ? '<table class="adm-table adm-table--cards"><tbody>' + d.documents.map(function (x) {
          return '<tr data-kind="document" data-id="' + x.id + '"><td><a href="' + esc(raw(x.file)) + '" target="_blank" rel="noopener">' + esc(x.title) + '</a><br><span class="adm-muted">' + esc(x.category) + " · " + esc(A.when(x.uploaded_at)) + '</span></td><td><div class="adm-actions"><button class="adm-btn adm-btn--sm" data-usage>Where used</button><button class="adm-btn adm-btn--sm" data-remove>Delete</button></div></td></tr>';
        }).join("") + "</tbody></table>" : '<p class="adm-empty">No PDFs yet.</p>') + "</section>");
      var drop = $("[data-drop]", root);
      ["dragenter", "dragover"].forEach(function (t) { drop.addEventListener(t, function (e) { e.preventDefault(); drop.classList.add("is-over"); }); });
      ["dragleave", "drop"].forEach(function (t) { drop.addEventListener(t, function () { drop.classList.remove("is-over"); }); });
      drop.addEventListener("drop", function (e) { e.preventDefault(); drop.files.files = e.dataTransfer.files; });
      drop.addEventListener("submit", function (e) {
        e.preventDefault(); var f = e.target, btn = $("[type=submit]", f);
        if (!f.files.files.length) { toast("Choose at least one file.", true); return; }
        A.busy(btn, true);
        uploadFiles(f.files.files, { title: f.files.files.length === 1 ? f.title.value : "", alt: f.alt.value, category: f.category.value })
          .then(function () { MEDIA = null; A.views.media(view); }, function (err) { toast((err && err.message) || "Upload failed.", true); })
          .finally(function () { A.busy(btn, false); });
      });
      $("[data-search]", root).addEventListener("submit", function (e) { e.preventDefault(); mediaQuery = e.target.q.value.trim(); A.views.media(view); });
      root.addEventListener("click", function (e) {
        var item = e.target.closest("[data-kind]"); if (!item) return;
        var kind = item.getAttribute("data-kind"), id = item.getAttribute("data-id");
        if (e.target.closest("[data-usage]")) {
          api("media/usage/" + kind + "/" + id).then(function (r) { toast(r.uses && r.uses.length ? "Used in: " + r.uses.join(", ") : "Not used anywhere."); }); return;
        }
        if (e.target.closest("[data-remove]")) {
          A.confirmBox("Delete this file?", "It's removed from the media library permanently. Files that are in use can't be deleted.", "Delete").then(function (ok) {
            if (!ok) return;
            api("media/" + kind + "/" + id, { method: "DELETE" }).then(function (r) { if (!r.ok) { toast(r.message, true); return; } toast("Deleted."); MEDIA = null; A.views.media(view); });
          }); return;
        }
        if (e.target.closest("[data-rename]")) {
          api("content/MediaAsset/" + id).then(function (r) {
            var it = r.item, box = document.createElement("form");
            box.className = "adm-grid"; box.style.gap = "8px";
            box.innerHTML = '<label class="adm-f"><span>Title</span><input name="title" value="' + esc(it.title) + '" maxlength="200"></label><label class="adm-f"><span>Alt text</span><input name="alt_text" value="' + esc(it.alt_text) + '" maxlength="300"></label>' +
              '<label class="adm-f"><span>Keywords</span><input name="keywords" value="' + esc(it.keywords) + '"></label><div class="adm-actions"><button class="adm-btn adm-btn--sm adm-btn--solid">Save</button></div>';
            $(".adm-actions", item).replaceWith(box);
            box.addEventListener("submit", function (ev) {
              ev.preventDefault();
              api("content/MediaAsset/" + id, { method: "PUT", body: { data: { title: box.title.value, alt_text: box.alt_text.value, keywords: box.keywords.value } } }).then(function (x) {
                if (!x.ok) { toast(x.message, true); return; } toast("Saved."); MEDIA = null; A.views.media(view);
              });
            });
          });
        }
      });
    }).catch(function (e) { view.innerHTML = '<p class="adm-alert">' + esc((e && e.message) || "Couldn't load the media library.") + "</p>"; });
  };

  /* ---------------------------------------------------------------- publish */
  function refreshPublish() {
    return api("publish").then(function (d) { var dot = $("[data-pub-dot]"); if (dot) dot.hidden = !d.pending; return d; }).catch(function () {});
  }
  A.views.publish = function (view) {
    var render = function () {
      return api("publish").then(function (d) {
        var dot = $("[data-pub-dot]"); if (dot) dot.hidden = !d.pending;
        var running = d.recent.some(function (r) { return r.status === "requested" || r.status === "running"; });
        var root = A.mount(view,
          '<div class="adm-banner"><p>' + (d.pending ? "<strong>You have unpublished changes.</strong> Last change: " + esc(d.last_change_summary) + " · " + esc(A.when(d.last_change))
            : "Everything is published." + (d.last_publish ? " Last published " + esc(A.when(d.last_publish)) + "." : "")) + "</p>" +
          '<button class="adm-btn adm-btn--solid" type="button" data-go' + (running || !d.configured ? " disabled" : "") + ">" + (running ? "Publishing…" : "Publish now") + "</button></div>" +
          (d.configured ? "" : '<div class="adm-card"><h2>One-time setup needed</h2><p class="adm-card__sub">Publishing from this panel uses GitHub Actions to rebuild the site. Until it\'s connected, your edits are saved here and go live the next time the site is deployed with <code>python tools/publish.py</code>.</p>' +
            '<ol class="adm-steps"><li>Create a Cloudflare API token (Pages: Edit, D1: Edit, Workers KV: Read) and add it to GitHub as <code>CLOUDFLARE_API_TOKEN</code>, with <code>CLOUDFLARE_ACCOUNT_ID</code>.</li>' +
            "<li>Create a GitHub fine-grained token for this repository with “Actions: read and write” and add it to Cloudflare Pages as the secret <code>GITHUB_TOKEN</code>.</li></ol></div>") +
          '<div class="adm-card"><h2>How publishing works</h2><ol class="adm-steps"><li>Your saved changes are read from the database.</li><li>The site is rebuilt from them (about 3–5 minutes).</li><li>The new version replaces the live site. Nothing changes publicly until this finishes.</li></ol></div>' +
          '<div class="adm-card"><h2>Recent publishes</h2>' + (d.recent.length ? '<table class="adm-table adm-table--cards"><tbody>' + d.recent.map(function (r) {
            return "<tr><td>#" + r.id + " · " + esc(A.when(r.requested_at)) + '<br><span class="adm-muted">' + esc(r.requested_by) + "</span></td>" +
              '<td><span class="adm-pill adm-pill--' + (r.status === "done" ? "ok" : r.status === "failed" ? "spam" : "read") + '">' + esc(r.status) + "</span>" + (r.detail ? '<br><span class="adm-muted">' + esc(r.detail) + "</span>" : "") + "</td></tr>";
          }).join("") + "</tbody></table>" : '<p class="adm-empty">Nothing published from the panel yet.</p>') + "</div>");
        var go = $("[data-go]", root);
        go.addEventListener("click", function () {
          A.confirmBox("Publish the website now?", "The live site is rebuilt from your saved changes. It takes about 3–5 minutes.", "Publish").then(function (ok) {
            if (!ok) return; A.busy(go, true);
            api("publish", { method: "POST" }).then(function (r) { toast(r.message, !r.ok); render(); });
          });
        });
        return running;
      });
    };
    A.poll(function () { render().catch(function () {}); }, 15000);
  };
  setInterval(function () { if (document.visibilityState === "visible" && A.me()) refreshPublish(); }, 60000);
  var wait = setInterval(function () { if (A.me()) { clearInterval(wait); refreshPublish(); } }, 1000);
})();
