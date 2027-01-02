(function () {
  // One research lab with four desks. At each one an idea becomes a small working
  // model and is then tested, and the code on the screen lights up as the same
  // thing happens on the desk. Values and code are examples.
  const { clamp, lerp, seg, times, mix, random, part, rect, stroke, text, circle, ring, box, column, kept } = window.careerFilm.tools;

  const STARTS = [0, 12.4, 23.8, 35.2];
  const DURATIONS = [12.4, 11.4, 11.4, 16.8];
  const TOTAL = 52;
  const WHOLE = 46.8; // the camera starts back to the whole lab
  const STILLS = [11.9, 23.2, 34.7, 46.7]; // where each step is finished

  // The blues are taken from the page's cover, Steel Ocean Blue. The bright one
  // marks what matters at the moment.
  const PAPER = [255, 255, 255];
  const IVORY = [249, 251, 253];
  const STONE = [236, 241, 245];
  const GREY = [214, 223, 230];
  const SLATE = [158, 176, 188];
  const DEEP = [0, 48, 68];
  const NAVY = [28, 78, 108];
  const STEEL = [70, 130, 176];
  const SKY = [80, 174, 224];
  const MIST = [176, 210, 234];
  const PALE = [224, 238, 248];
  const INK = "#173441";
  const LINE = "#8fa3af";
  const FAINT = "#c3d0d9";
  const QUIET = "#587080";
  const css = (c) => "rgb(" + c.map(Math.round).join() + ")";
  const [deep, navy, steel, sky, mist, pale, grey] = [DEEP, NAVY, STEEL, SKY, MIST, PALE, GREY].map(css);
  const lit = { bright: true };

  // ---- Shared pieces ----
  const FOOT = box(0.14, 0.36, 0.08, NAVY);
  const LEG = box(0.16, 0.16, 1.14, GREY);
  const disc = (u, v, r, fill, line, width) => ({ p: circle(u, v, r, 22), fill, stroke: line, width: width || 0.8, closed: true });
  const fade = (marks, o) => (o > 0 ? marks.map((m) => ({ ...m, o: (m.o === undefined ? 1 : m.o) * Math.min(1, o) })) : []);
  // Print that would be too small to read is a soft bar instead.
  const note = (t, u, v, h, fill = INK, align = "left", weight = 500) => ({ ...text(t, u, v, h, fill, align, weight), fine: 8.2 });
  const title = (t, u, v, h, fill = "#fff", align = "left") => ({ ...text(t, u, v, h, fill, align, 700), fine: 7.4 });
  const tip = (u, v, [x, y], color, size = 0.08) => ({ p: [[u, v], [u - x * size * 1.5 + y * size, v - y * size * 1.5 + x * size], [u - x * size * 1.5 - y * size, v - y * size * 1.5 - x * size]], fill: color, closed: true });
  const spot = (n, steps) => Math.round(clamp(n, 0, 1) * steps) / steps;
  const sheet = (w, d, marks) => box(w, d, 0.03, PAPER, { top: marks }, lit);
  const dashed = (p) => p.slice(0, -1).filter((_, i) => i % 3 < 2).map((a, i, all) => [a, all[i + 1]]).filter(([a, b], i) => b && i % 2 === 0);

  // A board that stands at the back of a desk, with a name on its dark top edge.
  const HIGH = 2.45;
  const board = (w, name, marks) => box(w, 0.07, HIGH, PAPER, { front: [rect(0, HIGH - 0.32, w, 0.32, deep), title(name, 0.14, HIGH - 0.215, 0.15), ...marks], side: [rect(0, 0, 0.07, HIGH, grey)] }, lit);

  // ---- The code on the screen. It is written line by line, and the line at work
  // has a bright band. Words of the language are blue. ----
  const CODE_W = 3.9;
  const CHAR = 0.135 * 0.81; // one letter of an even width
  const KEYWORD = /("[^"]*"|\b(?:for|in|def|return|if|not)\b)/;
  function screen(files) {
    const lines = files.flatMap(({ name, rows }, f) => [...(f ? [{ name }] : []), ...rows.map((t) => ({ t }))]);
    const step = Math.min(0.275, (HIGH - 0.44) / lines.length);
    return kept((key) => {
      const active = Math.floor(key / 10) - 1;
      const written = key % 10;
      let n = -1;
      const marks = lines.flatMap(({ t, name }, i) => {
        const v = HIGH - 0.35 - (i + 1) * step;
        if (name) return fade([rect(0, v + 0.01, CODE_W, step - 0.03, navy), title(name, 0.14, v + step / 2 - 0.065, 0.135)], seg(written, n + 1, n + 1.4));
        n += 1;
        const now = active === n;
        const shown = Math.floor(clamp(written - n, 0, 1) * t.length + 0.001);
        let from = 0;
        const words = t.split(KEYWORD).flatMap((piece) => {
          const at = from;
          from += piece.length;
          const seen = piece.slice(0, Math.max(0, shown - at));
          if (!seen.trim()) return [];
          const gap = seen.length - seen.trimStart().length;
          return [{ ...text(seen.trimStart(), 0.24 + (at + gap) * CHAR, v + step / 2 - 0.05, 0.135, KEYWORD.test(piece) ? "#2a6f9e" : INK, "left", now ? 700 : 500), face: "ui-monospace, Menlo, Consolas, monospace", fine: 7.8 }];
        });
        return [...(now ? [rect(0.1, v + 0.015, CODE_W - 0.2, step - 0.03, "#d3eafa"), rect(0.1, v + 0.015, 0.05, step - 0.03, sky)] : []),
          ...words];
      });
      return board(CODE_W, files[0].name, marks);
    });
  }
  const CODE = [
    [{ name: "count_actions.py", rows: ["counts = Counter()", "for call in report:", "    counts[call] += 1"] },
      { name: "find_the_threat.R", rows: ["Boruta(kind ~ ., data = counts)", "train(kind ~ ., data = useful,", '    method = "knn",', "    trControl = tenfold)"] }],
    [{ name: "residual_block.py", rows: ["def block(x):", "    y = relu(conv(x))", "    y = conv(y)", "    return relu(x + y)", "", "for scan, expert in scans:", "    line = network(scan)", "    learn(line, expert)"] }],
    [{ name: "read_with_memory.py", rows: ["for word in sentence:", "    state = rnn(word, state)", "    memory.write(state)", "    found = memory.read(state)", "    guess = output(state, found)"] }],
    [{ name: "pipeline.py", rows: ["rows = extract(source)", "rows = drop_repeats(rows)", "rows = fill_gaps(rows)", "rows = same_format(rows)", "load(rows, models)"] },
      { name: "check.py", rows: ["compare(old, new, runs)"] }],
  ];

  // ---- Every desk takes the same way, from an idea to a test ----
  const WAY = ["Idea", "Prototype", "Test"];
  const WAY_W = [1.5, 2.1, 1.5];
  const way = () => kept((p) => {
    let u = 0;
    return box(5.5, 0.42, 0.04, PAPER, { top: WAY.flatMap((t, i) => {
      const w = WAY_W[i];
      const on = clamp(p - i, 0, 1);
      const from = u;
      u += w + 0.2;
      return [rect(from, 0.03, w, 0.36, pale), ...(on ? [rect(from, 0.03, w * on, 0.36, navy)] : []), { ...title(t, from + w / 2, 0.135, 0.18, on > 0.5 ? "#fff" : QUIET, "center"), fine: 7 }, ...(i < 2 ? [tip(from + w + 0.17, 0.21, [1, 0], steel, 0.09)] : [])];
    }) }, { bright: true, edge: "#ffffff" });
  });

  // ---- People are plain figures. The blue one is the researcher of this page. ----
  const SEAT = box(0.82, 0.78, 0.09, STONE);
  const BACK = box(0.08, 0.82, 0.85, STONE);
  const STEM = column(0.07, 0.07, 0.55, GREY, 10);
  const LEGS = column(0.27, 0.3, 0.64, [84, 96, 104], 18);
  const BODIES = [NAVY, [176, 190, 200]].map((c) => column(0.36, 0.2, 1, c, 18));
  const SKIN = [[222, 205, 186], [214, 188, 162]];
  const CAPS = [[52, 46, 42], [150, 152, 154]].map((color) => {
    const n = 14;
    const rings = [[1, 0], [0.92, 0.45], [0.62, 0.84], [0.01, 1]];
    const v = rings.flatMap(([w, z]) => circle(0, 0, 0.285 * w, n).map(([x, y]) => [x, y, z * 0.24]));
    const faces = times(3, (k) => times(n, (i) => ({ i: [k * n + ((i + 1) % n), k * n + i, (k + 1) * n + i, (k + 1) * n + ((i + 1) % n)] }))).flat();
    return { v, faces: faces.concat({ i: times(n, (i) => 4 * n - 1 - i) }), color, smooth: true };
  });

  // ---- One. A program is watched, its actions are counted and it gets a name ----
  // Six signs, one for each kind of threat. u and v are the middle.
  const SIGNS = [
    // a lock, for files held to ransom
    (u, v, s, c) => [stroke(circle(u, v + s * 0.12, s * 0.27, 20).slice(0, 11), c, 2), rect(u - s * 0.4, v - s * 0.5, s * 0.8, s * 0.62, c), disc(u, v - s * 0.16, s * 0.1, "#fff")],
    // a horse's head
    (u, v, s, c) => [{ p: [[-0.34, -0.5], [0.36, -0.5], [0.3, -0.1], [0.18, 0.28], [0.1, 0.56], [-0.02, 0.38], [-0.2, 0.3], [-0.5, -0.02], [-0.42, -0.18], [-0.26, -0.14], [-0.06, -0.06], [-0.2, -0.3]].map(([a, b]) => [u + a * s, v + b * s]), fill: c, closed: true }, disc(u - s * 0.1, v + s * 0.16, s * 0.05, "#fff")],
    // a hook
    (u, v, s, c) => [stroke([[u + s * 0.16, v + s * 0.44], [u + s * 0.16, v - s * 0.2], ...circle(u - s * 0.1, v - s * 0.2, s * 0.26, 20).slice(10, 20).reverse(), [u - s * 0.36, v + s * 0.06], [u - s * 0.22, v - s * 0.08]], c, 2.2), ring(u + s * 0.16, v + s * 0.54, s * 0.1, c, 1.6)],
    // one machine that controls others
    (u, v, s, c) => [[-0.42, -0.34], [0.42, -0.34], [-0.42, 0.34], [0.42, 0.34]].flatMap(([a, b]) => [stroke([[u, v], [u + a * s, v + b * s]], c, 1.5), disc(u + a * s, v + b * s, s * 0.14, c)]).concat(disc(u, v, s * 0.22, c)),
    // an eye
    (u, v, s, c) => [{ p: times(21, (i) => [u - s * 0.55 + (s * 1.1 * i) / 20, v + s * 0.36 * Math.sin((Math.PI * i) / 20)]).concat(times(21, (i) => [u + s * 0.55 - (s * 1.1 * i) / 20, v - s * 0.36 * Math.sin((Math.PI * i) / 20)])), fill: c, closed: true }, disc(u, v, s * 0.24, "#fff"), disc(u, v, s * 0.12, c)],
    // a loudspeaker
    (u, v, s, c) => [{ p: [[-0.5, -0.16], [-0.2, -0.16], [0.2, -0.46], [0.2, 0.46], [-0.2, 0.16], [-0.5, 0.16]].map(([a, b]) => [u + a * s, v + b * s]), fill: c, closed: true }, ...[0.24, 0.42].map((r) => stroke(circle(u + s * 0.16, v, r * s, 24).filter(([a]) => a > u + s * (0.16 + r * 0.6)).sort((a, b) => a[1] - b[1]), c, 1.5))],
  ];
  const gear = (u, v, r, c) => [{ p: times(32, (i) => { const a = (i / 32) * Math.PI * 2, q = i % 4 < 2 ? r : r * 0.76; return [u + q * Math.cos(a), v + q * Math.sin(a)]; }), fill: c, closed: true }, disc(u, v, r * 0.36, "#fff")];
  const KINDS = ["Ransomware", "Trojan horse", "Phishing", "Botnet", "Spyware", "Adware"];
  const CARD = (kind) => box(0.62, 0.05, 0.72, PAPER, { front: [rect(0, 0.56, 0.62, 0.16, kind === null ? navy : sky), ...times(3, (i) => disc(0.09 + i * 0.09, 0.64, 0.025, "#fff")), ...(kind === null ? gear(0.31, 0.29, 0.17, steel) : SIGNS[kind](0.31, 0.27, 0.38, deep))] }, lit);
  const PROGRAM = CARD(null);
  const NAMED = CARD(0);
  const CASE = [1.35, 1.3, 1.25];
  const GLASS = box(...CASE, [214, 234, 246], {}, { glass: 0.2, edge: "#7f9fb2" });
  const BOTTOM = 0.38;
  const PLINTH = box(1.5, 1.45, BOTTOM, NAVY, { front: [{ ...title("Sandbox", 0.75, 0.115, 0.2, "#fff", "center"), fine: 6.6 }] }, lit);
  // What the sandbox wrote down. Real names of Windows calls, and what they do.
  const CALLS = ["GetSystemTime", "CreateFileW", "CryptEncrypt", "DeleteFileW", "CreateFileW", "CryptEncrypt", "DeleteFileW", "RegSetValueExW"];
  const MEANS = ["checks the clock", "opens a photo", "scrambles it", "deletes the original", "opens a letter", "scrambles it", "deletes the original", "changes a setting"];
  const PLAIN = ["Open", "Scramble", "Delete", "Setting", "Clock"];
  const COLUMNS = ["CreateFileW", "CryptEncrypt", "DeleteFileW", "RegSetValueExW", "GetSystemTime"];
  const HELPS = [[0.72, 0.34], [1.15, 0.3], [0.9, 0.38], [0.64, 0.26], [0.26, 0.44]]; // the real column, then its shuffled copy
  const COLUMN_X = times(5, (i) => -2.05 + i * 1.28);
  const SHOW_W = 4.3;
  const rowAt = (i) => HIGH - 0.6 - i * 0.235;
  const reportBoard = kept((key) => {
    const now = Math.floor(key / 100) - 1;
    const p = (key % 100) / 10;
    return board(SHOW_W, "What the program did", CALLS.flatMap((t, i) => fade([
      ...(now === i ? [rect(0.06, rowAt(i) - 0.065, SHOW_W - 0.12, 0.22, "#d3eafa")] : []),
      disc(0.2, rowAt(i) + 0.045, 0.05, now >= i ? sky : mist),
      { ...text(t, 0.36, rowAt(i), 0.135, INK, "left", 600), face: "ui-monospace, Menlo, Consolas, monospace", fine: 7.8 },
      note(MEANS[i], 2.22, rowAt(i), 0.14, QUIET)], clamp(p - i, 0, 1))));
  });
  // Known programs. Ones that act alike lie close together.
  const KNOWN = (() => {
    const r = random(41);
    const homes = [[1.75, 1.3], [0.55, 1.62], [0.5, 0.95], [1.16, 0.78], [2.2, 0.72], [1.1, 1.72]];
    const around = [[0.2, 0.16], [-0.24, 0.1], [0.1, -0.21], [0.33, -0.06]];
    return homes.flatMap(([u, v], k) => times(k ? 3 : 4, (i) => (k ? [u + (r() - 0.5) * 0.42, v + (r() - 0.5) * 0.3, k] : [u + around[i][0], v + around[i][1], k])));
  })();
  const NEW = [1.72, 1.28];
  const NEAREST = KNOWN.map((k, i) => [Math.hypot(k[0] - NEW[0], k[1] - NEW[1]), i]).sort((a, b) => a[0] - b[0]).slice(0, 5).map(([, i]) => i);
  const knownBoard = kept((key) => {
    const fold = Math.floor(key / 10);
    const p = key % 10;
    const votes = NEAREST.map((i) => KNOWN[i][2]);
    return board(SHOW_W, "Which known programs act like it?", [
      rect(0.1, 0.55, 2.5, 1.48, "#f4f8fb"),
      ...KNOWN.flatMap(([u, v, k], i) => { const o = NEAREST.includes(i) ? 1 : lerp(1, 0.4, seg(p, 0.15, 0.3)); return fade(SIGNS[k](u, v, 0.17, k ? QUIET : navy), o); }),
      ...NEAREST.flatMap((i, k) => { const q = seg(p, 0.15 + k * 0.08, 0.25 + k * 0.08); return q ? [stroke(part([NEW, KNOWN[i]], q), sky, 1.8)] : []; }),
      disc(NEW[0], NEW[1], 0.13, "#fff", sky, 2), ...gear(NEW[0], NEW[1], 0.085, steel),
      ...votes.flatMap((k, i) => fade([...SIGNS[k](2.86, 1.84 - i * 0.215, 0.15, k ? QUIET : navy), note(KINDS[k], 3.02, 1.79 - i * 0.215, 0.14, k ? QUIET : INK, "left", k ? 500 : 700)], seg(p, 0.2 + i * 0.08, 0.3 + i * 0.08))),
      ...fade([rect(2.74, 0.57, 1.44, 0.3, sky), title("Ransomware", 3.46, 0.665, 0.16, INK, "center")], seg(p, 0.7, 0.8)),
      note("Ten rounds, each tests a new tenth", 0.12, 0.35, 0.125, QUIET),
      ...times(10, (i) => rect(0.1 + i * 0.41, 0.1, 0.37, 0.17, i === fold ? sky : i < fold ? mist : pale, i === fold ? navy : null, 1.2)),
    ]);
  });
  const CUBE = box(0.3, 0.3, 0.22, STEEL);
  const TAG = PLAIN.map((t) => sheet(1.2, 0.34, [{ ...title(t, 0.6, 0.1, t.length > 7 ? 0.165 : 0.19, INK, "center"), fine: 6 }]));
  const KEPT_BAR = box(0.3, 0.26, 1, SKY);
  const OWN_BAR = box(0.3, 0.26, 1, STEEL);
  const COPY_BAR = box(0.3, 0.26, 1, [226, 232, 237]);
  const ARTICLE = sheet(0.95, 1.25, [rect(0, 1.08, 0.95, 0.17, deep), note("Malware", 0.1, 0.93, 0.11, INK, "left", 700), note("classification", 0.1, 0.8, 0.085, INK, "left", 700), ...times(5, (i) => stroke([[0.1, 0.66 - i * 0.08], [i === 4 ? 0.3 : 0.44, 0.66 - i * 0.08]], LINE)), ...times(7, (i) => stroke([[0.52, 0.66 - i * 0.08], [0.86, 0.66 - i * 0.08]], LINE)), ...[0.12, 0.2, 0.15].map((v, i) => rect(0.12 + i * 0.1, 0.1, 0.07, v, steel))]);

  // ---- Two. A slice of the brain, drawn for this film, and one opened block ----
  const smooth = (points, closed = true) => points.flatMap((p, i) => {
    const at = (k) => points[closed ? (k + points.length) % points.length : clamp(k, 0, points.length - 1)];
    const [a, b, c, d] = [at(i - 1), p, at(i + 1), at(i + 2)];
    return times(6, (k) => { const t = k / 6; return [0, 1].map((n) => 0.5 * (2 * b[n] + (c[n] - a[n]) * t + (2 * a[n] - 5 * b[n] + 4 * c[n] - d[n]) * t * t + (3 * b[n] - a[n] - 3 * c[n] + d[n]) * t * t * t)); });
  });
  const oval = (rx, ry, wobble = 0, k = 9) => times(72, (i) => { const a = (i / 72) * Math.PI * 2; const q = 1 + wobble * Math.sin(a * k) + wobble * 0.6 * Math.sin(a * (k * 2 + 1) + 1); return [rx * q * Math.cos(a), ry * q * Math.sin(a)]; });
  // All parts are drawn around the middle of a slice that is 2 wide and 2.3 high.
  const HEAD = oval(0.82, 1, 0);
  const SKULL = oval(0.75, 0.93, 0);
  const CORTEX = oval(0.67, 0.85, 0.022, 13);
  const WHITE = [-1, 1].map((s) => smooth([[0.08, 0.66], [0.3, 0.6], [0.46, 0.36], [0.53, 0.05], [0.47, -0.32], [0.28, -0.62], [0.08, -0.68], [0.07, -0.3], [0.16, 0], [0.07, 0.3]].map(([x, y]) => [x * s, y])));
  const VENTRICLE = [-1, 1].map((s) => smooth([[0.03, 0.2], [0.1, 0.34], [0.19, 0.36], [0.14, 0.18], [0.09, 0.02], [0.13, -0.16], [0.22, -0.34], [0.15, -0.34], [0.06, -0.14]].map(([x, y]) => [x * s, y])));
  const FOLDS = times(22, (i) => { const a = (i / 22) * Math.PI * 2 + 0.13; const [c, s] = [Math.cos(a), Math.sin(a)]; return smooth([[0.66 * c, 0.84 * s], [0.58 * c - 0.03 * s, 0.75 * s + 0.03 * c], [0.53 * c + 0.03 * s, 0.67 * s - 0.03 * c]], false); });
  const TUMOR = smooth([[0.2, 0.5], [0.34, 0.56], [0.45, 0.46], [0.5, 0.3], [0.43, 0.17], [0.31, 0.12], [0.22, 0.2], [0.13, 0.3], [0.17, 0.4]]);
  const CORE = smooth([[0.27, 0.42], [0.36, 0.44], [0.4, 0.32], [0.33, 0.23], [0.25, 0.3]]);
  const FIRST = smooth([[-0.02, 0.52], [0.18, 0.7], [0.4, 0.64], [0.6, 0.42], [0.62, 0.16], [0.42, -0.04], [0.2, -0.06], [0.02, 0.1], [-0.06, 0.3]]);
  const guess = (p) => TUMOR.map((q, i) => mix(FIRST[i], q, p));
  const shut = (p) => p.concat([p[0]]);
  // The scan, the expert's dashed line and the network's line, which gets closer.
  const scan = (w, h, { dx = 0, dy = 0, expert = 0, line = -1 } = {}) => {
    const s = Math.min(w / 2, h / 2.3);
    const at = ([x, y]) => [dx + w / 2 + x * s, dy + h / 2 + y * s];
    const put = (p, fill, c, width) => ({ p: p.map(at), fill, stroke: c, width: width || 0.8, closed: true });
    const open = (p, c, width) => ({ ...put(p, undefined, c, width), closed: false });
    const marks = [rect(dx, dy, w, h, deep), put(HEAD, "#a9bcc8"), put(SKULL, "#0d3b50"), put(CORTEX, "#8297a5"), ...WHITE.map((q) => put(q, "#b4c3cd")), ...FOLDS.map((q) => open(q, "#3b5d70", 0.9)), ...VENTRICLE.map((q) => put(q, "#123f54")), open([[0, 0.84], [0.01, 0.5], [0, 0.38]], "#2c5064", 1.1), open([[0, -0.4], [-0.01, -0.6], [0, -0.84]], "#2c5064", 1.1), put(TUMOR, "#dbe5eb", "#c8d5dd"), put(CORE, "#8fa4b1")];
    if (line >= 0) marks.push({ ...put(guess(line), sky), o: 0.34 }, put(guess(line), undefined, "#fff", 3.4), put(guess(line), undefined, sky, 2));
    if (expert) marks.push(...fade(dashed(shut(TUMOR)).map((q) => open(q, deep, 2)), expert));
    return marks;
  };
  const frame = (w, h, options) => box(w, 0.08, h, DEEP, { front: scan(w, h, options) }, lit);
  const SCAN = frame(1.55, 1.8);
  const RESULT = kept((p) => frame(1.55, 1.8, { line: p - 1 }));
  const ROUNDS = [0.05, 0.62, 0.97];
  const expertBoard = kept((p) => board(SHOW_W, "Measured against an expert's line", [
    ...["Early", "Later", "At the end"].flatMap((t, i) => {
      const on = clamp(p - i, 0, 1);
      const u = 0.14 + i * 1.37;
      return [rect(u, 0.66, 1.26, 1.3, pale), ...(on ? [...fade(scan(1.26, 1.3, { dx: u, dy: 0.66, line: ROUNDS[i], expert: 1 }), on)] : []), ...fade([note(t, u + 0.63, 0.45, 0.145, INK, "center", 700)], on)];
    }),
    stroke([[0.16, 0.23], [0.42, 0.23]], sky, 3.2), note("The network's line", 0.5, 0.185, 0.13, QUIET),
    ...times(3, (i) => stroke([[2.3 + i * 0.11, 0.23], [2.36 + i * 0.11, 0.23]], deep, 2.4)), note("The expert's line", 2.7, 0.185, 0.13, QUIET),
  ]));
  // Thin layers in a row. They light up as the scan passes.
  const LAYER = times(7, (k) => { const c = mix([222, 231, 238], STEEL, k / 6); return box(0.16, 1.1, 1, c, { side: times(4, (i) => times(3, (j) => rect(0.09 + i * 0.24, 0.13 + j * 0.27, 0.19, 0.21, css(mix(c, PAPER, 0.5))))).flat() }); });
  const THIN = times(7, (k) => box(0.08, 1.1, 1, mix([226, 234, 240], SKY, k / 6)));
  const BASE = box(1.85, 1.3, 0.1, NAVY);
  const PLUS = times(2, (k) => { const m = column(0.25, 0.25, 0.2, k ? SKY : GREY, 24); return { ...m, faces: m.faces.slice(0, 24).concat({ i: times(24, (i) => 47 - i), o: [0, 0, 0.2], u: [1, 0, 0], w: [0, -1, 0], marks: [stroke([[-0.14, 0], [0.14, 0]], INK, 2.6), stroke([[0, -0.14], [0, 0.14]], INK, 2.6)] }) }; });
  const BLOCK_X = [-1.5, 1.15];
  const LAYERS = [[-0.62, 0, "conv"], [-0.22, 1, "relu"], [0.18, 0, "conv"], [0.66, 2, "add"]];
  const NAMES_TILE = sheet(1.95, 0.42, LAYERS.map(([x, , t]) => ({ ...title(t, 0.975 + x, t === "conv" ? 0.235 : 0.05, 0.155, INK, "center"), fine: 6.4 })));

  // ---- Three. A sentence, the network that reads it and its memory ----
  const NET = [[0.16, 0.16], [0.16, 0.4], [0.5, 0.1], [0.5, 0.28], [0.5, 0.46], [0.84, 0.28]];
  const NETWORK = [0, 1].map((on) => {
    const links = [[0, 2], [0, 3], [0, 4], [1, 2], [1, 3], [1, 4], [2, 5], [3, 5], [4, 5]].map(([a, b]) => stroke([NET[a], NET[b]], on ? "#8fc3e2" : "#6f93a8", 1.1));
    return box(1, 0.9, 0.56, DEEP, { front: links.concat(NET.map(([u, v]) => disc(u, v, 0.062, on ? sky : "#fff"))), top: [stroke(circle(0.5, 0.45, 0.24, 28).slice(0, 23), "#fff", 2), { p: [[0.74, 0.48], [0.62, 0.4], [0.83, 0.34]], fill: "#fff", closed: true }] }, lit);
  });
  const WORDS = ["The", "key", "that", "opened", "the", "old", "wooden", "door", "was", "lost"];
  const [EARLY, LATE] = [1, 8];
  const WORD = [1.38, 0.68];
  const TILES = WORDS.map((t) => times(7, (k) => {
    const c = k > 5 ? SKY : mix(PAPER, MIST, k / 5);
    return box(...WORD, 0.3, c, { front: [{ ...text(t, WORD[0] / 2, 0.075, 0.23, INK, "center", 700), fine: 6.6 }], top: [rect(0.06, 0.05, WORD[0] - 0.12, WORD[1] - 0.1, css(mix(c, PAPER, 0.35)))] }, lit);
  }));
  const wordAt = (i) => [(i % 5 - 2) * 1.5 + (i < 5 ? -0.1 : 0.1), i < 5 ? 0.15 : 1.3];
  const POST = box(0.09, 0.09, 0.72, SLATE);
  const SHELF_TOP = box(WORD[0] + 0.25, 0.95, 0.07, SLATE);
  const SLOTS = ["key", "opened", "door", ""];
  const SHELF = [4.1, 0.5, 0.78];
  const STORE = box(...SHELF, NAVY, { front: times(4, (i) => rect(0.12 + i * 0.98, 0.11, 0.9, 0.56, "#123f58", "#5d8299", 0.9)) }, lit);
  const TOKEN = SLOTS.map((t, k) => box(0.8, 0.08, 0.46, k ? MIST : SKY, { front: [{ ...text(t, 0.4, 0.17, t.length > 4 ? 0.155 : 0.2, INK, "center", 700), fine: 5.6 }] }, lit));
  const STORE_AT = [0.6, -1.0];
  const slotAt = (i) => [STORE_AT[0] - SHELF[0] / 2 + 0.57 + i * 0.98, STORE_AT[1] + 0.3];
  // How much of the early word is left, with and without the memory.
  const LEFT = [0, 1, 0.74, 0.55, 0.41, 0.31, 0.24, 0.18, 0.14, 0.11];
  const memoryBoard = kept((p) => {
    const at = (i, v) => [0.34 + i * 0.415, 0.5 + v * 1.18];
    const line = (values, color, width) => stroke(part(values.map((v, i) => at(i + EARLY, v)), clamp((p - 1) / 8, 0.001, 1)), color, width);
    return board(SHOW_W, "How much of “key” is left?", [
      stroke([[0.2, 2], [0.2, 0.5], [4.16, 0.5]], LINE, 1.1), rect(at(LATE, 0)[0] - 0.19, 0.5, 0.38, 1.5, pale),
      ...WORDS.flatMap((t, i) => [stroke([at(i, 0), [at(i, 0)[0], 0.46]], LINE), ...(i === EARLY || i === LATE ? [note(t, at(i, 0)[0], 0.27, 0.15, INK, "center", 700)] : [])]),
      ...(p > 1 ? [line(LEFT.slice(1), LINE, 2.4), line(LEFT.slice(1).map(() => 1), sky, 3.2)] : []),
      ...fade([note("With the memory", 1.5, 1.79, 0.14, INK, "left", 700), note("Without it", 1.72, 1.13, 0.14, QUIET, "left", 600)], seg(p, 4, 5.5)),
      ...fade([disc(...at(LATE, 1), 0.075, sky, "#fff", 1.4), disc(...at(LATE, LEFT[LATE]), 0.065, LINE, "#fff", 1.4)], seg(p, 7.8, 8.4)),
    ]);
  });

  // ---- Four. Messy rows, a pipeline, three kinds of models and a fair check ----
  const MESSY = [["001", "yes", "4.1"], ["001", "yes", "4.1"], ["002", "Y", ""], ["003", "no", "3,8"], ["004", "NO", "4.6"], ["005", "yes", "9.7"]];
  const RAW = sheet(1.75, 1.95, [rect(0, 1.65, 1.75, 0.3, deep), title("Raw rows", 0.12, 1.745, 0.15), ...MESSY.flatMap((row, i) => [rect(0.06, 1.38 - i * 0.26, 1.63, 0.23, [1, 2, 3, 4].includes(i) ? "#dcecf8" : "#f6f9fb"), ...row.map((t, c) => note(t || "empty", 0.14 + c * 0.54, 1.44 - i * 0.26, 0.125, t ? INK : QUIET, "left", t ? 500 : 400))])]);
  const BELT = [5.9, 0.78];
  const belt = kept((p) => box(...BELT, 0.12, GREY, { top: times(15, (i) => { const u = ((i + p) % 15) * (BELT[0] / 15); return stroke([[u, 0.05], [u, BELT[1] - 0.05]], "#b9c6cf", 1); }) }));
  const GATES = [[-1.75, "Extract"], [0.15, "Clean"], [2.05, "Load"]];
  const SIDE = box(0.1, 0.12, 0.72, NAVY);
  const LINTEL = GATES.map(([, t]) => box(1.1, 0.14, 0.32, NAVY, { front: [{ ...title(t, 0.55, 0.095, 0.17, "#fff", "center"), fine: 6.6 }] }, lit));
  // A row on its way. Cells are broken before the cleaning and whole after it.
  const ROW = times(2, (clean) => times(3, (kind) => box(0.62, 0.5, 0.08, clean ? PALE : PAPER, { top: times(3, (i) => { const gap = !clean && kind === 1 && i === 2; return [rect(0.05 + i * 0.18, 0.08, 0.15, 0.34, gap ? "#fff" : clean ? steel : kind === 2 && i === 1 ? mist : LINE, gap ? LINE : null, 1)]; }).flat() }, lit)));
  const PLOTS = ["Sort into kinds", "Find groups", "Spot the odd one"];
  const PLOT_X = [-0.75, 1.2, 3.15];
  const plot = (k) => {
    const r = random(7 + k * 13);
    const near = (u, v, n, a = 0.34) => times(n, () => [u + (r() - 0.5) * a, v + (r() - 0.5) * a * 0.8]);
    const [left, right, low] = [near(0.45, 0.72, 6), near(1.25, 0.42, 6), near(1.2, 0.86, 5, 0.26)];
    return kept((p) => {
      const dots = (list, c) => list.map(([u, v]) => disc(u, v, 0.05, c));
      const q = seg(p, 0.3, 0.9);
      const marks = k === 0 ? [...dots(left, css(mix(SLATE, NAVY, q))), ...dots(right, css(mix(SLATE, SKY, q))), ...(q ? [stroke(part([[0.6, 0.16], [1.02, 1.02]], q), deep, 2.2)] : [])]
        : k === 1 ? [...dots(left, css(mix(SLATE, NAVY, q))), ...dots(right, css(mix(SLATE, SKY, q))), ...dots(low, css(mix(SLATE, STEEL, q))), ...fade([ring(0.45, 0.72, 0.3, navy, 1.6), ring(1.25, 0.42, 0.25, sky, 1.6), ring(1.2, 0.86, 0.21, steel, 1.6)], q)]
          : [...dots(near(0.68, 0.64, 13, 0.62), steel), disc(1.45, 0.3, 0.065, css(mix(SLATE, DEEP, q))), ...fade([ring(1.45, 0.3, 0.14, sky, 2.4)], q)];
      return sheet(1.75, 1.38, [rect(0.05, 0.08, 1.65, 1, "#f4f8fb"), note(PLOTS[k], 0.08, 1.175, 0.132, INK, "left", 700), ...fade(marks, seg(p, 0, 0.3))]);
    });
  };
  // The same comparison, repeated. A gain counts when the two ranges stay apart.
  const TRIALS = [["First change", 0.24, 0.66, 0.12], ["Second change", 0.42, 0.52, 0.2], ["Third change", 0.3, 0.68, 0.13]];
  const checkBoard = kept((p) => board(SHOW_W, "Really better, or just luck?", [
    ...TRIALS.flatMap(([name, a, b, wide], i) => {
      const q = clamp(p - i, 0, 1);
      const v = 1.88 - i * 0.58;
      const at = (x) => 0.16 + x * 2.5;
      const apart = b - a > wide * 2;
      const r = random(19 + i * 5);
      const range = (x, y, c) => [rect(at(x - wide * q), y - 0.055, wide * 2 * q * 2.5, 0.11, c === SKY ? "#cfe8f8" : "#e1e8ed"), ...times(5, (k) => disc(at(x + (r() * 2 - 1) * wide * 0.85), y, 0.036, css(c))).slice(0, Math.ceil(q * 5)), stroke([[at(x), y - 0.085], [at(x), y + 0.085]], css(c === SKY ? NAVY : SLATE), 2)];
      return [note(name, 0.16, v, 0.14, INK, "left", 700), ...(q ? [...range(a, v - 0.1, SLATE), ...range(b, v - 0.235, SKY)] : []),
        ...fade([rect(3.02, v - 0.3, 1.14, 0.32, apart ? sky : pale), title(apart ? "Better" : "Could be luck", 3.59, v - 0.19, apart ? 0.15 : 0.115, INK, "center")], seg(q, 0.7, 1))];
    }),
    disc(0.22, 0.17, 0.045, css(SLATE)), note("Before", 0.34, 0.125, 0.13, QUIET), disc(1.18, 0.17, 0.045, sky), note("After, over repeated runs", 1.3, 0.125, 0.13, QUIET),
  ]));

  // ---- The lab. Four desks around one open space ----
  const SIZE = [9.4, 4.9];
  const FLOOR = -1.3;
  const CODE_X = -2.55;
  const SHOW_X = 1.95;
  const BOARD_Y = -2.05;
  const RACK = box(1.5, 1.2, 2.3, NAVY, { front: times(6, (i) => [rect(0.12, 0.2 + i * 0.34, 1.26, 0.26, "#123f58", "#5d8299", 0.8), ...times(3, (k) => disc(0.25 + k * 0.13, 0.33 + i * 0.34, 0.032, k === i % 3 ? sky : "#5d8299")), stroke([[0.75, 0.33 + i * 0.34], [1.26, 0.33 + i * 0.34]], "#5d8299", 1.2)]).flat() });
  const RACK_AT = [6.6, 4.5];

  function arrange(width, height) {
    const L = { row: width > height * 1.02, yaw: Math.PI / 4 };
    L.spots = [[0, 0], [13.2, 0], [13.2, 8.8], [0, 8.8]];
    const [w, d] = SIZE.map((v) => v / 2);
    const [x0, x1, y0, y1] = [-6.8, 18.6, -3.3, 12.2];
    L.floor = [[x0, y1], [x1, y1], [x1, y0], [x0, y0]];
    L.areas = L.spots.map(([x, y]) => [[-w, d, -0.5], [w, d, -0.5], [w, -d, 0], [-5.9, 1.3, -0.9], [-5.6, 0.5, 1.3], [CODE_X - CODE_W / 2, BOARD_Y, HIGH], [SHOW_X + SHOW_W / 2, BOARD_Y, HIGH]].map(([s, t, z]) => [x + s, y + t, z]));
    L.corners = L.floor.map(([x, y]) => [x, y, FLOOR - 0.15]).concat([[CODE_X - CODE_W / 2, BOARD_Y, HIGH], [13.2 + SHOW_X + SHOW_W / 2, BOARD_Y, HIGH]]);
    L.pivot = [(x0 + x1) / 2, (y0 + y1) / 2, 0];
    L.middles = L.spots.map(([x, y]) => [x, y, 0.5]);
    L.reach = L.spots.map(([x, y]) => [[-w, -d], [-w, d], [w, d], [w, -d]].map(([s, t]) => [x + s * 0.92, y + t * 0.92, 0]));

    L.edges = { left: [[x0, y1, FLOOR - 0.15], [x1, y1, FLOOR - 0.15], [x1, y0, FLOOR - 0.15]], back: [[x0, y1, FLOOR], [x0, y0, FLOOR], [CODE_X - CODE_W / 2, BOARD_Y, HIGH], [SHOW_X + SHOW_W / 2, BOARD_Y, HIGH], [13.2 + CODE_X - CODE_W / 2, BOARD_Y, HIGH], [13.2 + SHOW_X + SHOW_W / 2, BOARD_Y, HIGH], [x1, y0, FLOOR]] };
    L.spots.forEach(([x, y], i) => {
      L.edges["front" + i] = [[x - w, y + d, -0.2], [x + w, y + d, -0.2], [x + w, y - d, -0.2]];
      L.edges["over" + i] = [[x - 5.9, y + 0.9, 1.5], [CODE_X - CODE_W / 2 + x, BOARD_Y + y, HIGH], [x + SHOW_X + SHOW_W / 2, y + BOARD_Y, HIGH]];
      L.edges["leg" + i] = [[x + w - 0.6, y + d, FLOOR - 0.1], [x + w + 0.1, y + d, FLOOR - 0.1]];
    });
    // Where each label rests. Ones about a board stand above it, ones about the
    // things on the desk below its front edge.
    const above = (i, x) => [L.spots[i][0] + x, L.spots[i][1] + BOARD_Y, HIGH, L.row ? 0.5 : 0.75, 1, 0, -14, -1, "over" + i];
    const below = (i, x) => [L.spots[i][0] + x, L.spots[i][1] + d, 0, 0.6, 0, 0, 16, 1, "front" + i, "leg" + i];
    L.near = {
      watched: above(0, SHOW_X + 0.9), counted: below(0, -1.2), shuffled: below(0, -1.2), named: above(0, SHOW_X + 0.9),
      opened: above(1, CODE_X + 1.2), jump: below(1, -1.2), closer: above(1, SHOW_X + 0.9),
      reads: below(2, -1.2), writes: above(2, CODE_X + 1.2), found: below(2, -1.2), kept: above(2, SHOW_X + 0.9),
      messy: below(3, -1.2), fixed: above(3, CODE_X + 1.2), feeds: below(3, -1.2), fair: above(3, SHOW_X + 0.9),
    };
    L.whole = {
      security: [CODE_X, BOARD_Y, HIGH, 0.7, 1, 0, -12, -1, "back"],
      imaging: [13.2 + 1, BOARD_Y, HIGH, 0.4, 1, 0, -12, -1, "back"],
      language: [x1 - 3.5, y1, FLOOR, 0.1, 0, 0, 12, 1, "left"],
      data: [x0 + 4.5, y1, FLOOR, 0.7, 0, 0, 12, 1, "left"],
    };
    // Where the line of a label can meet its object, and the middle of that object.
    const on = (i, list) => list.map(([x, y, z]) => [L.spots[i][0] + x, L.spots[i][1] + y, z]);
    const top = (i, x, bw) => on(i, [0.1, 0.25, -0.1, 0.4].map((f) => [x + f * bw, BOARD_Y + 0.05, HIGH - 0.02]));
    const edge = (i, list) => on(i, list);
    L.anchors = {
      watched: top(0, SHOW_X, SHOW_W), named: top(0, SHOW_X, SHOW_W), counted: edge(0, COLUMN_X.map((x) => [x, 1.28, 0.03])), shuffled: edge(0, COLUMN_X.map((x) => [x, 1.28, 0.03])),
      opened: top(1, CODE_X, CODE_W), closer: top(1, SHOW_X, SHOW_W), jump: edge(1, BLOCK_X.map((x) => [x, 1.28, 0.03])),
      reads: edge(2, [5, 6, 7].map((i) => [wordAt(i)[0], 1.66, 0.05])), found: edge(2, [[wordAt(LATE)[0], 1.66, 0.05]]), writes: top(2, CODE_X, CODE_W), kept: top(2, SHOW_X, SHOW_W),
      messy: edge(3, [[-3.6, 1.5, 0.03], [-3.2, 1.5, 0.03]]), fixed: top(3, CODE_X, CODE_W), feeds: edge(3, PLOT_X.map((x) => [x, 1.72, 0.03])), fair: top(3, SHOW_X, SHOW_W),
      security: top(0, CODE_X, CODE_W), imaging: top(1, SHOW_X, SHOW_W), language: on(2, [[2, d, 0], [3, d, 0], [1, d, 0]]), data: on(3, [[-2, d, 0], [0, d, 0], [2, d, 0]]),
    };
    L.names = Object.fromEntries(Object.entries(L.anchors).map(([name, [[x, y, z]]]) => [name, [x, y, z, 2]]));
    return L;
  }

  // Everything in the lab at one moment.
  function scene(L, t, parts) {
    const nodes = [];
    let origin = [0, 0];
    let of = null;
    let shown = 1;
    let light = 1;
    const add = (n) => { const o = (n.o === undefined ? 1 : n.o) * shown * light; if (o > 0) nodes.push(Object.assign(n, { of, x: (n.x || 0) + origin[0], y: (n.y || 0) + origin[1], z: n.z || 0, o })); };
    const wire = (points, color, width, o = 1, more) => { if (o * shown > 0.02) nodes.push({ wire: points.map(([x, y, z]) => [x + origin[0], y + origin[1], z]), stroke: color, width, o: o * shown, ...more }); };
    const back = seg(t, WHOLE, WHOLE + 2);
    const at = STARTS.map((from) => t - from);
    // The desk in view is drawn in full. The next one already waits, pale, and so
    // do the ones that are done.
    const WAIT = 0.12;
    const focus = times(4, (i) => lerp(WAIT, 1, Math.max((i ? seg(at[i], 0, 1.5) : 1) * (i < 3 ? 1 - seg(t, STARTS[i + 1], STARTS[i + 1] + 1.5) : 1), back)));
    // What is not at work right now steps back a little, until the desk is done.
    const during = (i, from, to) => { const u = at[i]; const end = [11, 10, 10, 10.6][i]; light = lerp(1, 0.5, Math.max(1 - seg(u, from - 0.3, from + 0.2), seg(u, to, to + 0.5)) * (1 - seg(u, end - 0.5, end))); if (u < 0) light = 1; };

    // ---- The floor, with the way from desk to desk ----
    const path = [];
    const walk = (points, p) => { path.push(stroke(points, "#dce6ed", 3)); if (p > 0) path.push(stroke(part(points, p), css(MIST), 3)); };
    walk([[4.9, 0], [8.3, 0]], seg(t, STARTS[1], STARTS[1] + 1.3));
    walk([[13.2, 2.7], [13.2, 6.1]], seg(t, STARTS[2], STARTS[2] + 1.3));
    walk([[8.3, 8.8], [4.9, 8.8]], seg(t, STARTS[3], STARTS[3] + 1.3));
    const flat = L.floor.map(([x, y]) => [x, y, FLOOR]);
    add({ m: { v: flat.map(([x, y]) => [x, y, FLOOR - 0.15]).concat(flat), faces: times(4, (i) => ({ i: [i, (i + 1) % 4, 4 + ((i + 1) % 4), 4 + i] })).concat({ i: [4, 5, 6, 7], o: [0, 0, FLOOR], u: [1, 0, 0], w: [0, 1, 0], marks: path }), color: [251, 253, 254], edge: "#c9d5dd" }, plate: true });
    shown = lerp(WAIT, 1, back);
    add({ m: RACK, x: RACK_AT[0], y: RACK_AT[1], z: FLOOR });

    const marks = [[], [], [], []];
    const join = (i, points, p, color = steel) => {
      if (p <= 0) return;
      const line = points.map(([u, v]) => [u + SIZE[0] / 2, v + SIZE[1] / 2]);
      const [q, e] = line.slice(-2);
      const far = Math.hypot(e[0] - q[0], e[1] - q[1]);
      marks[i].push(stroke(part(line, p), color, 1.9));
      if (p >= 1) marks[i].push(tip(e[0], e[1], [(e[0] - q[0]) / far, (e[1] - q[1]) / far], color, 0.085));
    };
    const [one, two, three, four] = at;
    join(0, [[-2.95, 0.2], [-2.6, 0.2], [-2.6, -1.5], [SHOW_X - 1, -1.5], [SHOW_X - 1, -1.8]], seg(one, 1, 1.6));
    join(3, [[-2.7, 0.35], [-2.25, 0.35], [-2.25, -0.35], [-1.95, -0.35]], seg(four, 1.9, 2.4));
    PLOT_X.forEach((x, i) => join(3, [[3.75, -0.35], [4.2, -0.35], [4.2, 0.28], [x, 0.28], [x, 0.42]], seg(four, 6.3, 7 + i * 0.1)));

    L.spots.forEach((place, i) => {
      origin = place;
      of = null;
      shown = focus[i];
      light = 1;
      const [w, d] = SIZE;
      const top = box(w, d, 0.16, IVORY, {}, { edge: "#a3b3bd" });
      top.faces[4] = { i: [7, 6, 5, 4], o: [-w / 2, -d / 2, 0.16], u: [1, 0, 0], w: [0, 1, 0], marks: marks[i] };
      add({ m: top, z: -0.16, plate: true });
      [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([s, q]) => add({ m: LEG, x: s * (w / 2 - 0.25), y: q * (d / 2 - 0.25), z: FLOOR }));
      // The three stages of the work, along the front edge.
      const turns = [[0.4, 3.3, 8.4], [0.4, 2.6, 5.8], [0.4, 2.2, 6.6], [0.4, 2, 7.6]][i];
      add({ m: parts.ways[i](spot(turns.reduce((sum, from) => sum + seg(at[i], from, from + 0.5), 0) / 3, 60) * 3), x: 0.15, y: 2.12 });
    });
    const standing = (m, x, y, p, w) => {
      if (p <= 0) return;
      add({ m, x, y, tall: p, o: Math.min(1, p * 3), shadow: p === 1, screen: true });
      [-1, 1].forEach((s) => add({ m: FOOT, x: x + s * w * 0.38, y: y + 0.2, tall: p, o: Math.min(1, p * 3) }));
    };
    const laid = (m, x, y, p, more) => { if (p > 0) add({ m, x, y, z: 0.5 * (1 - p), o: p, shadow: true, ...more }); };
    // Which line is at work, and how many are written.
    const code = (i, list, moments) => { const u = at[i]; const written = moments.reduce((n, [from, to, line, upto]) => Math.max(n, lerp(line, upto, clamp((u - from) / (to - from), 0, 1)) * (u >= from ? 1 : 0)), 0); const now = list.filter(([from, to]) => u >= from && u < to).map(([, , line]) => line).pop(); return ((now === undefined ? -1 : now) + 1) * 10 + Math.min(9.99, Math.round(written * 30) / 30); };

    // ---- The people. She moves from desk to desk, and her mentor is at the first ----
    const seats = L.spots.map(([x, y]) => [x - 5.45, y + 0.75]);
    origin = [0, 0];
    light = 1;
    seats.forEach(([x, y], i) => { shown = focus[i]; add({ m: STEM, x, y, z: FLOOR }); add({ m: SEAT, x, y, z: -0.75 }); add({ m: BACK, x: x - 0.43, y, z: -0.66 }); });
    const figure = (x, y, kind, up) => {
      if (up) add({ m: LEGS, x, y, z: FLOOR });
      add({ m: BODIES[kind], x, y, z: -0.66 });
      add({ ball: 0.27, color: SKIN[kind], x, y, z: 0.55 });
      add({ m: CAPS[kind], x, y, z: 0.6 });
    };
    shown = focus[0];
    figure(-5.45, -0.85, 1, true);
    shown = 1;
    const routes = [[seats[0], [-5.45, 3], [5.9, 3], seats[1]], [seats[1], [7.75, 4.4], seats[2]], [seats[2], [5.9, 9.55], [5.9, 12], [-5.45, 12], seats[3]]];
    let me = seats[0];
    let moving = false;
    routes.forEach((route, i) => { const p = seg(t, STARTS[i + 1] - 0.25, STARTS[i + 1] + 1.7); if (p > 0) me = p === 1 ? seats[i + 1] : part(route, p).pop(); if (p > 0 && p < 1) moving = true; });
    figure(me[0], me[1], 0, moving);
    if (t < STARTS[1] - 0.6) nodes.push({ tag: "Mentor", at: [-5.45, -0.85, 0.86], o: 0.9 });
    nodes.push({ tag: "Me", at: [me[0], me[1], 0.86] });

    // ---- One ----
    origin = L.spots[0];
    shown = focus[0];
    during(0, 0, 3.4);
    add({ m: PLINTH, x: -3.75, y: 0.35, shadow: true });
    const inside = seg(one, 0.3, 1.1);
    const answered = seg(one, 10.5, 10.9);
    add({ m: answered > 0.5 ? NAMED : PROGRAM, x: -3.75, y: 0.35, z: BOTTOM + 0.02 + 1.5 * (1 - inside), o: Math.min(1, inside * 4) });
    add({ m: GLASS, x: -3.75, y: 0.35, z: BOTTOM });
    during(0, 3, 12);
    standing(parts.codes[0](code(0, [[3.9, 4.5, 1], [4.5, 6.3, 2], [6.9, 8.3, 3], [8.9, 9.7, 4], [9.7, 10.2, 5], [10.2, 11, 6]], [[3.2, 4.3, 0, 3], [6.3, 6.9, 3, 4], [8.4, 9.4, 4, 7]])), CODE_X, BOARD_Y, 1, CODE_W);
    during(0, 1, 12);
    const flown = CALLS.map((_, i) => seg(one, 4.5 + i * 0.2, 5 + i * 0.2));
    const next = flown.filter((p) => p > 0).length - 1;
    const turned = seg(one, 8.5, 9);
    of = turned < 0.5 ? "watched" : "named";
    if (turned < 1) standing(reportBoard(((one > 6.4 ? 99 : next) + 1) * 100 + spot((one - 1.2) / 2.1, 40) * 80), SHOW_X, BOARD_Y, 1 - turned || 0.001, SHOW_W);
    if (turned > 0) standing(knownBoard(Math.min(9, Math.floor(clamp((one - 9) / 2, 0, 0.999) * 10)) * 10 + spot((one - 9) / 2, 40)), SHOW_X, BOARD_Y, turned, SHOW_W);
    during(0, 4.2, 8.5);
    of = "counted";
    COLUMNS.forEach((name, c) => {
      const x = COLUMN_X[c];
      const gone = c === 4 ? seg(one, 7.9, 8.4) : 0;
      const o = 1 - 0.85 * gone;
      laid(TAG[c], x, 1.13, seg(one, 3.6 + c * 0.08, 4 + c * 0.08), { o });
      let height = 0;
      CALLS.forEach((call, i) => {
        if (call !== name || !flown[i]) return;
        const p = flown[i];
        const home = [x, 0.62, height * 0.24];
        height += 1;
        const from = [SHOW_X - 1.9, BOARD_Y + 0.25, rowAt(i)];
        const [cx, cy, cz] = mix(from, home, p);
        add({ m: CUBE, x: cx, y: cy, z: cz + 0.5 * Math.sin(Math.PI * p), o: o * Math.min(1, p * 5), shadow: p === 1 && height === 1 });
      });
      // Its usefulness beside that of a shuffled copy.
      const grown = seg(one, 6.9 + c * 0.05, 7.5 + c * 0.05);
      if (grown) {
        add({ m: one > 7.9 && c < 4 ? KEPT_BAR : OWN_BAR, x: x - 0.18, y: -0.55, tall: HELPS[c][0] * grown, o });
        add({ m: COPY_BAR, x: x + 0.18, y: -0.55, tall: HELPS[c][1] * grown, o: o * (c < 4 ? 1 - 0.4 * seg(one, 7.9, 8.4) : 1) });
      }
    });
    during(0, 0, 20);
    laid(ARTICLE, 4.05, 1.15, seg(one, 11, 11.5));

    // ---- Two ----
    origin = L.spots[1];
    shown = focus[1];
    during(1, 0, 3);
    of = null;
    standing(SCAN, -3.75, 0.35, 1, 1.55);
    during(1, 1.2, 20);
    standing(parts.codes[1](code(1, [[2.6, 3.2, 0], [3.2, 4, 1], [4, 4.5, 2], [4.5, 5.6, 3], [5.9, 9.6, two % 1.2 < 0.75 ? 6 : 7]], [[1.2, 2.8, 0, 4], [5.1, 5.9, 5, 8]])), CODE_X, BOARD_Y, 1, CODE_W);
    // The scan goes through once slowly, then three rounds of practice.
    const runs = [[2.7, 5.5], [5.9, 6.7], [7.1, 7.9], [8.3, 9.1]];
    const p = runs.map(([from, to]) => clamp((two - from) / (to - from), 0, 1));
    const run = p.findIndex((q) => q > 0 && q < 1);
    const now = run < 0 ? (p[3] === 1 ? 2 : -1) : p[run];
    during(1, 2.4, 20);
    of = "jump";
    BLOCK_X.forEach((bx, b) => {
      add({ m: BASE, x: bx, y: 0.3, shadow: true });
      laid(NAMES_TILE, bx, 1.22, 1);
      LAYERS.forEach(([lx, kind], k) => {
        const when = (b * 4 + k + 0.8) / 8.6;
        const on = now === 2 ? 1 : now < 0 ? 0 : run > 0 ? Math.max(0.35, 1 - Math.abs(now - when) * 5) : seg(now, when - 0.06, when + 0.04);
        const m = kind === 2 ? PLUS[on > 0.5 ? 1 : 0] : (kind ? THIN : LAYER)[Math.round(on * 6)];
        add({ m, x: bx + lx, y: 0.3, z: 0.1 });
      });
      // What came in jumps over the block and is added at its end.
      const arc = times(25, (k) => { const q = k / 24; return [bx + lerp(-0.88, 0.66, q), 0.3, 0.34 + 1.15 * Math.sin(Math.PI * q) ** 0.8]; });
      const from = (b * 4 + 0.2) / 8.6;
      const q = now === 2 || run > 0 ? 1 : now < 0 ? 0 : clamp((now - from) * 2.6, 0, 1);
      wire(arc, "#c3d0d9", 2, b && two < 0 ? 0.6 : 1);
      if (q) wire(arc.slice(0, Math.max(2, Math.round(q * 24) + 1)), sky, 3.2);
    });
    // The mistake travels back, and the next round starts from it.
    [[6.7, 7.1], [7.9, 8.3]].forEach(([from, to]) => { const q = clamp((two - from) / (to - from), 0, 1); if (q > 0 && q < 1) { const line = part([[3.6, 1.62], [-2.4, 1.62]], q); wire(line.map(([x, y]) => [x, y, 0.06]), deep, 2.6, 1, { dash: [5, 4] }); } });
    of = null;
    const learned = [p[1], p[2], p[3]].reduce((v, q, i) => (q > 0.9 ? ROUNDS[i] : v), -1);
    standing(RESULT(learned + 1), 3.75, 0.45, 1, 1.55);
    of = "closer";
    during(1, 5.6, 20);
    standing(expertBoard([6.7, 7.9, 9.1].reduce((sum, from) => sum + spot((two - from) / 0.4, 10), 0)), SHOW_X, BOARD_Y, 1, SHOW_W);

    // ---- Three ----
    origin = L.spots[2];
    shown = focus[2];
    during(2, 1, 20);
    const read = three < 1.6 ? -1 : three < 7.2 ? (three - 1.6) / 0.64 : 8.75 + clamp((three - 9.1) / 0.5, 0, 1) * 0.6;
    const current = clamp(Math.floor(read), -1, 9);
    of = "writes";
    const leaves = seg(three, 10, 10.5); // the network steps aside once it has read everything
    standing(parts.codes[2](code(2, [[1.5, 2.6, current % 2 ? 1 : 0], [2.6, 3.4, 2], [3.4, 6.9, current % 2 ? 1 : 0], [6.9, 8.3, 3], [8.3, 9.3, 4]], [[0.8, 2.4, 0, 3], [6.2, 6.9, 3, 4], [7.9, 8.4, 4, 5]])), CODE_X, BOARD_Y, 1, CODE_W);
    of = null;
    add({ m: STORE, x: STORE_AT[0], y: STORE_AT[1], shadow: true });
    of = "reads";
    const recalled = seg(three, 7.3, 7.9);
    WORDS.forEach((_, i) => {
      const [x, y] = wordAt(i);
      const lit = i === EARLY && recalled > 0.5 ? 6 : i === LATE && three > 6.9 ? 6 : i === current ? 5 : i < current ? Math.max(0, 4 - (current - i)) : 0;
      add({ m: TILES[i][lit], x, y, shadow: true });
    });
    // A few words are written down as they are read.
    [[EARLY, 0], [3, 1], [7, 2]].forEach(([i, slot]) => {
      const begin = 1.6 + (i + 0.35) * 0.64;
      const q = seg(three, begin, begin + 0.7);
      if (!q) return;
      const [hx, hy] = wordAt(i);
      const [sx, sy] = slotAt(slot);
      const [x, y, z] = mix([hx, hy, 0.5], [sx, sy, 0.16], q);
      add({ m: TOKEN[slot], x, y, z: z + 0.6 * Math.sin(Math.PI * q), o: Math.min(1, q * 4) });
    });
    if (read >= 0) {
      const from = wordAt(current);
      const to = wordAt(Math.min(9, current + 1));
      const slide = current < 9 && read < 8.7 ? seg(read - current, 0.72, 1) : current === 8 && three > 9.1 ? seg(three, 9.1, 9.5) : 0;
      const [x, y] = mix(from, to, slide);
      const o = (1 - leaves) * seg(three, 1.5, 1.9) * (current === 4 && slide ? Math.abs(1 - 2 * slide) : 1);
      const edge = WORD[0] / 2 + 0.06;
      [-1, 1].forEach((s) => [-1, 1].forEach((q) => add({ m: POST, x: x + s * edge, y: y + q * 0.42, o })));
      add({ m: SHELF_TOP, x, y, z: 0.72, o });
      add({ m: NETWORK[1], x, y, z: 0.79, s: 0.62, o });
    }
    if (recalled) {
      const [lx, ly] = wordAt(LATE);
      const [sx, sy] = slotAt(0);
      const [ex, ey] = wordAt(EARLY);
      const hop = (a, b, high) => times(21, (k) => { const q = k / 20; return mix(a, b, q).map((v, n) => (n === 2 ? v + high * Math.sin(Math.PI * q) : v)); });
      const shelf = [sx, STORE_AT[1], SHELF[2] + 0.02]; // on top of the store, so the word below stays readable
      const line = hop([lx - 0.3, ly - 0.15, 0.32], shelf, 0.9).concat(hop(shelf, [ex, ey, 0.32], 0.6));
      const upto = line.slice(0, Math.max(2, Math.round(recalled * line.length)));
      wire(upto, "#fff", 6, 0.9);
      wire(upto, sky, 3.2);
    }
    of = "kept";
    during(2, 2, 20);
    standing(memoryBoard(spot((read + (read >= 8.7 ? 0.3 : 0)) / 9, 90) * 9), SHOW_X, BOARD_Y, 1, SHOW_W);

    // ---- Four ----
    origin = L.spots[3];
    shown = focus[3];
    of = "messy";
    during(3, 0, 3);
    laid(RAW, -3.65, 0.55, 1);
    of = "fixed";
    during(3, 1.4, 20);
    standing(parts.codes[3](code(3, [[2, 3, 0], [3, 3.9, 1], [3.9, 4.8, 2], [4.8, 5.7, 3], [5.9, 7.4, 4], [7.9, 10.2, 5]], [[0.8, 2.6, 0, 5], [7.5, 8, 5, 6]])), CODE_X, BOARD_Y, 1, CODE_W);
    of = null;
    during(3, 2, 7.6);
    const rolling = clamp(four - 2, 0, 5.2);
    add({ m: belt((Math.round(rolling * 30) / 30 * 2.4) % 15), x: 0.85, y: -0.5, shadow: true });
    GATES.forEach(([x, ], i) => {
      [-1, 1].forEach((s) => add({ m: SIDE, x: x + s * 0.5, y: -0.06, z: 0 }));
      add({ m: LINTEL[i], x, y: -0.06, z: 0.72 });
    });
    times(7, (i) => {
      const q = (four - 2.2 - i * 0.55) / 2.6;
      if (q <= 0 || q >= 1) return;
      const x = lerp(-1.85, 3.5, q);
      const clean = x > GATES[1][0];
      const repeated = i === 1 || i === 4; // a second copy of the row before it
      const fall = repeated ? seg(x, GATES[1][0] - 0.1, GATES[1][0] + 0.5) : 0;
      if (fall < 1) add({ m: ROW[clean ? 1 : 0][i % 3], x, y: -0.5 - fall * 0.1, z: 0.12 + fall * 0.5, o: Math.min(1, q * 8, (1 - q) * 8) * (1 - fall) });
    });
    of = "feeds";
    during(3, 6.2, 20);
    PLOT_X.forEach((x, i) => add({ m: parts.plots[i](spot((four - 6.6 - i * 0.35) / 1.2, 30)), x, y: 1.12, shadow: true }));
    of = "fair";
    during(3, 7.6, 20);
    standing(checkBoard(clamp(Math.round((four - 7.9) / 0.75 * 20) / 20, 0, 3)), SHOW_X, BOARD_Y, 1, SHOW_W);
    return nodes;
  }

  window.careerFilm.play({
    STARTS, DURATIONS, TOTAL, WHOLE, STILLS, arrange, scene,
    TRAVEL: 1.7, OPENING: 2.4, ANSWER: WHOLE + 2.2, TRIM: true, CLEAR: true, STEADY: true,
    // The line of code at work, in words large enough for a phone.
    SAY: [[0, "counts = Counter()"], [4.5, "counts[call] += 1"], [6.9, "Boruta(kind ~ ., data = counts)"], [8.9, "train(kind ~ ., data = useful)"],
      [12.4, "def block(x):"], [15.6, "y = relu(conv(x))"], [16.9, "return relu(x + y)"], [18.1, "line = network(scan)"], [20.2, "learn(line, expert)"],
      [23.8, "for word in sentence:"], [25.3, "state = rnn(word, state)"], [26.8, "memory.write(state)"], [30.7, "found = memory.read(state)"], [32.1, "guess = output(state, found)"],
      [35.2, "rows = extract(source)"], [38.2, "rows = drop_repeats(rows)"], [39.1, "rows = fill_gaps(rows)"], [40, "rows = same_format(rows)"], [41.1, "load(rows, models)"], [43.1, "compare(old, new, runs)"], [WHOLE + 1, "\u00a0"]],
    parts: () => ({ codes: CODE.map(screen), ways: times(4, () => way()), plots: times(3, plot) }),
    GROUPED: [["watched", "counted", "shuffled", "named"], ["opened", "jump", "closer"], ["reads", "writes", "found", "kept"], ["messy", "fixed", "feeds", "fair"]],
    CLOSING: ["security", "imaging", "language", "data"],
    // When each one comes and goes, so one or two are in view at a time.
    LABELS: [
      ["security", 48.6], ["imaging", 48.8], ["language", 49], ["data", 49.2],
      ["watched", 1, 3.9], ["counted", 4.3, 6.4], ["shuffled", 6.9, 8.3], ["named", 9, 12.1],
      ["opened", 13.7, 15], ["jump", 15.5, 18], ["closer", 18.6, 23.5],
      ["reads", 25.2, 26.1], ["writes", 26.5, 29.6], ["found", 30.8, 32.6], ["kept", 32.9, 34.9],
      ["messy", 36.4, 38], ["fixed", 38.2, 41], ["feeds", 41.5, 43.2], ["fair", 43.4, 46.9],
    ],
  });
})();
