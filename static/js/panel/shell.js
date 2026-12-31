/* Shell: sign-in screens, sidebar, header, search, notifications, routing. Loaded last; starts the app. */
(() => {
  "use strict";
  const A = window.Admin;
  const { $, $$, esc, el, on, icon, fmt, plural, api } = A;
  const gate = $("[data-gate]"), app = $("[data-app]"), view = $("[data-view]"), nav = $("[data-nav]"), top = $("[data-top]");

  /* ---------------------------------------------------------------- password fields (gate and security screen) */
  A.passwords = (root) => {
    $$(".pw", root).forEach((w) => {
      if ($(".ib", w)) return;
      const b = el(`<button class="ib" type="button" aria-label="Show password" aria-pressed="false">${icon("eye")}</button>`), i = $("input", w);
      b.addEventListener("click", () => { const show = i.type === "password"; i.type = show ? "text" : "password"; b.innerHTML = icon(show ? "eyeoff" : "eye"); b.setAttribute("aria-pressed", String(show)); b.setAttribute("aria-label", show ? "Hide password" : "Show password"); });
      w.append(b);
    });
    $$("[data-strength]", root).forEach((i) => {
      const box = i.closest(".f"), idle = "At least 12 characters with three of: lowercase, uppercase, numbers, symbols. Or 16 characters or more.";
      box.append(el('<div class="meter" data-n="0" aria-hidden="true"><i></i><i></i><i></i><i></i></div>'), el(`<span class="f__help" role="status">${idle}</span>`));
      const meter = $(".meter", box), out = $("[role=status]", box);
      i.addEventListener("input", () => {
        const p = i.value, kinds = [/[a-z]/, /[A-Z]/, /[0-9]/, /[^A-Za-z0-9]/].filter((r) => r.test(p)).length, ok = p.length >= 16 || (p.length >= 12 && kinds >= 3);
        meter.dataset.n = !p ? 0 : !ok ? (p.length >= 8 ? 2 : 1) : p.length >= 16 && kinds >= 3 ? 4 : 3;
        out.textContent = !p ? idle : ok ? (meter.dataset.n === "4" ? "Strong password." : "Good password. Longer is stronger.") : `Too weak: ${p.length} characters, ${kinds} of 4 character types.`;
      });
    });
  };

  /* ---------------------------------------------------------------- gate */
  const COPY = {
    login: ["Admin sign in", ""], forgot: ["Reset your password", "If the address belongs to an account, a one-time link is sent to it."],
    reset: ["Choose a new password", "This signs you out everywhere else."], change: ["Change your password", "Replace your temporary password before you continue."],
  };
  const say = (text, ok) => { const a = $("[data-gate-alert]"); a.textContent = text || ""; a.hidden = !text; a.className = `alert${ok ? " alert--ok" : ""}`; };
  function showGate(kind) {
    stop(); A.guard = null; A.closeAll();
    app.hidden = true; gate.hidden = false; view.replaceChildren();
    $$("[data-form]", gate).forEach((f) => { f.hidden = f.dataset.form !== kind; });
    [$("[data-gate-title]").textContent, $("[data-gate-lede]").textContent] = COPY[kind];
    if (kind === "change" && A.me) $('[data-form="change"] [name="username"]').value = A.me.email;
    document.title = `${COPY[kind][0]} · Admin`;
    setTimeout(() => $(`[data-form="${kind}"] input:not([hidden])`)?.focus(), 30);
  }
  A.hooks.signedOut = () => { if (!app.hidden) say("Your session ended. Please sign in again."); A.me = null; showGate("login"); };
  A.hooks.mustChange = () => showGate("change");
  on(gate, "click", "[data-show]", (b) => { say(""); showGate(b.dataset.show); });
  const submit = (kind, fn) => $(`[data-form="${kind}"]`).addEventListener("submit", async (e) => {
    e.preventDefault(); say(""); const f = e.target, btn = $("[type=submit]", f); A.busy(btn, true);
    try { await fn(f); } catch (x) { if (x?.message) say(x.message); } finally { A.busy(btn, false); }
  });
  const same = (f) => { if (f.password.value !== f.confirm.value) throw { message: "The two passwords don't match." }; };
  submit("login", async (f) => {
    if (!f.email.value || !f.password.value) throw { message: "Enter your email and password." };
    const d = await A.must("auth/login", { method: "POST", body: { email: f.email.value, password: f.password.value } });
    f.password.value = ""; A.me = d.user;
    if (d.user.must_change_password) { showGate("change"); say("Signed in. Now choose your own password.", true); } else start();
  });
  submit("forgot", async (f) => { const d = await api("auth/forgot", { method: "POST", body: { email: f.email.value } }); say(d.message, d.ok); });
  let token = new URLSearchParams(location.search).get("reset");
  submit("reset", async (f) => { same(f); const d = await A.must("auth/reset", { method: "POST", body: { token, password: f.password.value } }); f.reset(); token = null; history.replaceState(null, "", "/admin/login/"); showGate("login"); say(d.message, true); });
  submit("change", async (f) => { same(f); await A.must("auth/password", { method: "POST", body: { current: f.current.value, password: f.password.value } }); f.reset(); A.me = (await A.must("me")).user; start(); A.toast("Password changed."); });
  async function logout() {
    if (A.guard?.() && !(await A.forms.discard())) return;
    await api("auth/logout", { method: "POST" }).catch(() => {}); A.me = null; say(""); showGate("login"); history.replaceState(null, "", "/admin/login/");
  }
  on(gate, "click", "[data-logout]", logout);
  A.passwords(gate);

  /* ---------------------------------------------------------------- navigation */
  const NAV = [
    ["Overview", ["dashboard"]],
    ["Website", ["homepage", "about", "highlights", "projects", "skills", "experience", "education", "certifications", "navigation", "seo"]],
    ["Freelancing", ["freelancing", "services", "portfolio", "reviews", "inquiries"]],
    ["Communication", ["messages", "email"]],
    ["Analytics", ["analytics", "live", "sources"]],
    ["System", ["media", "publish", "settings", "users", "activity"]],
  ];
  const ALIAS = { security: "users/security", profile: "users/profile" }; // addresses from the previous panel
  const groupOf = (k) => NAV.find(([, r]) => r.includes(k))?.[0] || "";
  const closed = () => A.prefs.get("closed", []);
  function renderNav() {
    nav.innerHTML = NAV.map(([g, keys], i) => {
      const shut = i > 0 && closed().includes(g);
      return `<div class="nav__group">${i ? `<button class="nav__head" type="button" data-group="${g}" aria-expanded="${!shut}" aria-controls="ng-${i}">${g}${icon("chevron")}</button>` : ""}<ul class="nav__list" id="ng-${i}"${shut ? " hidden" : ""}>${keys.map((k) => `<li><a class="nav__item" href="#/${k}" data-key="${k}" title="${esc(A.routes[k].title)}">${icon(A.routes[k].icon)}<span>${esc(A.routes[k].title)}</span></a></li>`).join("")}</ul></div>`;
    }).join("");
    badges();
  }
  on(nav, "click", "[data-group]", (b) => {
    const shut = b.getAttribute("aria-expanded") === "true"; b.setAttribute("aria-expanded", String(!shut)); b.nextElementSibling.hidden = shut;
    A.prefs.set("closed", shut ? [...closed(), b.dataset.group] : closed().filter((g) => g !== b.dataset.group));
  });
  const drawerNav = (open) => { app.classList.toggle("is-menu", open); $("[data-scrim]").hidden = !open; $("[data-menu]", top)?.setAttribute("aria-expanded", String(open)); if (open) $("[aria-current]", nav)?.focus(); };
  $("[data-scrim]").addEventListener("click", () => drawerNav(false));
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && app.classList.contains("is-menu")) { drawerNav(false); $("[data-menu]", top).focus(); }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k" && A.me && !app.hidden) { e.preventDefault(); if (!$("dialog[open]")) palette(); }
  });
  $("[data-site-link]").innerHTML = `${icon("external")}<span>View website</span>`;
  const collapse = $("[data-collapse]");
  const paintCollapse = () => { const mini = A.prefs.get("side", "open") === "mini", t = mini ? "Expand sidebar" : "Collapse sidebar"; collapse.innerHTML = `${icon("collapse")}<span>${t}</span>`; collapse.title = t; collapse.setAttribute("aria-label", t); };
  collapse.addEventListener("click", () => A.prefs.set("side", A.prefs.get("side", "open") === "mini" ? "open" : "mini"));

  /* ---------------------------------------------------------------- header */
  const THEMES = [["light", "Light", "sun"], ["dark", "Dark", "moon"], ["system", "System", "desktop"]];
  A.paintHeader = () => {
    const who = A.me.name || A.me.email;
    top.innerHTML = `<button class="ib only-s" type="button" data-menu aria-controls="adm-side" aria-expanded="false" aria-label="Menu">${icon("menu")}</button><nav class="crumbs" aria-label="Breadcrumb" data-crumbs></nav>
      <button class="find" type="button" data-find aria-label="Search the admin panel">${icon("search", "ic--s")}<span>Search</span><kbd>${/Mac|iPhone|iPad/.test(navigator.platform) ? "⌘" : "Ctrl"} K</kbd></button>
      <a class="livepill" href="#/live"><i class="dot" data-dot></i><span class="num" data-active>–</span><span>live</span></a>
      <button class="ib" type="button" data-theme-btn aria-haspopup="menu" aria-expanded="false" aria-label="Theme"></button>
      <button class="ib" type="button" data-bell aria-haspopup="menu" aria-expanded="false" aria-label="Notifications">${icon("bell")}</button>
      <a class="btn btn--sm btn--publish" href="#/publish" data-publish title="Publish" aria-label="Publish">${icon("publish")}<span>Publish</span></a>
      <button class="avatar" type="button" data-me aria-haspopup="menu" aria-expanded="false" aria-label="Account: ${esc(who)}">${esc(who.split(/[\s@.]+/).slice(0, 2).map((w) => w[0]).join("").toUpperCase())}</button>`;
    paintTheme(); crumbs(); badges();
  };
  const paintTheme = () => { const b = $("[data-theme-btn]", top); if (b) b.innerHTML = icon(document.documentElement.dataset.theme === "dark" ? "moon" : "sun"); };
  document.addEventListener("adm:prefs", () => { paintTheme(); paintCollapse(); });
  const themeItems = () => THEMES.map(([v, label, ic]) => ({ label, icon: ic, checked: A.prefs.get("theme", "system") === v, act: () => A.prefs.set("theme", v) }));
  on(top, "click", "[data-menu]", () => drawerNav(true));
  on(top, "click", "[data-find]", () => palette());
  on(top, "click", "[data-theme-btn]", (b) => A.menu(b, themeItems()));
  on(top, "click", "[data-me]", (b) => A.menu(b, [{ info: `<strong>${esc(A.me.name || "Signed in")}</strong><span class="muted small">${esc(A.me.email)}</span><span class="muted small">${A.me.role === "owner" ? "Owner" : "Editor"}</span>` }, "-",
    { label: "My profile", icon: "user", href: "#/users/profile" }, { label: "Password & sessions", icon: "shield", href: "#/users/security" }, { label: "Appearance", icon: "settings", href: "#/users/appearance" }, ...(innerWidth <= 760 ? ["-", ...themeItems()] : []), "-", { label: "Sign out", icon: "logout", act: logout }]));
  on(top, "click", "[data-bell]", (b) => {
    const p = A.lastPulse || {}, items = [[p.unread, "inbox", "unread message", "unread messages", "messages"], [p.inquiries, "briefcase", "new project inquiry", "new project inquiries", "inquiries"], [p.reviews, "star", "review to approve", "reviews to approve", "reviews"], [p.undelivered, "alert", "message not delivered by email", "messages not delivered by email", "email"]].filter(([n]) => n).map(([n, ic, one, many, to]) => ({ label: plural(n, one, many), icon: ic, href: `#/${to}` }));
    if (p.unpublished) items.push({ label: "Website edits not published yet", icon: "publish", href: "#/publish" });
    A.menu(b, [{ info: `<strong>Notifications</strong>${items.length ? "" : '<span class="muted">You\'re all caught up.</span>'}` }, ...(items.length ? ["-", ...items] : [])], { wide: true });
  });

  /* ---------------------------------------------------------------- counts: badges, bell, live number */
  A.lastPulse = null; let fullAt = 0;
  /** full also counts inquiries and reviews (KV lists are limited per day): at start, after changes, then every 10 minutes. */
  A.pulse = async (full = false) => {
    if (!A.me) return;
    const all = full || Date.now() - fullAt > 600000;
    try {
      const d = await A.must(`pulse${all ? "?full=1" : ""}`); if (all) fullAt = Date.now();
      A.lastPulse = { ...A.lastPulse, ...d }; badges(); document.dispatchEvent(new CustomEvent("adm:pulse", { detail: A.lastPulse }));
    } catch { /* the next one will do */ }
  };
  function badges() {
    const p = A.lastPulse; if (!p) return;
    for (const [k, n, what] of [["messages", p.unread, "unread"], ["inquiries", p.inquiries, "new"], ["reviews", p.reviews, "waiting"]]) {
      const a = $(`[data-key="${k}"]`, nav); if (!a) continue;
      $(".badge", a)?.remove(); if (n) a.append(el(`<b class="badge">${fmt(n)}<span class="sr-only"> ${what}</span></b>`));
    }
    const live = $("[data-active]", top); if (!live) return;
    live.textContent = fmt(p.active); $("[data-dot]", top).classList.toggle("is-on", p.active > 0);
    const any = Boolean(p.unread || p.inquiries || p.reviews || p.undelivered || p.unpublished);
    $("[data-bell]", top).classList.toggle("dotted", any); $("[data-bell]", top).setAttribute("aria-label", any ? "Notifications, something needs your attention" : "Notifications");
    const pub = $("[data-publish]", top); pub.classList.toggle("dotted", Boolean(p.unpublished)); pub.setAttribute("aria-label", p.unpublished ? "Publish, you have unpublished changes" : "Publish");
  }

  /* ---------------------------------------------------------------- search (Ctrl/⌘ K) */
  function palette() {
    const pages = NAV.flatMap(([g, keys]) => keys.map((k) => ({ t: A.routes[k].title, s: g, ic: A.routes[k].icon, to: `#/${k}` })));
    const base = [...pages, { t: "Add project", s: "Action", ic: "plus", to: "#/projects/new" }, { t: "Change password", s: "Action", ic: "key", to: "#/users/security" }, { t: "Appearance", s: "Action", ic: "settings", to: "#/users/appearance" }, { t: "Take the site offline or online", s: "Action", ic: "eyeoff", to: "#/settings/visibility" }];
    let all = base, at = 0;
    const d = el(`<dialog class="dlg cmd" aria-label="Search"><div class="cmd__in">${icon("search")}<input type="text" placeholder="Go to a page, project or action" aria-label="Search" role="combobox" aria-expanded="true" aria-controls="cmd-l" autocomplete="off"></div><div class="cmd__list" id="cmd-l" role="listbox"></div></dialog>`);
    const input = $("input", d), list = $(".cmd__list", d), close = () => { if (d.open) d.close(); d.remove(); };
    const paint = () => {
      const q = input.value.trim().toLowerCase().split(/\s+/).filter(Boolean), rows = all.filter((x) => q.every((w) => `${x.t} ${x.s}`.toLowerCase().includes(w))).slice(0, 12); at = Math.max(0, Math.min(at, rows.length - 1));
      list.innerHTML = rows.map((x, i) => `<a href="${esc(x.to)}" role="option" id="cmd-${i}" aria-selected="${i === at}" tabindex="-1">${icon(x.ic)}<span class="clip">${esc(x.t)}</span><small>${esc(x.s)}</small></a>`).join("") || '<p class="empty">Nothing found</p>';
      input.setAttribute("aria-activedescendant", rows.length ? `cmd-${at}` : ""); $('[aria-selected="true"]', list)?.scrollIntoView({ block: "nearest" });
    };
    input.addEventListener("input", () => { at = 0; paint(); });
    input.addEventListener("keydown", (e) => { const by = { ArrowDown: 1, ArrowUp: -1 }[e.key]; if (by) { e.preventDefault(); at += by; paint(); } else if (e.key === "Enter") { e.preventDefault(); $('[aria-selected="true"]', list)?.click(); } });
    list.addEventListener("click", (e) => { if (e.target.closest("a")) setTimeout(close); });
    d.addEventListener("click", (e) => { if (e.target === d) close(); }); d.addEventListener("cancel", (e) => { e.preventDefault(); close(); });
    document.body.append(d); d.showModal(); paint();
    A.must("content/Project").then(({ items }) => { all = [...base, ...items.map((p) => ({ t: p.short_title || p.title, s: "Project", ic: "folder", to: `#/projects/${p.id}` }))]; if (d.open) paint(); }, () => {});
  }

  /* ---------------------------------------------------------------- router */
  let timers = [], here = "", route = "dashboard", params = [], turn = 0;
  const stop = () => { timers.forEach(clearInterval); timers = []; };
  /** Runs fn now (unless first is false) and then every ms while the tab is visible, until the next screen. */
  A.poll = async (fn, ms, first = true) => { if (first) await fn(); timers.push(setInterval(() => { if (!document.hidden) fn().catch(() => {}); }, ms)); };
  A.go = (to) => { if (location.hash === `#/${to}`) go(); else location.hash = `#/${to}`; };
  A.refresh = () => go();
  function crumbs() {
    const box = $("[data-crumbs]", top); if (!box) return;
    const r = A.routes[route], sub = r.crumb?.(params), g = groupOf(route), sep = icon("right");
    box.innerHTML = `${g && g !== "Overview" ? `<span>${g}</span>${sep}` : ""}${sub ? `<a href="#/${route}">${esc(r.title)}</a>${sep}<strong aria-current="page">${esc(sub)}</strong>` : `<strong aria-current="page">${esc(r.title)}</strong>`}`;
  }
  async function go() {
    const raw = location.hash.replace(/^#\/?/, "").split("?")[0], [key, ...rest] = (ALIAS[raw] || raw || "dashboard").split("/").map(decodeURIComponent);
    const mine = ++turn, first = key !== route || !view.children.length;
    route = A.routes[key] ? key : "dashboard"; params = A.routes[key] ? rest : []; here = location.hash;
    stop(); A.guard = null; A.closeAll(); drawerNav(false);
    $$("[data-key]", nav).forEach((a) => { if (a.dataset.key === route) { a.setAttribute("aria-current", "page"); const g = a.closest(".nav__list"); if (g.hidden) { g.hidden = false; g.previousElementSibling.setAttribute("aria-expanded", "true"); } a.scrollIntoView({ block: "nearest" }); } else a.removeAttribute("aria-current"); });
    crumbs(); document.title = `${A.routes[route].title} · Admin`;
    const root = document.createElement("div"); root.innerHTML = A.skeleton(); view.replaceChildren(root); scrollTo(0, 0);
    if (first) view.focus({ preventScroll: true });
    try { await A.routes[route].view(root, { params }); } catch (e) {
      if (mine !== turn || e?.handled) return;
      if (!e?.message || e instanceof Error) console.error(e);
      root.innerHTML = `<div class="stack">${A.head({ title: A.routes[route].title })}${A.failBox(e instanceof Error ? null : e)}</div>`; $("[data-retry]", root).onclick = go;
    }
  }
  addEventListener("hashchange", async () => {
    if (!A.me || app.hidden) return;
    const to = location.hash; if (to === here) return;
    if (A.guard?.()) { history.replaceState(null, "", here || "#/dashboard"); if (!(await A.forms.discard())) return; A.guard = null; history.replaceState(null, "", to); }
    go();
  });
  addEventListener("beforeunload", (e) => { if (A.guard?.()) e.preventDefault(); });
  $("[data-skip]").addEventListener("click", (e) => { e.preventDefault(); view.focus(); }); // the hash is the router's

  /* ---------------------------------------------------------------- start */
  let beat;
  function start() {
    gate.hidden = true; app.hidden = false;
    if (location.pathname !== "/admin/") history.replaceState(null, "", `/admin/${location.hash}`);
    renderNav(); paintCollapse(); A.paintHeader(); A.pulse(true); go();
    clearInterval(beat); beat = setInterval(() => { if (!document.hidden && A.me) A.pulse(); }, 30000);
  }
  if (token) showGate("reset");
  else api("me").then((d) => { if (!d.ok) throw d; A.me = d.user; if (d.user.must_change_password) showGate("change"); else start(); }).catch((e) => { if (!e?.handled) { showGate("login"); if (e?.message) say(e.message); } });
})();
