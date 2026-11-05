// Reports the console log recorded by console_capture.js (injected with -Pre). Posts it to /__result.
// Used to check that a page opens without console errors, for either renderer.
(async () => {
  await new Promise((r) => setTimeout(r, 2000));
  const log = window.__consoleLog || [];
  await fetch("/__result", { method: "POST", body: JSON.stringify({
    done: true,
    page: "console-report",
    kind: window.renderer ? window.renderer.kind : null,
    w: innerWidth,
    h: innerHeight,
    entries: log
  }) });
})();
