// Kids News feedback service (Google Apps Script web app).
//
// The kids' page posts one of:
//   {pin, request, meta}  send a recording to Gemini, save the feedback text,
//                         and return {text}
//   {pin, action: "history"}  return {items} of saved feedback, newest first
// The PIN and the key live in Project Settings > Script properties:
//   REVIEW_PIN      the parent's PIN
//   GEMINI_API_KEY  the Gemini API key
// Feedback text (no audio) is saved to a Google Sheet called
// "Kids News feedback" in the owner's Drive. Run setup() once to create it.
//
// Alarm clock: dailyRun() starts the GitHub workflow that builds the day's
// news page. Run installDailyTrigger() once to schedule it every morning at
// about 7:43 AM Alberta time. It needs one more script property:
//   GITHUB_TOKEN    a fine-grained GitHub token for paddychanca/kids-news
//                   with "Actions: Read and write" permission only

var MODEL = "gemini-3.1-flash-lite";
var MAX_WRONG_PINS = 10;      // per hour, then the service locks
var LOCK_SECONDS = 3600;
var HISTORY_LIMIT = 200;
var GITHUB_REPO = "paddychanca/kids-news";
var GITHUB_WORKFLOW = "daily.yml";
var DAILY_HOUR = 7;           // Alberta time; Google fires within about 15 minutes
var DAILY_MINUTE = 43;
var HEADERS = ["Date", "Category", "Headline", "Original title", "Source", "Link", "Feedback"];

function doPost(e) {
  try {
    var props = PropertiesService.getScriptProperties();
    var cache = CacheService.getScriptCache();
    var wrong = Number(cache.get("wrong_pins") || 0);
    if (wrong >= MAX_WRONG_PINS) return reply({ error: "locked" });

    var data = JSON.parse(e.postData.contents);
    var pin = props.getProperty("REVIEW_PIN");
    if (!pin || String(data.pin) !== pin) {
      cache.put("wrong_pins", String(wrong + 1), LOCK_SECONDS);
      return reply({ error: "pin" });
    }

    if (data.action === "history") {
      return reply({ items: readHistory() });
    }

    var res = UrlFetchApp.fetch(
      "https://generativelanguage.googleapis.com/v1beta/models/" + MODEL + ":generateContent",
      {
        method: "post",
        contentType: "application/json",
        headers: { "x-goog-api-key": props.getProperty("GEMINI_API_KEY") },
        payload: JSON.stringify(data.request),
        muteHttpExceptions: true
      }
    );
    var body = JSON.parse(res.getContentText());
    if (res.getResponseCode() !== 200) {
      return reply({ error: "ai", detail: body.error ? body.error.message : String(res.getResponseCode()) });
    }
    var parts = body.candidates[0].content.parts;
    var text = parts.map(function (p) { return p.text || ""; }).join("");

    var saved = true;
    try {
      saveEntry(data.meta || {}, text);
    } catch (err) {
      saved = false;
      console.error("Could not save feedback: " + err);
    }
    return reply({ text: text, saved: saved });
  } catch (err) {
    return reply({ error: "server", detail: String(err) });
  }
}

// Run once from the editor (select setup, click Run) to create the Sheet and
// grant the script permission to use it. The log shows the Sheet's address.
function setup() {
  var sheet = getSheet();
  console.log("Feedback is saved here: " + sheet.getParent().getUrl());
}

function getSheet() {
  var props = PropertiesService.getScriptProperties();
  var id = props.getProperty("SHEET_ID");
  if (id) {
    try {
      return SpreadsheetApp.openById(id).getSheets()[0];
    } catch (err) {
      console.warn("Saved Sheet not found, creating a new one: " + err);
    }
  }
  var ss = SpreadsheetApp.create("Kids News feedback");
  var sheet = ss.getSheets()[0];
  sheet.appendRow(HEADERS);
  sheet.setFrozenRows(1);
  props.setProperty("SHEET_ID", ss.getId());
  return sheet;
}

// Stops a value that starts with = + - or @ being read as a formula.
function cell(v) {
  var s = String(v == null ? "" : v);
  return /^[=+\-@]/.test(s) ? "'" + s : s;
}

function saveEntry(meta, text) {
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    getSheet().appendRow([
      new Date(),
      cell(meta.section), cell(meta.headline), cell(meta.original_title),
      cell(meta.source), cell(meta.link), cell(text)
    ]);
  } finally {
    lock.releaseLock();
  }
}

function readHistory() {
  var sheet = getSheet();
  var last = sheet.getLastRow();
  if (last < 2) return [];
  var n = Math.min(HISTORY_LIMIT, last - 1);
  var rows = sheet.getRange(last - n + 1, 1, n, HEADERS.length).getValues();
  return rows.reverse().map(function (r) {
    return {
      date: r[0] instanceof Date ? r[0].toISOString() : String(r[0]),
      section: String(r[1]),
      headline: String(r[2]),
      original_title: String(r[3]),
      source: String(r[4]),
      link: String(r[5]),
      text: String(r[6])
    };
  });
}

// Starts today's news build on GitHub (the same as pressing Run workflow).
// Throws on failure, so Google emails the script owner about it.
function dailyRun() {
  var token = PropertiesService.getScriptProperties().getProperty("GITHUB_TOKEN");
  if (!token) throw new Error("GITHUB_TOKEN is missing from Script properties.");
  var res = UrlFetchApp.fetch(
    "https://api.github.com/repos/" + GITHUB_REPO + "/actions/workflows/" + GITHUB_WORKFLOW + "/dispatches",
    {
      method: "post",
      contentType: "application/json",
      headers: {
        "Authorization": "Bearer " + token,
        "Accept": "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28"
      },
      payload: JSON.stringify({ ref: "main" }),
      muteHttpExceptions: true
    }
  );
  var code = res.getResponseCode();
  if (code !== 204) {
    throw new Error("GitHub did not start the workflow (HTTP " + code + "): " + res.getContentText());
  }
  console.log("Started today's news build on GitHub.");
}

// Run once from the editor. Replaces any earlier dailyRun timer with one
// that fires every day at about DAILY_HOUR:DAILY_MINUTE Alberta time.
function installDailyTrigger() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === "dailyRun") ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger("dailyRun")
    .timeBased()
    .everyDays(1)
    .atHour(DAILY_HOUR)
    .nearMinute(DAILY_MINUTE)
    .inTimezone("America/Edmonton")
    .create();
  console.log("Daily timer set for about " + DAILY_HOUR + ":" + DAILY_MINUTE + " Alberta time.");
}

function reply(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
