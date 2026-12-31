/* Website content: every section of the public site, edited in D1 and made public by Publish.
   Fields come from the schema the server exports from the Django models; this file adds layout, widgets and labels. */
(() => {
  "use strict";
  const A = window.Admin;
  const { $, $$, esc, el, on, fmt, icon, siteIcon, pill, head, table } = A;
  const SITE = "SiteSettings";
  let SCHEMA = null;
  A.schema = async () => {
    if (!SCHEMA) { SCHEMA = (await A.must("schema")).models; Object.assign(SCHEMA.PortfolioPillar, { label: "Highlight", label_plural: "Highlights" }); }
    return SCHEMA;
  };
  const field = (m, n) => SCHEMA[m].fields.find((f) => f.name === n);
  const list = async (m, qs = "") => (await A.must(`content/${m}${qs}`)).items;
  const TITLE_KEYS = ["title", "name", "label", "company", "institution", "page_key", "section_id", "provider"];
  const titleOf = (r) => TITLE_KEYS.map((k) => r[k]).find(Boolean) || `#${r.id}`;
  const saved = () => { A.toast("Saved. Publish to update the website.", { html: '<a href="#/publish">Publish</a>' }); A.pulse(); };

  /* ---------------------------------------------------------------- schema → form fields */
  const OWNER_ONLY = new Set(["email", "phone", "show_phone", "ga4_measurement_id", "google_site_verification", "bing_site_verification"]);
  const LABELS = { profile_image_id: "Profile photo", default_social_image_id: "Default sharing image", logo_image_id: "Logo", favicon_image_id: "Favicon", social_image_id: "Sharing image", logo_id: "Logo", asset_id: "Image", project_id: "Linked project", group_id: "Skill group",
    projects_cta_label: "Main button text", projects_cta_href: "Main button link", contact_cta_label: "Second button text", contact_cta_href: "Second button link", noindex: "Hide from search engines", cover: "Card image" };
  const HELP = { noindex: "Search engines are asked not to list this page.", placeholder: "Marks unfinished content.", published: "Hidden projects have no page and no card." };
  const TAGS = new Set(["stack", "technologies", "aliases", "keywords"]);
  const RECORDS = { pipeline: { cols: [["title", "Step"], ["detail", "What happens"]], item: "step" }, metrics: { cols: [["label", "Name"], ["value", "Value"], ["note", "Note"]], item: "result" } };
  const SITE_ICONS = ["code", "server", "cpu", "eye", "layout", "briefcase", "graduation", "wrench", "plug", "lock", "github", "kaggle", "send"];

  function spec(m, name) {
    const f = field(m, name);
    if (!f) return null;
    const label = LABELS[name] || f.label.replace(/^./, (c) => c.toUpperCase()).replace(/\burl\b/gi, "URL").replace(/\bid\b/g, "ID");
    const s = { name, label, help: esc(f.help || HELP[name] || ""), required: !(f.blank || f.null) && f.type !== "BooleanField", max: f.max_length || 0 };
    if (m === SITE && OWNER_ONLY.has(name) && A.me.role !== "owner") Object.assign(s, { disabled: true, help: "Only the owner can change this." });
    if (f.type === "BooleanField") return { ...s, type: "switch", required: false };
    if (f.fk?.table === "portfolio_mediaasset") return { ...s, type: "media", help: "", fallback: s.required ? "" : "The site uses its built-in image" };
    if (f.fk) { const key = Object.keys(SCHEMA).find((k) => SCHEMA[k].table === f.fk.table); return { ...s, type: "select", options: async () => (await list(key)).map((r) => [r.id, titleOf(r)]) }; }
    if (f.type === "FileField") { const img = /cover|logo|image/.test(name); return { ...s, max: 0, type: "media", path: true, docs: !img, images: true }; }
    if (name === "project_slug") return { ...s, type: "select", options: async () => (await list("Project")).map((r) => [r.slug, r.short_title || r.title]) };
    if (f.choices) return { ...s, max: 0, type: "select", options: f.choices };
    if (RECORDS[name]) return { ...s, type: "records", ...RECORDS[name] };
    if (name === "results_table") return { ...s, type: "sheet" };
    if (f.type === "JSONField") return name === "gallery" || name === "section_order" ? { ...s, type: "json", help: "Built-in screenshots as structured data. Checked before saving." } : { ...s, type: "lines", help: "One per line." };
    if (name === "icon") return { ...s, max: 0, type: "icon", icons: SITE_ICONS };
    if (TAGS.has(name)) return { ...s, type: "tags", count: false };
    if (/_color$/.test(name)) return { ...s, type: "color", count: false };
    if (f.type === "TextField") return { ...s, type: "textarea", rows: /^(biography|description|introduction)$/.test(name) ? 7 : 4 };
    if (/Integer/.test(f.type)) return { ...s, type: "number" };
    if (f.type === "DateField") return { ...s, type: "date" };
    if (name.endsWith("description") && s.max >= 160) return { ...s, type: "textarea", rows: 3, wide: true };
    return { ...s, type: f.cls === "EmailField" ? "email" : f.cls === "URLField" ? "url" : "text", wide: (f.max_length || 0) > 160 };
  }
  const specs = (m, names, skip = []) => (names || SCHEMA[m].fields.filter((f) => !f.server && f.name !== "order" && !skip.includes(f.name)).map((f) => f.name)).map((n) => spec(m, n)).filter(Boolean);
  const defaults = (m) => Object.fromEntries(SCHEMA[m].fields.map((f) => [f.name, f.default]));

  /* ---------------------------------------------------------------- screens: route → tabs → blocks */
  const SCREENS = {
    homepage: { title: "Homepage", icon: "home", site: "/", desc: "The first thing visitors see: headline, introduction, buttons, and which sections appear.", tabs: [
      ["hero", "Hero", { single: ["headline", "tagline", "introduction", "roles", "projects_cta_label", "projects_cta_href", "contact_cta_label", "contact_cta_href"] }],
      ["availability", "Availability", { single: ["open_to_work", "availability_open", "availability_label", "availability_detail"] }],
      ["sections", "Sections", { list: "PortfolioSection", fixed: true, flag: "visible", sub: "heading", note: "Turn sections on or off and drag them into the order you want." }],
      ["announcement", "Announcement", { single: ["announcement_enabled", "announcement_text", "announcement_url"] }]] },
    highlights: { title: "Highlights & Roles", icon: "star", site: "/#opportunities", desc: "What you do best, and the roles you're looking for.", tabs: [
      ["highlights", "Highlights", { list: "PortfolioPillar", flag: "visible", sub: "body", add: "Add highlight" }],
      ["roles", "Roles", { list: "CareerOpportunity", flag: "visible", sub: "description", glyph: "icon", add: "Add role" }]] },
    about: { title: "About", icon: "user", site: "/#about", desc: "Your story and personal details.", tabs: [
      ["biography", "Biography", { single: ["name", "short_name", "initials", "profile_image_id", "biography", "location", "timezone"] }],
      ["timeline", "Timeline", { list: "JourneyEntry", sub: "body", cols: [["Period", (r) => esc(r.period)]], add: "Add entry" }],
      ["languages", "Languages", { list: "ProfileLanguage", flag: "visible", sub: "level", add: "Add language" }],
      ["interests", "Interests", { list: "ProfileInterest", flag: "visible", sub: "body", add: "Add interest" }],
      ["learning", "Learning now", { list: "LearningTopic", flag: "visible", sub: "body", add: "Add topic" }]] },
    skills: { title: "Skills & Expertise", icon: "layers", site: "/#skills", desc: "Skills in groups. Levels are words, not percentages.", tabs: [
      ["skills", "Skills", { list: "Skill", sub: "aliases", cols: [["Group", (r, x) => esc(x.groups[r.group_id] || "–")], ["Level", (r) => pill(r.level[0].toUpperCase() + r.level.slice(1), { strong: "ok", working: "info" }[r.level] || "")]], filter: ["group_id", "Group"], add: "Add skill",
        load: async () => ({ groups: Object.fromEntries((await list("SkillGroup")).map((g) => [g.id, g.label])) }), orderWithin: "group_id" }],
      ["groups", "Groups", { list: "SkillGroup", sub: "blurb", add: "Add group" }]] },
    experience: { title: "Experience", icon: "briefcase", site: "/#experience", desc: "Work and internships.", tabs: [["experience", "Experience", { list: "Experience", flag: "visible", sub: "role", cols: [["Period", (r) => esc(period(r.start_date, r.ongoing ? "" : r.end_date))]], add: "Add experience" }]] },
    education: { title: "Education", icon: "graduation", site: "/#education", desc: "Degrees and schools.", tabs: [["education", "Education", { list: "Education", sub: "credential", cols: [["Period", (r) => esc([r.start, r.ongoing ? "now" : r.end].filter(Boolean).join(" – "))]], add: "Add education" }]] },
    certifications: { title: "Certifications", icon: "award", site: "/#education", desc: "Certificates and achievements, with verification links where possible.", tabs: [
      ["certifications", "Certifications", { list: "Certification", flag: "visible", sub: "provider", cols: [["Period", (r) => esc([r.start, r.ongoing ? "now" : r.end].filter(Boolean).join(" – "))]], add: "Add certification" }],
      ["achievements", "Achievements", { list: "Achievement", flag: "visible", sub: "issuer", add: "Add achievement" }]] },
    navigation: { title: "Navigation & Footer", icon: "browser", site: "/", desc: "The header menu, social profiles and the footer.", tabs: [
      ["menu", "Menu", { list: "NavigationItem", flag: "visible", sub: "section_id", add: "Add menu item" }],
      ["social", "Social profiles", { list: "SocialLink", flag: "visible", sub: "url", add: "Add profile" }],
      ["footer", "Footer", { single: ["footer_text", "copyright_text"] }]] },
    seo: { title: "SEO & Metadata", icon: "globe", site: "/", desc: "How the site appears in search results and shared links.", tabs: [
      ["site", "Whole site", { single: ["site_title", "site_description", "default_social_image_id"], preview: true }],
      ["pages", "Per page", { list: "PageSEO", sub: "title", add: "Add page", note: "Overrides one page. Use its key: home, or a project's slug.", cols: [["Search engines", (r) => (r.noindex ? pill("Hidden", "warn") : pill("Listed", "ok"))]] }],
      ["tracking", "Verification", { single: ["google_site_verification", "bing_site_verification", "ga4_measurement_id"] }]] },
    settings: { title: "Website Settings", icon: "settings", site: "/", desc: "Contact details, brand files, appearance and site visibility.", tabs: [
      ["contact", "Contact details", { single: ["email", "phone", "show_phone", "resume_file"] }],
      ["brand", "Brand & appearance", { single: ["logo_image_id", "favicon_image_id", "brand_color", "accent_color", "default_theme", "reduced_motion"] }],
      ["visibility", "Site visibility", { maintenance: true }]] },
  };
  const month = (d) => (d ? new Date(`${d}T00:00:00Z`).toLocaleDateString("en-GB", { month: "short", year: "numeric", timeZone: "UTC" }) : "");
  const period = (a, b) => [month(a), b ? month(b) : a ? "now" : ""].filter(Boolean).join(" – ");

  for (const [key, def] of Object.entries(SCREENS)) {
    A.routes[key] = { title: def.title, icon: def.icon, crumb: (p) => def.tabs.length > 1 && def.tabs.find(([k]) => k === p[0])?.[1], async view(root, { params }) {
      await A.schema();
      const [tab, , block] = def.tabs.find(([k]) => k === params[0]) || def.tabs[0];
      root.innerHTML = `<div class="stack">${head({ title: def.title, desc: def.desc, actions: `<a class="btn" href="${def.site}" target="_blank" rel="noopener">${icon("external")}View on site</a>` })}
        ${def.tabs.length > 1 ? `<nav class="tabs" aria-label="${esc(def.title)}">${def.tabs.map(([k, t]) => `<a href="#/${key}/${k}"${k === tab ? ' aria-current="page"' : ""}>${esc(t)}</a>`).join("")}</nav>` : ""}<div data-block>${A.skeleton("block")}</div></div>`;
      const slot = $("[data-block]", root);
      if (block.maintenance) await maintenance(slot); else if (block.single) await single(slot, block); else await listing(slot, block);
    } };
  }

  /* ---------------------------------------------------------------- one-record form (parts of Website settings) */
  async function single(slot, b) {
    const { item } = await A.must(`content/${SITE}/1`);
    const f = A.forms.form(specs(SITE, b.single), item);
    const card = el(`<form class="card" novalidate><div class="savebar"><span class="savebar__state" data-state>No unsaved changes</span><button class="btn" type="button" data-undo disabled>Discard</button><button class="btn btn--primary" type="submit" disabled>Save</button></div></form>`);
    card.prepend(f.el);
    if (b.preview) card.prepend(searchPreview(f));
    slot.replaceChildren(card);
    const state = $("[data-state]", card), save = $("[type=submit]", card), undo = $("[data-undo]", card);
    const paint = () => { const d = f.dirty(); state.textContent = d ? "Unsaved changes" : "No unsaved changes"; state.classList.toggle("is-dirty", d); save.disabled = undo.disabled = !d; };
    card.addEventListener("input", () => setTimeout(paint)); card.addEventListener("change", () => setTimeout(paint)); setTimeout(paint, 60);
    A.guard = () => card.isConnected && f.dirty();
    undo.addEventListener("click", async () => { if (await A.forms.discard()) { f.clean(); single(slot, b).catch(A.oops); } });
    card.addEventListener("submit", async (e) => {
      e.preventDefault();
      const first = f.errors(f.check()); if (first) { A.forms.reveal(first); return; }
      const r = await A.run(save, () => A.api(`content/${SITE}/1`, { method: "PUT", body: { data: f.diff() } }));
      if (!r) return;
      if (!r.ok) { const c = f.errors(r.errors); if (c) A.forms.reveal(c); A.toast(r.message, { error: true }); return; }
      f.clean(); paint(); saved();
    });
  }
  function searchPreview(f) {
    const n = el('<div style="margin-bottom:18px"><p class="f__label" style="margin-bottom:6px">Search result preview</p><div class="linkbox"><strong data-t style="display:block;font-size:16px;color:var(--info)"></strong><span class="muted small" data-u></span><p data-d></p></div></div>');
    const paint = () => { const v = f.get(); $("[data-t]", n).textContent = v.site_title || "Site title"; $("[data-d]", n).textContent = (v.site_description || "No description yet.").slice(0, 160); $("[data-u]", n).textContent = location.host; };
    paint(); f.el.addEventListener("input", paint); return n;
  }

  /* ---------------------------------------------------------------- list screens */
  const views = {}; // search text and filter per list, kept while the panel is open
  async function listing(slot, b, parent = null) {
    const m = b.list, S = SCHEMA[m], key = parent ? "" : m, st = (views[key || A.uid()] ||= { q: "", f: "" });
    const hasOrder = S.fields.some((f) => f.name === "order"), extra = b.load ? await b.load() : {};
    let items = [];
    const load = async () => { items = await list(m, parent ? `?parent_col=${parent.fk}&parent_id=${parent.id}` : ""); };
    await load();
    const small = Boolean(parent);
    slot.innerHTML = `<div class="stack">${b.note ? `<p class="muted">${esc(b.note)}</p>` : ""}<div class="bar">${small ? `<h3>${esc(b.title)}</h3>` : A.search(st.q, `Search ${S.label_plural.toLowerCase().replace(/ys$/, "ies").replace(/ss$/, "s")}`)}
      ${b.flag && !small ? `<select class="in in--auto" data-f aria-label="Filter by visibility"><option value="">All</option><option value="1">Visible</option><option value="0">Hidden</option></select>` : ""}
      ${b.filter ? `<select class="in in--auto" data-f aria-label="${esc(b.filter[1])}"><option value="">All groups</option>${Object.entries(extra.groups).map(([k, t]) => `<option value="${k}">${esc(t)}</option>`).join("")}</select>` : ""}
      <span class="bar__grow"></span>${b.fixed ? "" : `<button class="btn ${small ? "btn--sm" : "btn--primary"}" type="button" data-add>${icon("plus")}${esc(b.add || "Add")}</button>`}</div><section class="card card--flush" data-out></section></div>`;
    const out = $("[data-out]", slot), sel = $("[data-f]", slot);
    if (sel) sel.value = st.f;
    const can = () => hasOrder && !st.q && (!st.f || (b.orderWithin && st.f)) && (!b.orderWithin || st.f || parent);
    const shown = () => items.filter((r) => (!st.f || (b.filter ? String(r[b.filter[0]]) === st.f : String(Number(r[b.flag])) === st.f)) && (!st.q || JSON.stringify(Object.values(r)).toLowerCase().includes(st.q.toLowerCase())));
    const paint = () => {
      const rows = shown(), order = can();
      out.innerHTML = table({ rows, attrs: (r) => `data-id="${r.id}"`,
        empty: items.length ? A.empty("Nothing matches", "Try another search or filter.", { ic: "search" }) : A.empty(`No ${S.label_plural.toLowerCase()} yet`, b.fixed ? "" : "What you add here appears on the site after you publish."),
        cols: [
          ...(order ? [{ h: "", sr: "Order", cls: "c-grip", r: () => `<button class="grip" type="button" data-grip tabindex="-1" aria-label="Drag to reorder">${icon("grip")}</button>` }] : []),
          { h: small ? "Item" : S.label, cls: "c-main", r: (r) => { const body = `<div><button class="tb__title" type="button" data-edit>${esc(titleOf(r))}</button>${b.sub && r[b.sub] ? `<span class="tb__sub">${esc(r[b.sub])}</span>` : ""}</div>`; return b.glyph || b.thumb ? `<div class="tb__lead">${b.thumb ? b.thumb(r) : `<span class="glyph">${siteIcon(r[b.glyph])}</span>`}${body}</div>` : body; } },
          ...(b.cols || []).map(([h, r, cls = ""]) => ({ h, cls, r: (x) => r(x, extra) })),
          ...(b.flag ? [{ h: "Visible", r: (r) => A.sw(r[b.flag], `${titleOf(r)} is visible`, "data-flag") }] : []),
          { h: "", cls: "c-acts", r: (r) => `<div><button class="ib" type="button" data-edit aria-label="Edit ${esc(titleOf(r))}" title="Edit">${icon("edit")}</button><button class="ib" type="button" data-more aria-haspopup="menu" aria-expanded="false" aria-label="More actions for ${esc(titleOf(r))}">${icon("more")}</button></div>` }] });
      const body = $("tbody", out);
      if (order && body) A.sortable(body, reorder);
    };
    const reorder = async (ids) => {
      try { await A.must(`content/${m}/reorder`, { method: "POST", body: { ids: ids.map(Number) } }); await load(); paint(); saved(); } catch (e) { A.oops(e); paint(); }
    };
    const rowOf = (n) => items.find((r) => r.id === +n.closest("[data-id]").dataset.id);
    const edit = (r) => {
      const values = r || { ...defaults(m), ...(b.filter && st.f ? { [b.filter[0]]: +st.f } : {}) };
      A.forms.editDrawer({ title: r ? `Edit ${titleOf(r)}` : b.add || `Add ${S.label.toLowerCase()}`, specs: specs(m, b.fields, parent ? [parent.fk] : []), values, saveLabel: r ? "Save" : "Add",
        save: (all, diff) => (r ? A.api(`content/${m}/${r.id}`, { method: "PUT", body: { data: diff } }) : A.api(`content/${m}`, { method: "POST", body: { data: { ...all, ...(parent ? { [parent.fk]: parent.id } : {}) } } })),
        done: async () => { saved(); await load().catch(A.oops); paint(); } });
    };
    const del = async (r) => {
      const kids = S.children.filter((c) => c.on_delete === "cascade").length;
      if (!(await A.confirmBox({ title: `Delete “${titleOf(r)}”?`, text: `It leaves the site at the next publish.${kids ? " Everything inside it is deleted too." : ""} This can't be undone.`, ok: "Delete", danger: true }))) return;
      try { await A.must(`content/${m}/${r.id}`, { method: "DELETE" }); await load(); paint(); A.toast("Deleted. Publish to update the website."); A.pulse(); } catch (e) { A.oops(e); }
    };
    on(slot, "click", "[data-add]", () => edit(null));
    on(out, "click", "[data-edit]", (n) => { const r = rowOf(n); if (b.open) A.go(`${b.open}/${r.id}`); else edit(r); });
    on(out, "click", "[data-flag]", async (n) => {
      const r = rowOf(n), v = !r[b.flag]; n.disabled = true;
      try { await A.must(`content/${m}/${r.id}`, { method: "PUT", body: { data: { [b.flag]: v } } }); r[b.flag] = v; n.setAttribute("aria-checked", String(v)); saved(); } catch (e) { A.oops(e); } finally { n.disabled = false; }
    });
    on(out, "click", "[data-more]", (n) => {
      const r = rowOf(n), ids = shown().map((x) => x.id), i = ids.indexOf(r.id), link = b.link?.(r);
      A.menu(n, [{ label: "Edit", icon: "edit", act: () => $("[data-edit]", n.closest("tr")).click() },
        link && { label: "View on site", icon: "external", href: link, blank: true },
        ...(can() ? [{ label: "Move up", icon: "up", disabled: !i, act: () => reorder(A.move(ids, r.id, -1)) }, { label: "Move down", icon: "down", disabled: i === ids.length - 1, act: () => reorder(A.move(ids, r.id, 1)) }] : []),
        ...(b.fixed ? [] : ["-", { label: "Delete", icon: "trash", danger: true, act: () => del(r) }])]);
    });
    if (!small) $("[data-q]", slot).addEventListener("input", A.debounce((e) => { st.q = e.target.value.trim(); paint(); }));
    sel?.addEventListener("change", () => { st.f = sel.value; paint(); });
    paint();
    return { add: () => edit(null) };
  }

  /* ---------------------------------------------------------------- projects: list and full-page editor */
  const STATUS = { live: "ok", "in-progress": "warn", concept: "info" };
  const choice = (m, f, v) => field(m, f).choices.find(([k]) => k === v)?.[1] || v;
  const SECTIONS = [
    ["basics", "Basics", ["title", "short_title", "slug", "category", "kind", "role", "tagline", "year", "started_on", "completed_on", "stack", "description"]],
    ["story", "Case study", ["problem", "approach", "architecture", "implementation", "challenges", "outcome", "limitations"]],
    ["results", "Results", ["highlights", "metrics", "pipeline", "results_table"]],
    ["media", "Images & links", ["cover", "gallery"]],
    ["seo", "SEO", ["seo_title", "seo_description", "canonical_url", "noindex"]],
  ];
  const SIDE = ["published", "featured", "is_research", "placeholder", "status"];
  A.routes.projects = { title: "Projects", icon: "folder", crumb: (p) => p[0] && (p[0] === "new" ? "New project" : "Edit project"), async view(root, { params }) {
    await A.schema();
    if (params[0]) { await projectEditor(root, params[0], params[1]); return; }
    root.innerHTML = `<div class="stack">${head({ title: "Projects", desc: "Projects and their case studies. Featured projects lead the homepage.", actions: `<a class="btn" href="/#work" target="_blank" rel="noopener">${icon("external")}View on site</a>` })}<div data-block>${A.skeleton("block")}</div></div>`;
    await listing($("[data-block]", root), { list: "Project", flag: "published", sub: "tagline", open: "projects", add: "Add project", link: (r) => (r.published ? `/work/${r.slug}/` : ""),
      thumb: (r) => (r.cover ? `<img class="thumb" alt="" loading="lazy" src="${esc(A.media.src(r.cover))}">` : `<span class="thumb">${icon("folder")}</span>`),
      cols: [["Type", (r) => esc(choice("Project", "kind", r.kind)), "only-l"], ["Status", (r) => `<span class="pills">${pill(choice("Project", "status", r.status), STATUS[r.status])}${r.featured ? pill("Featured", "accent") : ""}</span>`]] });
    // Adding a project opens the full editor rather than the drawer.
    $("[data-add]", root).replaceWith(el(`<a class="btn btn--primary" href="#/projects/new">${icon("plus")}Add project</a>`));
  } };

  async function projectEditor(root, id, tab) {
    const isNew = id === "new", item = isNew ? { ...defaults("Project"), published: false } : (await A.must(`content/Project/${id}`)).item;
    const f = A.forms.form([...SECTIONS.flatMap(([, , names]) => names), ...SIDE].map((n) => spec("Project", n)).filter(Boolean), item);
    const by = Object.fromEntries(f.fields.map((x) => [x.name, x.el]));
    root.innerHTML = `<div class="stack">${head({ title: isNew ? "New project" : item.short_title || item.title, desc: isNew ? "It stays hidden until you turn on “Published” and publish the site." : "", actions: `<a class="btn" href="#/projects">${icon("left")}All projects</a><button class="btn" type="button" data-preview>${icon("eye")}Preview</button>` })}
      <div class="editor"><form class="card" novalidate><div class="tabs" role="tablist" aria-label="Project" style="margin:-4px 0 18px">${SECTIONS.map(([k, t]) => `<button type="button" role="tab" id="t-${k}" aria-controls="p-${k}" data-tab="${k}">${esc(t)}</button>`).join("")}</div>
        ${SECTIONS.map(([k]) => `<div role="tabpanel" id="p-${k}" aria-labelledby="t-${k}" data-panel="${k}"><div class="fields"></div></div>`).join("")}
        <div class="savebar"><span class="savebar__state" data-state></span><button class="btn btn--primary" type="submit">${isNew ? "Create project" : "Save"}</button></div></form>
      <aside class="editor__side"><section class="card"><div class="card__head"><h2>Visibility</h2></div><div class="fields" data-side-fields></div></section>
        ${isNew ? "" : `<section class="card"><ul class="rows">${item.published ? `<li><a class="rows__go" href="/work/${esc(item.slug)}/" target="_blank" rel="noopener">${icon("external")}<span>View live page</span></a></li>` : ""}<li><button class="link" type="button" data-del style="color:var(--bad)">Delete project</button></li></ul></section>`}</aside></div></div>`;
    const formEl = $("form", root);
    SECTIONS.forEach(([k, , names]) => $(`[data-panel="${k}"] .fields`, root).append(...names.map((n) => by[n]).filter(Boolean)));
    $("[data-side-fields]", root).append(...SIDE.map((n) => by[n]).filter(Boolean));
    const media = $('[data-panel="media"]', root);
    if (isNew) media.append(el('<p class="muted" style="margin-top:16px">Create the project first, then add gallery images and links.</p>'));
    else {
      for (const c of [
        { list: "ProjectImage", title: "Gallery images", add: "Add image", sub: "caption", cols: [], thumb: (r) => `<img class="thumb" alt="" loading="lazy" data-asset="${r.asset_id}">` },
        { list: "ProjectLink", title: "Links", add: "Add link", sub: "url" }]) {
        const s = el('<div style="margin-top:22px"></div>'); media.append(s);
        await listing(s, c, { fk: "project_id", id: item.id });
      }
      const thumbs = () => $$("img[data-asset]:not([src])", media).forEach(async (i) => { const a = await A.media.find(+i.dataset.asset).catch(() => null); if (a) { i.src = A.media.src(a.file); const t = $(".tb__title", i.parentNode); if (/^#\d+$/.test(t.textContent)) t.textContent = a.title; } });
      thumbs(); new MutationObserver(thumbs).observe(media, { childList: true, subtree: true });
    }
    const tabs = $$("[data-tab]", root);
    const open = (k) => { tabs.forEach((t) => { const on1 = t.dataset.tab === k; t.setAttribute("aria-selected", String(on1)); t.tabIndex = on1 ? 0 : -1; $(`[data-panel="${t.dataset.tab}"]`, root).hidden = !on1; }); };
    open(SECTIONS.some(([k]) => k === tab) ? tab : "basics");
    on(root, "click", "[data-tab]", (t) => open(t.dataset.tab));
    on(root, "keydown", "[data-tab]", (t, e) => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (d) { const n = tabs[(tabs.indexOf(t) + d + tabs.length) % tabs.length]; open(n.dataset.tab); n.focus(); } });
    const state = $("[data-state]", root), paint = () => { const d = f.dirty(); state.textContent = d ? "Unsaved changes" : "No unsaved changes"; state.classList.toggle("is-dirty", d); };
    root.addEventListener("input", () => setTimeout(paint)); root.addEventListener("change", () => setTimeout(paint)); setTimeout(paint, 60);
    A.guard = () => formEl.isConnected && f.dirty();
    if (isNew) by.title.addEventListener("input", () => { const s = $("input", by.slug); if (!s.dataset.own) s.value = $("input", by.title).value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60); });
    if (isNew) by.slug.addEventListener("input", (e) => { if (e.isTrusted) e.target.dataset.own = "1"; });
    const showErrors = (map) => { const c = f.errors(map); if (!c) return false; const p = c.closest("[data-panel]"); if (p) open(p.dataset.panel); A.forms.reveal(c); return true; };
    formEl.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (showErrors(f.check())) { A.toast("Some fields need attention.", { error: true }); return; }
      const r = await A.run($("[type=submit]", formEl), () => (isNew ? A.api("content/Project", { method: "POST", body: { data: f.get() } }) : A.api(`content/Project/${item.id}`, { method: "PUT", body: { data: f.diff() } })));
      if (!r) return;
      if (!r.ok) { showErrors(r.errors || {}); A.toast(r.message, { error: true }); return; }
      f.clean(); paint(); saved();
      if (isNew) { A.guard = null; A.go(`projects/${r.item.id}`); }
    });
    on(root, "click", "[data-del]", async () => {
      if (!(await A.confirmBox({ title: `Delete “${item.title}”?`, text: "The project, its links and gallery entries are deleted, and its page leaves the site at the next publish. This can't be undone.", ok: "Delete project", danger: true }))) return;
      try { await A.must(`content/Project/${item.id}`, { method: "DELETE" }); A.guard = null; A.toast("Project deleted. Publish to update the website."); A.pulse(); A.go("projects"); } catch (x) { A.oops(x); }
    });
    on(root, "click", "[data-preview]", () => preview(f.get()));
  }
  /** What the case study says, before publishing. Text only; the published page has the site's own layout. */
  function preview(v) {
    const part = (t, x) => (x ? `<div class="mail__block"><h3>${t}</h3><p class="prose">${esc(x)}</p></div>` : "");
    A.dialog({ title: "Draft preview", size: "l", body: `<p class="muted small" style="margin-bottom:14px">Content check only, including unsaved edits. The published page uses the website's own design.</p>
      ${v.cover ? `<img class="mview__img" alt="" src="${esc(A.media.src(v.cover))}" style="margin-bottom:16px">` : ""}<h1 style="font:600 28px/1.15 var(--serif)">${esc(v.title || "Untitled project")}</h1><p>${esc(v.tagline)}</p><p class="pills" style="margin:10px 0">${v.stack.split(",").map((s) => s.trim()).filter(Boolean).map((s) => pill(s)).join("")}</p>
      ${part("Overview", v.description)}${v.highlights.length ? `<div class="mail__block"><h3>Highlights</h3><ul style="list-style:disc;padding-left:18px">${v.highlights.map((h) => `<li>${esc(h)}</li>`).join("")}</ul></div>` : ""}
      ${v.metrics.length ? `<div class="metrics" style="margin:16px 0">${v.metrics.map((m) => A.metric({ label: m.label, value: esc(m.value), note: esc(m.note) })).join("")}</div>` : ""}
      ${part("Problem", v.problem)}${part("Approach", v.approach)}${part("Architecture", v.architecture)}${part("Implementation", v.implementation)}${part("Challenges", v.challenges)}${part("Outcome", v.outcome)}${part("Limitations", v.limitations)}` });
  }

  /* ---------------------------------------------------------------- site visibility */
  async function maintenance(slot) {
    const d = await A.must("site/maintenance"), owner = A.me.role === "owner";
    slot.innerHTML = `<section class="card"><div class="card__head"><h2>The website is ${d.on ? "offline" : "online"}</h2>${d.on ? pill("Offline", "bad", "eyeoff") : pill("Online", "ok", "check")}<p>Takes effect within about 30 seconds, without publishing. While offline, visitors see a short “back soon” page. This admin panel keeps working.</p></div>
      <label class="f"><span class="f__label">Message for visitors</span><input class="in" data-msg maxlength="300" value="${esc(d.message)}" placeholder="The site is being updated and will be back shortly."${owner ? "" : " disabled"}></label>
      <div class="acts" style="margin-top:16px"><button class="btn ${d.on ? "btn--primary" : "btn--danger"}" type="button" data-toggle${owner ? "" : " disabled"}>${d.on ? "Bring the website back online" : "Take the website offline"}</button>${owner ? "" : '<span class="muted">Only the owner can change this.</span>'}</div></section>`;
    $("[data-toggle]", slot).addEventListener("click", async (e) => {
      if (!d.on && !(await A.confirmBox({ title: "Take the website offline?", text: "Visitors see a maintenance page until you switch it back.", ok: "Take offline", danger: true }))) return;
      const r = await A.run(e.target, () => A.must("site/maintenance", { method: "POST", body: { on: !d.on, message: $("[data-msg]", slot).value } }));
      if (r) { A.toast(r.on ? "The website is offline." : "The website is back online."); maintenance(slot).catch(A.oops); }
    });
  }
})();
