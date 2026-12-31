// The film on the video organizer page. Three timestamp ranges become three
// clips, and the clips become one ZIP. One drawing unit is one pixel, so the
// words keep their size at every width.
(() => {
  const STARTS = [0, 2.6, 5.6];
  const TOTAL = 8;
  const LENGTH = 30; // minutes in the illustrative recording
  const RANGES = [[3, 8], [12, 16], [21, 27]];
  const RENDER = [[3.5, 4.1], [4.1, 4.7], [4.7, 5.3]]; // one clip after another
  const ORANGE = "#e2652b", CRIMSON = "#600012", PEACH = "#fbe3d6", GREY = "#e6e6e8", MUTED = "#636363", INK = "#0a0a0a";

  const range = (n, f) => Array.from({ length: n }, (_, i) => f(i));
  const clamp = (v) => Math.min(1, Math.max(0, v));
  const lerp = (a, b, k) => a + (b - a) * k;
  const over = (t, from, to) => { const k = clamp((t - from) / (to - from)); return k * k * (3 - 2 * k); };
  const clock = (m) => `00:${String(m).padStart(2, "0")}:00`;

  document.querySelectorAll("[data-clip-film]").forEach((film) => {
    const find = (name) => film.querySelector(`[data-${name}]`);
    const stage = find("stage"), svg = find("drawing"), toggle = find("toggle"), position = find("position"), answer = find("answer");
    const ticks = [...film.querySelectorAll("[data-tick]")];
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let L, time = still ? TOTAL : 0, step = -1, playing = false, visible = false, started = false, frame = null, last = 0;

    // ---- The parts, listed from back to front ----
    const set = (e, values) => { for (const name in values) e.setAttribute(name, values[name]); return e; };
    const add = (parent, tag, values = {}, text = "") => {
      const e = set(document.createElementNS("http://www.w3.org/2000/svg", tag), values);
      e.textContent = text;
      parent.append(e);
      return e;
    };
    const rect = (parent, values) => add(parent, "rect", values);
    const tint = add(add(svg, "defs"), "linearGradient", { id: "clip-film-tint", x1: 0, y1: 1, x2: 1, y2: 0 });
    [[0, "#8a1a1c"], [0.55, "#d2521f"], [1, "#fb8a3c"]].forEach(([offset, color]) => add(tint, "stop", { offset, "stop-color": color }));

    const recording = add(svg, "text", { fill: INK, "font-weight": 600 }, "Recording");
    const bar = rect(svg, { fill: GREY, rx: 4, height: 44 });
    const frames = add(svg, "path", { stroke: "#fff", "stroke-width": 1 });
    const gaps = RANGES.map(() => rect(svg, { fill: PEACH, height: 44 }));
    const end = add(svg, "text", { fill: MUTED, "text-anchor": "end" }, clock(LENGTH));

    const csv = add(svg, "g");
    const csvName = add(csv, "text", { fill: INK, "font-weight": 600 }, "CSV");
    const sheet = rect(csv, { fill: "#fff", stroke: "#c9c9cc", rx: 4 });
    const marks = RANGES.map(() => rect(csv, { fill: PEACH }));
    const rules = add(csv, "path", { stroke: GREY });
    const cells = [["Started", "Ended"], ...RANGES.map((r) => r.map(clock))].map((row, i) => row.map((text) => add(csv, "text", { fill: i ? INK : MUTED }, text)));

    const lane = add(svg, "g");
    const floor = rect(lane, { fill: "#f7f7f8", rx: 6 });
    const laneName = add(lane, "text", { fill: MUTED }, "In the background");
    const tracks = RANGES.map((_, i) => ({
      name: add(lane, "text", { fill: INK }, `Clip ${i + 1}`),
      track: rect(lane, { fill: "#dcdcdf", height: 4, rx: 2 }),
      done: rect(lane, { fill: ORANGE, height: 4, rx: 2 }),
    }));

    const zip = add(svg, "g");
    const back = rect(zip, { fill: CRIMSON, rx: 8 });
    const teeth = add(zip, "path", { stroke: "#93505c", "stroke-width": 6, "stroke-dasharray": "2 3" });
    const closed = add(zip, "path", { stroke: "#fb8a3c", "stroke-width": 6, "stroke-dasharray": "2 3" });
    const slider = rect(zip, { fill: "#fb8a3c", width: 9, height: 14, rx: 2.5 });
    const zipName = add(zip, "text", { fill: "#fff", "font-weight": 600 }, "ZIP");
    const clips = RANGES.map(() => {
      const g = add(svg, "g");
      return {
        g,
        body: rect(g, { fill: "url(#clip-film-tint)", stroke: "#fff" }),
        waiting: rect(g, { fill: "#fff", "fill-opacity": 0.68 }),
        play: add(g, "path", { fill: "#fff" }),
        logo: add(g, "path", { fill: "#fff", "fill-rule": "evenodd" }),
      };
    });

    // ---- Where the parts stand. On phones the CSV sits above the recording. ----
    function layout() {
      const W = stage.clientWidth, H = svg.clientHeight, narrow = W < 480;
      const row = narrow ? 28 : 37, barY = narrow ? 178 : 26;
      const table = { x: 0, y: narrow ? 24 : 115, w: narrow ? W : W < 600 ? 164 : 190, h: row * 4 };
      const area = { x: narrow ? 0 : table.w + (W < 600 ? 20 : 36), y: narrow ? 242 : 94, h: narrow ? 148 : 169 };
      area.w = W - area.x;
      const pad = narrow ? 10 : 16, gap = narrow ? 10 : 14, w = (area.w - pad * 2 - gap * 2) / 3, h = (w * 9) / 16;
      const top = area.y + 34 + (area.h - 34 - 40 - h) / 2;
      const box = { w: 184, h: 124 };
      box.x = area.x + (area.w - box.w) / 2;
      box.y = area.y + area.h - box.h - 1;
      L = {
        W, box,
        lift: top - area.y - 2,
        spans: RANGES.map(([a, b]) => ({ x: (a / LENGTH) * W, y: barY, w: ((b - a) / LENGTH) * W, h: 44 })),
        cards: range(3, (i) => ({ x: area.x + pad + i * (w + gap), y: top, w, h })),
        packed: range(3, (i) => ({ x: box.x + 70 - i * 28, y: box.y + 62 - i * 18, w: 100, h: 52 })),
      };
      set(svg, { viewBox: `0 0 ${W} ${H}` });
      set(bar, { y: barY, width: W });
      set(recording, { y: barY - 12 });
      set(end, { x: W, y: barY - 12 });
      const count = Math.round(W / 22);
      set(frames, { d: range(count - 1, (i) => `M${(((i + 1) * W) / count).toFixed(1)} ${barY}v44`).join("") });
      gaps.forEach((e, i) => set(e, { x: L.spans[i].x, y: barY, width: L.spans[i].w }));
      set(csvName, { x: 0, y: table.y - 11 });
      set(sheet, { x: table.x + 0.5, y: table.y + 0.5, width: table.w - 1, height: table.h - 1 });
      set(rules, { d: range(3, (i) => `M${table.x + 1} ${table.y + row * (i + 1) + 0.5}h${table.w - 2}`).join("") });
      marks.forEach((e, i) => set(e, { x: table.x + 1, y: table.y + row * (i + 1) + 1, height: row - (i === 2 ? 2 : 1) }));
      L.markW = table.w - 2;
      cells.forEach((pair, i) => pair.forEach((e, n) => set(e, { x: table.x + 14 + (n * (table.w - 8)) / 2, y: table.y + row * i + row / 2 + 5 })));
      set(floor, { x: area.x, y: area.y, width: area.w, height: area.h });
      set(laneName, { x: area.x + pad, y: area.y + 22 });
      tracks.forEach(({ name, track, done }, i) => {
        const c = L.cards[i];
        set(track, { x: c.x, y: c.y + h + 9, width: w });
        set(done, { x: c.x, y: c.y + h + 9 });
        set(name, { x: c.x, y: c.y + h + 31 });
      });
      set(back, { x: box.x, y: box.y, width: box.w, height: box.h });
      set(teeth, { d: `M${box.x + 10} ${box.y + 12}h${box.w - 20}` });
      set(slider, { y: box.y + 5 });
      set(zipName, { x: box.x + 14, y: box.y + box.h - 12 });
    }

    // ---- One moment of the film ----
    function draw() {
      const t = time;
      const away = over(t, 5.6, 5.95), packing = over(t, 5.95, 6.3);
      set(lane, { opacity: over(t, 3, 3.5) * (1 - away) });
      set(zip, { opacity: packing });
      const shut = (L.box.w - 20) * over(t, 7.25, 7.8);
      set(closed, { d: `M${L.box.x + 10} ${L.box.y + 12}h${shut}` });
      set(slider, { x: L.box.x + 6 + shut });
      clips.forEach(({ g, body, waiting, play, logo }, i) => {
        const read = over(t, 0.4 + i * 0.6, 0.9 + i * 0.6);
        const cut = clamp((t - 2.7 - i * 0.1) / 0.8), pack = clamp((t - 6.2 - i * 0.15) / 0.75);
        const done = clamp((t - RENDER[i][0]) / (RENDER[i][1] - RENDER[i][0]));
        const [from, to, k] = pack ? [L.cards[i], L.packed[i], pack] : [L.spans[i], L.cards[i], cut];
        // Sideways first and then down, clear of the CSV and into the open ZIP.
        const across = over(k, 0, 0.7), down = over(k, pack ? 0.4 : 0.2, 1);
        const [x, w, h] = ["x", "w", "h"].map((n) => lerp(from[n], to[n], across));
        const rise = L.lift * over(t, 5.6, 6.05) * (pack ? 1 - down : 1); // makes room for the ZIP
        const y = lerp(from.y, to.y, down) - rise;
        const settled = over(cut, 0.1, 1);
        set(g, { transform: `translate(${x.toFixed(2)} ${y.toFixed(2)})`, opacity: read ? 1 : 0 });
        set(body, { width: w * read, height: h, rx: 4 * settled });
        set(waiting, { x: w * done, width: w * (1 - done), height: h, rx: 4 * settled, opacity: settled });
        const s = Math.min(12, h * 0.2);
        set(play, { d: `M${w / 2 - s * 0.7} ${h / 2 - s}l${s * 1.7} ${s}l${-s * 1.7} ${s}z`, opacity: settled * (i < 2 ? 1 - pack : 1) });
        // The watermark, a round logo and a short name, in the corner of a finished clip.
        const lx = w - 31, ly = h - 14;
        set(logo, { d: `M${lx} ${ly + 5}a5 5 0 1 0 10 0a5 5 0 1 0 -10 0zM${lx + 3.6} ${ly + 2.4}l4 2.6l-4 2.6zM${lx + 13} ${ly + 1.5}h13v3h-13zM${lx + 13} ${ly + 6}h8v2.5h-8z`, opacity: 0.75 * over(t, RENDER[i][1], RENDER[i][1] + 0.25) });
        set(marks[i], { width: L.markW * read });
        set(gaps[i], { opacity: read });
        set(tracks[i].done, { width: L.cards[i].w * done });
      });
      showStep();
      answer.classList.toggle("is-revealed", ended());
    }

    const ended = () => time >= TOTAL;
    const stepAt = (t) => STARTS.filter((from) => t >= from).length - 1;
    function showStep() {
      const now = stepAt(time);
      if (now === step) return;
      step = now;
      find("name").textContent = ticks[now].dataset.name;
      find("text").textContent = ticks[now].dataset.text;
      position.textContent = `${now + 1} / ${ticks.length}`;
      ticks.forEach((tick, i) => {
        tick.classList.toggle("is-past", i <= now);
        if (i === now) tick.setAttribute("aria-current", "step");
        else tick.removeAttribute("aria-current");
      });
    }

    // ---- Clock. It runs only while the film plays in view. ----
    function run(now) {
      frame = null;
      if (!playing || !visible) return;
      time = Math.min(TOTAL, time + Math.min(0.1, Math.max(0, now - last) / 1000));
      last = now;
      if (ended()) setPlaying(false);
      else frame = requestAnimationFrame(run);
      draw();
    }
    function wake() {
      if (frame !== null || !playing || !visible) return;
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
    // A chosen step shows its last frame, and Play goes on from there.
    function goTo(i) {
      started = true;
      time = i + 1 < STARTS.length ? STARTS[i + 1] - 0.001 : TOTAL;
      setPlaying(false);
      draw();
    }
    ticks.forEach((e, i) => e.addEventListener("click", () => goTo(i)));
    toggle.addEventListener("click", () => {
      started = true;
      if (still) return goTo(ended() ? 0 : stepAt(time) + 1);
      if (!playing && ended()) time = 0;
      setPlaying(!playing);
      draw();
    });

    layout();
    setPlaying(false);
    draw();
    new ResizeObserver(() => { if (stage.clientWidth !== L.W) { layout(); draw(); } }).observe(stage);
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
