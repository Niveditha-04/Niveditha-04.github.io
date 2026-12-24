(function () {
  var films = document.querySelectorAll("[data-experiment-film]");
  if (!films.length) return;
  if (!window.FilmEngine) return;

  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  films.forEach(function (film) {
    var ticks = Array.prototype.slice.call(film.querySelectorAll("[data-experiment-tick]"));
    var toggle = film.querySelector("[data-experiment-toggle]");
    var controls = film.querySelector(".walkthrough-controls");
    var position = film.querySelector("[data-experiment-position]");
    var svg = film.querySelector("[data-experiment-svg]");
    if (!ticks.length || !svg) return;

    var max = ticks.length - 1;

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
    var txFeatureCells = qa("[data-experiment-tx-feature-cell]");
    // Each arrow is a shaft (stroke-dasharray/dashoffset, draws in
    // progressively) and a separate arrowhead chevron, which only fades in
    // once the shaft's own draw transition (0.4s) has finished, so the
    // arrowhead never floats ahead of its line.
    var arrow1Shaft = q('[data-experiment-arrow-shaft="1"]');
    var arrow1Head = q('[data-experiment-arrowhead="1"]');
    var arrow2Shaft = q('[data-experiment-arrow-shaft="2"]');
    var arrow2Head = q('[data-experiment-arrowhead="2"]');
    var arrow3Shaft = q('[data-experiment-arrow-shaft="3"]');
    var arrow3Head = q('[data-experiment-arrowhead="3"]');
    var ARROW_DRAW_MS = 400;

    var halo = q("[data-experiment-halo]");
    var distantEdges = qa('[data-experiment-edge][data-kind="distant"]');
    var targetEdges = qa('[data-experiment-edge][data-kind="target"]');
    var distantNodes = qa('[data-experiment-node][data-kind="distant"]');
    var neighborNodes = qa('[data-experiment-node][data-kind="neighbor"]');
    var targetNode = q("[data-experiment-target]");
    var signalsHop1 = qa('[data-experiment-signal][data-hop="1"]');
    var signalsHop2 = qa('[data-experiment-signal][data-hop="2"]');
    var distantSignals = qa("[data-experiment-distant-signal]");
    var neighborStrips = qa("[data-experiment-neighbor-strip]");
    var neighborStripCells = qa("[data-experiment-neighbor-strip-cell]");

    // Group distant nodes/signals by which neighbour they feed, and
    // match each selected neighbour to its own feature strip, so phase 2
    // can animate strictly by neighbourhood level: distant node to its
    // neighbour first, that neighbour to the target second.
    function byParent(list) {
      var groups = {};
      list.forEach(function (el) {
        var idx = el.getAttribute("data-parent-index");
        (groups[idx] = groups[idx] || []).push(el);
      });
      return groups;
    }
    var distantNodesByParent = byParent(distantNodes);
    var distantSignalsByParent = byParent(distantSignals);
    function qaWithin(root) {
      return Array.prototype.slice.call(root.querySelectorAll("[data-experiment-neighbor-strip-cell]"));
    }
    var stripsByNeighbor = {};
    var selectedNeighborIndexes = [];
    neighborStrips.forEach(function (g) {
      var idx = g.getAttribute("data-neighbor-index");
      stripsByNeighbor[idx] = qaWithin(g);
      selectedNeighborIndexes.push(Number(idx));
    });

    var reprCells = qa("[data-experiment-repr-cell]");
    var scoreBox = q("[data-experiment-score-box]");
    var scoreText = q("[data-experiment-score-text]");
    var scoreTextMobile = q("[data-experiment-score-text-mobile]");

    var benchmarkDivider = q("[data-experiment-benchmark-divider]");
    var benchmark = q("[data-experiment-benchmark]");
    var baselineRow = q('[data-experiment-result-row="baseline"]');
    var gnnRow = q('[data-experiment-result-row="gnn"]');
    var bestRow = q('[data-experiment-result-row="best"]');
    var baselineBar = q('[data-experiment-benchmark-bar="baseline"]');
    var gnnBar = q('[data-experiment-benchmark-bar="gnn"]');
    var bestBar = q('[data-experiment-benchmark-bar="best"]');
    var baselineValue = q('[data-experiment-benchmark-value="baseline"]');
    var gnnValue = q('[data-experiment-benchmark-value="gnn"]');
    var bestValue = q('[data-experiment-benchmark-value="best"]');

    var resultEl = q("[data-experiment-result]");

    // ---- Cumulative state setters, one per phase. Nothing is removed or
    // redrawn by a later phase: the transaction record, the network, the
    // representation and the benchmark all stay exactly as they were once
    // revealed, one continuous mechanism left to right. ----
    var phaseSetters = [
      // Phase 1/4: Transaction features. Its feature vector populates;
      // the card's border, icon and labels are static chrome, always
      // visible, never part of the timed reveal.
      {
        settled: function () {
          clsAll(txFeatureCells, "is-shown", true);
        },
        pending: function () {
          clsAll(txFeatureCells, "is-shown", false);
        },
        reveal: function (scheduler) {
          txFeatureCells.forEach(function (c, i) {
            scheduler.addStep(250 + i * 65, function () {
              cls(c, "is-shown", true);
            });
          });
          scheduler.setTotalDuration(250 + txFeatureCells.length * 65 + 250);
        },
      },

      // Phase 2/4: Neighbourhood aggregation, the intellectual centre of
      // the film, in two rounds matching GraphSAGE's two stacked
      // SAGEConv layers. Round one: every direct neighbour sends its own
      // original features to the target (first growth); at the same
      // time, every distant, two-hop node sends its own features back to
      // its neighbour, which is how that neighbour picks up two-hop
      // information in the first place. Round two: the now-enriched
      // neighbours send a second signal, carrying that two-hop
      // information on to the target (second growth, with a thin ring
      // marking the final representation). Two of the five neighbours
      // also carry a small feature strip, shown concretely gathering and
      // recolouring, to make the mechanism legible rather than abstract.
      {
        settled: function () {
          cls(arrow1Shaft, "is-drawn", true);
          cls(arrow1Head, "is-shown", true);
          clsAll(distantEdges, "is-shown", true);
          clsAll(targetEdges, "is-shown", true);
          clsAll(distantNodes, "is-shown", true);
          clsAll(neighborNodes, "is-shown", true);
          cls(targetNode, "is-shown", true);
          cls(halo, "is-shown", true);
          clsAll(distantNodes, "is-active", true);
          clsAll(neighborNodes, "is-enriched", true);
          clsAll(neighborStripCells, "is-shown", true);
          clsAll(neighborStripCells, "is-enriched", true);
          clsAll(neighborNodes, "is-active", true);
          cls(targetNode, "is-updated-1", true);
          cls(targetNode, "is-updated-2", true);
        },
        pending: function () {
          cls(arrow1Shaft, "is-drawn", false);
          cls(arrow1Head, "is-shown", false);
          clsAll(distantEdges, "is-shown", false);
          clsAll(targetEdges, "is-shown", false);
          clsAll(distantNodes, "is-shown", false);
          clsAll(neighborNodes, "is-shown", false);
          cls(targetNode, "is-shown", false);
          cls(halo, "is-shown", false);
          clsAll(distantNodes, "is-active", false);
          clsAll(neighborNodes, "is-enriched", false);
          clsAll(neighborStripCells, "is-shown", false);
          clsAll(neighborStripCells, "is-enriched", false);
          clsAll(neighborNodes, "is-active", false);
          clsAll(distantSignals, "is-shown", false);
          clsAll(distantSignals, "is-arrived", false);
          clsAll(signalsHop1, "is-shown", false);
          clsAll(signalsHop1, "is-arrived", false);
          clsAll(signalsHop2, "is-shown", false);
          clsAll(signalsHop2, "is-arrived", false);
          cls(targetNode, "is-updated-1", false);
          cls(targetNode, "is-updated-2", false);
        },
        reveal: function (scheduler) {
          scheduler.addStep(0, function () {
            cls(arrow1Shaft, "is-drawn", true);
          });
          scheduler.addStep(ARROW_DRAW_MS, function () {
            cls(arrow1Head, "is-shown", true);
          });
          scheduler.addStep(300, function () {
            cls(targetNode, "is-shown", true);
          });
          targetEdges.forEach(function (e, i) {
            scheduler.addStep(420 + i * 45, function () {
              cls(e, "is-shown", true);
            });
          });
          neighborNodes.forEach(function (n, i) {
            scheduler.addStep(460 + i * 45, function () {
              cls(n, "is-shown", true);
            });
          });
          distantEdges.forEach(function (e, i) {
            scheduler.addStep(700 + i * 30, function () {
              cls(e, "is-shown", true);
            });
          });
          distantNodes.forEach(function (n, i) {
            scheduler.addStep(730 + i * 30, function () {
              cls(n, "is-shown", true);
            });
          });
          neighborStripCells.forEach(function (c, i) {
            scheduler.addStep(760 + i * 25, function () {
              cls(c, "is-shown", true);
            });
          });

          var aggregationStart = 730 + distantNodes.length * 30 + 300;
          scheduler.addStep(aggregationStart, function () {
            cls(halo, "is-shown", true);
          });

          // Round one: distant -> neighbour (grouped) and neighbour ->
          // target (original features) run as one simultaneous round,
          // one message-passing layer computed for every node at once.
          var round1End = aggregationStart;
          neighborNodes.forEach(function (n, i) {
            var t = aggregationStart + i * 420;
            var group = distantNodesByParent[i] || [];
            var groupSignals = distantSignalsByParent[i] || [];
            groupSignals.forEach(function (s, gi) {
              scheduler.addStep(t + gi * 80, function () {
                cls(s, "is-shown", true);
              });
              scheduler.addStep(t + gi * 80 + 60, function () {
                cls(s, "is-arrived", true);
              });
            });
            var groupArrival = t + Math.max(groupSignals.length - 1, 0) * 80 + 60;
            scheduler.addStep(groupArrival + 120, function () {
              cls(n, "is-enriched", true);
              (stripsByNeighbor[i] || []).forEach(function (c) {
                cls(c, "is-enriched", true);
              });
            });

            scheduler.addStep(t, function () {
              cls(n, "is-active", true);
            });
            scheduler.addStep(t + 100, function () {
              cls(signalsHop1[i], "is-shown", true);
            });
            scheduler.addStep(t + 160, function () {
              cls(signalsHop1[i], "is-arrived", true);
            });
            round1End = Math.max(round1End, t + 160, groupArrival + 120);
          });
          scheduler.addStep(round1End + 150, function () {
            cls(targetNode, "is-updated-1", true);
          });

          // Round two starts the instant the target's first growth (a
          // 0.4s CSS transition) finishes, so one stage completes before
          // the next begins with no added, unexplained pause.
          var round2Start = round1End + 150 + 400;
          var round2End = round2Start;
          selectedNeighborIndexes.forEach(function (i, si) {
            var t = round2Start + si * 350;
            scheduler.addStep(t, function () {
              cls(signalsHop2[i], "is-shown", true);
            });
            scheduler.addStep(t + 160, function () {
              cls(signalsHop2[i], "is-arrived", true);
            });
            round2End = Math.max(round2End, t + 160);
          });
          scheduler.addStep(round2End + 150, function () {
            cls(targetNode, "is-updated-2", true);
          });
          scheduler.setTotalDuration(round2End + 150 + 400);
        },
      },

      // Phase 3/4: Learned representation. The aggregated signal becomes
      // a compact, schematic embedding, revealed only after it has
      // formed, followed by the classification output it feeds.
      {
        settled: function () {
          cls(arrow2Shaft, "is-drawn", true);
          cls(arrow2Head, "is-shown", true);
          clsAll(reprCells, "is-shown", true);
          cls(arrow3Shaft, "is-drawn", true);
          cls(arrow3Head, "is-shown", true);
          cls(scoreBox, "is-shown", true);
          cls(scoreText, "is-shown", true);
          cls(scoreTextMobile, "is-shown", true);
        },
        pending: function () {
          cls(arrow2Shaft, "is-drawn", false);
          cls(arrow2Head, "is-shown", false);
          clsAll(reprCells, "is-shown", false);
          cls(arrow3Shaft, "is-drawn", false);
          cls(arrow3Head, "is-shown", false);
          cls(scoreBox, "is-shown", false);
          cls(scoreText, "is-shown", false);
          cls(scoreTextMobile, "is-shown", false);
        },
        reveal: function (scheduler) {
          scheduler.addStep(0, function () {
            cls(arrow2Shaft, "is-drawn", true);
          });
          scheduler.addStep(ARROW_DRAW_MS, function () {
            cls(arrow2Head, "is-shown", true);
          });
          reprCells.forEach(function (c, i) {
            scheduler.addStep(200 + i * 65, function () {
              cls(c, "is-shown", true);
            });
          });
          var afterCells = 200 + reprCells.length * 65 + 150;
          scheduler.addStep(afterCells, function () {
            cls(arrow3Shaft, "is-drawn", true);
          });
          scheduler.addStep(afterCells + ARROW_DRAW_MS, function () {
            cls(arrow3Head, "is-shown", true);
            cls(scoreBox, "is-shown", true);
            cls(scoreText, "is-shown", true);
            cls(scoreTextMobile, "is-shown", true);
          });
          scheduler.setTotalDuration(afterCells + ARROW_DRAW_MS + 400);
        },
      },

      // Phase 4/4: Experimental result. The complete mechanism stays
      // visible while the measured benchmark reveals below it: one row at
      // a time, each bar sharing the same 0-1 AUC-PR scale and zero origin.
      {
        settled: function () {
          cls(benchmarkDivider, "is-shown", true);
          cls(benchmark, "is-shown", true);
          cls(baselineRow, "is-shown", true);
          cls(baselineBar, "is-shown", true);
          cls(baselineValue, "is-shown", true);
          cls(gnnRow, "is-shown", true);
          cls(gnnBar, "is-shown", true);
          cls(gnnValue, "is-shown", true);
          cls(bestRow, "is-shown", true);
          cls(bestBar, "is-shown", true);
          cls(bestValue, "is-shown", true);
          cls(resultEl, "is-revealed", true);
        },
        pending: function () {
          cls(benchmarkDivider, "is-shown", false);
          cls(benchmark, "is-shown", false);
          cls(baselineRow, "is-shown", false);
          cls(baselineBar, "is-shown", false);
          cls(baselineValue, "is-shown", false);
          cls(gnnRow, "is-shown", false);
          cls(gnnBar, "is-shown", false);
          cls(gnnValue, "is-shown", false);
          cls(bestRow, "is-shown", false);
          cls(bestBar, "is-shown", false);
          cls(bestValue, "is-shown", false);
          cls(resultEl, "is-revealed", false);
        },
        reveal: function (scheduler) {
          scheduler.addStep(0, function () {
            cls(benchmarkDivider, "is-shown", true);
          });
          scheduler.addStep(150, function () {
            cls(benchmark, "is-shown", true);
            cls(baselineRow, "is-shown", true);
            cls(baselineBar, "is-shown", true);
          });
          scheduler.addStep(850, function () {
            cls(baselineValue, "is-shown", true);
          });
          scheduler.addStep(950, function () {
            cls(gnnRow, "is-shown", true);
            cls(gnnBar, "is-shown", true);
          });
          scheduler.addStep(1650, function () {
            cls(gnnValue, "is-shown", true);
          });
          scheduler.addStep(1750, function () {
            cls(bestRow, "is-shown", true);
            cls(bestBar, "is-shown", true);
          });
          scheduler.addStep(2450, function () {
            cls(bestValue, "is-shown", true);
          });
          scheduler.addStep(2750, function () {
            cls(resultEl, "is-revealed", true);
          });
          scheduler.setTotalDuration(2750 + 500);
        },
      },
    ];

    function buildPhase(i, scheduler) {
      instantSet(function () {
        for (var p = 0; p < i; p++) phaseSetters[p].settled();
        for (var n = i; n <= max; n++) phaseSetters[n].pending();
      });
      phaseSetters[i].reveal(scheduler);
    }

    function applyReducedMotion(maxIdx) {
      instantSet(function () {
        for (var p = 0; p <= maxIdx; p++) phaseSetters[p].settled();
      });
    }

    function renderCaption(index) {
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
