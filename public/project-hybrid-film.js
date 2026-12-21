(function () {
  var films = document.querySelectorAll("[data-hybrid-film]");
  if (!films.length) return;
  if (!window.FilmEngine) return;

  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var READING_PAUSE = 450;

  films.forEach(function (film) {
    var ticks = Array.prototype.slice.call(film.querySelectorAll("[data-hybrid-tick]"));
    var toggle = film.querySelector("[data-hybrid-toggle]");
    var controls = film.querySelector(".walkthrough-controls");
    var captionEl = film.querySelector("[data-hybrid-caption]");
    var captionLabel = film.querySelector("[data-hybrid-caption-label]");
    var captionText = film.querySelector("[data-hybrid-caption-text]");
    var position = film.querySelector("[data-hybrid-position]");
    var phases = Array.prototype.slice.call(film.querySelectorAll("[data-phase-caption-label]"));
    var svg = film.querySelector("[data-hybrid-svg]");
    var evidence = film.querySelector("[data-evidence]");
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

    // ---- Elements ----
    var linkMergeLeft = q('[data-link="merge-left"]');
    var linkMergeRight = q('[data-link="merge-right"]');
    var linkAnswer = q('[data-link="answer"]');
    var answerArrowhead = q("[data-answer-arrowhead]");
    var ticketHighlight = q('[data-ticket-highlight="match"]');
    var answerGroup = q("[data-answer]");

    var stripRowHybrid = q('[data-strip="hybrid"]');
    // Scoped to only the cells each strip actually lights (SSR already marks them
    // with their color class), so the reveal never animates cells nobody sees change.
    var cellsFlat = qa('[data-strip="flatRag"] .hybrid-cell.is-neutral');
    var cellsGraph = qa('[data-strip="graphAlone"] .hybrid-cell.is-neutral');
    var cellsHybrid = qa('[data-strip="hybrid"] .hybrid-cell.is-hybrid');
    var hybridTick = q("[data-hybrid-benchmark-tick]");
    var resultEl = q("[data-hybrid-result]");

    function lightAll(cells, on) {
      cells.forEach(function (c) {
        c.classList.toggle("is-lit", on);
      });
    }

    // Returns the delay (ms) at which the last cell in the stagger starts
    // its own transition, so callers can add that transition's length.
    function fillCells(scheduler, cells, startDelay, step) {
      cells.forEach(function (cell, i) {
        scheduler.addStep(startDelay + i * step, function () {
          cell.classList.add("is-lit");
        });
      });
      return cells.length ? startDelay + (cells.length - 1) * step : startDelay;
    }

    var CELL_TRANSITION = 320; // .hybrid-cell background-color transition + margin

    // ---- Cumulative state setters, one per part. Revealed states never turn off once shown.
    // Each reveal(scheduler) schedules its own choreography into the shared,
    // pausable/resumable scheduler, and sets the exact total duration of the
    // part once every step is accounted for. ----
    var phaseSetters = [
      // Part 1: Structured and unstructured sections are already visible. Independent retrieval fills.
      {
        settled: function () {
          lightAll(cellsFlat, true);
          lightAll(cellsGraph, true);
        },
        pending: function () {
          lightAll(cellsFlat, false);
          lightAll(cellsGraph, false);
        },
        reveal: function (scheduler) {
          var step = 40;
          var lead = 300;
          var flatLast = fillCells(scheduler, cellsFlat, lead, step);
          var graphLast = fillCells(scheduler, cellsGraph, lead + cellsFlat.length * step, step);
          scheduler.setTotalDuration(Math.max(flatLast, graphLast) + CELL_TRANSITION + READING_PAUSE);
        },
      },
      // Part 2: Combining the evidence
      {
        settled: function () {
          cls(linkMergeLeft, "is-drawn", true);
          cls(linkMergeRight, "is-drawn", true);
          cls(linkAnswer, "is-drawn", true);
          cls(answerArrowhead, "is-shown", true);
        },
        pending: function () {
          cls(linkMergeLeft, "is-drawn", false);
          cls(linkMergeRight, "is-drawn", false);
          cls(linkAnswer, "is-drawn", false);
          cls(answerArrowhead, "is-shown", false);
        },
        reveal: function (scheduler) {
          scheduler.addStep(50, function () {
            cls(linkMergeLeft, "is-drawn", true);
            cls(linkMergeRight, "is-drawn", true);
          });
          scheduler.addStep(650, function () {
            cls(linkAnswer, "is-drawn", true);
          });
          scheduler.addStep(850, function () {
            cls(answerArrowhead, "is-shown", true);
          });
          var answerDone = 650 + 500;
          var headDone = 850 + 200;
          scheduler.setTotalDuration(Math.max(answerDone, headDone) + READING_PAUSE);
        },
      },
      // Part 3: Answer retrieval
      {
        settled: function () {
          cls(answerGroup, "is-shown", true);
          cls(ticketHighlight, "is-shown", true);
          cls(ticketHighlight, "is-blinking", false);
        },
        pending: function () {
          cls(answerGroup, "is-shown", false);
          cls(ticketHighlight, "is-shown", false);
          cls(ticketHighlight, "is-blinking", false);
        },
        reveal: function (scheduler) {
          scheduler.addStep(50, function () {
            cls(answerGroup, "is-shown", true);
            cls(ticketHighlight, "is-shown", true);
            cls(ticketHighlight, "is-blinking", true);
          });
          scheduler.addStep(600, function () {
            cls(ticketHighlight, "is-blinking", false);
          });
          scheduler.setTotalDuration(600 + READING_PAUSE);
        },
      },
      // Part 4: Hybrid benchmark
      {
        settled: function () {
          lightAll(cellsHybrid, true);
          cls(stripRowHybrid, "is-emphasized", true);
          cls(hybridTick, "is-shown", true);
        },
        pending: function () {
          lightAll(cellsHybrid, false);
          cls(stripRowHybrid, "is-emphasized", false);
          cls(hybridTick, "is-shown", false);
        },
        reveal: function (scheduler) {
          var cellsLast = fillCells(scheduler, cellsHybrid, 0, 40);
          scheduler.addStep(500, function () {
            cls(stripRowHybrid, "is-emphasized", true);
          });
          scheduler.addStep(950, function () {
            cls(hybridTick, "is-shown", true);
          });
          var cellsDone = cellsLast + CELL_TRANSITION;
          var emphDone = 500 + 520;
          var tickDone = 950 + 420;
          scheduler.setTotalDuration(Math.max(cellsDone, emphDone, tickDone) + READING_PAUSE);
        },
      },
      // Part 5: Research conclusion, with the result statement revealed alongside it
      {
        settled: function () {
          cls(captionEl, "is-conclusion", true);
          cls(resultEl, "is-revealed", true);
        },
        pending: function () {
          cls(captionEl, "is-conclusion", false);
          cls(resultEl, "is-revealed", false);
        },
        reveal: function (scheduler) {
          scheduler.addStep(100, function () {
            cls(captionEl, "is-conclusion", true);
            cls(resultEl, "is-revealed", true);
          });
          scheduler.setTotalDuration(100 + 500 + READING_PAUSE);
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
      captionLabel.textContent = isFinal ? "" : el.getAttribute("data-phase-caption-label") + ". ";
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
