// The words around a film. show writes one step into the caption, the counter,
// the step buttons and the description that screen readers announce.
export function filmSteps(root) {
  const find = (name) => root.querySelector(`[data-${name}]`);
  const [name, text, position, toggle, answer, words] = ["name", "text", "position", "toggle", "answer", "words"].map(find);
  const ticks = [...root.querySelectorAll("[data-tick]")];
  const about = [...words.children].map((p) => p.textContent);
  const line = find("say"); // only in some films
  let step = -1;

  return {
    ticks,
    show(now) {
      if (now === step) return;
      step = now;
      name.textContent = ticks[now].dataset.name;
      text.textContent = ticks[now].dataset.text;
      position.textContent = `${now + 1} / ${ticks.length}`;
      words.textContent = about[now];
      ticks.forEach((tick, i) => {
        tick.classList.toggle("is-past", i <= now);
        if (i === now) tick.setAttribute("aria-current", "step");
        else tick.removeAttribute("aria-current");
      });
    },
    // One plain sentence at a time above the drawing. lines holds [from, sentence] in order.
    say(lines, t) {
      const i = lines.findLastIndex(([from]) => t >= from), [from, words] = lines[i] ?? [0, ""], next = lines[i + 1]?.[0] ?? Infinity;
      if (line.textContent !== words) line.textContent = words;
      line.style.opacity = Math.min(1, (t - from) / 0.25, (next - t) / 0.2);
    },
    reveal(on) { answer.classList.toggle("is-revealed", on); },
    button(state) {
      toggle.dataset.state = state;
      toggle.setAttribute("aria-label", { pause: "Pause", play: "Play", again: "Replay" }[state]);
    },
  };
}
