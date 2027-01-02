// The live readout under the model. It holds every value as text, and its two
// buttons choose which circuit is tested.
import { INPUTS, LAST, OUTPUTS, changedPatterns, toBits } from "./bist-circuit.js";

export function startBoard(root) {
  const find = (name) => root.querySelector(`[data-${name}]`);
  const all = (name) => [...root.querySelectorAll(`[data-${name}] b`)];
  const count = find("count"), marks = [...find("patterns").children], inputs = all("inputs"), outputs = all("outputs"), signature = all("signature"), stored = all("stored");
  const verdict = find("verdict"), title = find("signature-name"), spoken = find("spoken"), choices = [...root.querySelectorAll("[data-circuit]")];
  let pick = null, running = false, said = "";
  const set = (el, text, wrong = false) => { if (el.textContent !== text) el.textContent = text; el.classList.toggle("is-wrong", wrong); };

  choices.forEach((button) => button.addEventListener("click", () => pick?.(button.dataset.circuit === "faulty")));

  return {
    choose(act) { pick = act; },
    playing(on) { running = on; },
    write(now, [healthy, faulty]) {
      const rows = now.faulty ? faulty : healthy, changed = now.faulty ? changedPatterns(healthy, faulty) : [];
      const shown = now.done ? rows[now.done - 1] : null, folded = toBits(shown?.signature ?? 0), keep = toBits(healthy.at(-1).signature), over = now.done === LAST;
      choices.forEach((button) => button.setAttribute("aria-pressed", (button.dataset.circuit === "faulty") === now.faulty));
      set(count, now.done ? `${now.done} of ${LAST} patterns` : "Ready to start");
      marks.forEach((mark, i) => { mark.className = i >= now.done ? "" : changed.includes(i + 1) ? "is-changed" : "is-done"; });
      INPUTS.forEach((_, i) => set(inputs[i], shown ? `${shown.bits[i]}` : "–"));
      OUTPUTS.forEach((net, i) => set(outputs[i], shown ? `${shown.value[net]}` : "–", !!shown && changed.includes(now.done) && shown.value[net] !== healthy[now.done - 1].value[net]));
      set(title, over ? "Final signature" : "Signature so far");
      folded.forEach((bit, i) => { set(signature[i], `${bit}`, over && now.compared > i && bit !== keep[i]); set(stored[i], `${keep[i]}`); });
      const failed = folded.some((bit, i) => bit !== keep[i]);
      set(verdict, now.verdict ? (failed ? "Fail" : "Pass") : over ? "Comparing" : "Waiting", now.verdict && failed);
      const line = now.verdict && !running ? `${now.faulty ? "Wire 10 stuck at 1" : "Healthy circuit"}. All 31 patterns tested. ${changed.length ? `The output changed on patterns ${changed.join(", ")}. ` : ""}Signature ${folded.join(" ")}, stored ${keep.join(" ")}. ${failed ? "Fail" : "Pass"}.` : "";
      if (line !== said) { said = line; spoken.textContent = line; }
    },
  };
}
