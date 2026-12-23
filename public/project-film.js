(function () {
  var films = document.querySelectorAll("[data-film]");
  if (!films.length) return;
  if (!window.FilmEngine) return;

  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var READING_PAUSE = 450;

  films.forEach(function (film) {
    var ticks = Array.prototype.slice.call(film.querySelectorAll("[data-film-tick]"));
    var toggle = film.querySelector("[data-film-toggle]");
    var controls = film.querySelector(".walkthrough-controls");
    var captionLabel = film.querySelector("[data-film-caption-label]");
    var captionText = film.querySelector("[data-film-caption-text]");
    var tag = film.querySelector("[data-film-tag]");
    var note = film.querySelector("[data-film-note]");
    var takeaway = film.querySelector("[data-film-takeaway]");
    var result = film.querySelector("[data-film-result]");
    var position = film.querySelector("[data-film-position]");
    var steps = Array.prototype.slice.call(film.querySelectorAll("[data-step-caption-label]"));
    var nodes = Array.prototype.slice.call(film.querySelectorAll("[data-step-node]"));
    var panels = Array.prototype.slice.call(film.querySelectorAll("[data-film-panel]"));
    var narrowPanel = film.querySelector("[data-film-panel-narrow]");
    if (!ticks.length || !captionLabel || !steps.length) return;

    var max = steps.length - 1;

    function instantSet(el, setFn) {
      if (!el) return;
      el.classList.add("film-no-transition");
      setFn();
      void el.getBoundingClientRect();
      el.classList.remove("film-no-transition");
    }

    function panelFor(i) {
      return film.querySelector('[data-film-panel][data-step-index="' + i + '"]');
    }

    // Some steps (LendSight's "Test once") have a second, narrow-viewport
    // variant of the same panel for a different layout below 600px. Both
    // must receive identical class/attribute changes so whichever one CSS
    // shows is already in the right state.
    function panelsFor(i) {
      var list = [panelFor(i)].filter(Boolean);
      if (narrowPanel && narrowPanel.getAttribute("data-step-index") === String(i)) {
        list.push(narrowPanel);
      }
      return list;
    }

    // Each animate*(scheduler) function schedules its own choreography into
    // the shared, pausable/resumable scheduler and sets the exact total
    // duration of the panel once every step is accounted for.
    function animateTrain(scheduler) {
      var panel = panelFor(0);
      if (!panel) return;
      var cards = Array.prototype.slice.call(panel.querySelectorAll("[data-film-card]"));
      var arrow = panel.querySelector("[data-film-arrow]");
      var lines = Array.prototype.slice.call(panel.querySelectorAll("[data-film-learn-line]"));
      cards.forEach(function (card) {
        instantSet(card, function () {
          card.classList.remove("is-in");
        });
      });
      if (arrow) instantSet(arrow, function () {
        arrow.classList.remove("is-drawn");
      });
      lines.forEach(function (line) {
        instantSet(line, function () {
          line.classList.remove("is-in");
        });
      });
      cards.forEach(function (card, i) {
        scheduler.addStep(50 + i * 95, function () {
          card.classList.add("is-in");
        });
      });
      scheduler.addStep(650, function () {
        if (arrow) arrow.classList.add("is-drawn");
      });
      lines.forEach(function (line, i) {
        scheduler.addStep(950 + i * 95, function () {
          line.classList.add("is-in");
        });
      });
      var cardsDone = cards.length ? 50 + (cards.length - 1) * 95 + 550 : 0;
      var arrowDone = 650 + 400;
      var linesDone = lines.length ? 950 + (lines.length - 1) * 95 + 300 : 0;
      scheduler.setTotalDuration(Math.max(cardsDone, arrowDone, linesDone) + READING_PAUSE);
    }

    function animateChoose(scheduler) {
      var panel = panelFor(1);
      if (!panel) return;
      var fill = panel.querySelector("[data-film-fill]");
      var cutoff = panel.querySelector("[data-film-cutoff]");
      var callout = panel.querySelector("[data-film-callout]");
      if (fill) instantSet(fill, function () {
        fill.setAttribute("width", "0");
      });
      if (cutoff) instantSet(cutoff, function () {
        cutoff.setAttribute("x1", "700");
        cutoff.setAttribute("x2", "700");
        cutoff.classList.remove("is-locked");
      });
      if (callout) instantSet(callout, function () {
        callout.classList.remove("is-in");
      });
      if (tag) tag.classList.remove("is-shown");
      scheduler.addStep(30, function () {
        if (fill) fill.setAttribute("width", "616.34");
      });
      scheduler.addStep(700, function () {
        if (cutoff) {
          cutoff.setAttribute("x1", "656.34");
          cutoff.setAttribute("x2", "656.34");
        }
      });
      scheduler.addStep(1250, function () {
        if (cutoff) cutoff.classList.add("is-locked");
        if (callout) callout.classList.add("is-in");
      });
      scheduler.addStep(1550, function () {
        if (tag) tag.classList.add("is-shown");
      });
      var fillDone = 30 + 600;
      var cutoffDone = 700 + 500;
      var calloutDone = 1250 + 400;
      var tagDone = 1550 + 350;
      scheduler.setTotalDuration(Math.max(fillDone, cutoffDone, calloutDone, tagDone) + READING_PAUSE);
    }

    function animateTestOnce(scheduler) {
      var groups = panelsFor(2)
        .map(function (panel) {
          return {
            markerId: panel.hasAttribute("data-film-panel-narrow") ? "film-arrowhead-narrow" : "film-arrowhead-2",
            loan: panel.querySelector('[data-film-box="loan"]'),
            score: panel.querySelector('[data-film-box="score"]'),
            cutoff: panel.querySelector('[data-film-box="cutoff"]'),
            arrowToScore: panel.querySelector('[data-film-arrow="0"]'),
            arrowToCutoff: panel.querySelector('[data-film-arrow="1"]'),
            arrowToApproved: panel.querySelector('[data-film-arrow="2"]'),
            arrowToDeclined: panel.querySelector('[data-film-arrow="3"]'),
            approved: panel.querySelector("[data-film-approved]"),
            declined: panel.querySelector("[data-film-declined]"),
          };
        })
        .filter(function (g) {
          return g.loan && g.score && g.cutoff && g.approved && g.declined;
        });
      if (!groups.length) return;

      function each(fn) {
        groups.forEach(fn);
      }

      each(function (g) {
        [g.loan, g.score, g.cutoff].forEach(function (b) {
          instantSet(b, function () {
            b.classList.remove("is-current");
          });
        });
        [g.arrowToScore, g.arrowToCutoff, g.arrowToApproved, g.arrowToDeclined].forEach(function (a) {
          if (!a) return;
          instantSet(a, function () {
            a.classList.remove("is-drawn");
            a.removeAttribute("marker-end");
          });
        });
        g.approved.classList.remove("is-hit");
        g.declined.classList.remove("is-hit");
      });

      function setMarker(g, a) {
        if (a) a.setAttribute("marker-end", "url(#" + g.markerId + ")");
      }

      // Each arrow's marker-end is added once its stroke-dashoffset draw
      // transition (0.4s) has finished, as its own absolute-delay step, so
      // nothing is scheduled from inside an already-firing step callback.
      scheduler.addStep(60, function () {
        each(function (g) { g.loan.classList.add("is-current"); });
      });
      scheduler.addStep(500, function () {
        each(function (g) {
          g.loan.classList.remove("is-current");
          if (g.arrowToScore) g.arrowToScore.classList.add("is-drawn");
        });
      });
      scheduler.addStep(900, function () {
        each(function (g) { setMarker(g, g.arrowToScore); });
      });
      scheduler.addStep(560, function () {
        each(function (g) { g.score.classList.add("is-current"); });
      });
      scheduler.addStep(1000, function () {
        each(function (g) {
          g.score.classList.remove("is-current");
          if (g.arrowToCutoff) g.arrowToCutoff.classList.add("is-drawn");
        });
      });
      scheduler.addStep(1400, function () {
        each(function (g) { setMarker(g, g.arrowToCutoff); });
      });
      scheduler.addStep(1060, function () {
        each(function (g) { g.cutoff.classList.add("is-current"); });
      });
      scheduler.addStep(1500, function () {
        each(function (g) {
          g.cutoff.classList.remove("is-current");
          if (g.arrowToApproved) g.arrowToApproved.classList.add("is-drawn");
        });
      });
      scheduler.addStep(1900, function () {
        each(function (g) { setMarker(g, g.arrowToApproved); });
      });
      scheduler.addStep(1960, function () {
        each(function (g) { g.approved.classList.add("is-hit"); });
      });
      scheduler.addStep(2460, function () {
        each(function (g) { if (g.arrowToDeclined) g.arrowToDeclined.classList.add("is-drawn"); });
      });
      scheduler.addStep(2860, function () {
        each(function (g) {
          setMarker(g, g.arrowToDeclined);
          g.declined.classList.add("is-hit");
        });
      });
      var approvedDone = 1960 + 300;
      var declinedDone = 2860 + 300;
      scheduler.setTotalDuration(Math.max(approvedDone, declinedDone) + READING_PAUSE);
    }

    function animateCompare(scheduler) {
      var panel = panelFor(3);
      if (!panel) return;
      var rows = [0, 1, 2];
      var targets = { 0: "436.2", 1: "453.8", 2: "471.4" };
      rows.forEach(function (r) {
        var dot = panel.querySelector('[data-film-dot="' + r + '"]');
        var label = panel.querySelector('[data-film-dot-label="' + r + '"]');
        if (dot) instantSet(dot, function () {
          dot.setAttribute("cx", "60");
        });
        if (label) instantSet(label, function () {
          label.classList.remove("is-in");
        });
      });
      rows.forEach(function (r) {
        var dot = panel.querySelector('[data-film-dot="' + r + '"]');
        var label = panel.querySelector('[data-film-dot-label="' + r + '"]');
        scheduler.addStep(30 + r * 700, function () {
          if (dot) dot.setAttribute("cx", targets[r]);
        });
        scheduler.addStep(530 + r * 700, function () {
          if (label) label.classList.add("is-in");
        });
      });
      var lastRow = rows[rows.length - 1];
      var dotsDone = 30 + lastRow * 700 + 500;
      var labelsDone = 530 + lastRow * 700 + 350;
      scheduler.setTotalDuration(Math.max(dotsDone, labelsDone) + READING_PAUSE);
    }

    function animateCheck(scheduler) {
      var panel = panelFor(4);
      if (!panel) return;
      var base = panel.querySelector('[data-film-bar="expected-base"]');
      var top = panel.querySelector('[data-film-bar="expected-top"]');
      var realized = panel.querySelector('[data-film-bar="realized"]');
      var connector = panel.querySelector("[data-film-connector]");
      var gapLabel = panel.querySelector("[data-film-gap-label]");
      if (base) instantSet(base, function () {
        base.setAttribute("y", "170");
        base.setAttribute("height", "0");
      });
      if (top) instantSet(top, function () {
        top.setAttribute("y", "69.4");
        top.setAttribute("height", "0");
      });
      if (realized) instantSet(realized, function () {
        realized.setAttribute("y", "170");
        realized.setAttribute("height", "0");
      });
      if (connector) instantSet(connector, function () {
        connector.classList.remove("is-in");
      });
      if (gapLabel) instantSet(gapLabel, function () {
        gapLabel.classList.remove("is-in");
      });
      scheduler.addStep(30, function () {
        if (base) {
          base.setAttribute("y", "69.4");
          base.setAttribute("height", "100.6");
        }
      });
      scheduler.addStep(630, function () {
        if (top) {
          top.setAttribute("y", "50");
          top.setAttribute("height", "19.4");
        }
      });
      scheduler.addStep(1100, function () {
        if (realized) {
          realized.setAttribute("y", "69.4");
          realized.setAttribute("height", "100.6");
        }
      });
      scheduler.addStep(1700, function () {
        if (connector) connector.classList.add("is-in");
      });
      scheduler.addStep(2100, function () {
        if (gapLabel) gapLabel.classList.add("is-in");
      });
      var barsDone = 1100 + 500;
      var connectorDone = 1700 + 400;
      var gapLabelDone = 2100 + 350;
      scheduler.setTotalDuration(Math.max(barsDone, connectorDone, gapLabelDone) + READING_PAUSE);
    }

    function animateExplain(scheduler) {
      var panel = panelFor(5);
      if (!panel) return;
      var lift = panel.querySelector("[data-film-lift]");
      var slices = Array.prototype.slice.call(panel.querySelectorAll("[data-film-slice]"));
      var rows = Array.prototype.slice.call(panel.querySelectorAll("[data-film-row]"));
      panel.classList.remove("is-revealed");
      if (takeaway) takeaway.classList.remove("is-revealed");
      if (result) result.classList.remove("is-revealed");
      slices.forEach(function (slice) {
        instantSet(slice, function () {
          slice.classList.remove("is-dropped");
        });
      });
      rows.forEach(function (row) {
        instantSet(row, function () {
          row.classList.remove("is-in");
        });
      });
      if (lift) instantSet(lift, function () {
        lift.classList.remove("is-visible");
        lift.setAttribute("x", "200");
        lift.setAttribute("y", "50");
        lift.setAttribute("width", "100");
        lift.setAttribute("height", "19.4");
      });
      scheduler.addStep(350, function () {
        if (lift) lift.classList.add("is-visible");
      });
      scheduler.addStep(480, function () {
        if (lift) {
          lift.setAttribute("x", "252");
          lift.setAttribute("width", "140");
        }
      });
      scheduler.addStep(760, function () {
        if (lift) {
          lift.setAttribute("y", "40");
          lift.setAttribute("height", "160");
        }
      });
      scheduler.addStep(1060, function () {
        panel.classList.add("is-revealed");
        if (lift) lift.classList.remove("is-visible");
      });
      slices.forEach(function (slice, i) {
        scheduler.addStep(1060 + i * 240, function () {
          slice.classList.add("is-dropped");
        });
        scheduler.addStep(1060 + i * 240 + 180, function () {
          if (rows[i]) rows[i].classList.add("is-in");
        });
      });
      var takeawayDelay = 1060 + slices.length * 240 + 200;
      scheduler.addStep(takeawayDelay, function () {
        if (takeaway) takeaway.classList.add("is-revealed");
        if (result) result.classList.add("is-revealed");
      });
      var introDone = 1060 + 700;
      var lastSliceStart = slices.length ? 1060 + (slices.length - 1) * 240 : 1060;
      var slicesDone = lastSliceStart + 500;
      var rowsDone = lastSliceStart + 180 + 300;
      var takeawayDone = takeawayDelay + 500;
      scheduler.setTotalDuration(Math.max(introDone, slicesDone, rowsDone, takeawayDone) + READING_PAUSE);
    }

    var animators = [animateTrain, animateChoose, animateTestOnce, animateCompare, animateCheck, animateExplain];

    function buildPhase(i, scheduler) {
      var fn = animators[i];
      if (fn) fn(scheduler);
    }

    function applyReducedMotion() {
      // No per-panel "settled" choreography to reapply: each panel's final
      // state is already the SSR default, and only the active one is shown.
    }

    function renderCaption(index) {
      var el = steps[index];
      captionLabel.textContent = el.getAttribute("data-step-caption-label") + ".";
      captionText.textContent = el.getAttribute("data-step-caption-text");
      var tagText = el.getAttribute("data-step-caption-tag");
      if (tag) {
        tag.textContent = tagText || "";
        tag.hidden = !tagText;
        tag.classList.toggle("is-shown", reduceMotion || index !== 1);
      }
      var noteText = el.getAttribute("data-step-caption-note");
      if (note) note.textContent = noteText || "";
      if (takeaway) takeaway.hidden = index !== max;
      if (result) result.hidden = index !== max;
      if (position) position.textContent = (index + 1) + " / " + (max + 1);
      nodes.forEach(function (node, i) {
        node.classList.toggle("is-active", i === index);
        node.classList.toggle("is-past", i < index);
      });
      panels.forEach(function (panel, i) {
        panel.classList.toggle("is-active", i === index);
      });
      if (narrowPanel) {
        narrowPanel.classList.toggle("is-active", narrowPanel.getAttribute("data-step-index") === String(index));
      }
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
