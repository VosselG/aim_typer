// Injected before script.js by run.ps1 (-Pre). Records console errors and warnings and uncaught
// errors into window.__consoleLog, so the WebGL check can report them. Changes no game code.
(() => {
  window.__consoleLog = [];
  const push = (kind, text) => window.__consoleLog.push({ kind, text: String(text).slice(0, 400) });
  ["error", "warn"].forEach((level) => {
    const original = console[level].bind(console);
    console[level] = (...args) => {
      push(level, args.map((a) => (a && a.stack) || String(a)).join(" "));
      original(...args);
    };
  });
  window.addEventListener("error", (event) => push("uncaught", `${event.message} @ ${event.filename}:${event.lineno}`));
  window.addEventListener("unhandledrejection", (event) => push("rejection", event.reason));
})();
