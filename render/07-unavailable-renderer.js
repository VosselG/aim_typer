// ------------------------------------------------------------
// The renderer.
// ------------------------------------------------------------
// Without WebGL2 the page shows one plain message and the game does not run. This stands in for the
// renderer, so the game's startup code can still call it. It draws nothing; script.js ignores clicks
// while kind is "none", so nothing can be played behind the message.
function createUnavailableRenderer() {
  const scene = document.getElementById("scene");
  scene.style.padding = "16px";
  scene.textContent = "aim_typer needs WebGL2, which this browser does not provide.";
  const renderer = { kind: "none", createRowPair: () => ({}), freezeLine: () => false };
  [
    "setCamera", "applyConfig", "setLayout", "setKeyState", "setKeyFlash", "setKeyPop", "setWord",
    "rebuildEnvironment", "setKeyOutline", "setScoreText", "setScoreVisible", "showDebugOriginDot",
    "playScoreBeat", "resetScoreBeat", "removeRowPair", "setRowPart", "pulseRowPart", "attachLine",
    "detachLine", "clearLine", "setLineBroken", "fadeLine", "drawLineRange", "unfreezeLine", "draw"
  ].forEach((name) => {
    renderer[name] = () => {};
  });
  return renderer;
}

