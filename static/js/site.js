/* MD Nahiduzzaman Dipu — portfolio. Progressive enhancement: every page works without this file. */
(function () {
  "use strict";
  var doc = document.documentElement;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var csrf = ($('meta[name="csrf-token"]') || {}).content || "";
  /* Web fonts are fetched as a print stylesheet (non-blocking); apply them to the screen now. */
  var webfonts = document.getElementById("webfonts");
  if (webfonts) webfonts.media = "all";

  var SITE = {};
  try { SITE = JSON.parse((document.getElementById("site-config") || {}).textContent || "{}"); } catch (e) { SITE = {}; }

  function store(area, key, val) {
    try {
      if (val === undefined) return area.getItem(key);
      if (val === null) area.removeItem(key); else area.setItem(key, val);
    } catch (e) { return null; }
  }
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined) n.textContent = text;
    return n;
  }

  /* Safety net: entrance animations start from a hidden state. If the browser's animation clock is
     stalled (a throttled or background tab), drop them so the page can never stay invisible. */
  setTimeout(function () {
    $$("main, [data-in]").forEach(function (n) { n.style.animation = "none"; });
  }, 2200);

  /* ---------------------------------------------------------- theme */
  function toggleTheme() {
    var next = doc.dataset.theme === "light" ? "dark" : "light";
    doc.dataset.theme = next;
    store(localStorage, "theme", next);
    var meta = $('meta[name="theme-color"]');
    if (meta) meta.content = next === "light" ? "#F5F0E6" : "#16110F";
  }
  $$("[data-theme-toggle]").forEach(function (b) { b.addEventListener("click", toggleTheme); });

  /* ---------------------------------------------------------- masthead, progress, nav indicator */
  var head = $("[data-masthead]"), bar = $("[data-progress]"), ticking = false;
  function onScroll() {
    ticking = false;
    var y = window.scrollY;
    if (head) head.classList.toggle("is-scrolled", y > 8);
    if (bar) {
      var max = document.documentElement.scrollHeight - window.innerHeight;
      bar.style.transform = "scaleX(" + (max > 0 ? Math.min(1, y / max) : 0) + ")";
    }
  }
  window.addEventListener("scroll", function () { if (!ticking) { ticking = true; requestAnimationFrame(onScroll); } }, { passive: true });
  onScroll();

  var navRoot = $("[data-nav-root]"), ind = $("[data-nav-ind]"), navLinks = $$("[data-nav]"), current = null;
  function moveInd(link) {
    if (!ind) return;
    if (!link) { ind.classList.remove("is-on"); return; }
    ind.style.width = link.offsetWidth + "px";
    ind.style.transform = "translateX(" + link.offsetLeft + "px)";
    ind.classList.add("is-on");
  }
  if (navRoot) {
    navLinks.forEach(function (a) {
      a.addEventListener("mouseenter", function () { moveInd(a); });
      a.addEventListener("focus", function () { moveInd(a); });
    });
    navRoot.addEventListener("mouseleave", function () { moveInd(current); });
    navRoot.addEventListener("focusout", function () { moveInd(current); });
    window.addEventListener("resize", function () { moveInd(current); });
  }
  if ("IntersectionObserver" in window && navLinks.length) {
    var spy = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (!e.isIntersecting) return;
        navLinks.forEach(function (a) {
          var on = a.dataset.nav === e.target.id;
          a.classList.toggle("is-active", on);
          if (on) { a.setAttribute("aria-current", "true"); current = a; } else a.removeAttribute("aria-current");
        });
        if (navRoot && !navRoot.matches(":hover")) moveInd(current);
      });
    }, { rootMargin: "-45% 0px -50% 0px" });
    navLinks.forEach(function (a) { var s = document.getElementById(a.dataset.nav); if (s) spy.observe(s); });
  }

  /* ---------------------------------------------------------- mobile drawer */
  var drawer = $("[data-drawer]"), menuBtn = $("[data-menu-toggle]");
  function setDrawer(open) {
    if (!drawer) return;
    drawer.hidden = !open;
    doc.classList.toggle("menu-open", open);
    menuBtn.setAttribute("aria-expanded", String(open));
    menuBtn.setAttribute("aria-label", open ? "Close menu" : "Open menu");
    var label = menuBtn.querySelector("span:last-child");
    if (label) label.textContent = open ? "Close" : "Menu";
  }
  if (drawer && menuBtn) {
    menuBtn.addEventListener("click", function () { setDrawer(drawer.hidden); });
    $$("a", drawer).forEach(function (a) { a.addEventListener("click", function () { setDrawer(false); }); });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && !drawer.hidden) { setDrawer(false); menuBtn.focus(); }
    });
    window.addEventListener("resize", function () { if (window.innerWidth > 1040 && !drawer.hidden) setDrawer(false); });
  }

  /* ---------------------------------------------------------- reveal on scroll (with stagger) */
  $$("[data-stagger]").forEach(function (group) {
    $$(".reveal", group).forEach(function (item, i) { item.style.setProperty("--i", Math.min(i, 8)); });
  });
  var reveals = $$(".reveal");
  if (!reduced && "IntersectionObserver" in window) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) { e.target.classList.add("is-in"); io.unobserve(e.target); }
      });
    }, { rootMargin: "0px 0px -8% 0px" });
    reveals.forEach(function (n) { io.observe(n); });
  } else {
    reveals.forEach(function (n) { n.classList.add("is-in"); });
  }

  /* ---------------------------------------------------------- "More work": first 8 rows, then Show all */
  (function () {
    var list = $("[data-archive-list]"), toggle = $("[data-archive-toggle]");
    if (!list || !toggle) return;
    var rows = $$(".index__row", list), LIMIT = 8, open = false;
    function paint(animate) {
      rows.forEach(function (row, i) {
        var show = open || i < LIMIT;
        row.classList.toggle("is-entering", Boolean(show && row.hidden && animate && !reduced));
        row.hidden = !show;
      });
      toggle.setAttribute("aria-expanded", String(open));
      toggle.innerHTML = open ? 'Show fewer <span aria-hidden="true">↑</span>'
        : "Show all " + rows.length + ' projects <span aria-hidden="true">↓</span>';
    }
    toggle.closest("[data-archive-more]").hidden = false;
    paint(false);
    toggle.addEventListener("click", function () {
      open = !open;
      paint(true);
      if (!open && list.getBoundingClientRect().top < 0) list.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" });
    });
  })();

  /* ---------------------------------------------------------- expertise: skill evidence + project lens */
  var caps = $("[data-caps]");
  if (caps) {
    var skills = $$("[data-skill]", caps);
    skills.forEach(function (btn) {
      var why = btn.parentElement.querySelector(".skill__why");
      btn.addEventListener("click", function () {
        var open = btn.getAttribute("aria-expanded") === "true";
        skills.forEach(function (o) {
          o.setAttribute("aria-expanded", "false");
          var w = o.parentElement.querySelector(".skill__why"); if (w) w.hidden = true;
        });
        if (!open && why) { btn.setAttribute("aria-expanded", "true"); why.hidden = false; }
      });
    });
    var lensBtns = $$("[data-lens]");
    lensBtns.forEach(function (b) {
      b.addEventListener("click", function () {
        var slug = b.dataset.lens;
        lensBtns.forEach(function (o) { var on = o === b; o.classList.toggle("is-active", on); o.setAttribute("aria-pressed", String(on)); });
        caps.classList.toggle("is-lensed", slug !== "all");
        skills.forEach(function (s) {
          s.classList.toggle("is-lit", slug !== "all" && (" " + s.dataset.projects + " ").indexOf(" " + slug + " ") !== -1);
        });
      });
    });
  }

  /* ---------------------------------------------------------- case study: contents scroll-spy */
  var tocLinks = $$("[data-toc-link]");
  if (tocLinks.length && "IntersectionObserver" in window) {
    var tocSpy = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (!e.isIntersecting) return;
        tocLinks.forEach(function (a) { a.classList.toggle("is-active", a.dataset.tocLink === e.target.id); });
      });
    }, { rootMargin: "-20% 0px -70% 0px" });
    $$("[data-toc-section]").forEach(function (s) { tocSpy.observe(s); });
  }

  /* ---------------------------------------------------------- copy */
  function copy(text, labelEl) {
    var done = function () {
      if (!labelEl) return;
      var old = labelEl.textContent; labelEl.textContent = "Copied";
      setTimeout(function () { labelEl.textContent = old; }, 1600);
    };
    if (navigator.clipboard) navigator.clipboard.writeText(text).then(done, function () { window.location.href = "mailto:" + text; });
    else window.location.href = "mailto:" + text;
  }
  $$("[data-copy]").forEach(function (b) { b.addEventListener("click", function () { copy(b.dataset.copy, $("[data-copy-label]", b) || b); }); });

  /* ---------------------------------------------------------- contact form */
  var form = $("[data-contact-form]");
  if (form) {
    var status = $("[data-form-status]", form);
    var submit = $("[data-submit]", form);
    var submitLabel = $("[data-submit-label]", form);
    var elapsedField = $("[data-elapsed]", form);
    var counter = $("[data-count]", form);
    var message = form.elements.message;
    var openedAt = Date.now();
    var EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
    var rules = {
      name: function (v) { return v.length < 2 ? "Please enter your name." : ""; },
      email: function (v) { return !v ? "Please enter your email address." : (EMAIL.test(v) ? "" : "That email address doesn't look right."); },
      opportunity: function (v) { return v ? "" : "Please choose an opportunity type."; },
      subject: function (v) { return v.length < 3 ? "Please add a short subject." : ""; },
      message: function (v) { return v.length < 20 ? "Please write at least 20 characters (" + v.length + " so far)." : (v.length > 4000 ? "Please keep it under 4000 characters." : ""); }
    };

    var setError = function (name, text) {
      var input = form.elements[name], err = $('[data-err="' + name + '"]', form);
      if (!input || !err) return;
      err.textContent = text || "";
      input.closest(".field").classList.toggle("has-error", !!text);
      var described = name === "message" ? "msg-count" : "";
      if (text) { input.setAttribute("aria-invalid", "true"); described = (described + " " + err.id).trim(); }
      else input.removeAttribute("aria-invalid");
      if (described) input.setAttribute("aria-describedby", described); else input.removeAttribute("aria-describedby");
    };
    var validate = function () {
      var first = null;
      Object.keys(rules).forEach(function (name) {
        var input = form.elements[name]; if (!input) return;
        var msg = rules[name]((input.value || "").trim());
        setError(name, msg);
        if (msg && !first) first = input;
      });
      return first;
    };
    var setStatus = function (kind, text) {
      status.className = "form__status" + (kind ? " is-" + kind : "");
      status.textContent = text;
    };
    /* When delivery fails, the message isn't lost: offer to open the visitor's email app with it filled in. */
    var offerEmail = function () {
      var v = function (n) { return ((form.elements[n] || {}).value || "").trim(); };
      var body = v("message") + "\n\n— " + v("name") + (v("company") ? ", " + v("company") : "") + " <" + v("email") + ">";
      var link = document.createElement("a");
      link.className = "btn btn--sm form__fallback";
      link.href = "mailto:" + SITE.email + "?subject=" + encodeURIComponent(v("subject") || "Portfolio enquiry") +
        "&body=" + encodeURIComponent(body);
      link.textContent = "Open your email app with this message";
      status.appendChild(document.createElement("br"));
      status.appendChild(link);
    };

    if (message && counter) {
      var count = function () { counter.textContent = message.value.length + " / 4000"; };
      message.addEventListener("input", count); count();
    }
    Object.keys(rules).forEach(function (name) {
      var input = form.elements[name];
      if (input) input.addEventListener("blur", function () { if (input.value) setError(name, rules[name](input.value.trim())); });
    });

    var sending = false;
    form.addEventListener("submit", function (ev) {
      ev.preventDefault();
      if (sending) return;  // one request at a time: no double sends from a double click or Enter
      setStatus("", "");
      var first = validate();
      if (first) { first.focus(); setStatus("err", "Please fix the highlighted fields."); return; }
      if (elapsedField) elapsedField.value = String(Date.now() - openedAt);
      sending = true; submit.disabled = true; form.setAttribute("aria-busy", "true"); submitLabel.textContent = "Sending…";
      var headers = { Accept: "application/json" };
      if (csrf) headers["X-CSRFToken"] = csrf;
      fetch(form.action, { method: "POST", body: new FormData(form), headers: headers })
        .then(function (r) {
          return r.json().catch(function () { return { ok: false, message: "" }; });
        })
        .then(function (data) {
          if (data.ok) {
            form.reset(); openedAt = Date.now(); if (counter) counter.textContent = "0 / 4000";
            setStatus("ok", data.message || "Thanks — your message has been sent.");
            if (window.turnstile) { try { window.turnstile.reset(); } catch (e) {} }
            return;
          }
          var focus = null;
          Object.keys(data.errors || {}).forEach(function (k) {
            setError(k, [].concat(data.errors[k]).join(" "));
            focus = focus || form.elements[k];
          });
          if (focus && focus.focus) focus.focus();
          setStatus("err", data.message || ("The message couldn't be sent. Please email " + SITE.email + " directly."));
          if (!focus && !data.duplicate) offerEmail();  // a delivery problem, not a field to fix
        })
        .catch(function () {
          setStatus("err", "Couldn't reach the server. Please email " + SITE.email + " directly.");
          offerEmail();
        })
        .finally(function () { sending = false; submit.disabled = false; form.removeAttribute("aria-busy"); submitLabel.textContent = "Send message"; });
    });
  }

  /* ---------------------------------------------------------- assistant */
  var ask = $("[data-ask]"), log = $("[data-ask-log]"), askForm = $("[data-ask-form]"), chips = $("[data-ask-chips]");
  var input = askForm ? $("input", askForm) : null, sendBtn = askForm ? $("[data-ask-send]", askForm) : null;
  var KEY = "ask-log-v2", busy = false, opener = null, transcript = [];

  function goTo(section) {
    var target = document.getElementById(section);
    if (target) target.scrollIntoView({ behavior: reduced ? "auto" : "smooth" });
    else window.location.href = SITE.home + "#" + section;
  }

  /* Minimal, safe Markdown: text is escaped first, then **bold**, _italic_, links and "- " lists are added.
     Links are limited to same-site paths, http(s) and mailto. */
  function esc(s) { return s.replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function inline(s) {
    return esc(s)
      .replace(/\[([^\]]+)\]\(((?:\/|https?:\/\/|mailto:)[^\s)]*)\)/g, function (_, text, url) {
        var ext = /^https?:/.test(url);
        return '<a href="' + url + '"' + (ext ? ' target="_blank" rel="noopener"' : "") + ">" + text + "</a>";
      })
      .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
      .replace(/(^|\s)_([^_]+)_(?=\s|$)/g, "$1<em>$2</em>");
  }
  function render(text) {
    return text.trim().split(/\n{2,}/).map(function (block) {
      var rows = block.split("\n");
      var isList = rows.every(function (r) { return /^\s*[-•]\s+/.test(r); });
      if (isList) return "<ul>" + rows.map(function (r) { return "<li>" + inline(r.replace(/^\s*[-•]\s+/, "")) + "</li>"; }).join("") + "</ul>";
      return "<p>" + rows.map(inline).join("<br>") + "</p>";
    }).join("");
  }

  function scrollLog() { log.scrollTop = log.scrollHeight; }

  function addUser(text) {
    var m = el("div", "msg msg--me"); m.appendChild(el("div", "msg__body", text));
    log.appendChild(m); scrollLog();
  }

  function addBot(data) {
    var m = el("div", "msg msg--bot" + (data.error ? " msg--error" : ""));
    var body = el("div", "msg__body"); body.innerHTML = render(data.answer || ""); m.appendChild(body);
    if (data.notice) m.appendChild(el("p", "msg__notice", data.notice));

    var links = (data.sources || []).map(function (s) { return { href: s.url, label: s.title }; });
    var actions = data.actions || [];
    if (links.length || actions.length || data.retry) {
      var meta = el("div", "msg__meta");
      if (links.length) meta.appendChild(el("span", "msg__meta-label", "Sources"));
      links.forEach(function (l) { var a = el("a", "", l.label); a.href = l.href; meta.appendChild(a); });
      actions.forEach(function (a) {
        var n;
        if (a.type === "navigate") { n = el("button", "", a.label); n.type = "button"; n.addEventListener("click", function () { goTo(a.section); }); }
        else { n = el("a", "", a.label); n.href = a.href; if (a.type === "download") n.setAttribute("download", ""); }
        meta.appendChild(n);
      });
      if (data.retry) {
        var r = el("button", "", "Try again"); r.type = "button";
        r.addEventListener("click", function () { m.remove(); send(data.retry, true); });
        meta.appendChild(r);
      }
      m.appendChild(meta);
    }
    if (data.mode) m.appendChild(el("span", "msg__badge", data.mode === "llm" ? "Written by Claude from this site's content" : "Direct from the portfolio knowledge base"));
    log.appendChild(m); scrollLog();
    return m;
  }

  function setChips(list) {
    if (!chips) return;
    chips.textContent = "";
    (list || []).forEach(function (q) {
      var b = el("button", "chip", q); b.type = "button";
      b.addEventListener("click", function () { send(q); });
      chips.appendChild(b);
    });
  }

  function save() { store(sessionStorage, KEY, JSON.stringify(transcript.slice(-30))); }

  function setBusy(on) {
    busy = on;
    if (sendBtn) sendBtn.disabled = on;
    if (log) log.setAttribute("aria-busy", String(on));
  }

  function send(text, isRetry) {
    text = (text || "").trim();
    if (!text || busy || !log) return;
    openAsk();
    if (!isRetry) { addUser(text); transcript.push({ who: "me", text: text }); save(); }
    setChips([]);
    setBusy(true);

    var typing = el("div", "msg msg--bot");
    var tb = el("div", "msg__body"); tb.setAttribute("aria-label", "Thinking");
    tb.innerHTML = '<span class="dots"><i></i><i></i><i></i></span>';
    typing.appendChild(tb); log.appendChild(typing); scrollLog();

    var ctrl = window.AbortController ? new AbortController() : null;
    var timer = setTimeout(function () { if (ctrl) ctrl.abort(); }, 45000);

    fetch(SITE.ask, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-CSRFToken": csrf, Accept: "application/json" },
      body: JSON.stringify({ message: text }),
      signal: ctrl ? ctrl.signal : undefined
    })
      .then(function (r) { return r.json().then(function (d) { return { ok: r.ok, status: r.status, data: d }; }); })
      .then(function (res) {
        typing.remove();
        if (!res.ok) {
          addBot({ answer: res.data.message || "Something went wrong. Please try again.", error: true, retry: res.status === 429 || res.status >= 500 ? text : null });
          return;
        }
        addBot(res.data);
        transcript.push({ who: "bot", data: res.data }); save();
        setChips(res.data.suggestions);
      })
      .catch(function (err) {
        typing.remove();
        var timedOut = err && err.name === "AbortError";
        addBot({
          answer: (timedOut ? "That took too long to answer." : "I couldn't reach the server.") + " You can try again, or email " + SITE.email + ".",
          error: true, retry: text
        });
      })
      .finally(function () { clearTimeout(timer); setBusy(false); if (input && ask && !ask.hidden) input.focus(); });
  }

  function openAsk() {
    if (!ask || !ask.hidden) return;
    opener = document.activeElement;
    ask.hidden = false;
    document.body.classList.add("ask-open");
    scrollLog();
    if (input) input.focus();
  }
  function closeAsk() {
    if (!ask || ask.hidden) return;
    ask.hidden = true;
    document.body.classList.remove("ask-open");
    if (opener && opener.focus && document.contains(opener)) opener.focus();
  }

  if (ask && log) {
    /* Restore this tab's conversation after a page change. The server keeps its own copy for context. */
    try { transcript = JSON.parse(store(sessionStorage, KEY) || "[]") || []; } catch (e) { transcript = []; }
    transcript.forEach(function (t) { t.who === "me" ? addUser(t.text) : addBot(t.data); });
    var last = transcript[transcript.length - 1];
    if (last && last.who === "bot") setChips(last.data.suggestions);

    $$("[data-ask-open]").forEach(function (b) { b.addEventListener("click", function () { ask.hidden ? openAsk() : closeAsk(); }); });
    $$("[data-ask-close]").forEach(function (b) { b.addEventListener("click", closeAsk); });
    $$("[data-ask-suggest]").forEach(function (b) { b.addEventListener("click", function () { send(($("span", b) || b).textContent); }); });
    $$("[data-ask-question]").forEach(function (b) { b.addEventListener("click", function () { send(b.dataset.askQuestion); }); });
    askForm.addEventListener("submit", function (e) { e.preventDefault(); var t = input.value; input.value = ""; send(t); });

    var resetBtn = $("[data-ask-reset]");
    if (resetBtn) resetBtn.addEventListener("click", function () {
      if (busy) return;
      transcript = []; store(sessionStorage, KEY, null);
      $$(".msg", log).forEach(function (m) { if (!m.hasAttribute("data-ask-welcome")) m.remove(); });
      setChips(["Tell me about Nahiduzzaman Dipu", "Explain the POS system project", "Why consider him for a junior Django role?"]);
      fetch(SITE.askReset, { method: "POST", headers: { "X-CSRFToken": csrf } }).catch(function () {});
      if (input) input.focus();
    });
  }

  /* ---------------------------------------------------------- command palette */
  var pal = $("[data-palette]"), pInput = $("[data-palette-input]"), items = $$("[data-palette-list] li");
  var active = 0;
  function visible() { return items.filter(function (li) { return !li.hidden; }); }
  function highlight() {
    var v = visible();
    items.forEach(function (li) { li.classList.remove("is-active"); li.setAttribute("aria-selected", "false"); });
    if (v[active]) { v[active].classList.add("is-active"); v[active].setAttribute("aria-selected", "true"); v[active].scrollIntoView({ block: "nearest" }); }
  }
  function openPalette() {
    if (!pal || !pal.showModal) return;
    pInput.value = ""; items.forEach(function (li) { li.hidden = false; }); active = 0; highlight();
    pal.showModal(); pInput.focus();
  }
  function run(li) {
    if (!li) return;
    pal.close();
    var cmd = li.dataset.cmd;
    if (cmd === "go") goTo(li.dataset.target);
    else if (cmd === "copy-email") copy(SITE.email);
    else if (cmd === "resume" && SITE.resume) { var a = document.createElement("a"); a.href = SITE.resume; a.download = ""; a.click(); }
    else if (cmd === "theme") toggleTheme();
    else if (cmd === "ask") openAsk();
    else if (cmd === "link") window.open(li.dataset.href, "_blank", "noopener");
  }
  if (pal) {
    $$("[data-palette-open]").forEach(function (b) { b.addEventListener("click", openPalette); });
    pInput.addEventListener("input", function () {
      var q = pInput.value.toLowerCase().trim();
      items.forEach(function (li) { li.hidden = !!q && (li.textContent + " " + li.dataset.keywords).toLowerCase().indexOf(q) === -1; });
      active = 0; highlight();
    });
    pInput.addEventListener("keydown", function (e) {
      var v = visible();
      if (e.key === "ArrowDown") { e.preventDefault(); active = Math.min(v.length - 1, active + 1); highlight(); }
      else if (e.key === "ArrowUp") { e.preventDefault(); active = Math.max(0, active - 1); highlight(); }
      else if (e.key === "Enter") { e.preventDefault(); run(v[active]); }
    });
    items.forEach(function (li) { li.addEventListener("click", function () { run(li); }); });
    pal.addEventListener("click", function (e) { if (e.target === pal) pal.close(); });
  }

  /* ---------------------------------------------------------- phones: swipe rows and "Read more" */
  var phone = window.matchMedia("(max-width: 600px)");
  function onPhoneChange(fn) { if (phone.addEventListener) phone.addEventListener("change", fn); else phone.addListener(fn); }
  var rowSelector = ".ribbon__list";
  function labelRows() {
    $$(rowSelector).forEach(function (row) {
      if (row.dataset.swipeReady) return;
      var count = row.children.length;
      if (count < 2) return;  // the GitHub list fills in later; this runs again when it does
      row.dataset.swipeReady = "1";
      var section = row.closest("section");
      var heading = section && section.querySelector("h2, h3");
      if (!/^(OL|UL)$/.test(row.tagName)) row.setAttribute("role", "region");  // lists keep their list role
      row.setAttribute("tabindex", "0");
      row.setAttribute("aria-label", (heading ? heading.textContent.trim() + ": " : "") + count + " items, scroll sideways");
      var hint = document.createElement("p");
      hint.className = "swipe-hint";
      hint.setAttribute("aria-hidden", "true");
      hint.textContent = "Swipe to see all " + count + " →";
      hint.hidden = !phone.matches;
      row.parentNode.insertBefore(hint, row);
    });
  }
  labelRows();
  onPhoneChange(function () { $$(".swipe-hint").forEach(function (h) { h.hidden = !phone.matches; }); });
  var ghList = $("[data-gh-list]");
  if (ghList && window.MutationObserver) new MutationObserver(labelRows).observe(ghList, { childList: true });

  /* Contribution calendar: start at the most recent weeks when it is wider than the screen. */
  $$("[data-contrib-scroll]").forEach(function (box) { box.scrollLeft = box.scrollWidth; });

  $$("[data-collapse]").forEach(function (box) {
    if (box.children.length < 3) return;
    var button = document.createElement("button");
    button.type = "button";
    button.className = "read-more";
    function set(collapsed) {
      box.classList.toggle("is-collapsed", collapsed);
      button.textContent = collapsed ? (box.dataset.collapseLabel || "Read more") : "Show less";
      button.setAttribute("aria-expanded", String(!collapsed));
    }
    button.addEventListener("click", function () { set(!box.classList.contains("is-collapsed")); });
    box.appendChild(button);
    function sync() { button.hidden = !phone.matches; set(phone.matches); }
    sync();
    onPhoneChange(sync);
  });

  /* Introduction video: plays in a pop-up; the player is removed on close so the sound stops. */
  (function () {
    var opener = document.querySelector("[data-video-open]");
    var modal = document.querySelector("[data-video-modal]");
    if (!opener || !modal || !modal.showModal) return;  // no pop-up support: the link opens YouTube
    var frame = modal.querySelector("[data-video-frame]");
    opener.addEventListener("click", function (e) {
      e.preventDefault();
      var player = document.createElement("iframe");
      player.src = opener.dataset.videoSrc;
      player.title = modal.getAttribute("aria-label");
      player.allow = "autoplay; encrypted-media; picture-in-picture; fullscreen";
      player.allowFullscreen = true;
      player.referrerPolicy = "strict-origin-when-cross-origin";
      frame.appendChild(player);
      modal.showModal();
      modal.querySelector("[data-video-close]").focus();
    });
    modal.addEventListener("close", function () { frame.textContent = ""; opener.focus(); });
    modal.addEventListener("click", function (e) { if (e.target === modal) modal.close(); });  // backdrop click
  })();

  document.addEventListener("keydown", function (e) {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); pal && pal.open ? pal.close() : openPalette(); }
    if (e.key === "Escape") { if (pal && pal.open) return; if (drawer && !drawer.hidden) setDrawer(false); else closeAsk(); }
  });
})();
