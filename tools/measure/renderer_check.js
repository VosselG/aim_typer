// Step 9b renderer check (tools/measure/renderer_check.js). Injected after script.js by ffserver.py through
// run.ps1 -Harness. Reports which renderer the page chose, whether the WebGL canvas exists, the console warnings and
// the page errors. Posts one result (done: true) to /__result. Changes no game code.
(async () => {
  await new Promise((r) => setTimeout(r, 1000));
  const log = window.__consoleLog || [];
  const out = {
    done: true,
    page: "renderer-check",
    search: window.location.search,
    kind: renderer.kind,
    configRenderer: CONFIG.renderer,
    glCanvasPresent: Boolean(document.getElementById("glCanvas")),
    worldDisplay: getComputedStyle(document.getElementById("world")).display,
    consoleEntries: log,
    warnings: log.filter((e) => e.kind === "warn").length,
    warningTexts: log.filter((e) => e.kind === "warn").map((e) => e.text),
    errors: log.filter((e) => e.kind === "error" || e.kind === "uncaught" || e.kind === "rejection").length
  };
  await fetch("/__result", { method: "POST", body: JSON.stringify(out) });
})();
