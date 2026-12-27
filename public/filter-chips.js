(function () {
  var chips = document.querySelectorAll("[data-filter-chip]");
  var groups = document.querySelectorAll("[data-work-group]");
  var heading = document.querySelector("[data-work-heading]");
  var sortRow = document.querySelector("[data-sort-row]");
  var sortBox = document.querySelector("[data-sort-box]");
  var current = document.querySelector("[data-sort-current]");
  if (!sortBox) return;

  var sorts = Array.from(sortBox.querySelectorAll("[data-sort]"));
  var activeChip = chips[0];
  // Every list with its entries in the featured order.
  var lists = Array.from(document.querySelectorAll("[data-work-group] ul")).map(function (list) {
    return { list: list, items: Array.from(list.children) };
  });

  function press(buttons, active) {
    buttons.forEach(function (button) {
      button.setAttribute("aria-pressed", button === active ? "true" : "false");
    });
  }

  function newestFirst(a, b) {
    return (b.dataset.date || "").localeCompare(a.dataset.date || "");
  }

  // Featured and Newest keep every entry. The rest show only what matches.
  function matches(item, sort) {
    if (sort === "featured" || sort === "newest") return true;
    if (sort === "first-author") return item.hasAttribute("data-first-author");
    return item.dataset.domain === sort;
  }

  function sortBy(button) {
    var key = activeChip.dataset.filterChip;
    var sort = button.dataset.sort;
    press(sorts, button);
    current.textContent = button.textContent.trim();
    heading.textContent = (key !== "all" && button.dataset.researchHeading) || activeChip.dataset.heading;

    lists.forEach(function (entry) {
      // Papers from the same month keep their featured order.
      var items = sort === "newest" ? entry.items.slice().sort(newestFirst) : entry.items;
      entry.list.append.apply(entry.list, items);
      items.forEach(function (item) {
        item.hidden = !matches(item, sort);
      });
    });
    groups.forEach(function (group) {
      group.hidden = (key !== "all" && group.dataset.workGroup !== key) || !group.querySelector("li:not([hidden])");
    });
  }

  function show(chip) {
    var key = chip.dataset.filterChip;
    var view = key === "all" ? "all" : "group";
    activeChip = chip;
    press(chips, chip);
    sorts.forEach(function (button) {
      button.hidden = !button.dataset.sortFor.split(" ").includes(key);
    });
    sortRow.hidden = sorts.every(function (button) {
      return button.hidden;
    });
    sortBox.open = false;
    document.querySelectorAll("[data-shown-in]").forEach(function (part) {
      part.hidden = part.dataset.shownIn !== view;
    });
    sortBy(sorts[0]);
  }

  chips.forEach(function (chip) {
    chip.addEventListener("click", function () {
      show(chip);
    });
  });
  sorts.forEach(function (button) {
    button.addEventListener("click", function () {
      sortBy(button);
      sortBox.open = false;
      sortBox.firstElementChild.focus();
    });
  });
  document.addEventListener("click", function (event) {
    if (!sortBox.contains(event.target)) sortBox.open = false;
  });
  sortBox.addEventListener("keydown", function (event) {
    if (event.key !== "Escape") return;
    sortBox.open = false;
    sortBox.firstElementChild.focus();
  });
})();
