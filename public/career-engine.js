(function () {
  // The engine behind the work experience films. It holds the camera, painting,
  // labels, play bar and touch controls. Each film brings its own story, a scene
  // that is a function of time, so pausing and turning never get out of step.

  const TILT = 0.6;
  const INK = "#5b5966";

  // ---- Numbers ----
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, p) => a + (b - a) * p;
  const ease = (p) => p * p * (3 - 2 * p);
  const seg = (t, from, to) => ease(clamp((t - from) / (to - from), 0, 1));
  const times = (n, fn) => Array.from({ length: n }, (_, i) => fn(i));
  const mix = (a, b, p) => a.map((v, i) => lerp(v, b[i], p));
  // The outline around flat points, and the point inside it nearest to another.
  const side = (a, b, p) => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
  function outline(points) {
    const sorted = points.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const half = (list) => list.reduce((out, p) => {
      while (out.length > 1 && side(out[out.length - 2], out[out.length - 1], p) <= 0) out.pop();
      return out.concat([p]);
    }, []).slice(0, -1);
    return half(sorted).concat(half(sorted.slice().reverse()));
  }
  function nearest(shape, p) {
    const edges = shape.map((a, i) => [a, shape[(i + 1) % shape.length]]);
    if (edges.every(([a, b]) => side(a, b, p) >= 0)) return p;
    const spots = edges.map(([a, b]) => {
      const [x, y] = [b[0] - a[0], b[1] - a[1]];
      const f = clamp(((p[0] - a[0]) * x + (p[1] - a[1]) * y) / (x * x + y * y), 0, 1);
      return [a[0] + x * f, a[1] + y * f];
    });
    const far = (q) => Math.hypot(q[0] - p[0], q[1] - p[1]);
    return spots.reduce((a, b) => (far(b) < far(a) ? b : a));
  }
  const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  const average = (list) => list.reduce((s, v) => s + v, 0) / list.length;
  function random(seed) {
    return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  }
  // The first part of a line, for drawing it on.
  function part(points, p) {
    if (p >= 1) return points;
    const lengths = points.slice(1).map((q, i) => Math.hypot(q[0] - points[i][0], q[1] - points[i][1]));
    let left = p * lengths.reduce((s, v) => s + v, 0);
    const out = [points[0]];
    for (let i = 0; i < lengths.length && left > 0; i++) {
      const f = Math.min(1, left / lengths[i]);
      out.push([lerp(points[i][0], points[i + 1][0], f), lerp(points[i][1], points[i + 1][1], f)]);
      left -= lengths[i];
    }
    return out;
  }
  const along = (points, p) => part(points, Math.min(p, 0.9999)).pop();

  // ---- Flat drawings on a face, u to the right and v up as seen from outside ----
  const rect = (u, v, w, h, fill, line, width) => ({ p: [[u, v], [u + w, v], [u + w, v + h], [u, v + h]], fill, stroke: line, width: width || 0.8, closed: true });
  const stroke = (p, color, width) => ({ p, stroke: color || INK, width: width || 1 });
  const text = (t, u, v, h, fill, align, weight) => ({ t, at: [u, v], h, fill, align, weight });
  const circle = (u, v, r, n = 32) => times(n, (i) => [u + r * Math.cos((i / n) * Math.PI * 2), v + r * Math.sin((i / n) * Math.PI * 2)]);
  const ring = (u, v, r, color, width, fill) => ({ p: circle(u, v, r), stroke: color, width: width || 1, fill, closed: true });
  // ---- Solids. Each is convex, stands on z = 0 and is centred on x, y. ----
  function box(w, d, h, color, marks = {}, options = {}) {
    const x = w / 2;
    const y = d / 2;
    return {
      v: [[-x, -y, 0], [x, -y, 0], [x, y, 0], [-x, y, 0], [-x, -y, h], [x, -y, h], [x, y, h], [-x, y, h]],
      faces: [
        { i: [3, 2, 6, 7], o: [-x, y, 0], u: [1, 0, 0], w: [0, 0, 1], marks: marks.front },
        { i: [1, 0, 4, 5], o: [x, -y, 0], u: [-1, 0, 0], w: [0, 0, 1], marks: marks.front },
        { i: [2, 1, 5, 6], o: [x, y, 0], u: [0, -1, 0], w: [0, 0, 1], marks: marks.side },
        { i: [0, 3, 7, 4], o: [-x, -y, 0], u: [0, 1, 0], w: [0, 0, 1], marks: marks.side },
        { i: [7, 6, 5, 4], o: [-x, y, h], u: [1, 0, 0], w: [0, -1, 0], marks: marks.top },
        { i: [0, 1, 2, 3] },
      ],
      color,
      ...options,
    };
  }
  function column(bottom, top, h, color, n = 16) {
    const v = circle(0, 0, bottom, n).map((p) => [...p, 0]).concat(circle(0, 0, top, n).map((p) => [...p, h]));
    const faces = times(n, (i) => ({ i: [(i + 1) % n, i, n + i, n + ((i + 1) % n)] }));
    faces.push({ i: times(n, (i) => 2 * n - 1 - i) }, { i: times(n, (i) => i) });
    return { v, faces, color, smooth: true };
  }

  // The last drawing is kept, so a finished panel is never drawn up again.
  function kept(draw) {
    let last = -1;
    let model;
    return (p) => {
      if (p !== last) model = draw(p);
      last = p;
      return model;
    };
  }
  function setup(film, story) {
    // A story may also set how long the camera travels, how long it takes to come
    // in at the start, when the closing line opens, that the last view is
    // trimmed to the model, and that turning labels look further for clear space.
    // SAY holds sentences for the line above the drawing, STILLS the finished
    // moment of each step, which its button then shows, and STEADY keeps the
    // stage at one height.
    const { STARTS, DURATIONS, TOTAL, WHOLE, GROUPED, CLOSING, LABELS, arrange, scene, TRAVEL = 2.6, OPENING = 0, ANSWER = WHOLE + 2.4, TRIM = false, CLEAR = false, SAY = null, STILLS = null, STEADY = false } = story;
    const AREAS = GROUPED.length; // close views, before the one of the whole model
    const find = (name) => film.querySelector("[data-career-" + name + "]");
    const stage = find("stage");
    const canvas = find("canvas");
    const context = canvas.getContext("2d");
    const frameBox = find("frame");
    const corner = find("corner");
    const cube = find("cube");
    const resetButton = find("reset");
    const controls = find("controls");
    const toggle = find("toggle");
    const ticks = Array.from(film.querySelectorAll("[data-career-tick]"));
    const caption = find("caption");
    const answer = find("answer");
    const captionName = find("name");
    const captionText = find("text");
    const position = find("position");
    const line = SAY && find("say");
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const parts = story.parts();

    let width = 1;
    let height = 1; // as tall as the scene in view needs
    let full = 1; // as tall as the whole model needs
    let top = 0; // where the drawing area starts within that
    let density = 1;
    let near = {}; // label sizes in the close views
    let whole = {}; // and in the last one
    let views = []; // the camera on each area, then on the whole model
    let L = null; // the arrangement being drawn
    let captionHeights = []; // of the text above the play bar, for each step
    let buttons = []; // the corner buttons, from the bottom edge
    let block = []; // the same on the stage now, which labels avoid
    let time = 0;
    let playing = false;
    let live = false; // the cube has been pressed and the drawing can be turned
    let stopAt = TOTAL;
    let hovering = false;
    let visible = false;
    let autoplayed = false;
    let shownStep = -1;
    const home = { yaw: 0, tilt: 0, zoom: 1, panX: 0, panY: 0 };
    let view = { ...home };
    let opened = 0; // how far the lines of interactive mode have come in
    let chapter = 0; // the part of the film the camera last followed
    let following = false; // the film moved on, so the view comes along
    let glide = null; // an eased camera move
    let settling = false;
    let lastFrame = 0;

    const labels = {};
    film.querySelectorAll("[data-career-label]").forEach((e) => { labels[e.getAttribute("data-career-label")] = { e, w: 0, h: 0, x: 0, y: 0, side: -1, seen: false, lines: [], link: null }; });

    const labelSizes = () => Object.fromEntries(Object.entries(labels).map(([name, { e }]) => [name, { w: e.offsetWidth, h: e.offsetHeight }]));
    function measureLabels() {
      Object.values(labels).forEach((l) => {
        l.w = l.e.offsetWidth;
        l.h = l.e.offsetHeight;
        l.seen = false;
        // The box around each line of words, from the label's own corner.
        const from = l.e.getBoundingClientRect();
        l.lines = Array.from(l.e.children).flatMap((part) => {
          const words = document.createRange();
          words.selectNodeContents(part);
          return Array.from(words.getClientRects());
        }).filter((b) => b.width).map((b) => [b.left - from.left, b.top - from.top + 1, b.right - from.left, b.bottom - from.top - 1]);
      });
    }
    function layout() {
      width = stage.clientWidth;
      stage.style.height = "";
      full = stage.clientHeight;
      density = Math.min(window.devicePixelRatio || 1, 3);
      canvas.width = Math.round(width * density);
      canvas.height = Math.round(full * density);
      canvas.style.height = full + "px";
      L = arrange(width, full);
      stage.classList.toggle("is-tall", !L.row);
      stage.classList.remove("is-brief", "is-whole");
      near = labelSizes();
      stage.classList.add("is-whole");
      whole = labelSizes();
      stage.classList.remove("is-whole");
      measureLabels();
      const closest = L.row ? 74 : 60;
      views = GROUPED.map((names, i) => fitted(L.areas[i], names, false, closest)).concat(fitted(L.corners, CLOSING, true, closest));
      const below = 48; // room for the corner buttons
      const { low, high } = views[AREAS];
      const spare = high - low + 12 + below;
      const around = STEADY ? 24 : 0;
      L.closing = TRIM && spare + around * 2 < full ? [low - 12 - around, spare + around * 2] : [0, full]; // the last view, from the top, and its height
      L.frames = views.map(({ low, high, floor, under }, i) => {
        if (STEADY) return i < AREAS ? { top: () => 0, height: () => full } : { top: () => L.closing[0], height: () => L.closing[1] };
        const top = (i < AREAS || TRIM) && high - low + 12 + below < full ? low - 12 : 0;
        // Room for a label opens as the label comes in.
        const depth = () => Math.max(...under.map(([from, end]) => lerp(floor, Math.max(floor, end), seg(time, from - 0.6, from + 0.2))));
        return { top: () => top, height: () => (i < AREAS ? Math.min(full, depth() + below - top) : L.closing[1]) };
      });
      L.scale = views[AREAS].k;
      L.at = [views[AREAS].x, views[AREAS].y];
      views = views.map((v) => ({ k: v.k / L.scale, x: v.x - (L.at[0] * v.k) / L.scale, y: v.y - (L.at[1] * v.k) / L.scale }));
      buttons = area(corner);
      sizeCaption();
      height = 0;
      frameStage();
    }
    // A box of the page, across from the left and down from the bottom edge.
    function area(e) {
      const r = e.getBoundingClientRect();
      const s = stage.getBoundingClientRect();
      return [r.left - s.left, r.top - s.bottom, r.right - s.left, r.bottom - s.bottom];
    }
    // The drawing area is as tall as the scene in view, and grows and shrinks
    // together with the film's camera.
    function frameStage() {
      const at = (key) => L.frames.slice(1).reduce((value, frame, i) => lerp(value, frame[key](), i + 1 < AREAS ? arrival(i + 1) : pullBack()), L.frames[0][key]());
      top = at("top");
      const tall = Math.round(at("height"));
      if (tall === height) return;
      height = tall;
      stage.style.height = height + "px";
      block = buttons.map((v, i) => v + (i % 2) * height);
    }
    // The bold name of a step. A question keeps its own mark.
    const ended = (name) => (name.endsWith("?") ? name : name + ".");
    // The text above the play bar is as tall as each step needs, and changes smoothly.
    function sizeCaption() {
      const copy = caption.firstElementChild.cloneNode(true);
      copy.removeAttribute("aria-live");
      caption.append(copy);
      captionHeights = ticks.map((tick) => {
        copy.children[0].textContent = ended(tick.dataset.name);
        copy.children[1].textContent = tick.dataset.caption;
        return copy.offsetHeight;
      });
      copy.remove();
      caption.style.height = captionHeights[stepAt(time)] + "px";
    }

    // The largest view that holds these points and labels, with equal space
    // above and below them.
    const flat = ([x, y, z]) => [x * Math.cos(L.yaw) - y * Math.sin(L.yaw), (x * Math.sin(L.yaw) + y * Math.cos(L.yaw)) * Math.sin(TILT) - z * Math.cos(TILT)];
    function fitted(points, names, all, closest) {
      const spots = points.map(flat);
      const span = (k) => {
        const boxes = Object.values(settle(k, names, all)).concat(spots.map(([x, y]) => [x * k, y * k, x * k, y * k]));
        return [0, 1].map((i) => [Math.min(...boxes.map((b) => b[i])), Math.max(...boxes.map((b) => b[i + 2]))]);
      };
      // The last label stays above the corner buttons on a tall or a short stage.
      const spare = !L.row || full < 460 ? 20 : 0;
      const room = [width - 6, full - (L.row ? 32 : 16) - spare * 2];
      const fits = (k) => span(k).every(([a, b], i) => b - a <= room[i]);
      let k = closest;
      while (k > 8 && !fits(k)) k *= 0.99;
      const [across, down] = span(k);
      const x = (width - across[0] - across[1]) / 2;
      const y = (full - down[0] - down[1]) / 2 - spare;
      return { k, x, y, low: down[0] + y, high: down[1] + y,
        // The lowest point of the objects, then when each label comes in and how low it reaches.
        floor: Math.max(...spots.map((p) => p[1])) * k + y, under: Object.entries(settle(k, names, all)).map(([name, b]) => [LABELS.find((l) => l[0] === name)[1], b[3] + y]) };
    }

    const together = (a, b) => {
      const [[, from, to = 1e9], [, start, end = 1e9]] = [a, b].map((name) => LABELS.find((l) => l[0] === name));
      return from < end + 0.5 && start < to + 0.5;
    };
    // Where the labels rest at one scale, facing front. Each clears the edges
    // it was given, then the labels before it.
    function settle(k, names, all) {
      const boxes = {};
      const ends = L.corners.map((p) => flat(p)[0] * k);
      const [least, most] = [Math.min(...ends), Math.max(...ends)];
      Object.entries(all ? L.whole : L.near).forEach(([name, [x, y, z, ax, ay, gx, gy, way, ...edges]]) => {
        if (!names.includes(name)) return;
        const { w, h } = (all ? whole : near)[name];
        const at = flat([x, y, z]);
        let left = at[0] * k + gx - ax * w;
        // On a narrow stage no label reaches past the model.
        if (all && !L.row) left = clamp(left, least, most - w);
        let up = at[1] * k + gy - ay * h;
        edges.forEach((edge) => {
          const line = L.edges[edge].map((p) => flat(p).map((v) => v * k));
          line.slice(1).forEach((b, i) => {
            const a = line[i];
            const [from, to] = [Math.max(left, a[0]), Math.min(left + w, b[0])];
            if (from > to) return;
            [from, to].forEach((q) => {
              const v = lerp(a[1], b[1], (q - a[0]) / (b[0] - a[0] || 1)) + gy;
              up = way > 0 ? Math.max(up, v) : Math.min(up, v - h);
            });
          });
        });
        Object.entries(boxes).forEach(([other, o]) => {
          // On a steady stage, labels that are never shown together can share a place.
          if (STEADY && !all && !together(name, other)) return;
          if (left < o[2] + 6 && left + w + 6 > o[0] && up < o[3] + 5 && up + h + 5 > o[1]) up = way > 0 ? o[3] + 5 : o[1] - 5 - h;
        });
        boxes[name] = [left, up, left + w, up + h];
      });
      return boxes;
    }

    const stepAt = (t) => STARTS.filter((from) => t >= from).length - 1;
    const spin = (p, yaw, tilt) => {
      const x = p[0] - L.pivot[0];
      const y = p[1] - L.pivot[1];
      const b = x * Math.sin(yaw) + y * Math.cos(yaw);
      return [x * Math.cos(yaw) - y * Math.sin(yaw), b * Math.sin(tilt) - (p[2] - L.pivot[2]) * Math.cos(tilt)];
    };

    const arrival = (step) => seg(time, STARTS[step], STARTS[step] + TRAVEL);
    const pullBack = () => seg(time, WHOLE, WHOLE + 2.4);
    // Two views share one fixed point, so a move between them is a straight zoom.
    function blend(a, b, p) {
      const k = a.k * Math.pow(b.k / a.k, p);
      const q = Math.abs(b.k - a.k) < 1e-6 ? p : (k - a.k) / (b.k - a.k);
      return { k, x: lerp(a.x, b.x, q), y: lerp(a.y, b.y, q) };
    }
    // The film's own camera, close on each area in turn, and the middle of that
    // area, which a turn goes around.
    function framing() {
      const middle = [width / 2, full / 2];
      const [x, y] = [views[0].x, views[0].y].map((v, i) => middle[i] - (middle[i] - v) * 0.84);
      const first = OPENING ? blend({ k: views[0].k * 0.84, x, y }, views[0], seg(time, 0, OPENING)) : views[0];
      const c = views.slice(1, AREAS).reduce((from, to, i) => blend(from, to, arrival(i + 1)), first);
      const focus = L.middles.slice(1).reduce((from, to, i) => mix(from, to, arrival(i + 1)), L.middles[0]);
      return { ...c, focus };
    }

    // How one view puts the model on the stage. The film's camera sets the place
    // and the size, and the view turns, zooms and moves on top of it.
    function lens(view) {
      const yaw = L.yaw + view.yaw;
      const tilt = TILT + view.tilt;
      const turned = Math.min(1, Math.abs(Math.sin(view.yaw / 2)) * 2.4 + Math.abs(view.tilt) * 1.6);

      // Close on one area, the middle of that area stays where it is.
      const film = framing();
      const origin = spin([0, 0, 0], L.yaw, TILT);
      const rest = [L.at[0] - origin[0] * L.scale, L.at[1] - origin[1] * L.scale];
      const near = L.scale * film.k;
      const facing = spin(film.focus, L.yaw, TILT);
      const now = spin(film.focus, yaw, tilt);
      const [x, y] = [film.x, film.y].map((v, i) => rest[i] * film.k + v + (facing[i] - now[i]) * near);

      // The whole model, when turned, is sized and centred to stay in view.
      const reach = L.corners.map((p) => spin(p, yaw, tilt));
      const low = [0, 1].map((i) => Math.min(...reach.map((p) => p[i])));
      const high = [0, 1].map((i) => Math.max(...reach.map((p) => p[i])));
      const [from, tall] = L.closing;
      const margin = (L.row ? 40 : 16) * turned + 3;
      const fit = Math.min((width - margin * 2) / (high[0] - low[0]), (tall - margin * 2) / (high[1] - low[1]));
      const size = Math.min(lerp(L.scale, L.scale * 1.05, ease(turned)), fit);
      const middle = [width / 2 - ((low[0] + high[0]) / 2) * size, from + tall / 2 - ((low[1] + high[1]) / 2) * size];
      const base = [0, 1].map((i) => {
        const at = lerp(rest[i], middle[i], ease(turned));
        return turned ? clamp(at, [0, from][i] + margin - low[i] * size, [width, from + tall][i] - margin - high[i] * size) : at;
      });

      const cam = blend({ k: near, x, y }, { k: size, x: base[0], y: base[1] }, pullBack());
      const k = (cam.k / size) * view.zoom;
      const scale = cam.k * view.zoom;
      const zoomAt = [width / 2, height / 2];
      const shift = [cam.x, cam.y - top].map((v, i) => (v - zoomAt[i]) * view.zoom + zoomAt[i] + [view.panX, view.panY][i]);
      const cy = Math.cos(yaw), sy = Math.sin(yaw), ct = Math.cos(tilt), st = Math.sin(tilt);
      const project = (p) => {
        const x = p[0] - L.pivot[0];
        const y = p[1] - L.pivot[1];
        return [shift[0] + (x * cy - y * sy) * scale, shift[1] + ((x * sy + y * cy) * st - (p[2] - L.pivot[2]) * ct) * scale];
      };
      // The point on the ground that is drawn at one place on the stage.
      const ground = (at) => {
        const a = (at[0] - shift[0]) / scale;
        const b = ((at[1] - shift[1]) / scale - L.pivot[2] * ct) / st;
        return [L.pivot[0] + a * cy + b * sy, L.pivot[1] - a * sy + b * cy, 0];
      };
      return { turned, k, scale, cy, sy, ct, st, project, ground };
    }

    // Where the model is drawn small, a visitor can zoom in further, until the
    // smallest print is easy to read.
    const closest = () => Math.max(5, 300 / lens(home).scale);

    function render() {
      if (!width) return; // the page has not been laid out yet
      frameStage();
      const { turned, k, scale, cy, sy, ct, st, project } = lens(view);
      const pen = clamp(scale / 52, 0.45, 1.8);
      const towards = [sy * ct, cy * ct, st];

      // ---- Nodes, with their extents in the model and on the stage ----
      const nodes = [];
      const wires = [];
      const words = [];
      scene(L, time, parts).forEach((n) => {
        if (n.wire) return wires.push(n);
        if (n.tag || n.say) return words.push(n);
        const s = n.s === undefined ? 1 : n.s;
        const tall = (n.tall === undefined ? 1 : n.tall) * s;
        const c = Math.cos(n.turn || 0);
        const r = Math.sin(n.turn || 0);
        n.to = (p) => [n.x + s * (p[0] * c - p[1] * r), n.y + s * (p[0] * r + p[1] * c), n.z + tall * p[2]];
        n.world = n.ball ? [[n.x - n.ball, n.y - n.ball, n.z - n.ball], [n.x + n.ball, n.y + n.ball, n.z + n.ball]] : n.m.v.map(n.to);
        measure(n);
        if (n.shadow) {
          const reach = Math.min(0.42, (n.hi[2] - n.z) * 0.2);
          const [x0, y0] = n.lo;
          const [x1, y1] = n.hi;
          const z = n.z;
          keep(measure({ shade: true, world: [[x0, y1, z], [x0, y0, z], [x1, y0, z], [x1 + reach, y0 + reach, z], [x1 + reach, y1 + reach, z], [x0 + reach, y1 + reach, z]] }));
        }
        keep(n);
      });
      function keep(n) { if (n.x2 > 0 && n.x1 < width && n.y2 > 0 && n.y1 < height) nodes.push(n); }
      function measure(n) {
        n.lo = [Infinity, Infinity, Infinity];
        n.hi = [-Infinity, -Infinity, -Infinity];
        n.world.forEach((p) => { for (let i = 0; i < 3; i++) { if (p[i] < n.lo[i]) n.lo[i] = p[i]; if (p[i] > n.hi[i]) n.hi[i] = p[i]; } });
        n.x1 = n.y1 = Infinity;
        n.x2 = n.y2 = -Infinity;
        for (let i = 0; i < 8; i++) {
          const q = project([i & 1 ? n.hi[0] : n.lo[0], i & 2 ? n.hi[1] : n.lo[1], i & 4 ? n.hi[2] : n.lo[2]]);
          n.x1 = Math.min(n.x1, q[0]);
          n.x2 = Math.max(n.x2, q[0]);
          n.y1 = Math.min(n.y1, q[1]);
          n.y2 = Math.max(n.y2, q[1]);
        }
        return n;
      }

      // Far things first. Two solids that a flat plane separates have a known
      // order for this camera, and a depth-first walk respects every pair.
      function inFront(a, b) {
        // An arm is in front of its own body when it points towards the viewer.
        if (a.joins && a.joins === b.m) return a.points[0] * towards[0] + a.points[1] * towards[1] > 0;
        if (b.joins && b.joins === a.m) return b.points[0] * towards[0] + b.points[1] * towards[1] <= 0;
        let front = false;
        let behind = false;
        for (let i = 0; i < 3; i++) {
          const above = a.lo[i] >= b.hi[i] - 0.004;
          const under = b.lo[i] >= a.hi[i] - 0.004;
          if (above === under) continue;
          if (above === towards[i] > 0) front = true;
          else behind = true;
        }
        if (front !== behind) return front;
        if (front) return null;
        let d = 0;
        for (let i = 0; i < 3; i++) d += (a.lo[i] + a.hi[i] - b.lo[i] - b.hi[i]) * towards[i];
        return d > 0;
      }
      const hides = nodes.map(() => []);
      for (let i = 0; i < nodes.length; i++) {
        for (let j = i + 1; j < nodes.length; j++) {
          const a = nodes[i], b = nodes[j];
          if (a.x2 <= b.x1 || b.x2 <= a.x1 || a.y2 <= b.y1 || b.y2 <= a.y1) continue;
          const order = inFront(a, b);
          if (order === true) hides[i].push(j);
          else if (order === false) hides[j].push(i);
        }
      }

      // ---- Painting ----
      context.setTransform(density, 0, 0, density, 0, 0);
      context.globalAlpha = 1;
      context.fillStyle = "#ffffff";
      context.fillRect(0, 0, width, height);
      context.lineJoin = "round";
      context.lineCap = "round";
      const shade = (c, light) => "rgb(" + c.map((v) => Math.min(255, Math.round(v * light))).join() + ")";
      function trace(points, closed) {
        context.beginPath();
        points.forEach((p, i) => (i ? context.lineTo(p[0], p[1]) : context.moveTo(p[0], p[1])));
        if (closed) context.closePath();
      }
      function paint(points, mark, opacity) {
        context.globalAlpha = opacity * (mark.o === undefined ? 1 : mark.o);
        trace(points, mark.closed);
        if (mark.fill) { context.fillStyle = mark.fill; context.fill(); }
        if (mark.stroke) { context.strokeStyle = mark.stroke; context.lineWidth = Math.max(0.4, mark.width * pen); context.stroke(); }
      }
      function letters(place, mark, opacity) {
        const o = place(mark.at);
        const u = place([mark.at[0] + 1, mark.at[1]]);
        const v = place([mark.at[0], mark.at[1] + 1]);
        // Small print is a soft bar until it is large enough to read.
        let clear = 1;
        if (mark.fine) {
          const size = Math.hypot(v[0] - o[0], v[1] - o[1]) * mark.h * 1.35;
          clear = seg(size, mark.fine, mark.fine + 1);
          const bar = 1 - seg(size, mark.fine - 0.8, mark.fine + 0.2);
          const long = mark.t.length * mark.h * 0.68;
          const from = mark.at[0] - { left: 0, center: long / 2, right: long }[mark.align];
          if (bar) paint([[0, 0.2], [long, 0.2], [long, 0.75], [0, 0.75]].map(([a, b]) => place([from + a, mark.at[1] + b * mark.h])), { fill: mark.fill, closed: true, o: (mark.o === undefined ? 1 : mark.o) * 0.28 * bar }, opacity);
          if (!clear) return;
        }
        context.save();
        context.globalAlpha = opacity * (mark.o === undefined ? 1 : mark.o) * clear;
        context.transform((u[0] - o[0]) / 100, (u[1] - o[1]) / 100, -(v[0] - o[0]) / 100, -(v[1] - o[1]) / 100, o[0], o[1]);
        context.font = mark.weight + " " + mark.h * 135 + "px " + (mark.face || family);
        context.textAlign = mark.align;
        context.fillStyle = mark.fill;
        context.fillText(mark.t, 0, 0);
        context.restore();
      }
      function draw(n) {
        const opacity = n.o === undefined ? 1 : n.o;
        context.globalAlpha = opacity;
        if (n.shade) return paint(n.world.map(project), { fill: "rgba(80,92,95,.12)", closed: true }, 1);
        if (n.ball) {
          const c = project([n.x, n.y, n.z]);
          context.beginPath();
          context.arc(c[0], c[1], n.ball * scale, 0, Math.PI * 2);
          context.fillStyle = shade(n.color, 1);
          context.fill();
          context.strokeStyle = n.edge || shade(n.color, 0.62);
          context.lineWidth = Math.max(0.4, 0.9 * pen);
          context.stroke();
          return;
        }
        const flat = n.world.map(project);
        n.m.faces.forEach((f) => {
          const p = f.i.map((i) => flat[i]);
          let area = 0;
          p.forEach((a, i) => { const b = p[(i + 1) % p.length]; area += a[0] * b[1] - b[0] * a[1]; });
          if (area >= -0.02) return;
          const [A, B, C] = f.i.map((i) => n.world[i]);
          const u = B.map((v, i) => v - A[i]);
          const v = C.map((q, i) => q - A[i]);
          const normal = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
          const length = Math.hypot(...normal) || 1;
          const light = n.m.bright && f.marks ? 1 : 0.925 + (0.085 * Math.abs(normal[2])) / length - (0.06 * (normal[0] * cy - normal[1] * sy)) / length;
          const color = f.color || n.m.color;
          context.globalAlpha = opacity;
          trace(p, true);
          context.fillStyle = shade(color, light);
          if (n.m.glass) context.globalAlpha = opacity * n.m.glass;
          context.fill();
          context.globalAlpha = opacity;
          context.strokeStyle = n.m.edge || (n.m.smooth && f.i.length === 4 ? context.fillStyle : shade(color.map((q) => Math.min(q, 226)), 0.62));
          context.lineWidth = Math.max(0.4, 0.85 * pen);
          // A rounded side drawn part way through a fade would show its seams.
          if (opacity === 1 || !n.m.smooth) context.stroke();
          if (!f.marks) return;
          const place = (q) => project(n.to([0, 1, 2].map((i) => f.o[i] + f.u[i] * q[0] + f.w[i] * q[1])));
          f.marks.forEach((m) => (m.t === undefined ? paint(m.p.map(place), m, opacity) : letters(place, m, opacity)));
        });
      }
      const seen = [];
      const painted = [];
      function visit(i) {
        if (seen[i]) return;
        seen[i] = true;
        hides[i].forEach(visit);
        draw(nodes[i]);
        painted.push(nodes[i]);
      }
      nodes.forEach((_, i) => visit(i));
      // Lines through the air are drawn over the solids, but not over a screen
      // that stands between them and the viewer.
      const screens = nodes.filter((n) => n.screen);
      wires.forEach((n) => {
        const ends = [Math.min, Math.max].map((pick) => [0, 1, 2].map((i) => pick(...n.wire.map((p) => p[i]))));
        const over = screens.filter((s) => inFront(s, { lo: ends[0], hi: ends[1] }) === true);
        if (over.length) context.save();
        over.forEach((s) => {
          context.beginPath();
          context.rect(0, 0, width, height);
          outline(s.world.map(project)).forEach((p, i) => context[i ? "lineTo" : "moveTo"](...p));
          context.closePath();
          context.clip("evenodd");
        });
        context.setLineDash((n.dash || []).map((v) => v * pen));
        paint(n.wire.map(project), n, 1);
        context.setLineDash([]);
        if (over.length) context.restore();
      });

      // While the view is close, the drawing fades into the page at its edges.
      const close = clamp((k - 1) * 250, 0, 1);
      if (close) {
        const soft = 26;
        [[0, 0, soft, 0], [width, 0, width - soft, 0], [0, 0, 0, soft], [0, height, 0, height - soft]].forEach(([x0, y0, x1, y1]) => {
          const g = context.createLinearGradient(x0, y0, x1, y1);
          g.addColorStop(0, "rgba(255,255,255," + close + ")");
          g.addColorStop(1, "rgba(255,255,255,0)");
          context.globalAlpha = 1;
          context.fillStyle = g;
          context.fillRect(0, 0, width, height);
        });
      }

      // Nothing shows below the part of the canvas in view.
      context.globalAlpha = 1;
      context.fillStyle = "#ffffff";
      context.fillRect(0, height - 0.5, width, full);

      const tags = words.map((n) => speak(n, project(n.at), (n.heads || []).map(project), scale)).filter(Boolean);
      placeLabels(project, nodes, turned, scale, k, tags);
      connect(project, painted.filter((n) => !n.shade), inFront);
      showStep();
    }

    // A small name above someone, or a question they ask. Both always face the viewer.
    function speak(n, [x, y], heads, scale) {
      if (x < 0 || x > width || y < 0 || y > height) return null;
      const size = n.say ? 13 : 12.5;
      context.font = (n.say ? 500 : 400) + " " + size + "px " + family;
      context.textAlign = "center";
      context.globalAlpha = n.o === undefined ? 1 : n.o;
      const half = context.measureText(n.say || n.tag).width / 2 + (n.say ? 10 : 2);
      const tall = n.say ? 27 : 26;
      const at = clamp(x, half + 3, width - half - 3);
      let low = y - (n.say ? 9 : 5);
      // A question rises above any head it would cover.
      heads.sort((a, b) => b[1] - a[1]).forEach((h) => { if (Math.abs(h[0] - at) < half + 12 && h[1] < low + 6 && h[1] + scale * 0.7 > low - tall) low = h[1] - 7; });
      if (y - low > 72) low = y - 9;
      low = Math.max(low, tall + 3);
      if (n.say) {
        context.beginPath();
        context.roundRect(at - half, low - tall, half * 2, tall, 9);
        context.fillStyle = "#ffffff";
        context.fill();
        context.strokeStyle = "#8d9488";
        context.lineWidth = 1;
        context.stroke();
        const tail = clamp(x, at - half + 14, at + half - 14);
        context.beginPath();
        context.moveTo(tail - 5, low - 0.8);
        context.lineTo(tail, Math.max(low + 6, y - 3));
        context.lineTo(tail + 5, low - 0.8);
        context.fill();
        context.stroke();
        context.fillStyle = "#3c4438";
        context.fillText(n.say, at, low - 9);
      } else {
        context.lineJoin = "round";
        context.strokeStyle = "rgba(255,255,255,.9)";
        context.lineWidth = 3.5;
        context.strokeText(n.tag, at, low - 14);
        // A small arrow from the name to the person.
        context.beginPath();
        [[0, -11, 0, -1], [-3, -4.2, 0, -1], [3, -4.2, 0, -1]].forEach(([a, b, c, d]) => { context.moveTo(x + a, low + b); context.lineTo(x + c, low + d); });
        context.stroke();
        context.strokeStyle = "#636363";
        context.lineWidth = 1.1;
        context.stroke();
        context.fillStyle = "#636363";
        context.fillText(n.tag, at, low - 14);
      }
      context.globalAlpha = 1;
      return [at - half, low - tall, at + half, low];
    }

    // ---- Labels. Facing front, each keeps its set place beside its object.
    // Turned, each tries the places around its object and takes the clearest. ----
    const CELL = 6;
    function placeLabels(project, nodes, turned, scale, k, tags) {
      const delta = Math.min(0.1, (performance.now() - lastFrame) / 1000);
      lastFrame = performance.now();
      settling = false;
      let filled = null;
      const still = turned <= 0.002;
      if (live || !still) {
        // How much of the drawing lies under any box, from running totals.
        const columns = Math.ceil(width / CELL) + 1;
        const rows = Math.ceil(height / CELL) + 1;
        const grid = new Float32Array(columns * rows);
        nodes.forEach((n) => {
          if (n.plate || n.shade) return;
          for (let y = Math.max(0, Math.floor(n.y1 / CELL)); y < Math.min(rows - 1, n.y2 / CELL); y++) {
            for (let x = Math.max(0, Math.floor(n.x1 / CELL)); x < Math.min(columns - 1, n.x2 / CELL); x++) grid[(y + 1) * columns + x + 1] = 1;
          }
        });
        for (let y = 1; y < rows; y++) for (let x = 1; x < columns; x++) grid[y * columns + x] += grid[(y - 1) * columns + x] + grid[y * columns + x - 1] - grid[(y - 1) * columns + x - 1];
        filled = (b) => {
          const [x0, y0, x1, y1] = [Math.floor(b[0] / CELL), Math.floor(b[1] / CELL), Math.ceil(b[2] / CELL), Math.ceil(b[3] / CELL)];
          const total = grid[y1 * columns + x1] - grid[y0 * columns + x1] - grid[y1 * columns + x0] + grid[y0 * columns + x0];
          return total / ((x1 - x0) * (y1 - y0));
        };
      }
      // Small and turned, there is room for names only.
      const brief = !L.row && turned > 0.35 && view.zoom < 1.5;
      if (brief !== stage.classList.contains("is-brief")) {
        stage.classList.toggle("is-brief", brief);
        measureLabels();
      }
      // The last view names everything, in smaller type and slimmer columns.
      const pulled = pullBack();
      const all = pulled > 0.4;
      if (all !== stage.classList.contains("is-whole")) {
        stage.classList.toggle("is-whole", all);
        measureLabels();
      }
      const step = stepAt(time);
      // Each area's labels only make room for each other.
      const rests = Object.assign({}, ...(all ? [CLOSING] : [GROUPED[step - 1] || [], GROUPED[step] || []]).map((names) => settle(scale, names, all)));
      const zero = project([0, 0, 0]);
      const placed = [block, ...tags];
      const underButtons = (box) => box[0] < block[2] && box[2] > block[0] && box[1] < block[3] && box[3] > block[1];
      const meets = (box) => placed.some((b) => box[0] < b[2] + 3 && b[0] < box[2] + 3 && box[1] < b[3] + 1 && b[1] < box[3] + 1);
      const inside = (box) => box[0] >= 0 && box[1] >= 0 && box[2] <= width && box[3] <= height;
      const spots = Object.entries(L.names).map(([name, [x, y, z]]) => [name, project([x, y, z])]);
      LABELS.forEach(([name, from, to = 1e9]) => {
        const l = labels[name];
        const [x, y, z, reach] = L.names[name];
        const q = project([x, y, z]);
        // Up close, only the experiment in view is named. The last view has its own names.
        const group = GROUPED.findIndex((g) => g.includes(name));
        const passed = group >= 0 && group < AREAS - 1 ? seg(time, STARTS[group + 1], STARTS[group + 1] + 0.6) : 0;
        const shown = group < 0 ? seg(pulled, 0.6, 1) : (1 - passed) * (1 - seg(pulled, 0, 0.35));
        const opacity = seg(time, from, from + 0.6) * (1 - seg(time, to, to + 0.4)) * shown * (CLEAR ? 1 - seg(view.zoom, ...(STEADY ? [1.2, 1.5] : [1.6, 2.1])) : 1);
        const rest = rests[name];
        const dx = rest ? zero[0] + (rest[0] + rest[2]) / 2 - q[0] : 0;
        const dy = rest ? zero[1] + (rest[1] + rest[3]) / 2 - q[1] : 0;
        const boxAt = (ox, oy) => [q[0] + ox - l.w / 2, q[1] + oy - l.h / 2, q[0] + ox + l.w / 2, q[1] + oy + l.h / 2];
        let best = null;
        // Facing front, a label keeps its resting place while that is free.
        if (still) {
          const b = boxAt(dx, dy);
          const nudge = b[0] < 0 ? -b[0] : Math.min(0, width - 0.5 - b[2]);
          if (rest && b[1] >= 0 && b[3] <= height && Math.abs(nudge) < 24 && !underButtons(b) && !(filled && meets(b))) best = [dx + nudge, dy, -1];
        }
        if (!best && filled && q[0] > 0 && q[0] < width && q[1] > 0 && q[1] < height) {
          let least = Infinity;
          const rings = [0.55, 0.85, 1.15, 1.5, 2];
          times(1 + rings.length * 16, (n) => {
            let ox = dx;
            let oy = dy;
            let cost = 0;
            if (n) {
              const angle = ((n - 1) % 16) * (Math.PI / 8);
              const out = clamp(reach * scale, 26, 90) * rings[Math.floor((n - 1) / 16)] + 6;
              const ux = Math.cos(angle), uy = Math.sin(angle);
              ox = ux * out + (clamp(ux * 1.6, -1, 1) * l.w) / 2;
              oy = uy * out * 0.8 + (clamp(uy * 1.6, -1, 1) * l.h) / 2;
              cost = 1.5 + Math.floor((n - 1) / 16) * 1.2;
            } else if (turned > 0.35) return;
            const b = boxAt(ox, oy);
            if (!inside(b) || meets(b)) return;
            cost += filled(b) * (CLEAR ? 70 : 20) - (n === l.side ? 1.5 : 0);
            // A label nearer to another part than to its own would mislead.
            const gap = ([sx, sy]) => Math.hypot(Math.max(b[0] - sx, 0, sx - b[2]), Math.max(b[1] - sy, 0, sy - b[3]));
            const own = gap(q);
            if (spots.some(([other, at]) => other !== name && gap(at) < own - 4)) cost += 6;
            if (cost < Math.min(least, CLEAR ? 60 : 16)) { least = cost; best = [ox, oy, n]; }
          });
          // It also slides up and down from its object to the first clear space.
          if (CLEAR && !still) times(18, (i) => {
            const n = 100 + i;
            const way = i % 2 ? 1 : -1;
            const ox = clamp(q[0] + (Math.floor(i / 2) - 4) * l.w * 0.2, l.w / 2, width - l.w / 2) - q[0];
            for (let oy = way * l.h; q[1] + oy > 0 && q[1] + oy < height; oy += way * CELL) {
              const b = boxAt(ox, oy);
              if (!inside(b) || meets(b) || filled(b)) continue;
              const cost = 2 + Math.abs(oy) / 30 + Math.abs(ox) / 60 - (n === l.side ? 1.5 : 0);
              if (cost < least) { least = cost; best = [ox, oy, n]; }
              break;
            }
          });
        }
        if (!best || opacity < 0.01) {
          l.seen = false;
          l.e.style.opacity = 0;
          return;
        }
        l.side = best[2];
        const pull = l.seen && filled && !reduceMotion ? 1 - Math.exp(-delta * 9) : 1;
        l.x = lerp(l.x, best[0], pull);
        l.y = lerp(l.y, best[1], pull);
        let b = boxAt(l.x, l.y);
        if (!inside(b) || (filled && meets(b))) {
          l.x = best[0];
          l.y = best[1];
          b = boxAt(l.x, l.y);
        }
        if (Math.hypot(l.x - best[0], l.y - best[1]) > 0.05) settling = true;
        else [l.x, l.y] = best;
        l.seen = true;
        placed.push(b);
        [l.x0, l.y0] = b;
        l.e.style.transform = "translate(" + b[0].toFixed(1) + "px," + b[1].toFixed(1) + "px)";
        l.e.style.opacity = opacity;
      });
    }

    // ---- Connectors. One thin line joins each
    // label to a point on its own object. The point is a place in the model, so it
    // stays on the object however the view moves. ----
    const cuts = (a, b, c, d) => side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0;
    const enters = (a, b, [x0, y0, x1, y1]) => [a, b].some((p) => p[0] > x0 && p[0] < x1 && p[1] > y0 && p[1] < y1)
      || cuts(a, b, [x0, y0], [x1, y1]) || cuts(a, b, [x0, y1], [x1, y0]);
    const span = (path) => path.slice(1).reduce((sum, q, n) => sum + Math.hypot(q[0] - path[n][0], q[1] - path[n][1]), 0);
    function connect(project, solids, inFront) {
      const named = Object.keys(labels).filter((name) => labels[name].seen).map((name) => {
        const l = labels[name];
        const [x, y] = [l.x0, l.y0];
        return { name, l, lines: l.lines.map((b) => [b[0] + x, b[1] + y, b[2] + x, b[3] + y]) };
      });
      Object.values(labels).forEach((l) => { if (!l.seen) l.link = null; });
      const shapes = new Map();
      const shape = (n) => {
        if (!shapes.has(n)) shapes.set(n, outline((n.ball ? [[n.x1, n.y1], [n.x2, n.y1], [n.x2, n.y2], [n.x1, n.y2]] : n.world.map(project))));
        return shapes.get(n);
      };
      // Something else stands between this point and the viewer.
      const hidden = (name, point, p) => solids.some((n) => n.of !== name && p[0] > n.x1 && p[0] < n.x2 && p[1] > n.y1 && p[1] < n.y2
        && inFront(n, { lo: point, hi: point }) === true && nearest(shape(n), p) === p);
      const clear = 4; // the space between the words and the line
      named.forEach((label) => {
        label.ways = L.anchors[label.name].flatMap((point, i) => {
          const p = project(point);
          if (p[0] < 3 || p[1] < 3 || p[0] > width - 3 || p[1] > height - 3) return [];
          let cost = hidden(label.name, point, p) ? 160 : 0;
          if (p[0] > block[0] && p[1] > block[1]) cost += 200;
          return label.lines.flatMap((b, j) => {
            const near = [clamp(p[0], b[0], b[2]), clamp(p[1], b[1], b[3])];
            const middle = (b[1] + b[3]) / 2;
            return [near, [b[0], middle], [b[2], middle], [b[0] + 3, b[1]], [b[2] - 3, b[1]], [b[0] + 3, b[3]], [b[2] - 3, b[3]]].map((q, m) => {
              const d = Math.hypot(p[0] - q[0], p[1] - q[1]);
              const a = d > clear ? [lerp(q[0], p[0], clear / d), lerp(q[1], p[1], clear / d)] : p;
              return { id: [i, j, m].join(), path: [a, p], cost: cost + (d < 14 ? 40 : d) };
            });
          });
        }).sort((a, b) => a.cost - b.cost);
        // The words a path would run through.
        label.meets = (path) => named.filter((o) => o.lines.some((b) => {
          const box = o === label ? b : [b[0] - 3, b[1] - 1, b[2] + 3, b[3] + 1];
          return path.slice(1).some((q, n) => enters(path[n], q, box));
        }));
      });
      // Twice over, so each line also knows the lines chosen after it. A line with
      // words in its way may bend around them, and a turning one keeps its place.
      times(2, () => named.forEach((label) => {
        const others = named.filter((o) => o !== label && o.way).flatMap((o) => o.way.path.slice(1).map((q, n) => [o.way.path[n], q]));
        const crossings = (path) => others.filter(([c, d]) => path.slice(1).some((q, n) => cuts(path[n], q, c, d))).length;
        let least = Infinity;
        label.way = null;
        const consider = (w, path, cost) => {
          const total = cost + crossings(path) * 180 - (live && w.id === label.l.link ? 16 : 0);
          if (total < least) { least = total; label.way = { id: w.id, path }; }
        };
        for (const w of label.ways) {
          if (w.cost - 16 >= least) break;
          w.met = w.met || label.meets(w.path);
          consider(w, w.path, w.cost + w.met.length * 220);
          if (!w.met.length || w.met.includes(label)) continue;
          w.bends = w.bends || w.met.flatMap(({ lines }) => {
            const [x0, y0] = [0, 1].map((n) => Math.min(...lines.map((b) => b[n])) - 6);
            const [x1, y1] = [2, 3].map((n) => Math.max(...lines.map((b) => b[n])) + 6);
            const corners = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
            const turns = corners.flatMap((c, n) => [[c], [c, corners[(n + 1) % 4]], [c, corners[(n + 3) % 4]]]);
            return turns.map((bend) => {
              const path = [w.path[0], ...bend, w.path[1]];
              return { path, cost: w.cost + 14 * bend.length + span(path) - span(w.path) };
            }).filter(({ path }) => path.every(([x, y]) => x > 2 && y > 2 && x < width - 2 && y < height - 2) && !label.meets(path).length);
          });
          w.bends.forEach((bend) => consider(w, bend.path, bend.cost));
        }
      }));
      context.strokeStyle = context.fillStyle = "#8f979a";
      context.lineWidth = 1;
      named.forEach(({ l, way }) => {
        l.link = way && way.id;
        if (!way) return;
        l.path = way.path;
        context.globalAlpha = l.e.style.opacity;
        context.beginPath();
        way.path.forEach((p) => context.lineTo(...p));
        context.stroke();
        const end = way.path[way.path.length - 1];
        context.beginPath();
        context.arc(end[0], end[1], 1.9, 0, Math.PI * 2);
        context.fill();
      });
      context.globalAlpha = 1;
    }

    // The sentence above the drawing. It fades out just before the next one.
    function say() {
      const i = SAY.filter(([from]) => time >= from).length - 1;
      const next = SAY[i + 1] ? SAY[i + 1][0] : Infinity;
      if (line.textContent !== SAY[i][1]) line.textContent = SAY[i][1];
      line.style.opacity = Math.min(1, i ? (time - SAY[i][0]) / 0.25 : 1, (next - time) / 0.2);
    }
    function showStep() {
      if (line) say();
      // The answer takes the place of the last step's text.
      const answered = time >= ANSWER;
      answer.classList.toggle("is-revealed", answered);
      caption.classList.toggle("is-done", answered);
      const step = stepAt(time);
      if (step === shownStep) return;
      shownStep = step;
      caption.style.height = captionHeights[step] + "px";
      captionName.textContent = ended(ticks[step].getAttribute("data-name"));
      captionText.textContent = ticks[step].getAttribute("data-caption");
      position.textContent = step + 1 + " / " + ticks.length;
      ticks.forEach((tick, i) => {
        tick.classList.toggle("is-past", i <= step);
        if (i === step) tick.setAttribute("aria-current", "step");
        else tick.removeAttribute("aria-current");
      });
    }
    const family = getComputedStyle(stage).fontFamily;

    // ---- Clock. One loop, running only while something moves. ----
    let frame = null;
    let last = 0;
    let pointers = {};
    function held() { return Object.keys(pointers).map((k) => pointers[k]); }
    function running() { return playing && visible && (live || !hovering || stopAt < TOTAL); }
    function wake() {
      if (frame !== null) return;
      last = performance.now();
      frame = requestAnimationFrame(tick);
    }
    function tick(now) {
      const delta = clamp((now - last) / 1000, 0, 0.1);
      last = now;
      frame = null;
      if (running()) {
        time += delta;
        if (time >= stopAt) {
          time = stopAt - 0.001;
          setPlaying(false);
        }
      }
      if (opened !== Number(live)) opened = reduceMotion ? Number(live) : clamp(opened + (live ? delta : -delta) / 0.7, 0, 1);
      follow(delta);
      if (glide) {
        glide.progress = Math.min(1, glide.progress + delta / glide.seconds);
        Object.keys(home).forEach((k) => {
          view[k] = lerp(glide.from[k], glide.to[k], ease(glide.progress));
        });
        if (glide.progress === 1) glide = null;
      }
      render();
      if (visible && (running() || glide || settling || following || opened !== Number(live)) && frame === null) frame = requestAnimationFrame(tick);
    }

    // When the film moves on to its next part, the view comes along. The turn is
    // kept, and any closer look or move eases back to the film's own framing,
    // unless the visitor is moving or zooming at that moment.
    function follow(delta) {
      const part = stepAt(time) + (time >= WHOLE ? 1 : 0);
      if (part !== chapter) {
        chapter = part;
        following = live && !glide;
      }
      if (!following || held().length) return;
      const pull = 1 - Math.exp(-delta * 3);
      ["zoom", "panX", "panY"].forEach((key) => { view[key] = lerp(view[key], home[key], pull); });
      if (Math.abs(view.zoom - 1) < 0.002 && Math.hypot(view.panX, view.panY) < 0.3) {
        Object.assign(view, { zoom: 1, panX: 0, panY: 0 });
        following = false;
      }
      stage.classList.toggle("is-near", view.zoom > 1.15);
    }

    function setPlaying(on) {
      playing = on;
      const state = on ? "pause" : time >= TOTAL - 0.01 ? "again" : "play";
      toggle.setAttribute("data-state", state);
      toggle.setAttribute("aria-label", { pause: "Pause", play: "Play", again: "Replay" }[state]);
      wake();
    }
    function still(step) {
      // After the last finished step comes the whole model.
      time = STILLS ? (step < STILLS.length ? STILLS[step] : TOTAL - 0.001) : STARTS[step] + DURATIONS[step] - 0.001;
      setPlaying(false);
      render();
    }
    function goTo(step) {
      autoplayed = true;
      if (reduceMotion || STILLS) return still(step);
      time = STARTS[step];
      stopAt = STARTS[step] + DURATIONS[step]; // a chosen step plays through and stops
      hovering = false;
      setPlaying(true);
    }
    ticks.forEach((tick, i) => {
      tick.addEventListener("mousedown", (e) => { e.preventDefault(); });
      tick.addEventListener("click", () => { goTo(i); });
    });
    toggle.addEventListener("mousedown", (e) => { e.preventDefault(); });
    toggle.addEventListener("click", () => {
      autoplayed = true;
      const ended = time >= TOTAL - 0.01;
      if (reduceMotion) return still(ended ? 0 : stepAt(time) + 1);
      if (!playing && ended) time = 0;
      stopAt = TOTAL;
      setPlaying(!playing);
    });
    controls.addEventListener("mouseenter", () => { hovering = true; });
    controls.addEventListener("mouseleave", () => { hovering = false; wake(); });

    // ---- Interactive mode, entered with the cube. It only moves the camera. The
    // film keeps its own time, so it plays, pauses and jumps as before. ----
    // Close up, a turn goes around whatever is in the middle of the stage, not
    // around the whole model. Any part of the model can be brought to the
    // middle, and the model never leaves the stage.
    function hold(to, change) {
      const middle = [width / 2, height / 2];
      const now = target();
      const loose = clamp((now.zoom - 1) * 2.5 + Math.hypot(now.panX, now.panY) / 80, 0, 1);
      if (loose && (change.yaw !== undefined || change.tilt !== undefined)) {
        const at = lens(to).project(lens(now).ground(middle));
        to.panX += (middle[0] - at[0]) * loose;
        to.panY += (middle[1] - at[1]) * loose;
      }
      // The middle stays on the way from one area to the next, never in the empty
      // space beside it. Zoomed out, the resting view is allowed as well.
      const { project } = lens(to);
      // Only the areas the film has reached count.
      const areas = L.reach.slice(0, stepAt(time) + 1).map((points) => points.map(project));
      const lanes = areas.length < 2 ? areas.map(outline) : areas.slice(1).map((points, i) => outline(areas[i].concat(points)));
      const focus = pullBack() ? areas[1] : areas[areas.length - 1];
      const onto = (shapes, p) => shapes.map((shape) => nearest(shape, p)).reduce((a, b) => (Math.hypot(b[0] - p[0], b[1] - p[1]) < Math.hypot(a[0] - p[0], a[1] - p[1]) ? b : a));
      const home = [middle[0] + to.panX, middle[1] + to.panY];
      const beside = onto(lanes, home);
      const rest = home.map((v, i) => lerp(v, beside[i], clamp((to.zoom - 1) * 2, 0, 1)));
      const at = onto(lanes.concat([outline(focus.concat([rest]))]), middle);
      to.panX += middle[0] - at[0];
      to.panY += middle[1] - at[1];
    }
    function look(change, seconds) {
      const from = Object.assign({}, view);
      const to = Object.assign({}, glide ? glide.to : view, change);
      to.tilt = clamp(to.tilt, -0.35, 0.75);
      if (live) hold(to, change);
      if (change.zoom !== undefined || change.panX !== undefined) following = false;
      if (reduceMotion || !seconds) {
        glide = null;
        view = to;
      } else {
        glide = { from: from, to: to, progress: 0, seconds: seconds };
      }
      wake();
    }
    function target() { return glide ? glide.to : view; }
    // Zooms around a point on the stage, so what is under it stays put.
    function zoomBy(factor, x, y, seconds) {
      const base = target();
      const zoom = clamp(base.zoom * factor, 0.6, closest());
      const f = zoom / base.zoom;
      stage.classList.toggle("is-near", zoom > 1.15);
      look({ zoom: zoom, panX: (x - width / 2) * (1 - f) + base.panX * f, panY: (y - height / 2) * (1 - f) + base.panY * f }, seconds);
    }
    function setLive(on) {
      if (live === on) return;
      live = on;
      stage.classList.toggle("is-live", on);
      stage.tabIndex = on ? 0 : -1;
      cube.setAttribute("aria-pressed", String(on));
      if (!on && document.activeElement === resetButton) cube.focus({ preventScroll: true });
      resetButton.hidden = !on;
      pointers = {};
      stage.classList.remove("is-held", "is-near");
      layout();
      if (on) {
        autoplayed = true;
        // One slow turn shows what the cube does. Any gesture takes over.
        // Before the film ends, the view stays exactly as it is.
        if (!reduceMotion && pullBack() === 1) look({ yaw: view.yaw + Math.PI * 2 }, 14);
        wake();
      } else {
        // Unwind whole turns first, so the way back is never over half a turn.
        view.yaw = wrap(view.yaw);
        glide = null;
        look(home, 0.7);
      }
    }
    // Stops a move where it is.
    function halt() { glide = null; }
    cube.addEventListener("click", () => { setLive(!live); });
    resetButton.addEventListener("click", () => { setLive(false); });
    document.addEventListener("pointerdown", (e) => { if (live && !film.contains(e.target)) setLive(false); });

    frameBox.addEventListener("keydown", (e) => {
      if (!live || e.ctrlKey || e.metaKey || e.altKey) return;
      const arrow = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
      if (arrow && e.shiftKey) {
        look({ panX: target().panX + arrow[0] * 40, panY: target().panY + arrow[1] * 40 }, 0.2);
      } else if (arrow) {
        look({ yaw: (glide && glide.seconds > 1 ? view : target()).yaw - arrow[0] * 0.26, tilt: target().tilt - arrow[1] * 0.12 }, 0.2);
      } else if (e.key === "+" || e.key === "=") zoomBy(1.35, width / 2, height / 2, 0.25);
      else if (e.key === "-") zoomBy(1 / 1.35, width / 2, height / 2, 0.25);
      else if (e.key === "0" || e.key === "Escape") setLive(false);
      else return;
      e.preventDefault();
    });

    // Close up, a mouse drag moves across the model at the same zoom. Further
    // out it turns the model. Shift or the right button does the other one. One
    // finger always turns, and two fingers move.
    const isNear = () => target().zoom > 1.15;
    const moves = (e) => (e.pointerType !== "touch" && isNear()) !== (e.shiftKey || e.buttons === 2 || e.buttons === 4);
    stage.addEventListener("mousedown", (e) => { if (live) e.preventDefault(); });
    stage.addEventListener("pointerdown", (e) => {
      if (!live) return;
      halt();
      pointers[e.pointerId] = { x: e.clientX, y: e.clientY };
      stage.setPointerCapture(e.pointerId);
      stage.classList.add("is-held");
    });
    stage.addEventListener("pointermove", (e) => {
      const p = pointers[e.pointerId];
      if (!p) return;
      const dx = e.clientX - p.x;
      const dy = e.clientY - p.y;
      const before = held().map((q) => { return { x: q.x, y: q.y }; });
      p.x = e.clientX;
      p.y = e.clientY;
      const after = held();
      if (after.length >= 2) {
        const gap = (l) => Math.max(10, Math.hypot(l[0].x - l[1].x, l[0].y - l[1].y));
        const area = stage.getBoundingClientRect();
        zoomBy(gap(after) / gap(before), (after[0].x + after[1].x) / 2 - area.left, (after[0].y + after[1].y) / 2 - area.top, 0);
        look({ panX: view.panX + dx / 2, panY: view.panY + dy / 2 }, 0);
      } else if (moves(e)) {
        look({ panX: view.panX + dx, panY: view.panY + dy }, 0);
      } else {
        look({ yaw: view.yaw - dx * 0.0095, tilt: view.tilt + dy * 0.006 }, 0);
      }
    });
    function release(e) {
      delete pointers[e.pointerId];
      if (!held().length) stage.classList.remove("is-held");
    }
    stage.addEventListener("pointerup", release);
    stage.addEventListener("pointercancel", release);
    stage.addEventListener("contextmenu", (e) => { if (live) e.preventDefault(); });
    // One finger up or down still scrolls the page. Two fingers never do.
    stage.addEventListener("touchmove", (e) => {
      if (live && e.touches.length > 1) e.preventDefault();
    }, { passive: false });
    // The wheel zooms, and at either limit it scrolls the page again. With Shift,
    // or when a trackpad swipe starts sideways close up, it moves instead, and
    // keeps moving until the swipe ends.
    let swiped = 0;
    stage.addEventListener("wheel", (e) => {
      if (!live) return;
      const zoom = target().zoom;
      const sideways = !e.ctrlKey && (e.shiftKey || (isNear() && (e.timeStamp - swiped < 180 || Math.abs(e.deltaX) > Math.abs(e.deltaY))));
      if (!e.ctrlKey && !sideways && ((e.deltaY > 0 && zoom <= 0.6) || (e.deltaY < 0 && zoom >= closest()))) return;
      e.preventDefault();
      halt();
      if (sideways) {
        swiped = e.timeStamp;
        return look(e.shiftKey ? { panX: view.panX - (e.deltaX || e.deltaY) } : { panX: view.panX - e.deltaX, panY: view.panY - e.deltaY }, 0);
      }
      const area = stage.getBoundingClientRect();
      zoomBy(Math.exp(-clamp(e.deltaY, -60, 60) * (e.ctrlKey ? 0.008 : 0.003)), e.clientX - area.left, e.clientY - area.top, 0);
    }, { passive: false });

    // ---- Start ----
    layout();
    if (reduceMotion) time = TOTAL - 0.001;
    setPlaying(false);
    render();
    // The height follows the film, so only a new width or window counts.
    new ResizeObserver(() => { if (stage.clientWidth !== width) { layout(); wake(); } }).observe(stage);
    window.addEventListener("resize", () => { layout(); wake(); });
    if (document.fonts) {
      Promise.all([400, 500, 700].map((w) => document.fonts.load(w + " 16px " + family))).then(() => { layout(); wake(); });
    }

    // Plays once by itself when a fifth of the film is in view, like the
    // project films, and nothing is drawn while it is out of view.
    new IntersectionObserver((entries) => {
      visible = entries[entries.length - 1].intersectionRatio >= 0.2;
      if (visible && !autoplayed && !reduceMotion) {
        autoplayed = true;
        setPlaying(true);
      }
      if (visible) wake();
      else setLive(false);
    }, { threshold: [0, 0.2] }).observe(film);
  }

  window.careerFilm = {
    tools: { clamp, lerp, ease, seg, times, mix, random, part, along, rect, stroke, text, circle, ring, box, column, kept },
    play: (story) => document.querySelectorAll("[data-career-film]").forEach((film) => setup(film, story)),
  };
})();
