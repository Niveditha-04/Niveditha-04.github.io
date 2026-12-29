(function () {
  // One research workspace with three desks. Stroke records train three separate
  // models, studies of brain computer interfaces are compared for a review chapter,
  // and students, their faculty mentor and the research assistant learn and work
  // together at a shared table. Every value shown is made up.
  const { clamp, lerp, seg, times, mix, part, rect, stroke, text, circle, box, column, kept } = window.careerFilm.tools;

  const STARTS = [0, 7, 14, 23];
  const DURATIONS = [7, 7, 9, 4];
  const TOTAL = 27;
  const WHOLE = 23;

  // The greens are taken from the page's cover, Forest Sage.
  const FOREST = [9, 52, 0];
  const PINE = [47, 83, 36];
  const MOSS = [86, 117, 73];
  const SAGE = [145, 169, 128];
  const MIST = [176, 196, 158];
  const PALE = [219, 235, 199];
  const PAPER = [255, 255, 255];
  const IVORY = [250, 249, 244];
  const STONE = [236, 235, 228];
  const GREY = [208, 208, 200];
  const GRAPHITE = [84, 88, 80];
  const INK = "#3c4438";
  const LINE = "#8d9488";
  const FAINT = "#c6cabf";
  const RULE = "#e3e5dd";
  const MOSS_TEXT = "#4b6a3e";
  const css = (c) => "rgb(" + c.map(Math.round).join() + ")";
  const [forest, pine, moss, sage, mist, pale] = [FOREST, PINE, MOSS, SAGE, MIST, PALE].map(css);

  // ---- Shared pieces ----
  const lit = { bright: true };
  const panel = (w, h, marks) => box(w, 0.07, h, PAPER, { front: marks }, lit);
  const sheet = (w, d, marks) => box(w, d, 0.03, PAPER, { top: marks }, lit);
  const FOOT = box(0.12, 0.34, 0.08, GRAPHITE);
  const LEG = box(0.16, 0.16, 1.14, GREY);
  // Small print. From afar it is a soft bar, and up close it can be read. It
  // shrinks when it would be wider than its place.
  const note = (t, u, v, h, room, fill = INK, align = "left", weight = 500) => ({ ...text(t, u, v, Math.min(h, room / (t.length * 0.76)), fill, align, weight), fine: true });
  const title = (t, u, v, h, room, fill = INK, align = "left") => ({ ...note(t, u, v, h, room, fill, align, 700), fine: h < 0.11 });
  // A table. Each cell is a word, or a word with its own background.
  function grid(u, v, widths, step, rows, h, head = pine) {
    const total = widths.reduce((a, b) => a + b, 0);
    return rows.flatMap((row, i) => {
      const y = v - (i + 1) * step;
      let x = u;
      return [rect(u, y, total, step, i ? "#fff" : head, i ? RULE : null, 0.7)].concat(row.flatMap((cell, c) => {
        const { t, fill, o = 1 } = typeof cell === "object" ? cell : { t: cell };
        const marks = [...(fill ? [{ ...rect(x + 0.015, y + 0.015, widths[c] - 0.03, step - 0.03, fill), o }] : []),
          ...(t ? [{ ...note(t, x + 0.05, y + step / 2 - h * 0.48, h, widths[c] - 0.08, i ? INK : "#fff", "left", i ? 500 : 700), o }] : [])];
        x += widths[c];
        return marks;
      }));
    });
  }
  const tip = (u, v, [x, y], color, size = 0.07) => ({ p: [[u, v], [u - x * size * 1.5 + y * size, v - y * size * 1.5 + x * size], [u - x * size * 1.5 - y * size, v - y * size * 1.5 - x * size]], fill: color, closed: true });
  const fade = (marks, o) => (o > 0 ? marks.map((m) => ({ ...m, o: (m.o === undefined ? 1 : m.o) * o })) : []);
  const desk = (w, d) => box(w, d, 0.16, IVORY, {}, { edge: "#a6a99d" });

  // People are plain figures. The green one is the research assistant.
  const SEAT = box(0.82, 0.78, 0.09, STONE);
  const BACK = box(0.82, 0.08, 0.85, STONE);
  const LEGS = column(0.27, 0.3, 0.64, GRAPHITE, 18);
  const STEM = column(0.07, 0.07, 0.55, GREY, 10);
  const BODIES = [PINE, GREY, MIST, STONE, [196, 207, 187], [104, 110, 100]].map((c) => column(0.36, 0.2, 1, c, 18));
  const SKIN = [[222, 205, 186], [198, 168, 140], [236, 222, 206], [176, 143, 115], [214, 188, 162], [226, 206, 186]];
  const HAIR = [[52, 46, 42], [70, 58, 48], [40, 38, 38], [58, 46, 38], [44, 38, 36], [168, 166, 160]];

  // ---- One, from clinical records to three compared models ----
  const PENCIL = box(0.75, 0.06, 0.05, MOSS);
  const HEAD = ["Age", "BMI", "Glucose", "Hypertension", "Heart disease", "Smoking", "Stroke"];
  const PEOPLE = [["71", "28.3", "171", "No", "Yes", "Former", "Yes"], ["44", "24.2", "93", "No", "No", "Never", "No"], ["78", "", "118", "Yes", "No", "Never", "Yes"], ["52", "31.0", "105", "Yes", "No", "Current", "No"], ["35", "26.9", "86", "No", "No", "Never", "No"]];
  const CODES = { No: "0", Yes: "1", Never: "0", Former: "1", Current: "2" };
  // What the project is about, above the records it starts from.
  // A brain from the side, with its folds, the small cerebellum and the stem.
  const curve = (points) => points.flatMap(([x, y], i) => { const [a, b, c] = [points[Math.max(0, i - 1)], points[Math.min(points.length - 1, i + 1)], points[Math.min(points.length - 1, i + 2)]]; return i === points.length - 1 ? [[x, y]] : times(5, (k) => { const q = k / 5; return [0, 1].map((d) => 0.5 * (2 * [x, y][d] + (b[d] - a[d]) * q + (2 * a[d] - 5 * [x, y][d] + 4 * b[d] - c[d]) * q * q + (3 * [x, y][d] - a[d] - 3 * b[d] + c[d]) * q * q * q)); }); });
  const BRAIN = curve([[0.13, 1.93], [0.11, 2.03], [0.17, 2.14], [0.28, 2.22], [0.42, 2.25], [0.56, 2.22], [0.67, 2.14], [0.72, 2.02], [0.69, 1.92], [0.58, 1.88], [0.46, 1.86], [0.36, 1.81], [0.26, 1.83], [0.24, 1.89], [0.13, 1.93]]);
  const FOLDS = [[[0.24, 1.89], [0.36, 1.95], [0.5, 1.99], [0.58, 2.05]], [[0.42, 2.25], [0.4, 2.16], [0.44, 2.08]], [[0.28, 2.22], [0.28, 2.13], [0.22, 2.07]], [[0.56, 2.22], [0.54, 2.14], [0.62, 2.1]], [[0.3, 2.06], [0.36, 2.03]]].map(curve);
  const RECORDS = sheet(2.7, 2.35, [{ p: curve([[0.47, 1.87], [0.5, 1.78], [0.6, 1.75], [0.69, 1.8], [0.67, 1.89]]), fill: mist, stroke: pine, width: 0.9, closed: true }, { p: [[0.42, 1.86], [0.45, 1.7], [0.51, 1.7], [0.5, 1.87]], fill: mist, stroke: pine, width: 0.9, closed: true },
    { p: BRAIN, fill: pale, stroke: pine, width: 1.1, closed: true }, ...FOLDS.map((f) => stroke(f, sage, 0.9)),
    // The part that no longer gets blood.
    { p: circle(0.53, 2.13, 0.055, 16), fill: moss, closed: true },
    title("Cerebrovascular accident", 0.85, 2.13, 0.11, 1.8), note("Also called a stroke. Blood flow to part", 0.85, 1.98, 0.07, 1.78), note("of the brain is blocked, or a vessel bursts.", 0.85, 1.87, 0.07, 1.78), note("Which patients had one?", 0.85, 1.72, 0.08, 1.78, MOSS_TEXT, "left", 600),
    stroke([[0.1, 1.64], [2.6, 1.64]], RULE, 1), title("Patient records", 0.1, 1.45, 0.11, 1.4), note("Made up values", 2.6, 1.46, 0.07, 0.8, MOSS_TEXT, "right"),
    ...grid(0.1, 1.36, [0.21, 0.29, 0.36, 0.5, 0.5, 0.36, 0.28], 0.2, [HEAD, ...PEOPLE.map((row) => row.map((t) => (t ? t : { t: "blank", fill: pale })))], 0.07)]);
  // The same five people. The missing BMI is filled in and words become codes.
  const [TABLE_W, TABLE_H] = [3.7, 1.95];
  const tablePanel = () => kept((p) => panel(TABLE_W, TABLE_H, [title("Prepared stroke data", 0.14, 1.7, 0.13, 2.4), note("Some of the 12 clinical features", 0.14, 1.52, 0.075, 1.9, MOSS_TEXT), note("Target", 3.12, 1.52, 0.075, 0.5, MOSS_TEXT),
    ...grid(0.14, 1.47, [0.3, 0.34, 0.44, 0.66, 0.68, 0.54, 0.44], 0.2, [HEAD, ...PEOPLE.map((row, i) => row.map((t, c) => {
      const o = seg(p, i * 0.08, i * 0.08 + 0.2);
      if (!t) return { t: p > 0.6 ? "27.6" : "", fill: mist, o };
      if (!CODES[t]) return { t, o };
      return { t: p > 0.45 + c * 0.05 ? CODES[t] : t, fill: c === 6 ? pale : null, o };
    }))], 0.09),
    ...fade([note("Missing BMI filled in. Words turned into codes.", 0.14, 0.13, 0.08, 3.3, MOSS_TEXT)], seg(p, 0.75, 1))]));
  const TRAINING = box(1.35, 0.9, 0.09, PAPER, { top: [rect(0, 0.6, 1.35, 0.3, pine), title("Training data", 0.08, 0.7, 0.11, 1.2, "#fff"), note("Shared by all three models", 0.08, 0.36, 0.075, 1.2), note("Features and stroke, yes or no", 0.08, 0.16, 0.075, 1.2)] }, lit);
  const TEST = box(1.35, 0.7, 0.06, PAPER, { top: [rect(0, 0.42, 1.35, 0.28, mist), title("Test data", 0.08, 0.51, 0.11, 1.2), note("Kept aside while they train", 0.08, 0.18, 0.075, 1.2)] }, lit);
  // A decision in a tree, or the answer at the end of a branch.
  const pill = (t, u, v, w, on) => [rect(u - w / 2, v - 0.055, w, 0.11, on ? moss : "#fff", INK, 0.7), note(t, u, v - 0.027, 0.056, w - 0.04, on ? "#fff" : INK, "center", 600)];
  const branch = (a, b, on) => stroke([[a[0], a[1] - 0.055], [b[0], b[1] + 0.055]], on ? moss : LINE, on ? 1.7 : 0.8);
  // One question with two answers. The branch that is followed is dark.
  const stump = (t, u, v, yes, [a, b] = ["No", "Yes"]) => [branch([u, v], [u - 0.115, v - 0.25], !yes), branch([u, v], [u + 0.115, v - 0.25], yes), ...pill(t, u, v, 0.36), ...pill(a, u - 0.115, v - 0.25, 0.2, !yes), ...pill(b, u + 0.115, v - 0.25, 0.2, yes)];
  const model = (name, line, groups) => () => kept((p) => {
    const band = css(mix(SAGE, PINE, p));
    const marks = [rect(0, 0, 1.45, 0.27, band), text(name, 0.725, 0.085, 0.13, "#fff", "center", 700), ...groups.flatMap((g, i) => fade(g, seg(p, i / groups.length, (i + 0.8) / groups.length))), note(line, 0.725, 0.33, 0.062, 1.36, MOSS_TEXT, "center")];
    return box(1.45, 0.66, 1.25, PAPER, { front: marks, side: [rect(0, 0, 0.66, 0.27, band)] }, lit);
  });
  const MODELS = [
    // Trees that each see different features, then one vote.
    model("Random Forest", "Many trees on random subsets, one vote", [...["Age", "Glucose", "BMI"].map((t, i) => stump(t, 0.26 + i * 0.465, 1.13, i !== 1)),
      [stroke([[0.375, 0.825], [0.725, 0.66]], moss, 1.1), stroke([[0.61, 0.825], [0.725, 0.66]], moss, 1.1), stroke([[1.305, 0.825], [0.725, 0.66]], moss, 1.1), ...pill("Stroke, by 2 votes to 1", 0.725, 0.58, 0.96, true)]]),
    // Small trees added one after another. Each one moves the score up or down.
    model("XGBoost", "Scores add up, each tree corrects the last", ["Age", "Glucose", "BMI"].map((t, i) => [...stump(t, 0.26 + i * 0.465, 1.05, i === 0, ["\u2212", "+"]), note("Tree " + (i + 1), 0.26 + i * 0.465, 0.6, 0.062, 0.4, INK, "center"),
      ...(i ? [stroke([[0.26 + i * 0.465 - 0.305, 0.62], [0.26 + i * 0.465 - 0.2, 0.62]], moss, 1.2), tip(0.26 + i * 0.465 - 0.15, 0.62, [1, 0], moss, 0.035)] : [])])),
    // One tree, read from the top down.
    model("Decision Tree", "One set of questions, from top to bottom", [[branch([0.725, 1.15], [0.39, 0.86]), branch([0.725, 1.15], [1.06, 0.86], true), ...pill("Age", 0.725, 1.15, 0.36)],
      [[0.39, "BMI"], [1.06, "Glucose"]].flatMap(([u, t], i) => [branch([u, 0.86], [u - 0.17, 0.57]), branch([u, 0.86], [u + 0.17, 0.57], !!i), ...pill(t, u, 0.86, 0.4)]),
      [0.22, 0.56, 0.89, 1.23].flatMap((u, i) => pill(i % 2 ? "Stroke" : "No stroke", u, 0.57, 0.3, i === 3))]),
  ];
  const MODEL_X = [0.75, 2.45, 4.15];
  const [EVAL_X, EVAL_W] = [2.4, 5.3];
  // One confusion matrix for each model, in line with it. They hold names, not scores.
  const evaluationPanel = () => kept((p) => panel(EVAL_W, 2.05, [title("Confusion matrices, same test data", 0.14, 1.82, 0.13, 3.4), note("Schematic, so no scores are shown", 5.16, 1.83, 0.08, 1.7, MOSS_TEXT, "right"),
    ...["Random Forest", "XGBoost", "Decision Tree"].flatMap((name, i) => {
      const c = MODEL_X[i] - EVAL_X + EVAL_W / 2;
      const u = c - 0.36;
      return [title(name, c + 0.15, 1.55, 0.105, 1.1, INK, "center"), note("Predicted", c + 0.15, 1.38, 0.07, 0.8, MOSS_TEXT, "center"), note("Actual", u - 0.05, 1.24, 0.07, 0.4, MOSS_TEXT, "right"),
        ...["No stroke", "Stroke"].flatMap((t, k) => [note(t, u + 0.26 + k * 0.52, 1.24, 0.07, 0.48, INK, "center"), note(t, u - 0.05, 0.91 - k * 0.49, 0.07, 0.36, INK, "right")]),
        ...[["True", "negative", "No stroke, correct"], ["False", "positive", "False alarm"], ["False", "negative", "Stroke missed"], ["True", "positive", "Stroke found"]].flatMap(([a, b, c], k) => {
          const [x, y, good] = [u + (k % 2) * 0.52, 0.69 - Math.floor(k / 2) * 0.49, a === "True"];
          return fade([rect(x, y, 0.5, 0.47, good ? moss : pale), note(a, x + 0.25, y + 0.32, 0.075, 0.46, good ? "#fff" : INK, "center", 600), note(b, x + 0.25, y + 0.21, 0.075, 0.46, good ? "#fff" : INK, "center", 600), note(c, x + 0.25, y + 0.07, 0.055, 0.46, good ? "#fff" : INK, "center")], seg(p, k * 0.18, 0.3 + k * 0.18));
        })];
    })]));

  // Where the project ends, as a conference paper.
  const STROKE_PAPER = sheet(1.05, 1.15, [rect(0, 0.98, 1.05, 0.17, pine), note("Conference paper", 0.08, 1.035, 0.065, 0.9, "#fff"), title("Cerebrovascular", 0.08, 0.83, 0.095, 0.9), title("accident prognosis", 0.08, 0.71, 0.095, 0.9),
    ...["Data", "Three models", "Comparison", "Discussion"].flatMap((t, i) => [note(t, 0.08, 0.54 - i * 0.13, 0.065, 0.5, MOSS_TEXT), stroke([[0.6, 0.56 - i * 0.13], [0.97, 0.56 - i * 0.13]], FAINT, 1)])]);

  // ---- Two, published studies and the chapter that reviews them ----
  // What the chapter says about each kind of study.
  const STUDIES = [["EEG", "SVM", "Motor imagery", "Kernel choice matters"], ["EEG", "Random forest", "Motor imagery", "Many trees to compute"], ["EEG", "CNN", "P300 detection", "Needs training data"], ["EEG", "Neural network", "Neurofeedback", "Varies between people"], ["fNIRS", "Statistics and ML", "Cognitive load", "Motion artefacts"]];
  const ASPECTS = ["Signal", "Method", "Used for", "Limit"];
  // EEG as three electrodes over one second, with a 10 Hz rhythm. fNIRS as the slow
  // rise in oxygenated blood and the smaller fall in deoxygenated blood.
  const eeg = (x, k) => (0.62 + 0.38 * Math.sin(x * 5 + k * 1.7)) * Math.sin(x * Math.PI * 20 + k * 0.6) * 0.7 + 0.22 * Math.sin(x * Math.PI * 43 + k * 2) + 0.12 * Math.sin(x * Math.PI * 71 + k);
  const slow = (x) => { const s = Math.max(0, x * 20 - 2) / 5; return s * s * Math.exp(2 - 2 * s); };
  const plot = (fn, u, v, w, h, n = 120) => times(n, (i) => [u + (i / (n - 1)) * w, v + h * fn(i / (n - 1))]);
  const SIGNAL_W = 3.5;
  // The path every one of these studies follows, from a signal to an action and back.
  const LOOP = [["Record", "EEG or fNIRS"], ["Clean", "Less noise"], ["Decode", "Machine learning"], ["Act", "Move or spell"]];
  const loopMarks = (p) => {
    const at = (i) => 0.46 + i * 0.86;
    const v = 2.62;
    const icons = [
      // A head with electrodes, a signal before and after filtering, two groups told apart, a wheelchair.
      [{ p: circle(at(0), v, 0.13, 24), fill: pale, stroke: pine, width: 1.1, closed: true }, stroke([[at(0) - 0.05, v - 0.125], [at(0) - 0.07, v - 0.2]], pine, 1.1), stroke([[at(0) + 0.05, v - 0.125], [at(0) + 0.07, v - 0.2]], pine, 1.1), ...[-0.1, -0.05, 0, 0.05, 0.1].map((d) => ({ p: circle(at(0) + d, v + Math.sqrt(0.0169 - d * d), 0.02, 8), fill: pine, closed: true }))],
      [stroke(plot((x) => 0.6 * Math.sin(x * 13) + 0.4 * Math.sin(x * 71), at(1) - 0.2, v + 0.08, 0.4, 0.07, 60), LINE, 0.9), stroke(plot((x) => Math.sin(x * 13), at(1) - 0.2, v - 0.11, 0.4, 0.05, 40), pine, 1.4)],
      [stroke([[at(2) - 0.17, v - 0.17], [at(2) + 0.17, v + 0.17]], INK, 1), ...[[-0.14, 0.02], [-0.07, 0.12], [-0.15, 0.13], [-0.02, 0.07]].map(([a, b]) => ({ p: circle(at(2) + a, v + b, 0.028, 10), fill: pine, closed: true })), ...[[0.14, -0.03], [0.05, -0.12], [0.14, -0.14], [0.03, -0.04]].map(([a, b]) => ({ p: circle(at(2) + a, v + b, 0.028, 10), fill: "#fff", stroke: pine, width: 1, closed: true }))],
      [{ p: circle(at(3), v - 0.06, 0.11, 24), stroke: pine, width: 1.5, closed: true }, { p: circle(at(3) + 0.17, v - 0.135, 0.035, 14), stroke: pine, width: 1.2, closed: true }, stroke([[at(3) - 0.15, v + 0.18], [at(3) - 0.09, v + 0.18], [at(3) - 0.07, v + 0.03], [at(3) + 0.1, v + 0.03], [at(3) + 0.14, v - 0.1], [at(3) + 0.2, v - 0.1]], pine, 1.6)],
    ];
    return LOOP.flatMap(([name, line], i) => fade([...icons[i], title(name, at(i), 2.27, 0.09, 0.7, INK, "center"), note(line, at(i), 2.16, 0.06, 0.74, MOSS_TEXT, "center"),
      ...(i ? [stroke([[at(i) - 0.55, v], [at(i) - 0.35, v]], INK, 1.1), tip(at(i) - 0.28, v, [1, 0], INK, 0.045)] : [])], seg(p, i * 0.12, i * 0.12 + 0.2)))
      .concat(fade([stroke([[at(3), 2.12], [at(3), 2.03], [at(0), 2.03], [at(0), 2.07]], moss, 1.2), tip(at(0), 2.13, [0, 1], moss, 0.04), { p: [[1.33, 1.97], [2.17, 1.97], [2.17, 2.09], [1.33, 2.09]], fill: "#fff", closed: true }, note("Feedback to the user", 1.75, 2.005, 0.065, 0.82, MOSS_TEXT, "center")], seg(p, 0.45, 0.65)));
  };
  const SIGNAL_H = 3.05;
  const signalPanel = () => kept((p) => panel(SIGNAL_W, SIGNAL_H, [title("How a brain computer interface (BCI) works", 0.14, 2.85, 0.12, 3.2), ...loopMarks(p), stroke([[0.14, 1.88], [3.36, 1.88]], RULE, 1), note("The two signals", 0.14, 1.75, 0.08, 1.4, MOSS_TEXT),
    title("EEG", 0.14, 1.58, 0.12, 0.6, forest), note("Electrical activity at the scalp", 0.62, 1.585, 0.08, 1.9),
    ...["C3", "Cz", "C4"].flatMap((t, k) => [note(t, 0.14, 1.385 - k * 0.2, 0.075, 0.2), stroke(part(plot((x) => eeg(x, k), 0.4, 1.41 - k * 0.2, 2.9, 0.075, 200), Math.max(p, 0.002)), pine, 1)]),
    stroke([[0.4, 0.89], [3.3, 0.89]], LINE, 0.8), note("1 second", 1.85, 0.8, 0.07, 0.6, MOSS_TEXT, "center"),
    title("fNIRS", 0.14, 0.68, 0.12, 0.6, forest), note("Blood oxygen near the surface of the brain", 0.72, 0.685, 0.08, 2.4),
    stroke(part(plot(slow, 0.4, 0.35, 2.9, 0.23), Math.max(p, 0.002)), pine, 1.8), stroke(part(plot((x) => -slow(x), 0.4, 0.35, 2.9, 0.09), Math.max(p, 0.002)), sage, 1.8),
    ...fade([note("Oxygenated", 2.15, 0.54, 0.07, 0.9), note("Deoxygenated", 2.15, 0.2, 0.07, 0.9)], seg(p, 0.5, 0.8)),
    stroke([[0.4, 0.14], [3.3, 0.14]], LINE, 0.8), stroke([[0.4, 0.35], [3.3, 0.35]], RULE, 0.8), note("20 seconds", 1.85, 0.05, 0.07, 0.6, MOSS_TEXT, "center")]));
  const ARTICLE_X = times(5, (i) => -4.35 + i * 1.3);
  // One study on each sheet. Its four points are marked as they are read.
  const article = ([signal, method, use, limit], i) => () => kept((p) => sheet(1.18, 1.65, [note("Published study " + (i + 1), 0.08, 1.52, 0.06, 1, MOSS_TEXT), title(method, 0.08, 1.37, 0.095, 1.02), title("for " + use.toLowerCase().replace("p300", "P300"), 0.08, 1.23, 0.085, 1.02),
    ...[signal, method, use, limit].flatMap((t, k) => [...(p * 4 > k ? [rect(0.06, 0.975 - k * 0.16, 1.06 * clamp(p * 4 - k, 0.01, 1), 0.13, k % 2 ? pale : mist)] : []), note(ASPECTS[k], 0.08, 1.015 - k * 0.16, 0.06, 0.3, MOSS_TEXT), note(t, 0.42, 1.015 - k * 0.16, 0.065, 0.72)]),
    rect(0.08, 0.13, 1.02, 0.31, null, RULE, 0.8), ...(signal === "EEG" ? [stroke(plot((x) => eeg(x, i), 0.12, 0.285, 0.94, 0.09, 110), pine, 0.8)] : [stroke(plot(slow, 0.12, 0.25, 0.94, 0.14, 50), pine, 1.2), stroke(plot((x) => -slow(x), 0.12, 0.25, 0.94, 0.06, 50), sage, 1.2)]),
    note("Figure, " + signal + " signal", 0.08, 0.05, 0.055, 1, MOSS_TEXT)]));
  const [COMPARE_X, COMPARE_W] = [2.05, 5.6];
  const comparePanel = () => kept((p) => panel(COMPARE_W, 2.05, [title("Brain computer interface studies compared", 0.14, 1.8, 0.14, 3.4), note("Five approaches from the chapter", 5.46, 1.81, 0.08, 1.7, MOSS_TEXT, "right"),
    ...grid(0.14, 1.67, [0.62, 0.62, 1.3, 1.24, 1.54], 0.25, [["Study", "Signal", "ML method", "Application", "Limitation"], ...STUDIES.map((row, i) => [String(i + 1), ...row].map((t, c) => ({ t, fill: c === 1 ? (i === 4 ? sage : pale) : null, o: seg(p, i * 0.17 + c * 0.02, i * 0.17 + 0.2 + c * 0.02) })))], 0.1)]));
  const FLYER = box(0.62, 0.03, 0.62, PAPER, { front: [title("Notes", 0.06, 0.49, 0.08, 0.5), ...ASPECTS.map((t, i) => note(t, 0.06, 0.36 - i * 0.1, 0.06, 0.5))] }, lit);
  const BOOK = box(1.75, 0.36, 2.15, PINE, { front: [rect(0.1, 0.1, 1.55, 1.95, null, sage, 0.9), ...["Brain", "computer", "interfaces"].map((t, i) => text(t, 0.2, 1.72 - i * 0.22, 0.17, "#fff", "left", 700)), stroke([[0.2, 1.07], [1.1, 1.07]], sage, 1),
    note("for elderly and disabled persons", 0.2, 1.17, 0.075, 1.35, "#fff"), title("Literature review", 0.2, 0.88, 0.12, 1.35, pale), note("Chapter in an Elsevier book", 0.2, 0.73, 0.075, 1.35, pale), ...["Signals", "Methods", "Applications", "Limitations"].map((t, i) => note(t, 0.2, 0.54 - i * 0.12, 0.07, 1.3, pale))],
    side: [rect(0.04, 0.04, 0.28, 2.07, "#fff", RULE, 0.6), ...times(4, (i) => stroke([[0.09 + i * 0.06, 0.05], [0.09 + i * 0.06, 2.1]], FAINT, 0.5))] });

  // ---- Three, the shared table and what lies on it. ----
  // A dataset with a gap, a repeated row and uneven group names, and the same one cleaned.
  const RAW = sheet(2, 1.2, [title("Dataset to clean", 0.1, 1.01, 0.11, 1.4), ...grid(0.1, 0.92, [0.42, 0.46, 0.42, 0.5], 0.14, [["Record", "Group", "Age", "Score"], ["01", "A", "34", "7.2"], ["02", { t: "group a", fill: mist }, "41", { t: "missing", fill: mist }], ["03", "B", "29", "6.8"], ["03", "B", "29", "6.8"].map((t) => ({ t, fill: mist })), ["04", { t: "b", fill: mist }, "38", "8.1"]], 0.075)]);
  const KEYS = box(2.1, 1.05, 0.07, GREY, { top: times(4, (i) => times(12, (c) => rect(0.13 + c * 0.155, 0.84 - i * 0.12, 0.125, 0.09, "#fff", FAINT, 0.5))).flat().concat(rect(0.7, 0.08, 0.7, 0.25, null, FAINT, 0.7)) });
  // A laptop screen. Its back is plain.
  const lid = (marks) => {
    const m = box(2.1, 0.05, 1.5, GRAPHITE, marks, lit);
    delete m.faces[1].marks;
    return m;
  };
  const cleanScreen = () => kept((p) => lid({ front: [rect(0.05, 0.05, 2, 1.4, "#fff"), title("Cleaned dataset", 0.13, 1.26, 0.11, 1.5),
    ...grid(0.13, 1.17, [0.42, 0.46, 0.42, 0.54], 0.14, [["Record", "Group", "Age", "Score"], ...[["01", "A", "34", "7.2"], ["02", "A", "41", "flagged"], ["03", "B", "29", "6.8"], ["04", "B", "38", "8.1"]].map((row, i) => row.map((t, c) => ({ t, fill: (c === 1 && i % 2) || t === "flagged" ? pale : null, o: seg(p, i * 0.12, i * 0.12 + 0.2) })))], 0.075),
    ...["Repeated row removed", "Group names made consistent", "Missing value flagged"].flatMap((t, i) => fade([stroke([[0.14, 0.34 - i * 0.11], [0.17, 0.31 - i * 0.11], [0.23, 0.38 - i * 0.11]], moss, 1.5), note(t, 0.29, 0.315 - i * 0.11, 0.07, 1.6)], seg(p, 0.5 + i * 0.15, 0.65 + i * 0.15)))] }));
  // Papers under discussion. One is marked up as it is talked about.
  const paper = (i, p = 0) => sheet(0.9, 1.2, [title("Paper " + (i + 1), 0.08, 1.02, 0.11, 0.7), ...["What it asked", "How it was tested", "What it found", "What is missing"].flatMap((t, k) => [rect(0.06, 0.765 - k * 0.2, 0.78, 0.15, k === 3 && i ? mist : "#f1f3ec"), ...(k === 2 && p ? [rect(0.06, 0.365, 0.78 * p, 0.15, mist)] : []), note(t, 0.1, 0.81 - k * 0.2, 0.068, 0.7)]),
    ...(p ? [stroke(part([[0.1, 0.34], [0.8, 0.34]], p), moss, 1.6), ...fade([note("small sample", 0.84, 0.05, 0.06, 0.6, MOSS_TEXT, "right")], p)] : [])]);
  const PAPERS = [1, 2].map((i) => paper(i));
  const markedPaper = () => kept((p) => paper(0, p));
  // Learning to prepare data in code, one line at a time.
  const codeScreen = () => kept((p) => lid({ front: [rect(0.05, 0.05, 2, 1.4, "#fff"), title("Preparing data in Python", 0.13, 1.26, 0.11, 1.8),
    ...["import pandas as pd", "from sklearn.model_selection import train_test_split", 'data = pd.read_csv("data.csv")', "data = data.drop_duplicates()", "train, test = train_test_split(data)"].flatMap((t, i) => [note(String(i + 1), 0.13, 1.03 - i * 0.18, 0.075, 0.1, MOSS_TEXT), ...fade([note(t, 0.28, 1.03 - i * 0.18, 0.085, 1.68)], seg(p, i * 0.18, i * 0.18 + 0.15))])] }));
  const CARD = box(1.05, 0.16, 0.24, PAPER, { front: [note("Faculty mentor", 0.525, 0.08, 0.09, 0.98, INK, "center", 600)] }, lit);
  // The paper everyone is working on. Each part is written as the group reaches it.
  const draftSheet = () => kept((p) => {
    const section = (name, lines, u, v, from) => { const o = from ? seg(p, from, from + 0.15) : 1; return [title(name, u, v, 0.1, 1.5), ...lines.flatMap((t, i) => [...fade([stroke([[u, v - 0.13 - i * 0.14], [u + 1.3, v - 0.13 - i * 0.14]], FAINT, 1)], 1 - o), ...fade([note(t, u, v - 0.155 - i * 0.14, 0.078, 1.5)], o)]), ...fade([rect(u - 0.07, v - 0.2 - (lines.length - 1) * 0.14, 0.025, 0.29 + (lines.length - 1) * 0.14, moss)], o)]; };
    return sheet(3.6, 1.95, [title("Research paper draft", 0.14, 1.7, 0.14, 2.4), stroke([[1.8, 0.12], [1.8, 1.55]], RULE, 1),
      ...section("Introduction", ["The question", "Why it matters"], 0.21, 1.4), ...section("Related work", ["What earlier papers found", "What they leave open"], 0.21, 0.88, 0.05), ...section("References", ["Every paper we read"], 0.21, 0.36, 0.2),
      ...section("Data", ["Repeated rows removed", "Missing values flagged"], 1.97, 1.4, 0.4), ...section("Method", ["A simple baseline first", "Test data kept apart"], 1.97, 0.88, 0.75), title("Results", 1.97, 0.36, 0.1, 1.5), note("Comes next", 1.97, 0.205, 0.078, 1.5, MOSS_TEXT)]);
  });
  // What the mentor explains while the group listens and asks.
  const [LESSON_W, LESSON_H] = [2.3, 1.75];
  const lessonBoard = () => kept((p) => {
    const cell = (t, u, v, w, on) => [rect(u, v, w, 0.26, on ? moss : "#fff", INK, 0.9), note(t, u + w / 2, v + 0.095, 0.08, w - 0.06, on ? "#fff" : INK, "center", 600)];
    const link = (points, d) => [stroke(points, INK, 1.1), tip(points[points.length - 1][0] + d[0] * 0.05, points[points.length - 1][1] + d[1] * 0.05, d, INK, 0.04)];
    return panel(LESSON_W, LESSON_H, [title("Why test data stays apart", 0.14, 1.5, 0.12, 2),
      ...fade(cell("Data", 0.8, 1.08, 0.7), seg(p, 0, 0.15)),
      ...fade([...link([[0.95, 1.08], [0.65, 0.88]], [-0.83, -0.55]), ...link([[1.35, 1.08], [1.65, 0.88]], [0.83, -0.55]), ...cell("Training data", 0.14, 0.58, 0.95), ...cell("Test data", 1.21, 0.58, 0.95, true)], seg(p, 0.2, 0.4)),
      ...fade([...link([[0.61, 0.58], [0.61, 0.45]], [0, -1]), note("The model learns here", 0.61, 0.27, 0.075, 0.98, INK, "center")], seg(p, 0.45, 0.6)),
      ...fade([...link([[1.69, 0.58], [1.69, 0.45]], [0, -1]), note("Then faces new data", 1.69, 0.27, 0.075, 0.98, INK, "center")], seg(p, 0.65, 0.85))]);
  });
  const POST = box(0.08, 0.08, 1.1, GRAPHITE);

  // ---- The workspace. Three desks stand around one open space, so each keeps
  // its own side of the drawing when all of them are in view. ----
  const SIZES = [[10.4, 5], [10.4, 5], [8.8, 4.8]];
  const FLOOR = -1.3;
  function arrange(width, height) {
    const L = { row: width > height * 1.1, yaw: Math.PI / 4 };
    L.spots = [[11, 0], [11.3, 8.4], [-0.8, 4.2]];
    const [a, b, c] = L.spots;
    const [x0, x1, y0, y1] = [-6.7, 17.2, -3.4, 12.2];
    L.floor = [[x0, y1], [x1, y1], [x1, y0], [x0, y0]];
    const high = [2.05, 2.15, 1.95];
    L.areas = L.spots.map(([x, y], i) => {
      const [w, h] = SIZES[i].map((v) => v / 2);
      return [[-w, -h, 0], [w, -h, 0], [w, h, -0.2], [-w, h, -0.2], [-w * 0.6, -h * 0.75, high[i]], [w * 0.85, -h * 0.75, high[i]]].concat([[[-2.2, 3.4, -0.7]], [[-6.2, 0, 0.9], [-4.95, -1.9, SIGNAL_H], [-1.45, -1.9, SIGNAL_H]], [[-5.3, 0, 1.5], [-5.7, -3.6, 1.65], [-3.4, -3.6, 1.65], [-2.7, -3.1, 1.7], [2.9, -3.1, 1.3], [0, 3.4, -1.1], [3, 3.4, -1.1]]][i]).map(([s, t, z]) => [x + s, y + t, z]);
    });
    L.corners = L.floor.map(([x, y]) => [x, y, FLOOR - 0.15]).concat([[-3, 1, 1.2], [15.5, -2, 2.1]]);
    L.pivot = [(x0 + x1) / 2, (y0 + y1) / 2, 0];
    L.middles = L.spots.map(([x, y]) => [x, y, 0.5]);
    L.reach = L.spots.map(([x, y], i) => { const [w, h] = SIZES[i].map((v) => v / 2 - 0.4); return [[-w, -h], [-w, h], [w, h], [w, -h]].map(([s, t]) => [x + s, y + t, 0]); });

    const front = ([x, y], i) => { const [w, h] = SIZES[i].map((v) => v / 2); return [[x - w, y + h, -0.25], [x + w, y + h, -0.25], [x + w, y - h, -0.25]]; };
    const over = ([x, y], i, tops) => { const [w, h] = SIZES[i].map((v) => v / 2); return [[x - w, y + h, 0], [x - w, y - h, 0]].concat(tops.map(([s, t, z]) => [x + s, y + t, z])); };
    L.edges = {
      a: front(a, 0), b: front(b, 1), c: front(c, 2),
      aTop: over(a, 0, [[-5, -1.9, 1.95], [5.05, -1.9, 2.05]]),
      bTop: over(b, 1, [[-4.95, -1.9, SIGNAL_H], [-1.45, -1.9, SIGNAL_H], [4.9, -1.9, 2.05]]),
      cTop: over(c, 2, [[-5.7, -3.6, 1.65], [-3.4, -3.6, 1.65], [-2.6, -2.95, 0.9], [2.9, -2.95, 0.9]]),
      // Under the table legs and the people in front, which the words stay clear of.
      ...Object.fromEntries(L.spots.flatMap(([x, y], i) => { const [w, h] = SIZES[i].map((v) => v / 2); return [["left", -w], ["right", w]].map(([side, s]) => [side + i, [[x + s - 0.35, y + h, FLOOR - 0.1], [x + s + 0.35, y + h, FLOOR - 0.1]]]); })),
      ...Object.fromEntries([["me", a, -2.2, 2.95], ["mine", c, 0, 2.95], ["student", c, 2.9, 2.95]].map(([name, [x, y], s, t]) => [name, [[x + s - 0.6, y + t + 0.5, FLOOR + 0.2], [x + s + 0.6, y + t + 0.1, FLOOR + 0.2]]])),
      floorBack: [[x0, y1, FLOOR], [-6.6, 0.6, 1.75], [-4.1, 0.6, 1.75], [x0, y0, FLOOR], [x0 + 2, y0, FLOOR], [9, y0, 1.4], [x1, y0, 1.4]],
      floorFront: [[x0, y1, FLOOR - 0.15], [x1, y1, FLOOR - 0.15], [x1, y0, FLOOR - 0.15]],
    };
    // Each label rests beside its object. The next two values say which part of
    // the label is there, then two add a gap. Last come the side it moves to and
    // the edges it has to clear.
    const near = (at, [x, y, z], ...rest) => [at[0] + x, at[1] + y, z, ...rest];
    L.near = {
      records: near(a, [-5, 0.6, 0], 0.5, 1, 0, -14, -1, "aTop"),
      features: near(a, [-3, -1.9, 1.95], 0.4, 1, 0, -14, -1, "aTop"),
      evaluation: near(a, [2.4, -1.9, 2.05], 0.4, 1, 0, -14, -1, "aTop"),
      models: near(a, [1.4, 2.5, 0], 0.7, 0, 0, 14, 1, "a", "me"),
      signals: near(b, [-3.1, -1.9, SIGNAL_H], 0.5, 1, 0, -14, -1, "bTop"),
      compared: near(b, [2, -1.9, 2.05], 0.4, 1, 0, -14, -1, "bTop"),
      articles: near(b, [-2.4, 2.5, 0], 0.7, 0, 0, 14, 1, "b", "left1"),
      chapter: near(b, [4.6, 2.5, 0], 0.8, 0, 0, 14, 1, "b", "right1"),
      literature: near(c, [-2.7, 2.4, 0], 0.85, 0, 0, 14, 1, "c", "left2"),
      data: near(c, [4.4, 2, 0], 0.4, 0, 0, 14, 1, "c", "right2", "student"),
      method: near(c, [-4.5, -3.6, 1.6], 0.45, 1, 0, -14, -1, "cTop"),
    };
    L.whole = {
      "out-collaboration": [x0, 1, FLOOR, 0.45, 1, 0, -12, -1, "floorBack"],
      "out-models": [13, y0, 1.4, 0.5, 1, 0, -12, -1, "floorBack"],
      "out-literature": [x1, y1 - 2, FLOOR, 0.4, 0, 0, 10, 1, "floorFront"],
    };
    const on = (at, list) => list.map(([x, y, z]) => [at[0] + x, at[1] + y, z]);
    const board = (at, x, y, w, h) => on(at, [-0.45, -0.2, 0.05, 0.3, 0.45].flatMap((f) => [[x + f * w, y + 0.05, h - 0.03], [x + f * w, y + 0.05, 0.25]]));
    // Where a line can meet each object.
    L.anchors = {
      records: on(a, [[-4.8, 0.3, 0.04], [-4.8, 1.2, 0.04], [-4.2, 0.1, 0.04]]),
      features: board(a, -3.1, -1.9, TABLE_W, TABLE_H),
      models: on(a, MODEL_X.map((x) => [x, 1.63, 0.1])),
      evaluation: board(a, EVAL_X, -1.9, EVAL_W, 2.05),
      articles: on(b, ARTICLE_X.map((x) => [x, 1.9, 0.03])),
      signals: board(b, -3.2, -1.9, SIGNAL_W, SIGNAL_H), compared: board(b, COMPARE_X, -1.9, COMPARE_W, 2.05),
      chapter: on(b, [[4.45, 1.3, 0.3], [4.45, 1.2, 1], [3.8, 1.38, 0.2]]),
      literature: on(c, [[-2.7, 2.2, 0.03], [-2.4, 2.2, 0.03], [-3, 2.2, 0.03]]),
      data: on(c, [[2.3, 2.08, 0.03], [1.8, 2.08, 0.03], [4.1, 1.7, 0.05]]),
      method: board(c, -4.55, -3.6, LESSON_W, 1.6),
      "out-models": board(a, EVAL_X, -1.9, EVAL_W, 2.05).concat(on(a, [[-5.2, 0, 0], [5.2, 0, 0], [0, 2.5, 0], [0, -2.5, 0]])),
      "out-literature": on(b, [[4.45, 1.2, 1.2], [4.45, 1.2, 2], [-5.2, 0, 0], [5.2, 0, 0], [0, 2.5, 0], [0, -2.5, 0]]),
      "out-collaboration": on(c, [[-4.4, 0, 0], [4.4, 0, 0], [-4, -2.4, 0], [0, 2.4, 0], [0, -2.4, 0]]),
    };
    // The middle of each object, and how far its label may stand from it.
    L.names = Object.fromEntries(Object.entries({
      records: [a, -3.9, 0.9, 0.05, 1.3], features: [a, -3.1, -1.9, 1, 1.8], models: [a, 2.45, 1.3, 0.7, 2.4], evaluation: [a, EVAL_X, -1.9, 1.1, 2.4],
      signals: [b, -3.2, -1.9, 1.5, 2.2], articles: [b, -1.75, 1.1, 0.05, 2.6], compared: [b, COMPARE_X, -1.9, 1.1, 2.4], chapter: [b, 3.6, 1.2, 1.1, 1.4],
      literature: [c, -2.7, 1.6, 0.05, 1.3], data: [c, 2.6, 1.4, 0.4, 1.7], method: [c, -4.55, -3.6, 0.7, 1.5],
      "out-models": [a, 0, 0, 0.5, 5], "out-literature": [b, 0, 0, 0.5, 5], "out-collaboration": [c, 0, 0, 0.5, 5],
    }).map(([name, [at, x, y, z, r]]) => [name, [at[0] + x, at[1] + y, z, r]]));
    return L;
  }

  // Around the shared table. Each has a seat, the way they face and a look.
  const MINE = [0, 2.95];
  const GROUP = { asks: [-2.6, -2.95, [0, 1], 1], points: [0.1, -2.95, [0, 1], 2], reads: [2.9, -2.95, [0, 1], 3], cleans: [2.9, 2.95, [0, -1], 4], mentor: [-5, 0, [1, 0], 5] };
  // An arm, from the shoulder to the hand.
  function limb([x0, y0, z0], [x1, y1, z1], color) {
    const [dx, dy, dz] = [x1 - x0, y1 - y0, z1 - z0];
    const flat = Math.hypot(dx, dy) || 1;
    const far = Math.hypot(flat, dz);
    const [a, b] = [[-dy / flat, dx / flat, 0], [(-dx * dz) / flat / far, (-dy * dz) / flat / far, flat / far]];
    const ends = [[x0, y0, z0, 0.09], [x1, y1, z1, 0.065]].map(([x, y, z, w]) => times(8, (i) => { const [c, d] = [Math.cos(i * Math.PI / 4) * w, Math.sin(i * Math.PI / 4) * w]; return [x + a[0] * c + b[0] * d, y + a[1] * c + b[1] * d, z + b[2] * d]; }));
    return { v: ends.flat(), faces: times(8, (i) => ({ i: [i, (i + 1) % 8, 8 + ((i + 1) % 8), 8 + i] })), color, smooth: true };
  }
  // Everything in the workspace at one moment.
  function scene(L, t, parts) {
    const nodes = [];
    let origin = [0, 0];
    let of = null;
    let shown = 1;
    let spot = 1;
    const add = (n) => nodes.push(Object.assign(n, { of, x: (n.x || 0) + origin[0], y: (n.y || 0) + origin[1], z: n.z || 0, o: (n.o === undefined ? 1 : n.o) * shown * spot }));
    const back = seg(t, WHOLE, WHOLE + 2);
    // The desk in view is drawn in full, the ones already seen wait in the background.
    const focus = times(3, (i) => {
      const come = i ? seg(t, STARTS[i], STARTS[i] + 1.6) : 1;
      const go = seg(t, STARTS[i + 1], STARTS[i + 1] + 1.6);
      return lerp(0.12, 1, Math.max(come * (1 - go), back));
    });
    const [one, two, three] = [0, 1, 2].map((i) => t - STARTS[i]);
    // On each desk one thing is in focus at a time. It steps back once the next
    // one begins, and the whole desk returns before the camera moves on.
    const stage = (u, name, until) => { of = name; spot = lerp(1, 0.4, seg(u, until, until + 0.5) * (1 - seg(u, 5.9, 6.5))); };

    // ---- The floor, with the path that joins the desks ----
    const path = [];
    const walk = (points, p) => { if (p > 0) path.push(stroke(part(points, p), sage, 3)); };
    walk([[7.5, 2.6], [7.5, 5.8]], seg(t, 7, 8.2));
    walk([[5.4, 9.4], [4.6, 9.4], [4.6, 8.2]], seg(t, 14, 15.2));
    const flat = L.floor.map(([x, y]) => [x, y, FLOOR]);
    add({ m: { v: flat.map(([x, y]) => [x, y, FLOOR - 0.15]).concat(flat), faces: times(4, (i) => ({ i: [i, (i + 1) % 4, 4 + ((i + 1) % 4), 4 + i] })).concat({ i: [4, 5, 6, 7], o: [0, 0, FLOOR], u: [1, 0, 0], w: [0, 1, 0], marks: path }), color: [251, 250, 246], edge: "#c9ccc1" }, plate: true });

    const marks = [[], [], []];
    // A line on a desk, with an arrow at its end once it is there.
    const join = (i, points, p, color = moss) => {
      if (p <= 0) return;
      const line = points.map(([u, v]) => [u + SIZES[i][0] / 2, v + SIZES[i][1] / 2]);
      const [q, e] = line.slice(-2);
      const far = Math.hypot(e[0] - q[0], e[1] - q[1]);
      marks[i].push(stroke(part(line, p), color, 1.8));
      if (p >= 1) marks[i].push(tip(e[0], e[1], [(e[0] - q[0]) / far, (e[1] - q[1]) / far], color, 0.08));
    };
    join(0, [[-4, -0.15], [-4, -1.45]], seg(one, 0.8, 1.2));
    join(0, [[-2.6, -1.45], [-2.6, -0.4], [-2.3, -0.4]], seg(one, 2.4, 2.8), sage);
    join(0, [[-2.6, -1.45], [-2.6, 0.1], [-2.35, 0.1], [-2.35, 1.5], [-2.05, 1.5]], seg(one, 2.4, 2.8));
    // The training data goes to each model on its own, and the test data to each result.
    MODEL_X.forEach((x, i) => {
      join(0, [[-0.6, 1.5], [-0.3, 1.5], [-0.3, 2.2], [x, 2.2], [x, 1.7]], seg(one, 2.9, 3.4 + i * 0.15));
      join(0, [[x, 0.95], [x, -1.5]], seg(one, 4.9, 5.3));
      join(0, [[-0.9, -0.4], [x, -0.4], [x, -1.5]], seg(one, 4.6, 5.2), sage);
    });
    ARTICLE_X.forEach((x) => join(1, [[x, 0.2], [x, -0.3], [2.05, -0.3], [2.05, -1.5]], seg(two, 2.9, 3.5)));
    join(1, [[3.6, -1.6], [3.6, 0.9]], seg(two, 4.7, 5.1));
    L.spots.forEach((at, i) => {
      const up = i ? seg(t, STARTS[i] - 0.4, STARTS[i] + 0.6) : 1;
      if (!up) return;
      origin = at;
      shown = focus[i] * up;
      const [w, h] = SIZES[i];
      const top = desk(w, h);
      top.faces[4] = { i: [7, 6, 5, 4], o: [-w / 2, -h / 2, 0.16], u: [1, 0, 0], w: [0, 1, 0], marks: marks[i] };
      add({ m: top, z: -0.16, plate: true });
      [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([s, q]) => add({ m: LEG, x: s * (w / 2 - 0.25), y: q * (h / 2 - 0.25), z: FLOOR }));
    });
    // A chair, with its back to one side.
    function chair(x, y, [u, v], o) {
      add({ m: STEM, x, y, z: FLOOR, o });
      add({ m: SEAT, x, y, z: -0.75, o });
      add({ m: BACK, x: x + u * 0.43, y: y + v * 0.43, z: -0.66, o, turn: u ? Math.PI / 2 : 0 });
    }
    // Seated, or on their feet when they walk or stand.
    function figure(x, y, kind, o, up) {
      if (up) add({ m: LEGS, x, y, z: FLOOR, o });
      add({ m: BODIES[kind], x, y, z: -0.66, o });
      add({ ball: 0.27, color: SKIN[kind], x, y, z: 0.55, o });
      add({ m: CAPS[kind], x, y, z: 0.6, o });
    }
    const standing = (m, x, y, p, w) => {
      add({ m, x, y, tall: p, o: Math.min(1, p * 3), shadow: true });
      [-1, 1].forEach((s) => add({ m: FOOT, x: x + s * w * 0.38, y: y + 0.21, tall: p, o: Math.min(1, p * 3) }));
    };
    // Laid on the desk from just above it.
    const laid = (m, x, y, p, more) => { if (p) add({ m, x, y, z: 0.5 * (1 - p), o: p, shadow: true, ...more }); };

    // ---- The research assistant, who moves from desk to desk ----
    const [a, b, c] = L.spots;
    const seats = [[a[0] - 2.2, a[1] + 2.95, [0, 1]], [b[0] - 5.75, b[1], [-1, 0]], [c[0] + MINE[0], c[1] + MINE[1]]];
    origin = [0, 0];
    seats.slice(0, 2).forEach(([x, y, side], i) => { shown = focus[i]; const o = i ? seg(t, STARTS[i], STARTS[i] + 0.6) : 1; if (o) chair(x, y, side, o); });
    shown = 1;
    const go = [seg(t, 6.8, 8.4), seg(t, 13.9, 15.4)];
    const [sx, sy] = go[1] ? [0, 1].map((k) => lerp(seats[1][k], seats[2][k], go[1]))
      : [0, 1].map((k) => { const middle = [6.2, 4][k]; return go[0] < 0.5 ? lerp(seats[0][k], middle, go[0] * 2) : lerp(middle, seats[1][k], go[0] * 2 - 1); });
    const [mx, my] = [sx, sy + 0.95 * Math.sin(Math.PI * go[1])];
    figure(mx, my, 0, 1, (go[0] > 0.04 && go[0] < 1) || (go[1] > 0 && go[1] < 1));
    nodes.push({ tag: "Me", at: [mx, my, 0.86] });

    // ---- One ----
    origin = a;
    shown = focus[0];
    stage(one, "records", 1.7);
    laid(RECORDS, -3.85, 1.05, seg(one, 0.2, 0.7));
    stage(one, "features", 3.2);
    if (one > 0.9) standing(parts.table(clamp((one - 1.2) / 1.4, 0, 1)), -3.1, -1.9, seg(one, 0.9, 1.4), TABLE_W);
    // The prepared data is split in two before any model sees it.
    stage(one, "models", 5);
    laid(TRAINING, -1.35, 1.5, seg(one, 2.5, 2.9));
    laid(TEST, -1.6, -0.4, seg(one, 2.6, 3));
    MODEL_X.forEach((x, i) => {
      const p = seg(one, 3 + i * 0.12, 3.5 + i * 0.12);
      if (p) add({ m: parts.models[i](Math.round(clamp((one - 3.4 - i * 0.15) / 1.1, 0, 1) * 40) / 40), x, y: 1.3, tall: p, o: Math.min(1, p * 3), shadow: true });
    });
    stage(one, "evaluation", 9);
    if (one > 4.6) standing(parts.evaluation(clamp((one - 5) / 0.9, 0, 1)), EVAL_X, -1.9, seg(one, 4.6, 5.1), EVAL_W);
    laid(STROKE_PAPER, 1.6, -1.02, seg(one, 5.6, 6.1));

    // ---- Two ----
    origin = b;
    shown = focus[1];
    if (two > 0) {
      stage(two, "articles", 2.1);
      const read = clamp((two - 1) / 1.3, 0, 1);
      ARTICLE_X.forEach((x, i) => laid(parts.articles[i](Math.round(clamp(read * 5 - i, 0, 1) * 30) / 30), x, 1.1, seg(two, 0.3 + i * 0.08, 0.8 + i * 0.08)));
      // A lens goes over the studies as they are read.
      if (read > 0 && read < 1) {
        const [x, y] = [b[0] + lerp(ARTICLE_X[0] - 0.3, ARTICLE_X[4] + 0.3, read), b[1] + 1.05];
        const o = Math.min(1, read * 8, (1 - read) * 8);
        nodes.push({ wire: circle(x, y, 0.42, 28).concat([[x + 0.42, y]]).map((q) => [...q, 0.35]), stroke: forest, width: 2.4, o }, { wire: [[x + 0.3, y + 0.3, 0.35], [x + 0.72, y + 0.72, 0.35]], stroke: forest, width: 4, o });
      }
      stage(two, "signals", 3.3);
      if (two > 1.9) standing(parts.signals(clamp((two - 2.2) / 1.1, 0, 1)), -3.2, -1.9, seg(two, 1.9, 2.4), SIGNAL_W);
      stage(two, "compared", 5);
      if (two > 3) standing(parts.compared(clamp((two - 3.3) / 1.3, 0, 1)), COMPARE_X, -1.9, seg(two, 3, 3.5), COMPARE_W);
      // Notes from the comparison meet in the chapter.
      stage(two, "chapter", 9);
      const bound = seg(two, 4.8, 5.3);
      if (bound) add({ m: BOOK, x: 3.6, y: 1.2, tall: bound, o: Math.min(1, bound * 3), shadow: true });
      times(4, (i) => {
        const p = seg(two, 4.6 + i * 0.14, 5.5 + i * 0.14);
        if (p > 0 && p < 1) add({ m: FLYER, x: lerp(0.4 + i * 1.1, 3.6, p), y: lerp(-1.6, 1.2, p), z: lerp(0.8, 1.9, p) + 0.9 * Math.sin(Math.PI * p), o: Math.min(1, p * 6, (1 - p) * 5), s: lerp(1, 0.7, p) });
      });
    }

    // ---- Three ----
    origin = c;
    shown = focus[2];
    if (three > 0) {
      of = null;
      spot = 1;
      // One moment at the table, from its start to its end.
      const during = (from, to) => seg(three, from, from + 0.5) * (1 - seg(three, to - 0.5, to));
      const here = seg(three, 0, 0.8);
      const mine = seg(three, 1.4, 1.8);
      // Both hands rest on the table until one is needed. Whoever is part of the moment leans in.
      const person = (x, y, [fx, fy], kind, o, lean, moves) => {
        const [px, py] = [x + fx * lean * 0.12, y + fy * lean * 0.12];
        if (kind) figure(px, py, kind, o);
        [-1, 1].forEach((side) => {
          const [u, v] = [-fy * side, fx * side];
          const from = [px + u * 0.2 + fx * 0.1, py + v * 0.2 + fy * 0.1, 0.18];
          const to = (moves[side] || []).reduce((q, [goal, p]) => q.map((n, k) => lerp(n, goal[k], p)), [x + fx * 0.98 + u * 0.24, y + fy * 0.98 + v * 0.24, 0.08]);
          const reach = Math.min(1, 1.65 / Math.hypot(to[0] - from[0], to[1] - from[1]));
          [0, 1].forEach((k) => { to[k] = lerp(from[k], to[k], reach); });
          to[2] = Math.max(to[2], 0.1);
          add({ m: limb(from, to, BODIES[kind].color), joins: BODIES[kind], points: [to[0] - from[0], to[1] - from[1]], o });
          add({ ball: 0.085, color: SKIN[kind], x: to[0], y: to[1], z: to[2], o });
        });
      };
      const up = (x, y, fy) => [x, y + fy * 0.35, 0.72];
      const ask = (words, [x, y], from, to) => { const o = seg(three, from, from + 0.35) * (1 - seg(three, to - 0.35, to)); if (o) nodes.push({ say: words, at: [x + c[0], y + c[1], 0.95], heads: [MINE, ...Object.values(GROUP)].map((p) => [p[0] + c[0], p[1] + c[1], 0.9]), o }); };
            Object.values(GROUP).forEach(([x, y, [fx, fy]]) => chair(x, y, [-fx, -fy], here));
      chair(...MINE, [0, 1], here);

      // What lies on the table. The draft in the middle belongs to everyone.
      of = "method";
      const written = 0.35 * seg(three, 2.6, 3.8) + 0.3 * seg(three, 4.8, 5.8) + 0.35 * seg(three, 7.2, 8.2);
      add({ m: parts.draft(written), x: -0.4, y: -0.1, s: 0.85, o: here, shadow: true });
      add({ m: parts.lesson(lerp(0.4, 1, seg(three, 6, 7.4))), x: -4.55, y: -3.6, z: -0.15, o: here });
      [-1, 1].forEach((side) => add({ m: POST, x: -4.55 + side * 0.95, y: -3.62, z: FLOOR, o: here }));
      of = "data";
      add({ m: RAW, x: 1.85, y: 1.6, s: 0.8, o: here, shadow: true });
      add({ m: KEYS, x: 3.45, y: 1.35, s: 0.7, o: here, shadow: true });
      add({ m: parts.clean(clamp((three - 3.6) / 1.8, 0, 1)), x: 3.45, y: 0.96, z: 0.02, s: 0.7, o: here });
      add({ m: KEYS, x: 2.9, y: -1.45, s: 0.7, turn: Math.PI, o: here, shadow: true });
      add({ m: parts.code(clamp((three - 1) / 4.5, 0, 1)), x: 2.9, y: -1.06, z: 0.02, s: 0.7, turn: Math.PI, o: here });
      of = "literature";
      add({ m: PAPERS[0], x: -2.75, y: 1.6, o: here, shadow: true });
      add({ m: PAPERS[1], x: -3.45, y: 0.05, o: here, shadow: true });
      // One paper goes across the table from hand to hand, and is marked where it lands.
      const across = seg(three, 1.9, 2.7);
      const slide = [lerp(-2.35, -1.4, across), lerp(-1.65, 1.6, across), 0.16 * Math.sin(Math.PI * across)];
      add({ m: parts.marked(seg(three, 3, 3.6)), x: slide[0], y: slide[1], z: slide[2], s: lerp(0.85, 1, across), o: here, shadow: !slide[2] });
      of = null;
      add({ m: CARD, x: -3.75, y: -1.25, o: here });

      // Everyone is at work at the same time. Two write code and clean data, one
      // writes the draft, and others read. Then all of them turn to the same idea.
      const together = during(5.9, 8.9);
      const tap = (k) => 0.05 * Math.max(0, Math.sin(three * 11 + k)) * (1 - seg(three, 5.6, 6)) * here;
      const typing = (x, y, k) => [[[x, y, 0.13 + tap(k)], here - together * 0.6]];
      const scribble = 0.05 * Math.sin(three * 7) * (1 - seg(three, 8, 8.6));
      const { asks, points, reads, cleans, mentor } = GROUP;
      person(asks[0], asks[1], asks[2], asks[3], here, Math.max(during(1.2, 2.8), together), {
        1: [[up(-3.15, -2.95, 1), during(1.1, 1.9)]],
        [-1]: [[[slide[0] - 0.1, Math.min(slide[1] - 0.35, -1.5), 0.1 + slide[2]], seg(three, 1.6, 1.9) * (1 - seg(three, 2.2, 2.6))]],
      });
      const line = [0.95 + scribble, -1.08, 0.14];
      person(points[0], points[1], points[2], points[3], here, Math.max(during(2.6, 5.8), together), { [-1]: [[line, during(2.5, 5.9)]], 1: [[up(-0.45, -2.95, 1), during(5.6, 6.9)]] });
      person(reads[0], reads[1], reads[2], reads[3], here, during(0.8, 5.8), { 1: [...typing(2.65, -1.62, 0), [up(2.35, -2.95, 1), during(3.5, 4.6)]], [-1]: typing(3.15, -1.62, 2) });
      person(cleans[0], cleans[1], cleans[2], cleans[3], here, Math.max(during(3.6, 5.8), together), { 1: [...typing(3.65, 1.6, 1)], [-1]: typing(3.2, 1.6, 3) });
      person(mentor[0], mentor[1], mentor[2], mentor[3], here, during(2, 3.8), { [-1]: [[[-4.6, -1.35, 0.62], during(6.1, 8.7)]], 1: [[[-3.75, 0.2, 0.1], during(2, 3.8)]] });
      if (mine) person(MINE[0], MINE[1], [0, -1], 0, mine, 0, {
        [-1]: [[[slide[0] + 0.2, Math.max(slide[1] + 0.35, 1.95), 0.1 + slide[2]], seg(three, 2.3, 2.7) * (1 - seg(three, 3.9, 4.3))]],
        1: [[[0.85 + scribble, 1.38, 0.14], during(4.6, 5.9)], [[0.85 + scribble, 1.38, 0.14], seg(three, 7, 7.4)]],
      });
      // Whoever is writing holds a pencil.
      const [hers, mineToo] = [during(2.8, 5.8), Math.max(during(4.8, 5.8), seg(three, 7.2, 7.5))];
      if (hers) add({ m: PENCIL, x: line[0] - 0.02, y: -0.78, z: 0.1, turn: 1.7, s: 0.8, o: hers });
      if (mineToo) add({ m: PENCIL, x: 0.76 + scribble, y: 1.05, z: 0.1, turn: -1.9, o: mineToo });

      ask("What does the literature show?", asks, 1.2, 3.2);
      ask("How do we handle the gaps?", reads, 3.5, 5.3);
      ask("Which method fits?", points, 5.6, 7);
    }
    return nodes;
  }
  // Hair, as a low dome on each head.
  const CAPS = HAIR.map((c) => ({ ...dome(0.285, 0.24), color: c, smooth: true }));
  function dome(r, h) {
    const n = 14;
    const rings = [[1, 0], [0.92, 0.45], [0.62, 0.84], [0.01, 1]];
    const v = rings.flatMap(([w, z]) => circle(0, 0, r * w, n).map(([x, y]) => [x, y, z * h]));
    const faces = times(3, (k) => times(n, (i) => ({ i: [k * n + ((i + 1) % n), k * n + i, (k + 1) * n + i, (k + 1) * n + ((i + 1) % n)] }))).flat();
    return { v, faces: faces.concat({ i: times(n, (i) => 4 * n - 1 - i) }) };
  }

  window.careerFilm.play({
    STARTS, DURATIONS, TOTAL, WHOLE, arrange, scene,
    TRAVEL: 1.8, OPENING: 3, ANSWER: WHOLE, TRIM: true, CLEAR: true,
    parts: () => ({ table: tablePanel(), models: MODELS.map((m) => m()), evaluation: evaluationPanel(), articles: STUDIES.map((study, i) => article(study, i)()), signals: signalPanel(), compared: comparePanel(), clean: cleanScreen(), code: codeScreen(), marked: markedPaper(), draft: draftSheet(), lesson: lessonBoard() }),
    // The labels of each desk, then the ones for the whole workspace.
    GROUPED: [["records", "features", "models", "evaluation"], ["articles", "signals", "compared", "chapter"], ["literature", "data", "method"]],
    CLOSING: ["out-models", "out-literature", "out-collaboration"],
    // When each one comes and goes, so one is in view at a time.
    LABELS: [
      ["out-models", 24.6], ["out-literature", 24.8], ["out-collaboration", 25],
      ["records", 0.4, 1.4], ["features", 1.7, 2.9], ["models", 3.2, 4.6], ["evaluation", 5],
      ["articles", 7.9, 9], ["signals", 9.3, 10.2], ["compared", 10.5, 11.6], ["chapter", 12],
      ["literature", 15.8, 17.3], ["data", 17.6, 19.5], ["method", 21],
    ],
  });
})();
