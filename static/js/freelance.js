/* Freelancing page: project filter, dialogs, the "Start a Project" reveal, review + inquiry forms. */
(function () {
  "use strict";
  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };
  var EMAIL = /^[^\s@<>"',;]+@[^\s@<>"',;]+\.[^\s@<>"',;]{2,}$/;
  var site = {};
  try { site = JSON.parse(($("#site-config") || {}).textContent || "{}"); } catch (e) { /* defaults */ }

  /* ---------------------------------------------------------- project cards: filter, last-row tile */
  var filter = $("[data-fl-filter]"), grid = $(".fl-cards"), yours = $("[data-yours]");
  function fitTile() { // "Your project" fills the end of the last row, and goes away when the row is full.
    if (!grid || !yours) return;
    var columns = getComputedStyle(grid).gridTemplateColumns.split(" ").length;
    var used = $$(".fl-card[data-group]", grid).filter(function (c) { return !c.hidden; }).length % columns;
    yours.hidden = columns > 1 && used === 0;
    yours.style.gridColumn = "span " + (columns - used || 1);
  }
  fitTile();
  window.addEventListener("resize", fitTile);
  /* Only the first FIRST matching projects show; "See More Projects" reveals the rest of the current filter. */
  var FIRST = 5, want = "all", expanded = false;
  var moreWrap = $("[data-fl-more]"), moreBtn = $("[data-fl-more-btn]"), status = $("[data-filter-status]");
  var calm = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  function apply(animate) {
    if (!grid) return 0;
    var cards = $$(".fl-card[data-group]", grid);
    var matches = cards.filter(function (c) { return want === "all" || c.getAttribute("data-group") === want; });
    var leaving = [];
    cards.forEach(function (card) {
      var i = matches.indexOf(card), show = i >= 0 && (expanded || i < FIRST);
      if (show && card.hidden) { card.classList.toggle("is-entering", animate && !calm); card.classList.remove("is-leaving"); card.hidden = false; }
      else if (!show && !card.hidden) {
        if (animate && !calm && i >= FIRST) leaving.push(card); else card.hidden = true;
      }
    });
    leaving.forEach(function (card) {
      card.classList.remove("is-entering"); card.classList.add("is-leaving");
      setTimeout(function () { if (card.classList.contains("is-leaving")) { card.hidden = true; card.classList.remove("is-leaving"); fitTile(); } }, 260);
    });
    if (moreWrap && moreBtn) {
      moreWrap.hidden = matches.length <= FIRST;
      moreBtn.setAttribute("aria-expanded", String(expanded));
      moreBtn.innerHTML = expanded ? 'Show Less <span aria-hidden="true">↑</span>' : 'See More Projects <span aria-hidden="true">↓</span>';
    }
    if (!leaving.length) fitTile();
    return matches.length;
  }
  apply(false);
  if (moreBtn) moreBtn.addEventListener("click", function () {
    expanded = !expanded;
    var total = apply(true);
    if (status) status.textContent = (expanded ? total : Math.min(total, FIRST)) + " of " + total + " projects shown";
    if (!expanded) { // bring the grid back into view after collapsing
      var top = grid.getBoundingClientRect().top;
      if (top < 0) grid.scrollIntoView({ behavior: calm ? "auto" : "smooth", block: "start" });
    }
  });
  if (filter) {
    filter.hidden = false;
    filter.addEventListener("click", function (ev) {
      var btn = ev.target.closest("button[data-filter]");
      if (!btn) return;
      want = btn.getAttribute("data-filter"); expanded = false;
      $$("button", filter).forEach(function (b) { b.setAttribute("aria-pressed", String(b === btn)); });
      var total = apply(true);
      if (status) status.textContent = Math.min(total, FIRST) + " of " + total + " project" + (total === 1 ? "" : "s") + " shown";
    });
  }

  /* ---------------------------------------------------------- dialogs: project details and the review form */
  function openDialog(id) {
    var dialog = document.getElementById(id);
    if (!dialog || !dialog.showModal || dialog.open) return false;
    dialog.showModal();
    return true;
  }
  document.addEventListener("click", function (ev) {
    var opener = ev.target.closest("[data-dialog-open]");
    if (opener) { if (openDialog(opener.getAttribute("data-dialog-open"))) ev.preventDefault(); return; }
    // A click on the backdrop lands on the dialog element itself, outside its box.
    if (ev.target.matches("dialog.fl-dialog")) {
      var box = ev.target.getBoundingClientRect();
      if (ev.clientX < box.left || ev.clientX > box.right || ev.clientY < box.top || ev.clientY > box.bottom) ev.target.close();
    }
  });

  /* ---------------------------------------------------------- "Start a Project": reveal the form on request */
  var start = $("#start"), startBtn = $("[data-start-open]"), typeSelect = $("[data-project-type-select]");
  function openStart(focus) {
    if (!start) return;
    start.setAttribute("data-open", "");
    if (startBtn) startBtn.hidden = true;
    // Side by side on wide screens; stacked on narrow ones, where the form itself is the target.
    (matchMedia("(min-width: 861px)").matches ? start : $("[data-start-form]")).scrollIntoView();
    if (focus) { var first = $("#in-name"); if (first) first.focus({ preventScroll: true }); }
  }
  if (start) {
    start.setAttribute("data-ready", "");
    if (startBtn) { startBtn.hidden = false; startBtn.addEventListener("click", function () { openStart(true); }); }
    if (location.hash === "#start") openStart(false);
  }
  document.addEventListener("click", function (ev) {
    var link = ev.target.closest('a[href="#start"]');
    if (!link) return;
    ev.preventDefault();
    var value = link.getAttribute("data-project-type");
    if (value && typeSelect && $$("option", typeSelect).some(function (o) { return o.value === value; })) typeSelect.value = value;
    openStart(true);
    if (history.replaceState) history.replaceState(null, "", "#start");
  });

  /* ---------------------------------------------------------- review confirmation banner (?review=…) */
  var banner = $("[data-review-banner]");
  var state = new URLSearchParams(location.search).get("review");
  var messages = {
    confirmed: "Thank you — your email address is confirmed. I'll read your review before it's published.",
    expired: "That confirmation link has expired or was already replaced. Email me and I'll send a fresh one.",
    invalid: "That confirmation link isn't valid. Please use the link from your most recent email."
  };
  if (banner && messages[state]) {
    banner.textContent = messages[state];
    banner.hidden = false;
    if (history.replaceState) history.replaceState(null, "", location.pathname + "#reviews");
  }
  if (location.hash === "#rate" && openDialog("rate")) $("#reviews").scrollIntoView();

  /* ---------------------------------------------------------- reviews: "Show All" box and long comments */
  function markLong(root) { // "Read more" only where the three-line limit really cuts text
    $$("[data-clamp]", root).forEach(function (p) {
      if (p.classList.contains("is-full") || p.nextElementSibling || p.scrollHeight <= p.clientHeight + 2) return;
      var b = document.createElement("button");
      b.type = "button"; b.className = "fl-quote__more"; b.textContent = "Read more"; b.setAttribute("aria-expanded", "false");
      b.addEventListener("click", function () {
        var full = p.classList.toggle("is-full");
        b.textContent = full ? "Read less" : "Read more"; b.setAttribute("aria-expanded", String(full));
      });
      p.after(b);
    });
  }
  var reviews = $("#reviews"), more = $("[data-reviews-more]"), toggle = $("[data-reviews-toggle]");
  if (reviews) markLong(reviews);
  if (more && toggle) {
    var setOpen = function (open) {
      more.classList.toggle("is-closed", !open);
      more.inert = !open; // closed reviews stay out of the tab order and screen readers
      toggle.setAttribute("aria-expanded", String(open));
      toggle.textContent = open ? "Show Less" : "Show All Reviews";
      if (!open) $(".fl-rev__box", more).scrollTop = 0;
    };
    setOpen(false);
    toggle.hidden = false;
    toggle.addEventListener("click", function () { setOpen(more.classList.contains("is-closed")); });
  }

  /* ---------------------------------------------------------- forms */
  var rules = {
    review: {
      rating: function (v) { return v ? "" : "Choose a rating from 1 to 5 stars."; },
      name: function (v) { return v.length < 2 ? "Please enter your name." : ""; },
      email: function (v) { return !v ? "Please enter your email address." : (EMAIL.test(v) ? "" : "That email address doesn't look right."); },
      service: function (v) { return v ? "" : "Choose what I worked on for you."; },
      title: function (v) { return v.length < 3 ? "Please add a short title." : ""; },
      body: function (v) { return v.length < 30 ? "Please write at least 30 characters (" + v.length + " so far)." : ""; }
    },
    inquiry: {
      name: function (v) { return v.length < 2 ? "Please enter your name." : ""; },
      email: function (v) { return !v ? "Please enter your email address." : (EMAIL.test(v) ? "" : "That email address doesn't look right."); },
      project_type: function (v) { return v ? "" : "Choose a project type."; },
      description: function (v) { return v.length < 30 ? "Please describe the project in at least 30 characters (" + v.length + " so far)." : ""; },
      budget: function (v) { return v ? "" : "Choose a budget range."; },
      timeline: function (v) { return v ? "" : "Choose a timeline."; }
    }
  };

  $$("[data-fl-form]").forEach(function (form) {
    var kind = form.getAttribute("data-fl-form");
    var formRules = rules[kind] || {};
    var statusEl = $("[data-form-status]", form);
    var submit = $("[data-submit]", form);
    var label = $("[data-submit-label]", form);
    var idle = label ? label.textContent : "";
    var elapsed = $("[data-elapsed]", form);
    var openedAt = Date.now();
    var sending = false;

    function value(name) {
      var el = form.elements[name];
      if (!el) return "";
      if (el.length !== undefined && !el.tagName) { // RadioNodeList
        return (Array.prototype.filter.call(el, function (r) { return r.checked; })[0] || {}).value || "";
      }
      return (el.value || "").trim();
    }
    function field(name) {
      var el = form.elements[name];
      return el && !el.tagName ? el[0] : el;
    }
    function setError(name, text) {
      var err = $('[data-err="' + name + '"]', form), input = field(name);
      if (err) err.textContent = text || "";
      if (!input) return;
      var wrap = input.closest(".field") || input.closest("fieldset");
      if (wrap) wrap.classList.toggle("has-error", !!text);
      var more = text && input.closest("details");
      if (more) more.open = true; // never hide a field that needs fixing
      if (text) { input.setAttribute("aria-invalid", "true"); if (err) input.setAttribute("aria-errormessage", err.id); }
      else { input.removeAttribute("aria-invalid"); input.removeAttribute("aria-errormessage"); }
    }
    function validate() {
      var first = null;
      Object.keys(formRules).forEach(function (name) {
        var msg = formRules[name](value(name));
        setError(name, msg);
        if (msg && !first) first = field(name);
      });
      return first;
    }
    function setStatus(kindName, text) {
      statusEl.className = "form__status" + (kindName ? " is-" + kindName : "");
      statusEl.textContent = text;
    }
    function offerEmail() {
      if (kind !== "inquiry" || !site.email) return;
      var body = value("description") + (value("features") ? "\n\nFeatures:\n" + value("features") : "") +
        "\n\nBudget: " + (form.elements.budget.selectedOptions[0] || {}).text + "\nTimeline: " + (form.elements.timeline.selectedOptions[0] || {}).text +
        "\n\n— " + value("name") + (value("company") ? ", " + value("company") : "") + " <" + value("email") + ">";
      var a = document.createElement("a");
      a.className = "btn btn--sm";
      a.href = "mailto:" + site.email + "?subject=" + encodeURIComponent("Project inquiry from " + (value("name") || "the portfolio")) + "&body=" + encodeURIComponent(body);
      a.textContent = "Open your email app with these details";
      statusEl.appendChild(document.createElement("br"));
      statusEl.appendChild(a);
    }

    Object.keys(formRules).forEach(function (name) {
      var input = field(name);
      if (!input || input.type === "radio") return;
      input.addEventListener("blur", function () { if (value(name)) setError(name, formRules[name](value(name))); });
    });
    $$('input[name="rating"]', form).forEach(function (r) { r.addEventListener("change", function () { setError("rating", ""); }); });

    form.addEventListener("submit", function (ev) {
      ev.preventDefault();
      if (sending) return;
      setStatus("", "");
      var first = validate();
      if (first) { first.focus(); setStatus("err", "Please fix the highlighted fields."); return; }
      if (elapsed) elapsed.value = String(Date.now() - openedAt);
      sending = true; submit.disabled = true; form.setAttribute("aria-busy", "true");
      if (label) label.textContent = kind === "review" ? "Submitting…" : "Sending…";
      fetch(form.getAttribute("action"), { method: "POST", body: new FormData(form), headers: { Accept: "application/json" } })
        .then(function (r) { return r.json().catch(function () { return { ok: false, message: "" }; }); })
        .then(function (data) {
          if (data.ok) {
            form.reset(); openedAt = Date.now();
            setStatus("ok", data.message || "Thank you — received.");
            statusEl.setAttribute("tabindex", "-1"); statusEl.focus();
            return;
          }
          var focus = null;
          Object.keys(data.errors || {}).forEach(function (k) {
            setError(k, [].concat(data.errors[k]).join(" "));
            focus = focus || field(k);
          });
          if (focus && focus.focus) focus.focus();
          setStatus("err", data.message || "Something went wrong. Please email " + (site.email || "me") + " directly.");
          if (!focus && !data.duplicate) offerEmail();
        })
        .catch(function () {
          setStatus("err", "Couldn't reach the server. Please email " + (site.email || "me") + " directly.");
          offerEmail();
        })
        .finally(function () {
          sending = false; submit.disabled = false; form.removeAttribute("aria-busy");
          if (label) label.textContent = idle;
        });
    });
  });
})();
