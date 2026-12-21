(function () {
  var list = document.querySelector("[data-filter-list]");
  if (!list) return;

  var chips = document.querySelectorAll("[data-filter-chip]");
  var items = list.querySelectorAll("[data-filter-tags]");
  var groups = list.querySelectorAll("[data-filter-group]");
  var heading = document.querySelector("[data-filtered-heading]");

  function applyFilter(filter) {
    var visibleCount = 0;
    items.forEach(function (item) {
      var tags = (item.getAttribute("data-filter-tags") || "").split(" ");
      var visible = filter === "all" || tags.indexOf(filter) !== -1;
      item.hidden = !visible;
      if (visible) visibleCount++;
    });
    groups.forEach(function (group) {
      var visible = group.querySelectorAll("[data-filter-tags]:not([hidden])").length > 0;
      group.hidden = !visible;
    });
    chips.forEach(function (chip) {
      var isActive = chip.getAttribute("data-filter-chip") === filter;
      chip.setAttribute("aria-pressed", isActive ? "true" : "false");
    });
    if (heading) {
      if (filter === "all") {
        heading.textContent = heading.getAttribute("data-all-template").replace("{n}", visibleCount);
      } else {
        var activeChip = document.querySelector('[data-filter-chip="' + filter + '"]');
        var label = activeChip ? activeChip.textContent.trim().toLowerCase() : filter;
        heading.textContent = visibleCount + " " + label;
      }
    }
  }

  chips.forEach(function (chip) {
    chip.addEventListener("click", function () {
      applyFilter(chip.getAttribute("data-filter-chip"));
    });
  });
})();
