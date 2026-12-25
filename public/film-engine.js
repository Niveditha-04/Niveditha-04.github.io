(function () {
  // Shared playback engine for the project walkthrough "films" (LendSight,
  // TicketGraph, Multimodal AdScorer). One authoritative timeline per film:
  // every sub-step (a fading neuron, a drawn arrow, a typed character) and
  // the advance to the next stage are scheduled off the SAME elapsed-time
  // clock, so pausing freezes everything at once and resuming continues
  // from that exact position instead of re-triggering or skipping.

  // A scheduler owns one stage's choreography. Steps are {delay, fn, fired}
  // pairs; "elapsed" is derived from a start timestamp plus whatever elapsed
  // before the last pause, so pause/resume never loses or redoes a step.
  function createScheduler(root) {
    var steps = [];
    var totalDuration = 0;
    var completeFn = null;
    var elapsedBeforeRun = 0;
    var runStartTime = null;
    var pendingTimer = null;

    function now() {
      return window.performance && performance.now ? performance.now() : Date.now();
    }

    function elapsed() {
      if (runStartTime === null) return elapsedBeforeRun;
      return elapsedBeforeRun + (now() - runStartTime);
    }

    function clearPending() {
      if (pendingTimer) {
        clearTimeout(pendingTimer);
        pendingTimer = null;
      }
    }

    // CSS transitions and animations run on the compositor's own clock, not
    // ours, so freezing our scheduler alone would not stop a mid-flight
    // fade or stroke-draw. The Web Animations API lets us pause and resume
    // those directly, at their exact current value.
    function forEachAnimation(fn) {
      if (!root || !root.getAnimations) return;
      var list;
      try {
        list = root.getAnimations({ subtree: true });
      } catch (e) {
        return;
      }
      list.forEach(function (a) {
        try {
          fn(a);
        } catch (e) {
          /* ignore */
        }
      });
    }

    // Picks the unfired step with the smallest delay, not just the first
    // one in insertion order, so steps stay correctly sequenced even if a
    // later one was added to the queue before an earlier one.
    function nextUnfired() {
      var best = null;
      for (var i = 0; i < steps.length; i++) {
        if (!steps[i].fired && (best === null || steps[i].delay < best.delay)) {
          best = steps[i];
        }
      }
      return best;
    }

    function armNext() {
      clearPending();
      if (runStartTime === null) return;
      var e = elapsed();
      var step = nextUnfired();
      if (!step) {
        var remain = totalDuration - e;
        if (remain <= 0) {
          var fn = completeFn;
          if (fn) fn();
          return;
        }
        pendingTimer = setTimeout(function () {
          pendingTimer = null;
          var fn2 = completeFn;
          if (fn2) fn2();
        }, remain);
        return;
      }
      var remain2 = step.delay - e;
      if (remain2 <= 0) {
        step.fired = true;
        step.fn();
        armNext();
      } else {
        pendingTimer = setTimeout(function () {
          pendingTimer = null;
          step.fired = true;
          step.fn();
          armNext();
        }, remain2);
      }
    }

    return {
      reset: function () {
        clearPending();
        forEachAnimation(function (a) {
          a.cancel();
        });
        steps = [];
        totalDuration = 0;
        elapsedBeforeRun = 0;
        runStartTime = null;
      },
      addStep: function (delay, fn) {
        steps.push({ delay: delay, fn: fn, fired: false });
      },
      setTotalDuration: function (ms) {
        totalDuration = ms;
      },
      onComplete: function (fn) {
        completeFn = fn;
      },
      start: function () {
        if (runStartTime !== null) return;
        runStartTime = now();
        forEachAnimation(function (a) {
          if (a.playState === "paused") a.play();
        });
        armNext();
      },
      pause: function () {
        if (runStartTime === null) return;
        elapsedBeforeRun = elapsed();
        runStartTime = null;
        clearPending();
        forEachAnimation(function (a) {
          if (a.playState === "running") a.pause();
        });
      },
      isRunning: function () {
        return runStartTime !== null;
      },
    };
  }

  // The full playback lifecycle (ticks, toggle, hover-pause, viewport-gated
  // autoplay) shared by every film. `config.buildPhase(index, scheduler)`
  // must synchronously reset all phases' DOM to the right settled/pending
  // state and, for the active one, populate the scheduler with its steps
  // and total duration; it must never start the scheduler itself.
  function create(config) {
    var film = config.film;
    var ticks = config.ticks || [];
    var toggle = config.toggle;
    var controls = config.controls;
    var max = config.max;
    var reduceMotion = config.reduceMotion;

    if (!film || max < 0) return;

    var index = 0;
    var running = false;
    var hovering = false;
    var visible = false;
    var userPaused = false;
    var hasAutoPlayed = false;
    var pauseAfterThisPhase = false;
    var settledAtEnd = false;
    var builtIndex = -1;

    var scheduler = createScheduler(film);

    function setButtonState(state) {
      if (!toggle) return;
      toggle.setAttribute("data-state", state);
      toggle.setAttribute("aria-label", state === "pause" ? "Pause" : state === "play" ? "Play" : "Replay");
    }

    // pauseAfterThisPhase is only ever true while catching up to a step
    // the user just jumped to directly (goTo below): clicking, and in
    // most browsers focusing, that step's own tick is what starts this
    // catch-up, so it must not immediately pause itself as "hovering"
    // the controls it was just clicked in, or that step would never
    // finish revealing until the user clicked elsewhere first.
    function shouldRun() {
      if (pauseAfterThisPhase) return running;
      return running && visible && !hovering;
    }

    function syncScheduler() {
      if (shouldRun()) {
        if (!scheduler.isRunning()) scheduler.start();
      } else if (scheduler.isRunning()) {
        scheduler.pause();
      }
    }

    function enterPhase(i) {
      scheduler.pause();
      scheduler.reset();
      builtIndex = i;
      config.buildPhase(i, scheduler);
    }

    function ensureBuilt(i) {
      if (builtIndex !== i) enterPhase(i);
    }

    scheduler.onComplete(function () {
      if (pauseAfterThisPhase) {
        pauseAfterThisPhase = false;
        running = false;
        settledAtEnd = index < max;
        setButtonState(index >= max ? "again" : "play");
        return;
      }
      if (index >= max) {
        running = false;
        setButtonState("again");
        return;
      }
      index += 1;
      config.renderCaption(index);
      ensureBuilt(index);
      syncScheduler();
    });

    function play() {
      running = true;
      pauseAfterThisPhase = false;
      setButtonState("pause");
      if (settledAtEnd) {
        settledAtEnd = false;
        if (index < max) {
          index += 1;
          config.renderCaption(index);
        }
        builtIndex = -1;
      }
      ensureBuilt(index);
      syncScheduler();
    }

    function pause() {
      running = false;
      setButtonState("play");
      syncScheduler();
    }

    function restart() {
      index = 0;
      userPaused = false;
      pauseAfterThisPhase = false;
      settledAtEnd = false;
      running = true;
      builtIndex = -1;
      setButtonState("pause");
      config.renderCaption(0);
      ensureBuilt(0);
      syncScheduler();
    }

    function goTo(i) {
      index = Math.max(0, Math.min(max, i));
      userPaused = true;
      pauseAfterThisPhase = true;
      settledAtEnd = false;
      running = true;
      builtIndex = -1;
      setButtonState("pause");
      config.renderCaption(index);
      ensureBuilt(index);
      syncScheduler();
    }

    function suppressMouseFocus(el) {
      el.addEventListener("mousedown", function (e) {
        e.preventDefault();
      });
    }

    ticks.forEach(function (tick, i) {
      suppressMouseFocus(tick);
      tick.addEventListener("click", function () {
        goTo(i);
      });
    });

    if (toggle) {
      suppressMouseFocus(toggle);
      toggle.addEventListener("click", function () {
        var state = toggle.getAttribute("data-state");
        if (state === "pause") {
          userPaused = true;
          pause();
        } else if (state === "play") {
          userPaused = false;
          play();
        } else {
          restart();
        }
      });
    }

    if (controls) {
      controls.addEventListener("mouseenter", function () {
        hovering = true;
        syncScheduler();
      });
      controls.addEventListener("mouseleave", function () {
        hovering = false;
        syncScheduler();
      });
      controls.addEventListener("focusin", function () {
        hovering = true;
        syncScheduler();
      });
      controls.addEventListener("focusout", function () {
        hovering = false;
        syncScheduler();
      });
    }

    index = 0;
    config.renderCaption(0);
    setButtonState("play");

    if (reduceMotion) {
      config.applyReducedMotion(max);
      return;
    }

    function onVisibilityChange(nowVisible) {
      visible = nowVisible;
      if (visible && !hasAutoPlayed && index === 0 && !userPaused) {
        hasAutoPlayed = true;
        running = true;
        pauseAfterThisPhase = false;
        setButtonState("pause");
        ensureBuilt(0);
      }
      syncScheduler();
    }

    if ("IntersectionObserver" in window) {
      var observer = new IntersectionObserver(
        function (entries) {
          entries.forEach(function (entry) {
            onVisibilityChange(entry.isIntersecting && entry.intersectionRatio >= 0.2);
          });
        },
        { threshold: 0.2 }
      );
      observer.observe(film);
    } else {
      onVisibilityChange(true);
    }
  }

  // Below 480px a drawing takes its second set of positions, written on each
  // part as data-narrow="attribute=value|attribute=value".
  function refit(film) {
    var parts = Array.prototype.map.call(film.querySelectorAll("[data-narrow]"), function (el) {
      return {
        el: el,
        values: el.getAttribute("data-narrow").split("|").map(function (pair) {
          var at = pair.indexOf("=");
          var name = pair.slice(0, at);
          return { name: name, narrow: pair.slice(at + 1), wide: el.getAttribute(name) };
        }),
      };
    });
    var narrow = false;
    function check() {
      if (narrow === film.clientWidth < 480) return;
      narrow = !narrow;
      film.classList.add("film-no-transition");
      film.classList.toggle("is-narrow", narrow);
      parts.forEach(function (part) {
        part.values.forEach(function (v) {
          var value = narrow ? v.narrow : v.wide;
          if (value === null) part.el.removeAttribute(v.name);
          else part.el.setAttribute(v.name, value);
        });
      });
      void film.getBoundingClientRect();
      film.classList.remove("film-no-transition");
    }
    check();
    new ResizeObserver(check).observe(film);
  }
  document.querySelectorAll("[data-film], [data-hybrid-film], [data-compression-film]").forEach(refit);

  window.FilmEngine = { create: create };
})();
