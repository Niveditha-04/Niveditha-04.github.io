// The PhonePe chart. Chooses one state in all three rows, and keeps the dots
// apart at every width. Their place across is a percentage and never changes.
import { ROWS, percent, spread } from "./payments-plot.js";

export function startPayments(root) {
  const plot = root.querySelector("[data-plot]"), select = root.querySelector("[data-select]"), values = [...root.querySelectorAll("[data-value]")];
  const dots = ROWS.map((row) => [...root.querySelectorAll(`[data-dots="${row}"] circle`)]);
  const change = dots.map((row) => row.map((dot) => +dot.dataset.change));
  const national = values.map((el) => el.textContent);
  let kept = -1, shown = -1;

  function show(i) {
    if (i === shown) return;
    shown = i;
    select.value = String(i);
    plot.classList.toggle("has-choice", i >= 0);
    dots.forEach((row) => row.forEach((dot, n) => dot.classList.toggle("is-chosen", n === i)));
    plot.querySelectorAll("[data-state]").forEach((note) => note.classList.toggle("is-chosen", i >= 0 && note.dataset.state === select.selectedOptions[0].text));
    values.forEach((el, r) => { el.textContent = i < 0 ? national[r] : percent(change[r][i]); });
  }
  const keep = (i) => { kept = i; show(i); };

  // The dot nearest the pointer, when one is near enough.
  function nearest(e) {
    let best = -1, far = e.pointerType === "touch" ? 26 : 16;
    dots.forEach((row) => row.forEach((dot, i) => {
      const b = dot.getBoundingClientRect(), d = Math.hypot(e.clientX - b.x - b.width / 2, e.clientY - b.y - b.height / 2);
      if (d < far) { far = d; best = i; }
    }));
    return best;
  }
  select.addEventListener("change", () => keep(+select.value));
  plot.addEventListener("pointermove", (e) => { if (e.pointerType === "mouse") { const i = nearest(e); show(i < 0 ? kept : i); } });
  plot.addEventListener("pointerleave", () => show(kept));
  plot.addEventListener("click", (e) => { const i = nearest(e); keep(i === kept ? -1 : i); });
  plot.addEventListener("keydown", (e) => {
    const by = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key], count = dots[0].length;
    if (by) keep(kept < 0 ? (by > 0 ? 0 : count - 1) : (kept + by + count) % count);
    else if (e.key === "Home") keep(0);
    else if (e.key === "End") keep(count - 1);
    else return;
    e.preventDefault();
  });
  root.addEventListener("keydown", (e) => { if (e.key === "Escape") keep(-1); });

  function settle() {
    const width = plot.clientWidth, size = width < 330 ? 7 : width < 560 ? 8 : 9;
    dots.forEach((row, r) => spread(change[r], width, size).forEach((y, i) => { row[i].setAttribute("cy", y); row[i].setAttribute("r", size / 2); }));
  }
  settle();
  keep(-1);
  new ResizeObserver(settle).observe(plot);
}
