// The film on the robotic arm design page. It fades from one registered drawing
// to the next and ends where it began, on the perspective view.
(() => {
  const STARTS = [0, 1.1, 2.5, 3.9, 5.3, 6.7, 7.8, 8.9]; // seven views, then the first one again
  const TOTAL = 9.9;
  const FADE = 0.4;

  const over = (t, from, to) => { const k = Math.min(1, Math.max(0, (t - from) / (to - from))); return k * k * (3 - 2 * k); };

  document.querySelectorAll("[data-views-film]").forEach((film) => {
    const find = (name) => film.querySelector(`[data-${name}]`);
    const stage = find("stage"), toggle = find("toggle"), position = find("position"), answer = find("answer");
    const views = [...film.querySelectorAll("[data-view]")], ticks = [...film.querySelectorAll("[data-tick]")];
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let time = still ? TOTAL : 0, shown = -1, playing = false, visible = false, ready = false, started = false, frame = null, last = 0;

    const ended = () => time >= TOTAL;
    const beatAt = (t) => STARTS.filter((from) => t >= from).length - 1;

    // ---- One moment of the film. One view clears before the next arrives, so two arms never mix. ----
    function draw() {
      const beat = beatAt(time), k = beat ? (time - STARTS[beat]) / FADE : 1;
      views.forEach((view, i) => {
        view.style.opacity = i === beat % views.length ? over(k, 0.4, 1) : i === beat - 1 ? 1 - over(k, 0, 0.5) : 0;
      });
      // A name leaves with its drawing, and the next waits until its own is fully there.
      find("name").style.opacity = k < 1 ? 1 - over(k, 0, 0.5) : 1;
      showBeat(beatAt(Math.max(0, time - FADE)));
      answer.classList.toggle("is-revealed", ended());
    }

    function showBeat(beat) {
      if (beat === shown) return;
      shown = beat;
      find("name").textContent = ticks[beat % ticks.length].dataset.name;
      position.textContent = `${Math.min(beat + 1, ticks.length)} / ${ticks.length}`;
      ticks.forEach((tick, i) => {
        tick.classList.toggle("is-past", i <= beat);
        if (i === beat) tick.setAttribute("aria-current", "step");
        else tick.removeAttribute("aria-current");
      });
    }

    // ---- Clock. It runs only while the film plays in view,
    // and only once every drawing has arrived. ----
    function run(now) {
      frame = null;
      if (!playing || !visible || !ready) return;
      time = Math.min(TOTAL, time + Math.min(0.1, Math.max(0, now - last) / 1000));
      last = now;
      if (ended()) setPlaying(false);
      else frame = requestAnimationFrame(run);
      draw();
    }
    function wake() {
      if (frame !== null || !playing || !visible || !ready) return;
      last = performance.now();
      frame = requestAnimationFrame(run);
    }
    function setPlaying(on) {
      playing = on;
      const state = on ? "pause" : ended() ? "again" : "play";
      toggle.dataset.state = state;
      toggle.setAttribute("aria-label", { pause: "Pause", play: "Play", again: "Replay" }[state]);
      wake();
    }
    // A chosen view stands still, and Play goes on from there.
    function goTo(beat) {
      started = true;
      time = beat + 1 < STARTS.length ? STARTS[beat + 1] - 0.001 : TOTAL;
      setPlaying(false);
      draw();
    }
    ticks.forEach((tick, i) => tick.addEventListener("click", () => goTo(i)));
    toggle.addEventListener("click", () => {
      started = true;
      if (still) return goTo(ended() ? 0 : beatAt(time) + 1);
      if (!playing && ended()) time = 0;
      setPlaying(!playing);
      draw();
    });

    setPlaying(false);
    draw();
    Promise.allSettled(views.map((view) => view.decode())).then(() => {
      ready = true;
      wake();
    });
    // Plays once by itself when most of it is in view, and rests when out of view.
    new IntersectionObserver((entries) => {
      const seen = entries[entries.length - 1].intersectionRatio;
      visible = seen >= 0.2;
      if (seen >= 0.6 && !started && !still) {
        started = true;
        setPlaying(true);
      }
      wake();
    }, { threshold: [0, 0.2, 0.6] }).observe(stage);
  });
})();
