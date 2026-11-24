/* Google Analytics 4 — only included when GA4_MEASUREMENT_ID is set at build time. */
(function () {
  var s = document.currentScript, id = s && s.getAttribute("data-ga4");
  if (!id) return;
  window.dataLayer = window.dataLayer || [];
  function gtag() { window.dataLayer.push(arguments); }
  window.gtag = gtag;
  gtag("js", new Date());
  gtag("config", id, { anonymize_ip: true });
})();
