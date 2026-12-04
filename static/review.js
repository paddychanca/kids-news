(function () {
  var URL_ = window.REVIEW_URL || "";
  var pinBox = document.getElementById("pin");
  var showBtn = document.getElementById("show");
  var status = document.getElementById("status");
  var list = document.getElementById("list");

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  }

  // Same reply format as the news page: optional LANGUAGE line, then parts
  // separated by lines of === (transcript, feedback, parent note, ratings).
  function splitReply(text) {
    text = text.replace(/^\s*LANGUAGE\s*:\s*(en|fr)\b[^\n]*\n?/i, "");
    var parts = text.split(/^\s*===\s*$/m).map(function (p) { return p.trim(); });
    function strip(p, label) {
      return (p || "").replace(new RegExp("^" + label + "\\s*:?\\s*", "i"), "").trim();
    }
    if (parts.length >= 3) {
      return {
        said: strip(parts[0], "WHAT YOU SAID"),
        feedback: strip(parts[1], "FEEDBACK"),
        parent: strip(parts[2], "NOTE FOR PARENT"),
        ratings: strip(parts.slice(3).join("\n\n"), "RATINGS")
      };
    }
    return { said: "", feedback: text.trim(), parent: "", ratings: "" };
  }

  function when(iso) {
    var d = new Date(iso);
    if (isNaN(d)) return "";
    return d.toLocaleDateString(undefined, { weekday: "short", year: "numeric", month: "short", day: "numeric" }) +
      ", " + d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  }

  function render(items) {
    list.textContent = "";
    if (!items.length) {
      list.appendChild(el("p", "empty", "No feedback saved yet."));
      return;
    }
    items.forEach(function (it) {
      var card = el("article", "card");
      var line = when(it.date) + (it.section ? " · " + it.section : "");
      card.appendChild(el("p", "source-line", line));
      card.appendChild(el("h2", null, it.headline || it.original_title || "Story"));
      if (it.link) {
        var a = el("a", "btn", "Read the original story");
        a.href = it.link;
        a.target = "_blank";
        a.rel = "noopener noreferrer";
        var row = el("div", "buttons");
        row.appendChild(a);
        card.appendChild(row);
      }
      var r = splitReply(it.text || "");
      var box = el("div", "review");
      function section(title, body) {
        if (!body) return;
        box.appendChild(el("p", "review-title", title));
        box.appendChild(el("p", "review-body", body));
      }
      section("What he said", r.said);
      section("Feedback", r.feedback);
      section("Note for Dad", r.parent);
      section("Ratings (grade 5)", r.ratings);
      card.appendChild(box);
      list.appendChild(card);
    });
  }

  function load() {
    if (!URL_) { status.textContent = "Feedback is not set up yet."; return; }
    if (!pinBox.value) { pinBox.focus(); return; }
    showBtn.disabled = true;
    status.textContent = "Loading…";
    fetch(URL_, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ pin: pinBox.value, action: "history" })
    }).then(function (resp) {
      return resp.json();
    }).then(function (data) {
      showBtn.disabled = false;
      if (data && data.items) {
        pinBox.value = "";
        status.textContent = data.items.length + " saved.";
        render(data.items);
      } else if (data && data.error === "pin") {
        pinBox.value = "";
        status.textContent = "That PIN is not right.";
      } else if (data && data.error === "locked") {
        status.textContent = "Too many wrong PINs. Try again in an hour.";
      } else {
        status.textContent = "Something went wrong. Please try again.";
      }
    }).catch(function () {
      showBtn.disabled = false;
      status.textContent = "Something went wrong. Please try again.";
    });
  }

  showBtn.addEventListener("click", load);
  pinBox.addEventListener("keydown", function (e) { if (e.key === "Enter") load(); });
})();
