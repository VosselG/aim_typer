// The loading screen (plan 047): a black page with a thin bar, shown on every page load. The bar fills in three steps:
// the renderer is built, the fonts are loaded (renderer.fontsReady), and two frames have been drawn after that.
// Then it fades out over loadingFadeSeconds and is removed. If the steps are not done after loadingTimeoutSeconds,
// it fades out anyway. Mouse input does not reach the game while the screen is up.
const loadingScreen = document.getElementById("loadingScreen");
const loadingScreenFill = loadingScreen ? loadingScreen.querySelector(".loading-screen-fill") : null;
const loadingInputEvents = ["mousedown", "mouseup", "click"];
let loadingStepsDone = 0;
let loadingFadeStarted = false;
let loadingTimeoutTimer = null;
function holdLoadingInput(event) {
  event.stopPropagation();
}
function releaseLoadingInput() {
  for (const type of loadingInputEvents) window.removeEventListener(type, holdLoadingInput, true);
}
function startLoadingFade() {
  if (loadingFadeStarted) return;
  loadingFadeStarted = true;
  if (loadingTimeoutTimer !== null) {
    clearTimeout(loadingTimeoutTimer);
    loadingTimeoutTimer = null;
  }
  const fadeSeconds = Math.max(0, Number(CONFIG.loadingFadeSeconds) || 0);
  loadingScreen.style.transitionDuration = `${fadeSeconds}s`;
  loadingScreen.classList.add("is-done");
  releaseLoadingInput();
  if (fadeSeconds === 0) loadingScreen.remove();
  else setTimeout(() => loadingScreen.remove(), fadeSeconds * 1000);
}
function finishLoadingStep() {
  if (!loadingScreenFill || loadingFadeStarted) return;
  loadingStepsDone += 1;
  loadingScreenFill.style.width = `${(loadingStepsDone / 4) * 100}%`;
  if (loadingStepsDone >= 4) startLoadingFade();
}
function startLoadingScreen() {
  if (!loadingScreen) return;
  // Without WebGL the page shows its own message, so the screen goes at once.
  if (renderer.kind !== "webgl") {
    loadingScreen.remove();
    return;
  }
  for (const type of loadingInputEvents) window.addEventListener(type, holdLoadingInput, true);
  const timeoutMs = Math.max(0, Number(CONFIG.loadingTimeoutSeconds) || 0) * 1000;
  if (timeoutMs > 0) loadingTimeoutTimer = setTimeout(startLoadingFade, timeoutMs);
  // Step 1: the renderer exists.
  finishLoadingStep();
  // Step 2: the fonts are loaded. Step 3: the warm-up is done (plan 048).
  Promise.resolve(renderer.fontsReady)
    .then(() => renderer.warmUp())
    .then(() => finishLoadingStep());
}
startLoadingScreen();
