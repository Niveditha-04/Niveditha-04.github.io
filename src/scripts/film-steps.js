// The words around a film. show writes one step into the caption, the counter,
// the step buttons and the description that screen readers announce.
export function filmSteps(root) {
  const find = (name) => root.querySelector(`[data-${name}]`);
  const [name, text, position, toggle, answer, words] = ["name", "text", "position", "toggle", "answer", "words"].map(find);
  const ticks = [...root.querySelectorAll("[data-tick]")];
  const about = [...words.children].map((p) => p.textContent);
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
    reveal(on) { answer.classList.toggle("is-revealed", on); },
    button(state) {
      toggle.dataset.state = state;
      toggle.setAttribute("aria-label", { pause: "Pause", play: "Play", again: "Replay" }[state]);
    },
  };
}
