(function () {
  // One 3D scene in three beats. 120 made-up healthcare providers look like a
  // single cloud from the front. With their depth restored they form three
  // groups, and turning the view shows that one provider sits apart from its
  // own group. Each row is one provider, as across, towards the viewer, up.
  // The first row is the provider the film follows.
  var POINTS = [
    [-0.02, 4.6, 0.38], [-0.8, 1.97, -0.03], [-0.17, 1.97, -0.3], [-0.09, 2.24, 0.13], [-0.97, 1.65, -0.45], [-0.16, 1.5, -0.66],
    [-0.31, 1.74, 0.12], [0.58, 2, -0.67], [-0.48, 2.03, -0.37], [-0.77, 2.52, 0.53], [0.68, 1.88, 0.91], [-0.47, 1.24, 0.36],
    [0.08, 1.47, -0.48], [-0.04, 1.72, 0.16], [-0.77, 1.69, 0.02], [-1.12, 1.88, -0.23], [0.89, 1.44, 0.45], [0.63, 2.26, -0.37],
    [-1, 2.27, 0.43], [-0.59, 2.2, 0.87], [0.4, 1.59, -0.21], [0.17, 2.55, 0.39], [-0.56, 1.32, 0.67], [0.63, 2.48, 0.44],
    [0.29, 2.75, 0.23], [0.68, 2.34, 0.69], [-0.55, 2.58, -0.33], [0.5, 2.6, -0.24], [-0.39, 2.09, 0.36], [-0.26, 2.42, 0.27],
    [-0.08, 2.23, -0.31], [-0.72, 2.26, -0.34], [0.3, 2.51, -0.04], [0.12, 2.09, -0.04], [0.32, 1.3, 0.83], [1.17, 1.98, 0.34],
    [0.49, 2.48, -0.98], [0.24, 2.76, 0.75], [0.08, 2.16, 0.62], [0.95, 2.33, 0.69], [-1.08, -2.63, -0.05], [-0.8, -2.57, 0.81],
    [-1.39, -1.41, -0.36], [-0.9, -1.2, 0.47], [-1.06, -1.81, -0.32], [-1.45, -2.96, 0.26], [-2.35, -1.89, 0.64], [-2, -1.94, -1],
    [-0.89, -2.99, 0.63], [-1.21, -1.92, 0.99], [-1.22, -2.94, 1.43], [-2.34, -1.58, 0.85], [-1.63, -2.2, -0.3], [-2.37, -3.17, -0.28],
    [-1.79, -2.41, 0.73], [-1.43, -2.19, 1.21], [-1.52, -2.43, -0.53], [-1.31, -2.45, 0.58], [-1.8, -2.23, 1.3], [-2.16, -1.86, -0.32],
    [-2.52, -2.15, 0.92], [-1.46, -3.43, 0.44], [-1.46, -2.87, 1.03], [-0.96, -2.84, -1], [-2.21, -1.96, 1.35], [-1.86, -1.61, 0.36],
    [-2.02, -1.01, -0.37], [-1.16, -2.12, -0.87], [-0.47, -1.9, 0.37], [-2.49, -1.51, -0.21], [-1.97, -3.58, 0.12], [-2.38, -0.95, 0.03],
    [-1.92, -1.73, -0.52], [-0.71, -2.53, -0.34], [-2.14, -2.19, 0.05], [-2.87, -1.54, -0.15], [-1.31, -3.03, -0.38], [-1.56, -1.41, 0.26],
    [-1.99, -3.23, 0.81], [-1.84, -3.06, 0.38], [-0.38, -1.68, -0.17], [1.91, -1.9, -0.65], [0.84, -1.56, -0.43], [1.05, -2.88, -0.02],
    [2.64, -1.82, -0.05], [1.26, -2.13, -1.31], [0.88, -1.97, 0.63], [1.83, -2.25, 0.66], [2.17, -1.23, -1.12], [1.89, -2.01, -0.94],
    [0.74, -2.96, -0.61], [1.04, -0.85, 0.44], [2.18, -1.87, 0.95], [1.49, -2.53, 0.88], [1.53, -2.37, -0.3], [2.53, -2.67, -0.78],
    [0.37, -1.8, -0.38], [1.15, -1.39, 0.91], [1.15, -2.76, -0.62], [1.3, -1.12, -0.67], [1.94, -1.52, -0.96], [1, -0.71, -0.08],
    [2.91, -1.66, -0.18], [0.66, -1.19, -0.75], [2.06, -1.7, 0.34], [1.92, -0.86, -0.19], [1.15, -1.6, 0.38], [0.92, -1.94, -0.26],
    [1.9, -1.35, 0.13], [1.99, -2.42, -0.81], [1.86, -1.33, -0.25], [1.08, -1.69, -1.01], [1.28, -2.42, -0.03], [1.54, -1.57, -1.14],
    [1.86, -2.72, -0.09], [1.58, -1.78, 0.42], [2.34, -1.1, 0.03], [1.56, -1.15, -1.36], [1.56, -1.89, 0.02], [1.87, -1.94, 0.45],
  ];
  var GROUPS = [[0, 40], [40, 81], [81, 120]]; // the followed provider is in the first
  var TYPICAL = [4, 29, 39]; // ordinary members of the same group
  var NEAREST = 5;

  var DURATIONS = [4.5, 6.5, 8.5];
  var STARTS = [0, 4.5, 11];
  var TOTAL = 19.5;
  var DEGREE = Math.PI / 180;
  var ORBIT = 8; // degrees a second, kept up for as long as the last step holds
  var TILT = 0.3;
  var EYE = 17; // how far away the camera stands
  var FLOOR = 3.1;
  var LOW = -2.2;

  var PAPER = [250, 249, 246];
  var NEUTRAL = [140, 147, 149];
  var SHADES = [[104, 111, 114], [160, 167, 169], [182, 187, 188]];
  var TEAL = [31, 111, 115];
  var RED = [168, 68, 62];

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function lerp(a, b, p) { return a + (b - a) * p; }
  function ease(p) { return p * p * (3 - 2 * p); }
  function seg(t, from, to) { return ease(clamp((t - from) / (to - from), 0, 1)); }
  function mix(a, b, p) { return a.map(function (v, i) { return lerp(v, b[i], p); }); }
  function rgb(c) { return "rgb(" + c.map(Math.round).join(",") + ")"; }
  function times(n, fn) { var out = []; for (var i = 0; i < n; i++) out.push(fn(i)); return out; }
  function gap(a, b) { return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]); }

  // The nearest neighbours that Local Outlier Factor compares, in true 3D
  // distance and within the group.
  var FOCUS = [0].concat(TYPICAL);
  var LINKS = FOCUS.map(function (i) {
    return times(GROUPS[0][1], function (j) { return j; })
      .filter(function (j) { return j !== i; })
      .sort(function (j, k) { return gap(POINTS[i], POINTS[j]) - gap(POINTS[i], POINTS[k]); })
      .slice(0, NEAREST);
  });
  var CENTRE = [0, 1, 2].map(function (k) {
    return POINTS.slice(1, GROUPS[0][1]).reduce(function (s, p) { return s + p[k]; }, 0) / (GROUPS[0][1] - 1);
  });
  var SPREAD = Math.max.apply(null, POINTS.slice(1, GROUPS[0][1]).map(function (p) { return gap(p, CENTRE); }));
  function groupOf(i) { return i < GROUPS[0][1] ? 0 : i < GROUPS[1][1] ? 1 : 2; }

  function setup(film) {
    var stage = film.querySelector("[data-career-stage]");
    var svg = film.querySelector("[data-career-svg]");
    var hint = film.querySelector("[data-career-hint]");
    var corner = film.querySelector("[data-career-corner]");
    var controls = film.querySelector("[data-career-controls]");
    var toggle = film.querySelector("[data-career-toggle]");
    var ticks = Array.prototype.slice.call(film.querySelectorAll("[data-career-tick]"));
    var caption = film.querySelector("[data-career-text]");
    var position = film.querySelector("[data-career-position]");
    var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    var width = 1;
    var height = 1;
    var unit = 1;
    var blocks = []; // the corner buttons and the hint, which labels avoid
    var time = 0; // runs on past TOTAL while the last step holds and orbits
    var playing = false;
    var stopAt = Infinity; // set when one step is chosen by its segment
    var hovering = false;
    var visible = false;
    var autoplayed = false;
    var touched = false;
    var shownStep = -1;
    var home = { yaw: 0, tilt: 0, zoom: 1, panX: 0, panY: 0 };
    var view = Object.assign({}, home);
    var glide = null; // an eased camera move started by a button or key

    // ---- The drawing, built once and then only moved. ----
    function make(name, className) {
      var e = document.createElementNS("http://www.w3.org/2000/svg", name);
      e.setAttribute("class", className);
      svg.appendChild(e);
      return e;
    }
    function set(e, values) { Object.keys(values).forEach(function (k) { e.setAttribute(k, values[k]); }); }
    function show(e, opacity) {
      e.setAttribute("visibility", opacity > 0.01 ? "visible" : "hidden");
      e.setAttribute("opacity", Math.round(opacity * 100) / 100);
    }
    var grid = times(10, function () { return make("line", "case-grid"); });
    var links = LINKS.map(function (_, k) { return times(NEAREST, function () { return make("line", k ? "case-link" : "case-link is-followed"); }); });
    var dots = POINTS.map(function () { return make("circle", "case-dot"); });
    var ring = make("circle", "case-ring");

    var labels = {};
    film.querySelectorAll("[data-career-label]").forEach(function (e) {
      labels[e.getAttribute("data-career-label")] = { e: e, w: 0, h: 0, side: -1, angle: 0, out: 0, seen: false };
    });

    function layout() {
      width = stage.clientWidth;
      height = stage.clientHeight;
      svg.setAttribute("viewBox", "0 0 " + width + " " + height);
      unit = Math.min((width - 12) / 10.4, (height - 72) / 7.6);
      Object.keys(labels).forEach(function (k) {
        labels[k].w = labels[k].e.offsetWidth;
        labels[k].h = labels[k].e.offsetHeight;
      });
      var area = stage.getBoundingClientRect();
      blocks = [corner, hint].map(function (e) {
        var r = e.getBoundingClientRect();
        return [r.left - area.left, r.top - area.top, r.right - area.left, r.bottom - area.top];
      });
    }

    function stepAt(t) { return t < STARTS[1] ? 0 : t < STARTS[2] ? 1 : 2; }

    var lastFrame = 0;
    var settling = false;
    function render() {
      var turning = clamp((time - STARTS[1]) / DURATIONS[1], 0, 1);
      var after = Math.max(0, time - STARTS[2]);
      var closer = seg(after, 0.2, 3.2);
      // Before step 2 the depth is folded flat, which is exactly what the
      // front view shows. Restoring it changes nothing seen from the front.
      var depth = seg(time, STARTS[1] + 0.2, STARTS[1] + 3.6);
      var yaw = (20 * Math.pow(turning, 2.6) + ORBIT * after + 28 * closer) * DEGREE + view.yaw;
      var tilt = clamp(TILT * depth + view.tilt, -0.1, 1.45);
      var scale = unit * lerp(lerp(1.5, 1.15, seg(time, STARTS[1], STARTS[1] + 3)), 1.75, closer) * view.zoom;
      var at = [CENTRE[0] * closer, 3 * closer, CENTRE[2] * closer];
      var cy = Math.cos(yaw), sy = Math.sin(yaw), ct = Math.cos(tilt), st = Math.sin(tilt);
      function project(p) {
        var x = p[0] - at[0], y = p[1] * depth - at[1], z = p[2] - at[2];
        var back = x * sy + y * cy;
        var near = back * ct + z * st;
        var size = EYE / Math.max(4, EYE - near * depth);
        return [width / 2 + view.panX + (x * cy - y * sy) * scale * size, height / 2 - 12 + view.panY + (back * st - z * ct) * scale * size, near, size];
      }
      // Things fade out before the edge of the stage and the buttons on it.
      function inside(q, r) {
        var room = Math.min(q[0], width - q[0], q[1], height - q[1]);
        blocks.forEach(function (b, i) {
          if (i && (touched || playing)) return;
          room = Math.min(room, away(b, q));
        });
        return clamp((room - r) / 18, 0, 1);
      }
      function away(b, q) { return Math.hypot(Math.max(b[0] - q[0], 0, q[0] - b[2]), Math.max(b[1] - q[1], 0, q[1] - b[3])); }
      function line(e, a, b, opacity) {
        set(e, { x1: a[0].toFixed(2), y1: a[1].toFixed(2), x2: b[0].toFixed(2), y2: b[1].toFixed(2) });
        show(e, opacity);
      }

      var floor = seg(time, STARTS[1] + 1, STARTS[1] + 2.6) * (1 - seg(after, 0.1, 1.2));
      times(5, function (i) {
        var v = -FLOOR + (i * FLOOR) / 2;
        line(grid[i], project([v, -FLOOR, LOW]), project([v, FLOOR, LOW]), floor);
        line(grid[i + 5], project([-FLOOR, v, LOW]), project([FLOOR, v, LOW]), floor);
      });

      var grouped = seg(time, STARTS[1] + 1.4, STARTS[1] + 3.4);
      var typical = seg(after, 2.8, 3.8);
      var followed = seg(after, 3.4, 4.4);
      var apart = seg(after, 3.6, 4.6);
      var spots = POINTS.map(project);
      var size = clamp(scale * 0.082, 2.6, 7);
      var solid = [];

      FOCUS.forEach(function (i, k) {
        var show = k ? typical : followed;
        LINKS[k].forEach(function (j, n) {
          var a = spots[i];
          var b = [lerp(a[0], spots[j][0], show), lerp(a[1], spots[j][1], show)];
          line(links[k][n], a, b, show * Math.min(inside(a, 0), inside(spots[j], 0)));
          if (show > 0.05 && !k) [0.25, 0.4, 0.55, 0.7].forEach(function (m) { solid.push([lerp(a[0], b[0], m), lerp(a[1], b[1], m), 1, 2]); });
        });
      });

      // Far providers first. Depth softens them and makes them smaller.
      var mark = mix(mix(NEUTRAL, TEAL, grouped), RED, apart);
      spots.map(function (_, i) { return i; }).sort(function (i, j) { return spots[i][2] - spots[j][2]; }).forEach(function (i, order) {
        var q = spots[i];
        var g = groupOf(i);
        var color = i ? mix(NEUTRAL, TYPICAL.indexOf(i) < 0 ? SHADES[g] : mix(SHADES[g], [52, 58, 60], typical), grouped) : mark;
        var soft = i ? clamp(0.5 - q[2] / 10, 0, 1) * 0.5 * depth : 0;
        var r = size * q[3] * (i ? 1 : 1.3) * seg(time, 0.1 + (i % 23) * 0.05, 0.7 + (i % 23) * 0.05);
        var opacity = inside(q, r) * (g ? 1 - closer * (0.75 + 0.25 * seg(q[2], 0.5, 2.5)) : 1);
        set(dots[order], { cx: q[0].toFixed(2), cy: q[1].toFixed(2), r: Math.max(0, r).toFixed(2), fill: rgb(mix(color, PAPER, soft)), "data-i": i });
        show(dots[order], opacity);
        if (opacity > 0.3) solid.push([q[0], q[1], r, i ? 5 : 60]);
      });
      var halo = size * spots[0][3] * 1.3 + 4 + 2 * apart;
      set(ring, { cx: spots[0][0].toFixed(2), cy: spots[0][1].toFixed(2), r: halo.toFixed(2), stroke: rgb(mix([66, 72, 75], mark, grouped)) });
      show(ring, seg(time, 1.6, 2.2) * inside(spots[0], halo));

      // ---- Labels. Each tries the places around what it names and takes the
      // clearest, keeping the one it has unless another is clearly better. ----
      var placed = blocks.slice();
      var delta = Math.min(0.1, (performance.now() - lastFrame) / 1000);
      lastFrame = performance.now();
      settling = false;
      // The label's box, touching a circle of this size around a point.
      function beside(l, q, angle, out) {
        var ux = Math.cos(angle), uy = Math.sin(angle);
        var x = q[0] + ux * out + clamp(ux * 1.6, -1, 1) * (l.w / 2);
        var y = q[1] + uy * out + clamp(uy * 1.6, -1, 1) * (l.h / 2);
        return [x - l.w / 2, y - l.h / 2, x + l.w / 2, y + l.h / 2];
      }
      function place(l, q, radius, opacity, prefer, rival) {
        var best = Infinity;
        var spot = null;
        if (opacity > 0.01 && inside(q, 0) > 0.3) {
          times(48, function (n) {
            var turn = Math.ceil((n % 16) / 2);
            var angle = prefer + ((n % 2 ? 1 : -1) * turn * Math.PI) / 8;
            var out = radius + 6 + Math.floor(n / 16) * 12;
            var box = beside(l, q, angle, out);
            if (box[0] < 6 || box[1] < 4 || box[2] > width - 6 || box[3] > height - 4) return;
            var cost = turn * 0.5 + Math.floor(n / 16) * 2 + (n === l.side ? -4 : 0);
            placed.forEach(function (b) { if (box[0] < b[2] + 4 && b[0] < box[2] + 4 && box[1] < b[3] + 2 && b[1] < box[3] + 2) cost += 1000; });
            solid.forEach(function (d) { if (away(box, d) < d[2] + 1) cost += d[3]; });
            if (rival && Math.max(0, away(box, rival) - rival[2]) < Math.max(0, away(box, q) - radius) + 2) cost += 30;
            if (cost < best) { best = cost; spot = [angle, out, box, n]; }
          });
        }
        if (!spot || best >= 1000) {
          l.seen = false;
          l.e.style.opacity = 0;
          return;
        }
        l.side = spot[3];
        // It slides around the point, never across it, and jumps only if the
        // way round would take it over another label.
        var pull = l.seen && !reduceMotion ? 1 - Math.exp(-delta * 6) : 1;
        var angle = l.angle + Math.atan2(Math.sin(spot[0] - l.angle), Math.cos(spot[0] - l.angle)) * pull;
        var out = lerp(l.out, spot[1], pull);
        var box = beside(l, q, angle, out);
        if (box[0] < 2 || box[1] < 2 || box[2] > width - 2 || box[3] > height - 2 || placed.some(function (b) { return box[0] < b[2] + 2 && b[0] < box[2] + 2 && box[1] < b[3] && b[1] < box[3]; })) {
          angle = spot[0];
          out = spot[1];
          box = spot[2];
        }
        if (Math.hypot(Math.sin((angle - spot[0]) / 2), (out - spot[1]) / 50) > 0.004) settling = true;
        placed.push(box);
        l.angle = angle;
        l.out = out;
        l.seen = true;
        l.e.style.transform = "translate(" + box[0].toFixed(1) + "px," + box[1].toFixed(1) + "px)";
        l.e.style.opacity = opacity;
      }
      var peers = project(CENTRE);
      var round = SPREAD * scale * peers[3];
      var outward = Math.atan2(spots[0][1] - peers[1], spots[0][0] - peers[0]);
      var typicalSpot = [0, 1].map(function (k) { return TYPICAL.reduce(function (s, i) { return s + spots[i][k]; }, 0) / TYPICAL.length; });
      place(labels.finding, spots[0], halo, apart, outward, null);
      place(labels.provider, spots[0], halo, seg(time, 1.8, 2.4) * (1 - seg(after, 2.6, 3.2)), -Math.PI / 2, null);
      place(labels.typical, typicalSpot, round * 0.9, typical, outward + Math.PI, spots[0].slice(0, 2).concat(halo));
      place(labels.group, peers, round, grouped * (1 - seg(after, 1.8, 2.6)), Math.PI / 2, null);

      hint.style.opacity = touched || playing ? 0 : 1;
      var step = stepAt(time);
      if (step !== shownStep) {
        shownStep = step;
        caption.textContent = ticks[step].getAttribute("data-caption");
        position.textContent = step + 1 + " / " + ticks.length;
        ticks.forEach(function (tick, i) {
          tick.classList.toggle("is-past", i <= step);
          if (i === step) tick.setAttribute("aria-current", "step");
          else tick.removeAttribute("aria-current");
        });
      }
    }

    // ---- Clock. One loop, running only while something moves. ----
    var frame = null;
    var last = 0;
    var pointers = {};
    function held() { return Object.keys(pointers).map(function (k) { return pointers[k]; }); }
    function running() { return playing && visible && (!hovering || stopAt < Infinity); }
    function wake() {
      if (frame !== null) return;
      last = performance.now();
      frame = requestAnimationFrame(tick);
    }
    function tick(now) {
      var delta = clamp((now - last) / 1000, 0, 0.1);
      last = now;
      frame = null;
      // A hand on the drawing holds the final orbit still.
      if (running() && !(time >= TOTAL && held().length)) {
        time += delta;
        if (time >= stopAt) {
          time = stopAt - 0.001;
          setPlaying(false);
        }
      }
      if (glide) {
        glide.progress = Math.min(1, glide.progress + delta / glide.seconds);
        Object.keys(home).forEach(function (k) { view[k] = lerp(glide.from[k], glide.to[k], ease(glide.progress)); });
        if (glide.progress === 1) glide = null;
      }
      render();
      if (visible && (running() || glide || settling)) frame = requestAnimationFrame(tick);
    }

    function setPlaying(on) {
      playing = on;
      var state = on ? "pause" : time >= TOTAL - 0.01 ? "again" : "play";
      toggle.setAttribute("data-state", state);
      toggle.setAttribute("aria-label", { pause: "Pause", play: "Play", again: "Replay" }[state]);
      wake();
    }
    function still(step) {
      time = STARTS[step] + DURATIONS[step] - 0.001;
      setPlaying(false);
      render();
    }
    function goTo(step) {
      autoplayed = true;
      if (reduceMotion) return still(step);
      time = STARTS[step];
      // A chosen step plays through and stops. The last one goes on turning.
      stopAt = step < ticks.length - 1 ? STARTS[step + 1] : Infinity;
      hovering = false;
      setPlaying(true);
    }
    ticks.forEach(function (tick, i) {
      tick.addEventListener("mousedown", function (e) { e.preventDefault(); });
      tick.addEventListener("click", function () { goTo(i); });
    });
    toggle.addEventListener("mousedown", function (e) { e.preventDefault(); });
    toggle.addEventListener("click", function () {
      autoplayed = true;
      var ended = time >= TOTAL - 0.01;
      if (reduceMotion) return still(ended ? 0 : stepAt(time) + 1);
      if (!playing && ended) time = 0;
      stopAt = Infinity;
      setPlaying(!playing);
    });
    controls.addEventListener("mouseenter", function () { hovering = true; });
    controls.addEventListener("mouseleave", function () { hovering = false; wake(); });

    // ---- Camera ----
    function look(change, seconds) {
      var from = Object.assign({}, view);
      var to = Object.assign({}, glide ? glide.to : view, change);
      to.zoom = clamp(to.zoom, 0.5, 5);
      to.tilt = clamp(to.tilt, -0.1 - TILT, 1.45 - TILT);
      touched = true;
      if (reduceMotion || !seconds) {
        glide = null;
        view = to;
      } else {
        glide = { from: from, to: to, progress: 0, seconds: seconds };
      }
      wake();
    }
    // Zooms around a point on the stage, so what is under it stays put.
    function zoomBy(factor, x, y, seconds) {
      var base = glide ? glide.to : view;
      var zoom = clamp(base.zoom * factor, 0.5, 5);
      var f = zoom / base.zoom;
      look({ zoom: zoom, panX: (x - width / 2) * (1 - f) + base.panX * f, panY: (y - height / 2) * (1 - f) + base.panY * f }, seconds);
    }
    function reset() {
      // Unwind whole turns first, so the way back is never more than half a turn.
      view.yaw = Math.atan2(Math.sin(view.yaw), Math.cos(view.yaw));
      glide = null;
      look(home, 0.6);
    }
    function target() { return glide ? glide.to : view; }

    function turn() { look({ yaw: target().yaw + (reduceMotion ? Math.PI / 4 : Math.PI * 2) }, 9); }
    film.querySelector('[data-career-view="turn"]').addEventListener("click", turn);
    film.querySelector('[data-career-view="reset"]').addEventListener("click", reset);

    stage.addEventListener("keydown", function (e) {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      var arrow = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
      if (arrow && e.shiftKey) {
        look({ panX: target().panX + arrow[0] * 40, panY: target().panY + arrow[1] * 40 }, 0.2);
      } else if (arrow) {
        look({ yaw: target().yaw - arrow[0] * 0.26, tilt: target().tilt - arrow[1] * 0.12 }, 0.2);
      } else if (e.key === "+" || e.key === "=") zoomBy(1.35, width / 2, height / 2, 0.25);
      else if (e.key === "-") zoomBy(1 / 1.35, width / 2, height / 2, 0.25);
      else if (e.key === "0") reset();
      else return;
      e.preventDefault();
    });

    stage.addEventListener("pointerdown", function (e) {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      glide = null;
      pointers[e.pointerId] = { x: e.clientX, y: e.clientY };
      stage.setPointerCapture(e.pointerId);
      stage.classList.add("is-held");
    });
    stage.addEventListener("pointermove", function (e) {
      var p = pointers[e.pointerId];
      if (!p) return;
      var dx = e.clientX - p.x;
      var dy = e.clientY - p.y;
      var before = held().map(function (q) { return { x: q.x, y: q.y }; });
      p.x = e.clientX;
      p.y = e.clientY;
      var after = held();
      if (after.length >= 2) {
        var gap = function (l) { return Math.max(10, Math.hypot(l[0].x - l[1].x, l[0].y - l[1].y)); };
        var area = stage.getBoundingClientRect();
        zoomBy(gap(after) / gap(before), (after[0].x + after[1].x) / 2 - area.left, (after[0].y + after[1].y) / 2 - area.top, 0);
        look({ panX: view.panX + dx / 2, panY: view.panY + dy / 2 }, 0);
      } else if (e.shiftKey) {
        look({ panX: view.panX + dx, panY: view.panY + dy }, 0);
      } else {
        look({ yaw: view.yaw - dx * 0.0095, tilt: view.tilt + (e.pointerType === "touch" ? 0 : dy * 0.006) }, 0);
      }
    });
    function release(e) {
      delete pointers[e.pointerId];
      if (!held().length) stage.classList.remove("is-held");
      wake();
    }
    stage.addEventListener("pointerup", release);
    stage.addEventListener("pointercancel", release);
    // One finger up or down still scrolls the page. Two fingers never do.
    stage.addEventListener("touchmove", function (e) {
      if (e.touches.length > 1) e.preventDefault();
    }, { passive: false });
    // Only a pinch, or the wheel with Ctrl or Cmd, zooms.
    stage.addEventListener("wheel", function (e) {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      var area = stage.getBoundingClientRect();
      zoomBy(Math.exp(-clamp(e.deltaY, -60, 60) * 0.008), e.clientX - area.left, e.clientY - area.top, 0);
    }, { passive: false });


    // ---- Start ----
    layout();
    if (reduceMotion) time = TOTAL - 0.001;
    setPlaying(false);
    render();
    new ResizeObserver(function () { layout(); wake(); }).observe(stage);
    if (document.fonts) document.fonts.ready.then(function () { layout(); wake(); });

    // Plays once by itself when a fifth of the film is in view, like the
    // project films, and nothing is drawn while it is out of view.
    new IntersectionObserver(function (entries) {
      visible = entries[entries.length - 1].intersectionRatio >= 0.2;
      if (visible && !autoplayed && !reduceMotion) {
        autoplayed = true;
        setPlaying(true);
      }
      if (visible) wake();
    }, { threshold: [0, 0.2] }).observe(film);
  }

  document.querySelectorAll("[data-career-film]").forEach(setup);
})();
