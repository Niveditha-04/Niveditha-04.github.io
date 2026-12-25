(function () {
  var films = document.querySelectorAll("[data-compression-film]");
  if (!films.length) return;
  if (!window.FilmEngine) return;

  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var READING_PAUSE = 450;
  var CHAR_MS = 26;

  // The two hidden-unit indices (of the 8 representative neurons) that
  // structured pruning keeps. Must match compKeptIdx in [slug].astro.
  var KEPT_IDX = [3, 4];

  films.forEach(function (film) {
    var ticks = Array.prototype.slice.call(film.querySelectorAll("[data-compression-tick]"));
    var toggle = film.querySelector("[data-compression-toggle]");
    var controls = film.querySelector(".walkthrough-controls");
    var captionLabel = film.querySelector("[data-compression-caption-label]");
    var captionText = film.querySelector("[data-compression-caption-text]");
    var position = film.querySelector("[data-compression-position]");
    var phases = Array.prototype.slice.call(film.querySelectorAll("[data-phase-caption-label]"));
    var svg = film.querySelector("[data-compression-svg]");
    var evidence = film.querySelector("[data-compression-evidence]");
    if (!ticks.length || !captionLabel || !phases.length || !svg || !evidence) return;

    var max = phases.length - 1;

    function instantSet(fn) {
      film.classList.add("film-no-transition");
      fn();
      void film.getBoundingClientRect();
      film.classList.remove("film-no-transition");
    }

    function q(sel) {
      return film.querySelector(sel);
    }
    function qa(sel) {
      return Array.prototype.slice.call(film.querySelectorAll(sel));
    }
    function cls(el, name, on) {
      if (!el) return;
      el.classList.toggle(name, on);
    }
    function clsAll(els, name, on) {
      els.forEach(function (el) {
        el.classList.toggle(name, on);
      });
    }

    // ---- Elements ----
    var legIn = qa('[data-compression-leg="in"]');
    var legOut = qa('[data-compression-leg="out"]');
    var outputDots = qa("[data-compression-output]");
    var baselineRow = q('[data-compression-row="baseline"]');

    var prunable = qa("[data-hidden-idx]").filter(function (el) {
      var idx = parseInt(el.getAttribute("data-hidden-idx"), 10);
      return KEPT_IDX.indexOf(idx) === -1;
    });
    var pruneLabels = qa("[data-compression-prune-label]");
    var pruneArrow = q("[data-compression-prune-arrow]");

    var buildGroup = q("[data-compression-build]");

    var compressedCells = ["params", "file", "accuracy"].map(function (key) {
      return q('[data-compression-cell="' + key + '"]');
    });
    var compressedRow = q('[data-compression-row="compressed"]');
    var noteEl = q("[data-compression-note]");

    var resultEl = q("[data-compression-result]");
    var resultLabel = q("[data-compression-result-label]");
    var resultText = q("[data-compression-result-text]");

    var RESULT_LABEL_TEXT = "Result.";
    var RESULT_REST_TEXT = resultText ? resultText.textContent : "";
    var CONCLUSION_TEXT = captionLabel.textContent || "";

    // The rest of the sentence keeps its place unseen, so typing never reflows.
    function type(el, text, len) {
      var rest = document.createElement("span");
      rest.className = "film-untyped";
      rest.textContent = text.slice(len);
      el.replaceChildren(text.slice(0, len), rest);
    }

    // Adds one scheduler step per character so a pause mid-sentence freezes
    // on the exact character typed, and resume continues from there (never
    // restarting or skipping). Returns the delay offset of the last step.
    function addTypingSteps(scheduler, startDelay, el, text, charMs) {
      if (!el) return startDelay;
      if (!text) {
        scheduler.addStep(startDelay, function () {
          el.textContent = "";
        });
        return startDelay;
      }
      for (var i = 1; i <= text.length; i++) {
        (function (len) {
          scheduler.addStep(startDelay + (len - 1) * charMs, function () {
            type(el, text, len);
          });
        })(i);
      }
      return startDelay + (text.length - 1) * charMs;
    }

    // ---- Cumulative state setters, one per part. Revealed states never turn off once shown.
    // Each reveal(scheduler) schedules its own choreography into the shared,
    // pausable/resumable scheduler, and sets the exact total duration of the
    // part once every step is accounted for. ----
    var phaseSetters = [
      // Part 1: The original classifier
      {
        settled: function () {
          clsAll(legIn, "is-shown", true);
          clsAll(legOut, "is-shown", true);
          clsAll(outputDots, "is-colored", true);
          cls(baselineRow, "is-revealed", true);
        },
        pending: function () {
          clsAll(legIn, "is-shown", false);
          clsAll(legOut, "is-shown", false);
          clsAll(outputDots, "is-colored", false);
          cls(baselineRow, "is-revealed", false);
        },
        reveal: function (scheduler) {
          scheduler.addStep(50, function () {
            clsAll(legIn, "is-shown", true);
          });
          scheduler.addStep(500, function () {
            clsAll(legOut, "is-shown", true);
          });
          scheduler.addStep(1000, function () {
            clsAll(outputDots, "is-colored", true);
          });
          scheduler.addStep(1450, function () {
            cls(baselineRow, "is-revealed", true);
          });
          var legInDone = 50 + 400;
          var legOutDone = 500 + 400;
          var colorDone = 1000 + 300;
          var rowDone = 1450 + 400;
          scheduler.setTotalDuration(Math.max(legInDone, legOutDone, colorDone, rowDone) + READING_PAUSE);
        },
      },
      // Part 2: Structured pruning. The six removed neurons only fade (see
      // .compression-link.is-pruned / .compression-hidden-dot.is-pruned),
      // they never disappear, so the baseline stays legible beside its own
      // 1024 -> 128 -> 4 label throughout.
      {
        settled: function () {
          clsAll(prunable, "is-pruned", true);
          clsAll(pruneLabels, "is-shown", true);
          cls(pruneArrow, "is-drawn", true);
          cls(pruneArrow, "has-arrowhead", true);
        },
        pending: function () {
          clsAll(prunable, "is-pruned", false);
          clsAll(pruneLabels, "is-shown", false);
          cls(pruneArrow, "is-drawn", false);
          cls(pruneArrow, "has-arrowhead", false);
        },
        reveal: function (scheduler) {
          var ARROW_START = 600;
          var ARROW_DRAW_MS = 500;
          scheduler.addStep(50, function () {
            clsAll(prunable, "is-pruned", true);
          });
          scheduler.addStep(550, function () {
            clsAll(pruneLabels, "is-shown", true);
          });
          scheduler.addStep(ARROW_START, function () {
            cls(pruneArrow, "is-drawn", true);
          });
          // The arrowhead only appears once the shaft has fully drawn, so it
          // never floats ahead of (or during) the shaft's own draw-in.
          scheduler.addStep(ARROW_START + ARROW_DRAW_MS, function () {
            cls(pruneArrow, "has-arrowhead", true);
          });
          var pruneDone = 50 + 400;
          var labelDone = 550 + 300;
          var arrowDone = ARROW_START + ARROW_DRAW_MS;
          scheduler.setTotalDuration(Math.max(pruneDone, labelDone, arrowDone) + READING_PAUSE);
        },
      },
      // Part 3: The compressed classifier. The baseline's faded neurons are
      // restored to full opacity here so the final frame keeps showing the
      // complete eight-neuron baseline beside the two-neuron compressed head.
      {
        settled: function () {
          clsAll(prunable, "is-pruned", false);
          cls(buildGroup, "is-shown", true);
        },
        pending: function () {
          cls(buildGroup, "is-shown", false);
        },
        reveal: function (scheduler) {
          scheduler.addStep(50, function () {
            clsAll(prunable, "is-pruned", false);
            cls(buildGroup, "is-shown", true);
          });
          var restoreDone = 50 + 400;
          var buildDone = 50 + 450;
          scheduler.setTotalDuration(Math.max(restoreDone, buildDone) + READING_PAUSE);
        },
      },
      // Part 4: Benchmark comparison
      {
        settled: function () {
          clsAll(compressedCells, "is-revealed", true);
          cls(compressedRow, "is-highlighted", true);
          cls(noteEl, "is-revealed", true);
        },
        pending: function () {
          clsAll(compressedCells, "is-revealed", false);
          cls(compressedRow, "is-highlighted", false);
          cls(noteEl, "is-revealed", false);
        },
        reveal: function (scheduler) {
          scheduler.addStep(50, function () {
            cls(compressedCells[0], "is-revealed", true);
          });
          scheduler.addStep(350, function () {
            cls(compressedCells[1], "is-revealed", true);
          });
          scheduler.addStep(650, function () {
            cls(compressedCells[2], "is-revealed", true);
          });
          scheduler.addStep(1000, function () {
            cls(compressedRow, "is-highlighted", true);
            cls(noteEl, "is-revealed", true);
          });
          var cellsDone = 650 + 300;
          var highlightDone = 1000 + 500;
          var noteDone = 1000 + 400;
          scheduler.setTotalDuration(Math.max(cellsDone, highlightDone, noteDone) + READING_PAUSE);
        },
      },
      // Part 5: Research conclusion. The container expands smoothly first,
      // then both sentences type in character by character.
      {
        settled: function () {
          captionLabel.textContent = CONCLUSION_TEXT;
          captionText.textContent = "";
          cls(resultEl, "is-revealed", true);
          if (resultLabel) resultLabel.textContent = RESULT_LABEL_TEXT;
          if (resultText) resultText.textContent = RESULT_REST_TEXT;
        },
        pending: function () {
          captionLabel.textContent = "";
          captionText.textContent = "";
          cls(resultEl, "is-revealed", false);
          if (resultLabel) resultLabel.textContent = "";
          if (resultText) resultText.textContent = "";
        },
        reveal: function (scheduler) {
          var PAUSE_BETWEEN = 250;
          scheduler.addStep(0, function () {
            type(captionLabel, CONCLUSION_TEXT, 0);
            if (resultLabel) type(resultLabel, RESULT_LABEL_TEXT, 0);
            if (resultText) type(resultText, RESULT_REST_TEXT, 0);
            cls(resultEl, "is-revealed", true);
          });
          var afterConclusion = addTypingSteps(scheduler, 150, captionLabel, CONCLUSION_TEXT, CHAR_MS);
          var resultLabelStart = afterConclusion + CHAR_MS + PAUSE_BETWEEN;
          var afterResultLabel = addTypingSteps(scheduler, resultLabelStart, resultLabel, RESULT_LABEL_TEXT, CHAR_MS);
          var resultTextStart = afterResultLabel + CHAR_MS;
          var afterResultText = addTypingSteps(scheduler, resultTextStart, resultText, RESULT_REST_TEXT, CHAR_MS);
          scheduler.setTotalDuration(afterResultText + CHAR_MS + READING_PAUSE);
        },
      },
    ];

    function buildPhase(i, scheduler) {
      instantSet(function () {
        for (var p = 0; p < i; p++) phaseSetters[p].settled();
        phaseSetters[i].pending();
        for (var n = i + 1; n <= max; n++) phaseSetters[n].pending();
      });
      phaseSetters[i].reveal(scheduler);
    }

    function applyReducedMotion(maxIdx) {
      instantSet(function () {
        for (var p = 0; p <= maxIdx; p++) phaseSetters[p].settled();
      });
    }

    function renderCaption(index) {
      var el = phases[index];
      var isFinal = index === max;
      captionLabel.textContent = isFinal ? "" : el.getAttribute("data-phase-caption-label") + " ";
      captionText.textContent = el.getAttribute("data-phase-caption-text");
      if (position) position.textContent = (index + 1) + " / " + (max + 1);
      ticks.forEach(function (t, i) {
        t.classList.toggle("is-past", i <= index);
      });
    }

    window.FilmEngine.create({
      film: film,
      ticks: ticks,
      toggle: toggle,
      controls: controls,
      max: max,
      reduceMotion: reduceMotion,
      renderCaption: renderCaption,
      buildPhase: buildPhase,
      applyReducedMotion: applyReducedMotion,
    });
  });
})();
