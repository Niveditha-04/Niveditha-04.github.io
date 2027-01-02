(function () {
  // One workbench with three separate experiments on it. Malware samples are
  // sorted by what they do, a resume is read and ranked, and a network keeps an
  // early word in memory. All data here is made up.
  const { clamp, lerp, ease, seg, times, mix, random, part, along, rect, stroke, text, circle, ring, box, column, kept } = window.careerFilm.tools;

  const STARTS = [0, 13, 24.5];
  const DURATIONS = [13, 11.5, 15];
  const TOTAL = 39.5;
  const WHOLE = 35; // the camera starts back to the whole bench

  const PAPER = [255, 255, 255];
  const STONE = [246, 246, 249];
  const GREY = [231, 231, 235];
  const SLATE = [186, 184, 197];
  const GRAPHITE = [92, 89, 105];
  const WASH = [240, 237, 252];
  const SOFT = [212, 205, 243];
  const ROYAL = [128, 112, 190];
  const DEEP = [80, 52, 154];
  const INK = "#5b5966";
  const LINE = "#918f9d";
  const FAINT = "#c3c1cc";
  const RULE = "#e4e3ea";
  const css = (c) => "rgb(" + c.map(Math.round).join() + ")";
  const [wash, soft, royal, deep] = [WASH, SOFT, ROYAL, DEEP].map(css);

  // ---- Things on the bench ----
  const panel = (w, h, marks) => box(w, 0.07, h, PAPER, { front: marks }, { bright: true });
  const FOOT = box(0.12, 0.34, 0.08, GRAPHITE);
  const glass = (w, d, h) => box(w, d, h, [236, 235, 244], {}, { glass: 0.16, edge: "#a9a6b8" });
  const lines = (u, v, widths, step, color, width) => widths.map((w, i) => stroke([[u, v - i * step], [u + w, v - i * step]], color || FAINT, width || 0.9));

  // A bug, the usual mark for malware.
  function bug(u, v, s, color) {
    const legs = [-0.5, 0, 0.5].flatMap((k) => [-1, 1].map((q) => stroke([[u + q * s * 0.3, v + k * s * 0.42], [u + q * s * 0.72, v + k * s * 0.72]], color, 0.9)));
    const body = circle(0, 0, 1, 18).map(([a, b]) => [u + a * s * 0.36, v + b * s * 0.5]);
    return legs.concat({ p: body, fill: color, closed: true }, { p: circle(u, v + s * 0.55, s * 0.2, 12), fill: color, closed: true }, stroke([[u, v - s * 0.42], [u, v + s * 0.36]], "#fff", 0.8));
  }
  const FILE_W = 0.62;
  const FILE_H = 0.8;
  const TYPES = ["exe", "dll", "doc", "js", "exe", "pdf"];
  const fileMarks = (type, color) => [rect(0, 0.62, FILE_W, 0.18, color), text(type, 0.07, 0.665, 0.11, "#fff", "left", 700), ...bug(0.31, 0.36, 0.23, color), ...lines(0.1, 0.13, [0.42, 0.28], 0.07)];
  const FILES = TYPES.map((type, i) => box(FILE_W, 0.04, FILE_H, PAPER, { front: fileMarks(type, i % 3 ? INK : deep), side: [] }, { bright: true }));

  // Laptops, with a screen that is drawn as the film goes.
  const keys = (w, d) => times(4, (r) => times(11, (c) => rect(0.1 + (c * (w - 0.2)) / 11, d - 0.2 - r * 0.115, (w - 0.2) / 11 - 0.03, 0.085, "#fff", FAINT, 0.5))).flat().concat(rect(w / 2 - 0.22, 0.08, 0.44, 0.2, null, FAINT, 0.7));
  const LAPTOP = box(1.6, 0.98, 0.07, GREY, { top: keys(1.6, 0.98) });
  const screen = (marks) => box(1.6, 0.05, 1.08, GRAPHITE, { front: [rect(0.05, 0.06, 1.5, 0.96, "#fff"), ...marks] }, { bright: true });

  // What the sandbox watches while a sample runs.
  const sandboxScreen = () => kept((p) => {
    const marks = [rect(0.05, 0.9, 1.5, 0.12, wash), ...times(3, (i) => ({ p: circle(0.13 + i * 0.08, 0.96, 0.022, 10), fill: i ? FAINT : royal, closed: true })), text("sample.exe", 0.42, 0.93, 0.07, INK, "left", 600)];
    [[0.12, 0.78], [0.22, 0.67], [0.22, 0.56], [0.32, 0.45], [0.32, 0.34]].forEach(([u, v], i) => {
      if (p < 0.1 + i * 0.14) return;
      marks.push(rect(u, v - 0.025, 0.055, 0.055, i === 3 ? deep : SLATE_CSS), stroke([[u + 0.1, v], [u + 0.36 - i * 0.02, v]], INK, 1));
      if (i) marks.push(stroke([[u - 0.07, v + 0.07], [u - 0.07, v], [u - 0.01, v]], FAINT, 0.8));
    });
    const trace = times(40, (i) => [0.8 + (i / 39) * 0.66, 0.6 + 0.13 * Math.sin(i * 1.7) * Math.sin(i * 0.31) ** 2]);
    marks.push(rect(0.76, 0.42, 0.74, 0.38, null, RULE, 0.8));
    if (p > 0.05) marks.push(stroke(part(trace, p), royal, 1.2));
    marks.push(...times(9, (i) => rect(0.78 + i * 0.08, 0.14, 0.05, 0.02 + 0.2 * Math.abs(Math.sin(i * 2.1)) * seg(p, i * 0.09, i * 0.09 + 0.2), i % 4 === 1 ? deep : css(SOFT))));
    marks.push(...lines(0.12, 0.22, [0.4, 0.3], 0.09));
    return screen(marks);
  });
  const SLATE_CSS = css(SLATE);

  // The behaviour report, one row for each kind of observation.
  const REPORT = [1.75, 2.4];
  const KINDS = ["Processes", "Files", "Registry", "Network", "API calls"];
  const reportSheet = () => kept((p) => {
    const marks = [rect(0, 2.1, 1.75, 0.3, wash), text("Behavior log", 0.12, 2.18, 0.14, INK, "left", 700)];
    KINDS.forEach((kind, i) => {
      const o = seg(p, i * 0.17, i * 0.17 + 0.2);
      if (!o) return;
      const v = 1.72 - i * 0.39;
      marks.push({ ...rect(0.12, v, 0.17, 0.17, i % 2 ? css(SOFT) : royal), o }, { ...text(kind, 0.4, v + 0.06, 0.125, INK, "left", 600), o });
      const beats = times(16, (k) => [0.4 + (k * 1.2) / 15, v - 0.08 + (Math.sin(k * (1.3 + i)) > 0.35 ? 0.09 : 0)]);
      marks.push({ ...stroke(part(beats, clamp((p - i * 0.17) * 4, 0.01, 1)), i % 2 ? LINE : royal, 1), o });
    });
    return box(...REPORT, 0.035, PAPER, { top: marks }, { bright: true });
  });

  // Rows are samples and columns are features. Above each column stands its
  // importance, and Boruta keeps the ones above the best shadow feature.
  const [MATRIX_W, MATRIX_H] = [4.4, 2.75];
  const IMPORTANCE = [0.32, 0.86, 0.22, 0.64, 0.28, 0.95, 0.36, 0.18, 0.74, 0.3, 0.8, 0.24, 0.68, 0.35];
  const SHADOW = 0.48;
  const CELLS = (() => { const r = random(23); return times(7, () => times(14, () => 0.1 + 0.9 * r())); })();
  const matrixPanel = () => kept((p) => {
    const [x, y, cw, rh] = [0.5, 0.16, 0.265, 0.2];
    const top = y + 7 * rh;
    const chosen = seg(p, 0.78, 0.96);
    const marks = [text("Features", x, 2.55, 0.12, INK, "left", 700), stroke([[x, top + 0.16], [x + 14 * cw, top + 0.16]], LINE, 0.8)];
    IMPORTANCE.forEach((q, c) => {
      const keep = q > SHADOW;
      const u = x + c * cw;
      const o = keep ? 1 : lerp(1, 0.2, chosen);
      const grown = seg(p, 0.46 + c * 0.008, 0.6 + c * 0.008);
      if (grown) marks.push({ ...rect(u + 0.06, top + 0.16, cw - 0.12, q * 0.72 * grown, keep ? css(mix([176, 173, 188], DEEP, chosen)) : "#b0adbc"), o });
      CELLS.forEach((row, r) => {
        const here = clamp((p - r * 0.05 - c * 0.006) * 10, 0, 1);
        if (!here) return;
        const color = mix([255, 255, 255], keep ? mix([150, 147, 164], ROYAL, chosen) : [150, 147, 164], 0.12 + row[c] * (keep ? lerp(0.55, 0.95, chosen) : 0.55));
        marks.push({ ...rect(u, y + (6 - r) * rh, cw, rh, css(color), "#fff", 0.8), o: here * o });
      });
    });
    times(7, (r) => marks.push(...bug(0.27, y + (6 - r) * rh + rh * 0.48, 0.13, p > r * 0.05 ? INK : "#fff")));
    const cut = seg(p, 0.66, 0.76);
    if (cut) {
      const v = top + 0.16 + SHADOW * 0.72;
      times(Math.round(23 * cut), (i) => marks.push(stroke([[x + i * 0.162, v], [x + i * 0.162 + 0.09, v]], INK, 1)));
      marks.push({ ...text("best shadow feature", x + 14 * cw, 2.55, 0.1, INK, "right", 500), o: cut });
    }
    return panel(MATRIX_W, MATRIX_H, marks);
  });

  // Six trays, named after the categories in the paper. Tabs stand for families.
  const TRAY_W = 1.46;
  const CATEGORIES = [["Ransomware", 2], ["Trojan", 1], ["Phishing", 2], ["Botnet", 2], ["Spyware", 1], ["Adware", 2]];
  const TRAYS = CATEGORIES.map(([name]) => [
    box(TRAY_W, 0.62, 0.06, GREY),
    box(TRAY_W, 0.05, 0.34, STONE, { front: [text(name, TRAY_W / 2, 0.11, 0.165, "#3a3845", "center", 700)] }, { bright: true }),
    box(0.05, 0.57, 0.34, GREY),
  ]);
  const RISER = box(TRAY_W * 3, 0.62, 0.42, STONE);
  const TABS = [SOFT, ROYAL, DEEP].map((c) => box(0.2, 0.045, 0.12, c));

  // ---- The resume, its words and the ranking ----
  const [RESUME_W, RESUME_H] = [2.35, 3];
  const FINDS = [
    [0.2, 1.72, "Python", 0.62], [0.95, 1.72, "Statistics", 0.88],
    [0.2, 1.08, "BSc Biology", 1.02],
    [0.2, 0.44, "Data Analyst", 1.08],
  ];
  const resumeSheet = () => kept((p) => {
    const marks = [{ p: circle(0.42, 2.6, 0.2, 24), fill: css(GREY), closed: true }, { p: circle(0.42, 2.64, 0.075, 16), fill: LINE, closed: true }, { p: circle(0.42, 2.49, 0.12, 20).filter(([, v]) => v >= 2.48), fill: LINE, closed: true },
      text("Sample Applicant", 0.72, 2.62, 0.125, "#2f2d3a", "left", 700), ...lines(0.76, 2.5, [1.1, 0.7], 0.09), stroke([[0.2, 2.26], [2.15, 2.26]], RULE, 1)];
    [["Skills", 2.02], ["Education", 1.38], ["Experience", 0.74]].forEach(([name, v]) => marks.push(text(name, 0.2, v, 0.12, INK, "left", 700)));
    FINDS.forEach(([u, v, word, w], i) => {
      const lit = seg(p, 0.1 + i * 0.2, 0.28 + i * 0.2);
      if (lit) marks.push({ ...rect(u - 0.05, v - 0.075, (w + 0.1) * lit, 0.25, i === 1 || i === 3 ? css(SOFT) : "#c3b9ec") });
      marks.push(text(word, u, v, 0.135, "#2f2d3a", "left", 500));
    });
    marks.push(...lines(0.2, 1.52, [1.5], 0.1), ...lines(1.35, 1.12, [0.75], 0.1), ...lines(0.2, 0.92, [1.3], 0.1), ...lines(1.42, 0.48, [0.7], 0.1), ...lines(0.2, 0.26, [1.8, 1.3], 0.1));
    return panel(RESUME_W, RESUME_H, marks);
  });
  const tile = (word, h, color, ink) => { const w = 0.2 + word.length * 0.105; return { w, m: box(w, 0.16, h, color, { front: [text(word, w / 2, h / 2 - 0.055, 0.15, ink, "center", 600)] }, { bright: true }) }; };
  const TOKENS = ["python", "statistics", "biology", "analyst"].map((word) => tile(word, 0.4, PAPER, "#2f2d3a"));
  const TOKEN_AT = TOKENS.map((t, i) => TOKENS.slice(0, i).reduce((s, q) => s + q.w + 0.1, 0) + t.w / 2 - (TOKENS.reduce((s, q) => s + q.w, 0) + 0.3) / 2);

  const nerScreen = () => kept((p) => {
    const marks = [rect(0.05, 0.9, 1.5, 0.12, wash), text("spaCy", 0.12, 0.93, 0.075, INK, "left", 700)];
    [[[0.12, 0.3], [0.48, 0.42, "SKILL"], [0.96, 0.4]], [[0.12, 0.5], [0.68, 0.36], [1.1, 0.36, "EDU"]], [[0.12, 0.52, "ROLE"], [0.7, 0.3], [1.06, 0.36]]].forEach((row, r) => row.forEach(([u, w, tag]) => {
      const v = 0.68 - r * 0.24;
      const o = tag ? seg(p, r * 0.28 + 0.1, r * 0.28 + 0.3) : 0;
      if (o) marks.push({ ...rect(u - 0.02, v - 0.055, w, 0.16, "#c3b9ec"), o }, { ...text(tag, u + w - 0.05, v - 0.01, 0.06, deep, "right", 700), o });
      marks.push(stroke([[u, v + 0.022], [u + (tag ? w - 0.24 : w - 0.06), v + 0.022]], tag && o ? INK : LINE, 1.3));
    }));
    return screen(marks);
  });
  const ENTITIES = [["SKILL", "Python", ROYAL], ["EDUCATION", "BSc Biology", [153, 139, 207]], ["ROLE", "Data Analyst", DEEP]].map(([kind, value, color]) =>
    box(1.22, 0.05, 0.86, PAPER, { front: [rect(0, 0.6, 1.22, 0.26, css(color)), text(kind, 0.1, 0.675, 0.11, "#fff", "left", 700), text(value, 0.1, 0.32, 0.12, "#2f2d3a", "left", 600), ...lines(0.1, 0.17, [0.7], 0.1)] }, { bright: true }));

  // Five made-up candidates. The bars show an order, not a measured score.
  const [BOARD_W, BOARD_H] = [2.45, 2.55];
  const MATCH = [0.55, 0.4, 0.95, 0.28, 0.76];
  const ORDER = MATCH.map((q) => MATCH.filter((o) => o > q).length);
  const rankingBoard = () => kept((p) => {
    const marks = [text("Candidates", 0.18, 2.25, 0.15, "#2f2d3a", "left", 700), stroke([[0.18, 2.12], [2.27, 2.12]], RULE, 1)];
    MATCH.forEach((q, i) => {
      const place = lerp(i, ORDER[i], seg(p, 0.45, 0.85));
      const v = 1.72 - place * 0.39;
      const first = ORDER[i] === 0 ? seg(p, 0.8, 1) : 0;
      if (first) marks.push({ ...rect(0.1, v - 0.08, 2.25, 0.36, wash), o: first });
      marks.push({ p: circle(0.33, v + 0.1, 0.12, 20), fill: css(mix(GREY, ROYAL, first)), closed: true }, text("ABCDE"[i], 0.33, v + 0.05, 0.13, first > 0.5 ? "#fff" : INK, "center", 700));
      marks.push(rect(0.6, v + 0.04, 1.6, 0.12, css([238, 237, 243])), rect(0.6, v + 0.04, 1.6 * q * seg(p, 0.05 + i * 0.05, 0.3 + i * 0.05), 0.12, css(mix([176, 170, 204], DEEP, first))));
    });
    return panel(BOARD_W, BOARD_H, marks);
  });

  // ---- The sentence, the network and its memory ----
  const WORDS = ["The", "keys", "to", "the", "old", "lab", "cabinet", "are"];
  const EARLY = 1; // the word that decides the last one
  const LATE = WORDS.length - 1;
  const STEP = 1.02;
  const wordAt = (i) => (i - (WORDS.length - 1) / 2) * STEP;
  const WORD_TILES = [0, 1].map((k) => WORDS.map((word, i) => {
    const kept = k && (i === EARLY || i === LATE);
    return box(0.92, 0.16, 0.44, kept ? DEEP : PAPER, { front: [text(word, 0.46, 0.16, 0.165, kept ? "#fff" : "#2f2d3a", "center", 600)] }, { bright: true });
  }));
  // A recurrent cell, with a small net drawn on its front and a loop on its top.
  const NET = [[0.12, 0.16], [0.12, 0.34], [0.34, 0.1], [0.34, 0.25], [0.34, 0.4], [0.56, 0.25]];
  function cell(color) {
    const dark = color[0] < 150;
    const ink = dark ? "#fff" : INK;
    const wires = [[0, 2], [0, 3], [0, 4], [1, 2], [1, 3], [1, 4], [2, 5], [3, 5], [4, 5]].map(([a, b]) => stroke([NET[a], NET[b]], dark ? "rgba(255,255,255,.55)" : FAINT, 0.7));
    const loop = circle(0.34, 0.34, 0.17, 24).slice(0, 20);
    return box(0.68, 0.68, 0.5, color, {
      front: wires.concat(NET.map(([u, v]) => ({ p: circle(u, v, 0.045, 12), fill: dark ? "#fff" : royal, stroke: ink, width: 0.5, closed: true }))),
      top: [stroke(loop, ink, 1.1), { p: [[loop[19][0] - 0.07, loop[19][1] - 0.02], [loop[19][0] + 0.06, loop[19][1] - 0.04], [loop[19][0] + 0.01, loop[19][1] + 0.09]], fill: ink, closed: true }],
    });
  }
  const CELL_STEPS = times(13, (i) => cell(mix(STONE, ROYAL, i / 12)));
  const [MEMORY_W, MEMORY_H] = [4.6, 1.75];
  const memoryBank = () => kept((p) => {
    // p counts words read. The early word stays, the others leave light traces.
    const marks = [text("Memory", 0.18, 1.45, 0.15, "#2f2d3a", "left", 700)];
    times(24, (i) => {
      const [c, r] = [i % 8, Math.floor(i / 8)];
      const [u, v] = [0.18 + c * 0.535, 0.98 - r * 0.38];
      const mine = i === 9;
      const o = mine ? seg(p, EARLY + 0.5, EARLY + 1) : 0;
      const trace = !mine && r === (c * 5) % 3 ? 0.5 * seg(p, c + 0.5, c + 1) : 0;
      marks.push(rect(u, v, 0.49, 0.32, css(mix([247, 246, 250], SOFT, trace)), "#d6d3e2", 0.8));
      if (o) marks.push({ ...rect(u, v, 0.49, 0.32, deep), o }, { ...text("keys", u + 0.245, v + 0.105, 0.14, "#fff", "center", 700), o });
    });
    return panel(MEMORY_W, MEMORY_H, marks);
  });

  // ---- Research papers, and the shared shelf of the bench ----
  const paper = (color, figure) => box(1.12, 0.09, 1.5, PAPER, {
    front: [rect(0, 1.36, 1.12, 0.14, color), stroke([[0.12, 1.22], [1, 1.22]], INK, 1.7), stroke([[0.24, 1.12], [0.88, 1.12]], INK, 1.7), stroke([[0.34, 1.02], [0.78, 1.02]], LINE, 0.8),
      ...lines(0.1, 0.9, times(9, (i) => (i === 8 ? 0.26 : 0.42)), 0.09, "#b4b2be"), ...lines(0.6, 0.4, times(4, () => 0.42), 0.09, "#b4b2be"), rect(0.6, 0.5, 0.42, 0.42, wash, FAINT, 0.6), ...figure],
    side: times(3, (i) => stroke([[0.025 + i * 0.02, 0.02], [0.025 + i * 0.02, 1.48]], FAINT, 0.5)),
  }, { bright: true });
  const PAPERS = [
    paper(deep, times(9, (i) => rect(0.64 + (i % 3) * 0.12, 0.54 + Math.floor(i / 3) * 0.12, 0.1, 0.1, [1, 3, 5, 7].includes(i) ? royal : css(SOFT)))),
    paper(royal, times(4, (i) => rect(0.65, 0.82 - i * 0.085, 0.32 - i * 0.07, 0.05, i ? css(SOFT) : deep))),
    paper("#aba0dc", [[0.7, 0.62], [0.81, 0.62], [0.92, 0.62]].map(([u, v]) => ({ p: circle(u, v, 0.035, 12), fill: royal, closed: true })).concat(stroke(times(13, (i) => [0.7 + (i / 12) * 0.22, 0.67 + 0.14 * Math.sin((i / 12) * Math.PI)]), deep, 1.1))),
  ];
  const STAND = box(0.7, 0.36, 0.06, GRAPHITE);
  const STATISTICS = panel(2.3, 1.55, [
    stroke([[0.25, 1.3], [0.25, 0.25], [2.1, 0.25]], LINE, 1),
    ...[[0.55, 0.5, 0.75, 0.9], [1.05, 0.62, 0.84, 1.05], [1.55, 0.78, 0.98, 1.18]].flatMap(([u, low, middle, high], i) => [
      stroke([[u, low - 0.15], [u, high + 0.12]], INK, 1), rect(u - 0.13, low, 0.26, high - low, i === 2 ? royal : css(SOFT), INK, 0.8), stroke([[u - 0.13, middle], [u + 0.13, middle]], i === 2 ? "#fff" : INK, 1.4),
    ]),
    stroke([[1.95, 0.7], [1.95, 1.15]], deep, 1.1), stroke([[1.9, 0.7], [2, 0.7]], deep, 1.1), stroke([[1.9, 1.15], [2, 1.15]], deep, 1.1), { p: circle(1.95, 0.93, 0.045, 12), fill: deep, closed: true },
  ]);
  const MODELS = (() => {
    const r = random(7);
    const spots = [[0.5, 1.05, SOFT], [1.35, 1.1, [170, 160, 214]], [0.85, 0.42, SLATE]].flatMap(([u, v, color]) => times(7, () => ({ p: circle(u + (r() - 0.5) * 0.5, v + (r() - 0.5) * 0.42, 0.05, 12), fill: css(color), stroke: INK, width: 0.4, closed: true })));
    return box(2.2, 1.45, 0.06, STONE, { top: [stroke([[0.95, 1.42], [0.9, 0.85], [0.1, 0.55]], LINE, 1), stroke([[0.9, 0.85], [1.55, 0.5], [2.1, 0.62]], LINE, 1), ...spots, { p: circle(1.85, 0.3, 0.06, 14), fill: deep, closed: true }, ring(1.85, 0.3, 0.14, deep, 1.1)] });
  })();
  const DRUM = [column(0.24, 0.24, 0.2, GREY, 20), column(0.24, 0.24, 0.2, SOFT, 20)];
  const PIPE = box(0.09, 0.5, 0.09, SLATE);
  const SHEET = box(0.52, 0.4, 0.05, WASH, { top: [...times(3, (i) => stroke([[0, 0.1 * (i + 1)], [0.52, 0.1 * (i + 1)]], royal, 0.6)), ...times(2, (i) => stroke([[0.17 * (i + 1), 0], [0.17 * (i + 1), 0.4]], royal, 0.6))] });
  const BINDERS = times(5, (i) => box(0.34, 0.72, 0.92 - (i % 2) * 0.1, [WASH, SOFT, STONE, [186, 176, 226], WASH][i], { front: [rect(0.07, 0.5, 0.2, 0.22, "#fff", LINE, 0.6), { p: circle(0.17, 0.2, 0.055, 14), fill: "#fff", stroke: LINE, width: 0.7, closed: true }] }));

  // ---- The bench. On a wide stage it is one long table. On a tall stage it
  // turns a corner, so every experiment stays large. ----
  const DEEP_Y = 3.1;
  function arrange(width, height) {
    const row = width > height * 1.1;
    const L = { row, yaw: row ? 0.46 : Math.PI / 4, spots: row ? [[0, 0], [9, 0], [17.7, 0], [23.7, 0]] : [[0, 0], [9, 0], [9, 6.2], [3.05, 6.2]] };
    const [a, b, c, d] = L.spots;
    const y = DEEP_Y;
    L.top = row ? [[-4.75, y], [25.3, y], [25.3, -y], [-4.75, -y]] : [[-4.75, y], [1.45, y], [1.45, 6.2 + y], [13.4, 6.2 + y], [13.4, -y], [-4.75, -y]];
    L.legs = row ? [[-4.4, 2.7], [10.2, 2.7], [24.95, 2.7], [-4.4, -2.7], [24.95, -2.7]] : [[-4.4, 2.7], [1.8, 8.9], [13, 8.9], [13, -2.7], [-4.4, -2.7]];
    const floor = -1.35;
    const high = [2.8, 3, 2.9];
    const half = [4.6, 4.3, 4.3];
    L.areas = [a, b, c].map(([x, q], i) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([s, t]) => [x + s * half[i], q + t * y, -0.3]).concat([[-1, -1], [1, -1]].map(([s]) => [x + s * half[i], q - 2.3, high[i]])));
    L.corners = L.top.map(([x, q]) => [x, q, floor]).concat(L.top.map(([x, q]) => [x, q, 0]), [[a[0] - 4.2, a[1] - 2.3, 2], [a[0] + 4.4, a[1] - 2.3, 2.8], [b[0] - 4, -2.3, 3.05], [b[0] + 4.3, -2.3, 2.6]]);
    L.pivot = row ? [10.3, 0, 0.4] : [5.4, 3, 0.4];
    L.middles = [a, b, c].map(([x, q]) => [x, q, 0.7]);
    L.reach = [a, b, c].map(([x, q]) => [[-1, -1], [-1, 1], [1, 1], [1, -1]].map(([s, t]) => [x + s * 3.6, q + t * 2.4, 0]));

    const front = ([x, q], w) => [[x - w, q + y, -0.3], [x + w, q + y, -0.3], [x + w, q - y, -0.3]];
    const tops = (list) => list.map(([x, q, z]) => [x, q, z]);
    L.edges = {
      a: front(a, 4.75), b: front(b, 4.4), c: front(c, 4.4),
      aTop: tops([[a[0] - 4.3, a[1] - 2.4, 1.95], [a[0] - 1.6, a[1] - 2.4, 1.95], [a[0], a[1] - 2.3, MATRIX_H], [a[0] + 4.5, a[1] - 2.3, MATRIX_H]]),
      bTop: tops([[b[0] - 4.2, b[1] - 2.3, 3.05], [b[0] - 1.7, b[1] - 2.3, 3.05], [b[0] - 1.6, b[1] - 2.3, 1.5], [b[0] + 1.7, b[1] - 2.3, 1.5], [b[0] + 1.75, b[1] - 2.3, BOARD_H], [b[0] + 4.3, b[1] - 2.3, BOARD_H]]),
      cTop: tops([[c[0] - 4.2, c[1] - 2.2, 1.6], [c[0] + 4.2, c[1] - 2.2, 1.8]]),
      floor: L.top.slice(0, row ? 3 : 5).filter((_, i) => row || i !== 1).map(([x, q]) => [x, q, floor]),
      back: [[-4.75, -y, 0], [13.4, -y, 0]],
    };
    // Each label rests beside its object. The next two values say which part of
    // the label is there, then two add a gap. Last come the side it moves to and
    // the edges it has to clear.
    L.near = {
      sandbox: [a[0] - 4, a[1] - 2.2, 2, 0, 1, 0, -12, -1, "aTop"],
      boruta: [a[0] + 3.6, a[1] - 2.3, MATRIX_H, 0.75, 1, 0, -12, -1, "aTop"],
      classes: [a[0] + 4.4, a[1] + 2.5, 0, 0.75, 0, 0, 12, 1, "a"],
      behaviour: [a[0] - 2.4, a[1] + 2.6, 0, 0.7, 0, 0, 12, 1, "a"],
      spacy: [b[0] + 0.2, b[1] - 1.6, 1.2, 0.2, 1, 0, -12, -1, "bTop"],
      ranking: [b[0] + 3.6, b[1] - 2.3, BOARD_H, 0.7, 1, 0, -12, -1, "bTop"],
      tokens: [b[0] - 2.9, b[1] + 1.9, 0, 0.6, 0, 0, 12, 1, "b"],
      entities: [b[0] + 3, b[1] + 1.8, 0, 0.5, 0, 0, 12, 1, "b"],
      sequence: [c[0] - 3.4, c[1] + 2.4, 0, 0.3, 0, 0, 12, 1, "c"],
      network: [c[0] + 4.3, c[1] + 1, 0, 0.15, 0, 0, 12, 1, "c"],
      memory: [c[0] - 0.6, c[1] - 2.2, 1.8, 0.4, 1, 0, -14, -1, "cTop"],
      distance: [c[0] + 3.4, c[1] - 1, 1.8, 0.4, 1, 0, -14, -1, "cTop"],
    };
    L.whole = row
      ? {
        "malware-paper": [a[0] - 0.8, -2.4, 1.6, 0.5, 1, 0, -14, -1, "aTop"],
        "resume-paper": [b[0] + 1.1, -2.4, 1.6, 0.5, 1, 0, -14, -1, "aTop", "bTop"],
        "memory-paper": [c[0] + 3, -2.4, 1.9, 0.7, 1, 0, -14, -1, "bTop", "cTop"],
        projects: [15.6, y, floor, 1, 0, 0, 8, 1, "floor"],
      }
      : {
        "malware-paper": [a[0] - 1.4, a[1] - 2.4, MATRIX_H, 0.2, 1, 0, -14, -1, "aTop"],
        "resume-paper": [b[0] + 1.4, b[1] - 2.4, BOARD_H, 0.6, 1, 0, -14, -1, "aTop", "bTop"],
        "memory-paper": [13.4, 6, floor, 0, 0, 0, 14, 1, "floor"],
        projects: [1.45, d[1] + y, floor, 0, 0, 0, 8, 1, "floor"],
      };
    L.names = {
      sandbox: [a[0] - 2.9, a[1] - 1.2, 1, 1.4], behaviour: [a[0] - 2.05, a[1] + 1.35, 0.1, 1.2], boruta: [a[0] + 2.2, a[1] - 2.3, 1.7, 1.9], classes: [a[0] + 2.2, a[1] + 1.6, 0.6, 1.8],
      tokens: [b[0] - 2.2, b[1] + 1.7, 0.3, 1.6], spacy: [b[0] + 0.1, b[1] - 1.2, 0.7, 1], entities: [b[0] + 2.2, b[1] + 1.5, 0.5, 1.6], ranking: [b[0] + 3, b[1] - 2.3, 1.5, 1.4],
      sequence: [c[0], c[1] + 2, 0.3, 2], network: [c[0], c[1] + 0.35, 0.4, 2], memory: [c[0] + 0.4, c[1] - 2.2, 1, 1.8], distance: [c[0] + 1, c[1] + 0.8, 1.9, 1.4],
      "malware-paper": [a[0] - 0.8, a[1] - 2.4, 0.9, 3], "resume-paper": [b[0] + 1.1, b[1] - 2.4, 0.9, 3], "memory-paper": [c[0] + 3.55, c[1] - 2.2, 0.9, 3],
      projects: [d[0], d[1] + 2.3, 0.6, 3.5],
    };
    // Where a line can meet each object.
    const on = ([x, q], list) => list.map(([s, t, z]) => [x + s, q + t, z]);
    const board = (x, q, w, h) => [-0.45, -0.2, 0.05, 0.3, 0.45].flatMap((f) => [[x + f * w, q + 0.05, h - 0.03], [x + f * w, q + 0.05, 0.2]]);
    L.anchors = {
      sandbox: on(a, [[-4.15, -0.2, 1.9], [-1.65, -2.4, 1.9], [-4.15, -2.4, 1.9], [-2.9, -0.2, 1.9], [-2.9, -2.4, 1.9], [-4.1, -0.2, 0.5]]),
      behaviour: on(a, [[-2.8, 2.45, 0.04], [-2.05, 2.5, 0.04], [-1.3, 2.45, 0.04], [-1.25, 1.6, 0.04]]),
      boruta: on(a, board(2.2, -2.3, MATRIX_W, MATRIX_H)),
      classes: on(a, [[0.1, 2.01, 0.2], [2.2, 2.01, 0.2], [4.3, 2.01, 0.2], [4.38, 1.7, 0.2], [4.38, 1.1, 0.6]]),
      tokens: on(b, [[-3.8, 1.75, 0.3], [-2.2, 1.75, 0.3], [-0.6, 1.75, 0.3], [-3, 1.75, 0.3]]),
      spacy: on(b, [[0.1, -1.1, 1.12], [-0.6, -1.1, 1.12], [0.85, -1.1, 1.12], [0.1, -0.2, 0.05]]),
      entities: on(b, [[0.9, 1.6, 0.4], [2.2, 1.6, 0.4], [3.5, 1.6, 0.4], [4, 1.55, 0.8]]),
      ranking: on(b, board(3, -2.3, BOARD_W, BOARD_H)),
      sequence: on(c, times(8, (i) => [wordAt(i), 2.1, 0.1])),
      network: on(c, times(8, (i) => [wordAt(i) + 0.3, 0.7, 0.3])),
      memory: on(c, board(0.4, -2.2, MEMORY_W, MEMORY_H)),
      distance: on(c, times(5, (i) => arc(0.3 + i * 0.12))),
      "malware-paper": on(a, board(-0.8, -2.4, 1.3, 1.85)), "resume-paper": on(b, board(1.05, -2.4, 1.3, 1.85)), "memory-paper": on(c, board(3.55, -2.2, 1.3, 1.85)),
      projects: on(d, [[-0.9, 2.65, 0.5], [0, 2.65, 0.5], [0.9, 2.65, 0.5], [1, 2.3, 0.8], [-1, 2.3, 0.8]]),
    };
    return L;
  }
  // The link through the air from the early word to the late one.
  function arc(p) {
    const [from, to] = [wordAt(EARLY), wordAt(LATE)];
    return [lerp(from, to, p), 2.02, 0.48 + 1.45 * Math.sin(Math.PI * p)];
  }

  // Everything on the bench at one moment.
  function scene(L, t, parts) {
    const nodes = [];
    let origin = [0, 0];
    let of = null;
    let glow = 1;
    const add = (n) => nodes.push(Object.assign(n, { of, x: (n.x || 0) + origin[0], y: (n.y || 0) + origin[1], z: n.z || 0, o: (n.o === undefined ? 1 : n.o) * glow }));
    // The experiment in view is drawn in full, the others wait in the background.
    const [second, third, back] = [STARTS[1], STARTS[2], WHOLE].map((from) => seg(t, from, from + 2.4));
    const focus = [1 - second, second * (1 - third), third].map((p) => lerp(0.14, 1, Math.max(p, back)));
    const [a, b, c, d] = L.spots;
    const two = t - STARTS[1];
    const three = t - STARTS[2];
    const end = t - WHOLE;

    // ---- The bench itself, with the thin lines between steps on its top ----
    const marks = [];
    const join = ([x, y], points, p) => { if (p > 0) marks.push({ ...stroke(part(points.map(([u, v]) => [u + x, v + y]), p), royal, 1.8), o: focus[[a, b, c].findIndex((q) => q[0] === x && q[1] === y)] }); };
    join(a, [[-3.9, 0.9], [-3.9, -0.1]], seg(t, 0.9, 1.5));
    join(a, [[-2.05, -0.2], [-2.05, 0.2]], seg(t, 2.2, 2.7));
    join(a, [[-1.2, 0.35], [1, 0.35], [1, -2.2]], seg(t, 4.2, 5));
    join(a, [[3.2, -2.2], [3.2, 0.7]], seg(t, 9, 9.7));
    join(b, [[-2.9, -2.1], [-2.9, 1.5]], seg(two, 2.2, 3));
    join(b, [[-0.4, 1.5], [0.1, 1.5], [0.1, -0.2]], seg(two, 4, 4.7));
    join(b, [[0.95, -0.6], [2.2, -0.6], [2.2, 1.2]], seg(two, 5.6, 6.3));
    join(b, [[3.5, 1.2], [3.5, -2.2]], seg(two, 7.6, 8.2));
    WORDS.forEach((_, i) => join(c, [[wordAt(i), 1.9], [wordAt(i), 0.7]], seg(three, 1.7 + i * 0.75, 2 + i * 0.75)));
    const top = L.top.map(([x, y]) => [x, y, 0]);
    const n = top.length;
    add({
      m: {
        v: top.map(([x, y]) => [x, y, -0.3]).concat(top),
        faces: times(n, (i) => ({ i: [i, (i + 1) % n, n + ((i + 1) % n), n + i] })).concat({ i: times(n, (i) => n + i), o: [0, 0, 0], u: [1, 0, 0], w: [0, 1, 0], marks }),
        color: [250, 250, 252], edge: "#a5a3b1",
      }, plate: true,
    });
    L.legs.forEach(([x, y]) => add({ m: box(0.22, 0.22, 1.05, SLATE), x, y, z: -1.35 }));

    // ---- One, malware ----
    origin = a;
    glow = focus[0];
    of = "sandbox";
    const cage = seg(t, 0.2, 1.1);
    const [sx, sy] = [-2.9, -1.3];
    if (cage) {
      add({ m: box(2.6, 2.3, 0.08, GREY), x: sx, y: sy, s: cage, shadow: true });
      add({ m: LAPTOP, x: sx, y: sy + 0.35, z: 0.08, tall: cage });
      add({ m: parts.sandbox(clamp((t - 1.8) / 3.4, 0, 1)), x: sx, y: sy - 0.2, z: 0.09, tall: cage });
      [[-1.28, 0, 0.04, 2.3], [1.28, 0, 0.04, 2.3], [0, -1.13, 2.52, 0.04], [0, 1.13, 2.52, 0.04]].forEach(([x, y, w, q]) => add({ m: glass(w, q, 1.85), x: sx + x, y: sy + y, z: 0.08, tall: cage, plate: true }));
    }
    of = null;
    const inbox = seg(t, 0, 0.4);
    if (inbox) add({ m: box(0.8, 1.6, 0.06, GREY), x: -3.95, y: 1.65, s: inbox, shadow: true });
    TYPES.forEach((_, i) => {
      const go = seg(t, 1.1 + i * 0.42, 2.1 + i * 0.42);
      const wait = seg(t, 0.1 + i * 0.08, 0.5 + i * 0.08);
      if (!wait || go === 1) return;
      add({ m: FILES[i], x: lerp(-3.95, sx, go), y: lerp(1.05 + i * 0.24, sy + 0.5, go), z: 0.06 + 2.1 * Math.sin(Math.PI * Math.min(0.62, go * 0.62) ) * (go > 0 ? 1 : 0), s: lerp(1, 0.4, go) * wait, o: Math.min(1, (1 - go) * 4), shadow: !go });
    });
    of = "behaviour";
    const sheet = seg(t, 2.6, 3.2);
    if (sheet) add({ m: parts.report(clamp((t - 2.9) / 2.2, 0, 1)), x: -2.05, y: 1.35, s: sheet, shadow: true });
    of = "boruta";
    const stand = seg(t, 3.8, 4.7);
    if (stand) {
      add({ m: parts.matrix(clamp((t - 4.8) / 4.2, 0, 1)), x: 2.2, y: -2.3, tall: stand, shadow: true });
      [-1.8, 1.8].forEach((x) => add({ m: FOOT, x: 2.2 + x, y: -2.09, tall: stand }));
    }
    of = "classes";
    const rack = seg(t, 8.6, 9.3);
    if (rack) {
      add({ m: RISER, x: 2.2, y: 1.06, tall: rack, shadow: true });
      let order = 0;
      CATEGORIES.forEach(([, count], i) => {
        const [column, back] = [i % 3, i < 3];
        const [x, y, z] = [2.2 + (column - 1) * TRAY_W, back ? 1.06 : 1.7, back ? 0.42 : 0];
        add({ m: TRAYS[i][0], x, y, z: z * rack, tall: rack, shadow: !back });
        add({ m: TRAYS[i][1], x, y: y + 0.285, z: (z + 0.06) * rack, tall: rack });
        [-1, 1].forEach((q) => (q < 0 || column === 2) && add({ m: TRAYS[i][2], x: x + q * (TRAY_W / 2 - 0.025), y: y - 0.03, z: (z + 0.06) * rack, tall: rack }));
        times(count, (k) => {
          const at = 9.7 + order++ * 0.2;
          const go = seg(t, at, at + 0.8);
          if (!go) return;
          const place = { x: lerp(3.2, x + (k - (count - 1) / 2) * 0.66, go), y: lerp(-1.6, y - 0.05, go), s: 0.8 };
          const up = lerp(0.6, z + 0.06, go) + 0.7 * Math.sin(Math.PI * go);
          add({ m: FILES[(i * 2 + k) % 6], ...place, z: up, o: Math.min(1, go * 5) });
          add({ m: TABS[(i + k) % 3], ...place, x: place.x + 0.1 - k * 0.2, z: up + 0.64, o: Math.min(1, go * 5) });
        });
      });
    }

    // ---- Two, the resume ----
    origin = b;
    glow = focus[1];
    of = "resume";
    const page = seg(two, 0.2, 1.1);
    if (page) {
      add({ m: parts.resume(clamp((two - 4.6) / 1.8, 0, 1)), x: -2.95, y: -2.3, tall: page, shadow: true });
      [-0.9, 0.9].forEach((x) => add({ m: FOOT, x: -2.95 + x, y: -2.09, tall: page }));
    }
    of = "tokens";
    const rail = seg(two, 1.4, 2);
    if (rail) add({ m: box(4.1, 0.42, 0.1, GREY), x: -2.2, y: 1.7, s: rail, shadow: true });
    TOKENS.forEach(({ m }, i) => {
      const go = seg(two, 1.9 + i * 0.4, 2.9 + i * 0.4);
      if (go) add({ m, x: lerp(-2.95, -2.2 + TOKEN_AT[i], go), y: lerp(-2, 1.7, go), z: lerp(1.6 - i * 0.3, 0.1, go) + 0.5 * Math.sin(Math.PI * go), o: Math.min(1, go * 5) });
    });
    of = "spacy";
    const reader = seg(two, 3.4, 4.1);
    if (reader) {
      add({ m: LAPTOP, x: 0.1, y: -0.65, tall: reader, s: reader, shadow: true });
      add({ m: parts.ner(clamp((two - 4.6) / 1.8, 0, 1)), x: 0.1, y: -1.17, z: 0.02, tall: reader });
    }
    of = "entities";
    const holder = seg(two, 5.6, 6.1);
    if (holder) add({ m: box(4, 0.4, 0.1, GREY), x: 2.2, y: 1.55, s: holder, shadow: true });
    ENTITIES.forEach((m, i) => {
      const go = seg(two, 6 + i * 0.35, 6.9 + i * 0.35);
      if (go) add({ m, x: lerp(0.1, 2.2 + (i - 1) * 1.3, go), y: lerp(-0.9, 1.55, go), z: lerp(0.5, 0.1, go) + 0.7 * Math.sin(Math.PI * go), s: lerp(0.4, 1, go), o: Math.min(1, go * 5) });
    });
    of = "ranking";
    const board = seg(two, 7.3, 8);
    if (board) {
      add({ m: parts.ranking(clamp((two - 8) / 2.4, 0, 1)), x: 3, y: -2.3, tall: board, shadow: true });
      [-0.95, 0.95].forEach((x) => add({ m: FOOT, x: 3 + x, y: -2.09, tall: board }));
    }

    // ---- Three, the network with a memory ----
    origin = c;
    glow = 1;
    const read = clamp((three - 1.7) / 0.75, 0, WORDS.length); // words read so far
    const linked = seg(three, 7.9, 9);
    of = "network";
    WORDS.forEach((_, i) => {
      const up = seg(three, 0.7 + i * 0.05, 1.3 + i * 0.05);
      if (!up) return;
      // Each cell lights up as its word arrives, then fades with the steps after it.
      const lit = seg(read, i + 0.3, i + 0.8) * Math.pow(0.6, Math.max(0, read - i - 1));
      const late = i === LATE ? 1 : lit;
      add({ m: CELL_STEPS[Math.round(12 * Math.min(lit, late))], x: wordAt(i), y: 0.35, tall: up, s: up, shadow: true });
      if (i < LATE) add({ m: box(STEP - 0.68, 0.09, 0.09, read > i + 0.8 ? ROYAL : SLATE), x: wordAt(i) + STEP / 2, y: 0.35, z: 0.2, tall: up });
    });
    of = "memory";
    const bank = seg(three, 0.9, 1.7);
    if (bank) {
      add({ m: parts.memory(read), x: 0.4, y: -2.2, tall: bank, shadow: true });
      [-2, 2].forEach((x) => add({ m: FOOT, x: 0.4 + x, y: -1.99, tall: bank }));
    }
    of = "sequence";
    WORDS.forEach((_, i) => {
      const up = seg(three, 0.3 + i * 0.09, 0.9 + i * 0.09);
      if (up) add({ m: WORD_TILES[(i === EARLY && read > i + 0.5) || linked > 0.9 ? 1 : 0][i], x: wordAt(i), y: 2, z: 0.6 * (1 - up), o: up, shadow: true });
    });
    // Written into memory early, read back at the last word.
    const lift = (points, p, color, width, dash) => { if (p > 0) nodes.push({ wire: part3(points, p).map(([x, y, z]) => [x + c[0], y + c[1], z]), stroke: color, width, dash }); };
    const slot = [0.4 - MEMORY_W / 2 + 0.96, -2.14];
    const over = (from, to, height) => times(21, (i) => { const p = i / 20; return from.map((v, k) => lerp(v, to[k], p) + (k === 2 ? height * Math.sin(Math.PI * p) : 0)); });
    lift(over([wordAt(EARLY), 0.35, 0.52], [...slot, 0.93], 0.5), seg(three, 2.9, 3.6), deep, 1.8);
    lift(over([slot[0] + 0.25, slot[1], 0.76], [wordAt(LATE), 0.35, 0.52], 1), seg(three, 6.9, 7.9), deep, 1.8);
    lift(times(25, (i) => arc(i / 24)), linked, royal, 1.8, [5, 4]);

    // ---- Together. A paper beside each experiment, and the shared shelf. ----
    [["malware-paper", a, -0.8, -2.4], ["resume-paper", b, 1.05, -2.4], ["memory-paper", c, 3.55, -2.2]].forEach(([name, at, x, y], i) => {
      const up = seg(end, 0.7 + i * 0.25, 1.5 + i * 0.25);
      if (!up) return;
      origin = at;
      of = name;
      add({ m: STAND, x, y, s: up, shadow: true });
      add({ m: PAPERS[i], x, y, z: 0.06 + 0.5 * (1 - up), s: 1.2, o: up });
    });
    origin = d;
    const rise = (i) => seg(end, 0.3 + i * 0.2, 1.1 + i * 0.2);
    of = "projects";
    if (rise(0)) add({ m: STATISTICS, x: 0, y: -2.35, tall: rise(0), shadow: true });
    if (rise(1)) add({ m: MODELS, x: 0, y: -0.75, s: rise(1), shadow: true });
    if (rise(2)) [-0.8, 0, 0.8].forEach((x) => {
      times(3, (k) => add({ m: DRUM[k === 1 ? 1 : 0], x, y: 0.5, z: 0.2 * k * rise(2), tall: rise(2), s: rise(2), shadow: !k }));
      add({ m: PIPE, x, y: 1, tall: rise(2) });
      add({ m: SHEET, x, y: 1.46, s: rise(2) });
    });
    if (rise(3)) BINDERS.forEach((m, i) => add({ m, x: (i - 2) * 0.4, y: 2.3, tall: rise(3), shadow: true }));
    return nodes;
  }
  // The first part of a line through the air.
  function part3(points, p) {
    const at = clamp(p, 0, 1) * (points.length - 1);
    const whole = Math.floor(at);
    const out = points.slice(0, whole + 1);
    if (at > whole) out.push(points[whole].map((v, i) => lerp(v, points[whole + 1][i], at - whole)));
    return out;
  }

  window.careerFilm.play({
    STARTS, DURATIONS, TOTAL, WHOLE, arrange, scene,
    parts: () => ({ sandbox: sandboxScreen(), report: reportSheet(), matrix: matrixPanel(), resume: resumeSheet(), ner: nerScreen(), ranking: rankingBoard(), memory: memoryBank() }),
    // The labels of each experiment, then the ones for the whole bench.
    GROUPED: [["sandbox", "behaviour", "boruta", "classes"], ["tokens", "spacy", "entities", "ranking"], ["sequence", "network", "memory", "distance"]],
    CLOSING: ["malware-paper", "resume-paper", "memory-paper", "projects"],
    // When each one appears, most important first.
    LABELS: [
      ["malware-paper", WHOLE + 1.4], ["resume-paper", WHOLE + 1.6], ["projects", WHOLE + 2.2], ["memory-paper", WHOLE + 1.8],
      ["sandbox", 0.9], ["behaviour", 3.4], ["boruta", 7.6], ["classes", 9.6],
      ["tokens", STARTS[1] + 2.4], ["spacy", STARTS[1] + 4], ["entities", STARTS[1] + 6.4], ["ranking", STARTS[1] + 8.2],
      ["sequence", STARTS[2] + 0.9], ["network", STARTS[2] + 1.6], ["memory", STARTS[2] + 3], ["distance", STARTS[2] + 8.2],
    ],
  });
})();
