(function () {
  var data = JSON.parse(document.getElementById("edition-data").textContent);
  var names = Object.keys(data);
  var tabsEl = document.getElementById("tabs");
  var storiesEl = document.getElementById("stories");
  var langBtn = document.getElementById("lang-toggle");
  var footerNote = document.getElementById("footer-note");

  var lang = "en";
  var currentTab = null;

  var UI = {
    en: {
      from: "From ",
      simple: "Simpler please",
      normal: "Back to normal",
      read: "\uD83D\uDD0A Read to me",
      original: "Read the original story",
      why: "Why it matters: ",
      quiz: "Quick quiz: ",
      correct: "Correct! ",
      wrong: "Not quite. ",
      empty: "No stories here today.",
      toggle: "Fran\u00e7ais",
      nosound: "Reading aloud is not available",
      footer: "These stories are rewritten by AI for young readers. Tap \"Read the original story\" to see what the news organization published."
    },
    fr: {
      from: "Source : ",
      simple: "Plus simple, s'il te pla\u00eet",
      normal: "Retour \u00e0 la version normale",
      read: "\uD83D\uDD0A Lis-moi l'article",
      original: "Lire l'article original",
      why: "Pourquoi c'est important : ",
      quiz: "Petit quiz : ",
      correct: "Bravo ! ",
      wrong: "Pas tout \u00e0 fait. ",
      empty: "Aucun article ici aujourd'hui.",
      toggle: "English",
      nosound: "La lecture \u00e0 voix haute n'est pas disponible",
      footer: "Ces articles sont r\u00e9\u00e9crits par une IA pour les jeunes lecteurs. Appuie sur \u00ab Lire l'article original \u00bb pour voir ce que le m\u00e9dia a publi\u00e9."
    }
  };

  var TAB_NAMES_FR = {
    "World": "Monde",
    "Space": "Espace",
    "Animals": "Animaux",
    "Science": "Sciences",
    "Earth & disasters": "Terre et catastrophes",
    "Tech and AI": "Techno et IA",
    "Health": "Sant\u00e9"
  };

  function t(key) { return UI[lang][key]; }

  function tabLabel(name) {
    if (lang === "fr" && TAB_NAMES_FR[name]) return TAB_NAMES_FR[name];
    return name;
  }

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  }

  function stopSpeaking() {
    if ("speechSynthesis" in window) window.speechSynthesis.cancel();
  }

  function escapeRegExp(s) {
    return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }

  var LETTER = /[\p{L}\p{N}]/u;

  function renderText(container, text, hardWords, defBox) {
    container.textContent = "";
    var words = (hardWords || []).filter(function (w) { return w && w.word; });
    if (!words.length) {
      container.textContent = text;
      return;
    }
    var pattern = new RegExp(
      "(" + words.map(function (w) { return escapeRegExp(w.word); }).join("|") + ")",
      "giu"
    );
    var last = 0;
    var m;
    while ((m = pattern.exec(text)) !== null) {
      var before = m.index > 0 ? text.charAt(m.index - 1) : "";
      var after = text.charAt(m.index + m[0].length);
      if (LETTER.test(before) || LETTER.test(after)) continue;
      if (m.index > last) {
        container.appendChild(document.createTextNode(text.slice(last, m.index)));
      }
      var hit = m[0].toLowerCase();
      var found = words.filter(function (w) { return w.word.toLowerCase() === hit; })[0];
      var b = el("button", "hard", m[0]);
      b.type = "button";
      (function (f) {
        b.addEventListener("click", function () {
          defBox.textContent = f.word + " : " + f.meaning;
          defBox.hidden = false;
        });
      })(found);
      container.appendChild(b);
      last = m.index + m[0].length;
    }
    if (last < text.length) {
      container.appendChild(document.createTextNode(text.slice(last)));
    }
  }

  var voices = [];
  function loadVoices() {
    if ("speechSynthesis" in window) voices = window.speechSynthesis.getVoices();
  }
  loadVoices();
  if ("speechSynthesis" in window) {
    window.speechSynthesis.onvoiceschanged = loadVoices;
  }

  function pickVoice(code) {
    var prefs = code === "fr" ? ["fr-ca", "fr-fr"] : ["en-ca", "en-us", "en-gb"];
    var list = voices.map(function (v) {
      return { v: v, l: v.lang.toLowerCase().replace("_", "-") };
    });
    for (var i = 0; i < prefs.length; i++) {
      for (var j = 0; j < list.length; j++) {
        if (list[j].l === prefs[i]) return list[j].v;
      }
    }
    for (var k = 0; k < list.length; k++) {
      if (list[k].l.indexOf(code) === 0) return list[k].v;
    }
    return null;
  }

  function makeReadButton(getSpeech) {
    var btn = el("button", "btn", t("read"));
    btn.type = "button";
    btn.addEventListener("click", function () {
      if (!("speechSynthesis" in window)) {
        btn.textContent = t("nosound");
        return;
      }
      if (btn.classList.contains("on")) {
        window.speechSynthesis.cancel();
        btn.classList.remove("on");
        return;
      }
      window.speechSynthesis.cancel();
      var speech = getSpeech();
      setTimeout(function () {
        var u = new SpeechSynthesisUtterance(speech.text);
        var v = pickVoice(speech.code);
        if (v) {
          u.voice = v;
          u.lang = v.lang;
        } else {
          u.lang = speech.code === "fr" ? "fr-CA" : "en-US";
        }
        u.rate = 0.95;
        u.onend = u.onerror = function () { btn.classList.remove("on"); };
        btn.classList.add("on");
        window.speechSynthesis.speak(u);
      }, 100);
    });
    return btn;
  }
  function content(s) {
    if (lang === "fr" && s.fr && s.fr.summary) return s.fr;
    return s;
  }

  function speechCode(s) {
    return (lang === "fr" && s.fr && s.fr.summary) ? "fr" : "en";
  }

  function buildQuiz(q) {
    if (!q || !q.question || !q.options || q.options.length < 2) return null;
    var box = el("div", "quiz");
    box.appendChild(el("p", "q", t("quiz") + q.question));
    var feedback = el("p", "feedback");
    var buttons = [];
    q.options.forEach(function (opt, i) {
      var b = el("button", "option", opt);
      b.type = "button";
      b.addEventListener("click", function () {
        buttons.forEach(function (x) { x.disabled = true; });
        if (i === q.answer_index) {
          b.classList.add("correct");
          feedback.textContent = t("correct") + (q.explanation || "");
        } else {
          b.classList.add("wrong");
          if (buttons[q.answer_index]) buttons[q.answer_index].classList.add("correct");
          feedback.textContent = t("wrong") + (q.explanation || "");
        }
      });
      buttons.push(b);
      box.appendChild(b);
    });
    box.appendChild(feedback);
    return box;
  }

  // ---- "Tell it in your own words": record, then hand the iPad to Dad ----
  // The page never contacts an AI. "Ready for Dad" copies a ready-made Gemini
  // request (instructions + story + recording) to the clipboard; Dad's
  // Shortcut sends it after his PIN.

  var MY = {
    en: {
      title: "Tell it in your own words",
      hint: "Tap Record and tell the story in your own words, in 150 words or fewer (about one minute). Tap Stop when you are done, listen to it, then tap Ready for Dad.",
      record: "🎤 Record",
      stop: "⏹ Stop",
      again: "Record again",
      preparing: "Getting it ready…",
      ready: "Ready for Dad",
      copied: "Done! Give the iPad to Dad.",
      copyfail: "That did not work. Tap Ready for Dad again.",
      convfail: "Something went wrong with the recording. Please record it again.",
      nomic: "The microphone is not available. Check that this page is allowed to use it."
    },
    fr: {
      title: "Raconte-la avec tes mots",
      hint: "Appuie sur Enregistrer et raconte l'histoire avec tes propres mots, en 150 mots ou moins (environ une minute). Appuie sur Arrêter quand tu as fini, écoute-la, puis appuie sur Prêt pour papa.",
      record: "🎤 Enregistrer",
      stop: "⏹ Arrêter",
      again: "Recommencer",
      preparing: "Préparation…",
      ready: "Prêt pour papa",
      copied: "C'est fait ! Donne l'iPad à papa.",
      copyfail: "Ça n'a pas marché. Appuie encore sur Prêt pour papa.",
      convfail: "Il y a eu un problème avec l'enregistrement. Recommence, s'il te plaît.",
      nomic: "Le micro n'est pas disponible. Vérifie que la page a le droit de l'utiliser."
    }
  };

  var MAX_RECORD_MS = 120000;
  var WAV_RATE = 16000;

  function pickAudioType() {
    var types = ["audio/mp4", "audio/webm;codecs=opus", "audio/webm"];
    if (!window.MediaRecorder || !MediaRecorder.isTypeSupported) return "";
    for (var i = 0; i < types.length; i++) {
      if (MediaRecorder.isTypeSupported(types[i])) return types[i];
    }
    return "";
  }

  function bytesToBase64(bytes) {
    var parts = [];
    for (var i = 0; i < bytes.length; i += 0x8000) {
      parts.push(String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000)));
    }
    return btoa(parts.join(""));
  }

  // Convert any recording the browser made into 16 kHz mono WAV, a format
  // Gemini accepts on every device (Safari records MP4, Chrome records WebM).
  function blobToWavBase64(blob) {
    var AC = window.AudioContext || window.webkitAudioContext;
    var OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    if (!AC || !OAC) return Promise.reject(new Error("no audio context"));
    return blob.arrayBuffer().then(function (buf) {
      var ctx = new AC();
      return new Promise(function (resolve, reject) {
        ctx.decodeAudioData(buf, resolve, reject);
      }).then(function (decoded) {
        if (ctx.close) ctx.close();
        var length = Math.max(1, Math.ceil(decoded.duration * WAV_RATE));
        var off = new OAC(1, length, WAV_RATE);
        var src = off.createBufferSource();
        src.buffer = decoded;
        src.connect(off.destination);
        src.start(0);
        return off.startRendering();
      });
    }).then(function (rendered) {
      var samples = rendered.getChannelData(0);
      var n = samples.length;
      var bytes = new Uint8Array(44 + n * 2);
      var view = new DataView(bytes.buffer);
      function str(offset, s) {
        for (var i = 0; i < s.length; i++) view.setUint8(offset + i, s.charCodeAt(i));
      }
      str(0, "RIFF");
      view.setUint32(4, 36 + n * 2, true);
      str(8, "WAVE");
      str(12, "fmt ");
      view.setUint32(16, 16, true);
      view.setUint16(20, 1, true);
      view.setUint16(22, 1, true);
      view.setUint32(24, WAV_RATE, true);
      view.setUint32(28, WAV_RATE * 2, true);
      view.setUint16(32, 2, true);
      view.setUint16(34, 16, true);
      str(36, "data");
      view.setUint32(40, n * 2, true);
      for (var i = 0; i < n; i++) {
        var v = Math.max(-1, Math.min(1, samples[i]));
        view.setInt16(44 + i * 2, v < 0 ? v * 0x8000 : v * 0x7fff, true);
      }
      return bytesToBase64(bytes);
    });
  }

  function reviewPrompt(s) {
    var lines = [
      "You are a kind, encouraging teacher for an 11-year-old.",
      "The audio is my child retelling a news story in their own words. They may speak English or French.",
      "Listen to the audio and compare it with the story below. Use the story only to check accuracy; do not add facts that are not in it.",
      "The target length for the summary is 150 words or fewer.",
      "",
      "STORY: " + (s.original_title || s.headline || ""),
      "Source: " + (s.source || "") + " " + (s.link || ""),
      "Kid-friendly version: " + (s.summary || "")
    ];
    if (s.fr && s.fr.summary) lines.push("French version: " + s.fr.summary);
    lines.push(
      "",
      "Reply in plain text with no markdown, in exactly three parts, separated by a line that contains only ===",
      "Part 1 starts with WHAT YOU SAID: an exact transcript of the audio, including false starts and filler words such as um. End Part 1 with the word count of the summary, not counting filler words.",
      "Part 2 starts with FEEDBACK: written to my child in the language they spoke, short enough to read aloud in under a minute. Cover accuracy (what was right, what was wrong or missing), length (whether it kept to 150 words, and what to cut or add), vocabulary (one or two better words to try), sentence structure (complete sentences, variety) and speaking (pace, pauses, clarity, confidence). Give two things done well, two things to improve, and one of their sentences said a better way.",
      "Part 3 starts with NOTE FOR PARENT: in English, two or three sentences on strengths and what to practise next. Mention any words you were not sure you heard correctly.",
      "If the audio is silent or is not a retelling of the story, say so in Part 1 and keep Parts 2 and 3 short."
    );
    return lines.join("\n");
  }

  function buildRequest(s, wavBase64) {
    return JSON.stringify({
      contents: [{
        parts: [
          { text: reviewPrompt(s) },
          { inline_data: { mime_type: "audio/wav", data: wavBase64 } }
        ]
      }]
    });
  }

  function buildMySummary(s) {
    var m = MY[lang];
    var box = el("div", "mysum");
    box.appendChild(el("p", "q", m.title));
    box.appendChild(el("p", "mysum-hint", m.hint));

    var buttons = el("div", "buttons");
    var recBtn = el("button", "btn", m.record);
    var readyBtn = el("button", "btn", m.ready);
    recBtn.type = "button";
    readyBtn.type = "button";
    readyBtn.hidden = true;
    var player = document.createElement("audio");
    player.controls = true;
    player.hidden = true;
    var status = el("p", "feedback");

    var recorder = null;
    var chunks = [];
    var timer = null;
    var request = null;

    function stopRecording() {
      if (recorder && recorder.state !== "inactive") recorder.stop();
    }

    recBtn.addEventListener("click", function () {
      if (recorder && recorder.state === "recording") { stopRecording(); return; }
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || !window.MediaRecorder) {
        status.textContent = m.nomic;
        return;
      }
      stopSpeaking();
      navigator.mediaDevices.getUserMedia({ audio: true }).then(function (stream) {
        var type = pickAudioType();
        recorder = type ? new MediaRecorder(stream, { mimeType: type }) : new MediaRecorder(stream);
        chunks = [];
        request = null;
        recorder.ondataavailable = function (e) { if (e.data && e.data.size) chunks.push(e.data); };
        recorder.onstop = function () {
          clearTimeout(timer);
          stream.getTracks().forEach(function (tr) { tr.stop(); });
          var blob = new Blob(chunks, { type: recorder.mimeType || type || "audio/mp4" });
          player.src = URL.createObjectURL(blob);
          player.hidden = false;
          recBtn.classList.remove("on");
          recBtn.textContent = m.again;
          status.textContent = m.preparing;
          blobToWavBase64(blob).then(function (b64) {
            request = buildRequest(s, b64);
            readyBtn.hidden = false;
            status.textContent = "";
          }).catch(function () {
            status.textContent = m.convfail;
          });
        };
        recorder.start();
        recBtn.classList.add("on");
        recBtn.textContent = m.stop;
        readyBtn.hidden = true;
        player.hidden = true;
        status.textContent = "";
        timer = setTimeout(stopRecording, MAX_RECORD_MS);
      }).catch(function () {
        status.textContent = m.nomic;
      });
    });

    readyBtn.addEventListener("click", function () {
      if (!request) return;
      if (!navigator.clipboard || !navigator.clipboard.writeText) {
        status.textContent = m.copyfail;
        return;
      }
      navigator.clipboard.writeText(request).then(function () {
        status.textContent = m.copied;
      }).catch(function () {
        status.textContent = m.copyfail;
      });
    });

    buttons.appendChild(recBtn);
    buttons.appendChild(readyBtn);
    box.appendChild(buttons);
    box.appendChild(player);
    box.appendChild(status);
    return box;
  }

  function buildCard(s) {
    var c = content(s);
    var card = el("article", "card");
    card.appendChild(el("p", "source-line", t("from") + (s.source || "")));
    card.appendChild(el("h2", null, c.headline || s.headline));

    var summary = el("p", "summary");
    var defBox = el("p", "definition");
    defBox.hidden = true;
    var simple = false;

    function showText() {
      var text = simple ? (c.simple || c.summary) : c.summary;
      renderText(summary, text, c.hard_words, defBox);
      defBox.hidden = true;
    }
    showText();
    card.appendChild(summary);
    card.appendChild(defBox);

    if (c.why_it_matters) {
      card.appendChild(el("p", "why", t("why") + c.why_it_matters));
    }

    var buttons = el("div", "buttons");

    var simpleBtn = el("button", "btn", t("simple"));
    simpleBtn.type = "button";
    simpleBtn.addEventListener("click", function () {
      simple = !simple;
      simpleBtn.classList.toggle("on", simple);
      simpleBtn.textContent = simple ? t("normal") : t("simple");
      showText();
    });
    if (c.simple) buttons.appendChild(simpleBtn);

    buttons.appendChild(makeReadButton(function () {
      return {
        text: (c.headline || s.headline) + ". " + (simple ? (c.simple || c.summary) : c.summary),
        code: speechCode(s)
      };
    }));

    if (s.link) {
      var a = el("a", "btn", t("original"));
      a.href = s.link;
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      buttons.appendChild(a);
    }
    card.appendChild(buttons);

    var quiz = buildQuiz(c.quiz);
    if (quiz) card.appendChild(quiz);

    card.appendChild(buildMySummary(s));

    return card;
  }
  function buildTabs() {
    tabsEl.textContent = "";
    names.forEach(function (name) {
      var tab = el("button", "tab", tabLabel(name));
      tab.type = "button";
      tab.dataset.name = name;
      tab.addEventListener("click", function () { selectTab(name); });
      tabsEl.appendChild(tab);
    });
  }

  function selectTab(name, keepScroll) {
    stopSpeaking();
    currentTab = name;
    Array.prototype.forEach.call(tabsEl.children, function (tab) {
      tab.classList.toggle("active", tab.dataset.name === name);
    });
    storiesEl.textContent = "";
    var list = data[name] || [];
    if (!list.length) {
      storiesEl.appendChild(el("p", "empty", t("empty")));
    }
    list.forEach(function (s) { storiesEl.appendChild(buildCard(s)); });
    try { localStorage.setItem("kidsnews-tab", name); } catch (e) {}
    if (!keepScroll) window.scrollTo(0, 0);
  }

  function applyLanguage() {
    document.documentElement.lang = lang;
    langBtn.textContent = t("toggle");
    if (footerNote) footerNote.textContent = t("footer");
    buildTabs();
    selectTab(currentTab, true);
  }

  if (!names.length) {
    storiesEl.appendChild(el("p", "empty", "No stories today. Please check back tomorrow."));
    return;
  }

  langBtn.addEventListener("click", function () {
    lang = lang === "en" ? "fr" : "en";
    try { localStorage.setItem("kidsnews-lang", lang); } catch (e) {}
    applyLanguage();
  });

  currentTab = names[0];
  try {
    var savedTab = localStorage.getItem("kidsnews-tab");
    if (savedTab && names.indexOf(savedTab) !== -1) currentTab = savedTab;
    var savedLang = localStorage.getItem("kidsnews-lang");
    if (savedLang === "fr" || savedLang === "en") lang = savedLang;
  } catch (e) {}

  applyLanguage();
})();