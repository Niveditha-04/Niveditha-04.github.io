(function () {
  var ADVANCE_MS = 3500;
  var FADE_MS = 400;
  var motionOk = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  document.querySelectorAll(".now-ticker").forEach(function (ticker) {
    var items = Array.prototype.slice.call(ticker.querySelectorAll("[data-ticker-item]"));
    if (items.length < 2) return;

    ticker.classList.add("is-enhanced");

    var index = 0;
    var hovering = false;
    var focusing = false;

    function setActive(i) {
      items.forEach(function (item, idx) {
        var active = idx === i;
        item.classList.toggle("is-active", active);
        item.setAttribute("aria-hidden", active ? "false" : "true");
        var link = item.querySelector("a");
        if (link) {
          if (active) link.removeAttribute("tabindex");
          else link.setAttribute("tabindex", "-1");
        }
      });
    }

    // Fade the current item fully out before the next fades in, rather than
    // crossfading both at once, so their texts never overlap mid-transition.
    // The extra pause past FADE_MS gives the browser a frame to finish
    // painting opacity: 0 before the next item starts fading in, so a slow
    // frame can't catch both items partially visible at once.
    function advance() {
      if (hovering || focusing) return;
      items[index].classList.remove("is-active");
      items[index].setAttribute("aria-hidden", "true");
      setTimeout(function () {
        index = (index + 1) % items.length;
        setActive(index);
      }, FADE_MS + 80);
    }

    ticker.addEventListener("mouseenter", function () {
      hovering = true;
    });
    ticker.addEventListener("mouseleave", function () {
      hovering = false;
    });
    ticker.addEventListener("focusin", function () {
      focusing = true;
    });
    ticker.addEventListener("focusout", function () {
      focusing = false;
    });

    setActive(index);
    if (motionOk) setInterval(advance, ADVANCE_MS);
  });
})();
