// Added only in the iOS build (app/scripts/copy-web.mjs). The web app calls /api on its own origin; inside the
// iOS app that origin is capacitor://localhost, with no server behind it. Send /api calls to the real server.
// Change the server without a rebuild: localStorage "itp-api" (set from Safari Web Inspector).
(function () {
  var BASE = (localStorage.getItem("itp-api") || "__API_BASE__").replace(/\/+$/, "");
  var f = window.fetch.bind(window);
  window.fetch = function (input, init) {
    if (typeof input === "string" && input.indexOf("/api") === 0) input = BASE + input;
    return f(input, init);
  };
})();
// Native plugins the web app uses when it finds them (web/garden.js: re-check reminders).
if (window.Capacitor && window.Capacitor.registerPlugin && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform())
  window.Capacitor.registerPlugin("LocalNotifications");
