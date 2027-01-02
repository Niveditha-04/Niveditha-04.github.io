// The four lifetime bars under the grid computing film, on one scale of 1,000
// rounds. A number appears only once its bar has stopped.
export function writeBars(root, { current, round, done, winner = false, mark = null }) {
  root.querySelectorAll("[data-bar]").forEach((row) => {
    const first = +row.dataset.first, over = done.includes(row.dataset.bar), now = row.dataset.bar === current, n = over ? first : now ? Math.min(round, first) : 0;
    row.classList.toggle("is-waiting", !over && !now);
    row.classList.toggle("is-now", now);
    row.classList.toggle("is-done", over);
    row.classList.toggle("is-winner", winner && row.dataset.bar === "energy");
    row.querySelector("i").style.width = `${n / 10}%`;
    row.querySelector("output").style.left = `${n > 900 ? 100 : n / 10}%`; // a long bar keeps its number outside the track
    row.querySelector("output").textContent = over ? first : "";
    const at = row.querySelector("[data-mark]");
    at.hidden = mark === null || !now;
    if (!at.hidden) at.style.left = `${mark / 10}%`;
  });
}

// How much battery the whole field has left, written when a run stops.
export function writeLeft(root, percent, shown = 1) {
  const line = root.querySelector("[data-left]");
  line.style.opacity = percent === null ? 0 : shown;
  if (percent === null) return;
  line.querySelector("strong").textContent = `${percent}%`;
  line.querySelector("i i").style.width = `${percent}%`;
}
