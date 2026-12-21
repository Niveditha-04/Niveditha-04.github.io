(function () {
  var dialog = document.getElementById("search-dialog");
  var input = document.getElementById("search-input");
  var resultsList = document.getElementById("search-results");
  var emptyMsg = document.getElementById("search-empty");
  var toggleBtns = document.querySelectorAll("[data-search-toggle]");
  if (!dialog || !input || !resultsList) return;

  var isMac = navigator.platform && navigator.platform.toUpperCase().indexOf("MAC") !== -1;
  var indexUrl = dialog.getAttribute("data-index-src");
  var entries = [];
  var loaded = false;

  function loadIndex() {
    if (loaded) return Promise.resolve();
    return fetch(indexUrl)
      .then(function (res) {
        return res.json();
      })
      .then(function (data) {
        entries = data;
        loaded = true;
      })
      .catch(function () {
        entries = [];
      });
  }

  function openDialog() {
    loadIndex().then(function () {
      if (typeof dialog.showModal === "function") {
        dialog.showModal();
      } else {
        dialog.setAttribute("open", "");
      }
      input.value = "";
      renderResults("");
      input.focus();
    });
  }

  function closeDialog() {
    if (typeof dialog.close === "function") {
      dialog.close();
    } else {
      dialog.removeAttribute("open");
    }
  }

  function renderResults(query) {
    resultsList.innerHTML = "";
    var q = query.trim().toLowerCase();
    var pool = !q
      ? entries.slice(0, 8)
      : entries
          .filter(function (e) {
            return (
              e.title.toLowerCase().indexOf(q) !== -1 ||
              (e.subtitle && e.subtitle.toLowerCase().indexOf(q) !== -1)
            );
          })
          .slice(0, 8);

    if (emptyMsg) emptyMsg.hidden = pool.length > 0;

    pool.forEach(function (entry) {
      var li = document.createElement("li");
      var a = document.createElement("a");
      a.href = entry.url;
      a.className = "search-result";

      var title = document.createElement("span");
      title.className = "search-result-title";
      title.textContent = entry.title;
      a.appendChild(title);

      if (entry.subtitle) {
        var sub = document.createElement("span");
        sub.className = "search-result-subtitle";
        sub.textContent = entry.subtitle;
        a.appendChild(sub);
      }

      li.appendChild(a);
      resultsList.appendChild(li);
    });
  }

  input.addEventListener("input", function () {
    renderResults(input.value);
  });

  input.addEventListener("keydown", function (e) {
    // type="search" clears its value on Escape and stops the keydown from
    // reaching <dialog>'s native close-on-Escape handling, so it has to be
    // closed explicitly here instead.
    if (e.key === "Escape") {
      e.preventDefault();
      closeDialog();
      return;
    }
    if (e.key === "ArrowDown") {
      e.preventDefault();
      var first = resultsList.querySelector("a");
      if (first) first.focus();
    }
  });

  resultsList.addEventListener("keydown", function (e) {
    var items = Array.prototype.slice.call(resultsList.querySelectorAll("a"));
    var idx = items.indexOf(document.activeElement);
    if (e.key === "ArrowDown") {
      e.preventDefault();
      var next = items[idx + 1] || items[0];
      next.focus();
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (idx <= 0) {
        input.focus();
      } else {
        items[idx - 1].focus();
      }
    }
  });

  dialog.addEventListener("click", function (e) {
    if (e.target === dialog) closeDialog();
  });

  toggleBtns.forEach(function (btn) {
    btn.addEventListener("click", function () {
      openDialog();
    });
  });

  document.addEventListener("keydown", function (e) {
    var mod = isMac ? e.metaKey : e.ctrlKey;
    if (mod && (e.key === "k" || e.key === "K")) {
      e.preventDefault();
      if (dialog.open) {
        closeDialog();
      } else {
        openDialog();
      }
    }
  });
})();
