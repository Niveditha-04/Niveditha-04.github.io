(function () {
  // The comparison rows fade and rise into place, one at a time, the first
  // time the figure scrolls into view. Without motion, or without this
  // file, every row is simply there already.
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  document.querySelectorAll("[data-caption-comparison]").forEach((figure) => {
    const rows = figure.querySelector("[data-comparison-rows]");
    if (!rows) return;
    rows.classList.add("is-priming");

    const watch = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        watch.disconnect();
        requestAnimationFrame(() => {
          rows.classList.remove("is-priming");
          rows.classList.add("is-revealed");
        });
      },
      { threshold: 0.4 }
    );
    watch.observe(figure);
  });
})();
