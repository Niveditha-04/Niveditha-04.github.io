(function () {
  // One connected model of payment integrity work, in three steps. Providers
  // send in claims, an analytics bench turns them into features, groups and
  // scores, and a person reviews the leads. The drawing is a function of time,
  // so pausing and turning never get out of step. All data here is made up.

  const DURATIONS = [6.5, 12, 9.5];
  const STARTS = [0, 6.5, 18.5];
  const TOTAL = 28;
  const WHOLE = STARTS[2] + 5.4; // the camera starts back to the whole model
  const YAW = Math.PI / 4;
  const TILT = 0.6;
  const LIFT = 0.34; // the bench stands a little higher than the ground

  const PAPER = [254, 254, 254];
  const STONE = [246, 247, 247];
  const GREY = [222, 225, 226];
  const SLATE = [168, 175, 177];
  const GRAPHITE = [88, 95, 98];
  const TEAL = [70, 146, 148];
  const RED = [176, 80, 74];
  const INK = "#5c6366";
  const FAINT = "#b7bdbf";
  const LINE = "#8b9395";
  const ACCENT = "#1f6f73";
  const ALERT = "#b0504a";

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
  // Small print, a soft bar from afar and words once it is large enough to read.
  const note = (t, u, v, h, fill = INK, align = "left", weight = 500) => ({ ...text(t, u, v, h, fill, align, weight), fine: true });
  // Words on the floor only show up close.
  const floorNote = (...args) => ({ ...note(...args), quiet: true });
  const circle = (u, v, r, n = 32) => times(n, (i) => [u + r * Math.cos((i / n) * Math.PI * 2), v + r * Math.sin((i / n) * Math.PI * 2)]);
  const ring = (u, v, r, color, width, fill) => ({ p: circle(u, v, r), stroke: color, width: width || 1, fill, closed: true });
  function cross(u, v, s, fill) {
    const a = s / 6;
    const b = s / 2;
    return { p: [[-a, -b], [a, -b], [a, -a], [b, -a], [b, a], [a, a], [a, b], [-a, b], [-a, a], [-b, a], [-b, -a], [-a, -a]].map((q) => [u + q[0], v + q[1]]), fill, closed: true };
  }
  // A framed window with two panes and a sill.
  const pane = (u, v, w, h) => [
    rect(u, v, w, h, "#c5d3d5", LINE, 0.6),
    stroke([[u + w / 2, v], [u + w / 2, v + h]], "#f4f7f7", 0.8),
    stroke([[u - 0.03, v - 0.02], [u + w + 0.03, v - 0.02]], LINE, 0.9),
  ];
  function windows(w, low, high, columns, rows, skip) {
    const cw = w / columns;
    const rh = (high - low) / rows;
    return times(rows * columns, (i) => [i % columns, Math.floor(i / columns)])
      .filter(([c, r]) => !skip || !skip(c, r))
      .flatMap(([c, r]) => pane((c + 0.22) * cw, low + (r + 0.24) * rh, cw * 0.56, rh * 0.54));
  }
  const floors = (w, low, high, rows) => times(rows - 1, (r) => stroke([[0, low + ((r + 1) * (high - low)) / rows], [w, low + ((r + 1) * (high - low)) / rows]], "#d9dddd", 0.7));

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
  // A house whose gables face front and back, with seams on its roof.
  function house(w, d, wall, roof, color, roofColor, marks) {
    const x = w / 2;
    const y = d / 2;
    const slope = Math.hypot(x, roof);
    const seams = times(6, (k) => stroke([[((k + 1) * d) / 7, 0], [((k + 1) * d) / 7, slope]], "rgba(60,70,72,.22)", 0.7)).concat(stroke([[0, 0.06], [d, 0.06]], "rgba(60,70,72,.35)", 0.8));
    return {
      v: [[-x, -y, 0], [x, -y, 0], [x, y, 0], [-x, y, 0], [-x, -y, wall], [x, -y, wall], [x, y, wall], [-x, y, wall], [0, -y, wall + roof], [0, y, wall + roof]],
      faces: [
        { i: [3, 2, 6, 9, 7], o: [-x, y, 0], u: [1, 0, 0], w: [0, 0, 1], marks: marks.front },
        { i: [1, 0, 4, 8, 5], o: [x, -y, 0], u: [-1, 0, 0], w: [0, 0, 1], marks: marks.front },
        { i: [2, 1, 5, 6], o: [x, y, 0], u: [0, -1, 0], w: [0, 0, 1], marks: marks.side },
        { i: [0, 3, 7, 4], o: [-x, -y, 0], u: [0, 1, 0], w: [0, 0, 1], marks: marks.side },
        { i: [6, 5, 8, 9], color: roofColor, o: [x, y, wall], u: [0, -1, 0], w: [-x / slope, 0, roof / slope], marks: seams },
        { i: [4, 7, 9, 8], color: roofColor, o: [-x, -y, wall], u: [0, 1, 0], w: [x / slope, 0, roof / slope], marks: seams },
        { i: [0, 1, 2, 3] },
      ],
      color,
    };
  }
  function column(bottom, top, h, color, n = 16) {
    const v = circle(0, 0, bottom, n).map((p) => [...p, 0]).concat(circle(0, 0, top, n).map((p) => [...p, h]));
    const faces = times(n, (i) => ({ i: [(i + 1) % n, i, n + i, n + ((i + 1) % n)] }));
    faces.push({ i: times(n, (i) => 2 * n - 1 - i) }, { i: times(n, (i) => i) });
    return { v, faces, color, smooth: true };
  }

  // ---- Claim sheets, with a printed header, a table and a signature box ----
  const SHEET_W = 0.8;
  const SHEET_H = 1.05;
  // One made up clinic, provider 05, is followed from its claim to the desk. The
  // four values are its place from 0 to 100 on each signal.
  const NAMES = ["Cost per patient", "Inpatient share", "Procedure variety", "Claims per patient"];
  const RANKED = [
    ["Provider 05, clinic", [93, 84, 89, 78]], ["Provider 02, hospital", [88, 71, 75, 78]],
    ["Provider 06, specialist", [70, 52, 66, 56]], ["Provider 04, clinic", [60, 41, 45, 42]],
  ].map(([who, values]) => ({ who, values, score: Math.round(average(values)) }));
  const CLAIMS = [
    ["Provider 01, hospital", [["Ward stay", "2", "$1,800"], ["Blood test", "3", "$90"], ["Scan", "1", "$410"]], "$2,300"],
    ["Provider 05, clinic", [["Office visit", "1", "$120"], ["Blood test", "4", "$120"], ["Scan", "2", "$820"]], "$1,060"],
    ["Provider 03, clinic", [["Office visit", "1", "$110"], ["Vaccine", "1", "$45"], ["Blood test", "1", "$30"]], "$185"],
    ["Provider 02, hospital", [["Day surgery", "1", "$2,400"], ["Medicine", "5", "$150"], ["Office visit", "1", "$130"]], "$2,680"],
  ];
  const headed = (words, color) => [rect(0, 0.88, SHEET_W, 0.17, color), cross(0.11, 0.965, 0.1, "#fff"), note(words, 0.2, 0.945, 0.048, "#fff", "left", 700)];
  function claimMarks(line) {
    const [who, services, total] = CLAIMS[line];
    const color = line === 1 ? ACCENT : "#737b7d";
    const rows = [["Service", "Units", "Billed"], ...services];
    return [
      ...headed("Healthcare claim", color), note(who, 0.08, 0.8, 0.042, "#2f3638", "left", 700), note("Line of business " + (line + 1), 0.08, 0.725, 0.036),
      rect(0.08, 0.59, 0.64, 0.09, "#eceeee"), rect(0.08, 0.32, 0.64, 0.36, null, FAINT, 0.7),
      ...[0.41, 0.5, 0.59].map((v) => stroke([[0.08, v], [0.72, v]], "#c9cecf", 0.6)), ...[0.4, 0.54].map((u) => stroke([[u, 0.32], [u, 0.68]], "#c9cecf", 0.6)),
      ...rows.flatMap((row, i) => [[0.1, "left"], [0.47, "center"], [0.705, "right"]].map(([u, align], c) => note(row[c], u, 0.62 - i * 0.09, 0.034, i ? INK : "#2f3638", align, i ? 500 : 700))),
      note("Total", 0.1, 0.24, 0.042, "#2f3638", "left", 700), note(total, 0.705, 0.24, 0.042, "#2f3638", "right", 700),
      note("Made up", 0.08, 0.11, 0.034), rect(0.44, 0.08, 0.28, 0.1, null, color, 0.9), note("Submitted", 0.58, 0.112, 0.036, color, "center", 700),
    ];
  }
  function leadMarks(place) {
    const { who, values, score } = RANKED[place];
    const color = place ? "#737b7d" : ACCENT;
    return [
      ...headed("Lead " + (place + 1), color), text(String(place + 1), 0.72, 0.915, 0.13, "#fff", "right", 700),
      note(who, 0.08, 0.8, 0.042, "#2f3638", "left", 700), note("Why it is on the list", 0.08, 0.725, 0.036),
      ...NAMES.flatMap((name, i) => {
        const v = 0.62 - i * 0.085;
        return [note(name, 0.1, v, 0.036), note(String(values[i]), 0.705, v, 0.04, "#2f3638", "right", 700), stroke([[0.08, v - 0.028], [0.72, v - 0.028]], "#d3d8d8", 0.6)];
      }),
      note("Risk score", 0.08, 0.26, 0.042, "#2f3638", "left", 700), note(String(score), 0.705, 0.255, 0.055, color, "right", 700),
      rect(0.08, 0.17, 0.64, 0.055, "#e6e9e9"), rect(0.08, 0.17, 0.0064 * score, 0.055, place ? "#7f9fa1" : ACCENT),
      note("A lead, not proof of fraud", 0.08, 0.08, 0.036),
    ];
  }
  const flatSheet = (marks) => box(SHEET_W, SHEET_H, 0.028, PAPER, { top: marks }, { edge: "#a3abad" });
  const uprightSheet = (marks) => box(SHEET_W, 0.035, SHEET_H, PAPER, { front: marks }, { bright: true });
  const FLAT = times(4, (i) => flatSheet(claimMarks(i)));
  // A sheet with another on top of it, where only its edges show.
  const COVERED = times(4, (i) => flatSheet([rect(0, 0.88, SHEET_W, 0.17, i === 1 ? ACCENT : "#737b7d")]));
  const UPRIGHT = times(4, (i) => uprightSheet(claimMarks(i)));
  const LEADS = times(4, (i) => uprightSheet(leadMarks(i)));
  const LEADS_FLAT = times(4, (i) => flatSheet(leadMarks(i)));

  // ---- Providers ----
  const roofline = (w, d) => [rect(0.07, 0.07, w - 0.14, d - 0.14, "#eceeee", LINE, 0.7)];
  const vents = (w, n, gap) => times(n, (i) => stroke([[0.08, 0.05 + i * gap], [w - 0.08, 0.05 + i * gap]], LINE, 0.7));
  const facade = (w, high, columns, rows, skip) => windows(w, 0.12, high, columns, rows, skip).concat(floors(w, 0.12, high, rows));
  const HOSPITAL = [
    [box(1.25, 1.5, 2.9, STONE, {
      front: windows(1.25, 0.2, 2.2, 3, 6).concat(floors(1.25, 0.2, 2.2, 6), cross(0.625, 2.54, 0.46, ACCENT), note("Hospital", 0.625, 2.79, 0.075, ACCENT, "center", 700)),
      side: windows(1.5, 0.2, 2.2, 4, 6).concat(floors(1.5, 0.2, 2.2, 6), cross(0.75, 2.54, 0.46, ACCENT), note("Provider 01", 0.75, 2.79, 0.075, ACCENT, "center", 700)),
      top: roofline(1.25, 1.5),
    }), -1.15, -0.1, 0],
    [box(0.5, 0.55, 0.22, GREY, { front: vents(0.5, 3, 0.06), side: vents(0.55, 3, 0.06), top: [ring(0.25, 0.27, 0.16, LINE, 0.8)] }), -1.3, -0.3, 2.9],
    [box(2.2, 1.5, 1.6, STONE, {
      front: facade(2.2, 1.52, 6, 3, (c, r) => r === 0 && (c === 2 || c === 3)).concat(
        rect(0.8, 0, 0.6, 0.46, "#dfe8e9", LINE, 0.9), stroke([[1.1, 0], [1.1, 0.46]], LINE, 0.9), stroke([[1.05, 0.18], [1.05, 0.28]], INK, 1), stroke([[1.15, 0.18], [1.15, 0.28]], INK, 1)
      ),
      side: facade(1.5, 1.52, 4, 3),
      top: roofline(2.2, 1.5),
    }), 0.6, -0.1, 0],
    ...[[0.15, -0.35], [0.95, -0.2]].map(([x, y]) => [box(0.55, 0.42, 0.2, GREY, { front: vents(0.55, 3, 0.05), side: vents(0.42, 3, 0.05), top: [ring(0.16, 0.21, 0.11, LINE, 0.8), ring(0.4, 0.21, 0.11, LINE, 0.8)] }), x, y, 1.6]),
    [box(1.3, 1.1, 0.75, STONE, {
      front: windows(1.3, 0.12, 0.62, 4, 1).concat(note("Emergency", 0.65, 0.655, 0.055, ALERT, "center", 700)),
      side: windows(1.1, 0.12, 0.62, 3, 1).concat(note("Outpatients", 0.55, 0.655, 0.055, INK, "center", 700)),
      top: roofline(1.3, 1.1).concat(ring(0.65, 0.55, 0.38, LINE, 1.3), stroke([[0.53, 0.38], [0.53, 0.72]], LINE, 1.6), stroke([[0.77, 0.38], [0.77, 0.72]], LINE, 1.6), stroke([[0.53, 0.55], [0.77, 0.55]], LINE, 1.6)),
    }), -1.12, 1.22, 0],
    [box(1, 0.5, 0.09, GRAPHITE, { front: [note("Main entrance", 0.5, 0.024, 0.045, "#fff", "center", 700)] }), 0.6, 0.92, 0.52],
    [box(0.05, 0.05, 0.52, SLATE), 0.16, 1.1, 0],
    [box(0.05, 0.05, 0.52, SLATE), 1.04, 1.1, 0],
  ];
  const HOSPITAL_AT = [-1.15, -0.85];
  const CLINICS = [{ x: 2.05, y: -1.35, teal: true, name: "Provider 05" }, { x: -2.75, y: 1.75, name: "Provider 03" }].map((c) => {
    const w = 1.2;
    const d = 1.15;
    const front = [
      rect(w / 2 - 0.14, 0, 0.28, 0.42, c.teal ? ACCENT : "#7d8688", INK, 0.7),
      { p: circle(w / 2 + 0.08, 0.2, 0.014, 8), fill: "#fff", closed: true },
      rect(w / 2 - 0.24, 0.45, 0.48, 0.09, "#fff", LINE, 0.7), note("Clinic", w / 2, 0.475, 0.045, INK, "center", 700), note(c.name, w / 2, 0.585, 0.038, INK, "center", 700),
      cross(w / 2, 0.8, 0.24, c.teal ? ACCENT : "#7d8688"),
      ...pane(0.12, 0.2, 0.21, 0.25),
      ...pane(w - 0.33, 0.2, 0.21, 0.25),
    ];
    return { ...c, m: house(w, d, 0.68, 0.46, STONE, c.teal ? TEAL : GREY, { front, side: windows(d, 0.14, 0.56, 3, 1).concat(note(c.name, d / 2, 0.59, 0.045, INK, "center", 700)) }) };
  });
  const STEP = box(0.34, 0.16, 0.05, GREY);
  const TRAYS = times(4, (i) => { const name = note("Line of business " + (i + 1), 0.49, 0.018, 0.04, "#3f4749", "center", 700); return box(0.98, 1.2, 0.07, GREY, { front: [name], side: [{ ...name, at: [0.6, 0.018] }] }); });
  const STACKS = [7, 10, 5, 8]; // four lines of business, each with its own volume

  // ---- Synthetic providers for the anomaly plate, and their real neighbours ----
  const GROUPS = (() => {
    const r = random(41);
    const normal = () => Math.sqrt(-2 * Math.log(r())) * Math.cos(6.2832 * r());
    return [[0.82, 2.2, 0.17], [2.2, 2.32, 0.15], [0.98, 0.82, 0.18]].map(([x, y, s]) => {
      const points = [];
      while (points.length < 10) {
        const p = [x + s * normal(), y + s * normal()];
        if (Math.hypot(p[0] - x, p[1] - y) < s * 2.1 && points.every((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) > 0.115)) points.push(p);
      }
      const centre = [average(points.map((p) => p[0])), average(points.map((p) => p[1]))];
      return { points, centre, reach: Math.max(...points.map((p) => Math.hypot(p[0] - centre[0], p[1] - centre[1]))) + 0.13 };
    });
  })();
  const UNUSUAL = [2.18, 1.02];
  const NEAREST = GROUPS.flatMap((g) => g.points)
    .sort((a, b) => Math.hypot(a[0] - UNUSUAL[0], a[1] - UNUSUAL[1]) - Math.hypot(b[0] - UNUSUAL[0], b[1] - UNUSUAL[1]))
    .slice(0, 5);

  // ---- Panels. Four signals, by the skew of the raw curve and the scaled value. ----
  const SIGNALS = [0.95, 0.6, 0.8, 0.45].map((skew, i) => [skew, RANKED[0].values[i]]);
  const SCORE = RANKED[0].score;
  // Provider profiles. A high inpatient share is normal for a hospital. The
  // clinic in row five is high on several features at once.
  const COLUMNS = [["Cost per", "patient"], ["Inpatient", "share"], ["Procedure", "variety"], ["Claims per", "patient"], ["Average", "claim"], ["Patients", "seen"], ["Services", "per visit"]];
  const PROFILES = [
    ["Hospital", [0.58, 0.88, 0.71, 0.42, 0.66, 0.92, 0.55]], ["Hospital", [0.74, 0.79, 0.68, 0.61, 0.72, 0.81, 0.49]], ["Clinic", [0.21, 0.04, 0.17, 0.3, 0.12, 0.24, 0.28]],
    ["Clinic", [0.33, 0.06, 0.25, 0.37, 0.19, 0.31, 0.22]], ["Clinic", [0.95, 0.87, 0.91, 0.77, 0.82, 0.18, 0.9]], ["Specialist", [0.54, 0.35, 0.4, 0.46, 0.63, 0.27, 0.51]],
  ];
  const FEATURES = (() => { const r = random(9); return times(42, () => 0.25 + 0.75 * r()); })();
  const PANEL_W = 3.5;
  const PANEL_H = 2.35;
  const panel = (marks) => box(PANEL_W, 0.07, PANEL_H, PAPER, { front: marks }, { bright: true });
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
  const matrixPanel = () => kept((p) => {
    const x = 0.52;
    const y = 0.16;
    const cw = (PANEL_W - x - 0.14) / 7;
    const rh = 0.235;
    const marks = [stroke([[x, 1.88], [PANEL_W - 0.14, 1.88]], LINE, 0.8), note("40+ features for each provider, one bar each", x, 2.25, 0.055, "#2f3638", "left", 700), note("Made up values, scaled from 0 to 1", x, 0.065, 0.05)];
    FEATURES.forEach((h, i) => {
      const u = x + 0.04 + (i * (PANEL_W - x - 0.22)) / 41;
      const grow = seg(p, 0.45 + i * 0.008, 0.6 + i * 0.008);
      if (grow) marks.push(stroke([[u, 1.88], [u, 1.88 + h * 0.33 * grow]], i % 6 === 2 ? ACCENT : "#8d9597", i % 6 === 2 ? 1.7 : 1.1));
    });
    marks.push(rect(x, y + 6 * rh, 7 * cw, 0.18, "#e4e8e8"));
    COLUMNS.forEach((words, c) => words.forEach((word, i) => marks.push(note(word, x + (c + 0.5) * cw, y + 6 * rh + 0.105 - i * 0.07, 0.044, "#2f3638", "center", 700))));
    PROFILES.forEach(([kind, row], r) => {
      const v = y + (5 - r) * rh;
      if (p > r * 0.1) marks.push(note("Provider 0" + (r + 1), 0.12, v + rh * 0.55, 0.045, r === 4 ? ACCENT : "#2f3638", "left", 700), note(kind, 0.12, v + rh * 0.22, 0.04));
      row.forEach((q, c) => {
        const here = clamp((p - r * 0.1 - c * 0.02) * 12, 0, 1);
        const high = q > 0.86;
        marks.push(rect(x + c * cw, v, cw, rh, null, "#d4d9d9", 0.6));
        if (!here) return;
        marks.push({ ...rect(x + c * cw, v, cw, rh, high ? ACCENT : `rgba(70,146,148,${(q * 0.34).toFixed(2)})`, "#d4d9d9", 0.6), o: here });
        marks.push({ ...text(q.toFixed(2).slice(1), x + (c + 0.5) * cw, v + rh * 0.27, 0.135, high ? "#fff" : "#4d5557", "center", high ? 700 : 500), o: here });
      });
    });
    marks.push(rect(x, y, 7 * cw, 6 * rh + 0.18, null, LINE, 1));
    return panel(marks);
  });
  // Raw skewed curve, its log scaled form, then its place from 0 to 100.
  const scorePanel = () => kept((p) => {
    const marks = [];
    SIGNALS.forEach(([skew, value], k) => {
      const v = 0.62 + (3 - k) * 0.4;
      const curve = (u, w, at, fn) => {
        const show = seg(p, at + k * 0.03, at + 0.16 + k * 0.03);
        if (!show) return;
        const ys = times(33, (i) => fn(i / 32));
        const top = Math.max(...ys);
        const line = ys.map((y, i) => [u + (w * i) / 32, v + 0.06 + (0.27 * show * y) / top]);
        marks.push({ p: [[u, v + 0.06], ...line, [u + w, v + 0.06]], fill: "rgba(92,99,102,.13)", closed: true }, stroke(line, INK, 1.1), stroke([[u, v + 0.06], [u + w, v + 0.06]], LINE, 0.8));
      };
      curve(0.14, 0.82, 0, (x) => { const z = Math.max(x * 7, 0.02); return Math.exp(-0.5 * (Math.log(z) / skew) ** 2) / z; });
      curve(1.16, 0.82, 0.22, (x) => Math.exp(-0.5 * ((x * 7 - 3.5) / (skew * 1.35)) ** 2));
      const track = seg(p, 0.42, 0.5);
      if (!track) return;
      const at = value * seg(p, 0.48 + k * 0.03, 0.66 + k * 0.03);
      const u = 2.2;
      const w = 1.14;
      marks.push(stroke([[u, v + 0.14], [u + w * track, v + 0.14]], LINE, 1.1));
      times(5, (i) => marks.push({ ...stroke([[u + (w * i) / 4, v + 0.1], [u + (w * i) / 4, v + 0.18]], LINE, 0.8), o: track }));
      marks.push(stroke([[u, v + 0.14], [u + (w * at) / 100, v + 0.14]], "#6fa9ab", 2), { p: circle(u + (w * at) / 100, v + 0.14, 0.06, 18), fill: ACCENT, closed: true, o: track });
      marks.push(note(String(Math.round(at)), u + (w * at) / 100, v + 0.225, 0.07, ACCENT, "center", 700), ...[0, 50, 100].map((n) => note(String(n), u + (w * n) / 100, v + 0.035, 0.036, INK, "center")));
    });
    NAMES.forEach((name, k) => marks.push(note(name, 0.14, 0.982 + (3 - k) * 0.4, 0.042, INK, "left", 700)));
    [["Raw values", 0.14, 0], ["On a log scale", 1.16, 0.22], ["Place among peers, 0 to 100", 2.2, 0.42]].forEach(([words, u, from]) => { if (p >= from) marks.push(note(words, u, 2.272, 0.048, "#2f3638", "left", 700)); });
    marks.push(note("Combined score for Provider 05, ranked within its region. Made up values.", 0.42, 0.085, 0.048));
    [1.06, 2.09].forEach((u) => marks.push(stroke([[u, 0.66], [u, 2.2]], "#e1e5e5", 0.8)));
    marks.push(stroke([[0.14, 0.55], [3.34, 0.55]], LINE, 0.9), rect(0.14, 0.2, 2.72, 0.19, "#e8ebeb", LINE, 0.7));
    const total = seg(p, 0.76, 0.98);
    if (total) marks.push(rect(0.14, 0.2, (2.72 * SCORE * total) / 100, 0.19, ACCENT), text(String(Math.round(SCORE * total)), 3.34, 0.18, 0.27, ACCENT, "right", 700));
    return panel(marks);
  });
  const anomalyPlate = () => kept((p) => {
    const marks = times(5, (i) => [stroke([[(i + 1) * 0.5, 0], [(i + 1) * 0.5, 3]], "#dde8e8", 0.6), stroke([[0, (i + 1) * 0.5], [3, (i + 1) * 0.5]], "#dde8e8", 0.6)]).flat();
    marks.push(note("Each dot is one provider, placed by how it bills", 0.12, 2.86, 0.052, "#2f3638", "left", 700));
    const grouped = seg(p, 0.35, 0.6);
    const found = seg(p, 0.66, 0.9);
    if (grouped) {
      GROUPS.forEach(({ centre: [x, y], reach }, i) => {
        marks.push({ ...ring(x, y, reach * lerp(0.6, 1, grouped), LINE, 1, "rgba(92,99,102,.08)"), o: grouped });
        marks.push(stroke([[x - 0.05, y], [x + 0.05, y]], INK, 1.1), stroke([[x, y - 0.05], [x, y + 0.05]], INK, 1.1));
        const v = i === 1 ? y + reach + 0.11 : y - reach - 0.1;
        marks.push({ ...note(["Hospitals", "Specialists", "Clinics"][i], x, v, 0.06, "#2f3638", "center", 700), o: grouped }, { ...note("BIRCH group " + (i + 1), x, v - 0.075, 0.05, INK, "center"), o: grouped });
      });
    }
    if (found) {
      NEAREST.forEach((q) => marks.push(stroke([UNUSUAL, [lerp(UNUSUAL[0], q[0], found), lerp(UNUSUAL[1], q[1], found)]], "#cf938e", 1.1)));
      marks.push({ ...ring(UNUSUAL[0], UNUSUAL[1], 0.2, ALERT, 1.5, "rgba(176,80,74,.08)"), o: found });
      marks.push({ ...note("Provider 05", UNUSUAL[0], UNUSUAL[1] - 0.32, 0.065, ALERT, "center", 700), o: found }, { ...note("LOF compares it with its 5 nearest", UNUSUAL[0], UNUSUAL[1] - 0.41, 0.048, INK, "center"), o: found });
    }
    return box(3, 3, 0.08, [238, 246, 246], { top: marks });
  });
  const FOOT = box(0.12, 0.3, 0.09, GRAPHITE);
  const RECORDS = [box(1.06, 1.95, 0.05, GREY), box(0.04, 1.95, 0.34, STONE, { side: [note("Claims history, filed by provider", 0.975, 0.145, 0.065, INK, "center", 700)] }), box(1.06, 0.04, 0.34, GREY, { front: [rect(0.28, 0.1, 0.5, 0.14, "#fff", INK, 0.9), note("Past claims", 0.53, 0.145, 0.052, "#2f3638", "center", 700)] })];
  
  const PINS = times(11, (i) => column(0.085, 0.085, lerp(0.1, 0.3, i / 10), mix([205, 210, 211], TEAL, i / 10)));
  const FIRED = [2, 5, 6, 10];
  const rackBase = (raised) => box(3.3, 0.42, 0.05, GREY, { top: times(12, (i) => { const on = raised && FIRED.includes(i); const u = 0.165 + i * 0.27; return [note(String(i + 1), u, 0.07, 0.042, on ? ACCENT : INK, "center", 700), note(on ? "Raised" : "Quiet", u, 0.02, 0.034, on ? ACCENT : INK, "center", on ? 700 : 500)]; }).flat() });
  const RACKS = [false, true].map(rackBase);

  // ---- The review desk, as parts with a place beside the desk's centre ----
  const LEDGES = ["Read first", "Second", "Third", "Fourth"].map((words, i) => {
    const h = 0.62 - i * 0.17;
    return box(0.92, 0.46, h, i ? [238, 240, 240] : [214, 230, 230], { front: [stroke([[0, h - 0.05], [0.92, h - 0.05]], i ? LINE : ACCENT, 1), note(words, 0.46, i === 3 ? 0.014 : h - 0.15, i === 3 ? 0.04 : 0.065, i ? INK : ACCENT, "center", 700)] });
  });
  // What the investigator asks. The decision is theirs.
  const NOTES = box(0.68, 0.84, 0.03, PAPER, { top: [
    note("Review notes", 0.07, 0.73, 0.055, "#2f3638", "left", 700), stroke([[0.07, 0.7], [0.61, 0.7]], LINE, 0.8),
    ...["Is it a mistake?", "Normal for its peers?", "What do records show?"].flatMap((words, i) => [rect(0.07, 0.565 - i * 0.13, 0.045, 0.045, null, INK, 0.8), note(words, 0.14, 0.57 - i * 0.13, 0.036)]),
    note("The investigator decides.", 0.07, 0.13, 0.04, ACCENT, "left", 700),
  ] }, { edge: "#a3abad" });
  const PLATE = box(0.86, 0.1, 0.16, STONE, { front: [note("Fraud investigator", 0.43, 0.055, 0.062, "#2f3638", "center", 700)] });
  const DESK = [
    [box(3, 1.45, 0.09, PAPER), 0, 0, 0.92],
    [NOTES, -1.02, -0.02, 1.01],
    [PLATE, -1, 0.62, 1.01],
    [box(0.09, 1.3, 0.92, GREY), -1.38, 0, 0],
    [box(0.09, 1.3, 0.92, GREY), 1.38, 0, 0],
    [box(0.74, 1.1, 0.72, STONE, { front: ["Closed", "In review", "New leads"].flatMap((words, i) => { const v = 0.02 + i * 0.23; return [rect(0.04, v, 0.66, 0.21, "#f8f9f9", LINE, 0.8), stroke([[0.3, v + 0.15], [0.44, v + 0.15]], INK, 1.2), note(words, 0.37, v + 0.028, 0.052, INK, "center", 700)]; }) }), 0.94, 0, 0.18],
    [box(2, 0.05, 0.5, STONE), -0.36, -0.4, 0.4],
    [box(0.72, 0.08, 1.05, SLATE), -0.2, -1.62, 0.5],
    [box(0.72, 0.66, 0.09, SLATE), -0.2, -1.22, 0.48],
    [column(0.05, 0.05, 0.42, GRAPHITE), -0.2, -1.22, 0.06],
    [column(0.3, 0.26, 0.06, GRAPHITE), -0.2, -1.22, 0],
    [column(0.23, 0.33, 0.62, GRAPHITE, 20), -0.2, -1.12, 0.57],
    [column(0.33, 0.13, 0.13, GRAPHITE, 20), -0.2, -1.12, 1.19],
    [column(0.085, 0.085, 0.1, PAPER), -0.2, -1.12, 1.32],
    [box(0.13, 0.72, 0.11, GRAPHITE), -0.48, -0.5, 1.01],
    [box(0.13, 0.72, 0.11, GRAPHITE), 0.08, -0.5, 1.01],
    [column(0.16, 0.14, 0.04, GRAPHITE), 1.22, -0.5, 1.01],
    [column(0.022, 0.022, 0.62, GRAPHITE, 8), 1.22, -0.5, 1.05],
    [column(0.23, 0.1, 0.2, GRAPHITE), 1.22, -0.5, 1.67],
  ];
  const BALLS = [[-0.2, -1.12, 1.58, 0.2], [-0.48, -0.09, 1.08, 0.065], [0.08, -0.09, 1.08, 0.065]];

  // ---- Arrangements. A wide stage sets the three areas side by side. A narrow
  // one steps them down the stage, left, right and left again, so each stays large
  // and its words fit beside it. ----
  const CITY = [7.6, 5.3];
  const BENCH = [7.6, 5.6];
  const REVIEW = [8, 4.5];
  const LEAD_AT = [-3.35, -1.05];
  const DESK_AT = [2.2, 1];
  const flow = (p) => stroke(p, ACCENT, 1.7);

  function arrange(width, height) {
    const L = { row: width > height * 1.1, city: [0, 0], stack: -0.55, tray: [-2.95, 0.35], inlet: 0.35, spine: -1.7, matrix: -2.02, score: 1.68 };
    if (L.row) Object.assign(L, { bench: [6.2, -7.25], review: [12.4, -14.1], leadRow: -0.3, leadTick: -0.78 });
    else {
      // Words keep their size, so on the smallest phones the areas move apart.
      const out = clamp((345 - width) / 28, 0, 4);
      Object.assign(L, { bench: [10.4 + out * 0.45, 3.3], review: [13.9 + out * 0.45, 14.3 + out], tray: [-3.05, -0.88], inlet: -0.88, leadRow: -1.75, leadTick: -1.3 });
    }

    // Paths. Claims leave the stacks and cross to the bench. Leads go on to the desk.
    const [cx, cy] = L.city;
    const [bx, by] = L.bench;
    const [dx, dy] = L.review;
    const [tx, ty] = [bx + L.tray[0], by + L.tray[1]];
    const start = [cx + L.stack, cy + 1.08];
    const turn = dy + L.leadRow;
    const outlet = bx + 3.5;
    L.claimPath = L.row ? [start, [tx, cy + 1.08], [tx, ty + 0.9]] : [start, [cx + 3.4, cy + 1.08], [cx + 3.4, ty], [tx, ty]];
    L.leadPath = [[bx + 3.2, by - 1.4], [outlet, by - 1.4], [outlet, turn], [dx - 0.41, turn], [dx + LEAD_AT[0], turn]];
    // Each bridge runs from the edge of one area to the edge of the next, as
    // two ends.
    L.bridges = L.row
      ? [[tx, cy - 2.65, tx, by + 2.8], [outlet, by - 2.8, outlet, dy + 2.25]]
      : [[cx + 3.8, ty, bx - 3.8, ty], [outlet, by + 2.8, outlet, dy - 2.25]];
    L.pivot = [(cx + dx) / 2, (cy + dy) / 2, 0.8];
    const top = LIFT + 2.35;
    // The outline of each area, which the camera fits to the stage.
    const slab = ([x, y], [w, d], z) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].flatMap(([i, j]) => [z, z - 0.35].map((h) => [x + (i * w) / 2, y + (j * d) / 2, h]));
    L.areas = [
      slab(L.city, CITY, 0).concat([[-2.95, -1.75], [-1.65, -1.75], [-1.65, -0.15], [-2.95, -0.15]].map(([x, y]) => [cx + x, cy + y, 3.2])),
      slab(L.bench, BENCH, LIFT).concat([L.matrix - 1.85, L.score + 1.85].map((x) => [bx + x, by - 2.42, top + 0.05])),
      slab(L.review, REVIEW, 0).concat([[dx - 3.35, dy - 1, 1.75], [dx + 2, dy, 2.2], [dx + 3.6, dy + 1.4, 2.2]]),
    ];
    L.corners = L.areas.flat();
    L.middles = L.areas.map((points) => [0, 1, 2].map((i) => {
      const along = points.map((p) => p[i]);
      return (Math.min(...along) + Math.max(...along)) / 2;
    }));
    // How far the middle of a close view can go, well inside each area.
    L.reach = [[L.city, CITY, 0], [L.bench, BENCH, LIFT], [L.review, REVIEW, 0]].map(([[x, y], [w, d], z]) =>
      [[-1, -1], [-1, 1], [1, 1], [1, -1]].map(([i, j]) => [x + i * w * 0.4, y + j * d * 0.4, z]));
    // The edges labels keep clear of. Below, the front of each area. Above, the
    // tops of the two panels and of the files.
    const front = ([x, y], [w, d], z) => [[-1, 1], [1, 1], [1, -1]].map(([i, j]) => [x + (i * w) / 2, y + (j * d) / 2, z - 0.35]);
    const panel = (x) => [[bx + x - 1.75, by - 2.35, top], [bx + x + 1.75, by - 2.35, top]];
    L.edges = {
      city: front(L.city, CITY, 0), bench: front(L.bench, BENCH, LIFT), review: front(L.review, REVIEW, 0),
      roofs: [[-2.95, -0.15, 3.2], [-1.65, -1.75, 3.2], [0.9, -1.6, 2.1], [2.9, -1.5, 1.5], [3.8, -2.65, 0]].map(([x, y, z]) => [cx + x, cy + y, z]),
      lane: [[outlet + 0.3, dy - 2.25, -0.2], [outlet + 0.3, by + 2.8, -0.2]],
      panels: panel(L.matrix).concat(panel(L.score)), files: [[dx - 3.35, dy - 1.05, 1.75], [dx + 0.1, dy - 1.05, 1.05]],
    };
    // Each label hangs from a point on its own object. The next two values say
    // which part of the label touches that point, then two add a gap. Last come
    // the side it moves to, up or down, and the edges it has to clear.
    const near = {
      providers: [cx - 1.65, cy - 1.6, 2.7, 0, 0.5, 14, 0, -1],
      score: L.row ? [bx + L.score - 1.4, by - 2.35, top, 0, 1, 0, -8, -1, "panels"] : [bx + 3.8, by - 2.8, top, 1, 1, 0, -8, -1, "panels"],
      leads: [dx - 2.2, dy - 1.05, 1.75, 0, 1, 0, -8, -1, "files"],
      features: [bx + L.matrix - 1.6, by - 2.35, top, 0, 1, 0, -8, -1, "panels"],
      claims: [cx - 3.8, cy + 2.65, -0.35, 0, 0, 0, 8, 1, "city"],
      bench: [bx - 3.8, by + 2.8, 0, 0, 0, 0, 8, 1, "bench"],
      triggers: [bx + 3.8, by - 2.8, 0, L.row ? 0.8 : 1, 0, 0, 8, 1, "bench"],
      review: [dx + 4, dy + 2, -0.35, 0.5, 0, 0, 8, 1, "review"],
      anomaly: [bx + 3.8, by + 2.2, 0, L.row ? 0 : 0.75, 0, 0, 8, 1, "bench"],
    };
    L.near = near;
    L.whole = L.row
      ? {
        ...near,
        bench: [bx - 3.6, by + 2.8, 0, 0.42, 0, 0, 8, 1, "city", "bench"],
        triggers: [bx + 3.8, by - 2.5, 0, 0.5, 0, 0, 8, 1, "bench", "review"],
      }
      : {
        // Right of the city and above the bench, from the bottom up.
        score: [bx + 3.8, by - 2.8, top, 1, 1, 0, -6, -1, "panels", "roofs"],
        features: [bx + 3.8, by - 2.8, top, 1, 1, 0, -6, -1, "panels", "roofs"],
        providers: [cx - 2.3, cy - 0.95, 3.2, 0.75, 1, 0, -6, -1, "roofs"],
        // Left of the bench, under the city.
        claims: [cx - 3.8, cy + 2.65, -0.35, 0, 0, 0, 8, 1, "city"],
        bench: [cx - 3.8, cy + 2.65, -0.35, 0, 0, 0, 8, 1, "city"],
        leads: [cx - 3.8, cy + 2.65, -0.35, 0, 0, 0, 8, 1, "city"],
        // Right of the review desk, then under it.
        triggers: [bx + 3.8, by - 2.8, 0, 1, 0, 0, 8, 1, "bench", "lane"],
        anomaly: [bx + 3.8, by - 2.8, 0, 1, 0, 0, 8, 1, "bench", "lane"],
        review: [cx - 3.8, cy + 2.65, -0.35, 0, 0, 0, 8, 1, "review"],
      };
    // What each label names, as a point on the model and a size around it.
    L.names = {
      providers: [cx - 2.3, cy - 0.95, 2.2, 1.1], claims: [cx + 1, cy + 1.9, 0.3, 1.4], bench: [bx - 3.6, by + 1.6, LIFT, 0.4],
      features: [bx + L.matrix, by - 2.35, 1.9, 1.7], score: [bx + L.score, by - 2.35, 1.9, 1.7], triggers: [bx + 1.9, by - 1.4, 0.5, 1.2],
      anomaly: [bx + 1.95, by + 1.05, 0.4, 1.4], leads: [dx - 2.2, dy - 1.05, 0.9, 1.4], review: [dx + 2.2, dy + 0.8, 0.9, 1.5],
    };
    // Where a connector can meet each object, as points on the object itself.
    const on = (x, y, z, list) => list.map(([a, b, c]) => [x + a, y + b, z + c]);
    const spaced = (n, from, step) => times(n, (i) => from + i * step);
    const board = (x) => on(bx + x, by - 2.35, top, spaced(5, -1.6, 0.8).flatMap((a) => [[a, 0, -0.03], [a, 0, -1.9]]).concat([[-1.72, 0, -0.6], [-1.72, 0, -1.3], [1.72, 0, -0.6], [1.72, 0, -1.3]]));
    L.anchors = {
      providers: on(cx, cy, 0, [[-2.45, -0.45, 3.1], [-2.85, -0.3, 2.9], [-1.75, -0.3, 2.9], [-1.75, -1.6, 2.9], [-2.85, -1.6, 2.9], [0.2, -0.2, 1.6], [0.8, -1.5, 1.6], [2.05, -1.35, 1.2]]),
      claims: STACKS.flatMap((count, k) => on(cx + L.stack + k * 1.12, cy + 1.9, 0.07 + count * 0.052, [[0, 0, 0], [-0.38, 0.5, 0], [0.38, 0.5, 0], [0, 0.55, -0.12], [-0.4, 0, -0.12], [0.4, 0, -0.12], [0, -0.5, 0]])),
      bench: on(bx, by, LIFT, spaced(7, -3.6, 1.2).flatMap((a) => [[a, 2.75, -0.05], [a, -2.75, -0.05]]).concat(spaced(5, -2.4, 1.2).flatMap((b) => [[-3.75, b, -0.05], [3.75, b, -0.05]])).concat([[-3.78, 2.78, -0.05], [3.78, 2.78, -0.05], [3.78, -2.78, -0.05], [-3.78, -2.78, -0.05]])),
      features: board(L.matrix),
      score: board(L.score),
      triggers: on(bx + 1.9, by - 1.4, LIFT, spaced(6, -1.485, 0.594).map((a) => [a, 0.12, 0.08]).concat([[1.6, 0, 0.03], [-1.6, 0, 0.03]], FIRED.map((i) => [-1.485 + i * 0.27, 0, 0.32]))),
      anomaly: on(bx + 1.95, by + 1.05, LIFT + 0.12, GROUPS.map(({ centre }) => [centre[0] - 1.5, 1.5 - centre[1], 0]).concat([[-1.45, 0, 0], [1.45, 0, 0], [0, 1.45, 0], [0, -1.45, 0], [-1.45, 1.4, 0], [1.45, 1.4, 0], [-0.7, 1.45, 0], [0.7, 1.45, 0], [1.45, 0.7, 0], [-1.45, 0.7, 0]])),
      leads: LEADS.flatMap((_, i) => on(dx + LEAD_AT[0] + i * 0.98, dy + LEAD_AT[1] + 0.02, 0.62 - i * 0.17, [[0, 0, SHEET_H - 0.04], [-0.36, 0, SHEET_H - 0.04], [0.36, 0, SHEET_H - 0.04], [-0.38, 0, 0.5], [0.38, 0, 0.5], [0, 0.25, -0.3]])),
      review: on(dx + DESK_AT[0], dy + DESK_AT[1], 0, [[-1.45, 0.7, 0.95], [0, 0.72, 0.95], [1.45, 0.7, 0.95], [-1.45, -0.6, 0.95], [1.45, -0.6, 0.95], [-1.38, 0.62, 0.3], [0.94, 0.55, 0.4], [1.4, 0.6, 0.3], [-0.2, -1.12, 1.76], [-0.2, -1.62, 1.4]]),
    };
    return L;
  }
  // Everything that stands on the model at one moment.
  function scene(L, t, parts) {
    const nodes = [];
    let origin = [0, 0, 0];
    let of = null; // the label these things belong to
    function add(n) {
      nodes.push(Object.assign(n, { of, x: (n.x || 0) + origin[0], y: (n.y || 0) + origin[1], z: (n.z || 0) + origin[2] }));
    }
    // Lines on a plate are kept in world places and cut to its top.
    const onPlate = (marks, w, d, x, y) => {
      const put = (q) => [q[0] - x + w / 2, d / 2 - q[1] + y];
      return marks.map((m) => (m.t ? { ...m, at: put(m.at) } : { ...m, p: m.p.map(put) }));
    };
    function plate([x, y], [w, d], thick, color, marks, o) {
      origin = [0, 0, 0];
      add({ m: box(w, d, thick, color, { top: onPlate(marks, w, d, x, y) }), x, y, z: (color === PAPER ? LIFT : 0) - thick, plate: true, o });
    }
    // The part of a path that crosses a rectangle.
    function crossing(path, x, y, w, d) {
      const out = [];
      path.slice(1).forEach((q, i) => {
        const p = path[i];
        const a = [clamp(p[0], x - w / 2, x + w / 2), clamp(p[1], y - d / 2, y + d / 2)];
        const b = [clamp(q[0], x - w / 2, x + w / 2), clamp(q[1], y - d / 2, y + d / 2)];
        const straight = Math.abs(p[0] - q[0]) < 0.01 ? Math.abs(a[0] - p[0]) < 0.01 : Math.abs(a[1] - p[1]) < 0.01;
        if (straight && Math.hypot(a[0] - b[0], a[1] - b[1]) > 0.01) out.push(flow([a, b]));
      });
      return out;
    }
    const two = t - STARTS[1];
    const three = t - STARTS[2];
    const claimLine = part(L.claimPath, seg(t, 5, 8));
    const leadLine = [...part(L.leadPath, seg(three, 0, 1.8))];

    // ---- Providers and their claims ----
    const [cx, cy] = L.city;
    const at = (list) => list.map((p) => [p[0] + cx, p[1] + cy]);
    const roads = [[[-0.55, 0.55], [-0.55, 1.05]], [[2.05, -0.6], [2.05, 1.05]]].map((p) => stroke(at(p), "#d5dada", 3));
    const spurs = STACKS.map((_, k) => flow(at([[L.stack + k * 1.12, 1.08], [L.stack + k * 1.12, 1.3]]))).filter((_, k) => t > 5 + k * 0.2);
    plate(L.city, CITY, 0.18, STONE, roads.concat(crossing(claimLine, cx, cy, ...CITY), spurs, floorNote("Claims go to payment integrity", cx + L.stack - 0.45, cy + 1.0, 0.075, ACCENT, "left", 700)));
    origin = [cx, cy, 0];
    const built = seg(t, 0.2, 1.9);
    of = "providers";
    if (built) HOSPITAL.forEach(([m, x, y, z]) => add({ m, x: HOSPITAL_AT[0] + x, y: HOSPITAL_AT[1] + y, z: z * built, tall: built, shadow: !z }));
    CLINICS.forEach((c, i) => {
      const up = seg(t, 0.9 + i * 0.3, 2 + i * 0.3);
      if (!up) return;
      add({ m: c.m, x: c.x, y: c.y, tall: up, shadow: true });
      add({ m: STEP, x: c.x, y: c.y + 0.66, tall: up });
    });
    // Claims leave each front door and land on one of four stacks.
    const doors = [[-0.55, 0.4], [CLINICS[0].x, CLINICS[0].y + 0.75], [CLINICS[1].x, CLINICS[1].y + 0.75]];
    of = "claims";
    STACKS.forEach((count, k) => {
      const x = L.stack + k * 1.12;
      const y = 1.9;
      const tray = seg(t, 1.6 + k * 0.1, 2.1 + k * 0.1);
      if (tray) add({ m: TRAYS[k], x, y, s: tray, shadow: true });
      const landed = (i) => i < count && seg(t, 2 + k * 0.12 + i * 0.27, 2.9 + k * 0.12 + i * 0.27) === 1;
      times(count, (i) => {
        const go = seg(t, 2 + k * 0.12 + i * 0.27, 2.9 + k * 0.12 + i * 0.27);
        if (!go) return;
        const from = doors[(i + k) % 3];
        add({
          m: (landed(i + 1) ? COVERED : FLAT)[k], x: lerp(from[0], x, go), y: lerp(from[1], y, go),
          z: lerp(0.3, 0.07 + i * 0.052, go) + 0.9 * Math.sin(Math.PI * go), s: lerp(0.35, 1, go), o: Math.min(1, go * 6),
          turn: i === count - 1 ? 0 : Math.sin(i * 2.3 + k * 1.7) * 0.055,
        });
      });
    });

    of = null;
    L.bridges.forEach(([x0, y0, x1, y1], i) => {
      origin = [0, 0, 0];
      const grown = seg(t - STARTS[i + 1], 0, 0.9);
      if (!grown) return;
      const across = Math.abs(x1 - x0) > 0.01;
      const w = across ? (x1 - x0) * grown : 0.6;
      const d = across ? 0.6 : Math.abs(y1 - y0) * grown;
      const x = across ? x0 + w / 2 : x0;
      const y = across ? y0 : y0 + (Math.sign(y1 - y0) * d) / 2;
      const marks = crossing(i ? leadLine : claimLine, x, y, w, d);
      add({ m: box(w, d, 0.1, [250, 251, 251], { top: onPlate(marks, w, d, x, y) }), x, y, z: -0.18, plate: true });
    });

    // ---- The analytics bench ----
    const [bx, by] = L.bench;
    const [w, d] = BENCH;
    const lines = [];
    for (let i = 1; i < w / 0.5; i++) lines.push(stroke([[bx - w / 2 + i * 0.5, by - d / 2], [bx - w / 2 + i * 0.5, by + d / 2]], "#edf0f0", 0.6));
    for (let i = 1; i < d / 0.5; i++) lines.push(stroke([[bx - w / 2, by - d / 2 + i * 0.5], [bx + w / 2, by - d / 2 + i * 0.5]], "#edf0f0", 0.6));
    lines.push(rect(bx - w / 2 + 0.08, by - d / 2 + 0.08, w - 0.16, d - 0.16, null, "#6fa9ab", 1.2), ...crossing(claimLine, bx, by, w, d));
    const join = (points, from) => { const p = seg(two, from, from + 0.7); if (p) lines.push(flow(part(points.map((q) => [q[0] + bx, q[1] + by]), p))); };
    join([[L.tray[0], L.inlet], [L.spine, L.inlet]], 1.5);
    join([[L.spine, L.inlet], [L.spine, -2.15]], 1.9);
    join([[L.spine, L.inlet], [L.spine, 1.05], [0.45, 1.05]], 4.4);
    join([[1.95, -0.45], [1.95, -1.18]], 7.2);
    lines.push(...crossing(leadLine, bx, by, w, d));
    if (two > 9.9) lines.push(floorNote("Each trigger looks for one unusual pattern", bx - 0.12, by - 1.02, 0.065, INK, "left", 700));
    if (two > 4.4) lines.push(...["Past claims become one row of features per provider.", "Similar providers are grouped, compared and scored."].map((words, i) => floorNote(words, bx - 3.5, by + 1.9 + i * 0.16, 0.075, INK, "left", 700)));
    const opened = seg(two, 0.3, 1.1);
    if (opened) plate(L.bench, BENCH, LIFT, PAPER, lines, opened);
    origin = [bx, by, LIFT];
    // Past claims are filed upright in one tray.
    const [tx, ty] = L.tray;
    const file = seg(two, 0.8, 1.3);
    if (file) {
      add({ m: RECORDS[0], x: tx, y: ty, s: file, shadow: true });
      times(10, (i) => {
        const up = seg(two, 1.3 + i * 0.13, 1.8 + i * 0.13);
        if (up) add({ m: UPRIGHT[i === 9 ? 1 : [0, 2, 3][i % 3]], x: tx, y: ty - 0.8 + i * 0.165, z: 0.05, tall: up });
      });
      [-0.51, 0.51].forEach((x) => add({ m: RECORDS[1], x: tx + x, y: ty, tall: file }));
      add({ m: RECORDS[2], x: tx, y: ty + 0.97, tall: file });
    }
    [[L.matrix, 1.8], [L.score, 6.6]].forEach(([x, from], k) => {
      const up = seg(two, from, from + 0.9);
      if (!up) return;
      of = k ? "score" : "features";
      const p = k ? clamp((two - 7.3) / 3.2, 0, 1) : clamp((two - 2.6) / 2, 0, 1);
      add({ m: parts[k ? "score" : "matrix"](p), x, y: -2.35, tall: up, shadow: true });
      [-1.5, 1.5].forEach((q) => add({ m: FOOT, x: x + q, y: -2.16, tall: up }));
    });
    const spread = seg(two, 4.4, 5.2);
    of = "anomaly";
    if (spread) {
      const p = clamp((two - 4.8) / 2.2, 0, 1);
      const place = (q, z) => ({ x: 1.95 - 1.5 + q[0], y: 1.05 + 1.5 - q[1], z });
      add({ m: parts.anomaly(p), x: 1.95, y: 1.05, s: spread, shadow: true });
      GROUPS.flatMap((g) => g.points).forEach((q, i) => {
        const here = seg(p, 0.05 + i * 0.008, 0.18 + i * 0.008);
        if (here) add({ ball: 0.058 * here, ...place(q, 0.14), color: [150, 157, 159] });
      });
      const here = seg(p, 0.2, 0.32);
      const found = seg(p, 0.62, 0.8);
      if (here) add({ ball: lerp(0.058, 0.095, found) * here, ...place(UNUSUAL, lerp(0.14, 0.17, found)), color: mix([150, 157, 159], RED, found) });
    }
    const rack = seg(two, 9.4, 9.9);
    of = "triggers";
    if (rack) {
      add({ m: RACKS[two > 10.7 ? 1 : 0], x: 1.9, y: -1.4, s: rack, shadow: true });
      times(12, (i) => {
        const fired = FIRED.includes(i) ? seg(two, 10.3 + i * 0.05, 10.8 + i * 0.05) : 0;
        add({ m: PINS[Math.round(fired * 10)], x: 1.9 + (-1.485 + i * 0.27) * rack, y: -1.4, z: 0.05, s: rack });
      });
    }

    // ---- Claims on their way to the bench ----
    of = null;
    origin = [0, 0, 0];
    times(6, (i) => {
      const go = clamp((two - 0.6 - i * 0.22) / 1.3, 0, 1);
      if (go <= 0 || go >= 1) return;
      const p = along(L.claimPath, ease(go));
      add({ m: FLAT[[0, 1, 2, 3, 1, 0][i]], x: p[0], y: p[1], z: 0.12 + LIFT * seg(go, 0.7, 0.95), s: 0.7, o: Math.min(1, go * 8, (1 - go) * 8) });
    });

    // ---- Leads and the person who reviews them ----
    const [dx, dy] = L.review;
    const marks = crossing(leadLine, dx, dy, ...REVIEW);
    LEADS.forEach((_, i) => {
      if (three > 1.5 + i * 0.1) marks.push(flow([[dx + LEAD_AT[0] + i * 0.98, dy + L.leadRow], [dx + LEAD_AT[0] + i * 0.98, dy + L.leadTick]]));
    });
    if (three > 2) marks.push(floorNote("Highest risk first", dx + LEAD_AT[0] - 0.44, dy - 0.66, 0.075, ACCENT, "left", 700));
    const arrive = seg(three, 0.3, 1.1);
    if (arrive) plate(L.review, REVIEW, 0.18, STONE, marks, arrive);
    origin = [dx, dy, 0];
    of = "leads";
    LEADS.forEach((m, i) => {
      const x = LEAD_AT[0] + i * 0.98;
      const up = seg(three, 1 + i * 0.18, 1.7 + i * 0.18);
      if (up) add({ m: LEDGES[i], x, y: LEAD_AT[1], tall: up, shadow: true });
      const go = seg(three, 1.5 + i * 0.35, 2.7 + i * 0.35);
      if (go) add({ m, x, y: LEAD_AT[1] + 0.02, z: 0.62 - i * 0.17 + 0.9 * (1 - go), o: Math.min(1, go * 3) });
    });
    const sit = seg(three, 1, 2.3);
    of = "review";
    if (sit) {
      DESK.forEach(([m, x, y, z]) => add({ m, x: DESK_AT[0] + x, y: DESK_AT[1] + y, z: z * sit, tall: sit, shadow: !z }));
      BALLS.forEach(([x, y, z, r]) => add({ ball: r * sit, x: DESK_AT[0] + x, y: DESK_AT[1] + y, z: z * sit, color: PAPER, edge: INK }));
    }
    // The first lead is opened on the desk. The others wait in a pile.
    const open = seg(three, 3.8, 5);
    if (open) add({ m: LEADS_FLAT[0], x: lerp(LEAD_AT[0], DESK_AT[0] - 0.2, open), y: lerp(LEAD_AT[1] + 0.4, DESK_AT[1] + 0.12, open), z: 1.01 + 0.8 * Math.sin(Math.PI * open), s: 0.88, o: Math.min(1, open * 5) });
    times(3, (i) => {
      const down = seg(three, 3 + i * 0.2, 3.7 + i * 0.2);
      if (down) add({ m: LEADS_FLAT[3 - i], x: DESK_AT[0] + 0.92, y: DESK_AT[1] + 0.02, z: 1.01 + i * 0.032 + 0.5 * (1 - down), s: 0.8, o: down });
    });
    return nodes;
  }

  // The labels that belong to each area.
  const GROUPED = [["providers", "claims"], ["bench", "features", "score", "triggers", "anomaly"], ["leads", "review"]];
  // When each label appears, most important first.
  const LABELS = [
    ["features", STARTS[1] + 3.2], ["score", STARTS[1] + 8], ["anomaly", STARTS[1] + 6], ["review", STARTS[2] + 4.4], ["leads", STARTS[2] + 2.2],
    ["triggers", STARTS[1] + 10.4], ["claims", 3.6], ["providers", 1.3], ["bench", STARTS[1] + 0.6],
  ];

  function setup(film) {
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
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const parts = { matrix: matrixPanel(), score: scorePanel(), anomaly: anomalyPlate() };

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
      const closest = L.row ? 70 : 46;
      views = GROUPED.map((names, i) => fitted(L.areas[i], names, false, closest)).concat(fitted(L.corners, GROUPED.flat(), true, closest));
      const below = 48; // room for the corner buttons
      L.frames = views.map(({ low, high, floor, under }, i) => {
        const top = i < 3 && high - low + 12 + below < full ? low - 12 : 0;
        // Room for a label opens as the label comes in.
        const depth = () => Math.max(...under.map(([from, end]) => lerp(floor, Math.max(floor, end), seg(time, from - 0.6, from + 0.2))));
        return { top: () => top, height: () => (i < 3 ? Math.min(full, depth() + below - top) : full) };
      });
      L.scale = views[3].k;
      L.at = [views[3].x, views[3].y];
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
      const at = (key) => [arrival(1), arrival(2), pullBack()].reduce((value, p, i) => lerp(value, L.frames[i + 1][key](), p), L.frames[0][key]());
      top = at("top");
      const tall = Math.round(at("height"));
      if (tall === height) return;
      height = tall;
      stage.style.height = height + "px";
      block = buttons.map((v, i) => v + (i % 2) * height);
    }
    // The text above the play bar is as tall as each step needs, and changes smoothly.
    function sizeCaption() {
      const copy = caption.firstElementChild.cloneNode(true);
      copy.removeAttribute("aria-live");
      caption.append(copy);
      captionHeights = ticks.map((tick) => {
        copy.children[0].textContent = tick.dataset.name + ".";
        copy.children[1].textContent = tick.dataset.caption;
        return copy.offsetHeight;
      });
      copy.remove();
      caption.style.height = captionHeights[stepAt(time)] + "px";
    }

    // The largest view that holds these points and labels, with equal space
    // above and below them.
    const flat = ([x, y, z]) => [(x - y) * Math.SQRT1_2, (x + y) * Math.SQRT1_2 * Math.sin(TILT) - z * Math.cos(TILT)];
    function fitted(points, names, all, closest) {
      const spots = points.map(flat);
      const span = (k) => {
        const boxes = Object.values(settle(k, names, all)).concat(spots.map(([x, y]) => [x * k, y * k, x * k, y * k]));
        return [0, 1].map((i) => [Math.min(...boxes.map((b) => b[i])), Math.max(...boxes.map((b) => b[i + 2]))]);
      };
      const room = [width - 6, full - (L.row ? 32 : 16)];
      const fits = (k) => span(k).every(([a, b], i) => b - a <= room[i]);
      let k = closest;
      while (k > 8 && !fits(k)) k *= 0.99;
      const [across, down] = span(k);
      const x = (width - across[0] - across[1]) / 2;
      // On a short, wide stage the last label stays above the corner buttons.
      const y = (full - down[0] - down[1]) / 2 - (L.row && full < 460 ? 20 : 0);
      return { k, x, y, low: down[0] + y, high: down[1] + y,
        // The lowest point of the objects, then when each label comes in and how low it reaches.
        floor: Math.max(...spots.map((p) => p[1])) * k + y, under: Object.entries(settle(k, names, all)).map(([name, b]) => [LABELS.find((l) => l[0] === name)[1], b[3] + y]) };
    }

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
        Object.values(boxes).forEach((o) => {
          if (left < o[2] + 6 && left + w + 6 > o[0] && up < o[3] + 5 && up + h + 5 > o[1]) up = way > 0 ? o[3] + 5 : o[1] - 5 - h;
        });
        boxes[name] = [left, up, left + w, up + h];
      });
      return boxes;
    }

    const stepAt = (t) => (t < STARTS[1] ? 0 : t < STARTS[2] ? 1 : 2);
    const spin = (p, yaw, tilt) => {
      const x = p[0] - L.pivot[0];
      const y = p[1] - L.pivot[1];
      const b = x * Math.sin(yaw) + y * Math.cos(yaw);
      return [x * Math.cos(yaw) - y * Math.sin(yaw), b * Math.sin(tilt) - (p[2] - L.pivot[2]) * Math.cos(tilt)];
    };

    const arrival = (step) => seg(time, STARTS[step], STARTS[step] + 2.6);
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
      const c = blend(blend(views[0], views[1], arrival(1)), views[2], arrival(2));
      const focus = [0, 1, 2].map((i) => lerp(lerp(L.middles[0][i], L.middles[1][i], arrival(1)), L.middles[2][i], arrival(2)));
      return { ...c, focus };
    }

    // How one view puts the model on the stage. The film's camera sets the place
    // and the size, and the view turns, zooms and moves on top of it.
    function lens(view) {
      const yaw = YAW + view.yaw;
      const tilt = TILT + view.tilt;
      const turned = Math.min(1, Math.abs(Math.sin(view.yaw / 2)) * 2.4 + Math.abs(view.tilt) * 1.6);

      // Close on one area, the middle of that area stays where it is.
      const film = framing();
      const origin = spin([0, 0, 0], YAW, TILT);
      const rest = [L.at[0] - origin[0] * L.scale, L.at[1] - origin[1] * L.scale];
      const near = L.scale * film.k;
      const facing = spin(film.focus, YAW, TILT);
      const now = spin(film.focus, yaw, tilt);
      const [x, y] = [film.x, film.y].map((v, i) => rest[i] * film.k + v + (facing[i] - now[i]) * near);

      // The whole model, when turned, is sized and centred to stay in view.
      const reach = L.corners.map((p) => spin(p, yaw, tilt));
      const low = [0, 1].map((i) => Math.min(...reach.map((p) => p[i])));
      const high = [0, 1].map((i) => Math.max(...reach.map((p) => p[i])));
      const margin = (L.row ? 40 : 16) * turned + 3;
      const fit = Math.min((width - margin * 2) / (high[0] - low[0]), (full - margin * 2) / (high[1] - low[1]));
      const size = Math.min(lerp(L.scale, L.scale * 1.05, ease(turned)), fit);
      const middle = [width / 2 - ((low[0] + high[0]) / 2) * size, full / 2 - ((low[1] + high[1]) / 2) * size];
      const base = [0, 1].map((i) => {
        const at = lerp(rest[i], middle[i], ease(turned));
        return turned ? clamp(at, margin - low[i] * size, [width, full][i] - margin - high[i] * size) : at;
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
      frameStage();
      const { turned, k, scale, cy, sy, ct, st, project } = lens(view);
      const pen = clamp(scale / 52, 0.45, 1.8);
      const towards = [sy * ct, cy * ct, st];

      // ---- Nodes, with their extents in the model and on the stage ----
      const nodes = [];
      scene(L, time, parts).forEach((n) => {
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
          clear = seg(size, 4.3, 5.2);
          const bar = mark.quiet ? 0 : 1 - seg(size, 3.8, 4.6);
          const long = mark.t.length * mark.h * 0.68;
          const from = mark.at[0] - { left: 0, center: long / 2, right: long }[mark.align];
          if (bar) paint([[0, 0.2], [long, 0.2], [long, 0.75], [0, 0.75]].map(([a, b]) => place([from + a, mark.at[1] + b * mark.h])), { fill: mark.fill, closed: true, o: (mark.o === undefined ? 1 : mark.o) * 0.28 * bar }, opacity);
          if (!clear) return;
        }
        context.save();
        context.globalAlpha = opacity * (mark.o === undefined ? 1 : mark.o) * clear;
        context.transform((u[0] - o[0]) / 100, (u[1] - o[1]) / 100, -(v[0] - o[0]) / 100, -(v[1] - o[1]) / 100, o[0], o[1]);
        context.font = mark.weight + " " + mark.h * 135 + "px " + family;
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
          context.fill();
          context.strokeStyle = n.m.edge || (n.m.smooth && f.i.length === 4 ? context.fillStyle : shade(color.map((q) => Math.min(q, 226)), 0.62));
          context.lineWidth = Math.max(0.4, 0.85 * pen);
          context.stroke();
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

      placeLabels(project, nodes, turned, scale, k);
      connect(project, painted.filter((n) => !n.shade), inFront);
      showStep();
    }

    // ---- Labels. Facing front, each keeps its set place beside its object.
    // Turned, each tries the places around its object and takes the clearest. ----
    const CELL = 6;
    function placeLabels(project, nodes, turned, scale, k) {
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
      const inView = all ? GROUPED.flat() : GROUPED[stepAt(time)];
      const rests = settle(scale, GROUPED.flat().filter((n) => all || inView.includes(n) || (GROUPED[stepAt(time) - 1] || []).includes(n)), all);
      const zero = project([0, 0, 0]);
      const placed = [block];
      const underButtons = (box) => box[0] < block[2] && box[2] > block[0] && box[1] < block[3] && box[3] > block[1];
      const meets = (box) => placed.some((b) => box[0] < b[2] + 3 && b[0] < box[2] + 3 && box[1] < b[3] + 1 && b[1] < box[3] + 1);
      const inside = (box) => box[0] >= 0 && box[1] >= 0 && box[2] <= width && box[3] <= height;
      const spots = Object.entries(L.names).map(([name, [x, y, z]]) => [name, project([x, y, z])]);
      LABELS.forEach(([name, from]) => {
        const l = labels[name];
        const [x, y, z, reach] = L.names[name];
        const q = project([x, y, z]);
        // Up close, only the area in view is named. The last view names it all.
        const group = GROUPED.findIndex((g) => g.includes(name));
        const passed = group < 2 ? seg(time, STARTS[group + 1], STARTS[group + 1] + 0.6) : 0;
        const shown = Math.max((1 - passed) * (1 - seg(pulled, 0, 0.35)), seg(pulled, 0.6, 1));
        // Zoomed in, the names step aside for the words on the model itself.
        const opacity = seg(time, from, from + 0.6) * shown * (1 - seg(scale, 95, 125));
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
          times(81, (n) => {
            let ox = dx;
            let oy = dy;
            let cost = 0;
            if (n) {
              const angle = ((n - 1) % 16) * (Math.PI / 8);
              const out = clamp(reach * scale, 26, 90) * [0.55, 0.85, 1.15, 1.5, 2][Math.floor((n - 1) / 16)] + 6;
              const ux = Math.cos(angle), uy = Math.sin(angle);
              ox = ux * out + (clamp(ux * 1.6, -1, 1) * l.w) / 2;
              oy = uy * out * 0.8 + (clamp(uy * 1.6, -1, 1) * l.h) / 2;
              cost = 1.5 + Math.floor((n - 1) / 16) * 1.2;
            } else if (turned > 0.35) return;
            const b = boxAt(ox, oy);
            if (!inside(b) || meets(b)) return;
            cost += filled(b) * 20 - (n === l.side ? 1.5 : 0);
            // A label nearer to another part than to its own would mislead.
            const gap = ([sx, sy]) => Math.hypot(Math.max(b[0] - sx, 0, sx - b[2]), Math.max(b[1] - sy, 0, sy - b[3]));
            const own = gap(q);
            if (spots.some(([other, at]) => other !== name && gap(at) < own - 4)) cost += 6;
            if (cost < Math.min(least, 16)) { least = cost; best = [ox, oy, n]; }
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

    // ---- Connectors. In the view that names everything, one thin line joins each
    // label to a point on its own object. The point is a place in the model, so it
    // stays on the object however the view moves. ----
    const cuts = (a, b, c, d) => side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0;
    const enters = (a, b, [x0, y0, x1, y1]) => [a, b].some((p) => p[0] > x0 && p[0] < x1 && p[1] > y0 && p[1] < y1)
      || cuts(a, b, [x0, y0], [x1, y1]) || cuts(a, b, [x0, y1], [x1, y0]);
    const span = (path) => path.slice(1).reduce((sum, q, n) => sum + Math.hypot(q[0] - path[n][0], q[1] - path[n][1]), 0);
    function connect(project, solids, inFront) {
      const strength = seg(Math.max(pullBack(), opened), 0.6, 1);
      const named = Object.keys(labels).filter((name) => labels[name].seen).map((name) => {
        const l = labels[name];
        const [x, y] = [l.x0, l.y0];
        return { name, l, lines: l.lines.map((b) => [b[0] + x, b[1] + y, b[2] + x, b[3] + y]) };
      });
      Object.values(labels).forEach((l) => { if (!l.seen) l.link = null; });
      if (!strength) return;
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
        context.globalAlpha = strength * l.e.style.opacity;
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

    function showStep() {
      // The answer takes the place of the last step's text.
      const answered = pullBack() === 1;
      answer.classList.toggle("is-revealed", answered);
      caption.classList.toggle("is-done", answered);
      const step = stepAt(time);
      if (step === shownStep) return;
      shownStep = step;
      caption.style.height = captionHeights[step] + "px";
      captionName.textContent = ticks[step].getAttribute("data-name") + ".";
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
      time = STARTS[step] + DURATIONS[step] - 0.001;
      setPlaying(false);
      render();
    }
    function goTo(step) {
      autoplayed = true;
      if (reduceMotion) return still(step);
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
      Promise.all([500, 700].map((w) => document.fonts.load(w + " 16px " + family))).then(() => { layout(); wake(); });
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

  document.querySelectorAll("[data-career-film]").forEach(setup);
})();
