/* Accessible drag and keyboard reordering for the homepage section changelist. */
(function () {
  "use strict";
  var table = document.getElementById("result_list");
  if (!table || !document.querySelector('input[name$="-order"]')) return;
  var body = table.tBodies[0];
  var rows = Array.prototype.slice.call(body ? body.rows : []);
  if (rows.length < 2) return;

  var heading = document.createElement("th");
  heading.scope = "col";
  heading.textContent = "Order";
  table.tHead.rows[0].insertBefore(heading, table.tHead.rows[0].firstChild);

  var status = document.createElement("p");
  status.className = "admin-sort-status";
  status.setAttribute("role", "status");
  status.setAttribute("aria-live", "polite");
  table.parentNode.insertBefore(status, table);

  var dragged = null;
  function setOrder(announce) {
    var current = Array.prototype.slice.call(body.rows);
    current.forEach(function (row, index) {
      var input = row.querySelector('input[name$="-order"]');
      var cell = row.querySelector("th, td");
      var title = row.querySelector(".field-label, a") || cell;
      if (input) input.value = String((index + 1) * 10);
      if (!row.querySelector(".admin-sort-handle")) {
        var td = document.createElement("td");
        var button = document.createElement("button");
        button.type = "button";
        button.className = "admin-sort-handle";
        button.textContent = "↕";
        button.setAttribute("aria-label", "Reorder " + (title ? title.textContent.trim() : "section") + ". Use the up and down arrow keys.");
        button.setAttribute("draggable", "true");
        td.appendChild(button);
        row.insertBefore(td, row.firstChild);
      }
    });
    if (announce) status.textContent = "Order updated in the form. Select Save to apply it.";
  }

  body.addEventListener("dragstart", function (event) {
    var handle = event.target.closest(".admin-sort-handle");
    if (!handle) return;
    dragged = handle.closest("tr");
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/plain", "homepage-section");
  });
  body.addEventListener("dragover", function (event) {
    if (!dragged) return;
    var target = event.target.closest("tr");
    if (!target || target === dragged || target.parentNode !== body) return;
    event.preventDefault();
    var box = target.getBoundingClientRect();
    body.insertBefore(dragged, event.clientY < box.top + box.height / 2 ? target : target.nextSibling);
    setOrder(false);
  });
  body.addEventListener("drop", function (event) {
    if (!dragged) return;
    event.preventDefault();
    dragged = null;
    setOrder(true);
  });
  body.addEventListener("dragend", function () { dragged = null; });
  body.addEventListener("keydown", function (event) {
    var handle = event.target.closest(".admin-sort-handle");
    if (!handle || (event.key !== "ArrowUp" && event.key !== "ArrowDown")) return;
    event.preventDefault();
    var row = handle.closest("tr");
    var sibling = event.key === "ArrowUp" ? row.previousElementSibling : row.nextElementSibling;
    if (!sibling) return;
    body.insertBefore(row, event.key === "ArrowUp" ? sibling : sibling.nextSibling);
    setOrder(true);
    handle.focus();
  });
  setOrder(false);
})();
