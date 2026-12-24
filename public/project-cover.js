(function () {
  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function safePlay(video) {
    try {
      var result = video.play();
      if (result && typeof result.catch === "function") {
        result.catch(function () {});
      }
    } catch (err) {}
  }

  var images = document.querySelectorAll(".project-cover-image");
  if (images.length && !reduceMotion) {
    if ("IntersectionObserver" in window) {
      var imgIo = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          entry.target.classList.toggle("is-visible", entry.isIntersecting);
        });
      }, { rootMargin: "100px" });
      images.forEach(function (el) {
        imgIo.observe(el);
      });
    } else {
      images.forEach(function (el) {
        el.classList.add("is-visible");
      });
    }
  }

  // Covers always autoplay and loop, scrolled into view or not, reduced
  // motion or not: unlike the explanatory films, a cover is decorative
  // and never needs to pause, so nothing here watches scroll position.
  var videos = document.querySelectorAll(".project-cover-video");
  if (videos.length) {
    var retryPlay = function () {
      videos.forEach(function (video) {
        video.muted = true;
        safePlay(video);
      });
    };
    retryPlay();
    var retried = false;
    var retryOnce = function () {
      if (retried) return;
      retried = true;
      retryPlay();
      window.removeEventListener("touchstart", retryOnce);
      window.removeEventListener("scroll", retryOnce);
    };
    window.addEventListener("touchstart", retryOnce, { passive: true, once: true });
    window.addEventListener("scroll", retryOnce, { passive: true, once: true });
  }

  var canvases = document.querySelectorAll("canvas.project-cover");
  if (!canvases.length) return;

  var VERT = "attribute vec2 a_pos;" +
    "void main(){gl_Position=vec4(a_pos,0.0,1.0);}";

  var FRAG = "precision mediump float;" +
    "uniform vec2 u_res;" +
    "uniform float u_time;" +
    "uniform vec3 u_base;" +
    "uniform vec3 u_mid;" +
    "uniform vec3 u_high;" +
    "void main(){" +
    "vec2 uv=gl_FragCoord.xy/u_res;" +
    "float aspect=u_res.x/u_res.y;" +
    "vec2 p=vec2(uv.x*aspect,uv.y);" +
    "float t=u_time;" +
    "float a1=p.x*1.6+p.y*0.9+t*0.06;" +
    "float a2=p.x*-1.1+p.y*1.7-t*0.045+2.0;" +
    "float w1=sin(a1);" +
    "float w2=sin(a2);" +
    "float flow=w1*0.6+w2*0.4;" +
    "float n=smoothstep(-0.9,0.9,flow);" +
    "vec3 col=mix(u_base,u_mid,n);" +
    "float pool=sin(p.x*0.7-p.y*0.5+t*0.03+4.0);" +
    "col=mix(col,u_mid,smoothstep(0.3,0.9,pool)*0.25);" +
    "float ridge=pow(max(0.0,cos(a1)),24.0);" +
    "float ridge2=pow(max(0.0,cos(a2+0.6)),30.0)*0.6;" +
    "float highlight=clamp(ridge+ridge2,0.0,1.0);" +
    "col=mix(col,u_high,highlight);" +
    "vec2 c=p-vec2(aspect*0.5,0.5);" +
    "float vig=1.0-smoothstep(0.55,1.3,length(c));" +
    "col*=mix(0.9,1.0,vig);" +
    "gl_FragColor=vec4(col,1.0);" +
    "}";

  function hexToVec3(hex) {
    var v = hex.replace("#", "");
    var r = parseInt(v.substring(0, 2), 16) / 255;
    var g = parseInt(v.substring(2, 4), 16) / 255;
    var b = parseInt(v.substring(4, 6), 16) / 255;
    return [r, g, b];
  }

  function compile(gl, type, src) {
    var sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      gl.deleteShader(sh);
      return null;
    }
    return sh;
  }

  function setup(canvas) {
    var gl = canvas.getContext("webgl") || canvas.getContext("experimental-webgl");
    if (!gl) return;

    var vs = compile(gl, gl.VERTEX_SHADER, VERT);
    var fs = compile(gl, gl.FRAGMENT_SHADER, FRAG);
    if (!vs || !fs) return;

    var program = gl.createProgram();
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return;
    gl.useProgram(program);

    var buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    var posLoc = gl.getAttribLocation(program, "a_pos");
    gl.enableVertexAttribArray(posLoc);
    gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

    var resLoc = gl.getUniformLocation(program, "u_res");
    var timeLoc = gl.getUniformLocation(program, "u_time");
    var baseLoc = gl.getUniformLocation(program, "u_base");
    var midLoc = gl.getUniformLocation(program, "u_mid");
    var highLoc = gl.getUniformLocation(program, "u_high");

    var base = hexToVec3(canvas.dataset.coverBase || "#1b1340");
    var mid = hexToVec3(canvas.dataset.coverMid || "#6d3fb5");
    var high = hexToVec3(canvas.dataset.coverHighlight || "#e3a85e");
    gl.uniform3f(baseLoc, base[0], base[1], base[2]);
    gl.uniform3f(midLoc, mid[0], mid[1], mid[2]);
    gl.uniform3f(highLoc, high[0], high[1], high[2]);

    var raf = null;
    var running = false;
    var visible = false;
    var startTime = null;

    function resize() {
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      var w = Math.round(canvas.clientWidth * dpr);
      var h = Math.round(canvas.clientHeight * dpr);
      if (w > 0 && h > 0 && (canvas.width !== w || canvas.height !== h)) {
        canvas.width = w;
        canvas.height = h;
        gl.viewport(0, 0, w, h);
        gl.uniform2f(resLoc, w, h);
      }
    }

    function draw(time) {
      resize();
      gl.uniform1f(timeLoc, time);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    function frame(now) {
      if (!running) return;
      if (startTime === null) startTime = now;
      draw((now - startTime) / 1000);
      raf = requestAnimationFrame(frame);
    }

    function start() {
      if (running) return;
      running = true;
      raf = requestAnimationFrame(frame);
    }

    function stop() {
      running = false;
      if (raf) cancelAnimationFrame(raf);
      raf = null;
    }

    resize();
    draw(0);

    if (reduceMotion) return;

    var io = new IntersectionObserver(function (entries) {
      visible = entries[0].isIntersecting;
      if (visible) start();
      else stop();
    }, { rootMargin: "100px" });
    io.observe(canvas);

    window.addEventListener("resize", function () {
      if (visible) resize();
    });
  }

  canvases.forEach(setup);
})();
