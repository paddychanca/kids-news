// Kids News feedback service (Google Apps Script web app).
//
// The kids' page posts {pin, request}. This script checks the PIN, sends the
// request to Gemini with the API key it keeps, and returns {text} or {error}.
// The PIN and the key live in Project Settings > Script properties:
//   REVIEW_PIN      the parent's PIN
//   GEMINI_API_KEY  the Gemini API key
// Nothing is stored: the recording is passed to Gemini and then discarded.

var MODEL = "gemini-3.1-flash-lite";
var MAX_WRONG_PINS = 10;      // per hour, then the service locks
var LOCK_SECONDS = 3600;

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
    return reply({ text: text });
  } catch (err) {
    return reply({ error: "server", detail: String(err) });
  }
}

function reply(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
