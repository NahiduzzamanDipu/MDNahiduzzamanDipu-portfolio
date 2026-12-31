/* Communication: contact messages, project inquiries (same two-pane inbox) and email notifications. */
(() => {
  "use strict";
  const A = window.Admin;
  const { $, $$, esc, on, fmt, icon, pill, head, metric, table } = A;

  /**
   * Two-pane inbox. o: { key, title, desc, items(), load(), statuses: [[value, label]], status(x), isNew(x), time(x), who(x), line(x), preview(x), detail(x), opened?(x), text(x), empty }.
   * Opening an item changes the address but doesn't reload the list.
   */
  const state = {};
  async function inbox(root, o, openId) {
    await o.load();
    const st = (state[o.key] ||= { q: "", f: "" });
    let cur = openId || "";
    root.innerHTML = `<div class="stack">${head({ title: o.title, desc: o.desc, actions: `<button class="btn" type="button" data-reload>${icon("refresh")}Refresh</button>` })}<div class="bar"><span data-tabs></span><span class="bar__grow"></span>${A.search(st.q, `Search ${o.many}`)}</div><section class="card card--flush inbox"><div class="inbox__list" data-list></div><div class="inbox__read" data-read tabindex="-1"></div></section></div>`;
    const box = $(".inbox", root), listEl = $("[data-list]", root), read = $("[data-read]", root);
    const paint = () => {
      const all = o.items(), base = o.base ? all.filter(o.base) : all;
      $("[data-tabs]", root).innerHTML = A.seg("f", [["", o.allLabel || "All", base.length], ...o.statuses.map(([v, t]) => [v, t, all.filter((x) => o.status(x) === v).length])], st.f, "Status");
      const rows = (st.f ? all.filter((x) => o.status(x) === st.f) : base).filter((x) => !st.q || o.text(x).toLowerCase().includes(st.q.toLowerCase()));
      listEl.innerHTML = rows.map((x) => `<a class="inbox__item${o.isNew(x) ? " is-new" : ""}" href="#/${o.key}/${esc(x.id)}" data-open="${esc(x.id)}"${String(x.id) === cur ? ' aria-current="true"' : ""}><span class="inbox__row"><strong>${o.isNew(x) ? '<span class="sr-only">New: </span>' : ""}${esc(o.who(x))}</strong><time>${esc(A.ago(o.time(x)))}</time></span><p>${esc(o.line(x))}</p><p>${esc(o.preview(x).slice(0, 120))}</p></a>`).join("")
        || (all.length ? A.empty("Nothing here", "Try another filter or search.", { ic: "search" }) : A.empty(o.empty[0], o.empty[1]));
      const x = all.find((y) => String(y.id) === cur);
      box.classList.toggle("is-reading", Boolean(x));
      read.innerHTML = x ? `<button class="btn btn--sm btn--quiet only-s" type="button" data-back style="margin:0 0 10px -8px">${icon("left")}Back</button>${o.detail(x)}` : A.empty(all.length ? "Choose one to read" : "Nothing to read yet", "", { ic: "mail" });
    };
    const open = async (id) => {
      if (cur && String(id) !== cur && A.guard?.() && !(await A.forms.discard())) return;
      cur = String(id); history.replaceState(null, "", `#/${o.key}${cur ? `/${cur}` : ""}`); paint(); read.scrollTop = 0;
      if (innerWidth <= 760) scrollTo(0, 0);
      const x = o.items().find((y) => String(y.id) === cur);
      if (x) { read.focus({ preventScroll: true }); if (o.opened && await o.opened(x)) paint(); }
    };
    on(root, "click", "[data-open]", (a, e) => { if (e.ctrlKey || e.metaKey || e.shiftKey) return; e.preventDefault(); open(a.dataset.open); });
    on(root, "click", "[data-back]", () => open(""));
    on(root, "click", "[data-f]", (b) => { st.f = b.dataset.f; paint(); });
    on(root, "click", "[data-reload]", async (b) => { const ok = await A.run(b, async () => { await o.load(); return true; }); if (ok) { paint(); A.pulse(true); } });
    $("[data-q]", root).addEventListener("input", A.debounce((e) => { st.q = e.target.value.trim(); paint(); }));
    paint();
    if (cur) open(cur);
    return { paint, close: () => open(""), current: () => o.items().find((y) => String(y.id) === cur) };
  }
  const mailto = (to, subject) => `mailto:${esc(to)}?subject=${encodeURIComponent(subject)}`;
  const block = (t, x) => (x ? `<div class="mail__block"><h3>${t}</h3><p class="prose">${esc(x)}</p></div>` : "");
  const undelivered = '<p class="alert alert--warn" style="margin-top:14px"><span>The notification email for this one failed. It is saved only here.</span></p>';

  /* ---------------------------------------------------------------- contact messages */
  let messages = [];
  A.routes.messages = { title: "Contact Messages", icon: "inbox", crumb: () => "", async view(root, { params }) {
    const set = async (m, status) => { await A.must(`messages/${m.id}`, { method: "POST", body: { status } }); m.status = status; A.pulse(); };
    const box = await inbox(root, {
      key: "messages", many: "messages", title: "Contact messages", desc: "Sent from the contact form on the site. Every message is also emailed to you.", allLabel: "Inbox",
      load: async () => { messages = (await A.must("messages?status=all")).items; }, items: () => messages, base: (m) => ["unread", "read"].includes(m.status),
      statuses: [["unread", "Unread"], ["read", "Read"], ["archived", "Archived"], ["spam", "Spam"]], status: (m) => m.status, isNew: (m) => m.status === "unread", time: (m) => m.created_at,
      who: (m) => m.name, line: (m) => m.subject || "(no subject)", preview: (m) => m.message, text: (m) => [m.name, m.email, m.company, m.subject, m.message, m.opportunity].join(" "),
      empty: ["No messages yet", "Messages from the contact form appear here."],
      opened: async (m) => { if (m.status !== "unread") return false; try { await set(m, "read"); return true; } catch (e) { A.oops(e); return false; } },
      detail: (m) => `<div class="mail__head"><div style="min-width:0"><h2>${esc(m.subject || "(no subject)")}</h2><p class="mail__from"><strong>${esc(m.name)}</strong><a href="mailto:${esc(m.email)}">${esc(m.email)}</a></p></div>
          <div class="acts"><a class="btn btn--sm btn--primary" href="${mailto(m.email, `Re: ${m.subject || "your message"}`)}">${icon("reply")}Reply</a><button class="btn btn--sm" type="button" data-set="${m.status === "unread" ? "read" : "unread"}">${icon("mail")}Mark ${m.status === "unread" ? "read" : "unread"}</button><button class="ib" type="button" data-more aria-haspopup="menu" aria-expanded="false" aria-label="More actions">${icon("more")}</button></div></div>
        ${m.emailed ? "" : undelivered}<div class="mail__block"><p class="prose">${esc(m.message)}</p></div>
        <div class="mail__block"><dl class="kv"><dt>Received</dt><dd>${esc(A.when(m.created_at))}</dd><dt>About</dt><dd>${esc(m.opportunity || "–")}</dd>${m.company ? `<dt>Company</dt><dd>${esc(m.company)}</dd>` : ""}${m.country ? `<dt>Country</dt><dd>${esc(A.country(m.country))}</dd>` : ""}${m.page ? `<dt>Sent from</dt><dd>${esc(m.page)}</dd>` : ""}<dt>Status</dt><dd>${esc(m.status.replace(/^./, (c) => c.toUpperCase()))}</dd></dl></div>`,
    }, params[0]);
    const change = async (status, btn) => { const m = box.current(); const ok = await A.run(btn, async () => { await set(m, status); return true; }); if (ok) { A.toast({ read: "Marked read.", unread: "Marked unread.", archived: "Archived.", spam: "Moved to spam." }[status]); if (["archived", "spam", "unread"].includes(status)) box.close(); else box.paint(); } };
    on(root, "click", "[data-set]", (b) => change(b.dataset.set, b));
    on(root, "click", "[data-more]", (b) => {
      const m = box.current();
      A.menu(b, [m.status === "archived" || m.status === "spam" ? { label: "Move to inbox", icon: "inbox", act: () => change("read", b) } : { label: "Archive", icon: "archive", act: () => change("archived", b) }, m.status !== "spam" && { label: "Mark as spam", icon: "ban", act: () => change("spam", b) }, { label: "Copy email address", icon: "copy", act: () => A.copy(m.email) }, "-",
        { label: "Delete", icon: "trash", danger: true, act: async () => {
          if (!(await A.confirmBox({ title: "Delete this message?", text: "It is removed from the admin panel permanently. The copy in your email isn't affected.", ok: "Delete", danger: true }))) return;
          try { await A.must(`messages/${m.id}`, { method: "DELETE" }); messages = messages.filter((x) => x !== m); box.close(); A.toast("Message deleted."); A.pulse(); } catch (e) { A.oops(e); }
        } }]);
    });
  } };

  /* ---------------------------------------------------------------- project inquiries */
  const ISTAT = [["new", "New"], ["contacted", "Contacted"], ["converted", "Converted"], ["closed", "Closed"]];
  A.routes.inquiries = { title: "Project Inquiries", icon: "briefcase", crumb: () => "", async view(root, { params }) {
    const opt = await A.freelanceOptions(), S = A.inquiries, path = (q) => `freelance/inquiries/${encodeURIComponent(q.id)}`;
    const box = await inbox(root, {
      key: "inquiries", many: "inquiries", title: "Project inquiries", desc: "Sent from “Start a project” on the freelancing page.", load: () => S.load(), items: () => S.items, statuses: ISTAT,
      status: (q) => q.status, isNew: (q) => q.status === "new", time: (q) => q.created, who: (q) => q.name + (q.company ? `, ${q.company}` : ""), line: (q) => opt.project_types[q.project_type] || q.project_type, preview: (q) => q.description,
      text: (q) => [q.name, q.email, q.company, q.description, q.features, q.additional, q.note, opt.project_types[q.project_type]].join(" "), empty: ["No inquiries yet", "Project requests from the freelancing page appear here."],
      detail: (q) => `<div class="mail__head"><div style="min-width:0"><h2>${esc(opt.project_types[q.project_type] || q.project_type)}</h2><p class="mail__from"><strong>${esc(q.name)}</strong><a href="mailto:${esc(q.email)}">${esc(q.email)}</a></p></div>
          <div class="acts"><a class="btn btn--sm btn--primary" href="${mailto(q.email, "Re: your project inquiry")}">${icon("reply")}Reply</a><button class="ib" type="button" data-del aria-label="Delete inquiry" title="Delete">${icon("trash")}</button></div></div>${q.emailed ? "" : undelivered}
        <div class="mail__block"><label class="f" style="max-width:240px"><span class="f__label">Status</span><select class="in" data-status>${ISTAT.map(([v, t]) => `<option value="${v}"${q.status === v ? " selected" : ""}>${t}</option>`).join("")}</select></label></div>
        <div class="mail__block"><dl class="kv"><dt>Budget</dt><dd>${esc(opt.budgets[q.budget] || q.budget)}</dd><dt>Timeline</dt><dd>${esc(opt.timelines[q.timeline] || q.timeline)}</dd>${q.company ? `<dt>Company</dt><dd>${esc(q.company)}</dd>` : ""}<dt>Received</dt><dd>${esc(A.when(q.created))}</dd>${q.meta?.Country ? `<dt>Country</dt><dd>${esc(A.country(q.meta.Country))}</dd>` : ""}</dl></div>
        ${block("Description", q.description)}${block("Required features", q.features)}${block("Additional information", q.additional)}
        <div class="mail__block"><label class="f"><span class="f__label">Private note</span><textarea class="in" rows="3" maxlength="2000" data-note>${esc(q.note)}</textarea></label><button class="btn btn--sm" type="button" data-savenote style="margin-top:8px">Save note</button></div>`,
    }, params[0]);
    const note = () => $("[data-note]", root);
    on(root, "change", "[data-status]", async (s) => {
      const q = box.current(), typed = note().value; s.disabled = true;
      try { S.put((await A.must(path(q), { method: "POST", body: { status: s.value } })).item); A.toast(`Marked ${s.value}.`); A.pulse(true); } catch (e) { A.oops(e); }
      box.paint(); if (note()) note().value = typed;
    });
    on(root, "click", "[data-savenote]", async (b) => { const r = await A.run(b, () => A.must(path(box.current()), { method: "POST", body: { note: note().value } })); if (r) { S.put(r.item); A.toast("Note saved."); } });
    on(root, "click", "[data-del]", async (b) => {
      const q = box.current();
      if (!(await A.confirmBox({ title: "Delete this inquiry?", text: `${q.name}'s inquiry and your note are removed permanently. The email copy isn't affected.`, ok: "Delete", danger: true }))) return;
      if (await A.run(b, () => A.must(path(q), { method: "DELETE" }))) { S.drop(q.id); box.close(); A.toast("Inquiry deleted."); A.pulse(true); }
    });
    A.guard = () => Boolean(box.current() && note()?.isConnected && note().value !== (box.current().note || ""));
  } };

  /* ---------------------------------------------------------------- email notifications */
  A.routes.email = { title: "Email Notifications", icon: "mail", async view(root) {
    const d = await A.must("email"), owner = A.me.role === "owner";
    root.innerHTML = `<div class="stack">${head({ title: "Email notifications", desc: "The site emails you about contact messages, project inquiries and new reviews.", actions: owner ? `<button class="btn btn--primary" type="button" data-test${d.configured ? "" : " disabled"}>${icon("publish")}Send a test email</button>` : "" })}
      ${d.configured ? "" : '<div class="alert"><span>Email isn\'t connected: the RESEND_API_KEY secret is missing in Cloudflare. Submissions are still saved here.</span></div>'}
      ${d.configured && d.default_sender ? '<div class="alert alert--info"><span>You are using Resend\'s shared sender, which delivers only to your own address. To email reviewers and other admins, verify your domain in Resend and set CONTACT_FROM in Cloudflare.</span></div>' : ""}
      <div class="metrics">${metric({ label: "Email service", ic: "mail", value: d.configured ? "Connected" : "Off", note: "Resend" })}${metric({ label: "Delivered to you", ic: "check", value: fmt(d.sent), note: "Of the latest submissions" })}${metric({ label: "Failed", ic: "alert", value: fmt(d.failed), note: d.failed ? "Saved here only" : "None" })}${metric({ label: "Notifications", ic: "bell", value: "3", note: "Messages, inquiries, reviews" })}</div>
      <div class="grid g21"><section class="card card--flush"><div class="card__head"><h2>Delivery log</h2></div>${table({ rows: d.log, empty: A.empty("Nothing sent yet", "Each contact message and inquiry is listed here with its delivery result.", { ic: "mail" }), cols: [
        { h: "Submission", cls: "c-main", r: (r) => `<a class="tb__title" href="#/${r.kind === "message" ? "messages" : "inquiries"}/${esc(r.id)}">${esc(r.name)}</a><span class="tb__sub">${esc(r.subject)}</span>` },
        { h: "Type", r: (r) => (r.kind === "message" ? "Message" : "Inquiry") }, { h: "Result", r: (r) => (r.sent ? pill("Delivered", "ok", "check") : pill("Failed", "bad", "alert")) }, { h: "When", cls: "r", r: (r) => esc(A.ago(r.at)) }] })}</section>
      <section class="card"><div class="card__head"><h2>Setup</h2></div><dl class="kv"><dt>Sent to</dt><dd>${esc(d.to)}</dd><dt>Sent from</dt><dd>${esc(d.from)}</dd></dl><p class="muted small" style="margin-top:14px">For safety these are set in Cloudflare Pages (<code>CONTACT_TO</code>, <code>CONTACT_FROM</code>), not here.</p></section></div></div>`;
    on(root, "click", "[data-test]", async (b) => { const r = await A.run(b, () => A.must("email/test", { method: "POST" })); if (r) A.toast(r.message); });
  } };
})();
