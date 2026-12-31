/* Form engine: a field spec in, an element with get() out. Used by every editor, so all fields look and behave the same. */
(() => {
  "use strict";
  const A = window.Admin;
  const { $, $$, esc, el, on, uid, icon, siteIcon } = A;

  /* Each builder returns { el, get }. spec: { name, label, type, help, required, max, wide, options, cols, rows, icons }. */
  const control = (html, read) => { const n = el(html); return { el: n, get: () => (read ? read(n) : n.value) }; };
  const attrs = (s, id) => `id="${id}" name="${esc(s.name)}"${s.disabled ? " disabled" : ""}${s.placeholder ? ` placeholder="${esc(s.placeholder)}"` : ""}`;
  const input = (type) => (s, v, id) => control(`<input class="in" type="${type}" ${attrs(s, id)} value="${esc(v)}"${type === "url" ? ' inputmode="url"' : ""}>`);

  const TYPES = {
    text: input("text"), email: input("email"), url: input("text"), date: input("date"), number: input("number"),
    textarea: (s, v, id) => control(`<textarea class="in" ${attrs(s, id)} rows="${s.rows || 4}">${esc(v)}</textarea>`),
    lines: (s, v, id) => control(`<textarea class="in" ${attrs(s, id)} rows="${s.rows || Math.min(9, Math.max(3, (v || []).length + 1))}">${esc((v || []).join("\n"))}</textarea>`,
      (n) => n.value.split("\n").map((x) => x.trim()).filter(Boolean)),
    json: (s, v, id) => control(`<textarea class="in in--code" ${attrs(s, id)} rows="7" spellcheck="false">${esc(v == null ? "" : JSON.stringify(v, null, 2))}</textarea>`),
    select: (s, v, id) => {
      const c = control(`<select class="in" ${attrs(s, id)}></select>`);
      const fill = (options) => {
        const known = options.some(([k]) => String(k) === String(v ?? ""));
        c.el.innerHTML = (s.required ? (known ? "" : '<option value="">Choose…</option>') : `<option value="">${esc(s.none || "None")}</option>`)
          + options.map(([k, t]) => `<option value="${esc(k)}">${esc(t)}</option>`).join("") + (v && !known ? `<option value="${esc(v)}">${esc(v)} (current)</option>` : "");
        c.el.value = v ?? "";
      };
      if (typeof s.options === "function") {
        c.el.innerHTML = '<option value="">Loading…</option>'; c.el.disabled = true; c.loading = true;
        const get = c.get; c.get = () => (c.loading ? String(v ?? "") : get());
        s.options().then((o) => { fill(o); c.el.disabled = Boolean(s.disabled); c.loading = false; }, () => { c.el.innerHTML = '<option value="">Couldn\'t load the choices</option>'; });
      } else fill(s.options);
      return c;
    },
    tags: (s, v, id) => {
      const list = [...(Array.isArray(v) ? v : String(v || "").split(","))].map((x) => String(x).trim()).filter(Boolean);
      const n = el(`<div class="in tags"><input ${attrs(s, id)} placeholder="Type and press Enter" autocomplete="off"></div>`);
      const box = $("input", n);
      const paint = () => {
        $$(".tag", n).forEach((t) => t.remove());
        box.before(...list.map((t, i) => el(`<span class="tag">${esc(t)}<button type="button" data-rm="${i}" aria-label="Remove ${esc(t)}">${icon("close")}</button></span>`)));
        n.dispatchEvent(new Event("input", { bubbles: true }));
      };
      const take = () => { const add = box.value.split(",").map((x) => x.trim()).filter((x) => x && !list.includes(x)); box.value = ""; if (add.length) { list.push(...add); paint(); } };
      box.addEventListener("keydown", (e) => {
        if ((e.key === "Enter" || e.key === ",") && box.value.trim()) { e.preventDefault(); take(); }
        else if (e.key === "Enter") e.preventDefault();
        else if (e.key === "Backspace" && !box.value && list.length) { list.pop(); paint(); }
      });
      box.addEventListener("blur", take);
      on(n, "click", "[data-rm]", (b) => { list.splice(+b.dataset.rm, 1); paint(); box.focus(); });
      n.addEventListener("click", (e) => { if (e.target === n) box.focus(); });
      paint();
      const read = () => [...list, ...box.value.split(",").map((x) => x.trim()).filter(Boolean)];
      return { el: n, get: () => (s.array ? read() : read().join(", ")) };
    },
    color: (s, v, id) => {
      const n = el(`<div class="color"><input type="color" aria-label="${esc(s.label)} picker"><input class="in" ${attrs(s, id)} value="${esc(v)}" maxlength="${s.max || 9}"></div>`);
      const [pick, text] = $$("input", n), sync = () => { if (/^#[0-9a-f]{6}$/i.test(text.value)) pick.value = text.value; };
      sync(); text.addEventListener("input", sync); pick.addEventListener("input", () => { text.value = pick.value.toUpperCase(); });
      return { el: n, get: () => text.value };
    },
    icon: (s, v) => {
      let cur = v || "";
      const names = s.icons.includes(cur) || !cur ? s.icons : [cur, ...s.icons];
      const n = el(`<div class="icons" role="group" aria-label="${esc(s.label)}">${s.auto ? `<button type="button" data-i="" title="Default" aria-label="Default icon">${siteIcon(s.auto)}</button>` : ""}${names.map((x) => `<button type="button" data-i="${esc(x)}" title="${esc(x)}" aria-label="${esc(x)}">${siteIcon(x)}</button>`).join("")}</div>`);
      const paint = () => $$("button", n).forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.i === cur)));
      on(n, "click", "button", (b) => { cur = b.dataset.i; paint(); n.dispatchEvent(new Event("input", { bubbles: true })); });
      paint();
      return { el: n, get: () => cur };
    },
    /** A media library item: stores its id (images) or its file path (s.path). */
    media: (s, v) => {
      let cur = v ?? "";
      const n = el('<div class="pick"></div>');
      const paint = async () => {
        n.innerHTML = `<span class="pick__img">${icon(s.docs ? "file" : "image")}</span><div class="pick__txt">${cur ? "Loading…" : `Nothing chosen<span>${esc(s.fallback || "")}</span>`}</div><button class="btn btn--sm" type="button" data-choose${s.disabled ? " disabled" : ""}>${cur ? "Replace" : "Choose"}</button>${cur && !s.required ? `<button class="ib" type="button" data-clear aria-label="Remove">${icon("close")}</button>` : ""}`;
        if (!cur) return;
        const it = await A.media.find(cur).catch(() => null);
        if (!it) { $(".pick__txt", n).innerHTML = `${esc(cur)}<span>Not in the media library</span>`; return; }
        if (it.kind === "image") $(".pick__img", n).outerHTML = `<img class="pick__img" alt="" src="${esc(A.media.src(it.file))}">`;
        $(".pick__txt", n).innerHTML = `${esc(it.title)}<span>${esc(A.media.facts(it))}</span>`;
      };
      on(n, "click", "[data-choose]", async () => { const it = await A.media.pick({ docs: s.docs, images: s.images !== false }); if (it) { cur = s.path ? it.file : it.id; paint(); n.dispatchEvent(new Event("input", { bubbles: true })); } });
      on(n, "click", "[data-clear]", () => { cur = ""; paint(); n.dispatchEvent(new Event("input", { bubbles: true })); });
      paint();
      return { el: n, get: () => cur };
    },
    /** List of small records, e.g. metrics: [{ label, value, note }]. Keys not shown here are kept. */
    records: (s, v) => {
      let rows = (Array.isArray(v) ? v : []).map((r) => ({ ...r }));
      const n = el(`<div class="rep"><div class="rep"></div><div><button class="btn btn--sm" type="button" data-add>${icon("plus")}Add ${esc(s.item || "row")}</button></div></div>`);
      const box = n.firstElementChild;
      const paint = () => {
        box.innerHTML = rows.map((r, i) => `<div class="rep__row" data-i="${i}">${s.cols.map(([k, t]) => `<input class="in" data-k="${k}" value="${esc(r[k])}" placeholder="${esc(t)}" aria-label="${esc(t)}, ${esc(s.item || "row")} ${i + 1}">`).join("")}<button class="ib" type="button" data-up aria-label="Move up"${i ? "" : " disabled"}>${icon("up")}</button><button class="ib" type="button" data-rm aria-label="Remove">${icon("close")}</button></div>`).join("");
        n.dispatchEvent(new Event("input", { bubbles: true }));
      };
      const at = (b) => +b.closest("[data-i]").dataset.i;
      on(n, "input", "[data-k]", (f) => { rows[at(f)][f.dataset.k] = f.value; });
      on(n, "click", "[data-add]", () => { rows.push(Object.fromEntries(s.cols.map(([k]) => [k, ""]))); paint(); $(".rep__row:last-child .in", box).focus(); });
      on(n, "click", "[data-rm]", (b) => { rows.splice(at(b), 1); paint(); });
      on(n, "click", "[data-up]", (b) => { const i = at(b); [rows[i - 1], rows[i]] = [rows[i], rows[i - 1]]; paint(); });
      paint();
      return { el: n, get: () => rows.filter((r) => s.cols.some(([k]) => String(r[k] ?? "").trim())) };
    },
    /** A results table: { caption, columns: [], rows: [[]] }. Numbers stay numbers. */
    sheet: (s, v) => {
      const t = v && !Array.isArray(v) && typeof v === "object" ? structuredClone(v) : {};
      t.columns ||= []; t.rows ||= [];
      const n = el('<div class="rep"></div>');
      const num = (x, old) => (typeof old === "string" && old !== "" ? x : /^-?\d+(\.\d+)?$/.test(x.trim()) ? Number(x) : x);
      const paint = () => {
        n.innerHTML = `<input class="in" data-cap value="${esc(t.caption)}" placeholder="Caption" aria-label="Table caption">${t.columns.length ? `<div class="rep__sheet"><table><thead><tr>${t.columns.map((c, i) => `<th><input class="in" data-col="${i}" value="${esc(c)}" aria-label="Column ${i + 1} heading"></th>`).join("")}<th></th></tr></thead><tbody>${t.rows.map((r, i) => `<tr>${t.columns.map((_, j) => `<td><input class="in" data-cell="${i},${j}" value="${esc(r[j])}" aria-label="Row ${i + 1}, column ${j + 1}"></td>`).join("")}<td><button class="ib" type="button" data-rmrow="${i}" aria-label="Remove row ${i + 1}">${icon("close")}</button></td></tr>`).join("")}</tbody></table></div>` : ""}
          <div class="acts"><button class="btn btn--sm" type="button" data-addrow${t.columns.length ? "" : " disabled"}>${icon("plus")}Row</button><button class="btn btn--sm" type="button" data-addcol>${icon("plus")}Column</button>${t.columns.length ? '<button class="btn btn--sm btn--quiet" type="button" data-rmcol>Remove last column</button>' : ""}</div>`;
        n.dispatchEvent(new Event("input", { bubbles: true }));
      };
      on(n, "input", "[data-cap]", (f) => { t.caption = f.value; });
      on(n, "input", "[data-col]", (f) => { t.columns[+f.dataset.col] = f.value; });
      on(n, "input", "[data-cell]", (f) => { const [i, j] = f.dataset.cell.split(",").map(Number); t.rows[i][j] = num(f.value, typeof t.rows[i][j] === "number" ? 0 : t.rows[i][j]); });
      on(n, "click", "[data-addrow]", () => { t.rows.push(t.columns.map(() => "")); paint(); });
      on(n, "click", "[data-addcol]", () => { t.columns.push(`Column ${t.columns.length + 1}`); t.rows.forEach((r) => r.push("")); paint(); });
      on(n, "click", "[data-rmcol]", () => { t.columns.pop(); t.rows.forEach((r) => { r.length = Math.min(r.length, t.columns.length); }); paint(); });
      on(n, "click", "[data-rmrow]", (b) => { t.rows.splice(+b.dataset.rmrow, 1); paint(); });
      paint();
      return { el: n, get: () => (t.columns.length || t.rows.length || t.caption ? t : v ?? {}) };
    },
    /** Freelancing screenshots: [{ src, alt, w, h }], first one is the cover. */
    shots: (s, v) => {
      let list = (v || []).map((x) => ({ ...x }));
      const n = el(`<div class="rep"><div class="shots"></div><label class="drop">${icon("upload")}<strong>Add a screenshot</strong><span>PNG, JPEG or WebP. The first one is the card image.</span><input class="sr-only" type="file" accept="image/png,image/jpeg,image/webp"></label></div>`);
      const box = n.firstElementChild, file = $("input[type=file]", n), drop = $(".drop", n);
      const paint = () => {
        box.innerHTML = list.map((x, i) => `<div class="shot" data-i="${i}"><img src="${esc(x.src)}" alt=""><input class="in" value="${esc(x.alt)}" placeholder="What it shows" aria-label="Alt text for screenshot ${i + 1}"><div class="shot__acts"><button class="ib" type="button" data-first aria-label="Move earlier"${i ? "" : " disabled"}>${icon("left")}</button><button class="ib" type="button" data-rm aria-label="Remove screenshot">${icon("trash")}</button></div></div>`).join("");
        n.dispatchEvent(new Event("input", { bubbles: true }));
      };
      const at = (b) => +b.closest("[data-i]").dataset.i;
      const send = async (f) => {
        if (!f) return;
        drop.setAttribute("aria-busy", "true"); $("strong", drop).textContent = "Uploading…";
        try {
          const img = await A.media.optimise(f, 1600), form = new FormData();
          form.append("file", img);
          const d = await A.must("freelance/media", { method: "POST", form });
          const bmp = await createImageBitmap(img).catch(() => ({ width: 0, height: 0 }));
          list.push({ src: d.src, alt: "", w: bmp.width, h: bmp.height }); paint();
          $(".shot:last-child .in", box).focus();
        } catch (e) { A.oops(e); } finally { $("strong", drop).textContent = "Add a screenshot"; drop.removeAttribute("aria-busy"); file.value = ""; }
      };
      file.addEventListener("change", () => send(file.files[0]));
      A.media.dropzone(drop, (files) => send(files[0]));
      on(box, "input", ".in", (f) => { list[at(f)].alt = f.value; });
      on(box, "click", "[data-rm]", (b) => { list.splice(at(b), 1); paint(); });
      on(box, "click", "[data-first]", (b) => { const i = at(b); [list[i - 1], list[i]] = [list[i], list[i - 1]]; paint(); });
      paint();
      return { el: n, get: () => list };
    },
  };

  const WIDE = new Set(["textarea", "lines", "json", "tags", "records", "sheet", "shots", "icon", "media"]);

  function field(s, value) {
    const id = A.uid();
    const required = s.required ? ' <i aria-hidden="true">*</i><span class="sr-only"> (required)</span>' : "";
    const help = s.help ? `<span class="f__help" id="${id}-h">${s.help}</span>` : "";
    const err = `<span class="f__err" id="${id}-e" role="alert"></span>`;
    if (s.type === "switch") {
      const w = el(`<div class="f f--switch${s.wide ? " f--wide" : ""}" data-field="${esc(s.name)}"><div class="f__txt"><span class="f__label" id="${id}-l">${esc(s.label)}</span>${help}${err}</div>${A.sw(value, s.label, s.disabled ? "disabled" : "")}</div>`);
      const b = $(".sw", w), flip = () => { if (b.disabled) return; b.setAttribute("aria-checked", String(b.getAttribute("aria-checked") !== "true")); b.dispatchEvent(new Event("input", { bubbles: true })); };
      b.addEventListener("click", flip); $(".f__label", w).addEventListener("click", flip);
      return { name: s.name, el: w, get: () => b.getAttribute("aria-checked") === "true" };
    }
    const w = el(`<div class="f${s.wide || WIDE.has(s.type) ? " f--wide" : ""}" data-field="${esc(s.name)}"><label class="f__label" for="${id}"><span>${esc(s.label)}${required}</span>${s.max && s.count !== false ? "<small data-count></small>" : ""}</label></div>`);
    const c = (TYPES[s.type] || TYPES.text)(s, value ?? "", id);
    const target = c.el.id === id ? c.el : $(`#${id}`, c.el);
    if (target) target.setAttribute("aria-describedby", `${s.help ? `${id}-h ` : ""}${id}-e`); else $(".f__label", w).removeAttribute("for");
    w.append(c.el); w.insertAdjacentHTML("beforeend", help + err);
    const count = $("[data-count]", w);
    if (count) {
      const paint = () => { const len = String(c.get()).length; count.textContent = len > s.max * 0.7 ? `${len} / ${s.max}` : ""; count.classList.toggle("is-over", len > s.max); };
      paint(); w.addEventListener("input", paint);
    }
    return { name: s.name, el: w, get: () => c.get() };
  }

  /**
   * Builds a form. specs: field specs; values: current record. Returns:
   *   el, get(), diff() (changed fields only), dirty(), clean(), errors(map), check() (required + length + JSON).
   */
  function form(specs, values = {}) {
    const root = el('<div class="fields"></div>');
    const fields = specs.map((s) => ({ spec: s, ...field(s, values[s.name]) }));
    root.append(...fields.map((f) => f.el));
    const snap = () => Object.fromEntries(fields.map((f) => [f.name, JSON.stringify(f.get())]));
    let base = snap();
    const api = {
      el: root, fields,
      get: () => Object.fromEntries(fields.map((f) => [f.name, f.get()])),
      diff: () => Object.fromEntries(fields.filter((f) => JSON.stringify(f.get()) !== base[f.name]).map((f) => [f.name, f.get()])),
      dirty: () => Object.keys(api.diff()).length > 0,
      clean: () => { base = snap(); },
      errors(map = {}) {
        let first = null;
        fields.forEach((f) => {
          const msg = [].concat(map[f.name] || []).join(" ");
          f.el.classList.toggle("has-error", Boolean(msg));
          $(".f__err", f.el).innerHTML = msg ? icon("alert", "ic--s") + esc(msg) : "";
          const c = $("input, select, textarea, button", f.el); if (c && f.spec.type !== "switch") c.setAttribute("aria-invalid", String(Boolean(msg)));
          if (msg && !first) first = c;
        });
        return first;
      },
      check() {
        const bad = {};
        fields.forEach(({ spec: s, name, get }) => {
          const v = get();
          if (s.disabled) return;
          if (s.required && (v === "" || v == null || (Array.isArray(v) && !v.length))) bad[name] = "This is required.";
          else if (s.max && String(v).length > s.max) bad[name] = `Use at most ${s.max} characters.`;
          else if (s.type === "url" && v && !/^(https?:\/\/|\/|#|mailto:)/i.test(v)) bad[name] = "Start with https:// or / for a page on this site.";
          else if (s.type === "email" && v && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)) bad[name] = "Enter a full email address.";
          else if (s.type === "json" && v.trim()) { try { JSON.parse(v); } catch { bad[name] = "This isn't valid JSON."; } }
        });
        return bad;
      },
    };
    return api;
  }

  const discard = () => A.confirmBox({ title: "Discard your changes?", text: "What you changed here hasn't been saved.", ok: "Discard", danger: true });

  /**
   * Edits one record in a side drawer. save(data, changedOnly) must return the API answer; { ok: false, errors } stays open.
   * extra: element shown under the form (e.g. child lists).
   */
  function editDrawer({ title, specs, values, saveLabel = "Save", save, done, extra = null }) {
    const f = form(specs, values);
    const node = el('<form novalidate></form>'); node.append(f.el);
    const d = A.drawer({
      title, body: node, foot: `<button class="btn" type="button" data-x>Cancel</button><button class="btn btn--primary" type="button" data-save>${esc(saveLabel)}</button>`,
      beforeClose: () => !f.dirty() || discard(),
    });
    if (extra) d.body.append(extra);
    const btn = $("[data-save]", d.el);
    const submit = async () => {
      const bad = f.check(), first = f.errors(bad);
      if (first) { reveal(first); return; }
      const r = await A.run(btn, () => save(f.get(), f.diff()));
      if (!r) return;
      if (!r.ok) { const e = f.errors(r.errors); if (e) reveal(e); A.toast(r.message || "That couldn't be saved.", { error: true }); return; }
      f.clean(); d.close(true); done?.(r);
    };
    btn.addEventListener("click", submit);
    node.addEventListener("submit", (e) => { e.preventDefault(); submit(); });
    setTimeout(() => $("input, textarea, select", node)?.focus(), 40);
    return d;
  }
  const reveal = (c) => { c.scrollIntoView({ block: "center" }); c.focus(); };

  A.forms = { form, field, editDrawer, discard, reveal };
})();
