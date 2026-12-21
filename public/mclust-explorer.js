(function () {
  var script = document.currentScript;
  var src = script && script.getAttribute("data-src");
  var canvasWrap = document.querySelector(".canvas-wrap");
  var canvas = document.querySelector(".explorer-canvas");
  var tooltip = document.querySelector(".explorer-tooltip");
  var legend = document.querySelector(".legend");
  var status = document.querySelector(".explorer-status");
  var hubBtn = document.getElementById("hub-cycle-btn");
  var hubAnnouncement = document.querySelector(".hub-announcement");
  if (!canvas || !legend || !src) return;

  // A small colorblind-safe categorical palette (the site's accent color
  // first, then distinct hues) — a scatter plot needs several distinguishable
  // colors, unlike the rest of the page's single-accent chrome.
  var PALETTE = ["#4b2a86", "#117733", "#cc6677", "#88ccee", "#ddcc77", "#aa4499", "#44aa99", "#999933"];
  var rootStyle = getComputedStyle(document.documentElement);
  var ACCENT_COLOR = (rootStyle.getPropertyValue("--color-accent") || "#4b2a86").trim();
  var HUB_OUTLINE = (rootStyle.getPropertyValue("--color-text") || "#1a1a1a").trim();
  var RULE_COLOR = (rootStyle.getPropertyValue("--color-rule") || "#e6e2da").trim();

  fetch(src)
    .then(function (res) {
      if (!res.ok) throw new Error("missing");
      return res.json();
    })
    .then(init)
    .catch(function () {
      if (status) status.textContent = "Cluster data isn't available right now.";
    });

  function init(data) {
    var clusters = data.clusters || [];
    var hubGenes = data.hubGenes || [];
    // Hub points must render last (on top), so sort non-hub first.
    var points = (data.points || []).slice().sort(function (a, b) {
      return (a.hub ? 1 : 0) - (b.hub ? 1 : 0);
    });

    var visible = {};
    clusters.forEach(function (c) {
      visible[c] = true;
    });

    clusters.forEach(function (c, i) {
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "legend-chip";
      btn.setAttribute("aria-pressed", "true");

      var swatch = document.createElement("span");
      swatch.className = "legend-swatch palette-" + (i % PALETTE.length);
      swatch.setAttribute("aria-hidden", "true");

      btn.appendChild(swatch);
      btn.appendChild(document.createTextNode("Cluster " + c));
      btn.addEventListener("click", function () {
        visible[c] = !visible[c];
        btn.setAttribute("aria-pressed", visible[c] ? "true" : "false");
        hubIndex = -1;
        draw();
      });
      legend.appendChild(btn);
    });

    var xs = points.map(function (p) {
      return p.pc1;
    });
    var ys = points.map(function (p) {
      return p.pc2;
    });
    var minX = Math.min.apply(null, xs);
    var maxX = Math.max.apply(null, xs);
    var minY = Math.min.apply(null, ys);
    var maxY = Math.max.apply(null, ys);

    var ctx = canvas.getContext("2d");
    var w = canvas.width;
    var h = canvas.height;
    var pad = 30;

    function toPx(p) {
      var x = pad + ((p.pc1 - minX) / (maxX - minX || 1)) * (w - pad * 2);
      var y = h - pad - ((p.pc2 - minY) / (maxY - minY || 1)) * (h - pad * 2);
      return [x, y];
    }

    // Canvas internal resolution (640x440) vs its displayed CSS size can
    // differ (it scales to fit the card), so pointer coordinates need this
    // ratio to map back onto the drawing's coordinate space.
    function canvasScale() {
      var rect = canvas.getBoundingClientRect();
      return { x: w / rect.width, y: h / rect.height, rect: rect };
    }

    function nearestVisiblePoint(px, py) {
      var best = null;
      var bestDist = 10; // px threshold in canvas coordinate space
      points.forEach(function (p) {
        if (!visible[p.cluster]) return;
        var xy = toPx(p);
        var d = Math.hypot(xy[0] - px, xy[1] - py);
        if (d < bestDist) {
          bestDist = d;
          best = p;
        }
      });
      return best;
    }

    var hubPoints = hubGenes
      .map(function (name) {
        return points.find(function (p) {
          return p.gene === name && p.hub;
        });
      })
      .filter(Boolean);
    var hubIndex = -1;

    if (hubBtn && hubPoints.length > 0) {
      hubBtn.hidden = false;
      hubBtn.textContent = "Hub genes (" + hubPoints.length + ")";
      hubBtn.addEventListener("click", function () {
        hubIndex = (hubIndex + 1) % hubPoints.length;
        var p = hubPoints[hubIndex];
        if (!visible[p.cluster]) {
          visible[p.cluster] = true;
          var chip = Array.prototype.find.call(legend.querySelectorAll(".legend-chip"), function (b) {
            return b.textContent.indexOf("Cluster " + p.cluster) !== -1;
          });
          if (chip) chip.setAttribute("aria-pressed", "true");
        }
        draw();
        if (hubAnnouncement) {
          hubAnnouncement.textContent =
            p.gene + ", cluster " + p.cluster + " (hub gene " + (hubIndex + 1) + " of " + hubPoints.length + ")";
        }
      });
    }

    // The tooltip follows the cursor to an arbitrary pixel position, which
    // a strict CSP with no 'unsafe-inline' blocks as an inline style. A rule
    // already present in an external, same-origin stylesheet is not itself
    // an inline style, so its own CSSOM style object can be mutated freely;
    // this inserts one such rule once and repositions it instead of the
    // element's style attribute.
    var tooltipRule = (function () {
      for (var i = 0; i < document.styleSheets.length; i++) {
        try {
          var sheet = document.styleSheets[i];
          var index = sheet.insertRule(".explorer-tooltip.is-positioned { left: 0; top: 0; }", sheet.cssRules.length);
          tooltip.classList.add("is-positioned");
          return sheet.cssRules[index].style;
        } catch (e) {
          continue;
        }
      }
      return null;
    })();

    function showTooltip(p, clientX, clientY) {
      if (!tooltip || !canvasWrap) return;
      var wrapRect = canvasWrap.getBoundingClientRect();
      tooltip.textContent = p.gene + ", cluster " + p.cluster;
      tooltip.hidden = false;
      if (tooltipRule) {
        tooltipRule.left = clientX - wrapRect.left + 10 + "px";
        tooltipRule.top = clientY - wrapRect.top + 10 + "px";
      }
    }

    function hideTooltip() {
      if (tooltip) tooltip.hidden = true;
    }

    canvas.addEventListener("mousemove", function (e) {
      var scale = canvasScale();
      var px = (e.clientX - scale.rect.left) * scale.x;
      var py = (e.clientY - scale.rect.top) * scale.y;
      var p = nearestVisiblePoint(px, py);
      if (p) {
        showTooltip(p, e.clientX, e.clientY);
      } else {
        hideTooltip();
      }
    });

    canvas.addEventListener("mouseleave", hideTooltip);

    canvas.addEventListener("touchstart", function (e) {
      if (!e.touches || e.touches.length === 0) return;
      var touch = e.touches[0];
      var scale = canvasScale();
      var px = (touch.clientX - scale.rect.left) * scale.x;
      var py = (touch.clientY - scale.rect.top) * scale.y;
      var p = nearestVisiblePoint(px, py);
      if (p) {
        e.preventDefault();
        showTooltip(p, touch.clientX, touch.clientY);
      } else {
        hideTooltip();
      }
    });

    function draw() {
      ctx.clearRect(0, 0, w, h);
      ctx.strokeStyle = RULE_COLOR;
      ctx.strokeRect(pad, pad, w - pad * 2, h - pad * 2);

      var shown = 0;
      points.forEach(function (p) {
        if (!visible[p.cluster]) return;
        shown++;
        var xy = toPx(p);
        var idx = clusters.indexOf(p.cluster);
        var color = PALETTE[idx % PALETTE.length];
        var isCurrentHub = hubIndex !== -1 && hubPoints[hubIndex] === p;

        if (p.hub) {
          ctx.fillStyle = color;
          ctx.globalAlpha = 0.9;
          ctx.beginPath();
          ctx.arc(xy[0], xy[1], isCurrentHub ? 6.5 : 5, 0, Math.PI * 2);
          ctx.fill();
          ctx.lineWidth = isCurrentHub ? 2.5 : 1.5;
          ctx.strokeStyle = isCurrentHub ? ACCENT_COLOR : HUB_OUTLINE;
          ctx.stroke();
          ctx.globalAlpha = 1;
          ctx.fillStyle = HUB_OUTLINE;
          ctx.font = "11px sans-serif";
          ctx.fillText(p.gene, xy[0] + 8, xy[1] - 8);
        } else {
          ctx.fillStyle = color;
          ctx.globalAlpha = 0.65;
          ctx.beginPath();
          ctx.arc(xy[0], xy[1], 2.5, 0, Math.PI * 2);
          ctx.fill();
        }
      });
      ctx.globalAlpha = 1;

      if (status) {
        var visibleClusterCount = clusters.filter(function (c) {
          return visible[c];
        }).length;
        status.textContent =
          "Showing " + shown + " of " + points.length + " points across " +
          visibleClusterCount + " of " + clusters.length + " clusters.";
      }
    }

    draw();
  }
})();
