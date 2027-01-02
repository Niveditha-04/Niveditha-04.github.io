// The data combining chart. The line draws itself once, and a point that is
// pointed at, tapped or reached with the arrow keys shows its values.
document.querySelectorAll("[data-merging-chart]").forEach((root) => {
  const plot = root.querySelector("[data-plot]"), points = [...root.querySelectorAll("[data-point]")], box = root.querySelector("[data-reading]"), guide = root.querySelector("[data-guide]");
  const cells = [...box.querySelectorAll("dd")], spoken = root.querySelector("[data-spoken]"), last = points.length - 1;
  let kept = -1, shown = -1;

  function show(i) {
    if (i === shown) return;
    shown = i;
    points.forEach((p, n) => p.classList.toggle("is-chosen", n === i));
    guide.classList.toggle("is-on", i >= 0);
    box.hidden = i < 0;
    if (i < 0) return;
    const values = points[i].dataset.values.split("|"), at = (i / last) * plot.clientWidth;
    cells.forEach((cell, n) => { cell.textContent = values[n]; });
    guide.setAttribute("x1", `${(i / last) * 100}%`);
    guide.setAttribute("x2", `${(i / last) * 100}%`);
    const room = plot.clientWidth - box.offsetWidth;
    box.style.left = `${Math.max(0, Math.min(room, at + 14 <= room ? at + 14 : at - box.offsetWidth - 14))}px`;
  }
  const keep = (i) => {
    kept = i;
    show(i);
    const [share, mean, low, high] = i < 0 ? [] : points[i].dataset.values.split("|");
    spoken.textContent = i < 0 ? "" : `${share} forwarded. Mean ${mean}, lowest ${low}, highest ${high}.`;
  };
  const nearest = (e) => { const b = plot.getBoundingClientRect(); return Math.max(0, Math.min(last, Math.round(((e.clientX - b.x) / b.width) * last))); };
  plot.addEventListener("pointermove", (e) => { if (e.pointerType === "mouse") show(nearest(e)); });
  plot.addEventListener("pointerleave", () => show(kept));
  plot.addEventListener("click", (e) => { const i = nearest(e); keep(i === kept ? -1 : i); });
  plot.addEventListener("blur", () => keep(-1));
  plot.addEventListener("keydown", (e) => {
    const by = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key];
    if (by) keep(kept < 0 ? (by > 0 ? 0 : last) : Math.max(0, Math.min(last, kept + by)));
    else if (e.key === "Home") keep(0);
    else if (e.key === "End") keep(last);
    else if (e.key === "Escape") keep(-1);
    else return;
    e.preventDefault();
  });

  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  root.classList.add("is-waiting");
  const seen = new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting) return;
    seen.disconnect();
    root.classList.add("is-drawing");
    root.classList.remove("is-waiting");
  }, { threshold: 0.4 });
  seen.observe(plot);
});
