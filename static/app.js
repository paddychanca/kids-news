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

  // ---- "Tell it in your own words": record, then Dad sends it for feedback ----
  // The page holds no API key. "Send for feedback" posts the recording and the
  // parent's PIN to a Google Apps Script under the parent's account; the script
  // checks the PIN, calls Gemini with the key it keeps, and returns the text.

  // Web app address of the Apps Script (not secret: the PIN and key live there).
  var REVIEW_URL = window.REVIEW_URL || "";

  var MY = {
    en: {
      title: "Talk about it",
      hint: "Tap Record. Tell the story in your own words, or say what you think about it and why. Try to use some interesting words! Tap Stop when you are done and listen to it. Then ask Dad to send it.",
      record: "🎤 Record",
      stop: "⏹ Stop",
      again: "Record again",
      preparing: "Getting it ready…",
      pin: "Dad's PIN",
      send: "Send for feedback",
      sending: "Sending… this can take up to a minute.",
      badpin: "That PIN is not right.",
      locked: "Too many wrong PINs. Try again in an hour.",
      failed: "Something went wrong. Please try again.",
      notset: "Feedback is not set up yet.",
      said: "What you said",
      feedback: "Feedback",
      parent: "Note for Dad",
      ratings: "Ratings (grade 5)",
      readfb: "🔊 Read the feedback",
      convfail: "Something went wrong with the recording. Please record it again.",
      nomic: "The microphone is not available. Check that this page is allowed to use it."
    },
    fr: {
      title: "Parles-en",
      hint: "Appuie sur Enregistrer. Raconte l'histoire avec tes propres mots, ou dis ce que tu en penses et pourquoi. Essaie d'utiliser des mots intéressants ! Appuie sur Arrêter quand tu as fini et écoute-toi. Ensuite, demande à papa de l'envoyer.",
      record: "🎤 Enregistrer",
      stop: "⏹ Arrêter",
      again: "Recommencer",
      preparing: "Préparation…",
      pin: "NIP de papa",
      send: "Envoyer pour commentaires",
      sending: "Envoi en cours… cela peut prendre jusqu'à une minute.",
      badpin: "Ce NIP n'est pas bon.",
      locked: "Trop d'essais. Réessaie dans une heure.",
      failed: "Il y a eu un problème. Réessaie, s'il te plaît.",
      notset: "Les commentaires ne sont pas encore configurés.",
      said: "Ce que tu as dit",
      feedback: "Commentaires",
      parent: "Note pour papa",
      ratings: "Notes (5e ann\u00e9e)",
      readfb: "🔊 Lire les commentaires",
      convfail: "Il y a eu un problème avec l'enregistrement. Recommence, s'il te plaît.",
      nomic: "Le micro n'est pas disponible. Vérifie que la page a le droit de l'utiliser."
    }
  };

  var MAX_RECORD_MS = 180000;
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
      "You are a kind, encouraging speaking coach for an 11-year-old.",
      "The audio is my child talking about a news story. They may retell it in their own words, or share their own opinion or view about it. They may speak English or French.",
      "The goal is to practise speaking and to use rich, precise vocabulary. Use the story below only to check facts; do not add facts that are not in it.",
      "",
      "STORY: " + (s.original_title || s.headline || ""),
      "Source: " + (s.source || "") + " " + (s.link || ""),
      "Kid-friendly version: " + (s.summary || "")
    ];
    if (s.fr && s.fr.summary) lines.push("French version: " + s.fr.summary);
    lines.push(
      "",
      "Reply in plain text with no markdown.",
      "The first line must be exactly LANGUAGE: en or LANGUAGE: fr, for the language my child spoke.",
      "Then write exactly four parts, separated by a line that contains only ===",
      "Part 1 starts with WHAT YOU SAID: an exact transcript of the audio, including false starts and filler words such as um.",
      "Part 2 starts with FEEDBACK: written to my child in the language they spoke, short enough to read aloud in about a minute. First say whether they gave a summary or an opinion. Vocabulary: praise one or two good words they used, then suggest three more precise or interesting words they could use, each with a short example sentence about this story. Speaking: pace, pauses, filler words, clarity and confidence. Sentences: complete sentences, variety, and linking words such as because, however and for example. Content: for a summary, what was right and what was missing; for an opinion, whether they gave reasons and examples, and any facts they got wrong. End with one fun challenge for next time.",
      "Part 3 starts with NOTE FOR PARENT: in English, two or three sentences on strengths and what to practise next. Mention any words you were not sure you heard correctly.",
      "Part 4 starts with RATINGS: in English, rate the speaking against what is typical for a grade 5 student (age 10 to 11), on this scale: 4 = above grade 5 expectations, 3 = meets them, 2 = approaching them, 1 = well below them. Write exactly these lines, each with a one-sentence reason:",
      "Oral expression: N/4 - clear, fluent speech in complete, well-organized sentences",
      "Vocabulary: N/4 - precise and varied word choice",
      "Sentence structure: N/4 - complete, varied sentences joined with linking words",
      "Comprehension: N/4 - shows the story was understood (accurate facts for a summary; reasons tied to the facts for an opinion)",
      "Spelling and punctuation: not rated (spoken, not written)",
      "Overall: N/4",
      "If the audio is silent or is not about the story, say so in Part 1, keep Parts 2 and 3 short, and write not rated in Part 4."
    );
    return lines.join("\n");
  }

  function buildRequest(s, wavBase64) {
    return {
      contents: [{
        parts: [
          { text: reviewPrompt(s) },
          { inline_data: { mime_type: "audio/wav", data: wavBase64 } }
        ]
      }]
    };
  }

  // Split Gemini's reply into its three parts (separated by lines of ===).
  function splitReply(text) {
    var code = "";
    var m = text.match(/^\s*LANGUAGE\s*:\s*(en|fr)\b[^\n]*\n?/i);
    if (m) {
      code = m[1].toLowerCase();
      text = text.slice(m[0].length);
    }
    var parts = text.split(/^\s*===\s*$/m).map(function (p) { return p.trim(); });
    function strip(p, label) {
      return p.replace(new RegExp("^" + label + "\\s*:?\\s*", "i"), "").trim();
    }
    if (parts.length >= 3) {
      return {
        said: strip(parts[0], "WHAT YOU SAID"),
        feedback: strip(parts[1], "FEEDBACK"),
        parent: strip(parts[2], "NOTE FOR PARENT"),
        ratings: strip(parts.slice(3).join("\n\n"), "RATINGS"),
        code: code
      };
    }
    return { said: "", feedback: text.trim(), parent: "", ratings: "", code: code };
  }

  function buildMySummary(s) {
    var m = MY[lang];
    var box = el("div", "mysum");
    box.appendChild(el("p", "q", m.title));
    box.appendChild(el("p", "mysum-hint", m.hint));

    var buttons = el("div", "buttons");
    var recBtn = el("button", "btn", m.record);
    recBtn.type = "button";
    buttons.appendChild(recBtn);
    box.appendChild(buttons);

    var player = document.createElement("audio");
    player.controls = true;
    player.hidden = true;
    box.appendChild(player);

    var sendRow = el("div", "send-row");
    sendRow.hidden = true;
    var pinBox = document.createElement("input");
    pinBox.type = "password";
    pinBox.className = "pin";
    pinBox.setAttribute("inputmode", "numeric");
    pinBox.setAttribute("autocomplete", "off");
    pinBox.setAttribute("aria-label", m.pin);
    pinBox.placeholder = m.pin;
    var sendBtn = el("button", "btn", m.send);
    sendBtn.type = "button";
    sendRow.appendChild(pinBox);
    sendRow.appendChild(sendBtn);
    box.appendChild(sendRow);

    var status = el("p", "feedback");
    box.appendChild(status);
    var result = el("div", "review");
    result.hidden = true;
    box.appendChild(result);

    var recorder = null;
    var chunks = [];
    var timer = null;
    var request = null;

    function stopRecording() {
      if (recorder && recorder.state !== "inactive") recorder.stop();
    }

    function showResult(text) {
      var r = splitReply(text);
      result.textContent = "";
      function section(title, body) {
        if (!body) return;
        result.appendChild(el("p", "review-title", title));
        result.appendChild(el("p", "review-body", body));
      }
      section(m.said, r.said);
      section(m.feedback, r.feedback);
      if (r.feedback) {
        var read = makeReadButton(function () { return { text: r.feedback, code: r.code || lang }; });
        read.textContent = m.readfb;
        result.appendChild(read);
      }
      section(m.parent, r.parent);
      section(m.ratings, r.ratings);
      result.hidden = false;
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
            sendRow.hidden = false;
            status.textContent = "";
          }).catch(function () {
            status.textContent = m.convfail;
          });
        };
        recorder.start();
        recBtn.classList.add("on");
        recBtn.textContent = m.stop;
        sendRow.hidden = true;
        player.hidden = true;
        result.hidden = true;
        status.textContent = "";
        timer = setTimeout(stopRecording, MAX_RECORD_MS);
      }).catch(function () {
        status.textContent = m.nomic;
      });
    });

    sendBtn.addEventListener("click", function () {
      if (!request) return;
      if (!REVIEW_URL) { status.textContent = m.notset; return; }
      if (!pinBox.value) { pinBox.focus(); return; }
      sendBtn.disabled = true;
      status.textContent = m.sending;
      fetch(REVIEW_URL, {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify({
          pin: pinBox.value,
          request: request,
          meta: {
            section: currentTab || "",
            headline: s.headline || "",
            original_title: s.original_title || "",
            source: s.source || "",
            link: s.link || ""
          }
        })
      }).then(function (resp) {
        return resp.json();
      }).then(function (data) {
        sendBtn.disabled = false;
        if (data && data.text) {
          pinBox.value = "";
          sendRow.hidden = true;
          status.textContent = "";
          showResult(data.text);
        } else if (data && data.error === "pin") {
          pinBox.value = "";
          status.textContent = m.badpin;
        } else if (data && data.error === "locked") {
          status.textContent = m.locked;
        } else {
          status.textContent = m.failed;
        }
      }).catch(function () {
        sendBtn.disabled = false;
        status.textContent = m.failed;
      });
    });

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