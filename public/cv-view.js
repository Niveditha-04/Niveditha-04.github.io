(function () {
  var VALID_ROLES = ["research", "ml-engineering", "data-science"];
  var VALID_MODES = ["resume", "cv"];

  function readState() {
    var params = new URLSearchParams(window.location.search);
    var role = params.get("r");
    var mode = params.get("d");
    if (VALID_ROLES.indexOf(role) === -1) role = "research";
    if (VALID_MODES.indexOf(mode) === -1) mode = "resume";
    return { role: role, mode: mode };
  }

  function applyState(state) {
    document.querySelectorAll(".role-panel").forEach(function (panel) {
      panel.hidden = panel.getAttribute("data-role") !== state.role;
    });
    document.querySelectorAll('[data-mode="cv-only"]').forEach(function (el) {
      el.hidden = state.mode !== "cv";
    });
    document.querySelectorAll('[data-mode="resume-only"]').forEach(function (el) {
      el.hidden = state.mode !== "resume";
    });
    document.querySelectorAll("[data-role-tab]").forEach(function (btn) {
      btn.setAttribute("aria-pressed", btn.getAttribute("data-role-tab") === state.role ? "true" : "false");
    });
    document.querySelectorAll("[data-mode-tab]").forEach(function (btn) {
      btn.setAttribute("aria-pressed", btn.getAttribute("data-mode-tab") === state.mode ? "true" : "false");
    });
  }

  function writeUrl(state) {
    var params = new URLSearchParams(window.location.search);
    params.set("r", state.role);
    params.set("d", state.mode);
    var newUrl = window.location.pathname + "?" + params.toString();
    window.history.replaceState(null, "", newUrl);
  }

  var state = readState();
  applyState(state);
  writeUrl(state);

  document.querySelectorAll("[data-role-tab]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      state = { role: btn.getAttribute("data-role-tab"), mode: state.mode };
      applyState(state);
      writeUrl(state);
    });
  });

  document.querySelectorAll("[data-mode-tab]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      state = { role: state.role, mode: btn.getAttribute("data-mode-tab") };
      applyState(state);
      writeUrl(state);
    });
  });
})();
