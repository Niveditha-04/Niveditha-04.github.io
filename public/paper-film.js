(function () {
  // The test set of the 2023 paper, and then the data of the 2026 follow up, with
  // one square for one record. The counts come from data-test and data-setup.
  // Each plate turns around its own middle, so a turn never moves a plate or a
  // label.

  const STARTS = [0, 4.5, 12, 21];
  const TOTAL = 27;
  const SLAB = 1.2;
  // Strokes run through a plum gradient, and the ones added by balancing through
  // a lighter one. The coral comes from the page's cover.
  const [GREY, FOUND] = ["#cdcdd0", "#f97660"];
  const [PLUM, ADDED] = [["#9c456f", "#560f3c"], ["#c691aa", "#9a7089"]];
  // When each group of numbers appears, and when it counts up.
  const COUNTING = { wrong: [6.4, 6.5, 7.5], score: [8.4, 8.5, 10.3], found: [21.8, 22.6, 24.4] };

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, p) => a + (b - a) * p;
  const ease = (p) => p * p * (3 - 2 * p);
  const seg = (t, from, to) => ease(clamp((t - from) / (to - from), 0, 1));
  const range = (n, fn) => Array.from({ length: n }, (_, i) => fn(i));

  // The film's own camera, as time, turn and tilt.
  const CAMERA = [[0, -0.4, 0.75], [2.6, 0, 1], [4.6, 0, 1], [6.1, -0.14, 0.9], [12, -0.14, 0.9], [13, 0, 1]];
  function filmed(t) {
    const i = CAMERA.findIndex((c, n) => n === CAMERA.length - 1 || t < CAMERA[n + 1][0]);
    const [a, b] = [CAMERA[i], CAMERA[Math.min(i + 1, CAMERA.length - 1)]];
    const p = a === b ? 0 : seg(t, a[0], b[0]);
    return { yaw: lerp(a[1], b[1], p), tilt: lerp(a[2], b[2], p) };
  }

  // The moves between the three arrangements of the test set. One plate, three
  // plates, and three plates with room for the scores.
  const MOVES = [[4.6, 6.1], [7.8, 8.6]];

  document.querySelectorAll("[data-paper-film]").forEach((film) => {
    const find = (name) => film.querySelector("[data-" + name + "]");
    const all = (name) => Array.from(film.querySelectorAll("[data-" + name + "]"));
    const stage = find("stage");
    const canvas = find("canvas");
    const context = canvas.getContext("2d");
    const sheet = document.createElement("canvas"); // holds one drawing while the next fades in
    const [toggle, cube, reset, position] = ["toggle", "cube", "reset", "position"].map(find);
    const ticks = all("tick");
    const labels = Object.fromEntries(all("label").map((e) => [e.dataset.label, { e, h: 0 }]));
    const counts = all("count").map((e) => ({
      e,
      name: e.dataset.count,
      to: Number(e.textContent.replace(",", "")),
      places: (e.textContent.split(".")[1] || "").length,
      length: e.textContent.length,
    }));
    const { records, strokes, models } = JSON.parse(film.dataset.test);
    const clear = records - strokes;
    const setup = JSON.parse(film.dataset.setup);
    // The folds, each with its own share of the strokes. The last one is the test fold.
    const share = (count, i) => Math.floor((count + i) / setup.folds);
    const folds = range(setup.folds, (i) => ({ records: share(setup.records, i), strokes: share(setup.strokes, i) }));
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const HOME = { yaw: 0, tilt: 0, zoom: 1, panX: 0, panY: 0 };
    let view = { ...HOME };
    let glide = null;
    let width = 1;
    let height = 1;
    let density = 1;
    let L = null;
    let time = 0;
    let playing = false;
    let live = false;
    let visible = false;
    let started = false;
    let step = -1;
    let frame = null;
    let last = 0;
    const pointers = new Map();

    // ---- Layout. Plates have their own area of the stage, and labels have
    // areas that no plate can enter. ----
    function layout() {
      width = stage.clientWidth;
      height = stage.clientHeight;
      density = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = sheet.width = Math.round(width * density);
      canvas.height = sheet.height = Math.round(height * density);
      canvas.style.width = width + "px";
      canvas.style.height = height + "px";
      const wide = width >= 700;
      const [W, H] = [width, height - (wide ? 0 : 46)]; // a narrow stage keeps a strip for the buttons
      const spread = Math.min(W / 3, 380);
      const third = (i) => W / 2 + spread * (i - 1);
      range(3, (i) => ["score-", "model-"].forEach((n) => { labels[n + i].e.style.maxWidth = spread - 6 + "px"; }));
      Object.values(labels).forEach((l) => { l.h = l.e.offsetHeight; });
      const tallest = (n) => Math.max(...range(3, (i) => labels[n + i].h));

      // Half of the plate for each group, side by side or one behind the other.
      const across = wide ? 25 : 26;
      const deep = Math.ceil(clear / across);
      const shape = wide ? [across * 2 + 2, deep] : [across, deep * 2 + 2];
      const flat = Math.sin(1);
      // A zone is no deeper than its plates can use, so labels stay close to them.
      const zone = (top, bottom, w) => {
        const d = Math.min(bottom - top, (w / (shape[0] + 1.2)) * ((shape[1] + 1.2) * flat + SLAB) + 12);
        return { y: (top + bottom) / 2, w, d };
      };
      const under = tallest("model-") + 10;
      const over = labels.source.h + tallest("name-") + 12;
      const one = zone(4, H - labels.records.h - 14, Math.min(W * 0.98, wide ? W * 0.62 : W * 0.8));
      const three = zone(over, H - under, spread - 14);
      const scored = zone(over + tallest("score-") + 6, H - under, spread - 14);

      // The folds, with room for the strokes that balancing adds.
      const above = labels.cohort.h + labels["fold-0"].h + 16;
      const below = labels["rate-0"].h + 14;
      const column = Math.min(W / setup.folds, 190);
      const room = { w: column - (wide ? 14 : 5), d: H - above - below };
      const most = Math.max(...folds.map((f) => f.records - f.strokes));
      // The number of squares across that makes them largest.
      const sizeOf = (n) => Math.min(room.w / (n + 1.2), room.d / ((Math.ceil(most / n) * 2 + 2.2) * flat + SLAB));
      const wideness = range(60, (i) => i + 8).reduce((a, b) => (sizeOf(b) > sizeOf(a) ? b : a));
      const half = Math.ceil(most / wideness);
      const start = Math.ceil(Math.max(...folds.map((f) => f.strokes)) / wideness);
      const why = { ...room, y: above + room.d / 2, across: wideness, half, start, x: (i) => W / 2 + column * (i - (setup.folds - 1) / 2) };
      L = {
        shape,
        scenes: [
          { ...one, x: () => W / 2 },
          { ...three, x: third },
          { ...scored, x: third },
        ],
        why,
        x: range(records, (i) => {
          const n = i < clear ? i : i - clear;
          return (n % across) - shape[0] / 2 + 0.5 + (wide && i >= clear ? across + 2 : 0);
        }),
        y: range(records, (i) => {
          const n = i < clear ? i : i - clear;
          return shape[1] / 2 - 0.5 - Math.floor(n / across) - (!wide && i >= clear ? deep + 2 : 0);
        }),
        labels: {
          records: [W / 2, one.y + one.d / 2 + 8, 0.5],
          source: [W / 2, 0, 0.5],
          cohort: [W / 2, 2, 0.5],
          balanced: [W / 2, 2, 0.5],
          legend: [W / 2, 2, 0.5],
        },
      };
      range(setup.folds, (i) => {
        const size = sizeOf(wideness);
        const deep = (rows) => (size * ((rows + 1.2) * flat + SLAB)) / 2;
        const [short, long] = [deep(half + 1 + start), deep(half * 2 + 1)];
        L.labels["fold-" + i] = [why.x(i), why.y - short - labels["fold-0"].h - 6, 0.5];
        L.labels["role-" + i] = [why.x(i), why.y - (i < setup.folds - 1 ? long : short) - labels["role-0"].h - 6, 0.5];
        L.labels["rate-" + i] = [why.x(i), why.y + (i < setup.folds - 1 ? long : short) + 6, 0.5];
      });
      range(3, (i) => {
        L.labels["score-" + i] = [third(i), scored.y - scored.d / 2 - labels["score-" + i].h - 2, 0.5];
        L.labels["name-" + i] = [third(i), 0, 0.5];
        L.labels["model-" + i] = [third(i), 0, 0.5];
      });
      // One row of stroke squares for each model, with room above it for its label.
      const long = W >= 900 ? 83 : W >= 520 ? 63 : 42;
      const slim = Math.ceil(setup.strokes / long);
      const top = labels.legend.h + 10;
      const text = labels["row-0"].h + 6;
      const lane = (height - 46 - top - 6) / setup.found.length; // clear of the buttons
      const cell = Math.min((W * 0.98) / (long + 1.2), (lane - text - 6) / (slim + 1.2 + SLAB / 2));
      const deepest = (slim + 1.2 + SLAB / 2) * cell;
      const pitch = Math.min(lane, deepest + text + 22);
      const first = top + (lane - pitch) * (setup.found.length / 2);
      L.rows = { long, slim, cell, y: (i) => first + pitch * i + text + ((slim + 1.2) * cell) / 2 };
      setup.found.forEach((_, i) => { L.labels["row-" + i] = [W / 2 - ((long + 1.2) * cell) / 2, first + pitch * i, 0]; });
      L.over = [three.y - three.d / 2 - 4, scored.y - scored.d / 2 - tallest("score-") - 2].map((y) => y - tallest("name-"));
      L.under = [three, scored].map((z) => z.y + z.d / 2 + 6);
    }

    function draw() {
      const turn = filmed(time);
      const yaw = turn.yaw + view.yaw;
      const tilt = clamp(turn.tilt + view.tilt, 0.3, 1.5);
      let c, s, st, ct;
      const aim = (turned, tilted) => { [c, s, st, ct] = [Math.cos(turned), Math.sin(turned), Math.sin(tilted), Math.cos(tilted)]; };
      aim(yaw, tilt);
      const { zoom } = view;
      const middle = [width / 2, height / 2];
      const shift = [middle[0] + view.panX, middle[1] + view.panY];
      // A place on the stage, in the flat coordinates that the whole drawing shares.
      const ground = (x, y) => { const [a, b] = [x - middle[0], (y - middle[1]) / st]; return [a * c + b * s, b * c - a * s]; };
      const at = (x, y, z = 0) => [shift[0] + zoom * (x * c - y * s), shift[1] + zoom * ((x * s + y * c) * st - z * ct)];
      // The largest square that keeps a turned plate inside its area.
      const fit = ([w, d], margin, area, lift = 0) => {
        const across = (w + margin) * Math.abs(c) + (d + margin) * Math.abs(s);
        const depth = ((w + margin) * Math.abs(s) + (d + margin) * Math.abs(c)) * st + (SLAB + lift) * ct;
        return Math.min(area.w / across, area.d / depth);
      };

      const wipe = () => {
        context.setTransform(density, 0, 0, density, 0, 0);
        context.globalAlpha = 1;
        context.fillStyle = "#fff";
        context.fillRect(0, 0, width, height);
      };
      wipe();
      const path = (points) => {
        context.beginPath();
        points.forEach((p) => context.lineTo(p[0], p[1]));
      };
      const face = (points, fill, line, thin) => {
        path(points);
        context.closePath();
        context.fillStyle = fill;
        context.fill();
        if (!line) return;
        context.strokeStyle = line;
        context.lineWidth = thin * zoom;
        context.stroke();
      };
      const block = (x0, y0, x1, y1, z0, z1, sides, top, line, thin) => {
        [[x0, y1, x1, y1, c, 0], [x1, y0, x0, y0, -c, 0], [x1, y1, x1, y0, s, 1], [x0, y0, x0, y1, -s, 1]].forEach(([ax, ay, bx, by, facing, i]) => {
          if (facing > 0.001) face([at(ax, ay, z0), at(bx, by, z0), at(bx, by, z1), at(ax, ay, z1)], sides[i], line, thin);
        });
        face([at(x0, y0, z1), at(x1, y0, z1), at(x1, y1, z1), at(x0, y1, z1)], top, line, thin);
      };
      const slab = (x0, y0, x1, y1, thick, opacity) => {
        if (opacity < 0.01) return;
        context.globalAlpha = opacity;
        block(x0, y0, x1, y1, -thick, 0, ["#e4e4e7", "#cfcfd4"], "#f8f8f9");
      };
      // Squares lie flat, so one change of axes draws them all.
      const lay = () => { const f = density * zoom; context.setTransform(f * c, f * st * s, -f * s, f * st * c, density * shift[0], density * shift[1]); };
      const across = ([from, to], x0, x1) => {
        const gradient = context.createLinearGradient(x0, 0, x1, 0);
        gradient.addColorStop(0, from);
        gradient.addColorStop(1, to);
        return gradient;
      };
      const level = () => context.setTransform(density, 0, 0, density, 0, 0);
      const square = (x, y, d) => context.fillRect(x - d / 2, y - d / 2, d, d);

      // ---- The test set ----
      let n = MOVES.findIndex(([, to]) => time < to);
      if (n < 0) n = MOVES.length - 1;
      const p = seg(time, ...MOVES[n]);
      const rise = 1.6 * seg(time, 6.5, 7.5);
      const places = L.scenes.map((area) => {
        const size = fit(L.shape, 1.2, area, area === L.scenes[0] ? 0 : rise * clamp(1 - c, 0, 1));
        return range(3, (i) => ({ at: ground(area.x(i), area.y), k: size }));
      });
      const plates = range(3, (i) => {
        const [a, b] = [places[n][i], places[n + 1][i]];
        return { x: lerp(a.at[0], b.at[0], p), y: lerp(a.at[1], b.at[1], p), k: lerp(a.k, b.k, p) };
      });
      // ---- The 2026 data, in its folds ----
      const drawFolds = () => {
        const { why } = L;
        const apart = seg(time, 14.4, 15.6);
        const grown = seg(time, 18, 19.6);
        const [short, long] = [why.half + 1 + why.start, why.half * 2 + 1];
        const k = fit([why.across, long], 1.2, why);
        const centre = ground(middle[0], why.y);
        const last = setup.folds - 1;
        range(setup.folds, (i) => i).sort((a, b) => (a - b) * (s < 0 ? -1 : 1)).forEach((i) => {
          const to = ground(why.x(i), why.y);
          const x = lerp(centre[0] + (i - last / 2) * why.across * k, to[0], apart);
          const y = lerp(centre[1], to[1], apart);
          const added = i < last ? grown : 0;
          const deep = lerp(short, long, added) * k;
          const [w, back, front] = [(why.across / 2) * k, y - deep / 2, y + deep / 2];
          const [edge, inner] = [0.6 * k, 0.6 * k * apart];
          slab(x - w - (i ? inner : edge), back - edge, x + w + (i < last ? inner : edge), front + edge, SLAB * k, 1);
          lay();
          const { records: all, strokes: found } = folds[i];
          const other = all - found;
          const put = (n, row) => square(x - w + ((n % why.across) + 0.5) * k, back + (row + Math.floor(n / why.across) + 0.5) * k, k * 0.8);
          context.fillStyle = GREY;
          range(other, (n) => put(n, 0));
          context.fillStyle = across(PLUM, x - w, x + w);
          range(found, (n) => put(n, why.half + 1));
          // Balancing adds strokes until both groups are the same size.
          context.fillStyle = across(ADDED, x - w, x + w);
          range(Math.round((other - found) * added), (n) => put(found + n, why.half + 1));
          level();
        });
      };

      // ---- The strokes each model found. A row is too long to turn like a plate,
      // so a turn tips each one back and forth in its own lane. ----
      const drawRows = () => {
        const { long, slim, cell: k, y: lane } = L.rows;
        const filled = seg(time, 22.6, 24.4);
        const [w, d, edge] = [(long / 2) * k, (slim / 2) * k, 0.6 * k];
        aim(0, clamp(tilt - 0.6 * Math.abs(Math.sin(yaw)), 0.3, 1.5));
        setup.found.forEach(([, found], i) => {
          const [x, y] = ground(middle[0], lane(i));
          slab(x - w - edge, y - d - edge, x + w + edge, y + d + edge, SLAB * k, 1);
          lay();
          const plum = across(PLUM, x - w, x + w);
          const seen = Math.round(found * filled);
          range(setup.strokes, (n) => {
            if (n === 0 || n === seen) context.fillStyle = n < seen ? FOUND : plum;
            square(x - w + (Math.floor(n / slim) + 0.5) * k, y - d + ((n % slim) + 0.5) * k, k * 0.8);
          });
          level();
        });
        aim(yaw, tilt);
      };

      // ---- The plates ----
      const drawPlates = () => {
        // The middle plate comes last, so it covers the others while they pass.
        (n === 0 && p === 0 ? [1] : [0, 2, 1]).forEach((m) => {
          const { x, y, k: size } = plates[m];
          const [w, d] = L.shape.map((v) => ((v + 1.2) * size) / 2);
          slab(x - w, y - d, x + w, y + d, SLAB * size, seg(time, 0, 0.4));
          lay();
          for (let i = 0; i < records; i++) {
            if (i === 0 || i === clear) context.fillStyle = i ? across(PLUM, x + L.x[clear] * size, x + (L.shape[0] / 2) * size) : GREY;
            const start = 0.1 + (L.y[i] / L.shape[1] + 0.5) * 1.8;
            context.globalAlpha = time < 2.8 ? Math.round(20 * seg(time, start, start + 0.5)) / 20 : 1;
            square(x + L.x[i] * size, y + L.y[i] * size, size * 0.8);
          }
          level();
        });
        // Wrong answers, as counts from the front of the no stroke half.
        if (rise > 0.01) {
          context.globalAlpha = Math.min(1, rise);
          models.forEach(({ wrong }, m) => {
            const { x, y, k: size } = plates[m];
            const r = size * 0.42;
            range(wrong, (i) => [x + L.x[i] * size, y + L.y[i] * size])
              .sort((a, b) => a[0] * s + a[1] * c - b[0] * s - b[1] * c)
              .forEach(([u, v]) => block(u - r, v - r, u + r, v + r, 0, rise * size, ["#9b979c", "#86818a"], "#ededef", PLUM[1], clamp(size * 0.16, 0.4, 1.1)));
          });
        }
      };

      // The next drawing is made first, and laid over the last one as it fades.
      const blend = (p, before, after) => {
        if (p === 0) return before();
        after();
        if (p === 1) return;
        sheet.getContext("2d").drawImage(canvas, 0, 0);
        wipe();
        before();
        context.setTransform(1, 0, 0, 1, 0, 0);
        context.globalAlpha = p;
        context.drawImage(sheet, 0, 0);
        level();
      };
      if (time < STARTS[3]) blend(seg(time, 12, 12.8), drawPlates, drawFolds);
      else blend(seg(time, 21, 21.8), drawFolds, drawRows);
      context.globalAlpha = 1;

      // ---- Labels, always level and always the same size ----
      const show = (name, opacity) => {
        const { e } = labels[name];
        const [x, y, side] = L.labels[name];
        e.style.opacity = opacity;
        e.style.transform = "translate(" + ((x - middle[0]) * zoom + shift[0]).toFixed(1) + "px," + ((y - middle[1]) * zoom + shift[1]).toFixed(1) + "px) translateX(" + -side * 100 + "%)";
      };
      const during = (from, to) => seg(time, from, from + 0.5) * (1 - seg(time, to, to + 0.3));
      show("records", during(2.2, 4.5));
      const lower = seg(time, ...MOVES[1]);
      const name = lerp(...L.over, lower);
      L.labels.source[1] = name - labels.source.h - 3;
      show("source", during(5.8, 12));
      range(3, (i) => {
        L.labels["model-" + i][1] = lerp(...L.under, lower);
        L.labels["name-" + i][1] = name;
        show("name-" + i, during(5.8, 12));
        show("model-" + i, during(6.4, 12));
        show("score-" + i, during(8.4, 12));
      });
      counts.forEach(({ e, to, places, name, length }) => {
        const [from, start, end] = COUNTING[name];
        const now = to * (time < from ? 1 : seg(time, start, end)); // the full number while unseen
        const text = now.toLocaleString("en-US", { minimumFractionDigits: places, maximumFractionDigits: places }).padStart(length, "\u2007");
        if (e.textContent !== text) e.textContent = text;
      });
      show("cohort", during(12.8, 17.2));
      show("balanced", during(17.6, 21));
      range(setup.folds, (i) => {
        show("fold-" + i, during(15.4, 17.2));
        show("role-" + i, during(17.6, 21));
        show("rate-" + i, during(19.4, 21));
      });
      show("legend", during(21.8, TOTAL));
      setup.found.forEach((_, i) => show("row-" + i, during(21.8, TOTAL)));
      showStep();
    }

    function stepAt(t) { return STARTS.filter((from) => t >= from).length - 1; }
    function showStep() {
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
        time = Math.min(TOTAL - 0.001, time + delta);
        if (ended()) setPlaying(false);
      }
      if (glide) {
        glide.progress = Math.min(1, glide.progress + delta / glide.seconds);
        Object.keys(HOME).forEach((n) => { view[n] = lerp(glide.from[n], glide.to[n], ease(glide.progress)); });
        if (glide.progress === 1) glide = null;
      }
      draw();
      if (visible && (playing || glide) && frame === null) frame = requestAnimationFrame(tick);
    }
    const ended = () => time >= TOTAL - 0.01;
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
      time = (STARTS[i + 1] || TOTAL) - 0.001;
      setPlaying(false);
    }
    ticks.forEach((e, i) => e.addEventListener("click", () => goTo(i)));
    toggle.addEventListener("click", () => {
      started = true;
      if (still) return goTo(ended() ? 0 : stepAt(time) + 1);
      if (!playing && ended()) time = 0;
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
    if (still) time = STARTS[1] - 0.001;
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
