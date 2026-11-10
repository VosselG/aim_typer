// ------------------------------------------------------------
// The frame loop (plan 034, section 9.1). One requestAnimationFrame callback runs every per-frame
// part, in this order: 1 aim smoothing, 2 word bank transfers and drains, 3 pop animation,
// 4 hover state, 5 draw (only when something changed). A part that still has work keeps the loop
// going; when nothing does, no frame is requested. While the game is paused (plan 055) the frame only draws and
// asks for no next frame; the game clock stands still, so the parts above see no time pass.
// ------------------------------------------------------------
let frameRequestId = 0;
let frameRunning = false;

function requestFrame() {
  if (frameRunning || frameRequestId) return;
  frameRequestId = window.requestAnimationFrame(runFrame);
}

function runFrame(timestamp) {
  frameRequestId = 0;
  // Paused: the game does not advance. Draw only (a resize still needs a draw) and do not ask for another frame.
  if (gamePaused) {
    renderer.draw();
    return;
  }
  frameRunning = true;
  const gameTimestamp = gameTime(timestamp);
  const generation = wordBankTransferGeneration;

  // 1. Aim smoothing (the body of updateAimLerp, including sampleRenderedAim).
  if (aimLerpActive) {
    updateAimLerp(gameTimestamp);
  }

  // 2. Word bank transfers and drains (the body of updateWordBankTransfers).
  if ((wordBankTransfers.length > 0 || scoreDrains.length > 0) && generation === wordBankTransferGeneration) {
    updateWordBankTransfers(gameTimestamp);
  }

  // 3. Pop animation.
  renderKeyPops();

  // 4. Hover state.
  if (hoverPending) {
    hoverPending = false;
    const shouldForce = hoverForcePending;
    hoverForcePending = false;
    updateTargetHoverState(shouldForce);
  }

  frameRunning = false;

  // Only work that is still going asks for the next frame.
  if (aimLerpActive || wordBankTransfers.length > 0 || scoreDrains.length > 0 || keyPopsMoving() || hoverPending) {
    requestFrame();
  }

  // 5. Draw. The WebGL renderer draws only when a setter has marked it dirty.
  renderer.draw();
}

