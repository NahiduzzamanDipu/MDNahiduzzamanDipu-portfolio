/* Freelancing: overview, services, project portfolio, client reviews. Stored in Workers KV; changes are live at once, no publish. */
(() => {
  "use strict";
  const A = window.Admin;
  const { $, $$, esc, on, fmt, plural, icon, siteIcon, pill, head, metric, table } = A;
  const PAGE = "/freelancing/";

  /* KV can return the previous version for up to a minute after a write, so recent edits win over what a reload says. */
  function records(area) {
    const recent = new Map(), fresh = () => { for (const [k, v] of recent) if (Date.now() - v.at > 90000) recent.delete(k); };
    return {
      items: [],
      async load() {
        const items = (await A.must(`freelance/${area}`)).items; fresh();
        const mine = (x) => { const r = recent.get(x.id)?.item; return r && !(x.email_verified && !r.email_verified) ? r : x; }; // a confirmation by the reviewer is newer than my edit
        this.items = items.filter((x) => recent.get(x.id)?.item !== null).map(mine);
        return this.items;
      },
      put(item) { recent.set(item.id, { item, at: Date.now() }); this.items = this.items.map((x) => (x.id === item.id ? item : x)); },
      drop(id) { recent.set(id, { item: null, at: Date.now() }); this.items = this.items.filter((x) => x.id !== id); },
    };
  }
  A.reviews = records("reviews"); A.inquiries = records("inquiries");
  let OPT = null;
  A.freelanceOptions = async () => (OPT ||= await A.must("freelance/options"));

  let cat = null, source = "", loadedAt = 0;
  async function catalog(force) {
    if (!cat || force || Date.now() - loadedAt > 120000) { const d = await A.must("freelance/catalog"); cat = d.catalog; source = d.source; loadedAt = Date.now(); }
    return cat;
  }
  /** change(copy) edits a copy of the whole catalog, which is then saved in one request. */
  async function store(change) {
    const next = structuredClone(await catalog()); change(next);
    const d = await A.api("freelance/catalog", { method: "PUT", body: { projects: next.projects, services: next.services } });
    if (d.ok) { cat = d.catalog; source = "admin"; loadedAt = Date.now(); }
    return d;
  }
  const viewBtn = (hash = "") => `<a class="btn" href="${PAGE}${hash}" target="_blank" rel="noopener">${icon("external")}View page</a>`;
  const isOn = (x) => x.visible !== false;

  /* ---------------------------------------------------------------- overview */
  A.routes.freelancing = { title: "Freelancing Overview", icon: "compass", async view(root) {
    const [c, reviews, inquiries, opt] = await Promise.all([catalog(true), A.reviews.load(), A.inquiries.load(), A.freelanceOptions()]);
    const pub = reviews.filter((r) => r.status === "approved" && r.email_verified), wait = reviews.filter((r) => r.status === "pending"), n = (s) => inquiries.filter((q) => q.status === s).length;
    root.innerHTML = `<div class="stack">${head({ title: "Freelancing", desc: "Services, project portfolio, reviews and inquiries. Changes here are live at once.", actions: viewBtn() })}
      <div class="metrics">
        ${metric({ label: "New inquiries", ic: "briefcase", href: "#/inquiries", value: fmt(n("new")), note: `${fmt(inquiries.length)} in total` })}
        ${metric({ label: "Reviews waiting", ic: "star", href: "#/reviews", value: fmt(wait.length), note: `${fmt(pub.length)} published` })}
        ${metric({ label: "Services", ic: "wrench", href: "#/services", value: fmt(c.services.filter(isOn).length), note: `${fmt(c.services.length - c.services.filter(isOn).length)} hidden` })}
        ${metric({ label: "Portfolio projects", ic: "folder", href: "#/portfolio", value: fmt(c.projects.filter(isOn).length), note: `${fmt(c.projects.length - c.projects.filter(isOn).length)} hidden` })}
      </div>
      <div class="grid g2">
        <section class="card"><div class="card__head"><h2>Inquiry pipeline</h2><a class="link" href="#/inquiries">All inquiries</a></div>${A.charts.bars([["New", n("new")], ["Contacted", n("contacted")], ["Converted", n("converted")], ["Closed", n("closed")]].map(([label, sessions]) => ({ label, sessions })))}</section>
        <section class="card"><div class="card__head"><h2>Latest inquiries</h2></div><ul class="rows">${inquiries.slice(0, 5).map((q) => `<li><a class="rows__go" href="#/inquiries/${esc(q.id)}"><span class="rows__main"><strong>${esc(q.name)}</strong><span class="muted small">${esc(opt.project_types[q.project_type] || q.project_type)}</span></span></a><time class="muted small">${esc(A.ago(q.created))}</time></li>`).join("") || '<li class="muted">No inquiries yet. They arrive from the form on the freelancing page.</li>'}</ul></section>
      </div>
      <section class="card"><div class="card__head"><h2>Page content</h2></div><div class="bar"><p class="muted" style="flex:1 1 260px">${source === "admin" ? `The page shows your saved version${c.updated ? `, last changed ${esc(A.ago(c.updated))}` : ""}.` : "The page shows the starting content from the site's code. Your first edit creates your own version."}</p>${source === "admin" ? '<button class="btn" type="button" data-reset>Reset to starting content</button>' : ""}</div></section></div>`;
    on(root, "click", "[data-reset]", async (b) => {
      if (!(await A.confirmBox({ title: "Reset services and projects?", text: "All your edits to freelancing services and portfolio projects are replaced by the starting content, live at once. Reviews and inquiries stay. This can't be undone.", ok: "Reset", danger: true }))) return;
      const d = await A.run(b, () => A.must("freelance/catalog/reset", { method: "POST" }));
      if (d) { cat = d.catalog; source = "default"; A.toast("Back to the starting content."); A.refresh(); }
    });
  } };

  /* ---------------------------------------------------------------- services and portfolio share one list screen */
  const seen = { services: { q: "", f: "" }, projects: { q: "", f: "" } };
  async function catalogList(root, kind, o) {
    await Promise.all([catalog(true), A.freelanceOptions()]);
    const st = seen[kind], name = (x) => x.title || x.name;
    root.innerHTML = `<div class="stack">${head({ title: o.title, desc: o.desc, actions: `${viewBtn(o.hash)}<button class="btn btn--primary" type="button" data-add>${icon("plus")}${o.add}</button>` })}
      <div class="bar">${A.search(st.q, `Search ${o.many}`)}<select class="in in--auto" data-f aria-label="Filter">${o.filters().map(([v, t]) => `<option value="${v}">${esc(t)}</option>`).join("")}</select></div><section class="card card--flush" data-out></section></div>`;
    const out = $("[data-out]", root), sel = $("[data-f]", root); sel.value = st.f;
    const shown = () => cat[kind].filter((x) => (!st.f || (st.f === "on" ? isOn(x) : st.f === "off" ? !isOn(x) : x.group === st.f)) && (!st.q || JSON.stringify(x).toLowerCase().includes(st.q.toLowerCase())));
    const paint = () => {
      const order = !st.q && !st.f;
      out.innerHTML = table({ rows: shown(), attrs: (x) => `data-id="${esc(x.slug)}"`, empty: cat[kind].length ? A.empty("Nothing matches", "Try another search or filter.", { ic: "search" }) : A.empty(`No ${o.many} yet`, "Add the first one. It goes live as soon as it's visible.", { ic: "folder" }), cols: [
        ...(order ? [{ h: "", sr: "Order", cls: "c-grip", r: () => `<button class="grip" type="button" data-grip tabindex="-1" aria-label="Drag to reorder">${icon("grip")}</button>` }] : []),
        { h: o.one, cls: "c-main", r: (x) => `<div class="tb__lead">${o.lead(x)}<div><button class="tb__title" type="button" data-edit>${esc(name(x))}</button><span class="tb__sub">${esc(o.sub(x))}</span></div></div>` },
        ...o.cols, { h: "Visible", r: (x) => A.sw(isOn(x), `${name(x)} is visible`, "data-flag") },
        { h: "", cls: "c-acts", r: (x) => `<div><button class="ib" type="button" data-edit aria-label="Edit ${esc(name(x))}" title="Edit">${icon("edit")}</button><button class="ib" type="button" data-more aria-haspopup="menu" aria-expanded="false" aria-label="More actions for ${esc(name(x))}">${icon("more")}</button></div>` }] });
      const body = $("tbody", out); if (order && body) A.sortable(body, reorder);
    };
    const slug = (n) => n.closest("[data-id]").dataset.id, find = (s) => cat[kind].find((x) => x.slug === s);
    const commit = async (change, text) => { try { const d = await store(change); if (!d.ok) throw d; A.toast(text); return true; } catch (e) { A.oops(e); return false; } finally { paint(); } };
    const reorder = (ids) => commit((c) => { c[kind] = ids.map((s) => c[kind].find((x) => x.slug === s)); }, "Order saved. It's live.");
    const edit = (x) => A.forms.editDrawer({ title: x ? `Edit ${name(x)}` : o.add, specs: o.specs(x), values: x ? { ...x, visible: isOn(x) } : o.blank, saveLabel: x ? "Save" : "Add",
      save: (all) => store((c) => { if (x) c[kind] = c[kind].map((y) => (y.slug === x.slug ? { ...y, ...all } : y)); else c[kind].push(all); }), done: () => { paint(); A.toast("Saved. It's live."); } });
    on(root, "click", "[data-add]", () => edit(null));
    on(out, "click", "[data-edit]", (n) => edit(find(slug(n))));
    on(out, "click", "[data-flag]", (n) => { const s = slug(n), v = !isOn(find(s)); n.disabled = true; commit((c) => { c[kind].find((x) => x.slug === s).visible = v; }, v ? "Now visible on the freelancing page." : "Hidden from the freelancing page."); });
    on(out, "click", "[data-more]", (n) => {
      const s = slug(n), x = find(s), ids = cat[kind].map((y) => y.slug), i = ids.indexOf(s), order = !st.q && !st.f;
      A.menu(n, [{ label: "Edit", icon: "edit", act: () => edit(x) }, isOn(x) && { label: "View on page", icon: "external", href: `${PAGE}#${o.anchor}-${s}`, blank: true },
        ...(order ? [{ label: "Move up", icon: "up", disabled: !i, act: () => reorder(A.move(ids, s, -1)) }, { label: "Move down", icon: "down", disabled: i === ids.length - 1, act: () => reorder(A.move(ids, s, 1)) }] : []), "-",
        { label: "Delete", icon: "trash", danger: true, act: async () => { if (await A.confirmBox({ title: `Delete “${name(x)}”?`, text: "It leaves the freelancing page at once. This can't be undone. To keep it for later, hide it instead.", ok: "Delete", danger: true })) commit((c) => { c[kind] = c[kind].filter((y) => y.slug !== s); }, "Deleted."); } }]);
    });
    $("[data-q]", root).addEventListener("input", A.debounce((e) => { st.q = e.target.value.trim(); paint(); }));
    sel.addEventListener("change", () => { st.f = sel.value; paint(); });
    paint();
  }

  A.routes.services = { title: "Services", icon: "wrench", view: (root) => catalogList(root, "services", {
    title: "Services", one: "Service", many: "services", add: "Add service", anchor: "service", hash: "#services", desc: "What clients can hire you for. Shown on the freelancing page and live at once.",
    filters: () => [["", "All services"], ["on", "Visible"], ["off", "Hidden"]],
    lead: (s) => `<span class="glyph">${siteIcon(s.icon || OPT.default_icons[s.slug] || "code")}</span>`, sub: (s) => s.summary,
    cols: [{ h: "Technologies", r: (s) => `<span class="pills">${(s.tech || []).slice(0, 3).map((t) => pill(t)).join("")}${(s.tech || []).length > 3 ? pill(`+${s.tech.length - 3}`) : ""}</span>` }],
    blank: { visible: false, offers: [], delivers: [], tech: [], cta: "Discuss Project" },
    specs: (s) => [
      { name: "title", label: "Title", type: "text", required: true, max: 120 }, { name: "cta", label: "Button text", type: "text", max: 60 },
      { name: "summary", label: "Description", type: "textarea", rows: 3, max: 800, help: "Two short lines read best on the card." },
      { name: "icon", label: "Icon", type: "icon", icons: OPT.icons, auto: OPT.default_icons[s?.slug] || "code" },
      { name: "tech", label: "Technologies", type: "tags", array: true, help: "The first four show on the card." },
      { name: "offers", label: "What I build", type: "lines", help: "One per line." }, { name: "delivers", label: "What you receive", type: "lines", help: "One per line." },
      { name: "slug", label: "Slug", type: "text", max: 60, help: "Links the card to the matching project type in the inquiry form. Leave it as it is unless you know why." }, { name: "visible", label: "Show on the page", type: "switch" }],
  }) };

  const STATUS = { completed: "ok", active: "info", "in-development": "warn", maintenance: "" };
  A.routes.portfolio = { title: "Project Portfolio", icon: "layers", view: (root) => catalogList(root, "projects", {
    title: "Project portfolio", one: "Project", many: "projects", add: "Add project", anchor: "project", hash: "#work", desc: "The project cards on the freelancing page. Live at once.",
    filters: () => [["", "All projects"], ...Object.entries(OPT.groups), ["on", "Visible"], ["off", "Hidden"]],
    lead: (p) => (p.images?.[0] ? `<img class="thumb" alt="" loading="lazy" src="${esc(p.images[0].src)}">` : `<span class="thumb">${icon("image")}</span>`), sub: (p) => p.brief || p.overview,
    cols: [{ h: "Category", r: (p) => esc(OPT.groups[p.group] || p.group) }, { h: "Status", r: (p) => pill(OPT.statuses[p.status] || p.status, STATUS[p.status]) }],
    blank: { group: "completed", status: "completed", visible: false, images: [], stack: [] },
    specs: () => [
      { name: "name", label: "Project name", type: "text", required: true, max: 120 }, { name: "slug", label: "Slug", type: "text", max: 60, help: "Leave empty to create it from the name." },
      { name: "group", label: "Category", type: "select", required: true, options: Object.entries(OPT.groups) }, { name: "status", label: "Status", type: "select", required: true, options: Object.entries(OPT.statuses) },
      { name: "brief", label: "Card description", type: "textarea", rows: 2, max: 170 },
      { name: "images", label: "Screenshots", type: "shots" }, { name: "stack", label: "Technologies", type: "tags", array: true, help: "The first four show on the card." },
      { name: "overview", label: "Overview", type: "textarea", rows: 4, max: 1500 }, { name: "features", label: "Built so far", type: "lines", help: "One per line." }, { name: "building", label: "In development", type: "lines", help: "One per line." },
      { name: "objectives", label: "Objectives", type: "lines", help: "One per line." }, { name: "problems", label: "Problems solved", type: "lines", help: "One per line." },
      { name: "kind", label: "Where it came from", type: "text", max: 60 }, { name: "client", label: "Client", type: "text", max: 120, help: "Only if confirmed and permitted." },
      { name: "year", label: "Year", type: "text", max: 20 }, { name: "timeline", label: "Timeline", type: "text", max: 120 }, { name: "progress", label: "Progress", type: "text", max: 160, help: "Only real data." }, { name: "expected", label: "Expected completion", type: "text", max: 80, help: "Only if confirmed." },
      { name: "live", label: "Live address", type: "url" }, { name: "live_label", label: "Live link text", type: "text", max: 60 }, { name: "github", label: "GitHub address", type: "url", help: "Public repositories only." }, { name: "case_study", label: "Case study", type: "url", help: "For example /work/turfbari/" },
      { name: "featured", label: "Featured", type: "switch" }, { name: "visible", label: "Show on the page", type: "switch" }],
  }) };

  /* ---------------------------------------------------------------- reviews */
  const RSTAT = { pending: ["Waiting for approval", "warn"], unverified: ["Email not confirmed", ""], approved: ["Published", "ok"], hidden: ["Hidden", ""], rejected: ["Rejected", "bad"], spam: ["Spam", "bad"] };
  const stars = (n) => `<span class="stars" role="img" aria-label="${n} out of 5">${"★".repeat(n)}<i>${"★".repeat(5 - n)}</i></span>`;
  const DONE = { approve: "Published. It's live on the freelancing page.", reject: "Review rejected.", hide: "Hidden from the page.", spam: "Marked as spam.", feature: "Featured on the page.", unfeature: "No longer featured.", "verified-client": "Marked as a verified client.", "not-verified-client": "Verified client mark removed.", delete: "Review deleted." };
  const rs = { q: "", f: "", stars: "" };
  A.routes.reviews = { title: "Client Reviews", icon: "star", async view(root) {
    await A.reviews.load();
    root.innerHTML = `<div class="stack">${head({ title: "Client reviews", desc: "Nothing is public until you approve it, and only after the reviewer confirms their email address.", actions: viewBtn("#reviews") })}
      <section class="card" data-sum></section><div class="bar" data-tabs></div><div class="bar">${A.search(rs.q, "Search reviews")}<select class="in in--auto" data-stars aria-label="Rating"><option value="">Any rating</option>${[5, 4, 3, 2, 1].map((n) => `<option value="${n}">${n} star${n > 1 ? "s" : ""}</option>`).join("")}</select></div><section class="card card--flush" data-out></section></div>`;
    $("[data-stars]", root).value = rs.stars;
    const paint = () => {
      const all = A.reviews.items, pub = all.filter((r) => r.status === "approved" && r.email_verified), n = (k) => all.filter((r) => r.status === k).length;
      const avg = pub.length ? pub.reduce((s, r) => s + r.rating, 0) / pub.length : 0;
      $("[data-sum]", root).innerHTML = pub.length ? `<div class="rating"><div class="rating__avg"><strong>${avg.toFixed(1)}</strong>${stars(Math.round(avg))}<p class="muted small">${plural(pub.length, "published review")}</p></div><ul class="dist">${[5, 4, 3, 2, 1].map((s) => { const c = pub.filter((r) => r.rating === s).length; return `<li><span>${s}</span><i style="--w:${(c / pub.length) * 100}%"></i><span>${c}</span></li>`; }).join("")}</ul></div>`
        : `<p class="muted">No published reviews yet. The average rating appears here once you approve the first one.</p>`;
      $("[data-tabs]", root).innerHTML = A.seg("f", [["", "All", all.length], ...Object.entries(RSTAT).filter(([k]) => n(k) || ["pending", "approved"].includes(k)).map(([k, [t]]) => [k, t, n(k)])], rs.f, "Status");
      const rows = all.filter((r) => (!rs.f || r.status === rs.f) && (!rs.stars || String(r.rating) === rs.stars) && (!rs.q || [r.name, r.email, r.title, r.body, r.service].join(" ").toLowerCase().includes(rs.q.toLowerCase())));
      $("[data-out]", root).innerHTML = rows.map(card).join("") || (all.length ? A.empty("No reviews match", "Try another filter.", { ic: "search" }) : A.empty("No reviews yet", "Clients can leave one from the freelancing page. You'll get an email when they do.", { ic: "star" }));
    };
    const card = (r) => {
      const [t, tone] = RSTAT[r.status] || [r.status, ""], b = (act, text, ic, cls = "", dis = "") => `<button class="btn btn--sm ${cls}" type="button" data-act="${act}"${dis ? ` disabled title="${esc(dis)}"` : ""}>${icon(ic)}${text}</button>`;
      return `<article class="rev" data-id="${esc(r.id)}"><div class="rev__top">${stars(r.rating)}${r.status === "unverified" ? "" : pill(t, tone)}${pill(r.email_verified ? "Email confirmed" : "Email not confirmed", r.email_verified ? "ok" : "warn", r.email_verified ? "check" : "mail")}${r.verified_client ? pill("Verified client", "info", "shield") : ""}${r.featured ? pill("Featured", "accent") : ""}<time datetime="${esc(r.created)}">${esc(A.when(r.created))}</time></div>
        <div><h3>${esc(r.title)}</h3><p class="prose">${esc(r.body)}</p></div>
        <p class="small muted"><strong>${esc(r.name)}</strong>, <a href="mailto:${esc(r.email)}">${esc(r.email)}</a>. ${esc(r.service)}${r.project_info ? `. ${esc(r.project_info)}` : ""}</p><div data-link></div>
        <div class="acts">${r.status === "approved" ? b("hide", "Hide", "eyeoff") : b("approve", "Approve", "check", "btn--primary", r.email_verified ? "" : "Waiting for the reviewer to confirm their email")}${["rejected", "approved"].includes(r.status) ? "" : b("reject", "Reject", "close")}<button class="btn btn--sm btn--quiet" type="button" data-more aria-haspopup="menu" aria-expanded="false">${icon("more")}More</button></div></article>`;
    };
    const act = async (id, action, btn) => {
      const r = A.reviews.items.find((x) => x.id === id);
      if (action === "delete" && !(await A.confirmBox({ title: "Delete this review?", text: `${r.name}'s review is removed permanently. To keep a record, reject or hide it instead.`, ok: "Delete", danger: true }))) return;
      const d = await A.run(btn, () => A.must(`freelance/reviews/${encodeURIComponent(id)}`, { method: "POST", body: { action } }));
      if (!d) return;
      if (d.deleted) A.reviews.drop(id); else A.reviews.put(d.item);
      paint(); A.pulse(true);
      if (!d.link) { A.toast(DONE[action]); return; }
      const body = `Hi ${r.name},\n\nThank you for your review. Please confirm it's yours by opening this link (valid 7 days):\n${d.link}\n\nThanks,\nDipu`;
      const slot = $(`[data-id="${CSS.escape(id)}"] [data-link]`, root);
      slot.innerHTML = `<div class="linkbox">${esc(d.link)}</div><p class="muted small" style="margin:6px 0">Send this to the reviewer. Earlier links no longer work.</p><div class="acts"><a class="btn btn--sm btn--primary" href="mailto:${esc(r.email)}?subject=${encodeURIComponent("Please confirm your review")}&body=${encodeURIComponent(body)}">${icon("mail")}Send from your email</a><button class="btn btn--sm" type="button" data-copy>${icon("copy")}Copy link</button></div>`;
      $("[data-copy]", slot).onclick = () => A.copy(d.link);
    };
    const idOf = (n) => n.closest("[data-id]").dataset.id;
    on(root, "click", "[data-act]", (b) => act(idOf(b), b.dataset.act, b));
    on(root, "click", "[data-more]", (b) => {
      const id = idOf(b), r = A.reviews.items.find((x) => x.id === id), go = (a) => () => act(id, a, b);
      A.menu(b, [r.status === "approved" && { label: r.featured ? "Stop featuring" : "Feature", icon: "star", act: go(r.featured ? "unfeature" : "feature") },
        { label: r.verified_client ? "Remove client mark" : "Mark as verified client", icon: "shield", act: go(r.verified_client ? "not-verified-client" : "verified-client") },
        !r.email_verified && { label: "Get confirmation link", icon: "link", act: go("new-link") }, r.status === "approved" && { label: "Reject", icon: "close", act: go("reject") }, r.status !== "spam" && { label: "Mark as spam", icon: "ban", act: go("spam") },
        "-", { label: "Delete", icon: "trash", danger: true, act: go("delete") }]);
    });
    on(root, "click", "[data-f]", (b) => { rs.f = b.dataset.f; paint(); });
    $("[data-q]", root).addEventListener("input", A.debounce((e) => { rs.q = e.target.value.trim(); paint(); }));
    $("[data-stars]", root).addEventListener("change", (e) => { rs.stars = e.target.value; paint(); });
    paint();
  } };
})();
