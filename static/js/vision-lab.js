(function () {
  "use strict";
  var root = document.querySelector("[data-vision-lab]");
  var slides = window.VISION_LAB_DATA || [];
  if (!root || !slides.length) return;
  try {
    var imageUrls = JSON.parse((document.getElementById("vision-lab-image-urls") || {}).textContent || "[]");
    slides.forEach(function (slide, i) { if (imageUrls[i]) slide.src = imageUrls[i]; });
  } catch (error) { /* Keep the source paths as a local preview fallback. */ }

  var image = root.querySelector("[data-vision-image]");
  var viewport = root.querySelector("[data-vision-viewport]");
  var frame = root.querySelector("[data-vision-frame]");
  var boxes = root.querySelector("[data-vision-boxes]");
  var dots = root.querySelector("[data-vision-dots]");
  var reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  var index = 0, progressTimer = 0, autoplayTimer = 0, progress = 100;
  var playing = !reduced.matches, inView = false, hasFocus = false;

  var nodes = {
    count: root.querySelector("[data-vision-counter]"), captionCount: root.querySelector("[data-vision-caption-count]"),
    frameId: root.querySelector("[data-vision-frame-id]"), title: root.querySelector("[data-vision-title]"),
    description: root.querySelector("[data-vision-description]"), environment: root.querySelector("[data-vision-environment]"),
    position: root.querySelector("[data-vision-position]"), location: root.querySelector("[data-vision-location]"),
    time: root.querySelector("[data-vision-time]"), detections: root.querySelector("[data-vision-detections]"),
    state: root.querySelector("[data-vision-state]"), progress: root.querySelector("[data-vision-progress]"),
    progressBar: root.querySelector("[data-vision-progress-bar]"), progressLabel: root.querySelector("[data-vision-progress-label]"),
    play: root.querySelector("[data-vision-play]"), playLabel: root.querySelector("[data-vision-play-label]")
  };

  function two(n) { return String(n).padStart(2, "0"); }
  function makeMarks(slide) {
    boxes.replaceChildren();
    slide.marks.forEach(function (mark) {
      var box = document.createElement("span");
      box.className = "vision-box vision-box--" + mark.type;
      box.style.left = mark.x + "%"; box.style.top = mark.y + "%";
      box.style.width = mark.w + "%"; box.style.height = mark.h + "%";
      box.dataset.label = mark.overlayLabel || mark.label;
      boxes.appendChild(box);
    });
  }
  function makeDetections(slide) {
    nodes.detections.replaceChildren();
    slide.marks.forEach(function (mark) {
      var item = document.createElement("li"), swatch = document.createElement("span");
      swatch.className = "vision-swatch" + (mark.type === "head" ? " vision-swatch--head" : mark.type === "eye" ? " vision-swatch--eye" : mark.type === "ear" ? " vision-swatch--ear" : mark.type === "hands" ? " vision-swatch--hands" : "");
      swatch.setAttribute("aria-hidden", "true");
      var label = document.createElement("span"); label.textContent = mark.label;
      var kind = document.createElement("small"); kind.textContent = "sample mark";
      item.append(swatch, label, kind); nodes.detections.appendChild(item);
    });
  }
  function setProgress(value, label) {
    progress = value;
    nodes.progress.setAttribute("aria-valuenow", String(value));
    nodes.progressBar.style.width = value + "%";
    nodes.progressLabel.textContent = label;
  }
  function stopScan() { window.clearInterval(progressTimer); progressTimer = 0; }
  function scan() {
    stopScan(); frame.classList.remove("is-scanned");
    nodes.state.textContent = "Showing sample sequence";
    setProgress(0, "Scanning image");
    if (reduced.matches) {
      frame.classList.add("is-scanned"); nodes.state.textContent = "Sample annotations ready"; setProgress(100, "Complete"); return;
    }
    var start = Date.now(), duration = 2100;
    progressTimer = window.setInterval(function () {
      var value = Math.min(100, Math.round((Date.now() - start) / duration * 100));
      setProgress(value, value === 100 ? "Complete" : "Scanning image");
      if (value === 100) { stopScan(); frame.classList.add("is-scanned"); nodes.state.textContent = "Sample annotations ready"; }
    }, 80);
  }
  function render(next, animate) {
    index = (next + slides.length) % slides.length;
    var slide = slides[index];
    image.src = slide.src; image.alt = slide.alt; image.width = slide.width; image.height = slide.height;
    image.style.setProperty("--vision-object-position", slide.objectPosition || "center");
    viewport.style.setProperty("--photo-ratio", (slide.width / slide.height).toFixed(4));
    nodes.count.textContent = two(index + 1) + " / " + two(slides.length);
    nodes.captionCount.textContent = two(index + 1);
    nodes.frameId.textContent = "FRAME " + two(index + 1);
    nodes.title.textContent = slide.title; nodes.description.textContent = slide.description;
    nodes.environment.textContent = slide.environment; nodes.position.textContent = slide.position;
    nodes.location.textContent = slide.location; nodes.time.textContent = slide.time;
    makeMarks(slide); makeDetections(slide);
    Array.prototype.forEach.call(dots.children, function (dot, i) {
      var selected = i === index; dot.setAttribute("aria-pressed", String(selected));
      if (selected) dot.setAttribute("aria-current", "true"); else dot.removeAttribute("aria-current");
    });
    if (animate) scan(); else { frame.classList.add("is-scanned"); setProgress(100, "Ready"); }
    preload((index + 1) % slides.length);
  }
  function preload(i) { var nextImage = new Image(); nextImage.src = slides[i].src; }
  function clearAutoplay() { window.clearTimeout(autoplayTimer); autoplayTimer = 0; }
  function scheduleAutoplay() {
    clearAutoplay();
    if (!playing || !inView || hasFocus || document.hidden) return;
    autoplayTimer = window.setTimeout(function () { render(index + 1, true); scheduleAutoplay(); }, 8500);
  }
  function updatePlayButton() {
    nodes.play.setAttribute("aria-pressed", String(playing));
    nodes.play.setAttribute("aria-label", playing ? "Pause automatic slideshow" : "Start automatic slideshow");
    nodes.playLabel.textContent = playing ? "Pause" : "Play";
    nodes.play.querySelector("use").setAttribute("href", playing ? "#i-pause" : "#i-play");
  }

  slides.forEach(function (slide, i) {
    var dot = document.createElement("button"); dot.type = "button"; dot.className = "vision-dot";
    dot.setAttribute("aria-label", "Show photograph " + (i + 1) + " of " + slides.length + ": " + slide.title);
    dot.setAttribute("aria-pressed", String(i === index));
    dot.addEventListener("click", function () { render(i, true); scheduleAutoplay(); });
    dots.appendChild(dot);
  });
  root.querySelector("[data-vision-prev]").addEventListener("click", function () { render(index - 1, true); scheduleAutoplay(); });
  root.querySelector("[data-vision-next]").addEventListener("click", function () { render(index + 1, true); scheduleAutoplay(); });
  nodes.play.addEventListener("click", function () { playing = !playing; updatePlayButton(); scheduleAutoplay(); });
  root.addEventListener("keydown", function (event) {
    if (event.altKey || event.ctrlKey || event.metaKey || /^(INPUT|TEXTAREA|SELECT)$/.test(event.target.tagName)) return;
    if (event.key === "ArrowRight") { event.preventDefault(); render(index + 1, true); scheduleAutoplay(); }
    if (event.key === "ArrowLeft") { event.preventDefault(); render(index - 1, true); scheduleAutoplay(); }
  });
  root.addEventListener("focusin", function () { hasFocus = true; clearAutoplay(); });
  root.addEventListener("focusout", function () { window.setTimeout(function () { hasFocus = root.contains(document.activeElement); scheduleAutoplay(); }, 0); });
  document.addEventListener("visibilitychange", scheduleAutoplay);
  if ("IntersectionObserver" in window) {
    new IntersectionObserver(function (entries) { inView = entries[0].isIntersecting; scheduleAutoplay(); }, {threshold:0.2}).observe(root);
  } else inView = true;
  reduced.addEventListener ? reduced.addEventListener("change", function (event) { if (event.matches) { stopScan(); frame.classList.add("is-scanned"); } }) : reduced.addListener(function (event) { if (event.matches) { stopScan(); frame.classList.add("is-scanned"); } });
  render(0, false); updatePlayButton(); scheduleAutoplay();
}());
