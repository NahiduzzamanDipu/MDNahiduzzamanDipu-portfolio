/* System: media library (and the picker forms use), publishing, admin users and security, activity log. */
(() => {
  "use strict";
  const A = window.Admin;
  const { $, $$, esc, el, on, fmt, plural, icon, pill, head, table } = A;

  /* ---------------------------------------------------------------- media: shared helpers */
  const MAX_EDGE = 2400;
  let lib = null;
  const media = A.media = {
    async load(force) {
      if (!lib || force) { const d = await A.must("media"); lib = [...d.images.map((x) => ({ ...x, kind: "image" })), ...d.documents.map((x) => ({ ...x, kind: "document" }))]; }
      return lib;
    },
    /** By image id or by file path. */
    async find(key) { const all = await media.load(); return all.find((x) => (typeof key === "number" ? x.kind === "image" && x.id === key : x.file === key)) || null; },
    src: (path) => `/api/admin/media/raw?path=${encodeURIComponent(path)}`,
    facts: (x) => [x.kind === "document" ? "PDF" : x.width ? `${x.width} × ${x.height}` : "", A.size(x.size_bytes)].filter(Boolean).join(", "),
    /** Resizes to at most `edge` px and converts to WebP in the browser when that makes the file smaller. */
    async optimise(file, edge = MAX_EDGE) {
      if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return file;
      try {
        const bmp = await createImageBitmap(file), scale = Math.min(1, edge / Math.max(bmp.width, bmp.height));
        if (scale === 1 && file.type === "image/webp" && file.size < 1.5 * 1048576) return file;
        const c = document.createElement("canvas"); c.width = Math.round(bmp.width * scale); c.height = Math.round(bmp.height * scale);
        c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
        const blob = await new Promise((res) => { c.toBlob(res, "image/webp", 0.86); });
        return blob && (blob.size < file.size || scale < 1) ? new File([blob], `${file.name.replace(/\.\w+$/, "")}.webp`, { type: "image/webp" }) : file;
      } catch { return file; }
    },
    dropzone(node, take) {
      ["dragenter", "dragover"].forEach((t) => node.addEventListener(t, (e) => { if (e.dataTransfer?.types.includes("Files")) { e.preventDefault(); node.classList.add("is-over"); } }));
      ["dragleave", "drop"].forEach((t) => node.addEventListener(t, () => node.classList.remove("is-over")));
      node.addEventListener("drop", (e) => { if (e.dataTransfer?.files.length) { e.preventDefault(); take([...e.dataTransfer.files]); } });
    },
    async upload(file, { title = "", alt = "", category = "" } = {}) {
      const f = await media.optimise(file), form = new FormData();
      form.append("file", f); form.append("title", title || file.name.replace(/\.\w+$/, "")); form.append("alt", alt); form.append("category", category);
      const d = await A.must("media", { method: "POST", form }); lib = null; return d;
    },
    /** Choose from the library or upload in place. Resolves to the item, or null. */
    pick({ docs = false, images = true } = {}) {
      return new Promise((resolve) => {
        let chosen = null, q = "";
        const d = A.dialog({ title: docs && !images ? "Choose a PDF" : docs ? "Choose a file" : "Choose an image", size: "l", onClose: () => resolve(chosen),
          body: `<div class="bar" style="margin-bottom:14px">${A.search("", "Search the library")}<span class="bar__grow"></span><label class="btn btn--primary">${icon("upload")}<span data-l>Upload new</span><input class="sr-only" type="file" accept="${[images && "image/jpeg,image/png,image/webp", docs && "application/pdf"].filter(Boolean).join(",")}"></label></div><div data-g>${A.skeleton("block")}</div>` });
        const g = $("[data-g]", d.body);
        const paint = async () => {
          const all = (await media.load()).filter((x) => (x.kind === "image" ? images : docs)), rows = all.filter((x) => !q || `${x.title} ${x.alt_text || ""} ${x.keywords || ""}`.toLowerCase().includes(q));
          g.innerHTML = rows.length ? `<div class="mgrid">${rows.map((x) => `<button class="mcard" type="button" style="padding:0;text-align:left" data-pick="${esc(x.file)}"><span class="mcard__img">${x.kind === "image" ? `<img src="${esc(media.src(x.file))}" alt="" loading="lazy">` : icon("file")}</span><span class="mcard__meta"><span style="min-width:0"><strong class="clip">${esc(x.title)}</strong><span>${esc(media.facts(x))}</span></span></span></button>`).join("")}</div>`
            : all.length ? A.empty("Nothing matches", "", { ic: "search" }) : A.empty("The library is empty", "Upload the first file with the button above.", { ic: "image" });
        };
        const fail = (e) => { if (!e?.handled) g.innerHTML = A.failBox(e, false); };
        paint().catch(fail);
        $("[data-q]", d.body).addEventListener("input", A.debounce((e) => { q = e.target.value.trim().toLowerCase(); paint().catch(fail); }));
        on(d.body, "click", "[data-pick]", async (b) => { chosen = await media.find(b.dataset.pick); d.close(true); });
        const input = $("input[type=file]", d.body);
        input.addEventListener("change", async () => {
          if (!input.files[0]) return;
          $("[data-l]", d.body).textContent = "Uploading…"; input.disabled = true;
          try { const r = await media.upload(input.files[0]); chosen = await media.find(r.path); A.toast("Uploaded."); d.close(true); } catch (e) { A.oops(e); $("[data-l]", d.body).textContent = "Upload new"; input.disabled = false; input.value = ""; }
        });
      });
    },
  };

  /* ---------------------------------------------------------------- media library screen */
  const ms = { q: "", cat: "" };
  A.routes.media = { title: "Media Library", icon: "image", async view(root) {
    const S = await A.schema(); await media.load(true);
    const choices = (m) => S[m].fields.find((f) => f.name === "category").choices, IMG = choices("MediaAsset"), DOC = choices("MediaDocument");
    const label = (x) => (x.kind === "image" ? IMG : DOC).find(([k]) => k === x.category)?.[1] || x.category;
    root.innerHTML = `<div class="stack">${head({ title: "Media library", desc: "Images and PDFs used on the site. Large images are resized and converted to WebP as you upload.", actions: `<button class="btn btn--primary" type="button" data-up>${icon("upload")}Upload</button>` })}
      <div class="bar"><span data-cats style="max-width:100%;min-width:0"></span><span class="bar__grow"></span>${A.search(ms.q, "Search files")}<div class="seg" role="group" aria-label="View"><button type="button" data-view="grid" aria-label="Grid" title="Grid">${icon("grid", "ic--s")}</button><button type="button" data-view="list" aria-label="List" title="List">${icon("list", "ic--s")}</button></div></div><div data-out></div></div>`;
    const out = $("[data-out]", root);
    const paint = () => {
      const view = A.prefs.get("media", "grid"), catOf = (x) => (x.kind === "document" ? "pdf" : x.category), n = (k) => lib.filter((x) => catOf(x) === k).length;
      $("[data-cats]", root).innerHTML = A.seg("cat", [["", "All", lib.length], ...IMG.filter(([k]) => n(k)).map(([k, t]) => [k, t, n(k)]), ...(n("pdf") ? [["pdf", "PDFs", n("pdf")]] : [])], ms.cat, "Category");
      $$("[data-view]", root).forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.view === view)));
      const q = ms.q.toLowerCase(), rows = lib.filter((x) => (!ms.cat || catOf(x) === ms.cat) && (!q || `${x.title} ${x.alt_text || ""} ${x.keywords || ""}`.toLowerCase().includes(q)));
      const more = (x) => `<button class="ib" type="button" data-more aria-haspopup="menu" aria-expanded="false" aria-label="Actions for ${esc(x.title)}">${icon("more")}</button>`, id = (x) => `data-file="${esc(x.file)}"`;
      if (!rows.length) out.innerHTML = `<section class="card">${lib.length ? A.empty("No files match", "Try another search or category.", { ic: "search" }) : A.empty("No files yet", "Upload images and PDFs here, then choose them in projects, SEO, settings and other screens.", { ic: "image", action: `<button class="btn" type="button" data-up>${icon("upload")}Upload files</button>` })}</section>`;
      else if (view === "grid") out.innerHTML = `<div class="mgrid">${rows.map((x) => `<article class="mcard" ${id(x)}><button class="mcard__img" type="button" data-open aria-label="Open ${esc(x.title)}">${x.kind === "image" ? `<img src="${esc(media.src(x.file))}" alt="" loading="lazy">` : icon("file")}</button><div class="mcard__meta"><div><strong class="clip" title="${esc(x.title)}">${esc(x.title)}</strong><span>${esc(media.facts(x))}</span></div>${more(x)}</div></article>`).join("")}</div>`;
      else out.innerHTML = `<section class="card card--flush">${table({ rows, attrs: id, cols: [
        { h: "File", cls: "c-main", r: (x) => `<div class="tb__lead">${x.kind === "image" ? `<img class="thumb" alt="" loading="lazy" src="${esc(media.src(x.file))}">` : `<span class="thumb">${icon("file")}</span>`}<div><button class="tb__title" type="button" data-open>${esc(x.title)}</button><span class="tb__sub">${esc(x.alt_text || (x.kind === "image" ? "No alt text" : ""))}</span></div></div>` },
        { h: "Category", r: (x) => pill(label(x)) }, { h: "Dimensions", cls: "r", r: (x) => (x.width ? `${x.width} × ${x.height}` : "PDF") }, { h: "Size", cls: "r", r: (x) => A.size(x.size_bytes) || "–" }, { h: "Added", cls: "r", r: (x) => esc(A.ago(x.uploaded_at)) }, { h: "", cls: "c-acts", r: (x) => `<div>${more(x)}</div>` }] })}</section>`;
    };
    const reload = async () => { await media.load(true); if (root.isConnected) paint(); };
    const of = (n) => lib.find((x) => x.file === n.closest("[data-file]").dataset.file);
    const open = async (x) => {
      const model = x.kind === "image" ? "MediaAsset" : "MediaDocument";
      const [{ item }, use] = await Promise.all([A.must(`content/${model}/${x.id}`), A.must(`media/usage/${x.kind}/${x.id}`)]);
      const f = A.forms.form([{ name: "title", label: "Name", type: "text", required: true, max: 200, wide: true }, ...(x.kind === "image" ? [{ name: "alt_text", label: "Alt text", type: "textarea", rows: 2, max: 300, help: "What the image shows, for people who can't see it." }, { name: "keywords", label: "Keywords", type: "tags" }] : []), { name: "category", label: "Category", type: "select", required: true, wide: true, options: x.kind === "image" ? IMG : DOC }], item);
      const body = el(`<div class="mview"><div>${x.kind === "image" ? `<img class="mview__img" src="${esc(media.src(x.file))}" alt="${esc(x.alt_text)}">` : `<div class="mcard__img" style="border-radius:var(--r-s)">${icon("file")}</div>`}<dl class="kv" style="margin-top:14px"><dt>${x.kind === "image" ? "Dimensions" : "Type"}</dt><dd>${x.width ? `${x.width} × ${x.height}` : "PDF"}</dd><dt>File size</dt><dd>${A.size(x.size_bytes) || "–"}</dd><dt>Added</dt><dd>${esc(A.when(x.uploaded_at))}</dd><dt>Used in</dt><dd>${use.uses.length ? use.uses.map(esc).join("<br>") : "Not used anywhere"}</dd></dl></div><div data-f></div></div>`);
      $("[data-f]", body).append(f.el);
      const d = A.dialog({ title: x.title, size: "l", body, beforeClose: () => !f.dirty() || A.forms.discard(), foot: `<button class="btn btn--quiet" type="button" data-del style="margin-right:auto;color:var(--bad)"${use.uses.length ? ' disabled title="In use: replace it there first"' : ""}>${icon("trash")}Delete</button><a class="btn" href="${esc(media.src(x.file))}" target="_blank" rel="noopener">Open file</a><button class="btn btn--primary" type="button" data-save>Save</button>` });
      on(d.el, "click", "[data-save]", async (b) => {
        const c = f.errors(f.check()); if (c) { c.focus(); return; }
        const r = await A.run(b, () => A.must(`content/${model}/${x.id}`, { method: "PUT", body: { data: f.diff() } }));
        if (r) { f.clean(); d.close(true); A.toast("Saved."); reload().catch(A.oops); A.pulse(); }
      });
      on(d.el, "click", "[data-del]", async () => { if (await del(x)) d.close(true); });
    };
    const del = async (x) => {
      if (!(await A.confirmBox({ title: `Delete “${x.title}”?`, text: "The file is removed from the library permanently. Files in use can't be deleted.", ok: "Delete", danger: true }))) return false;
      try { await A.must(`media/${x.kind}/${x.id}`, { method: "DELETE" }); A.toast("File deleted."); await reload(); return true; } catch (e) { A.oops(e); return false; }
    };
    const upload = (files = []) => {
      let list = [...files], going = false;
      const d = A.dialog({ title: "Upload files", size: "m", beforeClose: () => !going, foot: '<button class="btn" type="button" data-x>Cancel</button><button class="btn btn--primary" type="button" data-go disabled>Upload</button>',
        body: `<label class="drop">${icon("upload")}<strong>Drop files here or choose them</strong><span>JPEG, PNG or WebP up to 8 MB. PDF up to 12 MB.</span><input class="sr-only" type="file" multiple accept="image/jpeg,image/png,image/webp,application/pdf"></label><ul class="rows" data-l style="margin:14px 0"></ul>
          <div class="fields"><label class="f"><span class="f__label">Category</span><select class="in" data-c>${[...new Map([...IMG, ...DOC]).entries()].map(([k, t]) => `<option value="${k}"${k === "other" ? " selected" : ""}>${esc(t)}</option>`).join("")}</select></label><label class="f" data-altbox><span class="f__label">Alt text</span><input class="in" data-alt maxlength="300" placeholder="What the image shows"></label></div>` });
      const ul = $("[data-l]", d.body), go = $("[data-go]", d.el), input = $("input[type=file]", d.body);
      const show = () => { ul.innerHTML = list.map((f, i) => `<li><span class="rows__main"><strong class="clip">${esc(f.name)}</strong><span class="muted small" data-s="${i}">${A.size(f.size)}</span></span><button class="ib" type="button" data-rm="${i}" aria-label="Remove ${esc(f.name)}">${icon("close")}</button></li>`).join(""); go.disabled = !list.length; go.textContent = list.length > 1 ? `Upload ${list.length} files` : "Upload"; $("[data-altbox]", d.body).hidden = list.length > 1; };
      const add = (fs) => { const ok = fs.filter((f) => /^(image\/(jpeg|png|webp)|application\/pdf)$/.test(f.type)); if (ok.length < fs.length) A.toast("Only JPEG, PNG, WebP and PDF files can be uploaded.", { error: true }); list.push(...ok); show(); };
      input.addEventListener("change", () => { add([...input.files]); input.value = ""; });
      media.dropzone($(".drop", d.body), add);
      on(ul, "click", "[data-rm]", (b) => { list.splice(+b.dataset.rm, 1); show(); });
      go.addEventListener("click", async () => {
        going = true; A.busy(go, true); const failed = []; let done = 0;
        for (const [i, f] of list.entries()) {
          const s = $(`[data-s="${i}"]`, ul); s.textContent = "Uploading…";
          try { await media.upload(f, { alt: list.length === 1 ? $("[data-alt]", d.body).value : "", category: $("[data-c]", d.body).value }); s.textContent = "Uploaded"; done++; } catch (e) { s.textContent = e?.message || "Upload failed"; s.style.color = "var(--bad)"; failed.push(f); }
        }
        going = false; A.busy(go, false); await reload().catch(A.oops);
        if (done) A.toast(`${plural(done, "file")} uploaded.`);
        if (!failed.length) d.close(true); else { go.textContent = "Try again"; const keep = $$("[data-s]", ul).filter((x) => x.style.color).map((x) => x.textContent); list = failed; show(); keep.forEach((t, i) => { const x = $(`[data-s="${i}"]`, ul); x.textContent = t; x.style.color = "var(--bad)"; }); }
      });
      show();
    };
    on(root, "click", "[data-up]", () => upload());
    media.dropzone(root, upload);
    on(root, "click", "[data-open]", (b) => open(of(b)).catch(A.oops));
    on(root, "click", "[data-more]", (b) => { const x = of(b); A.menu(b, [{ label: "Rename and edit", icon: "edit", act: () => open(x).catch(A.oops) }, { label: "Open file", icon: "external", href: media.src(x.file), blank: true }, { label: "Where it's used", icon: "link", act: () => open(x).catch(A.oops) }, "-", { label: "Delete", icon: "trash", danger: true, act: () => del(x) }]); });
    on(root, "click", "[data-cat]", (b) => { ms.cat = b.dataset.cat; paint(); });
    on(root, "click", "[data-view]", (b) => { A.prefs.set("media", b.dataset.view); paint(); });
    $("[data-q]", root).addEventListener("input", A.debounce((e) => { ms.q = e.target.value.trim(); paint(); }));
    paint();
  } };

  /* ---------------------------------------------------------------- publish */
  const PSTAT = { done: ["Published", "ok", "check"], failed: ["Failed", "bad", "alert"], running: ["Building", "info", "clock"], requested: ["Queued", "info", "clock"] };
  A.routes.publish = { title: "Publish & History", icon: "publish", async view(root) {
    root.innerHTML = `<div class="stack">${head({ title: "Publish", desc: "Website content is saved as a draft. Publishing rebuilds the public site from it. Freelancing changes and site visibility don't need this." })}<div data-out class="stack">${A.skeleton("block")}</div></div>`;
    const out = $("[data-out]", root); let last = "";
    const paint = async () => {
      const d = await A.must("publish"), live = d.recent.some((r) => ["requested", "running"].includes(r.status)), key = JSON.stringify(d);
      if (!root.isConnected || key === last) return; last = key;
      out.innerHTML = `<section class="card"><div class="bar"><span class="glyph">${icon(live ? "clock" : d.pending ? "edit" : "check")}</span><div style="flex:1 1 240px"><h2>${live ? (d.recent.some((r) => r.status === "running") ? "Publishing now" : "Publish queued") : d.pending ? "You have unpublished changes" : "Everything is published"}</h2><p class="muted">${live ? (d.recent.some((r) => r.status === "running") ? "The site updates in about 3 to 5 minutes. You can leave this page." : "It starts within about 5 to 15 minutes, then takes 3 to 5. You can leave this page.") : d.pending ? `Last change: ${esc(d.last_change_summary)}, ${esc(A.ago(d.last_change))}.` : d.last_publish ? `Last published ${esc(A.when(d.last_publish))}.` : ""}</p></div><button class="btn btn--primary" type="button" data-go${live || !d.configured ? " disabled" : ""}>${icon("publish")}Publish now</button></div></section>
        ${d.configured ? "" : `<section class="card"><div class="card__head"><h2>Connect one-click publishing</h2>${pill("Setup needed", "warn")}<p>Your edits are safe here. Until this is connected they go live the next time the site is deployed with <code>python tools/publish.py</code>.</p></div><ol style="list-style:decimal;padding-left:20px;display:grid;gap:6px"><li>Create a Cloudflare API token (Pages: Edit, D1: Edit, Workers KV: Read). Add it to the GitHub repository secrets as <code>CLOUDFLARE_API_TOKEN</code>, with <code>CLOUDFLARE_ACCOUNT_ID</code>.</li><li>Create a fine-grained GitHub token for this repository with “Actions: read and write”. Add it to Cloudflare Pages as the secret <code>GITHUB_TOKEN</code>.</li></ol></section>`}
        <section class="card card--flush"><div class="card__head"><h2>History</h2></div>${table({ rows: d.recent, empty: A.empty("Nothing published from here yet", "", { ic: "clock" }), cols: [
          { h: "Publish", cls: "c-main", r: (r) => `<span class="tb__title">#${r.id}</span><span class="tb__sub">${esc(r.requested_by)}</span>` }, { h: "Started", r: (r) => esc(A.when(r.requested_at)) }, { h: "Took", cls: "r", label: "Took", r: (r) => (r.finished_at ? A.dur((new Date(r.finished_at) - new Date(r.requested_at)) / 1000) : "–") },
          { h: "Result", r: (r) => { const [t, tone, ic] = PSTAT[r.status] || [r.status, ""]; return pill(t, tone, ic) + (r.detail ? `<span class="tb__sub">${esc(r.detail)}</span>` : ""); } }] })}</section>`;
    };
    on(root, "click", "[data-go]", async (b) => {
      if (!(await A.confirmBox({ title: "Publish the website now?", text: "The live site is rebuilt from your saved changes. It usually starts within 5 to 15 minutes and takes 3 to 5.", ok: "Publish" }))) return;
      const r = await A.run(b, () => A.must("publish", { method: "POST" })); if (r) { A.toast(r.message); A.pulse(); } last = ""; paint().catch(A.oops);
    });
    await A.poll(paint, 15000);
  } };

  /* ---------------------------------------------------------------- admin users and security */
  const agent = (ua) => { const b = /Edg\//.test(ua) ? "Edge" : /OPR\//.test(ua) ? "Opera" : /Firefox\//.test(ua) ? "Firefox" : /Chrome\//.test(ua) ? "Chrome" : /Safari\//.test(ua) ? "Safari" : "Unknown browser"; const o = /iPhone|iPad/.test(ua) ? "iOS" : /Android/.test(ua) ? "Android" : /Windows/.test(ua) ? "Windows" : /Mac OS/.test(ua) ? "macOS" : /Linux/.test(ua) ? "Linux" : ""; return { name: o ? `${b} on ${o}` : b, icon: /Mobi|iPhone|Android/.test(ua) ? "mobile" : "desktop" }; };
  const TABS = [["users", "Admin users"], ["profile", "My profile"], ["security", "Password & sessions"], ["appearance", "Appearance"]];
  A.routes.users = { title: "Admin Users & Security", icon: "shield", crumb: (p) => TABS.find(([k]) => k === p[0])?.[1], async view(root, { params }) {
    const tabs = TABS.filter(([k]) => k !== "users" || A.me.role === "owner"), tab = tabs.find(([k]) => k === params[0])?.[0] || tabs[0][0];
    root.innerHTML = `<div class="stack">${head({ title: "Admin users & security", desc: "Who can sign in, and how your own account is protected.", actions: tab === "users" ? `<button class="btn btn--primary" type="button" data-add>${icon("plus")}Add admin</button>` : "" })}<nav class="tabs" aria-label="Users and security">${tabs.map(([k, t]) => `<a href="#/users/${k}"${k === tab ? ' aria-current="page"' : ""}>${t}</a>`).join("")}</nav><div data-out class="stack">${A.skeleton("block")}</div></div>`;
    await { users, profile, security, appearance }[tab]($("[data-out]", root), root);
  } };

  async function users(out, root) {
    let list = (await A.must("users")).items;
    const paint = () => { out.innerHTML = `<section class="card card--flush">${table({ rows: list, attrs: (u) => `data-id="${u.id}"`, cols: [
      { h: "Account", cls: "c-main", r: (u) => `<div class="tb__lead"><span class="avatar" style="margin:0" aria-hidden="true">${esc((u.name || u.email).slice(0, 1).toUpperCase())}</span><div><span class="tb__title">${esc(u.name || u.email)}${u.id === A.me.id ? ' <span class="muted">(you)</span>' : ""}</span><span class="tb__sub">${esc(u.email)}</span></div></div>` },
      { h: "Role", r: (u) => pill(u.role === "owner" ? "Owner" : "Editor", u.role === "owner" ? "accent" : "") }, { h: "Status", r: (u) => (!u.is_active ? pill("Deactivated", "bad") : u.must_change_password ? pill("Must change password", "warn") : pill("Active", "ok")) },
      { h: "Last sign-in", label: "Last sign-in", r: (u) => esc(A.ago(u.last_login_at)) },
      { h: "", cls: "c-acts", r: (u) => (u.id === A.me.id ? "" : `<div><button class="ib" type="button" data-more aria-haspopup="menu" aria-expanded="false" aria-label="Actions for ${esc(u.email)}">${icon("more")}</button></div>`) }] })}</section><p class="muted small">Owners manage everything. Editors manage content, messages and reviews. There is no public sign-up.</p>`; };
    paint();
    const reload = async () => { list = (await A.must("users")).items; paint(); };
    const secret = (pw, who) => {
      const d = A.dialog({ title: "Temporary password", body: `<p>For <strong>${esc(who)}</strong>. It is shown only now. Send it privately; they must change it at first sign-in.</p><div class="linkbox" style="margin-top:12px;font:600 16px ui-monospace,Consolas,monospace">${esc(pw)}</div>`, foot: `<button class="btn" type="button" data-copy>${icon("copy")}Copy</button><button class="btn btn--primary" type="button" data-x>Done</button>` });
      $("[data-copy]", d.el).onclick = () => A.copy(pw);
    };
    on(root, "click", "[data-add]", () => A.forms.editDrawer({ title: "Add admin", saveLabel: "Create account", values: { role: "editor" },
      specs: [{ name: "email", label: "Email", type: "email", required: true, wide: true }, { name: "name", label: "Name", type: "text", max: 120, wide: true, count: false }, { name: "role", label: "Role", type: "select", required: true, wide: true, options: [["editor", "Editor: content, messages and reviews"], ["owner", "Owner: everything, including users"]] }],
      save: (all) => A.api("users", { method: "POST", body: all }), done: (r) => { reload().catch(A.oops); secret(r.temporary_password, "the new admin"); } }));
    on(out, "click", "[data-more]", (b) => {
      const u = list.find((x) => x.id === +b.closest("[data-id]").dataset.id), other = u.role === "owner" ? "editor" : "owner";
      const change = async (ask, body, text) => { if (!(await A.confirmBox(ask))) return; try { const r = await A.must(`users/${u.id}`, { method: "POST", body }); await reload(); if (r.temporary_password) secret(r.temporary_password, u.email); else A.toast(text); } catch (e) { A.oops(e); } };
      A.menu(b, [{ label: `Make ${other}`, icon: "users", act: () => change({ title: `Make ${u.email} an ${other}?`, text: other === "owner" ? "Owners can manage users, contact details and site visibility." : "Editors can't manage users or site visibility.", ok: `Make ${other}` }, { role: other }, "Role changed.") },
        { label: "New temporary password", icon: "key", act: () => change({ title: "Issue a new temporary password?", text: `${u.email}'s current password stops working and they are signed out.`, ok: "Issue password", danger: true }, { reset_password: true }) }, "-",
        u.is_active ? { label: "Deactivate", icon: "ban", danger: true, act: () => change({ title: `Deactivate ${u.email}?`, text: "They are signed out and can't sign in until you reactivate the account.", ok: "Deactivate", danger: true }, { is_active: false }, "Account deactivated.") } : { label: "Reactivate", icon: "check", act: () => change({ title: `Reactivate ${u.email}?`, text: "They can sign in again.", ok: "Reactivate" }, { is_active: true }, "Account reactivated.") }]);
    });
  }

  async function profile(out) {
    const { user } = await A.must("profile");
    out.innerHTML = `<div class="grid g2"><section class="card"><div class="card__head"><h2>Profile</h2></div><form novalidate><label class="f"><span class="f__label">Name</span><input class="in" name="name" value="${esc(user.name)}" maxlength="120" autocomplete="name"></label><label class="f" style="margin-top:15px"><span class="f__label">Email</span><input class="in" value="${esc(user.email)}" disabled><span class="f__help">This is your sign-in address. To change it, an owner adds a new account.</span></label><button class="btn btn--primary" type="submit" style="margin-top:16px">Save</button></form></section>
      <section class="card"><div class="card__head"><h2>Account</h2></div><dl class="kv"><dt>Role</dt><dd>${pill(user.role === "owner" ? "Owner" : "Editor", "accent")}</dd><dt>Created</dt><dd>${esc(A.when(user.created_at))}</dd><dt>Last sign-in</dt><dd>${esc(A.when(user.last_login_at))}</dd><dt>Password changed</dt><dd>${esc(A.when(user.password_changed_at))}</dd></dl></section></div>`;
    $("form", out).addEventListener("submit", async (e) => { e.preventDefault(); const f = e.target, r = await A.run($("[type=submit]", f), () => A.must("profile", { method: "POST", body: { name: f.name.value } })); if (r) { A.me.name = r.name; A.paintHeader(); A.toast("Profile saved."); } });
  }

  async function security(out) {
    const [s, p] = await Promise.all([A.must("sessions"), A.must("profile")]), others = s.items.filter((x) => !x.current).length;
    const pw = (name, label, ac, extra = "") => `<label class="f"><span class="f__label">${label}</span><span class="pw"><input class="in" type="password" name="${name}" autocomplete="${ac}" required ${extra}></span></label>`;
    out.innerHTML = `<div class="grid g2"><section class="card"><div class="card__head"><h2>Change password</h2><p>Your other sessions are signed out.</p></div><form class="gate__form" novalidate data-pw><input type="email" name="username" autocomplete="username" value="${esc(A.me.email)}" hidden>${pw("current", "Current password", "current-password")}${pw("password", "New password", "new-password", "data-strength")}${pw("confirm", "Repeat new password", "new-password")}<button class="btn btn--primary" type="submit" style="justify-self:start">Change password</button></form></section>
      <section class="card"><div class="card__head"><h2>Active sessions</h2>${others ? '<button class="btn btn--sm" type="button" data-others>Sign out others</button>' : ""}</div><ul class="rows">${s.items.map((x) => { const a = agent(x.user_agent); return `<li><span class="glyph">${icon(a.icon)}</span><span class="rows__main"><strong>${esc(a.name)}</strong><span class="muted small">${esc(x.ip || "Unknown address")}, active ${esc(A.ago(x.last_seen_at))}</span></span>${x.current ? pill("This device", "ok") : `<button class="btn btn--sm" type="button" data-end="${esc(x.id)}">Sign out</button>`}</li>`; }).join("")}</ul></section></div>
      <section class="card card--flush"><div class="card__head"><h2>Security history</h2><span class="muted small">Your account, last 30 events</span></div>${table({ rows: p.history, empty: A.empty("Nothing yet", "", { ic: "shield" }), cols: [{ h: "Event", cls: "c-main", r: (r) => `<span class="tb__title">${esc(A.actionLabel(r.action))}</span>${r.detail ? `<span class="tb__sub">${esc(readable(r.detail))}</span>` : ""}` }, { h: "IP address", label: "IP", r: (r) => esc(r.ip || "–") }, { h: "When", cls: "r", r: (r) => esc(A.when(r.at)) }] })}</section>
      <section class="card"><div class="card__head"><h2>How your account is protected</h2></div><ul style="list-style:disc;padding-left:18px;display:grid;gap:5px;color:var(--ink-2)"><li>Only a salted PBKDF2 hash of your password is stored.</li><li>Five wrong passwords lock the account for 15 minutes. Sign-ins are also limited per network.</li><li>Sessions end after 12 idle hours, or 7 days at most.</li><li>Every change is checked on the server and written to the activity log.</li></ul></section>`;
    A.passwords(out);
    $("[data-pw]", out).addEventListener("submit", async (e) => {
      e.preventDefault(); const f = e.target;
      if (!f.current.value || !f.password.value) { A.toast("Fill in all three fields.", { error: true }); return; }
      if (f.password.value !== f.confirm.value) { A.toast("The two new passwords don't match.", { error: true }); f.confirm.focus(); return; }
      const r = await A.run($("[type=submit]", f), () => A.must("auth/password", { method: "POST", body: { current: f.current.value, password: f.password.value } }));
      if (r) { A.toast(r.message); security(out).catch(A.oops); }
    });
    out.onclick = async (e) => {
      const one = e.target.closest("[data-end]"), all = e.target.closest("[data-others]"); if (!one && !all) return;
      const r = await A.run(one || all, () => (one ? A.must("sessions/revoke", { method: "POST", body: { id: one.dataset.end } }) : A.must("sessions/revoke-others", { method: "POST" })));
      if (r) { A.toast(one ? "That session was signed out." : "Other sessions signed out."); security(out).catch(A.oops); }
    };
  }

  function appearance(out) {
    const set = (key, title, text, items, def) => `<section class="card"><div class="bar"><div style="flex:1 1 240px"><h2>${title}</h2><p class="muted">${text}</p></div>${A.seg(`pref-${key}`, items, A.prefs.get(key, def), title)}</div></section>`;
    out.innerHTML = set("theme", "Theme", "System follows your device.", [["light", "Light"], ["dark", "Dark"], ["system", "System"]], "system") + set("density", "Density", "Compact fits more rows on the screen.", [["comfortable", "Comfortable"], ["compact", "Compact"]], "comfortable") + set("side", "Sidebar", "On wide screens.", [["open", "Expanded"], ["mini", "Icons only"]], "open") + '<p class="muted small">Saved in this browser only.</p>';
    out.onclick = (e) => { for (const k of ["theme", "density", "side"]) { const b = e.target.closest(`[data-pref-${k}]`); if (b) { A.prefs.set(k, b.getAttribute(`data-pref-${k}`)); appearance(out); $(`[data-pref-${k}="${A.prefs.get(k)}"]`, out).focus(); } } };
  }

  /* ---------------------------------------------------------------- activity log */
  const FACTS = { is_active: (v) => (v ? "reactivated" : "deactivated"), role: (v) => `role set to ${v}`, reset_password: () => "new temporary password", password_hash: () => "new temporary password" };
  const readable = (detail) => {
    if (!/^\{/.test(detail || "")) return detail;
    try { return Object.entries(JSON.parse(detail)).filter(([, v]) => v !== false && v != null).map(([k, v]) => (FACTS[k] ? FACTS[k](v) : `${k.replace(/_/g, " ")}: ${v}`)).join(", "); } catch { return detail; }
  };
  const log = { q: "", action: "" };
  A.routes.activity = { title: "Activity Logs", icon: "list", async view(root) {
    root.innerHTML = `<div class="stack">${head({ title: "Activity log", desc: "Every sign-in and change made in this panel." })}<div class="bar">${A.search(log.q, "Search account, item or detail")}<select class="in in--auto" data-a aria-label="Type">${[["", "All activity"], ["login", "Sign-ins"], ["password", "Passwords"], ["sessions", "Sessions"], ["user", "Admin users"], ["content", "Content"], ["media", "Media"], ["freelance", "Freelancing page"], ["review", "Reviews"], ["inquiry", "Inquiries"], ["message", "Messages"], ["publish", "Publishing"], ["site", "Site visibility"], ["email", "Email"]].map(([v, t]) => `<option value="${v}">${t}</option>`).join("")}</select></div><section class="card card--flush" data-out>${A.skeleton("block")}</section><div><button class="btn" type="button" data-older hidden>Load older</button></div></div>`;
    const out = $("[data-out]", root), older = $("[data-older]", root); $("[data-a]", root).value = log.action; let rows = [], turn = 0;
    const tone = (a) => (/failed|locked|rate_limited/.test(a) ? "bad" : /deleted|\.delete$|maintenance_on/.test(a) ? "warn" : "");
    const load = async (before = "") => {
      const mine = ++turn, d = await A.must(`audit?before=${before}&q=${encodeURIComponent(log.q)}&action=${encodeURIComponent(log.action)}`); if (mine !== turn || !root.isConnected) return;
      rows = before ? [...rows, ...d.items] : d.items; older.hidden = d.items.length < 100;
      out.innerHTML = table({ rows, empty: A.empty("No activity matches", "Try another search or type.", { ic: "list" }), cols: [
        { h: "Event", cls: "c-main", r: (r) => `<span class="tb__title">${esc(A.actionLabel(r.action))}</span>${tone(r.action) ? ` ${pill(tone(r.action) === "bad" ? "Alert" : "Removed", tone(r.action))}` : ""}<span class="tb__sub">${esc([r.target, readable(r.detail)].filter(Boolean).join(": "))}</span>` },
        { h: "By", label: "By", r: (r) => esc(r.user_email || "–") }, { h: "IP address", label: "IP", r: (r) => esc(r.ip || "–") }, { h: "When", cls: "r", r: (r) => esc(A.when(r.at)) }] });
    };
    older.addEventListener("click", () => A.run(older, () => load(rows.at(-1).id)));
    $("[data-q]", root).addEventListener("input", A.debounce((e) => { log.q = e.target.value.trim(); load().catch(A.oops); }, 300));
    $("[data-a]", root).addEventListener("change", (e) => { log.action = e.target.value; load().catch(A.oops); });
    await load();
  } };
})();
