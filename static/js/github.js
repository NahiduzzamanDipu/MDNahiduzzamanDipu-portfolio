/* Live, public GitHub star shelf and safe on-site README renderer. */
(function () {
  "use strict";
  var USER = "NahiduzzamanDipu";
  var API = "https://api.github.com";
  var CACHE_KEY = "portfolio.github-stars.v1";
  var CACHE_MS = 15 * 60 * 1000;
  var onHome = document.querySelector("[data-github-stars]");
  var onPage = document.querySelector("[data-github-page]");
  if (!onHome && !onPage) return;
  var roots = [onHome, onPage].filter(Boolean);
  var repos = [];
  var listNodes = roots.map(function (root) { return root.querySelector("[data-gh-list]"); }).filter(Boolean);
  var statusNodes = roots.map(function (root) { return root.querySelector("[data-gh-status]"); }).filter(Boolean);
  var params = new URLSearchParams(window.location.search);
  var selected = (onPage && onPage.dataset.repoName) || params.get("repo") || "";

  function setStatus(message, error) {
    statusNodes.forEach(function (node) { node.textContent = message; node.classList.toggle("is-error", !!error); });
  }
  function api(url, accept) {
    return fetch(url, { headers: { Accept: accept || "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28" } })
      .then(function (response) {
        if (!response.ok) {
          var message = response.status === 403 ? "GitHub’s public API limit has been reached. Try again in a little while." :
            response.status === 404 ? "This repository is private, was removed, or has no public README." :
              "GitHub returned a temporary error (" + response.status + ").";
          throw new Error(message);
        }
        return response;
      });
  }
  function cacheRead() {
    try {
      var saved = JSON.parse(localStorage.getItem(CACHE_KEY) || "null");
      if (saved && Date.now() - saved.time < CACHE_MS && Array.isArray(saved.items)) return saved.items;
    } catch (_) { /* Storage can be disabled. */ }
    return null;
  }
  function cacheWrite(items) {
    try { localStorage.setItem(CACHE_KEY, JSON.stringify({ time: Date.now(), items: items })); } catch (_) { /* Non-fatal. */ }
  }
  function escapePath(name) { return name.split("/").map(encodeURIComponent).join("/"); }
  function repoHref(repo) { return "/github/?repo=" + encodeURIComponent(repo.full_name); }
  function node(tag, cls, value) {
    var item = document.createElement(tag);
    if (cls) item.className = cls;
    if (value !== undefined) item.textContent = value;
    return item;
  }
  function formatCount(value) {
    return new Intl.NumberFormat("en", { notation: value > 9999 ? "compact" : "standard", maximumFractionDigits: 1 }).format(value || 0);
  }
  function renderCard(repo) {
    var link = node("a", "gh-card");
    link.href = repoHref(repo);
    link.dataset.ghRepo = repo.full_name;
    var line = node("span", "gh-card__owner");
    var avatar = node("img", "gh-card__avatar");
    if (repo.owner && /^https:\/\/avatars\.githubusercontent\.com\//.test(repo.owner.avatar_url || "")) {
      avatar.src = repo.owner.avatar_url + (repo.owner.avatar_url.indexOf("?") < 0 ? "?s=88" : "");
    }
    avatar.alt = ""; avatar.width = 34; avatar.height = 34; avatar.loading = "lazy"; avatar.decoding = "async";
    line.appendChild(avatar);
    line.appendChild(node("span", "gh-card__owner-name", repo.owner.login));
    var mark = node("span", "gh-card__star"); mark.setAttribute("aria-label", "Starred repository"); mark.textContent = "★ Starred";
    line.appendChild(mark); link.appendChild(line);
    link.appendChild(node("h3", "gh-card__title", repo.name));
    link.appendChild(node("p", "gh-card__description", repo.description || "No repository description yet."));
    var meta = node("span", "gh-card__meta");
    if (repo.language) meta.appendChild(node("span", "gh-card__language", repo.language));
    meta.appendChild(node("span", "", "★ " + formatCount(repo.stargazers_count)));
    meta.appendChild(node("span", "", "⑂ " + formatCount(repo.forks_count)));
    meta.appendChild(node("span", "gh-card__arrow", "Explore README →"));
    link.appendChild(meta);
    return link;
  }
  function drawList(items, limit) {
    listNodes.forEach(function (list) {
      list.replaceChildren();
      items.slice(0, limit || items.length).forEach(function (repo) { list.appendChild(renderCard(repo)); });
    });
  }
  function filterList() {
    if (!onPage) return;
    var term = (onPage.querySelector("[data-gh-search]").value || "").trim().toLowerCase();
    var language = onPage.querySelector("[data-gh-language]").value;
    var filtered = repos.filter(function (r) {
      var text = [r.full_name, r.description, r.language, (r.topics || []).join(" ")].join(" ").toLowerCase();
      return (!term || text.indexOf(term) >= 0) && (!language || r.language === language);
    });
    drawList(filtered);
    if (!term && !language) setStatus(repos.length + " public starred repositories · latest stars first");
    else setStatus(filtered.length + " of " + repos.length + " repositories");
  }
  function loadStars(force) {
    if (!force) {
      var cached = cacheRead();
      if (cached) { repos = cached; finishStars(); return Promise.resolve(); }
    }
    setStatus("Fetching public stars from GitHub…");
    return api(API + "/users/" + encodeURIComponent(USER) + "/starred?sort=created&direction=desc&per_page=100", "application/vnd.github.star+json")
      .then(function (response) { return response.json(); })
      .then(function (data) {
        repos = data.map(function (item) { return item.repo || item; }).filter(function (r) { return r && !r.private; });
        cacheWrite(repos); finishStars();
      })
      .catch(function (error) {
        setStatus(error.message + " You can also browse the full list on GitHub.", true);
        listNodes.forEach(function (list) {
          var fallback = node("a", "btn", "Open GitHub stars ↗");
          fallback.href = "https://github.com/" + USER + "?tab=stars"; fallback.target = "_blank"; fallback.rel = "noopener noreferrer";
          list.replaceChildren(fallback);
        });
      });
  }
  function finishStars() {
    if (onHome) {
      drawList(repos, 6);
      var status = onHome.querySelector("[data-gh-status]");
      if (!repos.length) setStatus("No public stars found yet. When you star repositories on GitHub, they will appear here.");
      else statusNodes.filter(function (n) { return n === status; }).forEach(function (n) { n.textContent = repos.length + " public repositories starred · updated from GitHub"; });
    }
    if (onPage) {
      var select = onPage.querySelector("[data-gh-language]");
      Array.from(new Set(repos.map(function (r) { return r.language; }).filter(Boolean))).sort().forEach(function (lang) {
        var option = node("option", "", lang); option.value = lang; select.appendChild(option);
      });
      filterList();
      if (selected) showRepository(selected, false);
      else showOverview();
    }
  }
  function showOverview() {
    if (!onPage) return;
    onPage.querySelector("[data-gh-overview]").hidden = false;
    onPage.querySelector("[data-gh-detail]").hidden = true;
    onPage.querySelector("[data-gh-title]").innerHTML = "Repositories I’ve <em>starred.</em>";
    onPage.querySelector("[data-gh-intro]").textContent = "A live collection from my public GitHub stars. Pick a repository to explore its README here.";
    selected = "";
  }
  function safeUrl(value, base) {
    try {
      var url = new URL(value, base);
      return url.protocol === "https:" || url.protocol === "http:" || url.protocol === "mailto:" ? url.href : "";
    } catch (_) { return ""; }
  }
  function cleanReadme(html, fullName, branch) {
    var doc = new DOMParser().parseFromString(html, "text/html");
    var allowed = "A ABBR B BLOCKQUOTE BR CAPTION CODE DEL DETAILS DIV DL DT DD EM FIGCAPTION FIGURE H1 H2 H3 H4 H5 H6 HR I IMG KBD LI OL P PRE Q SAMP SECTION SPAN STRONG SUB SUMMARY SUP TABLE TBODY TD TH THEAD TR UL INPUT".split(" ");
    var blocked = "SCRIPT STYLE IFRAME OBJECT EMBED FORM SVG MATH VIDEO AUDIO SOURCE LINK META BASE".split(" ");
    function clean(parent) {
      Array.from(parent.children).forEach(function (child) {
        if (blocked.indexOf(child.tagName) >= 0) { child.remove(); return; }
        clean(child);
        if (allowed.indexOf(child.tagName) < 0) {
          child.replaceWith.apply(child, Array.from(child.childNodes));
          return;
        }
        Array.from(child.attributes).forEach(function (attr) {
          if (["href", "src", "alt", "title", "width", "height", "align", "start", "colspan", "rowspan", "open", "type", "checked", "disabled"].indexOf(attr.name.toLowerCase()) < 0) child.removeAttribute(attr.name);
        });
        if (child.tagName === "A") {
          var href = safeUrl(child.getAttribute("href") || "", "https://github.com/" + fullName + "/blob/" + encodeURIComponent(branch) + "/");
          if (href) { child.href = href; child.target = "_blank"; child.rel = "noopener noreferrer"; }
          else child.removeAttribute("href");
        }
        if (child.tagName === "IMG") {
          var rawPath = (child.getAttribute("src") || "").replace(/^\//, "");
          var src = safeUrl(rawPath, "https://raw.githubusercontent.com/" + fullName + "/" + encodeURIComponent(branch) + "/");
          if (src && /^(?:raw\.githubusercontent\.com|github\.com|user-images\.githubusercontent\.com|private-user-images\.githubusercontent\.com|github-production-user-asset-6210df\.s3\.amazonaws\.com|avatars\.githubusercontent\.com)$/.test(new URL(src).hostname)) child.src = src;
          else child.remove();
          child.loading = "lazy"; child.decoding = "async"; child.referrerPolicy = "no-referrer";
        }
        if (child.tagName === "INPUT") { child.type = "checkbox"; child.disabled = true; }
      });
    }
    clean(doc.body);
    return document.importNode(doc.body, true);
  }
  function showRepository(fullName, push) {
    if (!onPage || !/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(fullName)) { showOverview(); return; }
    selected = fullName;
    if (push) {
      var next = new URL(window.location.href); next.searchParams.set("repo", fullName);
      window.history.pushState({ repo: fullName }, "", next.pathname + next.search);
    }
    var overview = onPage.querySelector("[data-gh-overview]"), detail = onPage.querySelector("[data-gh-detail]");
    overview.hidden = true; detail.hidden = false;
    var title = onPage.querySelector("[data-gh-title]"); title.textContent = "Repository notes";
    onPage.querySelector("[data-gh-intro]").textContent = "Project details and README content, rendered from the public repository.";
    var repoTitle = onPage.querySelector("[data-gh-repo-title]"), owner = onPage.querySelector("[data-gh-owner]"), desc = onPage.querySelector("[data-gh-description]"), topics = onPage.querySelector("[data-gh-topics]"), stats = onPage.querySelector("[data-gh-stats]"), readme = onPage.querySelector("[data-gh-readme]"), readmeState = onPage.querySelector("[data-gh-readme-state]"), repoLink = onPage.querySelector("[data-gh-repo-link]"), homepage = onPage.querySelector("[data-gh-homepage]");
    repoTitle.textContent = fullName.split("/")[1]; owner.textContent = fullName.split("/")[0] + " / Repository"; desc.textContent = "Loading repository details…"; topics.replaceChildren(); stats.replaceChildren(); readme.replaceChildren(); readmeState.textContent = "Loading from GitHub…"; repoLink.href = "https://github.com/" + fullName; homepage.hidden = true;
    window.scrollTo({ top: 0, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
    api(API + "/repos/" + escapePath(fullName)).then(function (response) { return response.json(); }).then(function (repo) {
      repoTitle.textContent = repo.name; owner.textContent = repo.full_name + (repo.fork ? " · fork" : ""); desc.textContent = repo.description || "No repository description yet."; repoLink.href = repo.html_url;
      if (repo.homepage && /^https:\/\//.test(repo.homepage)) { homepage.href = repo.homepage; homepage.hidden = false; }
      (repo.topics || []).forEach(function (topic) { topics.appendChild(node("span", "gh-topic", topic)); });
      [["★", formatCount(repo.stargazers_count), "stars"], ["⑂", formatCount(repo.forks_count), "forks"], ["◷", new Date(repo.pushed_at).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" }), "last updated"], ["⌘", repo.language || "—", "primary language"]].forEach(function (item) {
        var cell = node("div", "gh-stats__item"); cell.appendChild(node("span", "gh-stats__icon", item[0])); cell.appendChild(node("strong", "", item[1])); cell.appendChild(node("small", "", item[2])); stats.appendChild(cell);
      });
      return api(API + "/repos/" + escapePath(fullName) + "/readme", "application/vnd.github.html+json").then(function (response) { return response.text(); }).then(function (html) {
        if (html.length > 1500000) throw new Error("This README is unusually large to display here. Open the repository on GitHub to read it.");
        readme.replaceChildren(cleanReadme(html, fullName, repo.default_branch || "main")); readmeState.textContent = "Live from GitHub · " + repo.default_branch;
      });
    }).catch(function (error) {
      desc.textContent = error.message; readmeState.textContent = "README unavailable";
      readme.replaceChildren();
      var fallback = node("a", "btn", "Read this repository on GitHub ↗"); fallback.href = "https://github.com/" + fullName; fallback.target = "_blank"; fallback.rel = "noopener noreferrer"; readme.appendChild(fallback);
    });
  }

  document.addEventListener("click", function (event) {
    var link = event.target.closest("a[data-gh-repo]");
    if (!link || !onPage) return;
    event.preventDefault(); showRepository(link.dataset.ghRepo, true);
  });
  if (onPage) {
    onPage.querySelector("[data-gh-search]").addEventListener("input", filterList);
    onPage.querySelector("[data-gh-language]").addEventListener("change", filterList);
    onPage.querySelector("[data-gh-refresh]").addEventListener("click", function () { loadStars(true); });
    onPage.querySelector("[data-gh-back]").addEventListener("click", function () { window.history.pushState({}, "", window.location.pathname); showOverview(); window.scrollTo({ top: 0, behavior: "smooth" }); });
    window.addEventListener("popstate", function () { var repo = new URLSearchParams(window.location.search).get("repo"); if (repo) showRepository(repo, false); else showOverview(); });
  }
  loadStars(false);
}());
