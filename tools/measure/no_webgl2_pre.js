// Step 9b: simulates a browser without WebGL2. Injected before script.js (run.ps1 -Pre). Makes
// canvas.getContext("webgl2") return null, and records console warnings and errors for the check.
(() => {
  window.__consoleLog = [];
  const record = (type, args) => {
    window.__consoleLog.push({ kind: type, text: Array.from(args).map((a) => String(a)).join(" ") });
  };
  ["warn", "error"].forEach((type) => {
    const original = console[type].bind(console);
    console[type] = (...args) => {
      record(type, args);
      original(...args);
    };
  });
  window.addEventListener("error", (e) => record("uncaught", [e.message]));
  const originalGetContext = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
    if (type === "webgl2") return null;
    return originalGetContext.call(this, type, ...rest);
  };
})();
