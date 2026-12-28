(function () {
  // How a brain computer interface works, in five stages on one long strip. The
  // camera moves along it from stage to stage. The drawing is a function of time,
  // so any moment can be shown. Every signal, result and command is made up.

  const STARTS = [0, 7.4, 12.8, 23.6, 28.6];
  const TOTAL = 35;

  // Navy and periwinkle come from the page's cover. Navy is always the
  // electrical signal, and the periwinkles are always blood oxygen.
  const [INK, MUTED, RULE, SOFT] = ["#0a0a0a", "#5a6066", "#d9dde2", "#f1f3f6"];
  const [NAVY, PERI, PALE] = ["#002f4e", "#6a79ca", "#a9b4ec"];
  const [OXY, DEOXY] = [PERI, "#9aa4b5"];

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, p) => a + (b - a) * p;
  const ease = (p) => p * p * (3 - 2 * p);
  const seg = (t, from, to) => ease(clamp((t - from) / (to - from), 0, 1));
  const range = (n, fn) => Array.from({ length: n }, (_, i) => fn(i));
  const noise = (n) => { const v = Math.sin(n * 127.1 + 11.7) * 43758.5453; return (v - Math.floor(v)) * 2 - 1; };

  // ---- Signals, for u from 0 to 1 ----
  const eeg = (channel, u) => {
    const s = u * 46 + channel * 9.3;
    const swell = 0.62 + 0.38 * Math.sin(s * 0.21 + channel * 2);
    return 0.5 * swell * Math.sin(s * 1.9) + 0.22 * Math.sin(s * 3.7 + channel) + 0.16 * Math.sin(s * 0.8 + channel * 3);
  };
  const jitter = (channel, u) => {
    const n = u * 210;
    const i = Math.floor(n);
    return lerp(noise(i + channel * 311), noise(i + 1 + channel * 311), n - i);
  };
  const blink = (u) => Math.exp(-(((u - 0.62) / 0.028) ** 2));
  const rise = (u) => ease(clamp((u - 0.18) / 0.36, 0, 1)) * (1 - 0.75 * ease(clamp((u - 0.66) / 0.34, 0, 1)));
  const blood = (kind, u) => (kind ? -0.36 * rise(u - 0.03) - 0.12 : rise(u) * 0.95 - 0.2);

  // The 10 to 20 positions seen from above, nose up.
  const ELECTRODES = [[-0.28, -0.82], [0.28, -0.82], [-0.7, -0.5], [-0.36, -0.44], [0, -0.42], [0.36, -0.44], [0.7, -0.5], [-0.86, 0], [0.86, 0], [-0.7, 0.5], [-0.36, 0.44], [0, 0.42], [0.36, 0.44], [0.7, 0.5], [-0.28, 0.82], [0.28, 0.82]];
  const MOTOR = [["C3", -0.43, 0], ["Cz", 0, 0], ["C4", 0.43, 0]];

  document.querySelectorAll("[data-signal-film]").forEach((film) => {
    const find = (name) => film.querySelector("[data-" + name + "]");
    const stage = find("stage");
    const canvas = find("canvas");
    const c = canvas.getContext("2d");
    const [toggle, position, answer] = ["toggle", "position", "answer"].map(find);
    const ticks = Array.from(film.querySelectorAll("[data-tick]"));
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const family = getComputedStyle(stage).fontFamily;

    let W = 1;
    let H = 1;
    let narrow = false;
    let density = 1;
    let time = 0;
    let playing = false;
    let visible = false;
    let started = false;
    let step = -1;
    let frame = null;
    let last = 0;

    // ---- Drawing tools ----
    function fade(alpha, fn) {
      if (alpha <= 0.003) return;
      c.save();
      c.globalAlpha *= Math.min(1, alpha);
      fn();
      c.restore();
    }
    function at(x, y, scale, fn) {
      c.save();
      c.translate(x, y);
      c.scale(scale, scale);
      fn();
      c.restore();
    }
    function path(points, color, size, dash) {
      if (points.length < 2) return;
      c.beginPath();
      points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
      c.setLineDash(dash || []);
      c.lineWidth = size;
      c.strokeStyle = color;
      c.stroke();
      c.setLineDash([]);
    }
    function shape(points, color) {
      c.beginPath();
      points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
      c.closePath();
      c.fillStyle = color;
      c.fill();
    }
    function dot(x, y, r, fill, stroke, size) {
      c.beginPath();
      c.arc(x, y, Math.max(0, r), 0, Math.PI * 2);
      if (fill) { c.fillStyle = fill; c.fill(); }
      if (stroke) { c.lineWidth = size || 1; c.strokeStyle = stroke; c.stroke(); }
    }
    function box(x, y, w, h, r, fill, stroke, size, dash) {
      c.beginPath();
      c.roundRect(x, y, Math.max(0, w), Math.max(0, h), Math.min(r, Math.max(0, w) / 2, Math.max(0, h) / 2));
      if (fill) { c.fillStyle = fill; c.fill(); }
      if (stroke) {
        c.setLineDash(dash || []);
        c.lineWidth = size || 1;
        c.strokeStyle = stroke;
        c.stroke();
        c.setLineDash([]);
      }
    }
    // Text keeps its size at every width, and wraps when it is given a room.
    // Returns the y of the next line.
    function text(words, x, y, { bold, color, align, room, size } = {}) {
      c.font = (bold ? 600 : 400) + " " + (size || (narrow ? 14 : 13.6)) + "px " + family;
      c.fillStyle = color || INK;
      c.textAlign = align || "left";
      c.textBaseline = "alphabetic";
      const lines = [];
      words.split(" ").forEach((word) => {
        const line = lines.length ? lines[lines.length - 1] + " " + word : word;
        if (lines.length && (!room || c.measureText(line).width <= room)) lines[lines.length - 1] = line;
        else lines.push(word);
      });
      lines.forEach((line, i) => c.fillText(line, x, y + i * 18));
      return y + lines.length * 18;
    }
    function arrow(x1, y1, x2, y2, p, color) {
      const [x, y] = [lerp(x1, x2, p), lerp(y1, y2, p)];
      if (p <= 0) return;
      path([[x1, y1], [x, y]], color || MUTED, 1.25);
      head(x, y, Math.atan2(y2 - y1, x2 - x1), color || MUTED);
    }
    function head(x, y, angle, color) {
      const wing = (turn) => [x - 6 * Math.cos(angle + turn), y - 6 * Math.sin(angle + turn)];
      path([wing(0.5), [x, y], wing(-0.5)], color, 1.25);
    }
    // A line around corners, drawn up to p of its length, with a head once it arrives.
    // Dashes are stretched a little so that both ends are solid.
    function route(corners, p, color, size, dashed) {
      if (p <= 0) return;
      const points = corners.flatMap(([x, y], i) => {
        if (!i || i === corners.length - 1) return [[x, y]];
        const toward = ([a, b]) => { const far = Math.hypot(a - x, b - y); const near = Math.min(6, far / 2) / (far || 1); return [lerp(x, a, near), lerp(y, b, near)]; };
        const [from, to] = [toward(corners[i - 1]), toward(corners[i + 1])];
        return range(7, (k) => [0, 1].map((n) => lerp(lerp(from[n], [x, y][n], k / 6), lerp([x, y][n], to[n], k / 6), k / 6)));
      });
      const lengths = points.slice(1).map(([x, y], i) => Math.hypot(x - points[i][0], y - points[i][1]));
      const whole = lengths.reduce((sum, length) => sum + length, 0);
      const stretch = whole / (Math.round((whole - 6) / 10) * 10 + 6);
      let left = whole * p;
      const drawn = [points[0]];
      lengths.forEach((length, i) => {
        if (left <= 0 || !length) return;
        const part = Math.min(1, left / length);
        drawn.push([lerp(points[i][0], points[i + 1][0], part), lerp(points[i][1], points[i + 1][1], part)]);
        left -= length;
      });
      path(drawn, color, size, dashed && [6 * stretch, 4 * stretch]);
      const [[x1, y1], [x2, y2]] = corners.slice(-2);
      if (p === 1) head(x2, y2, Math.atan2(y2 - y1, x2 - x1), color);
    }
    // One trace, drawn up to p of its width.
    function trace(x, y, w, tall, value, color, size, p, dash) {
      const n = Math.max(2, Math.ceil(w * clamp(p, 0, 1)));
      path(range(n, (i) => [x + i, y - value(i / w) * tall]), color, size, dash);
    }

    // ---- People. Drawn from the side, 120 units tall, standing on y = 0. ----
    const limb = (points, color, size) => path(points, color, size);
    function face(x, y, skin, hair, style, cap) {
      limb([[x - 1, y + 8], [x - 2, y + 18]], skin, 6);
      dot(x, y, 10.5, skin);
      shape([[x + 9.5, y - 2], [x + 13, y + 2.5], [x + 9, y + 3.5]], skin);
      c.beginPath();
      c.arc(x - 1, y - 1, 11.5, Math.PI * 0.62, Math.PI * 1.78);
      c.quadraticCurveTo(x - 1, y - 4, x - 4, y + 8);
      c.fillStyle = hair;
      c.fill();
      if (style === "bun") dot(x - 12, y - 5, 5, hair);
      if (!cap) return;
      c.beginPath();
      c.arc(x - 1, y - 1, 13, Math.PI * 0.86, Math.PI * 1.88);
      c.closePath();
      c.fillStyle = "#e9edf5";
      c.fill();
      c.lineWidth = 1;
      c.strokeStyle = NAVY;
      c.stroke();
      range(5, (i) => { const a = Math.PI * (0.98 + i * 0.2); dot(x - 1 + 13 * Math.cos(a), y - 1 + 13 * Math.sin(a), 1.9, NAVY); });
    }
    function chair() {
      path([[-27, -86], [-21, -46], [22, -46], [33, -14], [45, -12]], "#7d868f", 3);
      path([[-27, -86], [-36, -87]], "#7d868f", 3);
      path([[-20, -46], [-8, -26], [31, -22]], "#7d868f", 2.5);
      dot(30, -8, 8, "#fff", "#50585f", 2.5);
    }
    function wheel() {
      range(8, (i) => { const a = (i * Math.PI) / 4; path([[-9, -26], [-9 + 25 * Math.cos(a), -26 + 25 * Math.sin(a)]], "#b9c0c7", 0.9); });
      dot(-9, -26, 25, null, "#50585f", 3);
      dot(-9, -26, 3, "#50585f");
    }
    function wheelchairUser() {
      chair();
      limb([[-10, -53], [22, -53], [33, -20]], "#3f4a55", 13);
      limb([[33, -17], [43, -16]], "#22292f", 7);
      limb([[-10, -57], [-7, -80]], NAVY, 21);
      face(-3, -106, "#a9745a", "#241d1b", "", true);
      wheel();
      path([[25, -50], [25, -65]], "#7d868f", 3);
      dot(25, -67, 2.6, "#22292f");
      limb([[-7, -83], [2, -66]], "#0b4066", 8);
      limb([[2, -66], [23, -67]], "#a9745a", 6);
    }
    function olderWoman(cap) {
      path([[25, 0], [23, -52], [17, -54]], "#8a6a4d", 2.6);
      limb([[-4, -44], [-5, -4]], "#4d5660", 10);
      limb([[4, -44], [6, -4]], "#5c6671", 10);
      limb([[-6, -2], [2, -2]], "#22292f", 6);
      limb([[5, -2], [13, -2]], "#22292f", 6);
      limb([[-1, -46], [1, -78]], PERI, 22);
      face(6, -104, "#d9ab8b", "#d5d8dc", "bun", cap);
      limb([[2, -82], [6, -64], [20, -55]], "#5564b4", 7.5);
      dot(21, -55, 3.4, "#d9ab8b");
    }
    function manWithProsthesis(cap) {
      limb([[-4, -48], [-6, -26], [-7, -5]], "#4d5660", 11);
      limb([[-8, -2], [2, -2]], "#22292f", 6);
      limb([[4, -48], [7, -30]], "#5c6671", 11);
      path([[7, -27], [8, -5]], "#98a1aa", 3.4);
      limb([[7, -2], [17, -2]], "#22292f", 6);
      limb([[0, -52], [0, -84]], "#8b95a1", 22);
      face(3, -111, "#7b5140", "#1d1816", "", cap);
      limb([[0, -87], [-7, -68], [1, -52]], "#727d8a", 7.5);
      dot(1, -50, 3.4, "#7b5140");
    }

    // ---- Sensors ----
    function scalp(x, y, r, p) {
      shape([[x - r * 0.16, y - r * 0.97], [x, y - r * 1.17], [x + r * 0.16, y - r * 0.97]], "#c9ced4");
      box(x - r * 1.09, y - r * 0.2, r * 0.16, r * 0.4, 6, "#c9ced4");
      box(x + r * 0.93, y - r * 0.2, r * 0.16, r * 0.4, 6, "#c9ced4");
      dot(x, y, r, SOFT, "#9da5ad", 1.4);
      ELECTRODES.forEach(([a, b], i) => fade(seg(p, i * 0.03, i * 0.03 + 0.3), () => dot(x + a * r, y + b * r, r * 0.055, "#fff", "#7d868f", 1.2)));
      MOTOR.forEach(([, a, b]) => fade(seg(p, 0.5, 0.8), () => dot(x + a * r, y + b * r, r * 0.095, NAVY)));
    }
    // A slice through the head under one light source and one detector.
    function slice(x, y, w, h, p, t) {
      const bend = (u) => Math.pow(u * 2 - 1, 2) * h * 0.16;
      const layer = (from, to, color) => shape([...range(25, (i) => [x + (w * i) / 24, y + from * h + bend(i / 24)]), ...range(25, (i) => [x + w - (w * i) / 24, y + to * h + bend(1 - i / 24)])], color);
      layer(0.16, 0.29, "#ecd9cb");
      layer(0.29, 0.44, "#e4e6e4");
      layer(0.44, 0.84, "#efe3e6");
      const [a, b] = [0.24, 0.76];
      const top = y + 0.16 * h + bend(a);
      const way = (deep, u) => [x + lerp(a, b, u) * w, top + Math.sin(u * Math.PI) ** 0.8 * deep * h];
      [0.3, 0.4, 0.5].forEach((deep, k) => {
        path(range(31, (i) => way(deep, (i / 30) * seg(p, 0.2, 0.9))), k === 1 ? PERI : PALE, k === 1 ? 2 : 1.2);
        if (p > 0.9) range(2, (i) => { const u = (t * 0.45 + i * 0.5 + k * 0.17) % 1; const [px, py] = way(deep, u); dot(px, py, 2.1, PERI); });
      });
      box(x + a * w - 8, top - 15, 16, 15, 3, PERI);
      box(x + b * w - 8, top - 15, 16, 15, 3, "#fff", PERI, 2);
    }

    // The rows that stages one and two share, so the signals line up.
    const rowTop = (i) => 34 + i * (narrow ? 222 : 246);
    const rowRoom = () => (narrow ? 204 : 226);

    // ---- Stage one. People, and two ways to record. ----
    function recording(t) {
      const zoom = seg(t, 1.35, 2.35);
      const shown = Math.min(seg(t, 0, 0.6), 1 - seg(t, 1.6, 2.3));
      if (shown > 0) {
        const size = narrow ? W / 300 : Math.min(2.1, W / 390);
        const ground = H * 0.68;
        const gap = narrow ? W * 0.31 : 128 * size * 0.92;
        const focus = [W / 2 - 3 * size, ground - 106 * size];
        c.save();
        c.translate(lerp(0, W / 2 - focus[0], zoom), lerp(0, H / 2 - focus[1], zoom));
        c.translate(focus[0], focus[1]);
        c.scale(1 + zoom * 2.2, 1 + zoom * 2.2);
        c.translate(-focus[0], -focus[1]);
        path([[W * 0.04, ground + 1], [W * 0.96, ground + 1]], RULE, 1.2);
        at(W / 2 - gap, ground, size, () => olderWoman());
        at(W / 2, ground, size, wheelchairUser);
        at(W / 2 + gap, ground, size, () => manWithProsthesis());
        c.restore();
        // A white sheet fades them, so no part shows through another.
        fade(1 - shown, () => box(0, 0, W, H, 0, "#fff"));
      }
      const wide = narrow ? W * 0.36 : W * 0.3;
      const from = narrow ? W * 0.45 : W * 0.4;
      const room = W - from;
      fade(seg(t, 2.1, 2.6) * (1 - 0.65 * seg(t, 4.3, 4.7) * (1 - seg(t, 6.6, 7))), () => {
        const top = rowTop(0);
        text("EEG", 0, top - 14, { bold: true });
        text("electrical activity", 36, top - 14, { color: MUTED });
        const r = Math.min(wide * 0.46, rowRoom() * 0.36);
        scalp(wide / 2, top + rowRoom() * 0.47, r, seg(t, 2.1, 3.1));
        MOTOR.forEach(([name], i) => {
          const y = top + rowRoom() * (0.18 + i * 0.29);
          text(name, from - 8, y + 5, { align: "right", color: MUTED });
          trace(from, y, room, 25, (u) => eeg(i, u) + jitter(i, u) * 0.28, NAVY, 1.3, (t - 2.8 - i * 0.12) / 1.4);
        });
      });
      fade(seg(t, 4.4, 4.8), () => {
        const top = rowTop(1);
        const room2 = rowRoom();
        text("fNIRS", 0, top - 14, { bold: true });
        text("light that follows blood oxygen", 48, top - 14, { color: MUTED });
        slice(0, top + room2 * 0.12, wide, room2 * 0.56, seg(t, 4.5, 5.4), t);
        text("light in", wide * 0.24, top + room2 * 0.12 + 2, { align: "center", color: MUTED});
        text("light out", wide * 0.76, top + room2 * 0.12 + 2, { align: "center", color: MUTED });
        const y = top + room2 * 0.46;
        path([[from, y], [W, y]], RULE, 1);
        const p = (t - 5.1) / 1.3;
        trace(from, y, room, room2 * 0.3, (u) => blood(0, u) + jitter(5, u * 0.3) * 0.05, OXY, 2.2, p);
        trace(from, y, room, room2 * 0.3, (u) => blood(1, u) + jitter(6, u * 0.3) * 0.04, DEOXY, 2.2, p, [6, 4]);
        fade(seg(t, 5.9, 6.3), () => {
          const names = top + room2 * 0.76;
          path([[from, names - 4], [from + 22, names - 4]], OXY, 2.2);
          text("oxygenated haemoglobin, HbO", from + 28, names, { room: room - 28 });
          const next = names + (narrow ? 36 : 21);
          path([[from, next - 4], [from + 22, next - 4]], DEOXY, 2.2, [6, 4]);
          text("deoxygenated haemoglobin, HbR", from + 28, next, { room: room - 28 });
        });
      });
      fade(seg(t, 6.6, 7), () => text(narrow ? "ECoG and implanted electrodes are invasive." : "The chapter also covers invasive methods, such as ECoG and electrodes inside the brain.", 0, H - 6, { color: MUTED, size: W < 330 ? 13 : 0 }));
    }

    // ---- Stage two. Noise goes down, and features come out. ----
    function processing(t) {
      const passes = [seg(t, 8.3, 9.6), seg(t, 9.8, 10.8)];
      const out = (i) => seg(t, 10.9 + i * 0.6, 11.5 + i * 0.6);
      const now = t < 9.7 ? 0 : t < 10.85 ? 1 : 2;
      const w = narrow ? W : W * 0.54;
      const names = ["Filtering", narrow ? "Artefacts" : "Artefact reduction", narrow ? "Features" : "Feature extraction"];
      let x = 0;
      names.forEach((name, i) => {
        text(name, x, 14, { bold: true, color: i <= now ? INK : "#8c939a" });
        x += c.measureText(name).width + 12;
        if (i < 2) { path([[x, 9.5], [x + 14, 9.5]], "#8c939a", 1.2); head(x + 15, 9.5, 0, "#8c939a"); }
        x += 28;
      });
      text(["Keeps the useful frequencies and drops others", "Reduces blink and movement artefacts", "Sums up each signal in a few values"][now], 0, 34, { color: MUTED });
      const cleaned = (u) => [u < passes[0] ? 0 : 1, u < passes[1] ? 0.14 : 1];
      const tall = narrow ? 0.5 : 1;
      const rows = [0, 1].map((i) => rowTop(i) + (i ? 12 : 26));
      const room = rowRoom() - 32;
      rows.forEach((top, row) => {
        text(row ? "fNIRS" : "EEG", 0, top + 8, { bold: true });
        if (row) {
          const y = top + room * (narrow ? 0.34 : 0.56);
          path([[0, y], [w, y]], RULE, 1);
          [0, 1].forEach((kind) => trace(0, y, w, room * (narrow ? 0.24 : 0.36), (u) => {
            const [rough, moved] = cleaned(u);
            return blood(kind, u) + rough * (0.13 * Math.sin(u * 130 + kind) + 0.08 * jitter(8 + kind, u)) + moved * blink(u) * (kind ? -0.5 : 0.62) + 0.03 * jitter(3 + kind, u * 0.4);
          }, kind ? DEOXY : OXY, 2, 1, kind ? [6, 4] : null));
        } else ["C3", "C4"].forEach((name, i) => {
          const y = top + room * (narrow ? 0.24 + i * 0.24 : 0.34 + i * 0.42);
          text(name, 0, y + 5, { color: MUTED });
          trace(28, y, w - 28, narrow ? 17 : 27, (u) => {
            const [rough, moved] = cleaned(u);
            return eeg(i * 2, u) * (i ? 0.55 : 0.95) + jitter(i, u) * (0.1 + rough * 0.75) + rough * 0.3 * Math.sin(u * 5 + i) + moved * blink(u) * 1.5;
          }, NAVY, 1.3, 1);
        });
      });
      passes.forEach((p) => { if (p > 0 && p < 1) path([[p * w, rows[0] - 2], [p * w, rows[1] + room * (narrow ? 0.5 : 1)]], PERI, 1.4); });

      // The features of each signal stay apart, since each has its own system.
      const bars = [
        [["8–12 Hz", 0.9, 0.42], ["13–30 Hz", 0.6, 0.4]],
        [["HbO", 0.82, 0.62], ["HbR", -0.34, -0.26]],
      ];
      rows.forEach((top, row) => {
        const left = narrow ? 0 : W * 0.59;
        const wideBars = narrow ? W * 0.5 : W * 0.24;
        const base = narrow ? top + room * (row ? 0.86 : 0.9) : top + room * (row ? 0.66 : 0.78);
        const high = narrow ? room * 0.25 : room * 0.46;
        const p = out(row);
        fade(p, () => {
          if (!narrow) text(row ? "Size and slope of change" : "Band power, C3 and C4", left, top + 8, { color: MUTED });
          path([[left, base], [left + wideBars, base]], "#b4bbc2", 1.2);
          bars[row].forEach(([name, ...values], g) => {
            const middle = left + wideBars * (0.25 + g * 0.5);
            values.forEach((v, i) => box(middle + (i ? 3 : -23), v > 0 ? base - v * high * p : base, 20, Math.abs(v) * high * p, 0, row ? (g ? DEOXY : OXY) : i ? "#5c7d95" : NAVY));
            text(name, middle, base + (row && g ? high * 0.34 + 17 : 17), { align: "center", color: MUTED });
          });
          const cell = narrow ? Math.min(21, W * 0.062) : 17;
          const start = narrow ? W - cell * 6 : W - cell * 4;
          const shades = row ? [0.9, 0.62, 0.35, 0.25] : [0.95, 0.42, 0.7, 0.4];
          const y = base - cell * 1.6;
          arrow(left + wideBars + 8, y + cell / 2, start - 8, y + cell / 2, seg(t, 11.4 + row * 0.6, 11.7 + row * 0.6));
          fade(seg(t, 11.6 + row * 0.6, 11.9 + row * 0.6), () => {
            shades.forEach((shade, i) => {
              box(start + i * cell, y, cell, cell, 0, "#fff");
              fade(shade, () => box(start + i * cell, y, cell, cell, 0, row ? (i > 1 ? DEOXY : OXY) : NAVY));
              box(start + i * cell, y, cell, cell, 0, null, "#fff", 1.5);
            });
            text("Features", start, y + cell + 17, { color: MUTED });
          });
        });
      });
    }

    // ---- Stage three. Each model has the main space to itself, then moves up
    // into the overview. After that, one made up example of a careful decision. ----
    const KINDS = [["Left hand", NAVY], ["Right hand", PERI], ["Rest", "#9aa1a8"]];
    function mark(kind, x, y, r) {
      if (kind === 0) dot(x, y, r, NAVY);
      else if (kind === 1) box(x - r * 0.9, y - r * 0.9, r * 1.8, r * 1.8, 0, PERI);
      else dot(x, y, r * 0.8, "#fff", "#7d858d", Math.max(1.2, r * 0.45));
    }
    function vectorMachine(x, y, w, h, p, r) {
      const centers = [[0.22, 0.7], [0.78, 0.7], [0.5, 0.17]];
      centers.forEach(([a, b], kind) => range(8, (i) => {
        const [dx, dy] = [noise(i * 3 + kind * 41) * 0.14, noise(i * 7 + kind * 23) * 0.15];
        fade(seg(p, i * 0.03, i * 0.03 + 0.12), () => mark(kind, x + (a + dx) * w, y + (b + dy) * h, r));
      }));
      const drawn = seg(p, 0.38, 0.65);
      [[0.5, 1], [0.04, 0.2], [0.96, 0.2]].forEach(([a, b]) => path([[x + 0.5 * w, y + 0.52 * h], [x + lerp(0.5, a, drawn) * w, y + lerp(0.52, b, drawn) * h]], INK, 1.5));
      // A new signal lands on the left hand side of the boundary.
      const lands = seg(p, 0.72, 0.92);
      fade(lands, () => {
        const [nx, ny] = [x + lerp(0.46, 0.33, lands) * w, y + lerp(0.36, 0.66, lands) * h];
        dot(nx, ny, r * 1.15, NAVY);
        dot(nx, ny, r * 2.1, null, INK, 1.3);
      });
    }
    function forest(x, y, w, h, p, r) {
      [[0, 1, 0], [0, 0, 0], [1, 0, 2]].forEach(([first, second, vote], k) => {
        const middle = x + w * (0.17 + k * 0.33);
        const spot = (level, i) => [middle + (i - (2 ** level - 1) / 2) * w * 0.079 * (level === 1 ? 2 : 1), y + h * (0.06 + level * 0.32)];
        const walk = seg(p, 0.2 + k * 0.16, 0.44 + k * 0.16);
        [1, 2].forEach((level) => range(2 ** level, (i) => path([spot(level - 1, i >> 1), spot(level, i)], "#c3c9cf", 1.3)));
        const way = [spot(0, 0), spot(1, first), spot(2, first * 2 + second)];
        const part = (a, b, q) => path([a, [lerp(a[0], b[0], q), lerp(a[1], b[1], q)]], NAVY, 2.2);
        if (walk > 0) part(way[0], way[1], clamp(walk * 2, 0, 1));
        if (walk > 0.5) part(way[1], way[2], walk * 2 - 1);
        [0, 1, 2].forEach((level) => range(2 ** level, (i) => dot(...spot(level, i), r * 0.75, "#fff", "#8b939b", 1.3)));
        fade(seg(p, 0.42 + k * 0.16, 0.5 + k * 0.16), () => mark(vote, way[2][0], y + h * 0.92, r * 1.4));
      });
    }
    function network(x, y, w, h, p, r) {
      const [a, b] = [w * 0.4, w * 0.27];
      const middle = y + h * 0.5;
      trace(x, middle, a, h * 0.22, (u) => eeg(1, u * 0.55), NAVY, 1.4, 1);
      const slide = seg(p, 0.12, 0.62);
      const pane = w * 0.09;
      box(x + slide * (a - pane), middle - h * 0.33, pane, h * 0.66, 2, null, PERI, 1.8);
      range(3, (k) => range(6, (i) => {
        const [cw, left, top] = [b / 6, x + w * 0.46 + (b / 6) * i, y + h * (0.14 + k * 0.26)];
        box(left, top, cw - 1.5, h * 0.2, 0, "#e9ecf1");
        fade(seg(slide, i / 6, i / 6 + 0.1) * (0.2 + 0.8 * Math.abs(noise(k * 11 + i * 5))), () => box(left, top, cw - 1.5, h * 0.2, 0, NAVY));
      }));
      const [from, to] = [x + w * 0.75, x + w * 0.94];
      const spot = (i) => y + h * (0.24 + i * 0.26);
      const won = seg(p, 0.7, 0.88);
      range(3, (i) => range(3, (k) => path([[from, spot(i)], [to, spot(k)]], "#dfe3e7", 1)));
      fade(won, () => range(3, (i) => path([[from, spot(i)], [to, spot(0)]], NAVY, 1.5)));
      range(3, (i) => mark(i, to, spot(i), i ? r : lerp(r, r * 1.6, won)));
    }
    const MODELS = [
      ["SVM", "Support vector machine", "Finds the boundary that best separates the groups. It uses the features.", vectorMachine, 13.3],
      ["Random forest", "Random forest", "Each tree votes and the majority wins. Here two of three say left. It uses the features too.", forest, 15.8],
      ["CNN", "Convolutional neural network", "Slides small filters along the signal and learns its own features.", network, 18.3],
    ];
    function decoding(t) {
      const [small, tall] = narrow ? [W * 0.29, 78] : [W * 0.25, 100];
      const main = narrow ? [W * 0.06, 168, W * 0.88, 190] : [0, 196, W * 0.52, 240];
      const under = tall + 48;
      fade(seg(t, 13, 13.5), () => {
        path([[0, under], [W, under]], RULE, 1);
        if (!narrow) return;
        fade(1 - seg(t, 15.5, 15.9), () => text("Three alternative models", 0, 14, { color: MUTED }));
      });
      if (!narrow) fade(seg(t, 13, 13.5) * (1 - seg(t, 15.5, 15.9)), () => text("Three alternative models, looked at one by one", 0, 14, { color: MUTED }));
      MODELS.forEach(([short, name, line, drawing, from], i) => {
        const moved = seg(t, from + 2.3, from + 2.75);
        const slot = [i * (W - small) / 2, 4, small, tall];
        const [x, y, w, h] = main.map((v, k) => lerp(v, slot[k], moved));
        fade(seg(t, from, from + 0.35), () => {
          drawing(x, y, w, h, clamp((t - from - 0.1) / 1.9, 0, 1), lerp(4.6, narrow ? 2.1 : 2.8, moved));
          if (!i) fade(seg(t, from + 0.5, from + 0.9) * (1 - seg(t, from + 2.2, from + 2.35)), () => {
            text("left hand", x + w * 0.22, y + h, { align: "center", color: MUTED });
            text("right hand", x + w * 0.78, y + h, { align: "center", color: MUTED });
            text("rest", x + w * 0.68, y + h * 0.18, { color: MUTED });
          });
          fade(moved, () => text(short, slot[0] + small / 2, tall + 28, { bold: true, align: "center" }));
          fade(1 - seg(t, from + 2.2, from + 2.45), () => {
            const [left, top, room] = narrow ? [0, 396, W] : [W * 0.59, 276, W * 0.41];
            const next = text(name, left, top, { bold: true, room });
            text(line, left, next + 6, { color: MUTED, room });
          });
        });
      });

      const top = under + 30;
      fade(seg(t, 20.9, 21.3), () => {
        text("An illustrative decision", 0, top, { bold: true });
        text("Illustrative scores, not study results", 0, top + 20, { color: MUTED });
      });
      const cards = [["Confident", [0.86, 0.3, 0.2], 21.3], ["Not sure", [0.42, 0.38, 0.33], 22.4]];
      cards.forEach(([name, values, from], k) => {
        const gap = narrow ? 22 : W * 0.08;
        const w = (W - gap) / 2;
        const x = k * (w + gap);
        const y = top + 58;
        const names = narrow ? 0 : 80;
        const line = narrow ? 40 : 32;
        fade(seg(t, from - 0.2, from + 0.2), () => {
          text(name, x, y, { bold: true });
          KINDS.forEach(([kind, color], i) => {
            const by = y + (narrow ? 32 : 18) + i * line;
            text(kind, x, narrow ? by - 5 : by + 11);
            const thick = narrow ? 9 : 13;
            box(x + names, by, w - names, thick, 0, "#eceff2");
            box(x + names, by, (w - names) * values[i] * seg(t, from, from + 0.6), thick, 0, color);
          });
          const limit = x + names + (w - names) * 0.65;
          const end = y + (narrow ? 32 : 18) + line * 2 + 18;
          path([[limit, y + (narrow ? 14 : 10)], [limit, end]], INK, 1.2, [3, 3]);
          text("needed to act", Math.min(limit, x + w - 46), end + 17, { align: "center", color: MUTED });
          const cy = end + 50;
          fade(seg(t, from + 0.6, from + 0.9), () => {
            if (k) {
              path([[x + 4, cy - 10], [x + 4, cy + 1]], MUTED, 3.2);
              path([[x + 12, cy - 10], [x + 12, cy + 1]], MUTED, 3.2);
              text(narrow ? "No command" : "No command is sent", x + 24, cy, { bold: true });
            } else {
              path([[x + 16, cy + 2], [x + 16, cy - 6], [x + 2, cy - 6]], NAVY, 2);
              head(x + 1, cy - 6, Math.PI, NAVY);
              text(narrow ? "Turn left" : "The wheelchair turns left", x + 24, cy, { bold: true });
            }
          });
        });
      });
    }

    // ---- Stage four. Three uses of an interface that reads the brain, then two
    // related technologies that are not one in the usual sense. ----
    const USES = [
      ["Mobility", "A wheelchair turns left", (w, h, p) => {
        // Seen from above, so the turn is easy to see.
        const [x, y] = [w * 0.62, h * 0.84];
        const spot = (u) => (u < 0.4 ? [x, lerp(y, h * 0.42, u / 0.4), 0] : [x - Math.sin(((u - 0.4) / 0.6) * Math.PI / 2) * w * 0.26, h * 0.42 - (1 - Math.cos(((u - 0.4) / 0.6) * Math.PI / 2)) * h * 0.16, -((u - 0.4) / 0.6) * Math.PI / 2]);
        path(range(41, (i) => spot(i / 40).slice(0, 2)), PALE, 2, [5, 4]);
        const [cx, cy, angle] = spot(p);
        c.save();
        c.translate(cx, cy);
        c.rotate(angle);
        const s = h / 130;
        c.scale(s, s);
        box(-22, -13, 7, 32, 3, "#50585f");
        box(15, -13, 7, 32, 3, "#50585f");
        box(-14, -14, 28, 30, 5, "#c9d0d7");
        limb([[-7, -4], [-7, -26]], "#3f4a55", 9);
        limb([[7, -4], [7, -26]], "#3f4a55", 9);
        limb([[-10, 4], [10, 4]], NAVY, 15);
        limb([[14, 2], [15, -14]], "#a9745a", 5);
        dot(0, 3, 9, "#241d1b");
        c.restore();
      }],
      ["Communication", "A letter is chosen", (w, h, p) => {
        const size = Math.min(h * 0.19, w * 0.13);
        const [x, y] = [w / 2 - size * 3, h * 0.04];
        const [row, column] = [2, 3];
        range(18, (i) => {
          const [r, k] = [Math.floor(i / 6), i % 6];
          const on = p > 0.7 ? r === row && k === column : p > 0.35 ? k === column : p > 0.05 && r === row;
          box(x + k * size + 1, y + r * size + 1, size - 2, size - 2, 2, on ? (p > 0.7 ? NAVY : "#cfd6f5") : SOFT);
          text("EAOTNILHUDMCYRGSBP"[i], x + (k + 0.5) * size, y + (r + 0.5) * size + 4.5, { align: "center", size: Math.min(13.6, size * 0.75), color: on && p > 0.7 ? "#fff" : INK });
        });
        box(x, y + size * 3 + 6, size * 6, size * 1.35, 3, "#fff", "#aeb5bc", 1.2);
        text(p > 0.8 ? "YES" : "YE", x + 10, y + size * 3.68 + 11, { bold: true });
      }],
      ["Cognitive support", "Feedback trains attention", (w, h, p) => {
        const [x, y, a, b] = [w * 0.2, h * 0.06, w * 0.6, h * 0.7];
        box(x, y, a, b, 5, "#fff", "#8b939b", 1.6);
        path([[x + a / 2, y + b], [x + a / 2, y + b + h * 0.12]], "#8b939b", 3);
        path([[x + a * 0.34, y + b + h * 0.13], [x + a * 0.66, y + b + h * 0.13]], "#8b939b", 3);
        path([[x + 8, y + b * 0.32], [x + a - 8, y + b * 0.32]], "#9aa1a8", 1.2, [4, 3]);
        const level = (u) => y + b * (0.8 - 0.5 * ease(u) + 0.05 * Math.sin(u * 17));
        path(range(40, (i) => (i / 39) * p).map((u) => [x + 10 + u * (a - 26), level(u)]), NAVY, 1.8);
        dot(x + 10 + p * (a - 26), level(p), 5, p > 0.93 ? PERI : NAVY);
      }],
      ["Cochlear implant", "Sends sound to the hearing nerve, invasive", (w, h, p) => {
        const middle = w / 2 - h * 0.42;
        range(3, (i) => fade(p < 1 ? 0.35 + 0.65 * Math.max(0, Math.sin((p * 3 - i * 0.3) * Math.PI)) : 0.8, () => {
          c.beginPath();
          c.arc(middle - h * 0.38, h * 0.46, h * (0.1 + i * 0.09), -0.7, 0.7);
          c.lineWidth = 1.8;
          c.strokeStyle = "#8b939b";
          c.stroke();
        }));
        const spiral = (u) => { const a = Math.PI + u * Math.PI * 4.2; const r = h * lerp(0.35, 0.05, u); return [middle + h * 0.52 + Math.cos(a) * r, h * 0.45 + Math.sin(a) * r]; };
        path(range(70, (i) => spiral(i / 69)), "#ead9d2", h * 0.095);
        path(range(56, (i) => spiral(i / 69)), "#7d868f", 1.6);
        range(11, (i) => { const u = 0.02 + i * 0.077; dot(...spiral(u), h * 0.027, p * 1.1 > i / 11 ? NAVY : "#fff", NAVY, 1.2); });
      }],
      ["Sleep monitoring", "Reads EEG but controls no device", (w, h, p) => {
        const [x, a] = [w * 0.12, w * 0.76];
        trace(x, h * 0.22, a, h * 0.13, (u) => lerp(jitter(4, u) * 0.6, Math.sin(u * 60) * 0.95, Math.sin(clamp(u * 1.15, 0, 1) * Math.PI)), NAVY, 1.4, p);
        const levels = [0, 1, 2, 3, 2, 1, 2, 1, 0];
        const steps = levels.flatMap((level, i) => [[i / 9, level], [(i + 1) / 9, level]]).filter(([u]) => u <= p + 0.001);
        range(4, (i) => path([[x, h * (0.5 + i * 0.12)], [x + a, h * (0.5 + i * 0.12)]], "#eceff2", 1));
        path(steps.map(([u, level]) => [x + u * a, h * (0.5 + level * 0.12)]), PERI, 2.2);
      }],
    ];
    function uses(t) {
      const [w, picture] = narrow ? [W / 2, 78] : [W / 3, 142];
      const second = narrow ? 320 : 278;
      const spots = narrow ? [[0, 28], [w, 28], [w / 2, 164], [0, second + 16], [w, second + 16]] : [[0, 32], [w, 32], [w * 2, 32], [w / 2, second + 18], [w * 1.5, second + 18]];
      fade(seg(t, 23.9, 24.2), () => text("Brain computer interfaces", 0, 14, { bold: true }));
      if (!narrow) fade(seg(t, 23.9, 24.2), () => text("act on decoded brain signals", W, 14, { align: "right", color: MUTED }));
      fade(seg(t, 26.6, 26.9), () => {
        path([[0, second - 24], [W, second - 24]], RULE, 1);
        text("Related neurotechnologies", 0, second, { bold: true });
        if (!narrow) text("covered in the chapter, but work differently", W, second, { align: "right", color: MUTED });
      });
      USES.forEach(([name, line, drawing], i) => {
        const [x, y] = spots[i];
        const from = [24.2, 25, 25.8, 26.9, 27.5][i];
        fade(seg(t, from, from + 0.3), () => {
          c.save();
          c.translate(x, y);
          drawing(w, picture, seg(t, from + 0.1, from + 1));
          c.restore();
          text(name, x + w / 2, y + picture + 14, { bold: true, align: "center" });
          text(line, x + w / 2, y + picture + 33, { color: MUTED, align: "center", room: narrow && i === 2 ? W : w - 10 });
        });
      });
    }

    // ---- Stage five. The people from the opening, now using the devices, with
    // the whole path above them and the feedback running back below. ----
    function together(t) {
      const parts = [
        ["Signals", (s) => range(3, (i) => trace(-42 * s, (i - 1) * 27 * s, 84 * s, 11 * s, (u) => eeg(i, u * 0.6), NAVY, 1.3, 1))],
        ["Processing", (s) => { path([[-40 * s, 34 * s], [40 * s, 34 * s]], "#b4bbc2", 1.2); [0.9, 0.42, 0.68, 0.4].forEach((v, i) => box((-36 + i * 19) * s, (34 - v * 72) * s, 14 * s, v * 72 * s, 0, i % 2 ? "#5c7d95" : NAVY)); }],
        ["Decoding", (s) => vectorMachine(-42 * s, -38 * s, 84 * s, 76 * s, 0.7, 1.9)],
        ["Action", (s) => { path([[24 * s, 30 * s], [24 * s, -8 * s], [-22 * s, -8 * s]], NAVY, 3); path([[-9 * s, -22 * s], [-23 * s, -8 * s], [-9 * s, 6 * s]], NAVY, 3); }],
      ];
      const s = narrow ? 0.56 : 0.72;
      const place = (i) => W * (0.125 + i * 0.25);
      const [row, name] = narrow ? [28, 80] : [36, 94];
      const ground = narrow ? 246 : 312;
      // The headsets stay at least 24px below the names of the steps.
      const size = Math.min(narrow ? W / 390 : W / 460, 1.45, (ground - name - 29) / 128);
      const measure = (words) => { c.font = "600 " + (W < 330 ? 12.8 : narrow ? 14 : 13.6) + "px " + family; return c.measureText(words).width; };
      const top = ground - 128 * size;
      const acts = seg(t, 31.7, 32.7);

      // The three people, each with one device.
      const shown = seg(t, 29.2, 29.8);
      if (shown > 0) {
        const stand = (i) => W * [0.13, 0.46, 0.79][i];
        path([[W * 0.02, ground + 1], [W * 0.98, ground + 1]], RULE, 1.2);
        at(stand(0), ground, size, () => {
          olderWoman(true);
          path([[52, 0], [52, -58]], "#8b939b", 2.6);
          path([[43, -1], [61, -1]], "#8b939b", 2.6);
          box(33, -92, 38, 34, 3, "#fff", "#50585f", 2);
        });
        fade(acts, () => text("YES", stand(0) + 52 * size, ground - 75 * size + 5, { bold: true, align: "center", size: narrow ? 13 : 16 }));
        const roll = lerp(-10, 6, acts);
        at(stand(1), ground, size, () => {
          fade(acts, () => { path([[58, -26], [76, -26]], PERI, 2.4); path([[70, -32], [76, -26], [70, -20]], PERI, 2.4); });
          c.translate(roll, 0);
          wheelchairUser();
        });
        at(stand(2), ground, size, () => {
          fade(acts, () => shape([[42, -84], [62, -84], [74, -38], [30, -38]], "#fbf1d3"));
          manWithProsthesis(true);
          path([[52, 0], [52, -86]], "#8b939b", 2.6);
          path([[43, -1], [61, -1]], "#8b939b", 2.6);
          shape([[45, -104], [59, -104], [66, -84], [38, -84]], PERI);
        });
        // On phones the first two names move right, clear of the feedback line.
        const first = Math.max(W * 0.18, measure("Communication") / 2 + 9);
        const second = Math.max(W * 0.5, (first + measure("Communication") / 2 + W * 0.82 - measure("Independence") / 2) / 2);
        ["Communication", "Mobility", "Independence"].forEach((label, i) => text(label, [first, narrow ? second : W * 0.5, W * 0.82][i], ground + 21, { bold: true, align: "center", size: W < 330 ? 12.8 : 0 }));
        // A white sheet fades them, so no part shows through another.
        fade(1 - shown, () => box(0, top - 12, W, ground - top + 40, 0, "#fff"));
      }

      parts.forEach(([label, drawing], i) => {
        const from = 30 + i * 0.35;
        fade(seg(t, from, from + 0.35), () => {
          c.save();
          c.translate(place(i), row);
          drawing(s);
          c.restore();
          text(label, place(i), name, { bold: true, align: "center", size: W < 330 ? 12.8 : 0 });
        });
        if (i) arrow(place(i - 1) + 48 * s, row, place(i) - 48 * s, row, seg(t, from, from + 0.35));
      });

      // From the first headset up to the signals, and from the action down to the lamp.
      // Both step around the name in between.
      const [over, under] = [name - 16, name + 16];
      const beside = (i) => place(i) + measure(parts[i][0]) / 2 + (W < 330 ? 4 : 7);
      const enter = place(0) + 21 * s;
      const lowest = Math.max(...range(9, (k) => row + 27 * s - eeg(2, (0.75 + (k - 4) * 0.012) * 0.6) * 11 * s));
      const headset = [W * 0.13 + 5 * size, ground - 121 * size];
      route([headset, [headset[0], under], [beside(0), under], [beside(0), over], [enter, over], [enter, lowest + 2]], seg(t, 29.8, 30.1), MUTED, 1.25);
      const [leave, lamp] = [place(3) + 24 * s, W * 0.79 + 52 * size];
      route([[leave, row + 30 * s + 2], [leave, over], [beside(3), over], [beside(3), under], [lamp, under], [lamp, ground - 104 * size - 1]], seg(t, 31.4, 31.7), MUTED, 1.25);

      // Feedback from the people, back into the signals.
      const low = ground + (narrow ? 52 : 44);
      const [x1, x2] = [W * 0.82, narrow ? 1.5 : 4];
      route([[x1, ground + 26], [x1, low], [x2, low], [x2, row], [place(0) - 43 * s, row]], seg(t, 32.7, 33.5), PERI, 2, true);
      fade(seg(t, 33, 33.4), () => {
        const words = "Feedback and calibration";
        const middle = (x1 + x2) / 2;
        const wide = measure(words) + 20;
        box(middle - wide / 2, low - 10, wide, 20, 0, "#fff");
        text(words, middle, low + 5, { bold: true, align: "center", size: W < 330 ? 12.8 : 0 });
      });

    }

    // ---- The strip ----
    const SCENES = [recording, processing, decoding, uses, together];
    function draw() {
      c.setTransform(density, 0, 0, density, 0, 0);
      c.clearRect(0, 0, W, H);
      c.lineCap = "round";
      c.lineJoin = "round";
      const camera = STARTS.slice(1).reduce((sum, from) => sum + seg(time, from, from + 0.8), 0);
      const apart = W + 60;
      SCENES.forEach((scene, i) => {
        const x = (i - camera) * apart;
        if (Math.abs(x) >= apart) return;
        c.save();
        c.translate(x, 0);
        scene(time);
        // Beside the frame, a line leads on to the next stage.
        if (i < SCENES.length - 1) path([[W + 12, H / 2], [W + 48, H / 2]], "#8b939b", 1.3);
        c.restore();
      });
    }
    function layout() {
      W = Math.max(1, stage.clientWidth);
      H = parseFloat(getComputedStyle(stage).getPropertyValue("--tall"));
      narrow = W < 600;
      density = Math.min(3, window.devicePixelRatio || 1);
      canvas.width = Math.round(W * density);
      canvas.height = Math.round(H * density);
      canvas.style.width = W + "px";
      canvas.style.height = H + "px";
    }

    // ---- Player ----
    const stepAt = (t) => STARTS.filter((from) => t >= from).length - 1;
    const ended = () => time >= TOTAL - 0.01;
    function showStep() {
      // Without motion the takeaway has no transition to wait for.
      answer.classList.toggle("is-revealed", ended());
      answer.hidden = still && !ended();
      // The last drawing is shorter. The stage closes up once the one before has left.
      stage.classList.toggle("is-short", time >= STARTS[4] + 0.8);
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
    function wake() {
      if (frame !== null) return;
      last = performance.now();
      frame = requestAnimationFrame(run);
    }
    function run(now) {
      const delta = clamp((now - last) / 1000, 0, 0.1);
      last = now;
      frame = null;
      if (playing && visible) {
        time = Math.min(TOTAL - 0.001, time + delta);
        if (ended()) setPlaying(false);
      }
      showStep();
      draw();
      if (visible && playing && frame === null) frame = requestAnimationFrame(run);
    }
    function setPlaying(on) {
      playing = on;
      const state = on ? "pause" : ended() ? "again" : "play";
      toggle.dataset.state = state;
      toggle.setAttribute("aria-label", { pause: "Pause", play: "Play", again: "Replay" }[state]);
      wake();
    }
    // A chosen stage shows its last frame, and Play goes on from there.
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

    layout();
    if (still) time = STARTS[1] - 0.001;
    showStep();
    setPlaying(false);
    const resize = () => { layout(); wake(); };
    new ResizeObserver(() => { if (stage.clientWidth !== W) resize(); }).observe(stage);
    window.addEventListener("resize", resize);
    if (document.fonts) document.fonts.ready.then(resize);
    // Plays once by itself when half of it is in view, and rests when out of view.
    new IntersectionObserver((entries) => {
      const seen = entries[entries.length - 1];
      visible = seen.intersectionRatio >= 0.2;
      const ready = seen.intersectionRatio >= 0.5 || seen.intersectionRect.height >= window.innerHeight * 0.5;
      if (ready && !started && !still) {
        started = true;
        setPlaying(true);
      } else if (visible) wake();
    }, { threshold: range(11, (i) => i / 10) }).observe(stage);
  });
})();
