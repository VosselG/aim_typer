renderWord();
applyConfig();

// Loading step 4 (plan 049): the orchestra hit is decoded and its pitches are rendered during the loading screen.
// Called here, not in the startup block, because the audio variables are declared further down this file.
function startLoadingSound() {
  if (!CONFIG.soundEnabled || audioUnavailable) {
    finishLoadingStep();
    return;
  }
  const context = createAudioGraph();
  if (!context) {
    finishLoadingStep();
    return;
  }
  loadOrchHitBuffer(context, finishLoadingStep);
}
startLoadingSound();
