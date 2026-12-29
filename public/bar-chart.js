(function () {
  // The bars grow from zero and their numbers count up, once, when the chart
  // comes into view. Without motion, or without this file, it is simply there.
  const GROW = 1100;
  const STEP = 180;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  document.querySelectorAll("[data-bar-chart]").forEach((chart) => {
    const rows = Array.from(chart.querySelectorAll("dd"), (row) => {
      const [track, value] = row.querySelectorAll("svg");
      const number = value.querySelector("text");
      return { bar: track.querySelector("rect"), value, number, share: parseFloat(value.getAttribute("width")), count: Number(number.textContent) };
    });

    function draw(time) {
      rows.forEach(({ bar, value, number, share, count }, i) => {
        const p = Math.min(1, Math.max(0, (time - i * STEP) / GROW));
        const eased = 1 - Math.pow(1 - p, 3);
        bar.setAttribute("width", share * eased + "%");
        value.setAttribute("width", share * eased + "%");
        value.setAttribute("opacity", Math.min(1, p * 5));
        number.textContent = Math.round(count * eased);
      });
    }

    draw(0);
    const watch = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      watch.disconnect();
      const start = performance.now();
      const tick = (now) => {
        draw(now - start);
        if (now - start < GROW + STEP * rows.length) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    }, { threshold: 0.6 });
    watch.observe(chart.querySelector("dl"));
  });
})();
