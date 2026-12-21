(function () {
  var header = document.querySelector(".site-header");
  var toggle = document.getElementById("menu-toggle");
  var toggleText = toggle ? toggle.querySelector("[data-menu-toggle-text]") : null;
  var menu = document.getElementById("site-menu");

  function syncNavHeight() {
    if (header) {
      document.documentElement.style.setProperty("--nav-height", header.offsetHeight + "px");
    }
  }
  syncNavHeight();
  window.addEventListener("resize", syncNavHeight);
  window.addEventListener("load", syncNavHeight);

  // A non-modal open (the "open" attribute, not showModal) keeps the header,
  // including this same toggle button, interactive while the panel is shown,
  // so it can double as the close control instead of only a true modal.
  function openMenu() {
    syncNavHeight();
    menu.setAttribute("open", "");
    if (toggle) {
      toggle.setAttribute("aria-expanded", "true");
      if (toggleText) toggleText.textContent = "Close";
    }
    document.body.style.overflow = "hidden";
  }

  function closeMenu() {
    menu.removeAttribute("open");
    if (toggle) {
      toggle.setAttribute("aria-expanded", "false");
      if (toggleText) toggleText.textContent = "Menu";
    }
    document.body.style.overflow = "";
  }

  if (toggle && menu) {
    toggle.addEventListener("click", function () {
      if (menu.hasAttribute("open")) {
        closeMenu();
      } else {
        openMenu();
      }
    });
    menu.addEventListener("click", function (e) {
      if (e.target.tagName === "A") closeMenu();
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && menu.hasAttribute("open")) closeMenu();
    });
    document.addEventListener("click", function (e) {
      if (!menu.hasAttribute("open")) return;
      if (menu.contains(e.target) || toggle.contains(e.target)) return;
      closeMenu();
    });
  }

  var menuList = document.querySelector("[data-menu-list]");
  var preview = document.querySelector("[data-menu-preview]");
  if (menuList && preview) {
    var defaultPreview = menuList.getAttribute("data-default-preview") || "";
    var links = menuList.querySelectorAll("[data-menu-link]");
    links.forEach(function (link) {
      link.addEventListener("mouseenter", function () {
        preview.textContent = link.getAttribute("data-preview") || defaultPreview;
      });
      link.addEventListener("focus", function () {
        preview.textContent = link.getAttribute("data-preview") || defaultPreview;
      });
    });
    menuList.addEventListener("mouseleave", function () {
      preview.textContent = defaultPreview;
    });
    menuList.addEventListener("focusout", function (e) {
      if (!menuList.contains(e.relatedTarget)) {
        preview.textContent = defaultPreview;
      }
    });
  }
})();
