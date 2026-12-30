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

/** Card badge per category, as in portfolio/freelance.py GROUPS. */
export const BADGES = { completed: "Completed", ongoing: "Ongoing", personal: "Personal project" };

const SERVICE_ICONS = {
  website: "layout", django: "server", "business-software": "briefcase", ml: "cpu", integration: "plug", maintenance: "wrench",
};

const list = (items) => (items?.length ? `<ul class="fl-list">${items.map((i) => `<li>${e(i)}</li>`).join("")}</ul>` : "");
const tags = (items) => (items?.length ? `<ul class="fl-tags">${items.slice(0, 4).map((t) => `<li>${e(t)}</li>`).join("")}</ul>` : "");
const sr = (text) => `<span class="sr-only">${e(text)}</span>`;
const clip = (text, max) => {
  const s = String(text ?? "").trim();
  return s.length <= max ? s : `${s.slice(0, max - 1).trimEnd()}…`;
};
const shown = (items) => (items || []).filter((x) => x.visible !== false);

export function renderService(s) {
  return `<li class="fl-svc" id="service-${e(s.slug)}">
  <span class="fl-svc__icon">${icon(SERVICE_ICONS[s.slug] || "code", 22)}</span>
  <h3 class="fl-svc__title">${e(s.title)}</h3>
  <p class="fl-svc__sum">${e(s.summary)}</p>
  ${tags(s.tech)}
  <a class="fl-link fl-svc__cta" href="#start" data-project-type="${e(s.slug)}">${e(s.cta || "Discuss Project")}${sr(`: ${s.title}`)} ${icon("arrow-right", 14)}</a>
</li>`;
}

export const renderServices = (services) => shown(services).map(renderService).join("\n");

/** The "what each service includes" table under the cards. */
export function renderScope(services) {
  return shown(services).filter((s) => s.offers?.length || s.delivers?.length).map((s) => `<div class="fl-scope__row">
  <h3>${e(s.title)}</h3>
  <p>${(s.offers || []).map(e).join(", ")}</p>
  ${s.delivers?.length ? `<ul>${s.delivers.map((d) => `<li>${e(d)}</li>`).join("")}</ul>` : ""}
</div>`).join("\n");
}

const img = (im, attrs) => {
  const dims = im.w && im.h ? ` width="${im.w}" height="${im.h}"` : "";
  return `<img ${attrs}src="${e(im.src)}"${dims} loading="lazy" decoding="async"`;
};

function dialog(p) {
  const id = `details-${e(p.slug)}`;
  const first = p.images?.[0];
  return `<dialog class="fl-dialog" id="${id}" aria-labelledby="${id}-title">
    <form method="dialog"><button class="fl-dialog__close" aria-label="Close">${icon("close", 20)}</button></form>
    ${first ? `${img(first, 'class="fl-dialog__img" ')} alt="">` : ""}
    <h2 id="${id}-title">${e(p.name)}</h2>
    <p class="fl-card__kind">${e(p.kind)}${p.timeline ? `. ${e(p.timeline)}` : ""}</p>
    <p>${e(p.overview)}</p>
    ${p.features?.length ? `<h3>Built so far</h3>${list(p.features)}` : ""}
    ${p.building?.length ? `<h3>In development</h3>${list(p.building)}` : ""}
    ${p.github ? `<p><a class="fl-link" href="${e(p.github)}" target="_blank" rel="noopener">View the code on GitHub ${icon("external", 13)}</a></p>` : ""}
  </dialog>`;
}

function links(p) {
  const main = p.case_study
    ? `<a class="fl-link" href="${e(p.case_study)}">Case Study${sr(`: ${p.name}`)} ${icon("arrow-right", 14)}</a>`
    : `<button class="fl-link" type="button" data-dialog-open="details-${e(p.slug)}" aria-haspopup="dialog">View Project${sr(`: ${p.name}`)} ${icon("arrow-right", 14)}</button>`;
  let more = "";
  if (p.live) {
    more = `<a class="fl-link fl-link--quiet" href="${e(p.live)}" target="_blank" rel="noopener"${p.live_label ? ` title="${e(p.live_label)}"` : ""}>${e(p.live_label && p.live_label.length < 15 ? p.live_label : "Live site")}${sr(`: ${p.name} (opens in a new tab)`)} ${icon("external", 13)}</a>`;
  } else if (p.github) {
    more = `<a class="fl-link fl-link--quiet" href="${e(p.github)}" target="_blank" rel="noopener">GitHub${sr(`: ${p.name} (opens in a new tab)`)} ${icon("external", 13)}</a>`;
  }
  return `<p class="fl-card__links">${main}${more}</p>`;
}

export function renderProject(p) {
  const first = p.images?.[0];
  const group = BADGES[p.group] ? p.group : "personal";
  return `<li class="fl-card" id="project-${e(p.slug)}" data-group="${group}">
  <div class="fl-card__media${first ? "" : " fl-card__media--type"}">
    ${first ? `${img(first, "")} alt="${e(first.alt)}">` : `<span aria-hidden="true">${e(p.name)}</span>`}
    <span class="fl-status fl-status--${group}">${BADGES[group]}</span>
  </div>
  <div class="fl-card__body">
    <h3 class="fl-card__name">${e(p.name)}</h3>
    <p class="fl-card__kind">${p.client ? `Client: ${e(p.client)}` : e(p.kind)}</p>
    <p class="fl-card__brief">${e(clip(p.brief || p.overview, 170))}</p>
    ${tags(p.stack)}
    ${links(p)}
  </div>
  ${p.case_study ? "" : dialog(p)}
</li>`;
}

const YOURS = `<li class="fl-card fl-card--yours" data-yours>
  <p class="fl-card__name">Your project <em>could be next.</em></p>
  <a class="btn" href="#start">Start a Project ${icon("arrow-right", 16)}</a>
</li>`;

export const renderProjects = (projects) => [...shown(projects).map(renderProject), YOURS].join("\n");

export function stars(n) {
  const pct = Math.round((Math.min(5, Math.max(0, Number(n) || 0)) / 5) * 100);
  return `<span class="fl-stars" aria-hidden="true">★★★★★<span class="fl-stars__on" style="width:${pct}%">★★★★★</span></span>`;
}

/** Heading of the reviews section. Without reviews it is only an invitation: no empty stars or zeros. */
export function renderReviewSummary(reviews) {
  const s = reviewStats(reviews);
  if (!s.count) {
    return `<h2 id="reviews-title">Worked with me?</h2>
        <p>Tell others how it went. I publish reviews once the email address is confirmed.</p>`;
  }
  return `<h2 id="reviews-title">In their <em>own words</em></h2>
        <p class="fl-avg"><strong>${s.average.toFixed(1)}</strong>${stars(s.average)}<span class="sr-only">Average rating ${s.average.toFixed(1)} out of 5.</span> <span>${s.count} review${s.count === 1 ? "" : "s"}</span></p>`;
}

export function renderReview(r) {
  return `<li class="fl-quote${r.featured ? " is-featured" : ""}">
    <p class="fl-quote__rating">${stars(r.rating)}<span class="sr-only">Rated ${r.rating} out of 5</span></p>
    <blockquote><p class="fl-quote__title">${e(r.title)}</p><p>${e(r.body)}</p></blockquote>
    <footer>
      <strong>${e(r.name)}</strong>${r.verified_client ? `<span class="fl-badge" title="Client relationship confirmed by Dipu">${icon("check", 12)}Verified client</span>` : ""}
      <span class="fl-quote__meta">${r.service ? `${e(r.service)}, ` : ""}<time datetime="${e(r.created)}">${e(formatDate(r.created))}</time></span>
    </footer>
  </li>`;
}

export const renderReviews = (reviews) => reviews.map(renderReview).join("\n");
