/* Charts: one line chart, one horizontal bar list, one split bar. Colours are the validated --s1…--s3 tokens.
   Text is never scaled: the SVG is redrawn at the container's real width. */
(() => {
  "use strict";
  const A = window.Admin;
  const { $, esc, el, fmt, icon } = A;
  const COLORS = ["var(--s1)", "var(--s2)", "var(--s3)"];

  const niceTop = (max) => { if (max <= 4) return 4; const p = 10 ** Math.floor(Math.log10(max)); return [1, 2, 4, 5, 8, 10].map((m) => m * p).find((t) => t >= max); };

  /** box: container. rows: [{ label, full?, …values }]. series: [{ key, name }]. Hover, touch and arrow keys read exact values. */
  function line(box, { rows, series, height = 230, name = "Over time" }) {
    box.classList.add("chart");
    if (!rows.length) { box.innerHTML = A.empty("No data in this range", "", { ic: "chart" }); return; }
    const top = niceTop(Math.max(1, ...rows.flatMap((r) => series.map((s) => r[s.key] || 0))));
    let at = -1;
    const draw = () => {
      const W = Math.max(240, box.clientWidth), H = W < 520 ? Math.min(height, 200) : height, P = { l: 34, r: 10, t: 10, b: 26 };
      const x = (i) => (rows.length === 1 ? (P.l + W - P.r) / 2 : P.l + (i * (W - P.l - P.r)) / (rows.length - 1));
      const y = (v) => P.t + (H - P.t - P.b) * (1 - v / top);
      const grid = [0, 1, 2, 3, 4].map((k) => (top * k) / 4).map((v) => `<line class="${v ? "gl" : "ax"}" x1="${P.l}" x2="${W - P.r}" y1="${y(v)}" y2="${y(v)}"/><text x="${P.l - 8}" y="${y(v) + 4}" text-anchor="end">${v >= 10000 ? `${v / 1000}k` : fmt(v)}</text>`).join("");
      const every = Math.max(1, Math.ceil(rows.length / Math.max(2, Math.floor((W - P.l) / 62))));
      const labels = rows.map((r, i) => (i % every === 0 && (i === 0 || W - P.r - x(i) > 14 || i === rows.length - 1) ? `<text x="${x(i)}" y="${H - 7}" text-anchor="${rows.length === 1 ? "middle" : i === 0 ? "start" : i === rows.length - 1 ? "end" : "middle"}">${esc(r.label)}</text>` : "")).join("");
      const lines = series.map((s, k) => {
        const pts = rows.map((r, i) => `${x(i).toFixed(1)},${y(r[s.key] || 0).toFixed(1)}`);
        return rows.length === 1 ? `<circle cx="${x(0)}" cy="${y(rows[0][s.key] || 0)}" r="4.5" fill="${COLORS[k]}"/>` : `<polyline class="ln" stroke="${COLORS[k]}" points="${pts.join(" ")}"/>`;
      }).join("");
      const svg = el(`<div><svg viewBox="0 0 ${W} ${H}" height="${H}" role="img" tabindex="0" aria-label="${esc(name)}. ${esc(series.map((s) => s.name).join(" and "))}. Use the arrow keys to read values, or open the table below.">${grid}${lines}${labels}<g data-cross></g></svg></div>`);
      const node = svg.firstElementChild, cross = $("[data-cross]", node);
      $("svg", box)?.remove(); box.prepend(node);
      const show = (i) => {
        at = i; const r = rows[i];
        cross.innerHTML = `<line class="hair" x1="${x(i)}" x2="${x(i)}" y1="${P.t}" y2="${H - P.b}"/>${series.map((s, k) => `<circle cx="${x(i)}" cy="${y(r[s.key] || 0)}" r="4.5" fill="${COLORS[k]}" stroke="var(--panel)" stroke-width="2"/>`).join("")}`;
        tip.hidden = false;
        tip.innerHTML = `<b>${esc(r.full || r.label)}</b>${series.map((s, k) => `<span><i class="key key--line" style="background:${COLORS[k]}"></i>${esc(s.name)}<em>${fmt(r[s.key] || 0)}</em></span>`).join("")}`;
        const w = tip.offsetWidth, left = x(i) + 14 + w > W ? x(i) - w - 14 : x(i) + 14;
        tip.style.transform = `translate(${Math.max(0, left)}px, ${P.t}px)`;
      };
      const hide = () => { tip.hidden = true; cross.innerHTML = ""; at = -1; };
      const near = (e) => { const b = node.getBoundingClientRect(); const px = ((e.clientX - b.left) / b.width) * W; show(rows.length === 1 ? 0 : Math.max(0, Math.min(rows.length - 1, Math.round(((px - P.l) / (W - P.l - P.r)) * (rows.length - 1))))); };
      node.addEventListener("pointermove", near); node.addEventListener("pointerdown", near);
      node.addEventListener("pointerleave", hide); node.addEventListener("blur", hide);
      node.addEventListener("keydown", (e) => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (d) { e.preventDefault(); show(Math.max(0, Math.min(rows.length - 1, at < 0 ? rows.length - 1 : at + d))); } });
    };
    box.innerHTML = '<div class="tip" hidden></div>';
    const tip = $(".tip", box);
    draw();
    let w = box.clientWidth;
    new ResizeObserver(() => { if (box.isConnected && box.clientWidth && box.clientWidth !== w) { w = box.clientWidth; tip.hidden = true; draw(); } }).observe(box);
  }

  const legend = (series) => `<p class="legend">${series.map((s, i) => `<span><i class="key key--line" style="background:${COLORS[i]}"></i>${esc(s.name)}</span>`).join("")}</p>`;
  const asTable = (rows, series, first = "Date") => `<details class="astable"><summary>Show as table</summary><div>${A.table({ keep: true, rows: [...rows].reverse(), cols: [{ h: first, r: (r) => esc(r.full || r.label) }, ...series.map((s) => ({ h: s.name, cls: "r", r: (r) => fmt(r[s.key] || 0) }))] })}</div></details>`;

  /** Horizontal bars: one measure, one colour. total adds shares. */
  function bars(rows, { label = (r) => r.label, value = (r) => r.sessions, total = 0, none = "No data in this range yet." } = {}) {
    if (!rows?.length) return `<p class="muted">${esc(none)}</p>`;
    const max = Math.max(...rows.map(value), 1);
    return `<ul class="hb">${rows.map((r) => `<li><span class="hb__l" title="${esc(label(r))}">${esc(label(r))}</span><span class="hb__v">${fmt(value(r))}${total ? `<small>${Math.round((value(r) / total) * 100)}%</small>` : ""}</span><span class="hb__b"><i style="width:${(value(r) / max) * 100}%"></i></span></li>`).join("")}</ul>`;
  }

  /** Parts of a whole, up to three, each labelled. rows: { label, value, icon? }. */
  function split(rows) {
    const total = rows.reduce((n, r) => n + r.value, 0);
    if (!total) return '<p class="muted">No data in this range yet.</p>';
    return `<div class="split" aria-hidden="true">${rows.map((r, i) => (r.value ? `<i title="${esc(r.label)}: ${fmt(r.value)}" style="flex:${r.value};background:${COLORS[i]}"></i>` : "")).join("")}</div><ul class="split-key">${rows.map((r, i) => `<li><i class="key" style="background:${COLORS[i]}"></i>${r.icon ? icon(r.icon, "ic--s") : ""}${esc(r.label)}<strong>${fmt(r.value)}</strong><small>${Math.round((r.value / total) * 100)}%</small></li>`).join("")}</ul>`;
  }

  A.charts = { line, legend, asTable, bars, split };
})();
