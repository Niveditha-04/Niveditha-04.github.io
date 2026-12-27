(function () {
  // Three models on one test sample. Every small square is one record, and the
  // three plates share one size and one angle at all times, so a turn never
  // changes how they compare. The drawing is a function of time and view.

  const STARTS = [0, 7, 15.5, 24];
  const TOTAL = 29;
  const COLUMNS = 25; // of each group on a plate
  const ROWS = 39;
  const GAP = 2; // between the two groups, in squares
  const WIDE = COLUMNS * 2 + GAP;
  const SLAB = 1.5;
  const TALL = 5; // how high an error rises

  const PALE = { tn: [230, 234, 238], tp: [211, 225, 237] };
  const FULL = { tn: [188, 196, 205], tp: [91, 141, 184] };
  const ERROR = [179, 38, 58];

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, p) => a + (b - a) * p;
  const ease = (p) => p * p * (3 - 2 * p);
  const seg = (t, from, to) => ease(clamp((t - from) / (to - from), 0, 1));
  const css = (c, light = 1) => "rgb(" + c.map((v) => Math.round(Math.min(255, v * light))).join() + ")";
  const blend = (a, b, p) => css(a.map((v, i) => lerp(v, b[i], p)));

  // The film's own camera, as time, turn and tilt.
  const CAMERA = [[0, -0.42, 0.7], [3.4, 0, 1], [15.5, 0, 1], [18.5, -0.3, 0.74], [24, -0.3, 0.74], [26, 0, 0.95]];
  function filmed(t) {
    const i = CAMERA.findIndex((c, n) => n === CAMERA.length - 1 || t < CAMERA[n + 1][0]);
    const [a, b] = [CAMERA[i], CAMERA[Math.min(i + 1, CAMERA.length - 1)]];
    const p = a === b ? 0 : seg(t, a[0], b[0]);
    return { yaw: lerp(a[1], b[1], p), tilt: lerp(a[2], b[2], p) };
  }

  // The place of each record, by group. Errors take the front of their group.
  function places(count, left) {
    return Array.from({ length: count }, (_, i) => ({ x: left + (i % COLUMNS) - WIDE / 2, y: ROWS / 2 - 1 - Math.floor(i / COLUMNS) }));
  }

  document.querySelectorAll("[data-paper-film]").forEach((film) => {
    const find = (name) => film.querySelector("[data-" + name + "]");
    const stage = find("stage");
    const canvas = find("canvas");
    const context = canvas.getContext("2d");
    const [toggle, cube, reset, key, position] = ["toggle", "cube", "reset", "key", "position"].map(find);
    const ticks = Array.from(film.querySelectorAll("[data-tick]"));
    const endings = Array.from(film.querySelectorAll("[data-ending]"));
    const labels = Object.fromEntries(Array.from(film.querySelectorAll("[data-label]")).map((e) => [e.dataset.label, { e, w: 0, h: 0 }]));
    const errors = [0, 1, 2].map((i) => ["fp", "fn"].map((k) => Number(labels["error-" + i].e.dataset[k])));
    const groups = [{ kind: "tn", at: places(975, 0) }, { kind: "tp", at: places(970, COLUMNS + GAP) }];
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const HOME = { yaw: 0, tilt: 0, zoom: 1, panX: 0, panY: 0 };
    let view = { ...HOME };
    let glide = null;
    let width = 1;
    let height = 1;
    let density = 1;
    let L = null;
    let time = 0;
    let stopAt = TOTAL;
    let playing = false;
    let live = false;
    let visible = false;
    let started = false;
    let step = -1;
    let frame = null;
    let last = 0;
    const pointers = new Map();

    // ---- Layout. A wide stage has the plates in a row above the columns of the
    // table, and a narrow one has them in a column with their names beside them. ----
    function layout() {
      width = stage.clientWidth;
      density = Math.min(window.devicePixelRatio || 1, 3);
      stage.classList.add("is-sized");
      Object.values(labels).forEach((l) => { l.w = l.e.offsetWidth; l.h = l.e.offsetHeight; });
      const row = width >= 680;
      stage.classList.toggle("is-row", row);
      const depth = ROWS + SLAB + 1; // a plate seen from above, front to back
      const room = Math.max(260, window.innerHeight - 170);
      const sample = labels.sample.h + 14;
      const big = Math.min(width * 0.96, 600, ((room - sample) * WIDE) / depth) / WIDE;
      const high = [big * (depth + 3) + sample + 12];
      // Room for the two corner buttons, where the last label would reach them.
      const widest = Math.max(...[0, 1, 2].map((i) => labels["error-" + i].w));
      const strip = row && width * 0.13 - widest / 2 > 94 ? 0 : 40;
      if (!row) high[0] += strip;
      let k;
      let plates;
      if (row) {
        k = (width * 0.26 * 0.9) / WIDE;
        const [above, below] = [labels["name-0"].h + 10, labels["error-0"].h + 14];
        const tall = Math.max(above + k * (depth + 5) + below, key.offsetHeight + 8);
        high.push(tall + strip);
        plates = [0, 1, 2].map((i) => ({ x: width * (0.35 + 0.26 * i), y: above + (tall - above - below) / 2 }));
      } else {
        const words = Math.max(...[0, 1, 2].flatMap((i) => [labels["name-" + i].w, labels["error-" + i].w]));
        k = Math.min(width - words - 26, 330) / WIDE;
        const each = Math.max(k * (depth + 4), labels["name-0"].h + labels["error-0"].h + 16);
        const above = key.offsetHeight + 12;
        high.push(above + each * 3 + strip);
        plates = [0, 1, 2].map((i) => ({ x: (k * WIDE) / 2 + 4, y: above + each * (i + 0.5) }));
      }
      L = { row, big, k, high, plates, space: [row ? width * 0.26 - 8 : k * WIDE + 8, k * (depth + 4)], first: { x: width / 2, y: (high[0] - sample - (row ? 0 : strip)) / 2 }, aside: (k * WIDE) / 2 + 18 };
      height = 0;
    }

    function draw() {
      const part = seg(time, STARTS[1], STARTS[1] + 1.8); // the sample becomes three plates
      const tall = Math.round(lerp(L.high[0], L.high[1], part));
      if (tall !== height) {
        height = tall;
        stage.style.height = height + "px";
        canvas.style.width = width + "px";
        canvas.style.height = height + "px";
        canvas.width = Math.round(width * density);
        canvas.height = Math.round(height * density);
      }
      const base = filmed(time);
      const yaw = base.yaw + view.yaw;
      const tilt = clamp(base.tilt + view.tilt, 0.3, 1.5);
      const [c, s, st, ct] = [Math.cos(yaw), Math.sin(yaw), Math.sin(tilt), Math.cos(tilt)];
      const across = WIDE * Math.abs(c) + ROWS * Math.abs(s);
      const deep = (WIDE * Math.abs(s) + ROWS * Math.abs(c)) * st;
      const space = [lerp(width, L.space[0], part), lerp(L.big * (ROWS + 5), L.space[1], part)];
      // One size for all three plates, small enough to clear each other at any turn.
      // Turned round, the errors stand at the far edge and need room above it.
      const rise = TALL * seg(time, STARTS[2] + 0.8, STARTS[2] + 2.6);
      const over = rise * ct * clamp(1 - c, 0, 1);
      const k = Math.min(lerp(L.big, L.k, part), space[0] / across, space[1] / (deep + SLAB * ct + over * 2)) * view.zoom;
      const middle = [width / 2, height / 2];
      const centre = (p) => [(p.x - middle[0]) * view.zoom + middle[0] + view.panX, (p.y - middle[1]) * view.zoom + middle[1] + view.panY];
      const centres = L.plates.map((p) => centre({ x: lerp(L.first.x, p.x, part), y: lerp(L.first.y, p.y, part) }));

      const answered = (time - STARTS[1] - 2.4) / 3.4; // how far the answers have come across
      const quiet = seg(time, STARTS[2], STARTS[2] + 1.2);

      context.setTransform(density, 0, 0, density, 0, 0);
      context.fillStyle = "#fff";
      context.fillRect(0, 0, width, height);
      (part ? [0, 1, 2] : [0]).forEach((m) => plate(centres[m], m));

      function plate([cx, cy], m) {
        const at = (x, y, z) => [cx + k * (x * c - y * s), cy + k * ((x * s + y * c) * st - z * ct)];
        const shape = (points, fill) => {
          context.beginPath();
          points.forEach((p) => context.lineTo(p[0], p[1]));
          context.closePath();
          context.fillStyle = fill;
          context.fill();
        };
        // Upright faces of a block that look towards the viewer, then its top.
        const block = (x0, y0, x1, y1, z0, z1, side, top) => {
          [[x0, y1, x1, y1, c, 1], [x1, y0, x0, y0, -c, 1], [x1, y1, x1, y0, s, 0.86], [x0, y0, x0, y1, -s, 0.86]].forEach(([ax, ay, bx, by, facing, light]) => {
            if (facing > 0.001) shape([at(ax, ay, z0), at(bx, by, z0), at(bx, by, z1), at(ax, ay, z1)], css(side, light));
          });
          shape([at(x0, y0, z1), at(x1, y0, z1), at(x1, y1, z1), at(x0, y1, z1)], css(top));
        };
        const [w, d] = [WIDE / 2 + 0.6, ROWS / 2 + 0.6];
        const shown = seg(time, 0, 0.7);
        context.globalAlpha = shown;
        block(-w, -d, w, d, -SLAB, 0, [222, 227, 232], [249, 250, 251]);

        // The squares lie flat, so one change of axes draws them all.
        context.setTransform(density * k * c, density * k * st * s, -density * k * s, density * k * st * c, density * cx, density * cy);
        const raised = [];
        groups.forEach(({ kind, at: spots }, g) => {
          for (let column = 0; column < COLUMNS; column++) {
            const order = (column + g * COLUMNS) / (COLUMNS * 2);
            const enter = seg(time, 0.4 + order * 1.8, 1 + order * 1.8);
            if (!enter) continue;
            const known = part ? seg(answered, order, order + 0.08) : 0;
            const strength = part < 1 && !known ? 1 - part : known * (1 - quiet);
            context.fillStyle = blend(PALE[kind], FULL[kind], strength);
            const size = 0.8 * enter;
            context.beginPath();
            for (let i = column; i < spots.length; i += COLUMNS) {
              const { x, y } = spots[i];
              if (known && i < errors[m][g]) raised.push({ x, y, known });
              else context.rect(x + (1 - size) / 2, y + (1 - size) / 2, size, size);
            }
            context.fill();
          }
        });
        context.setTransform(density, 0, 0, density, 0, 0);
        raised.sort((a, b) => a.x * s + a.y * c - b.x * s - b.y * c).forEach(({ x, y, known }) => {
          context.globalAlpha = known;
          block(x + 0.1, y + 0.1, x + 0.9, y + 0.9, 0, rise, [150, 30, 48], ERROR);
        });
        context.globalAlpha = 1;
      }

      // ---- Labels, always level and always the same size ----
      const show = (name, x, y, opacity) => {
        const { e } = labels[name];
        e.style.opacity = opacity;
        e.style.transform = "translate(" + x.toFixed(1) + "px," + y.toFixed(1) + "px)";
      };
      const half = (k * (deep + SLAB * ct)) / 2;
      const first = labels.sample;
      const alone = seg(time, 2.4, 3) * (1 - seg(time, STARTS[1], STARTS[1] + 0.4));
      show("sample", clamp(centres[0][0] - first.w / 2, 0, Math.max(0, width - first.w)), Math.min(centres[0][1] + half + 14, height - first.h), alone);
      const named = seg(time, STARTS[1] + 1.5, STARTS[1] + 2.1);
      const scored = seg(time, STARTS[1] + 6, STARTS[1] + 6.6) * (1 - seg(time, STARTS[2], STARTS[2] + 0.4));
      const told = seg(time, STARTS[2] + 2.4, STARTS[2] + 3);
      centres.forEach(([x, y], i) => {
        const [name, score, error] = ["name-", "score-", "error-"].map((n) => labels[n + i]);
        const top = y - (name.h + error.h) / 2;
        const beside = x + L.aside * view.zoom;
        show("name-" + i, L.row ? x - name.w / 2 : beside, L.row ? y - half - k * over - name.h - 6 : top, named);
        [["score-", score, scored], ["error-", error, told]].forEach(([n, l, opacity]) => show(n + i, L.row ? x - l.w / 2 : beside, L.row ? y + half + 8 : top + name.h, opacity));
      });
      // The key gives way when a closer look needs its space.
      key.style.opacity = named * (1 - clamp((Math.abs(view.zoom - 1) + Math.hypot(view.panX, view.panY) / 400) * 5, 0, 1));
      showStep();
    }

    function stepAt(t) { return STARTS.filter((from) => t >= from).length - 1; }
    function showStep() {
      const ended = time >= STARTS[3] + 1;
      endings.forEach((e) => e.classList.toggle("is-revealed", ended));
      const now = stepAt(time);
      if (now === step) return;
      step = now;
      find("name").textContent = ticks[now].dataset.name;
      find("text").textContent = ticks[now].dataset.text;
      position.textContent = now + 1 + " / " + ticks.length;
      ticks.forEach((tick, i) => {
        tick.classList.toggle("is-past", i <= now);
        if (i === now) tick.setAttribute("aria-current", "step");
        else tick.removeAttribute("aria-current");
      });
    }

    // ---- Clock. It runs only while something moves. ----
    function wake() {
      if (frame !== null) return;
      last = performance.now();
      frame = requestAnimationFrame(tick);
    }
    function tick(now) {
      const delta = clamp((now - last) / 1000, 0, 0.1);
      last = now;
      frame = null;
      if (playing && visible) {
        time = Math.min(stopAt - 0.001, time + delta);
        if (time >= stopAt - 0.002) setPlaying(false);
      }
      if (glide) {
        glide.progress = Math.min(1, glide.progress + delta / glide.seconds);
        Object.keys(HOME).forEach((n) => { view[n] = lerp(glide.from[n], glide.to[n], ease(glide.progress)); });
        if (glide.progress === 1) glide = null;
      }
      draw();
      if (visible && (playing || glide)) wake();
    }
    const ended = () => time >= TOTAL - 0.01;
    function setPlaying(on) {
      playing = on;
      const state = on ? "pause" : ended() ? "again" : "play";
      toggle.dataset.state = state;
      toggle.setAttribute("aria-label", { pause: "Pause", play: "Play", again: "Replay" }[state]);
      wake();
    }
    // A chosen step plays through and stops. With reduced motion it shows its last frame.
    function goTo(i) {
      started = true;
      stopAt = STARTS[i + 1] || TOTAL;
      time = still ? stopAt - 0.001 : STARTS[i];
      setPlaying(!still);
    }
    ticks.forEach((e, i) => e.addEventListener("click", () => goTo(i)));
    toggle.addEventListener("click", () => {
      started = true;
      if (still) return goTo(ended() ? 0 : stepAt(time) + 1);
      if (!playing && ended()) time = 0;
      stopAt = TOTAL;
      setPlaying(!playing);
    });

    // ---- The visitor's camera, opened with the cube ----
    const target = () => (glide ? glide.to : view);
    const near = () => target().zoom > 1.15;
    function look(change, seconds) {
      const to = { ...target(), ...change };
      to.tilt = clamp(to.tilt, -0.65, 0.5);
      // Some part of the drawing always stays on the stage.
      const reach = (size) => (Math.max(1, to.zoom) * size) / 2 - (to.zoom > 1 ? size * 0.2 : size * 0.3);
      to.panX = clamp(to.panX, -reach(width), reach(width));
      to.panY = clamp(to.panY, -reach(height), reach(height));
      if (still || !seconds) {
        glide = null;
        view = to;
      } else glide = { from: { ...view }, to, progress: 0, seconds };
      stage.classList.toggle("is-near", live && to.zoom > 1.15);
      wake();
    }
    // Zooms around one point, so what is under it stays put.
    function zoomBy(factor, x, y, seconds) {
      const from = target();
      const zoom = clamp(from.zoom * factor, 0.6, 6);
      const f = zoom / from.zoom;
      look({ zoom, panX: (x - width / 2) * (1 - f) + from.panX * f, panY: (y - height / 2) * (1 - f) + from.panY * f }, seconds);
    }
    function setLive(on) {
      if (live === on) return;
      live = on;
      stage.classList.toggle("is-live", on);
      stage.classList.remove("is-held");
      stage.tabIndex = on ? 0 : -1;
      cube.setAttribute("aria-pressed", String(on));
      if (!on && document.activeElement === reset) cube.focus({ preventScroll: true });
      reset.hidden = !on;
      pointers.clear();
      if (on) {
        // At the end of the film one slow turn shows what the cube does.
        if (!still && ended()) look({ yaw: view.yaw + Math.PI * 2 }, 14);
        return;
      }
      view.yaw = Math.atan2(Math.sin(view.yaw), Math.cos(view.yaw));
      glide = null;
      look(HOME, 0.7);
    }
    cube.addEventListener("click", () => setLive(!live));
    reset.addEventListener("click", () => setLive(false));
    document.addEventListener("pointerdown", (e) => { if (!film.contains(e.target)) setLive(false); });

    film.addEventListener("keydown", (e) => {
      if (!live || e.ctrlKey || e.metaKey || e.altKey) return;
      const arrow = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
      const from = glide && glide.seconds > 1 ? view : target();
      if (arrow && e.shiftKey) look({ panX: from.panX + arrow[0] * 40, panY: from.panY + arrow[1] * 40, yaw: from.yaw }, 0.2);
      else if (arrow) look({ yaw: from.yaw - arrow[0] * 0.26, tilt: from.tilt - arrow[1] * 0.12 }, 0.2);
      else if (e.key === "+" || e.key === "=") zoomBy(1.35, width / 2, height / 2, 0.25);
      else if (e.key === "-") zoomBy(1 / 1.35, width / 2, height / 2, 0.25);
      else if (e.key === "0" || e.key === "Escape") setLive(false);
      else return;
      e.preventDefault();
    });

    // A drag turns the plates, and close up a mouse drag moves them. Shift or the
    // right button does the other one. One finger turns, and two fingers move.
    stage.addEventListener("pointerdown", (e) => {
      if (!live) return;
      glide = null;
      pointers.set(e.pointerId, [e.clientX, e.clientY]);
      stage.setPointerCapture(e.pointerId);
      stage.classList.add("is-held");
    });
    stage.addEventListener("pointermove", (e) => {
      const from = pointers.get(e.pointerId);
      if (!from) return;
      const [dx, dy] = [e.clientX - from[0], e.clientY - from[1]];
      const gap = () => { const [a, b] = pointers.values(); return Math.max(10, Math.hypot(a[0] - b[0], a[1] - b[1])); };
      const before = pointers.size > 1 ? gap() : 0;
      pointers.set(e.pointerId, [e.clientX, e.clientY]);
      const other = e.shiftKey || e.buttons === 2 || e.buttons === 4;
      if (before) {
        const [a, b] = pointers.values();
        const box = stage.getBoundingClientRect();
        zoomBy(gap() / before, (a[0] + b[0]) / 2 - box.left, (a[1] + b[1]) / 2 - box.top, 0);
        look({ panX: view.panX + dx / 2, panY: view.panY + dy / 2 }, 0);
      } else if ((e.pointerType !== "touch" && near()) !== other) look({ panX: view.panX + dx, panY: view.panY + dy }, 0);
      else look({ yaw: view.yaw - dx * 0.0095, tilt: view.tilt + dy * 0.006 }, 0);
    });
    ["pointerup", "pointercancel"].forEach((name) => stage.addEventListener(name, (e) => {
      pointers.delete(e.pointerId);
      if (!pointers.size) stage.classList.remove("is-held");
    }));
    stage.addEventListener("contextmenu", (e) => { if (live) e.preventDefault(); });
    stage.addEventListener("touchmove", (e) => { if (live && e.touches.length > 1) e.preventDefault(); }, { passive: false });
    // The wheel zooms, and at either limit the page scrolls again. A sideways
    // swipe close up moves the drawing until the swipe ends.
    let swiped = 0;
    stage.addEventListener("wheel", (e) => {
      if (!live) return;
      const { zoom } = target();
      const sideways = !e.ctrlKey && (e.shiftKey || (near() && (e.timeStamp - swiped < 180 || Math.abs(e.deltaX) > Math.abs(e.deltaY))));
      if (!e.ctrlKey && !sideways && ((e.deltaY > 0 && zoom <= 0.6) || (e.deltaY < 0 && zoom >= 6))) return;
      e.preventDefault();
      glide = null;
      if (sideways) {
        swiped = e.timeStamp;
        return look(e.shiftKey ? { panX: view.panX - (e.deltaX || e.deltaY) } : { panX: view.panX - e.deltaX, panY: view.panY - e.deltaY }, 0);
      }
      const box = stage.getBoundingClientRect();
      zoomBy(Math.exp(-clamp(e.deltaY, -60, 60) * (e.ctrlKey ? 0.008 : 0.003)), e.clientX - box.left, e.clientY - box.top, 0);
    }, { passive: false });

    // ---- Start ----
    layout();
    if (still) time = TOTAL - 0.001;
    setPlaying(false);
    draw();
    const resize = () => { layout(); wake(); };
    new ResizeObserver(() => { if (stage.clientWidth !== width) resize(); }).observe(stage);
    window.addEventListener("resize", resize);
    if (document.fonts) document.fonts.ready.then(resize);
    // Plays once by itself when it comes into view, and rests when out of view.
    new IntersectionObserver((entries) => {
      visible = entries[entries.length - 1].intersectionRatio >= 0.2;
      if (visible && !started && !still) {
        started = true;
        setPlaying(true);
      }
      if (visible) wake();
      else setLive(false);
    }, { threshold: [0, 0.2] }).observe(film);
  });
})();
