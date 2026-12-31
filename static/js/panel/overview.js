/* Overview screens: dashboard, website analytics, traffic sources, live visitors. All numbers come from D1/KV. */
(() => {
  "use strict";
  const A = window.Admin;
  const { $, $$, esc, on, fmt, plural, dur, icon, pill, head, metric, delta, table, charts } = A;
  const VISITS = [{ key: "visitors", name: "Visitors" }, { key: "views", name: "Page views" }];
  const DEVICE = { Desktop: "desktop", Mobile: "mobile", Tablet: "tablet" };
  const dayRow = (r) => ({ label: A.day(r.day), full: new Date(`${r.day}T00:00:00Z`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }), visitors: r.visitors, views: r.views });

  /* ---------------------------------------------------------------- activity labels, shared with the activity log */
  const ACTIONS = {
    "login.success": "Signed in", "login.failed": "Failed sign-in", "login.locked": "Sign-in while locked", "login.locked_now": "Account locked", "login.rate_limited": "Sign-ins rate-limited", logout: "Signed out",
    "password.changed": "Changed password", "password.initial_change": "Replaced temporary password", "password.change_failed": "Failed password change", "password.reset_requested": "Asked for a password reset", "password.reset_requested_unknown": "Reset asked for unknown address", "password.reset_completed": "Reset password",
    "user.created": "Added an admin", "user.updated": "Changed an admin", "profile.updated": "Updated profile", "sessions.revoked_others": "Signed out other sessions", "sessions.revoked_one": "Signed out a session",
    "message.read": "Marked message read", "message.unread": "Marked message unread", "message.archived": "Archived message", "message.spam": "Marked message as spam", "message.deleted": "Deleted message",
    "inquiry.contacted": "Inquiry marked contacted", "inquiry.converted": "Inquiry marked converted", "inquiry.closed": "Closed inquiry", "inquiry.new": "Reopened inquiry", "inquiry.note_saved": "Saved inquiry note", "inquiry.deleted": "Deleted inquiry",
    "review.approve": "Published review", "review.reject": "Rejected review", "review.hide": "Hid review", "review.spam": "Marked review as spam", "review.delete": "Deleted review", "review.feature": "Featured review", "review.unfeature": "Unfeatured review", "review.verified-client": "Confirmed client", "review.not-verified-client": "Removed client mark", "review.new-link": "Created confirmation link",
    "freelance.catalog.saved": "Updated freelancing page", "freelance.catalog.reset": "Reset freelancing page", "freelance.media.uploaded": "Uploaded screenshot",
    "content.created": "Added content", "content.updated": "Edited content", "content.deleted": "Deleted content", "content.reordered": "Reordered content", "media.uploaded": "Uploaded file", "media.deleted": "Deleted file",
    "publish.requested": "Started publishing", "publish.failed": "Publishing failed", "site.maintenance_on": "Took the site offline", "site.maintenance_off": "Brought the site online", "email.test": "Sent a test email",
  };
  A.actionLabel = (a) => ACTIONS[a] || a.replace(/[._]/g, " ").replace(/^./, (c) => c.toUpperCase());

  /* ---------------------------------------------------------------- dashboard */
  A.routes.dashboard = { title: "Dashboard", icon: "dashboard", async view(root) {
    const d = await A.must("dashboard"), h = d.headline;
    A.pulse(true);
    const none = "Not available";
    root.innerHTML = `<div class="stack">${head({ title: "Dashboard", desc: new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" }) })}
      <div class="metrics">
        ${metric({ label: "Total visitors", ic: "users", href: "#/analytics", value: fmt(h.total_visitors), note: `${fmt(h.last_7)} in the last 7 days` })}
        ${metric({ label: "Today's visitors", ic: "user", href: "#/analytics", value: fmt(h.today), note: delta(h.today, d.compare.today, "this time yesterday") || `${fmt(h.yesterday)} yesterday` })}
        ${metric({ label: "Total page views", ic: "eye", href: "#/analytics", value: fmt(h.total_pageviews), note: delta(d.views_7, d.compare.views_7, "the week before") || `${fmt(d.views_7)} in the last 7 days` })}
        ${metric({ label: "Active right now", ic: "pulse", href: "#/live", value: fmt(d.live.active), attr: "data-live", note: "Last 100 seconds" })}
        ${metric({ label: "Total projects", ic: "folder", href: "#/projects", value: fmt(d.projects?.total), note: d.projects ? `${fmt(d.projects.published)} published` : none })}
        ${metric({ label: "Published reviews", ic: "star", href: "#/reviews", value: fmt(d.reviews?.published), note: d.reviews ? (d.reviews.pending ? `${fmt(d.reviews.pending)} waiting for approval` : "None waiting") : none })}
        ${metric({ label: "Average rating", ic: "award", href: "#/reviews", value: d.reviews?.average ? d.reviews.average.toFixed(1) : "–", note: d.reviews?.average ? "Out of 5, published reviews" : "No published reviews yet" })}
        ${metric({ label: "Pending inquiries", ic: "briefcase", href: "#/inquiries", value: fmt(d.inquiries?.pending), note: d.inquiries ? `${fmt(d.inquiries.total)} received in total` : none })}
      </div>
      <div class="grid g21">
        <section class="card"><div class="card__head"><h2>Last 14 days</h2><a class="link" href="#/analytics">Open analytics</a></div><div data-chart></div>${charts.legend(VISITS)}${charts.asTable(d.trend.map(dayRow), VISITS)}</section>
        <section class="card"><div class="card__head"><h2>Needs your attention</h2></div><ul class="rows" data-todo></ul></section>
      </div>
      <div class="grid g2">
        <section class="card"><div class="card__head"><h2>On the site now</h2><a class="link" href="#/live">Live view</a></div><div data-pages></div></section>
        <section class="card"><div class="card__head"><h2>Recent admin activity</h2><a class="link" href="#/activity">Full log</a></div>
          <ul class="rows">${d.recent.map((r) => `<li><span class="rows__main"><strong>${esc(A.actionLabel(r.action))}</strong>${r.target ? `<span class="muted small">${esc(r.target)}</span>` : ""}</span><time class="muted small" title="${esc(A.when(r.at))}">${esc(A.ago(r.at))}</time></li>`).join("") || '<li class="muted">Nothing yet.</li>'}</ul></section>
      </div></div>`;
    charts.line($("[data-chart]", root), { rows: d.trend.map(dayRow), series: VISITS, name: "Visitors and page views, last 14 days" });
    const todo = [
      [d.unread_messages, "inbox", "unread message", "unread messages", "#/messages"],
      [d.inquiries?.pending, "briefcase", "new project inquiry", "new project inquiries", "#/inquiries"],
      [d.reviews?.pending, "star", "review to approve", "reviews to approve", "#/reviews"],
    ].filter(([n]) => n).map(([n, ic, one, many, to]) => `<li><a class="rows__go" href="${to}"><span class="glyph">${icon(ic)}</span><strong>${plural(n, one, many)}</strong></a>${icon("right", "ic--s")}</li>`);
    const paintTodo = (p) => {
      const list = [...todo];
      if (p?.unpublished) list.push(`<li><a class="rows__go" href="#/publish"><span class="glyph">${icon("publish")}</span><strong>Website edits not published yet</strong></a>${icon("right", "ic--s")}</li>`);
      if (p?.undelivered) list.push(`<li><a class="rows__go" href="#/email"><span class="glyph">${icon("alert")}</span><strong>${plural(p.undelivered, "message")} not delivered by email</strong></a>${icon("right", "ic--s")}</li>`);
      $("[data-todo]", root).innerHTML = list.join("") || `<li class="muted">${icon("check")}<span>All caught up. New messages, inquiries and reviews show up here.</span></li>`;
    };
    paintTodo(A.lastPulse);
    const onPulse = (e) => { if (!root.isConnected) document.removeEventListener("adm:pulse", onPulse); else paintTodo(e.detail); };
    document.addEventListener("adm:pulse", onPulse);
    const paint = (l) => { $("[data-live]", root).textContent = fmt(l.active); $("[data-pages]", root).innerHTML = charts.bars(l.pages, { label: (r) => r.path, value: (r) => r.count, none: "Nobody is browsing right now." }); };
    paint(d.live);
    A.poll(async () => paint(await A.must("live")), 20000, false);
  } };

  /* ---------------------------------------------------------------- date range, shared by analytics and sources */
  const DAY = 86400000;
  const iso = (t) => new Date(t + 6 * 3600000).toISOString().slice(0, 10); // days are Dhaka days
  const range = { preset: "30", from: "", to: "" };
  const span = () => (range.preset === "custom" ? { from: range.from, to: range.to } : { from: iso(Date.now() - (+range.preset - 1) * DAY), to: iso(Date.now()) });
  function rangeBar() {
    const { from, to } = span();
    return `<div class="bar">${A.seg("preset", [["1", "Today"], ["7", "7 days"], ["30", "30 days"], ["90", "90 days"], ["custom", "Custom"]], range.preset, "Date range")}
      <form class="bar" data-custom${range.preset === "custom" ? "" : " hidden"}><label class="sr-only" for="r-from">From</label><input class="in in--auto" id="r-from" type="date" name="from" value="${from}" max="${iso(Date.now())}" required><span class="muted">to</span><label class="sr-only" for="r-to">To</label><input class="in in--auto" id="r-to" type="date" name="to" value="${to}" max="${iso(Date.now())}" required><button class="btn" type="submit">Apply</button></form></div>`;
  }
  function wireRange(root, reload) {
    on(root, "click", "[data-preset]", (b) => {
      if (b.dataset.preset === "custom") { $("[data-custom]", root).hidden = false; $$("[data-preset]", root).forEach((x) => x.setAttribute("aria-pressed", String(x === b))); $("#r-from", root).focus(); return; }
      range.preset = b.dataset.preset; reload();
    });
    on(root, "submit", "[data-custom]", (f, e) => {
      e.preventDefault();
      if (!f.from.value || !f.to.value) { A.toast("Choose both dates.", { error: true }); return; }
      if (f.from.value > f.to.value) { A.toast("The first date must come before the second.", { error: true }); return; }
      Object.assign(range, { preset: "custom", from: f.from.value, to: f.to.value }); reload();
    });
  }
  const rangeText = () => { const { from, to } = span(); return from === to ? A.day(from) : `${A.day(from)} to ${A.day(to)}`; };
  /** Keeps the filter bar in place while the results below reload; the latest request wins. */
  function ranged(root, title, desc, load) {
    root.innerHTML = `<div class="stack">${head({ title, desc })}<div data-range></div><div data-out></div></div>`;
    let turn = 0;
    const go = async () => {
      const mine = ++turn, out = $("[data-out]", root);
      $("[data-range]", root).innerHTML = rangeBar();
      if (out.children.length) out.style.opacity = ".5"; else out.innerHTML = A.skeleton("block");
      try { const { from, to } = span(); await load(out, `from=${from}&to=${to}`, () => mine === turn && root.isConnected); } catch (e) { if (mine === turn && !e?.handled) { out.innerHTML = A.failBox(e); $("[data-retry]", out).onclick = go; } } finally { if (mine === turn) out.style.opacity = ""; }
    };
    wireRange(root, go);
    return go();
  }

  /* ---------------------------------------------------------------- analytics */
  let bucket = "days";
  A.routes.analytics = { title: "Website Analytics", icon: "chart", view: (root) => ranged(root, "Website analytics", "First-party numbers for this site only. Days follow Dhaka time.", async (out, qs, current) => {
    const d = await A.must(`analytics?${qs}`);
    if (!current()) return;
    const t = d.totals, p = d.previous, vs = "the period before";
    const sets = {
      hours: d.hours?.map((r) => ({ label: r.hour, visitors: r.visitors, views: r.views })),
      days: d.days.map(dayRow),
      weeks: d.weeks.map((r) => ({ label: A.day(r.week_of), full: `Week from ${A.day(r.week_of)}`, visitors: r.visitors, views: r.views })),
      months: d.months.map((r) => { const m = new Date(`${r.month}-01T00:00:00Z`).toLocaleDateString("en-GB", { month: "short", year: "numeric", timeZone: "UTC" }); return { label: m, visitors: r.visitors, views: r.views }; }),
    };
    let view = d.hours ? "hours" : bucket;
    out.innerHTML = `<div class="stack">
      <div class="metrics">
        ${metric({ label: "Visitors", ic: "users", value: fmt(t.visitors), note: delta(t.visitors, p?.visitors, vs) || "Unique people" })}
        ${metric({ label: "Page views", ic: "eye", value: fmt(t.pageviews), note: delta(t.pageviews, p?.pageviews, vs) || `${t.pages_per_session} per session` })}
        ${metric({ label: "Average session", ic: "clock", value: dur(t.avg_session_seconds), note: delta(t.avg_session_seconds, p?.avg_session_seconds, vs) || plural(t.sessions, "session") })}
        ${metric({ label: "Bounce rate", ic: "route", value: t.bounce_rate == null ? "–" : `${t.bounce_rate}%`, note: (p?.bounce_rate != null && t.bounce_rate != null && delta(t.bounce_rate, p.bounce_rate, vs, { good: "down", unit: " pts" })) || "One page, under 10 s" })}
      </div>
      <section class="card"><div class="card__head"><h2>Visitors and page views</h2>${d.hours ? '<span class="muted small">By hour</span>' : A.seg("bucket", [["days", "Daily"], ["weeks", "Weekly"], ["months", "Monthly"]], view, "Group by")}</div><div data-chart></div>${charts.legend(VISITS)}<div data-table></div></section>
      <div class="grid g21">
        <section class="card card--flush"><div class="card__head"><h2>Top pages</h2><span class="muted small">${esc(rangeText())}</span></div>${table({ rows: d.pages, empty: A.empty("No page views in this range", "Choose a longer range to see your top pages.", { ic: "eye" }), cols: [
          { h: "Page", cls: "c-main", r: (r) => `<a class="tb__title" href="${esc(r.path)}" target="_blank" rel="noopener">${esc(r.path)}</a><span class="tb__sub">${esc(r.title)}</span>` },
          { h: "Views", cls: "r", label: "Views", r: (r) => fmt(r.views) }, { h: "Visitors", cls: "r", label: "Visitors", r: (r) => fmt(r.visitors) }] })}</section>
        <div class="stack">
          <section class="card"><div class="card__head"><h2>New and returning</h2></div>${charts.split([{ label: "New visitors", value: t.new_visitors }, { label: "Returning visitors", value: t.returning_visitors }])}</section>
          <section class="card"><div class="card__head"><h2>Devices</h2><span class="muted small">Sessions</span></div>${charts.split(["Desktop", "Mobile", "Tablet"].map((k) => ({ label: k, icon: DEVICE[k], value: d.devices.find((x) => x.label === k)?.sessions || 0 })))}</section>
        </div>
      </div>
      <div class="grid g3">
        <section class="card"><div class="card__head"><h2>Traffic sources</h2><a class="link" href="#/sources">Details</a></div>${charts.bars(d.sources.slice(0, 7), { total: t.sessions })}</section>
        <section class="card"><div class="card__head"><h2>Countries</h2><span class="muted small">Approximate</span></div>${charts.bars(d.countries.slice(0, 7), { label: (r) => A.country(r.label), total: t.sessions })}</section>
        <section class="card"><div class="card__head"><h2>Browsers</h2></div>${charts.bars(d.browsers.slice(0, 7), { total: t.sessions })}</section>
      </div>
      <p class="muted small">No cookies and no third parties. Bots, admin pages and browsers that send Do Not Track or Global Privacy Control aren't counted. Someone who comes back within the range counts as both new and returning.</p></div>`;
    const paint = () => { charts.line($("[data-chart]", out), { rows: sets[view], series: VISITS, height: 260, name: "Visitors and page views" }); $("[data-table]", out).innerHTML = charts.asTable(sets[view], VISITS, view === "hours" ? "Hour" : "Period"); };
    paint();
    $$("[data-bucket]", out).forEach((b) => b.addEventListener("click", () => { bucket = view = b.dataset.bucket; $$("[data-bucket]", out).forEach((x) => x.setAttribute("aria-pressed", String(x === b))); paint(); }));
  }) };

  /* ---------------------------------------------------------------- traffic sources */
  A.routes.sources = { title: "Traffic Sources", icon: "route", view: (root) => ranged(root, "Traffic sources", "How people arrive: search, social, links on other sites, campaigns (utm_source) or directly.", async (out, qs, current) => {
    const d = await A.must(`analytics/sources?${qs}`);
    if (!current()) return;
    out.innerHTML = `<div class="stack"><div class="grid g3">
        <section class="card"><div class="card__head"><h2>Channels</h2><span class="muted small">${plural(d.sessions, "session")}</span></div>${charts.bars(d.channels, { total: d.sessions })}</section>
        <section class="card"><div class="card__head"><h2>Landing pages</h2><span class="muted small">First page seen</span></div>${charts.bars(d.landing.slice(0, 8), { total: d.sessions })}</section>
        <section class="card"><div class="card__head"><h2>Referring sites</h2></div>${charts.bars(d.referrers.slice(0, 8), { none: "No visits came from other sites in this range." })}</section>
      </div>
      <section class="card card--flush"><div class="card__head"><h2>All sources</h2><span class="muted small">${esc(rangeText())}</span></div>${table({ rows: d.sources, empty: A.empty("No sessions in this range", "Choose a longer range.", { ic: "route" }), cols: [
        { h: "Source", cls: "c-main", r: (r) => `<span class="tb__title">${esc(r.label.replace(/^\w+: /, ""))}</span>` }, { h: "Channel", r: (r) => pill(r.channel) },
        { h: "Sessions", cls: "r", label: "Sessions", r: (r) => fmt(r.sessions) }, { h: "Visitors", cls: "r", label: "Visitors", r: (r) => fmt(r.visitors) }, { h: "Page views", cls: "r", label: "Views", r: (r) => fmt(r.views) },
        { h: "Avg. session", cls: "r", label: "Avg.", r: (r) => dur(r.avg_session_seconds) }, { h: "Bounce rate", cls: "r", label: "Bounce", r: (r) => `${r.bounce_rate}%` }] })}</section></div>`;
  }) };

  /* ---------------------------------------------------------------- live visitors */
  A.routes.live = { title: "Live Visitors", icon: "pulse", async view(root) {
    root.innerHTML = `<div class="stack">${head({ title: "Live visitors", desc: "Updates every 10 seconds. A visitor drops off 100 seconds after their last activity.", actions: '<span class="muted small" data-at></span>' })}
      <div class="metrics" data-m></div>
      <div class="grid g21"><section class="card card--flush"><div class="card__head"><h2>Current visitors</h2></div><div data-list></div></section>
      <section class="card"><div class="card__head"><h2>Pages being viewed</h2></div><div data-pages></div></section></div>
      <section class="card card--flush"><div class="card__head"><h2>Recent activity</h2><span class="muted small">Page views, past 24 hours</span></div><div data-recent></div></section></div>`;
    const page = (r) => `<span class="tb__title">${esc(r.path)}</span><span class="tb__sub">${esc(r.title || "")}</span>`;
    const device = (r) => `<span class="pills">${r.device ? pill(r.device, "", DEVICE[r.device]) : ""}</span>`;
    await A.poll(async () => {
      const d = await A.must("live?recent=1");
      if (!root.isConnected) return;
      const n = (k) => d.visitors.filter((v) => v.device === k).length, avg = d.active ? d.visitors.reduce((s, v) => s + v.on_site_seconds, 0) / d.active : 0;
      $("[data-at]", root).textContent = `Updated ${new Date(d.at).toLocaleTimeString("en-GB")}`;
      $("[data-m]", root).innerHTML = metric({ label: "Active visitors", ic: "pulse", value: fmt(d.active) }) + metric({ label: "Pages in use", ic: "browser", value: fmt(d.pages.length) })
        + metric({ label: "On a phone or tablet", ic: "mobile", value: fmt(n("Mobile") + n("Tablet")), note: `${fmt(n("Desktop"))} on desktop` }) + metric({ label: "Average time on site", ic: "clock", value: d.active ? dur(avg) : "–" });
      $("[data-list]", root).innerHTML = table({ rows: d.visitors, empty: A.empty("Nobody is browsing right now", "Visitors appear here within seconds of opening a page.", { ic: "pulse" }), cols: [
        { h: "Viewing", cls: "c-main", r: page }, { h: "Device", r: device }, { h: "Location", r: (r) => esc(A.country(r.country)) },
        { h: "On site", cls: "r", label: "On site", r: (r) => dur(r.on_site_seconds) }, { h: "Last seen", cls: "r", label: "Seen", r: (r) => `${dur(r.seen_seconds_ago)} ago` }] });
      $("[data-pages]", root).innerHTML = charts.bars(d.pages, { label: (r) => r.path, value: (r) => r.count, none: "No pages open right now." });
      $("[data-recent]", root).innerHTML = table({ rows: d.recent, empty: A.empty("No page views in the past day", "", { ic: "eye" }), cols: [
        { h: "Page", cls: "c-main", r: page }, { h: "Device", r: device }, { h: "Location", r: (r) => esc(A.country(r.country)) }, { h: "Source", label: "From", r: (r) => esc(r.source || "–") }, { h: "When", cls: "r", r: (r) => `${dur(r.seconds_ago)} ago` }] });
    }, 10000);
  } };
})();
