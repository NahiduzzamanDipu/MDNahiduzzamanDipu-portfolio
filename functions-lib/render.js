/**
 * Server-side markup for the freelancing page's live parts: services, projects and reviews.
 * Mirrors templates/portfolio/partials/freelance_*.html — keep the two in step.
 */
import { escapeHtml as e, formatDate, reviewStats } from "./freelance.js";

const icon = (name, size = 16) =>
  `<svg class="icon" width="${size}" height="${size}" aria-hidden="true" focusable="false"><use href="#i-${name}"></use></svg>`;

export const STATUS_LABELS = {
  completed: "Completed",
  active: "Active",
  "in-development": "In development",
  maintenance: "Maintenance",
};

export const GROUPS = [
  { id: "completed", label: "Completed work", num: "A",
    blurb: "Finished, working systems. Each is labelled with where the work came from." },
  { id: "ongoing", label: "Ongoing products", num: "B",
    blurb: "Live or in active development. Progress is described in words; no invented percentages." },
  { id: "personal", label: "Personal & experimental", num: "C",
    blurb: "Self-initiated builds and experiments — not paid client work." },
];

const list = (items, cls = "fl-list") => (items?.length ? `<ul class="${cls}">${items.map((i) => `<li>${e(i)}</li>`).join("")}</ul>` : "");

export function renderService(s, i) {
  return `<li class="fl-svc" id="service-${e(s.slug)}">
  <p class="fl-svc__num" aria-hidden="true">${String(i + 1).padStart(2, "0")}</p>
  <div class="fl-svc__head">
    <h3 class="fl-svc__title">${e(s.title)}</h3>
    <p class="fl-svc__sum">${e(s.summary)}</p>
  </div>
  <div class="fl-svc__cols">
    ${s.offers?.length ? `<div><p class="fl-label">What I build</p>${list(s.offers)}</div>` : ""}
    ${s.delivers?.length ? `<div><p class="fl-label">What you receive</p>${list(s.delivers, "fl-list fl-list--tick")}</div>` : ""}
  </div>
  <div class="fl-svc__foot">
    ${s.tech?.length ? `<p class="fl-svc__tech"><span class="fl-label">Tools</span> ${s.tech.map(e).join(" · ")}</p>` : ""}
    <a class="fl-link" href="#start" data-project-type="${e(s.slug)}">${e(s.cta || "Discuss this service")} ${icon("arrow-right", 14)}</a>
  </div>
</li>`;
}

export function renderServices(services) {
  return services.filter((s) => s.visible !== false).map(renderService).join("\n");
}

function media(p) {
  const first = p.images?.[0];
  if (!first) {
    return `<figure class="fl-proj__media fl-proj__media--type" aria-hidden="true"><span>${e(p.name)}</span></figure>`;
  }
  const dims = first.w && first.h ? ` width="${first.w}" height="${first.h}"` : "";
  return `<figure class="fl-proj__media"><img src="${e(first.src)}" alt="${e(first.alt)}"${dims} loading="lazy" decoding="async"></figure>`;
}

function details(p) {
  const parts = [
    ["Objectives", p.objectives],
    ["Problems solved", p.problems],
    [p.group === "ongoing" ? "Already built" : "Features developed", p.features],
    ["In development now", p.building],
  ].filter(([, v]) => v?.length);
  const facts = [
    ["Timeline", p.timeline],
    ["Progress", p.progress],
    ["Expected completion", p.expected],
  ].filter(([, v]) => v);
  const extra = (p.images || []).slice(1);
  if (!parts.length && !facts.length && !extra.length) return "";
  return `<details class="fl-proj__more">
      <summary>Project details <span class="fl-plus" aria-hidden="true"></span></summary>
      <div class="fl-proj__grid">
        ${parts.map(([k, v]) => `<div><p class="fl-label">${k}</p>${list(v)}</div>`).join("")}
        ${facts.length ? `<dl class="fl-facts">${facts.map(([k, v]) => `<div><dt>${k}</dt><dd>${e(v)}</dd></div>`).join("")}</dl>` : ""}
      </div>
      ${extra.length ? `<div class="fl-proj__shots">${extra.map((im) => `<img src="${e(im.src)}" alt="${e(im.alt)}"${im.w && im.h ? ` width="${im.w}" height="${im.h}"` : ""} loading="lazy" decoding="async">`).join("")}</div>` : ""}
    </details>`;
}

function links(p) {
  const out = [];
  if (p.live) out.push(`<a class="fl-link" href="${e(p.live)}" target="_blank" rel="noopener">${e(p.live_label || "Live site")} ${icon("external", 13)}</a>`);
  if (p.github) out.push(`<a class="fl-link" href="${e(p.github)}" target="_blank" rel="noopener">GitHub ${icon("external", 13)}</a>`);
  if (p.case_study) out.push(`<a class="fl-link" href="${e(p.case_study)}">Case study ${icon("arrow-right", 13)}</a>`);
  return out.length ? `<p class="fl-proj__links">${out.join("")}</p>` : "";
}

export function renderProject(p) {
  return `<article class="fl-proj${p.featured ? " is-featured" : ""}" id="project-${e(p.slug)}">
    ${media(p)}
    <div class="fl-proj__body">
      <p class="fl-proj__meta"><span class="fl-status fl-status--${e(p.status)}">${e(STATUS_LABELS[p.status] || p.status)}</span>${p.kind ? `<span>${e(p.kind)}</span>` : ""}${p.year ? `<span>${e(p.year)}</span>` : ""}</p>
      <h4 class="fl-proj__name">${e(p.name)}</h4>
      ${p.client ? `<p class="fl-proj__client">Client · ${e(p.client)}</p>` : ""}
      <p class="fl-proj__overview">${e(p.overview)}</p>
      ${p.stack?.length ? `<p class="fl-proj__stack">${p.stack.map((t) => `<span>${e(t)}</span>`).join("")}</p>` : ""}
      ${details(p)}
      ${links(p)}
    </div>
  </article>`;
}

export function renderProjects(projects) {
  const visible = projects.filter((p) => p.visible !== false);
  return GROUPS.map((g) => {
    const items = visible.filter((p) => p.group === g.id);
    if (!items.length) return "";
    return `<section class="fl-group" data-group="${g.id}" aria-labelledby="group-${g.id}">
  <header class="fl-group__head">
    <p class="fl-group__num" aria-hidden="true">${g.num}</p>
    <h3 id="group-${g.id}">${g.label} <span class="fl-group__count">${items.length}</span></h3>
    <p>${g.blurb}</p>
  </header>
  <div class="fl-group__list">
    ${items.map(renderProject).join("\n")}
  </div>
</section>`;
  }).join("\n");
}

export function stars(n) {
  const pct = Math.round((Math.min(5, Math.max(0, Number(n) || 0)) / 5) * 100);
  return `<span class="fl-stars" aria-hidden="true">★★★★★<span class="fl-stars__on" style="width:${pct}%">★★★★★</span></span>`;
}

export function renderReviewSummary(reviews) {
  const s = reviewStats(reviews);
  if (!s.count) {
    return `<p class="fl-rev__avg"><span class="fl-rev__num">—</span></p>
      <p class="fl-rev__count">No reviews published yet.</p>
      <p class="fl-rev__note">If we've worked together, you can write the first one. Every review is checked before it appears.</p>`;
  }
  const bars = [5, 4, 3, 2, 1].map((n) => {
    const c = s.distribution[n];
    const pct = Math.round((c / s.count) * 100);
    return `<li><span>${n}★</span><span class="fl-bar"><span style="width:${pct}%"></span></span><span>${c}</span></li>`;
  }).join("");
  return `<p class="fl-rev__avg"><span class="fl-rev__num">${s.average.toFixed(1)}</span>${stars(s.average)}<span class="sr-only">Average rating ${s.average.toFixed(1)} out of 5</span></p>
      <p class="fl-rev__count">Based on ${s.count} review${s.count === 1 ? "" : "s"}</p>
      <ol class="fl-dist" aria-label="Rating distribution">${bars}</ol>`;
}

export function renderReview(r) {
  return `<li class="fl-review${r.featured ? " is-featured" : ""}">
    <p class="fl-review__rating">${stars(r.rating)}<span class="sr-only">Rated ${r.rating} out of 5</span></p>
    <h3 class="fl-review__title">${e(r.title)}</h3>
    <p class="fl-review__body">${e(r.body)}</p>
    <footer class="fl-review__by">
      <span class="fl-review__name">${e(r.name)}</span>
      ${r.verified_client ? `<span class="fl-badge" title="Client relationship confirmed by Dipu">Verified client</span>` : ""}
      ${r.service ? `<span>${e(r.service)}</span>` : ""}
      <time datetime="${e(r.created)}">${e(formatDate(r.created))}</time>
    </footer>
  </li>`;
}

export function renderReviews(reviews) {
  return reviews.map(renderReview).join("\n");
}
