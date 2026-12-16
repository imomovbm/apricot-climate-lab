// Apply the saved or system theme before first paint (no flash). Kept as a file, not an inline
// script, so the Content-Security-Policy can forbid inline scripts.
(function () {
  try {
    var saved = localStorage.getItem("acl.theme");
    var dark = window.matchMedia("(prefers-color-scheme: dark)").matches;
    document.documentElement.dataset.theme = saved || (dark ? "dark" : "light");
  } catch (e) {
    // storage unavailable: keep the light default
  }
})();
