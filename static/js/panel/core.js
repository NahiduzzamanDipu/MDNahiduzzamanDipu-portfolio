/* Admin core: helpers, API client and the shared UI components. Every screen uses these; nothing here knows a screen.
   Load order: core, forms, charts, screens (overview, content, freelance, inbox, system), shell. No framework, no build. */
window.Admin = (() => {
  "use strict";
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const ESC = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ESC[c]);
  /** Builds one element from trusted markup (values inside must already be escaped). */
  const el = (html) => { const t = document.createElement("template"); t.innerHTML = html.trim(); return t.content.firstElementChild; };
  /** Delegated listener: on(root, "click", "[data-x]", (target, event) => …). */
  const on = (root, type, sel, fn) => root.addEventListener(type, (e) => { const t = e.target.closest(sel); if (t && root.contains(t)) fn(t, e); });
  let seq = 0;
  const uid = () => `a${++seq}`;

  /* ---------------------------------------------------------------- formatting */
  const fmt = (n) => (n == null ? "–" : Number(n).toLocaleString("en-US"));
  const plural = (n, one, many = `${one}s`) => `${fmt(n)} ${n === 1 ? one : many}`;
  const dur = (s) => { s = Math.round(s || 0); return s < 60 ? `${s}s` : s < 3600 ? `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, "0")}s` : `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}m`; };
  const when = (v) => (v ? new Date(v).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "–");
  const day = (iso) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
  const ago = (v) => {
    if (!v) return "never";
    const s = Math.max(0, (Date.now() - new Date(v).getTime()) / 1000);
    if (s < 60) return "just now";
    if (s < 3600) return `${Math.floor(s / 60)} min ago`;
    if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
    if (s < 7 * 86400) return `${Math.floor(s / 86400)} d ago`;
    return new Date(v).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
  };
  const size = (b) => (b == null ? "" : b < 1024 * 1024 ? `${Math.max(1, Math.round(b / 1024))} KB` : `${(b / 1048576).toFixed(1)} MB`);
  const country = (c) => { if (!c || c === "Unknown" || c.length !== 2) return c || "Unknown"; try { return new Intl.DisplayNames(["en"], { type: "region" }).of(c); } catch { return c; } };

  /* ---------------------------------------------------------------- icons (Lucide shapes, ISC licence) */
  const ICONS = {
    dashboard: '<rect x="3" y="3" width="7" height="9" rx="1"/><rect x="14" y="3" width="7" height="5" rx="1"/><rect x="14" y="12" width="7" height="9" rx="1"/><rect x="3" y="16" width="7" height="5" rx="1"/>',
    home: '<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z"/><path d="M9 21v-8h6v8"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
    users: '<circle cx="9" cy="8" r="4"/><path d="M2 21a7 7 0 0 1 14 0M16 4a4 4 0 0 1 0 8M18.5 14.5A7 7 0 0 1 22 21"/>',
    star: '<path d="m12 3 2.7 5.6 6.1.900-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.900z"/>',
    folder: '<path d="M3 6a1 1 0 0 1 1-1h5l2 3h9a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z"/>',
    layers: '<path d="m12 3 9 5-9 5-9-5z"/><path d="m3 13 9 5 9-5"/>',
    briefcase: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 13h18"/>',
    graduation: '<path d="m2 9 10-5 10 5-10 5z"/><path d="M6 11.5V17c3 2.5 9 2.5 12 0v-5.5M22 9v6"/>',
    award: '<circle cx="12" cy="9" r="6"/><path d="m8.5 14-1.5 7 5-3 5 3-1.5-7"/>',
    browser: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18M3 16h18"/>',
    globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3.5 3 3.5 15 0 18M12 3c-3.5 3-3.5 15 0 18"/>',
    compass: '<circle cx="12" cy="12" r="9"/><path d="m15.5 8.5-2 5-5 2 2-5z"/>',
    wrench: '<path d="M14.7 6.3a4 4 0 0 0-5.2 5.2L3 18l3 3 6.5-6.5a4 4 0 0 0 5.2-5.2L15 12l-3-3z"/>',
    image: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8.5" cy="9.5" r="1.5"/><path d="m4 18 5-5 3 3 4-4 5 5"/>',
    inbox: '<path d="M3 13h5l1.5 3h5l1.5-3h5"/><path d="M5.5 5h13L21 13v6a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-6z"/>',
    mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>',
    chart: '<path d="M4 4v16h16"/><path d="m8 14 3-4 3 3 5-6"/>',
    pulse: '<path d="M3 12h4l3-8 4 16 3-8h4"/>',
    route: '<circle cx="6" cy="19" r="2"/><circle cx="18" cy="5" r="2"/><path d="M8 19h7.5a3.5 3.5 0 0 0 0-7h-7a3.5 3.5 0 0 1 0-7H16"/>',
    settings: '<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>',
    shield: '<path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z"/>',
    list: '<path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01"/>',
    grid: '<rect x="4" y="4" width="6.5" height="6.5" rx="1"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1"/>',
    upload: '<path d="M12 16V4M7 9l5-5 5 5M4 16v4h16v-4"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>',
    trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5"/>',
    eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    eyeoff: '<path d="M4 4l16 16M10 5.2A10 10 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-3 3.7M6.5 6.7A17 17 0 0 0 2 12s3.5 7 10 7a10 10 0 0 0 4.5-1M9.9 9.9a3 3 0 0 0 4.2 4.2"/>',
    copy: '<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M15 9V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h4"/>',
    grip: '<path d="M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01" stroke-width="2.6"/>',
    up: '<path d="M12 19V5M6 11l6-6 6 6"/>',
    down: '<path d="M12 5v14M6 13l6 6 6-6"/>',
    chevron: '<path d="m6 9 6 6 6-6"/>',
    right: '<path d="m9 6 6 6-6 6"/>',
    left: '<path d="M19 12H5M11 6l-6 6 6 6"/>',
    close: '<path d="M6 6l12 12M18 6 6 18"/>',
    check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
    more: '<path d="M5 12h.01M12 12h.01M19 12h.01" stroke-width="2.8"/>',
    menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
    search: '<circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.3-4.3"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/>',
    moon: '<path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z"/>',
    desktop: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>',
    mobile: '<rect x="7" y="2.5" width="10" height="19" rx="2"/><path d="M11 18.5h2"/>',
    tablet: '<rect x="4.5" y="2.5" width="15" height="19" rx="2"/><path d="M11 18.5h2"/>',
    bell: '<path d="M6 16V10a6 6 0 0 1 12 0v6l2 2H4z"/><path d="M10 21h4"/>',
    logout: '<path d="M10 4H5a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h5M15 8l4 4-4 4M9 12h10"/>',
    collapse: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16M16 9.5 13.5 12l2.5 2.5"/>',
    refresh: '<path d="M20 11a8 8 0 0 0-14.5-3.5L4 9M4 4v5h5M4 13a8 8 0 0 0 14.5 3.5L20 15M20 20v-5h-5"/>',
    external: '<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>',
    file: '<path d="M6 3h8l5 5v13H6z"/><path d="M14 3v5h5"/>',
    publish: '<path d="m21 3-7.5 18-3.5-8-7-3.5z"/><path d="M21 3 10 13"/>',
    alert: '<path d="M12 4 2.5 20h19z"/><path d="M12 10v4.5M12 17.5h.01"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>',
    link: '<path d="M10 14a4 4 0 0 0 6 .500l3-3a4 4 0 0 0-6-6L11.5 7M14 10a4 4 0 0 0-6-.500l-3 3a4 4 0 0 0 6 6l1.5-1.5"/>',
    reply: '<path d="M9 7 4 12l5 5M4 12h10a6 6 0 0 1 6 6v1"/>',
    archive: '<rect x="3" y="4" width="18" height="5" rx="1"/><path d="M5 9v10a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V9M10 13h4"/>',
    ban: '<circle cx="12" cy="12" r="9"/><path d="m5.7 5.7 12.6 12.6"/>',
    key: '<circle cx="8" cy="15" r="4"/><path d="m11 12 8-8M16 7l3 3"/>',
  };
  const icon = (name, cls = "") => `<svg class="ic ${cls}" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${ICONS[name] || ""}</svg>`;
  /** An icon from the public site's own sprite, for fields that store its name. */
  const siteIcon = (name) => `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><use href="#i-${esc(name)}"></use></svg>`;

  /* ---------------------------------------------------------------- API */
  const hooks = { signedOut() {}, mustChange() {} };
  async function api(path, { method = "GET", body, form } = {}) {
    const init = { method, credentials: "same-origin", headers: { Accept: "application/json", "X-Admin-Request": "1" } };
    if (body !== undefined) { init.headers["Content-Type"] = "application/json"; init.body = JSON.stringify(body); }
    if (form) init.body = form;
    let r;
    try { r = await fetch(`/api/admin/${path}`, init); } catch { throw { ok: false, status: 0, message: "Couldn't reach the server. Check your connection and try again." }; }
    const d = await r.json().catch(() => ({ ok: false, message: `Unexpected response from the server (${r.status}).` }));
    d.status = r.status;
    if (r.status === 401 && !path.startsWith("auth/")) { hooks.signedOut(); throw { ...d, handled: true }; }
    if (d.code === "password_change_required") { hooks.mustChange(); throw { ...d, handled: true }; }
    return d;
  }
  /** Like api(), but a refusal is thrown, so callers only handle success. */
  const must = async (path, opts) => { const d = await api(path, opts); if (!d.ok) throw d; return d; };

  /* ---------------------------------------------------------------- feedback */
  const toastBox = $("[data-toasts]");
  /** html is optional trusted markup after the text (a link). */
  function toast(text, { error = false, html = "" } = {}) {
    const t = el(`<div class="toast${error ? " is-error" : ""}">${icon(error ? "alert" : "check")}<span>${esc(text)}${html ? ` ${html}` : ""}</span></div>`);
    toastBox.append(t);
    if (toastBox.showPopover) { if (toastBox.matches(":popover-open")) toastBox.hidePopover(); toastBox.showPopover(); } // above any open dialog
    setTimeout(() => { t.remove(); if (!toastBox.children.length && toastBox.matches(":popover-open")) toastBox.hidePopover(); }, error ? 7000 : 4500);
  }
  const oops = (e) => { if (!e?.handled) toast(e?.message || "Something went wrong.", { error: true }); };
  const busy = (btn, state) => { if (!btn) return; btn.disabled = state; btn.setAttribute("aria-busy", String(state)); };
  /** Runs fn with the button shown as working; errors become a toast. Returns the result or undefined. */
  async function run(btn, fn) {
    busy(btn, true);
    try { return await fn(); } catch (e) { oops(e); return undefined; } finally { busy(btn, false); }
  }

  /* ---------------------------------------------------------------- dialogs, drawer, menu */
  /** Opens a <dialog>. body: markup or element. Resolves nothing; returns { el, body, close }. beforeClose may veto. */
  function dialog({ title, body, foot = "", kind = "dlg", size: s = "", beforeClose = null, onClose = null }) {
    const id = uid();
    const d = el(`<dialog class="${kind}${s ? ` dlg--${s}` : ""}" aria-labelledby="${id}"><div class="dlg__head"><h2 id="${id}">${esc(title)}</h2><button class="ib" type="button" data-x aria-label="Close">${icon("close")}</button></div><div class="dlg__body"></div>${foot ? `<div class="dlg__foot">${foot}</div>` : ""}</dialog>`);
    const slot = $(".dlg__body", d);
    if (typeof body === "string") slot.innerHTML = body; else slot.append(body);
    let closed = false;
    const close = async (force) => {
      if (closed) return;
      if (!force && beforeClose && !(await beforeClose())) return;
      closed = true; if (d.open) d.close(); d.remove(); onClose?.();
    };
    d.addEventListener("cancel", (e) => { e.preventDefault(); close(); });
    let downOnBackdrop = false;
    d.addEventListener("pointerdown", (e) => { downOnBackdrop = e.target === d; });
    d.addEventListener("click", (e) => { if (e.target.closest("[data-x]") || (e.target === d && downOnBackdrop)) close(); });
    document.body.append(d);
    d.showModal();
    return { el: d, body: slot, close };
  }
  const drawer = (opts) => dialog({ ...opts, kind: "drawer" });
  const closeAll = () => $$("dialog[open]").forEach((d) => { d.close(); d.remove(); });

  function confirmBox({ title, text = "", ok = "Confirm", danger = false }) {
    return new Promise((resolve) => {
      let answer = false;
      const d = dialog({ title, body: `<p>${esc(text)}</p>`, foot: `<button class="btn" type="button" data-x autofocus>Cancel</button><button class="btn ${danger ? "btn--danger" : "btn--primary"}" type="button" data-ok>${esc(ok)}</button>`, onClose: () => resolve(answer) });
      $("[data-ok]", d.el).addEventListener("click", () => { answer = true; d.close(true); });
    });
  }

  /** items: { label, icon, act, href, danger, disabled, checked } | "-" | { info: html }. */
  function menu(anchor, items, { wide = false } = {}) {
    if (anchor.getAttribute("aria-expanded") === "true") return;
    const m = el(`<div class="menu${wide ? " menu--wide" : ""}" popover="auto" role="menu"></div>`);
    items.filter(Boolean).forEach((it) => {
      if (it === "-") { m.append(document.createElement("hr")); return; }
      if (it.info) { m.append(el(`<div class="menu__info">${it.info}</div>`)); return; }
      const inner = `${it.icon ? icon(it.icon) : ""}<span>${esc(it.label)}</span>`;
      const b = el(it.href ? `<a role="menuitem" href="${esc(it.href)}"${it.blank ? ' target="_blank" rel="noopener"' : ""}>${inner}</a>`
        : `<button type="button" role="${it.checked === undefined ? "menuitem" : "menuitemradio"}"${it.checked === undefined ? "" : ` aria-checked="${it.checked}"`}${it.danger ? ' class="is-danger"' : ""}${it.disabled ? " disabled" : ""}>${inner}</button>`);
      b.addEventListener("click", () => { m.hidePopover(); it.act?.(); });
      m.append(b);
    });
    (anchor.closest("dialog") || document.body).append(m);
    anchor.setAttribute("aria-expanded", "true");
    m.addEventListener("toggle", (e) => { if (e.newState === "closed") { anchor.setAttribute("aria-expanded", "false"); setTimeout(() => m.remove()); if (m.contains(document.activeElement)) anchor.focus(); } });
    m.addEventListener("keydown", (e) => {
      const list = $$("a, button:not(:disabled)", m), i = list.indexOf(document.activeElement);
      const to = { ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: list.length - 1 }[e.key];
      if (to !== undefined) { e.preventDefault(); list[(to + list.length) % list.length]?.focus(); }
    });
    m.showPopover();
    const a = anchor.getBoundingClientRect(), b = m.getBoundingClientRect();
    m.style.left = `${Math.max(8, Math.min(a.right - b.width, innerWidth - b.width - 8))}px`;
    m.style.top = `${a.bottom + b.height + 8 > innerHeight && a.top > b.height ? a.top - b.height - 4 : Math.min(a.bottom + 4, Math.max(8, innerHeight - b.height - 8))}px`;
    $("a, button:not(:disabled)", m)?.focus();
  }

  /* ---------------------------------------------------------------- markup components */
  const pill = (text, tone = "", ic = "") => `<span class="pill${tone ? ` pill--${tone}` : ""}">${ic ? icon(ic) : ""}${esc(text)}</span>`;
  const empty = (title, text = "", { ic = "inbox", action = "" } = {}) => `<div class="empty">${icon(ic)}<strong>${esc(title)}</strong>${text ? `<p>${esc(text)}</p>` : ""}${action}</div>`;
  const skeleton = (kind = "page") => kind === "page"
    ? `<div class="stack" aria-busy="true"><span class="sr-only">Loading</span><div class="sk sk--t"></div><div class="metrics">${'<div class="sk"></div>'.repeat(4)}</div><div class="sk sk--l"></div></div>`
    : '<div class="sk sk--l" aria-busy="true"><span class="sr-only">Loading</span></div>';
  const head = ({ title, desc = "", actions = "" }) => `<div class="head"><div class="head__text"><h1>${esc(title)}</h1>${desc ? `<p>${esc(desc)}</p>` : ""}</div>${actions ? `<div class="acts">${actions}</div>` : ""}</div>`;
  const metric = ({ label, value, note = "", ic, href = "", attr = "" }) => `<${href ? `a href="${href}"` : "div"} class="metric"><span class="metric__top">${esc(label)}${ic ? icon(ic) : ""}</span><span class="metric__val num"${attr ? ` ${attr}` : ""}>${value}</span>${note ? `<span class="metric__note">${note}</span>` : ""}</${href ? "a" : "div"}>`;
  /** Change against a real previous value. Returns "" when there is none. good: which direction is good. */
  function delta(now, prev, label, { good = "up", unit = "" } = {}) {
    if (prev == null || now == null) return "";
    const diff = now - prev;
    if (!diff) return `Same as ${esc(label)}`;
    const text = prev && !unit ? `${Math.abs(Math.round((diff / prev) * 100))}%` : `${fmt(Math.abs(Math.round(diff * 10) / 10))}${unit}`;
    return `<span class="delta is-${(diff > 0) === (good === "up") ? "up" : "down"}">${icon(diff > 0 ? "up" : "down")}${text}<span class="sr-only"> ${diff > 0 ? "more" : "less"}</span></span> vs ${esc(label)}`;
  }
  /** cols: { h, r(row), cls, label }. label repeats the heading on phones, where rows become cards. */
  const table = ({ cols, rows, attrs = () => "", empty: none = "", keep = false }) => (!rows.length ? none
    : `<table class="tb${keep ? " tb--keep" : ""}"><thead><tr>${cols.map((c) => `<th scope="col" class="${c.cls || ""}">${c.h ? esc(c.h) : `<span class="sr-only">${esc(c.sr || "Actions")}</span>`}</th>`).join("")}</tr></thead><tbody>${rows.map((r) =>
      `<tr ${attrs(r)}>${cols.map((c) => `<td class="${c.cls || ""}"${c.label ? ` data-label="${esc(c.label)}"` : ""}>${c.r(r)}</td>`).join("")}</tr>`).join("")}</tbody></table>`);
  const seg = (name, items, current, label) => `<div class="seg" role="group" aria-label="${esc(label)}">${items.map(([v, t, n]) => `<button type="button" data-${name}="${esc(v)}" aria-pressed="${v === current}">${esc(t)}${n === undefined ? "" : ` <small>${fmt(n)}</small>`}</button>`).join("")}</div>`;
  const search = (value, placeholder) => `<label class="search">${icon("search")}<span class="sr-only">${esc(placeholder)}</span><input class="in" type="search" data-q value="${esc(value)}" placeholder="${esc(placeholder)}"></label>`;
  const failBox = (e, retry = true) => `<div class="alert" role="alert"><span>${esc(e?.message || "This couldn't be loaded.")}</span>${retry ? '<button class="btn btn--sm" type="button" data-retry>Try again</button>' : ""}</div>`;
  const sw = (checked, label, attr = "") => `<button class="sw" type="button" role="switch" aria-checked="${Boolean(checked)}" aria-label="${esc(label)}" ${attr}></button>`;
  const debounce = (fn, ms = 160) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };

  /** Makes rows with [data-id] sortable: drag the grip, or use the row menu. commit(ids) saves the order. */
  function sortable(tbody, commit) {
    let row = null;
    tbody.addEventListener("dragstart", (e) => { row = e.target.closest("tr"); row.classList.add("is-drag"); e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", row.dataset.id); });
    const clear = () => $$(".is-over", tbody).forEach((r) => r.classList.remove("is-over"));
    tbody.addEventListener("dragover", (e) => { const t = e.target.closest("tr"); if (!row || !t) return; e.preventDefault(); clear(); if (t !== row) t.classList.add("is-over"); });
    tbody.addEventListener("dragend", () => { row?.classList.remove("is-drag"); clear(); row = null; });
    tbody.addEventListener("drop", (e) => {
      const t = e.target.closest("tr"); e.preventDefault();
      if (!row || !t || t === row) return;
      const rows = $$("tr", tbody);
      if (rows.indexOf(row) < rows.indexOf(t)) t.after(row); else t.before(row);
      commit($$("tr", tbody).map((r) => r.dataset.id));
    });
    on(tbody, "pointerdown", "[data-grip]", (g) => { g.closest("tr").draggable = true; });
    on(tbody, "pointerup", "[data-grip]", (g) => { g.closest("tr").draggable = false; });
  }
  const move = (ids, id, by) => { const a = [...ids], i = a.indexOf(id), j = i + by; if (i < 0 || j < 0 || j >= a.length) return null; [a[i], a[j]] = [a[j], a[i]]; return a; };
  const copy = (text) => navigator.clipboard.writeText(text).then(() => toast("Copied."), () => toast("Couldn't copy. Select the text instead.", { error: true }));

  /* ---------------------------------------------------------------- preferences (this browser only) */
  const prefs = {
    all() { try { return JSON.parse(localStorage.getItem("adm:prefs") || "{}"); } catch { return {}; } },
    get(k, d) { return this.all()[k] ?? d; },
    set(k, v) { try { localStorage.setItem("adm:prefs", JSON.stringify({ ...this.all(), [k]: v })); } catch { /* private mode */ } this.apply(); },
    apply() {
      const d = document.documentElement.dataset, t = this.get("theme", "system");
      d.theme = t === "system" ? (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light") : t;
      d.density = this.get("density", "comfortable"); d.side = this.get("side", "open");
      document.dispatchEvent(new CustomEvent("adm:prefs"));
    },
  };
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => prefs.apply());

  return {
    $, $$, esc, el, on, uid, fmt, plural, dur, when, day, ago, size, country, icon, siteIcon, hooks, api, must, toast, oops, busy, run,
    dialog, drawer, closeAll, confirmBox, menu, pill, empty, skeleton, head, metric, delta, table, seg, search, failBox, sw, debounce, sortable, move, copy, prefs,
    routes: {}, me: null, guard: null, refresh() {}, go() {}, pulse() {},
  };
})();
