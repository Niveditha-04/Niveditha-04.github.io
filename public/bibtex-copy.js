(function () {
  document.addEventListener("click", function (e) {
    var btn = e.target.closest("[data-copy-bibtex]");
    if (!btn) return;
    var text = btn.getAttribute("data-copy-bibtex");
    if (!text) return;

    var card = btn.closest("article") || document;
    var status = card.querySelector("[data-bibtex-status]");
    var error = card.querySelector("[data-bibtex-error]");
    var fallback = card.querySelector("[data-bibtex-fallback]");
    var originalLabel = btn.textContent;

    function announce(message) {
      if (status) status.textContent = message;
    }

    navigator.clipboard
      .writeText(text)
      .then(function () {
        if (error) error.hidden = true;
        if (fallback) fallback.hidden = true;
        btn.textContent = "Copied";
        announce("Copied");
        setTimeout(function () {
          btn.textContent = originalLabel;
        }, 1500);
      })
      .catch(function () {
        if (error) error.hidden = false;
        if (fallback) fallback.hidden = false;
        announce("Copy failed. Select the text below");
      });
  });
})();
