/* Freelancing page: project filter, "discuss this service" links, review + inquiry forms. */
(function () {
  "use strict";
  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };
  var EMAIL = /^[^\s@<>"',;]+@[^\s@<>"',;]+\.[^\s@<>"',;]{2,}$/;
  var site = {};
  try { site = JSON.parse(($("#site-config") || {}).textContent || "{}"); } catch (e) { /* defaults */ }

  /* ---------------------------------------------------------- project filter */
  var filter = $("[data-fl-filter]");
  if (filter) {
    filter.hidden = false;
    var status = $("[data-filter-status]");
    filter.addEventListener("click", function (ev) {
      var btn = ev.target.closest("button[data-filter]");
      if (!btn) return;
      var want = btn.getAttribute("data-filter"), shown = 0;
      $$("button", filter).forEach(function (b) { b.setAttribute("aria-pressed", String(b === btn)); });
      $$(".fl-group").forEach(function (g) {
        var match = want === "all" || g.getAttribute("data-group") === want;
        g.hidden = !match;
        if (match) shown += $$(".fl-proj", g).length;
      });
      if (status) status.textContent = shown + " project" + (shown === 1 ? "" : "s") + " shown";
    });
  }

  /* ---------------------------------------------------------- "Discuss this service" → preselect project type */
  var typeSelect = $("[data-project-type-select]");
  document.addEventListener("click", function (ev) {
    var link = ev.target.closest("[data-project-type]");
    if (!link || !typeSelect) return;
    var value = link.getAttribute("data-project-type");
    if ($$("option", typeSelect).some(function (o) { return o.value === value; })) typeSelect.value = value;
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
  if (location.hash === "#rate" && $("#rate")) $("#rate").open = true;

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
