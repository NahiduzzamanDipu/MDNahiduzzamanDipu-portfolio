(function () {
  "use strict";
  var body = document.body;
  var button = document.querySelector("[data-cms-theme-toggle]");
  if (!body || !button) return;

  var theme = "light";
  try {
    var saved = localStorage.getItem("portfolio-cms-theme");
    if (saved === "dark" || saved === "light") theme = saved;
  } catch (error) { /* Storage may be disabled; use the accessible default. */ }

  function apply(value) {
    theme = value;
    body.dataset.theme = theme;
    button.setAttribute("aria-pressed", String(theme === "dark"));
    button.textContent = theme === "dark" ? "Light theme" : "Dark theme";
  }

  apply(theme);
  button.addEventListener("click", function () {
    apply(theme === "dark" ? "light" : "dark");
    try { localStorage.setItem("portfolio-cms-theme", theme); } catch (error) { /* Keep this change for the current page. */ }
  });
})();
