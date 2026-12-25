(function () {
  // One explorable model of healthcare payment integrity, in five levels.
  // The drawing is a function of the time in seconds, so scrubbing, pausing
  // and turning the camera never get out of step. Shapes are real 3D solids
  // drawn at the screen's own pixel density. All data here is synthetic.

  var DURATIONS = [7, 10, 9.5, 11, 9.5, 7];
  var TOTAL = DURATIONS.reduce(function (a, b) { return a + b; }, 0);
  var STARTS = DURATIONS.map(function (_, i) {
    return DURATIONS.slice(0, i).reduce(function (a, b) { return a + b; }, 0);
  });
  var LEVELS = 5;
  var YAW = Math.PI / 4;
  var TILT = 0.52;

  var PAPER = [253, 252, 249];
  var STONE = [245, 244, 240];
  var GREY = [221, 223, 222];
  var SLATE = [168, 174, 175];
  var GRAPHITE = [92, 99, 102];
  var TEAL = [70, 146, 148];
  var INK = "#5c6366";
  var FAINT = "#b4babb";
  var ACCENT = "#1f6f73";

  // ---- Numbers ----
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function lerp(a, b, p) { return a + (b - a) * p; }
  function ease(p) { return p * p * (3 - 2 * p); }
  function seg(t, from, to) { return ease(clamp((t - from) / (to - from), 0, 1)); }
  function mix3(a, b, p) { return [lerp(a[0], b[0], p), lerp(a[1], b[1], p), lerp(a[2], b[2], p)]; }
  function times(n, fn) { var out = []; for (var i = 0; i < n; i++) out.push(fn(i)); return out; }

  // ---- Flat drawings laid on a face, in that face's own units: u runs to
  // the right and v runs up, as seen from outside. ----
  function rect(u, v, w, h, fill) { return { p: [[u, v], [u + w, v], [u + w, v + h], [u, v + h]], fill: fill }; }
  function stroke(points, color, width) { return { p: points, stroke: color, width: width || 1 }; }
  function cross(u, v, s, fill) {
    var a = s / 6;
    var b = s / 2;
    return { p: [[-a, -b], [a, -b], [a, -a], [b, -a], [b, a], [a, a], [a, b], [-a, b], [-a, a], [-b, a], [-b, -a], [-a, -a]].map(function (q) { return [u + q[0], v + q[1]]; }), fill: fill };
  }
  function circle(u, v, r, n) {
    return times(n || 28, function (i) { var a = (i / (n || 28)) * Math.PI * 2; return [u + r * Math.cos(a), v + r * Math.sin(a)]; });
  }
  function windows(w, bottom, top, columns, rows) {
    var out = [];
    var cw = w / columns;
    var rh = (top - bottom) / rows;
    for (var r = 0; r < rows; r++) for (var c = 0; c < columns; c++) out.push(rect((c + 0.25) * cw, bottom + (r + 0.22) * rh, cw * 0.5, rh * 0.56, "#c3cacb"));
    return out;
  }
  function flipped(list, w) {
    return list.map(function (d) {
      return { p: d.p.map(function (q) { return [w - q[0], q[1]]; }), fill: d.fill, stroke: d.stroke, width: d.width };
    });
  }

  // ---- Solids. A solid is convex, stands on z = 0 and is centred on x, y. ----
  function solid(v, faces, color, options) {
    return Object.assign({ v: v, faces: faces, color: color }, options);
  }
  function box(w, d, h, color, marks, options) {
    var x = w / 2;
    var y = d / 2;
    marks = marks || {};
    return solid(
      [[-x, -y, 0], [x, -y, 0], [x, y, 0], [-x, y, 0], [-x, -y, h], [x, -y, h], [x, y, h], [-x, y, h]],
      [
        { i: [3, 2, 6, 7], o: [-x, y, 0], u: [1, 0, 0], w: [0, 0, 1], marks: marks.front },
        { i: [1, 0, 4, 5], o: [x, -y, 0], u: [-1, 0, 0], w: [0, 0, 1], marks: marks.back },
        { i: [2, 1, 5, 6], o: [x, y, 0], u: [0, -1, 0], w: [0, 0, 1], marks: marks.right },
        { i: [0, 3, 7, 4], o: [-x, -y, 0], u: [0, 1, 0], w: [0, 0, 1], marks: marks.left },
        { i: [7, 6, 5, 4], o: [-x, y, h], u: [1, 0, 0], w: [0, -1, 0], marks: marks.top },
        { i: [0, 1, 2, 3], o: [-x, -y, 0], u: [1, 0, 0], w: [0, 1, 0], marks: marks.bottom },
      ],
      color,
      options
    );
  }
  // A house with its ridge running front to back, so the gable faces front.
  function house(w, d, wall, roof, color, roofColor, marks) {
    var x = w / 2;
    var y = d / 2;
    marks = marks || {};
    return solid(
      [[-x, -y, 0], [x, -y, 0], [x, y, 0], [-x, y, 0], [-x, -y, wall], [x, -y, wall], [x, y, wall], [-x, y, wall], [0, -y, wall + roof], [0, y, wall + roof]],
      [
        { i: [3, 2, 6, 9, 7], o: [-x, y, 0], u: [1, 0, 0], w: [0, 0, 1], marks: marks.front },
        { i: [1, 0, 4, 8, 5], o: [x, -y, 0], u: [-1, 0, 0], w: [0, 0, 1], marks: marks.back },
        { i: [2, 1, 5, 6], o: [x, y, 0], u: [0, -1, 0], w: [0, 0, 1], marks: marks.side },
        { i: [0, 3, 7, 4], o: [-x, -y, 0], u: [0, 1, 0], w: [0, 0, 1], marks: marks.side },
        { i: [6, 5, 8, 9], color: roofColor },
        { i: [4, 7, 9, 8], color: roofColor },
        { i: [0, 1, 2, 3] },
      ],
      color
    );
  }
  // A many-sided column, wider or narrower at the top.
  function column(bottom, top, h, color, sides) {
    var n = sides || 12;
    var v = circle(0, 0, bottom, n).map(function (p) { return [p[0], p[1], 0]; }).concat(circle(0, 0, top, n).map(function (p) { return [p[0], p[1], h]; }));
    var faces = times(n, function (i) { var j = (i + 1) % n; return { i: [j, i, n + i, n + j] }; });
    faces.push({ i: times(n, function (i) { return n + n - 1 - i; }) });
    faces.push({ i: times(n, function (i) { return i; }) });
    return solid(v, faces, color, { smooth: true });
  }

  // ---- The objects in the story ----
  var CLAIM_W = 0.8;
  var CLAIM_H = 1.05;
  function claimSheet(tint) {
    var marks = [
      rect(0, 0.87, 0.8, 0.18, tint ? ACCENT : "#8b9395"),
      cross(0.12, 0.96, 0.11, "#ffffff"),
      stroke([[0.24, 0.96], [0.62, 0.96]], "#ffffff", 1.2),
    ];
    [0.74, 0.64, 0.5, 0.4, 0.3].forEach(function (v, i) {
      marks.push(stroke([[0.09, v], [i % 2 ? 0.38 : 0.44, v]], "#a3aaac", 1));
      marks.push(stroke([[0.54, v], [0.71, v]], "#a3aaac", 1));
    });
    marks.push(stroke([[0.46, 0.08], [0.72, 0.08], [0.72, 0.2], [0.46, 0.2], [0.46, 0.08]], tint ? ACCENT : "#8b9395", 1));
    return box(CLAIM_W, CLAIM_H, 0.03, PAPER, { top: marks, bottom: flipped(marks, CLAIM_W) });
  }
  var CLAIM = claimSheet(false);
  var CLAIM_TEAL = claimSheet(true);

  function clinicMarks(w, d, wall, tint) {
    var front = [
      rect(w / 2 - 0.13, 0, 0.26, 0.4, tint ? ACCENT : "#8b9395"),
      cross(w / 2, wall + 0.1, 0.3, tint ? ACCENT : "#7d8688"),
      rect(0.12, 0.22, 0.2, 0.24, "#c3cacb"),
      rect(w - 0.32, 0.22, 0.2, 0.24, "#c3cacb"),
    ];
    return { front: front, back: front, side: windows(d, 0.12, wall - 0.08, 3, 1) };
  }
  function clinic(tint) {
    return house(1.15, 1.05, 0.68, 0.46, STONE, tint ? TEAL : GREY, clinicMarks(1.15, 1.05, 0.68, tint));
  }
  var CLINIC = clinic(false);
  var CLINIC_TEAL = clinic(true);

  // A hospital seen as an architect's model, in parts.
  function wallMarks(w, d, h, columnsW, columnsD, rows, sign) {
    var f = windows(w, 0.15, h - 0.1, columnsW, rows);
    var s = windows(d, 0.15, h - 0.1, columnsD, rows);
    if (sign) {
      f = windows(w, 0.15, h - 0.95, columnsW, rows).concat(cross(w / 2, h - 0.45, 0.55, "#7d8688"));
      s = windows(d, 0.15, h - 0.95, columnsD, rows).concat(cross(d / 2, h - 0.45, 0.55, "#7d8688"));
    }
    return { front: f, back: f, left: s, right: s };
  }
  function parapet(w, d) {
    return [stroke([[0.08, 0.08], [w - 0.08, 0.08], [w - 0.08, d - 0.08], [0.08, d - 0.08], [0.08, 0.08]], FAINT, 1)];
  }
  var HOSPITAL = [
    { m: box(1.25, 1.5, 2.9, STONE, Object.assign(wallMarks(1.25, 1.5, 2.9, 3, 4, 5, true), { top: parapet(1.25, 1.5) })), x: -1.15, y: -0.1 },
    { m: box(2.2, 1.5, 1.6, STONE, Object.assign(wallMarks(2.2, 1.5, 1.6, 6, 4, 3), { top: parapet(2.2, 1.5).concat(rect(0.4, 0.4, 0.5, 0.35, "#dfe2e1"), rect(1.2, 0.8, 0.5, 0.35, "#dfe2e1")) })), x: 0.6, y: -0.1 },
    { m: box(1.3, 1.1, 0.75, STONE, Object.assign(wallMarks(1.3, 1.1, 0.75, 4, 3, 1), {
      top: parapet(1.3, 1.1).concat(stroke(circle(0.65, 0.55, 0.38).concat([[1.03, 0.55]]), "#8b9395", 1.4), stroke([[0.53, 0.38], [0.53, 0.72]], "#8b9395", 1.6), stroke([[0.77, 0.38], [0.77, 0.72]], "#8b9395", 1.6), stroke([[0.53, 0.55], [0.77, 0.55]], "#8b9395", 1.6)),
    })), x: -1.12, y: 1.22 },
    { m: box(0.9, 0.5, 0.07, GRAPHITE), x: 0.6, y: 0.92, z: 0.5 },
    { m: box(0.06, 0.06, 0.5, SLATE), x: 0.22, y: 1.1 },
    { m: box(0.06, 0.06, 0.5, SLATE), x: 0.98, y: 1.1 },
  ];

  // ---- Synthetic patterns ----
  var ACTIVITY = [0.2, 0.26, 0.18, 0.3, 0.24, 0.34, 0.28, 0.4, 0.36, 0.52, 0.48, 0.66, 0.74, 0.7, 0.92];
  var FEATURES = times(42, function (i) { return 0.18 + 0.72 * Math.abs(Math.sin(i * 1.7) * Math.cos(i * 0.61 + 0.4)); });
  var GROUPS = [[-1.95, 1.65], [-1.45, -1.95], [2.0, -1.55]];
  var HOUSES = [[-0.8, -0.35], [0.1, -0.85], [0.85, -0.1], [0.35, 0.75], [-0.6, 0.6]];
  var SHAPES = [[0.3, 0.42, 0.34, 0.46, 0.38], [0.7, 0.5, 0.62, 0.44, 0.52], [0.35, 0.6, 0.72, 0.58, 0.32]];
  var OUTLIER = [1.95, 1.95];
  var OUTLIER_SHAPE = [0.12, 0.2, 0.42, 0.7, 0.95];
  function peer(i) { var g = GROUPS[Math.floor(i / 5)]; var h = HOUSES[i % 5]; return [g[0] + h[0], g[1] + h[1]]; }
  function mixed(i) {
    var n = (i * 7 + 3) % 16;
    var ring = n < 5 ? [1.35, 5, 0.3] : [3.15, 11, 0.1];
    var a = ((n < 5 ? n : n - 5) / ring[1]) * Math.PI * 2 + ring[2];
    return [ring[0] * Math.cos(a), ring[0] * Math.sin(a)];
  }
  var NEAR = times(15, function (i) {
    var a = peer(i);
    return times(15, function (j) { return j; }).filter(function (j) { return j !== i; }).sort(function (p, q) {
      return Math.hypot(peer(p)[0] - a[0], peer(p)[1] - a[1]) - Math.hypot(peer(q)[0] - a[0], peer(q)[1] - a[1]);
    }).slice(0, 2);
  });
  var FAR = times(3, function (g) {
    return times(5, function (k) { return g * 5 + k; }).sort(function (p, q) {
      return Math.hypot(peer(p)[0] - OUTLIER[0], peer(p)[1] - OUTLIER[1]) - Math.hypot(peer(q)[0] - OUTLIER[0], peer(q)[1] - OUTLIER[1]);
    })[0];
  });

  // Four signals, each on its own scale until it is transformed.
  var SIGNALS = [
    { peak: 0.1, spread: 0.1, raw: 0.42, log: 0.76, rank: 0.93 },
    { peak: 0.2, spread: 0.17, raw: 0.66, log: 0.8, rank: 0.89 },
    { peak: 0.07, spread: 0.07, raw: 0.27, log: 0.72, rank: 0.96 },
    { peak: 0.15, spread: 0.13, raw: 0.52, log: 0.74, rank: 0.86 },
  ];
  function signalCurve(s, x, log, rank) {
    var skewed = x < s.peak ? Math.sin(((x / s.peak) * Math.PI) / 2) : Math.exp(-(x - s.peak) / s.spread);
    var bell = Math.exp(-Math.pow((x - 0.5) / 0.19, 2));
    return lerp(lerp(skewed, bell, log), 0.42, rank);
  }
  var PANEL_W = 3.1;
  var PANEL_H = 1.75;
  function signalPanel(s, log, rank) {
    var at = lerp(lerp(s.raw, s.log, log), s.rank, rank);
    var u = function (x) { return 0.2 + x * (PANEL_W - 0.4); };
    var v = function (y) { return 0.3 + y * 1.15; };
    var curve = times(37, function (i) { return [u(i / 36), v(signalCurve(s, i / 36, log, rank))]; });
    var marks = [
      { p: [[u(0), v(0)]].concat(curve, [[u(1), v(0)]]), fill: "rgba(92,99,102,0.10)" },
      stroke([[u(0), v(0)], [u(1), v(0)]], INK, 1),
      stroke(curve, INK, 1.4),
      stroke([[u(at), v(0)], [u(at), v(1.08)]], ACCENT, 1.8),
    ];
    for (var i = 0; i <= 5; i++) {
      var x = lerp(Math.pow(i / 5, 1 + s.spread * 9), i / 5, log);
      marks.push(stroke([[u(x), v(0)], [u(x), v(0) - 0.09]], INK, 1));
    }
    return { marks: marks, at: (at - 0.5) * (PANEL_W - 0.4) };
  }

  // ---- Levels. Each adds what it holds, t seconds into its own chapter. ----
  // reach is the radius that a full turn sweeps, tall is the height and
  // edge is where a label's line stops, when that is not the reach.
  var SIZES = [
    { reach: 4.25, tall: 4 },
    { reach: 3.35, tall: 3.7, edge: 2.5 },
    { reach: 4.2, tall: 1.5 },
    { reach: 3.85, tall: 2.2 },
    { reach: 3.75, tall: 2.5 },
  ];

  var CLINICS = [
    { x: 2.15, y: 1.75, teal: true },
    { x: -2.75, y: 1.15 },
    { x: -0.55, y: 2.75 },
    { x: 2.75, y: -0.75 },
    { x: 1.2, y: -3 },
  ];
  var HOSPITAL_AT = [-0.6, -1];
  var CLAIM_HOME = [2.15, 1.75, 2.35];

  function drawCity(add, t) {
    var streets = CLINICS.map(function (c) { return stroke([[c.x, c.y], [c.x, 0.95], [0.9, 0.95]], "#d3d7d6", 3); });
    streets.push(stroke(circle(0.9, 0.95, 0.35).concat([[1.25, 0.95]]), "#d3d7d6", 2));
    add({ disc: 4.2, thick: 0.16, color: STONE, marks: streets });
    HOSPITAL.forEach(function (part) {
      add({ m: part.m, x: HOSPITAL_AT[0] + part.x, y: HOSPITAL_AT[1] + part.y, z: part.z || 0, shadow: !part.z });
    });
    CLINICS.forEach(function (c) { add({ m: c.teal ? CLINIC_TEAL : CLINIC, x: c.x, y: c.y, shadow: true }); });

    // Claims leave each front door and wait above the provider that sent them.
    function claim(x, doorY, y, top, order, delay, teal) {
      var out = seg(t, delay, delay + 0.7);
      var up = seg(t, delay + 0.35, delay + 1.9);
      if (out <= 0) return;
      add({
        m: teal ? CLAIM_TEAL : CLAIM,
        x: x,
        y: lerp(doorY, y, up) + 0.35 * Math.sin(Math.PI * up),
        z: lerp(0.2, top + order * 0.3, up),
        s: lerp(0.2, 0.95, up),
        rx: (1 - up) * 1.1,
        o: out,
      });
    }
    CLINICS.forEach(function (c, i) {
      times(c.teal ? 3 : 2, function (k) {
        claim(c.x, c.y + 0.62, c.y, 1.75, k, 0.7 + i * 0.35 + k * 0.8, c.teal);
      });
    });
    times(4, function (k) { claim(HOSPITAL_AT[0] + 0.6, HOSPITAL_AT[1] + 1.2, HOSPITAL_AT[1], 2.2, k, 0.4 + k * 0.7, false); });
  }

  var CARD = 1.7;
  function cardY(i) { return 2.35 - i * 0.34; }
  function stemTop(i) { return CLAIM_H * CARD + 0.12 + ACTIVITY[14 - i] * 0.95; }
  function drawHistory(add, t, from) {
    // One claim comes up on its own first. The rest slide out from behind it.
    var rise = seg(t, 0.2, 2);
    add({
      m: CLAIM_TEAL,
      x: lerp(from[0], 0, rise),
      y: lerp(from[1], cardY(0), rise),
      z: lerp(from[2], (CLAIM_H * CARD) / 2 + 0.06, rise),
      s: lerp(0.95, CARD, rise),
      rx: (rise * Math.PI) / 2,
    });
    var tray = seg(t, 2.9, 3.5);
    if (tray) {
      add({ m: box(1.75, 5.5, 0.05, GREY), y: -0.05, z: -0.05, o: tray, shadow: false });
      add({ m: box(0.05, 5.5, 0.42, STONE), x: -0.85, y: -0.05, o: tray });
      add({ m: box(0.05, 5.5, 0.42, STONE), x: 0.85, y: -0.05, o: tray });
      add({ m: box(1.65, 0.05, 0.42, STONE), y: -2.78, o: tray });
      add({ m: box(1.65, 0.06, 0.42, GREY, { front: [stroke([[0.6, 0.14], [1.05, 0.14], [1.05, 0.29], [0.6, 0.29], [0.6, 0.14]], INK, 1.2)] }), y: 2.67, o: tray });
    }
    for (var i = 1; i < 15; i++) {
      var back = seg(t, 3.1 + i * 0.05, 4.2 + i * 0.09);
      if (back > 0.02) add({ m: CLAIM, x: 0, y: lerp(cardY(0) - 0.05, cardY(i), back), z: (CLAIM_H * CARD) / 2 + 0.06, s: CARD, rx: Math.PI / 2, o: clamp(back * 6, 0, 1) });
    }
    // Only the whole run of claims shows how activity changes.
    for (i = 14; i >= 0; i--) {
      var show = seg(t, 5 + (14 - i) * 0.08, 5.35 + (14 - i) * 0.08);
      if (!show) continue;
      add({ line: [[0, cardY(i), CLAIM_H * CARD + 0.06], [0, cardY(i), stemTop(i)]], stroke: FAINT, width: 1, o: show });
      if (i < 14) add({ line: [[0, cardY(i + 1), stemTop(i + 1)], [0, cardY(i), stemTop(i)]], stroke: ACCENT, width: 2.2, o: show });
      add({ ball: 0.055, x: 0, y: cardY(i), z: stemTop(i), color: TEAL, o: show });
    }
    // The feature strip, one tick for each of 42 illustrative features.
    var sheet = seg(t, 6.4, 7.1);
    if (sheet) {
      var ticks = [stroke([[0.2, 0.2], [4.8, 0.2]], INK, 1)];
      FEATURES.forEach(function (h, n) {
        var grow = seg(t, 6.8 + n * 0.035, 7.3 + n * 0.035);
        if (grow) ticks.push(stroke([[0.3 + n * 0.107, 0.2], [0.3 + n * 0.107, 0.2 + h * grow]], n % 7 === 4 ? ACCENT : INK, 1.7));
      });
      add({ m: box(0.03, 5, 1.3, PAPER, { right: ticks, left: flipped(ticks, 5) }, { glass: true }), x: -1.75, y: -0.1, z: 2.25, o: sheet });
    }
  }

  function flag(shape, teal) {
    var line = stroke(shape.map(function (h, i) { return [0.08 + i * 0.16, 0.06 + h * 0.34]; }), teal ? ACCENT : INK, teal ? 1.8 : 1.2);
    return box(0.03, 0.8, 0.46, PAPER, { right: [line], left: flipped([line], 0.8) }, { glass: true });
  }
  var FLAGS = SHAPES.map(function (s) { return flag(s, false); });
  var FLAG_TEAL = flag(OUTLIER_SHAPE, true);
  function drawPeers(add, t, from) {
    var settle = seg(t, 2.7, 4.5);
    var rings = seg(t, 4.2, 5);
    var links = seg(t, 4.8, 5.6);
    var reachOut = seg(t, 5.7, 6.8);
    var marks = [];
    if (rings) GROUPS.forEach(function (g) {
      marks.push({ p: circle(g[0], g[1], 1.42, 40), fill: "rgba(92,99,102,0.07)", stroke: SLATE_LINE, width: 1, o: rings });
    });
    if (links) NEAR.forEach(function (list, i) {
      list.forEach(function (j) { var a = peer(i); var b = peer(j); marks.push(Object.assign(stroke([a, b], "#9aa2a4", 1), { o: links })); });
    });
    if (reachOut) FAR.forEach(function (j) {
      var b = peer(j);
      marks.push(stroke([OUTLIER, [lerp(OUTLIER[0], b[0], reachOut), lerp(OUTLIER[1], b[1], reachOut)]], ACCENT, 2));
    });
    add({ disc: 4.15, thick: 0.05, glass: true, marks: marks, o: seg(t, 0.3, 1.2) });
    for (var i = 0; i < 15; i++) {
      var here = seg(t, 1 + i * 0.05, 1.7 + i * 0.05);
      if (!here) continue;
      var a = mixed(i);
      var b = peer(i);
      var x = lerp(a[0], b[0], settle);
      var y = lerp(a[1], b[1], settle);
      add({ m: CLINIC, x: x, y: y, s: 0.5 * here, shadow: true });
      add({ m: FLAGS[Math.floor(i / 5)], x: x, y: y, z: 0.68, o: seg(t, 1.8, 2.5) });
    }
    var rise = seg(t, 0.2, 1.9);
    var start = mixed(15);
    var ox = lerp(start[0], OUTLIER[0], settle);
    var oy = lerp(start[1], OUTLIER[1], settle);
    add({ m: CLINIC_TEAL, x: lerp(from[0], ox, rise), y: lerp(from[1], oy, rise), z: lerp(from[2], 0, rise), s: lerp(0.15, 0.62, rise), shadow: rise === 1 });
    add({ m: FLAG_TEAL, x: ox, y: oy, z: 0.82, o: seg(t, 1.9, 2.5) });
  }
  var SLATE_LINE = "#8b9395";

  var RING = 3.3;
  function drawScore(add, t, from) {
    var log = seg(t, 2.9, 4);
    var rank = seg(t, 4.6, 5.7);
    var close = seg(t, 6.3, 7.4);
    var sweep = seg(t, 7.5, 8.7);
    var base = [];
    base.push(stroke(circle(0, 0, RING, 72).concat([[RING, 0]]), "#c9cecd", 7));
    if (sweep) base.push(stroke(times(61, function (i) { var a = 2.5 - (i / 60) * sweep * 5.1; return [RING * Math.cos(a), RING * Math.sin(a)]; }), "#46a0a2", 7));
    add({ disc: 3.8, thick: 0.05, glass: true, marks: base, o: seg(t, 0.3, 1.2) });
    // Twelve illustrative triggers around the score. Some respond.
    for (var i = 0; i < 12; i++) {
      var a = 2.5 - (i / 12) * Math.PI * 2;
      var on = i % 3 === 1 || i === 6 ? seg(t, 7.8 + i * 0.08, 8.3 + i * 0.08) : 0;
      add({ m: PINS[Math.round(on * 10)], x: 3.6 * Math.cos(a), y: 3.6 * Math.sin(a), o: seg(t, 1 + i * 0.05, 1.5 + i * 0.05) });
    }
    SIGNALS.forEach(function (s, k) {
      var show = seg(t, 0.9 + k * 0.25, 1.7 + k * 0.25);
      if (!show) return;
      var y = lerp(1.8 - k * 1.2, 0.3 - k * 0.2, close);
      var panel = signalPanel(s, log, rank);
      add({ m: box(PANEL_W, 0.03, PANEL_H, PAPER, { front: panel.marks, back: flipped(panel.marks, PANEL_W) }, { glass: true }), x: 0, y: y, z: 0.12, o: show });
      var land = seg(t, 0.4 + k * 0.2, 2 + k * 0.2);
      add({ ball: 0.09, x: lerp(from[0], panel.at, land), y: lerp(from[1], y + 0.05, land), z: lerp(from[2], 1.66, land), color: TEAL });
    });
    if (close === 1) SIGNALS.slice(1).forEach(function (s, k) {
      add({ line: [[(SIGNALS[k].rank - 0.5) * (PANEL_W - 0.4), 0.35 - k * 0.2, 1.66], [(s.rank - 0.5) * (PANEL_W - 0.4), 0.15 - k * 0.2, 1.66]], stroke: ACCENT, width: 2.4, o: seg(t, 7.4, 7.8) });
    });
  }
  var PINS = times(11, function (i) { return column(0.13, 0.13, 0.1 + i * 0.045, mix3(GREY, TEAL, i / 10), 10); });

  function person(add, x, y, coat, seated, o) {
    if (!seated) add({ m: column(0.17, 0.2, 0.75, GRAPHITE), x: x, y: y, o: o });
    add({ m: column(0.23, 0.34, 0.72, coat), x: x, y: y, z: 0.75, o: o, shadow: false });
    add({ m: column(0.1, 0.1, 0.12, PAPER, 8), x: x, y: y, z: 1.47, o: o });
    add({ ball: 0.23, x: x, y: y, z: 1.8, color: PAPER, o: o });
  }
  var LENS = 0.36;
  function drawDesk(add, t, from) {
    var o = seg(t, 0.2, 1.1);
    add({ disc: 3.7, thick: 0.16, color: STONE, o: o });
    add({ m: box(4, 1.7, 0.1, PAPER), x: 0, y: 0.5, z: 0.95, o: o });
    [-1.85, 1.85].forEach(function (x) { add({ m: box(0.1, 1.5, 0.95, GREY), x: x, y: 0.5, o: o, shadow: true }); });
    add({ m: box(3.6, 0.06, 0.6, STONE), x: 0, y: -0.2, z: 0.35, o: o });
    // The investigator sits behind the desk. A stakeholder stands beside it.
    add({ m: box(0.75, 0.09, 1.25, SLATE), x: -0.1, y: -1.42, z: 0.35, o: o });
    add({ m: box(0.75, 0.7, 0.1, SLATE), x: -0.1, y: -1, z: 0.5, o: o });
    add({ m: column(0.06, 0.3, 0.5, SLATE), x: -0.1, y: -1, o: o });
    person(add, -0.1, -1, GRAPHITE, true, o);
    [-0.42, 0.22].forEach(function (x) { add({ m: box(0.13, 0.85, 0.12, GRAPHITE), x: x, y: -0.42, z: 1.06, o: o }); });
    person(add, 2.65, -0.75, SLATE, false, seg(t, 0.8, 1.6));
    // A desk lamp.
    add({ m: column(0.17, 0.15, 0.05, GRAPHITE), x: -1.7, y: -0.05, z: 1.05, o: o });
    add({ m: box(0.04, 0.04, 0.72, GRAPHITE), x: -1.7, y: -0.05, z: 1.1, o: o });
    add({ m: column(0.24, 0.1, 0.24, GRAPHITE), x: -1.7, y: 0.13, z: 1.78, o: o });

    // Claims arrive in priority order. The teal one is opened first.
    var places = [[-0.1, 0.55, 1.06, 0.85], [1.3, 0.55, 1.2, 0.8], [1.3, 0.55, 1.13, 0.8], [1.3, 0.55, 1.06, 0.8]];
    [3, 2, 1, 0].forEach(function (k, n) {
      var go = seg(t, 1.3 + n * 0.45, 2.9 + n * 0.45);
      if (!go) return;
      var p = places[k];
      add({ m: k ? CLAIM : CLAIM_TEAL, x: lerp(from[0], p[0], go), y: lerp(from[1], p[1], go) + 2.6 * Math.sin(Math.PI * go), z: lerp(from[2], p[2], go) + 1.1 * Math.sin(Math.PI * go), s: lerp(0.25, p[3], go), o: clamp(go * 5, 0, 1) });
    });
    // Supporting information stands beside the open claim.
    add({ m: SUPPORT, x: -1.15, y: 0.6, z: 1.05, o: seg(t, 4.4, 5.1) });
    var look = seg(t, 5, 6.2);
    if (look) {
      add({ lens: LENS, x: lerp(0.7, -0.05, look), y: lerp(1.1, 0.5, look), z: lerp(1.9, 1.3, look), o: clamp(look * 4, 0, 1) });
    }
  }
  var SUPPORT = (function () {
    var marks = [stroke([[0.1, 0.12], [0.8, 0.12]], INK, 1)];
    marks.push(stroke(ACTIVITY.map(function (h, i) { return [0.12 + i * 0.047, 0.14 + h * 0.5]; }), ACCENT, 1.8));
    return box(0.9, 0.04, 0.8, PAPER, { front: marks, back: flipped(marks, 0.9) });
  })();

  var DRAW = [drawCity, drawHistory, drawPeers, drawScore, drawDesk];
  // Where the teal thread leaves and enters each level.
  var EXIT = [[2.15, 1.75, 2.45], [0, cardY(0), CLAIM_H * CARD + 1.1], [OUTLIER[0], OUTLIER[1], 1.3], [1.12, 0, 1.75]];
  var ENTRY = [null, [0, cardY(0), 0], [OUTLIER[0], OUTLIER[1], 0], [1.12, 0, 0], [0, 0, -0.16]];

  // What each callout points at, and when it appears.
  var CALLOUTS = [
    [{ at: [-1.75, -1.1, 2.9], from: 0.3 }, { at: [2.75, -0.75, 2.4], from: 3.4 }, { at: [2.15, 1.75, 0.9], from: 1.2 }],
    [{ at: [0, cardY(0), 1.5], from: 1.9, to: 5 }, { at: [0, cardY(7), CLAIM_H * CARD], from: 4.8 }, { at: [-1.75, -1.4, 3.2], from: 7.2 }],
    [{ at: [-1.45, -1.95, 0.6], from: 4.6 }, { at: [1.95, 1.95, 0.7], from: 6.2 }, { at: [2, 0.6, 0], from: 7.4 }],
    [{ at: [-1.2, -1.8, 1.8], from: 1.8, to: 6.3 }, { at: [1.1, 0.3, 1.8], from: 5.2 }, { at: [0, RING, 0], from: 8.2 }, { at: [3.6 * Math.cos(2.5 - (Math.PI * 2) / 3), 3.6 * Math.sin(2.5 - (Math.PI * 2) / 3), 0.4], from: 8.6 }],
    [{ at: [-0.1, -1, 2], from: 1.2 }, { at: [2.65, -0.75, 2], from: 1.8 }, { at: [1.3, 0.6, 1.25], from: 4.4 }, { at: [-0.1, 0.9, 1.1], from: 6 }],
  ];

  function setup(film) {
    var stage = film.querySelector("[data-career-stage]");
    var canvas = film.querySelector("[data-career-canvas]");
    var context = canvas.getContext("2d");
    var range = film.querySelector("[data-career-range]");
    var toggle = film.querySelector("[data-career-toggle]");
    var segments = Array.prototype.slice.call(film.querySelectorAll("[data-career-segment]"));
    var captionName = film.querySelector("[data-career-name]");
    var captionText = film.querySelector("[data-career-text]");
    var position = film.querySelector("[data-career-position]");
    var moveButton = film.querySelector('[data-career-view="move"]');
    var notes = CALLOUTS.map(function (_, i) { return Array.prototype.slice.call(film.querySelectorAll('[data-career-note="' + i + '"]')); });
    var names = Array.prototype.slice.call(film.querySelectorAll("[data-career-level]"));
    var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    var width = 1;
    var height = 1;
    var density = 1;
    var wide = false;
    var origins = [];
    var overview = null;
    var boxesOfNotes = {};
    var time = 0;
    var playing = false;
    var resumeInView = false;
    var autoplayed = false;
    var shownStage = -1;
    var home = { yaw: 0, tilt: 0, zoom: 1, panX: 0, panY: 0 };
    var view = Object.assign({}, home);
    var glide = null; // an eased camera move started by a button

    // ---- Composition. A tall or square stage stacks the levels as a tower
    // beside their names. A wide, short stage steps them up to the right. ----
    function layout() {
      width = stage.clientWidth;
      height = stage.clientHeight;
      density = Math.min(window.devicePixelRatio || 1, 3);
      canvas.width = Math.round(width * density);
      canvas.height = Math.round(height * density);
      wide = width / height > 1.4;
      stage.classList.toggle("is-wide", wide);

      var ct = Math.cos(TILT);
      var st = Math.sin(TILT);
      if (wide) {
        faceRow(YAW);
        overview = { x: 0, y: 0, z: 3, ox: 0, oy: -26, scale: Math.min((width - 12) / (4 * 8.7 + 8.6), (height - 66) / (8.5 * st + 6.6 * ct)) };
      } else {
        var bases = [0, 5.4, 10.9, 14.7, 19.2];
        origins = bases.map(function (z) { return [0, 0, z]; });
        var labels = names.reduce(function (w, n) { return Math.max(w, n.offsetWidth); }, 0);
        var gap = width < 480 ? 14 : 64;
        var fit = Math.min((height - 20) / (21.7 * ct + 8 * st), (width - labels - gap) / 8.6);
        overview = { x: 0, y: 0, z: 10.75, ox: (labels + gap) / 2, oy: 0, scale: fit, labelX: Math.max(0, (width - labels - gap - 8.6 * fit) / 2) };
      }
      notes.forEach(function (list, i) {
        list.forEach(function (n, k) {
          // The words themselves can be narrower than the box they wrap in.
          var words = document.createRange();
          words.selectNodeContents(n);
          var w = Math.ceil(words.getBoundingClientRect().width);
          var left = n.offsetLeft + n.offsetWidth / 2 < width / 2;
          boxesOfNotes[i + "-" + k] = { x: left ? n.offsetLeft : n.offsetLeft + n.offsetWidth - w, y: n.offsetTop, w: w, h: n.offsetHeight, left: left, top: n.offsetTop + n.offsetHeight / 2 < height / 2 };
        });
      });
    }

    // The wide row always faces the camera, so a turn spins each level where it
    // stands and none swings out of view.
    function faceRow(yaw) {
      origins = times(LEVELS, function (i) {
        var a = (i - 2) * 8.7;
        return [a * Math.cos(yaw), -a * Math.sin(yaw), i * 0.9];
      });
    }

    function levelCamera(i) {
      var s = SIZES[i];
      var o = origins[i];
      var side = 0;
      var top = 0;
      var bottom = 0;
      notes[i].forEach(function (n, k) {
        var b = boxesOfNotes[i + "-" + k];
        if (wide) side = Math.max(side, b.w + 10);
        else if (b.top) top = Math.max(top, b.h + 10);
        else bottom = Math.max(bottom, b.h + 10);
      });
      return {
        x: o[0],
        y: o[1],
        z: o[2] + s.tall / 2,
        ox: 0,
        oy: (top - bottom) / 2,
        scale: Math.min((width - 12 - side * 2) / (2 * s.reach), (height - 16 - top - bottom) / (2 * s.reach * Math.sin(TILT) + s.tall * Math.cos(TILT))),
      };
    }

    function blend(a, b, p) {
      return { x: lerp(a.x, b.x, p), y: lerp(a.y, b.y, p), z: lerp(a.z, b.z, p), ox: lerp(a.ox, b.ox, p), oy: lerp(a.oy, b.oy, p), scale: a.scale * Math.pow(b.scale / a.scale, p) };
    }

    function stageAt(t) {
      for (var i = DURATIONS.length - 1; i > 0; i--) if (t >= STARTS[i]) return i;
      return 0;
    }

    // ---- Drawing ----
    function render() {
      if (density !== Math.min(window.devicePixelRatio || 1, 3)) layout();
      var current = stageAt(time);
      var local = time - STARTS[current];
      var finale = current === LEVELS ? seg(local, 0.2, 3) : 0;
      var sway = (current % 2 ? -1 : 1) * 0.2 * Math.sin(Math.PI * clamp(local / (DURATIONS[current] - 1.2), 0, 1));
      var yaw = YAW + sway + view.yaw;
      if (wide) faceRow(yaw);
      var level = Math.min(current, LEVELS - 1);

      var camera = levelCamera(level);
      if (current > 0 && current < LEVELS) {
        var travel = seg(local, 0.1, 1.9);
        camera = blend(levelCamera(current - 1), camera, travel);
        camera.scale *= 1 - 0.14 * Math.sin(Math.PI * travel);
      }
      if (current === LEVELS) camera = blend(camera, overview, finale);

      var tilt = clamp(TILT + view.tilt, 0.12, 1.45);
      var scale = camera.scale * view.zoom;
      var cy = Math.cos(yaw), sy = Math.sin(yaw), ct = Math.cos(tilt), st = Math.sin(tilt);
      var towards = [sy * ct, cy * ct, st];
      var midX = width / 2 + camera.ox + view.panX;
      var midY = height / 2 + camera.oy + view.panY;
      function project(p) {
        var x = p[0] - camera.x, y = p[1] - camera.y, z = p[2] - camera.z;
        return [midX + (x * cy - y * sy) * scale, midY + ((x * sy + y * cy) * st - z * ct) * scale];
      }
      // Fine lines thin out with distance but never vanish.
      var pen = clamp(scale / 38, 0.45, 1.5);

      // Zooming out reveals every level built so far, not only this one.
      var pulledBack = clamp((0.95 - view.zoom) / 0.25, 0, 1);
      var shown = times(LEVELS, function (i) {
        if (i > current) return 0;
        if (i === current) return 1;
        var leaving = i === current - 1 && current < LEVELS ? 1 - seg(local, 0.5, 1.5) : 0;
        return Math.max(leaving, finale, current === LEVELS && i === LEVELS - 1 ? 1 : 0, pulledBack);
      });

      var nodes = [];
      shown.forEach(function (opacity, i) {
        if (opacity < 0.01) return;
        var o = origins[i];
        var from = i ? times(3, function (k) { return origins[i - 1][k] + (i === 1 ? CLAIM_HOME : EXIT[i - 1])[k] - o[k]; }) : null;
        DRAW[i](function (n) {
          n.o = (n.o === undefined ? 1 : n.o) * opacity;
          if (n.o > 0.01) nodes.push(prepare(n, o));
        }, i === current ? local : DURATIONS[i], from);
        if (i && shown[i - 1] > 0.01) {
          var a = times(3, function (k) { return origins[i - 1][k] + EXIT[i - 1][k]; });
          var b = times(3, function (k) { return o[k] + ENTRY[i][k]; });
          nodes.push(prepare({ line: [a, b], stroke: ACCENT, width: 1.8, o: Math.min(opacity, shown[i - 1]) * (i === current ? seg(local, 1.2, 2) : 1) }, [0, 0, 0]));
        }
      });

      // Puts a node into the world and measures it.
      function prepare(n, o) {
        var points;
        if (n.m) {
          var s = n.s === undefined ? 1 : n.s;
          var cx = Math.cos(n.rx || 0), sx = Math.sin(n.rx || 0);
          var x = (n.x || 0) + o[0], y = (n.y || 0) + o[1], z = (n.z || 0) + o[2];
          n.to = function (p) { return [p[0] * s + x, (p[1] * cx + p[2] * sx) * s + y, (p[2] * cx - p[1] * sx) * s + z]; };
          points = n.world = n.m.v.map(n.to);
        } else if (n.line) {
          points = n.world = n.line.map(function (p) { return [p[0] + o[0], p[1] + o[1], p[2] + o[2]]; });
        } else {
          var r = n.disc || n.ball || n.lens;
          var h = n.disc ? 0 : n.ball ? r : 0.02;
          n.c = [(n.x || 0) + o[0], (n.y || 0) + o[1], (n.z || 0) + o[2]];
          points = [[n.c[0] - r, n.c[1] - r, n.c[2] - (n.thick || h)], [n.c[0] + r, n.c[1] + r, n.c[2] + h]];
        }
        n.lo = [Infinity, Infinity, Infinity];
        n.hi = [-Infinity, -Infinity, -Infinity];
        points.forEach(function (p) { for (var k = 0; k < 3; k++) { if (p[k] < n.lo[k]) n.lo[k] = p[k]; if (p[k] > n.hi[k]) n.hi[k] = p[k]; } });
        n.x1 = n.y1 = Infinity;
        n.x2 = n.y2 = -Infinity;
        for (var i = 0; i < 8; i++) {
          var q = project([i & 1 ? n.hi[0] : n.lo[0], i & 2 ? n.hi[1] : n.lo[1], i & 4 ? n.hi[2] : n.lo[2]]);
          if (q[0] < n.x1) n.x1 = q[0];
          if (q[0] > n.x2) n.x2 = q[0];
          if (q[1] < n.y1) n.y1 = q[1];
          if (q[1] > n.y2) n.y2 = q[1];
        }
        return n;
      }

      // Far things first. Two solids that a flat plane separates have a known
      // order for this camera, and a depth-first walk respects every pair.
      function inFront(a, b) {
        var front = false;
        var behind = false;
        for (var k = 0; k < 3; k++) {
          var above = a.lo[k] >= b.hi[k] - 0.004;
          var under = b.lo[k] >= a.hi[k] - 0.004;
          if (above === under) continue;
          if (above === towards[k] > 0) front = true;
          else behind = true;
        }
        if (front !== behind) return front;
        if (front) return null;
        var d = 0;
        for (k = 0; k < 3; k++) d += (a.lo[k] + a.hi[k] - b.lo[k] - b.hi[k]) * towards[k];
        return d > 0;
      }
      var hides = nodes.map(function () { return []; });
      for (var i = 0; i < nodes.length; i++) {
        for (var j = i + 1; j < nodes.length; j++) {
          var a = nodes[i], b = nodes[j];
          if (a.x2 <= b.x1 || b.x2 <= a.x1 || a.y2 <= b.y1 || b.y2 <= a.y1) continue;
          var order = inFront(a, b);
          if (order === true) hides[i].push(j);
          else if (order === false) hides[j].push(i);
        }
      }
      var seen = [];
      context.setTransform(density, 0, 0, density, 0, 0);
      context.clearRect(0, 0, width, height);
      context.lineJoin = "round";
      context.lineCap = "round";
      function visit(i) {
        if (seen[i]) return;
        seen[i] = true;
        hides[i].forEach(visit);
        draw(nodes[i]);
      }
      nodes.forEach(function (_, i) { visit(i); });

      function trace(points, closed) {
        context.beginPath();
        points.forEach(function (p, i) { if (i) context.lineTo(p[0], p[1]); else context.moveTo(p[0], p[1]); });
        if (closed) context.closePath();
      }
      function paint(points, mark, opacity) {
        context.globalAlpha = opacity * (mark.o === undefined ? 1 : mark.o);
        trace(points, Boolean(mark.fill));
        if (mark.fill) { context.fillStyle = mark.fill; context.fill(); }
        if (mark.stroke) { context.strokeStyle = mark.stroke; context.lineWidth = Math.max(0.6, mark.width * pen); context.stroke(); }
      }
      function rgb(c, light) { return "rgb(" + Math.min(255, Math.round(c[0] * light)) + "," + Math.min(255, Math.round(c[1] * light)) + "," + Math.min(255, Math.round(c[2] * light)) + ")"; }

      function draw(n) {
        context.globalAlpha = n.o;
        if (n.line) {
          paint(n.world.map(project), { stroke: n.stroke, width: n.width }, n.o);
        } else if (n.ball) {
          var c = project(n.c);
          context.beginPath();
          context.arc(c[0], c[1], n.ball * scale, 0, Math.PI * 2);
          context.fillStyle = rgb(n.color, 1);
          context.fill();
          context.strokeStyle = rgb(n.color, 0.6);
          context.lineWidth = Math.max(0.6, 0.9 * pen);
          context.stroke();
        } else if (n.disc) {
          var rim = circle(0, 0, n.disc, 72);
          var place = function (p, z) { return project([n.c[0] + p[0], n.c[1] + p[1], n.c[2] + z]); };
          var top = rim.map(function (p) { return place(p, 0); });
          var edge = { fill: n.glass ? "rgba(70,146,148,0.16)" : rgb(n.color, 0.86), stroke: "#a3aaac", width: 0.9 };
          var left = 0, right = 0;
          top.forEach(function (p, i) { if (p[0] < top[left][0]) left = i; if (p[0] > top[right][0]) right = i; });
          var side = [];
          for (var i = left; ; i = (i + 1) % 72) { side.push(i); if (i === right) break; }
          var middle = side[Math.floor(side.length / 2)];
          if (top[middle][1] < place([0, 0], 0)[1]) { side = []; for (i = right; ; i = (i + 1) % 72) { side.push(i); if (i === left) break; } }
          paint(side.map(function (k) { return top[k]; }).concat(side.slice().reverse().map(function (k) { return place(rim[k], -n.thick); })), edge, n.o);
          paint(top, { fill: n.glass ? "rgba(236,243,242,0.72)" : rgb(n.color, 1), stroke: "#a3aaac", width: 0.9 }, n.o);
          (n.marks || []).forEach(function (m) { paint(m.p.map(function (p) { return place(p, 0); }), m, n.o); });
        } else if (n.lens) {
          var ring = circle(0, 0, n.lens, 32).map(function (p) { return project([n.c[0] + p[0], n.c[1] + p[1], n.c[2]]); });
          var grip = [[0.71, 0.71], [1.75, 1.75]].map(function (p) { return project([n.c[0] + p[0] * n.lens, n.c[1] + p[1] * n.lens, n.c[2]]); });
          context.globalAlpha = n.o;
          trace(grip);
          context.strokeStyle = "#4a5052";
          context.lineWidth = 0.11 * scale;
          context.stroke();
          trace(ring, true);
          context.fillStyle = "rgba(255,255,255,0.38)";
          context.fill();
          context.lineWidth = 0.065 * scale;
          context.stroke();
        } else {
          drawSolid(n);
        }
      }

      function drawSolid(n) {
        var flat = n.world.map(project);
        if (n.shadow) {
          // A short, soft shadow on the ground plane keeps things standing.
          var w = n.hi[0] - n.lo[0], d = n.hi[1] - n.lo[1], reach = Math.min(0.55, (n.hi[2] - n.lo[2]) * 0.22);
          var x = n.lo[0], y = n.lo[1], z = n.lo[2];
          paint([[x, y + d, z], [x + w, y + d, z], [x + w, y, z], [x + w + reach, y + reach, z], [x + w + reach, y + d + reach, z], [x + reach, y + d + reach, z]].map(project), { fill: "rgba(92,99,102,0.13)" }, n.o);
        }
        n.m.faces.forEach(function (f) {
          var p = f.i.map(function (k) { return flat[k]; });
          var area = 0;
          for (var i = 0; i < p.length; i++) { var q = p[(i + 1) % p.length]; area += p[i][0] * q[1] - q[0] * p[i][1]; }
          if (area >= -0.02) return;
          var A = n.world[f.i[0]], B = n.world[f.i[1]], C = n.world[f.i[2]];
          var ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2], vx = C[0] - A[0], vy = C[1] - A[1], vz = C[2] - A[2];
          var nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
          var size = Math.hypot(nx, ny, nz) || 1;
          var light = 0.925 - (0.085 * nz) / size + (0.075 * (nx * cy - ny * sy)) / size;
          var color = f.color || n.m.color;
          var glass = n.m.glass;
          context.globalAlpha = n.o;
          trace(p, true);
          context.fillStyle = glass ? "rgba(222,236,235,0.5)" : rgb(color, light);
          context.fill();
          if (n.m.smooth && f.i.length === 4) context.strokeStyle = context.fillStyle;
          else context.strokeStyle = glass ? "rgba(31,111,115,0.55)" : rgb(color, 0.62);
          context.lineWidth = Math.max(0.5, 0.8 * pen);
          context.stroke();
          if (!f.marks) return;
          f.marks.forEach(function (m) {
            paint(m.p.map(function (q) {
              return project(n.to([f.o[0] + f.u[0] * q[0] + f.w[0] * q[1], f.o[1] + f.u[1] * q[0] + f.w[1] * q[1], f.o[2] + f.u[2] * q[0] + f.w[2] * q[1]]));
            }), m, n.o);
          });
        });
      }

      // ---- Words. Callouts keep fixed places around the drawing, so they
      // never meet, and a fine line runs from each to what it names. ----
      function leader(from, to, opacity) {
        context.globalAlpha = opacity;
        trace([from, to]);
        context.strokeStyle = "#4a5052";
        context.lineWidth = 1;
        context.stroke();
        context.beginPath();
        context.arc(to[0], to[1], 2.6, 0, Math.PI * 2);
        context.fillStyle = "#1f2426";
        context.fill();
      }
      notes.forEach(function (list, i) {
        list.forEach(function (n, k) {
          var c = CALLOUTS[i][k];
          var opacity = i === current ? seg(local, c.from, c.from + 0.5) * (c.to ? 1 - seg(local, c.to, c.to + 0.4) : 1) : 0;
          n.style.opacity = opacity;
          if (opacity < 0.01) return;
          var b = boxesOfNotes[i + "-" + k];
          var to = project([origins[i][0] + c.at[0], origins[i][1] + c.at[1], origins[i][2] + c.at[2]]);
          if (to[0] < 0 || to[0] > width || to[1] < 0 || to[1] > height) return;
          if (to[0] > b.x - 6 && to[0] < b.x + b.w + 6 && to[1] > b.y - 6 && to[1] < b.y + b.h + 6) return;
          // A line fades while a turn holds its object on the far side.
          var across = (b.left ? to[0] : width - to[0]) / width;
          leader(wide ? [b.left ? b.x + b.w + 4 : b.x - 4, b.y + b.h / 2] : [b.left ? b.x + Math.min(24, b.w / 2) : b.x + b.w - Math.min(24, b.w / 2), b.top ? b.y + b.h + 2 : b.y - 2], to, opacity * (1 - seg(across, 0.58, 0.68)));
        });
      });
      var visible = seg(local, 2.8, 3.8) * (current === LEVELS ? 1 : 0);
      var middles = names.map(function (n, i) { return project([origins[i][0], origins[i][1], origins[i][2] + 0.1]); });
      var floor = height;
      names.forEach(function (n, i) {
        n.style.opacity = visible;
        if (!visible) return;
        var x = overview.labelX;
        var y;
        if (wide) {
          x = (width / LEVELS) * i;
          y = height - n.offsetHeight - 2;
        } else {
          y = Math.min(middles[i][1] - 11, floor - n.offsetHeight - 6);
          floor = y;
        }
        n.style.transform = "translate(" + Math.round(x) + "px," + Math.round(y) + "px)";
        if (wide) return;
        var end = middles[i][0] - (SIZES[i].edge || SIZES[i].reach) * scale;
        var start = x + n.firstElementChild.offsetWidth + 6;
        if (end > start + 6 && y > -10) leader([start, y + 11], [end, middles[i][1]], visible);
      });

      segments.forEach(function (s, i) {
        s.firstElementChild.style.transform = "scaleX(" + clamp((time - STARTS[i]) / DURATIONS[i], 0, 1) + ")";
      });
      range.value = time;
      if (current !== shownStage) {
        shownStage = current;
        captionName.textContent = segments[current].getAttribute("data-name") + ".";
        captionText.textContent = segments[current].getAttribute("data-caption");
        position.textContent = current + 1 + " / " + segments.length;
        range.setAttribute("aria-valuetext", "Part " + (current + 1) + " of " + segments.length + ", " + segments[current].getAttribute("data-name"));
      }
    }

    // ---- Clock. One loop, running only while something moves. ----
    var frame = null;
    var last = 0;
    function wake() {
      if (frame !== null) return;
      last = performance.now();
      frame = requestAnimationFrame(tick);
    }
    function tick(now) {
      var delta = Math.min(0.1, Math.max(0, (now - last) / 1000));
      last = now;
      frame = null;
      if (playing) {
        time = Math.min(TOTAL, time + delta);
        if (time >= TOTAL) setPlaying(false);
      }
      if (glide) {
        glide.progress = Math.min(1, glide.progress + delta / glide.seconds);
        Object.keys(home).forEach(function (k) { view[k] = lerp(glide.from[k], glide.to[k], ease(glide.progress)); });
        if (glide.progress === 1) glide = null;
      }
      render();
      if (playing || glide) frame = requestAnimationFrame(tick);
    }

    function setPlaying(on) {
      playing = on;
      var state = on ? "pause" : time >= TOTAL ? "again" : "play";
      toggle.setAttribute("data-state", state);
      toggle.setAttribute("aria-label", { pause: "Pause", play: "Play", again: "Replay" }[state]);
      if (on) wake();
    }

    toggle.addEventListener("click", function () {
      resumeInView = false;
      autoplayed = true;
      if (!playing && time >= TOTAL) time = 0;
      setPlaying(!playing);
    });

    range.max = TOTAL;
    range.addEventListener("input", function () {
      resumeInView = false;
      autoplayed = true;
      time = parseFloat(range.value);
      setPlaying(false);
      wake();
    });
    segments.forEach(function (s, i) { s.style.flexGrow = DURATIONS[i]; });

    // ---- Camera ----
    function look(change, seconds) {
      var from = Object.assign({}, view);
      var to = Object.assign({}, glide ? glide.to : view, change);
      to.zoom = clamp(to.zoom, 0.5, 5);
      to.tilt = clamp(to.tilt, 0.12 - TILT, 1.45 - TILT);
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

    var actions = {
      in: function () { zoomBy(1.35, width / 2, height / 2, 0.25); },
      out: function () { zoomBy(1 / 1.35, width / 2, height / 2, 0.25); },
      turn: function () { look({ yaw: target().yaw + (reduceMotion ? Math.PI / 4 : Math.PI * 2) }, 6); },
      move: function () {
        var on = moveButton.getAttribute("aria-pressed") !== "true";
        moveButton.setAttribute("aria-pressed", String(on));
        stage.classList.toggle("is-moving", on);
      },
      reset: reset,
    };
    film.querySelectorAll("[data-career-view]").forEach(function (button) {
      button.addEventListener("click", function () { actions[button.getAttribute("data-career-view")](); });
    });

    stage.addEventListener("keydown", function (e) {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      var arrow = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
      if (arrow && (e.shiftKey || stage.classList.contains("is-moving"))) {
        look({ panX: target().panX + arrow[0] * 40, panY: target().panY + arrow[1] * 40 }, 0.2);
      } else if (arrow) {
        look({ yaw: target().yaw - arrow[0] * 0.26, tilt: target().tilt - arrow[1] * 0.12 }, 0.2);
      } else if (e.key === "+" || e.key === "=") actions.in();
      else if (e.key === "-") actions.out();
      else if (e.key === "0") reset();
      else return;
      e.preventDefault();
    });

    var pointers = {};
    function held() { return Object.keys(pointers).map(function (k) { return pointers[k]; }); }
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
      } else if (e.shiftKey || stage.classList.contains("is-moving")) {
        look({ panX: view.panX + dx, panY: view.panY + dy }, 0);
      } else {
        look({ yaw: view.yaw - dx * 0.0095, tilt: view.tilt + (e.pointerType === "touch" ? 0 : dy * 0.006) }, 0);
      }
    });
    function release(e) {
      delete pointers[e.pointerId];
      if (!held().length) stage.classList.remove("is-held");
    }
    stage.addEventListener("pointerup", release);
    stage.addEventListener("pointercancel", release);
    // One finger up or down still scrolls the page. Two fingers never do.
    stage.addEventListener("touchmove", function (e) {
      if (e.touches.length > 1 || stage.classList.contains("is-moving")) e.preventDefault();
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
    if (reduceMotion) time = TOTAL;
    setPlaying(false);
    render();
    new ResizeObserver(function () {
      layout();
      wake();
    }).observe(stage);
    if (document.fonts) document.fonts.ready.then(function () { layout(); wake(); });

    // Plays once by itself when half the stage is in view, and holds while
    // it is out of view.
    new IntersectionObserver(function (entries) {
      var inView = entries[entries.length - 1].intersectionRatio >= 0.5;
      if (inView && !autoplayed && !reduceMotion) {
        autoplayed = true;
        setPlaying(true);
      } else if (inView && resumeInView) {
        resumeInView = false;
        setPlaying(true);
      } else if (!inView && playing) {
        resumeInView = true;
        setPlaying(false);
      }
    }, { threshold: [0, 0.5] }).observe(stage);
  }

  document.querySelectorAll("[data-career-film]").forEach(setup);
})();
