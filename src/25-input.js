function recordCounterFlickMovement(event) {
  if (!CONFIG.straightLineEnabled) return;
  if (lineState !== LINE_STATE.TRACKING && lineState !== LINE_STATE.LANDED) return;

  const degreesLimit = counterFlickDegrees();
  if (degreesLimit === 0) return;

  if (lineReferenceDirX === 0 && lineReferenceDirY === 0) return;

  const rawX = Number(event?.movementX) || 0;
  const rawY = Number(event?.movementY) || 0;
  if (rawX === 0 && rawY === 0) return;

  lineCounterProjection +=
    (rawX * lineReferenceDirX + rawY * lineReferenceDirY) * rawSensitivity();
  lineCounterPeak = Math.max(lineCounterPeak, lineCounterProjection);

  if (lineCounterPeak - lineCounterProjection > degreesLimit) {
    breakStraightLine("counter-flick", true);
  }
}

// Pause (plan 055): a full freeze. Right click toggles it. See PAUSE in the rules.
const pauseScreen = document.getElementById("pauseScreen");
const pausePanel = document.getElementById("pausePanel");

function pauseGame() {
  if (gamePaused) return;
  gamePauseStartedAt = performance.now();
  gamePaused = true;
  pauseGameTimers();
  if (audioContext && audioContext.state === "running") {
    const suspended = audioContext.suspend();
    if (suspended && typeof suspended.catch === "function") suspended.catch(() => {});
  }
  if (pauseScreen) {
    pauseScreen.classList.add("is-visible");
    pauseScreen.setAttribute("aria-hidden", "false");
  }
  refreshSensitivityInput();
  refreshLifetimeScore();
  // Free the mouse so the settings can be used. The pointerlockchange handler ignores this while paused.
  if (document.pointerLockElement) document.exitPointerLock();
}

function resumeGame() {
  if (!gamePaused) return;
  gamePausedTotalMs += performance.now() - gamePauseStartedAt;
  gamePaused = false;
  if (pauseScreen) {
    pauseScreen.classList.remove("is-visible");
    pauseScreen.setAttribute("aria-hidden", "true");
  }
  audioClockOffset = -Infinity; // the audio clock stood still, so the locked offset must be measured again
  if (audioContext && audioContext.state === "suspended") {
    const resumed = audioContext.resume();
    if (resumed && typeof resumed.catch === "function") resumed.catch(() => {});
  }
  resumeGameTimers();
  requestFrame();
}

// Mouse-look only. Physical keyboard input is intentionally unused.
document.addEventListener("mousemove", (event) => {
  if (document.pointerLockElement !== scene) return;
  if (gamePaused) return;

  // A new target waits for fresh physical input so residual lerp motion from
  // the previous flick cannot accidentally start the next scoring line.
  armStraightLineFromFreshInput(event);
  recordRawFlickMovement(event);
  recordCounterFlickMovement(event);

  if (CONFIG.aimLerpEnabled) {
    targetCameraYaw = clamp(
      targetCameraYaw + event.movementX * CONFIG.mouseSensitivity,
      -CONFIG.maxYaw,
      CONFIG.maxYaw
    );

    targetCameraPitch = clamp(
      targetCameraPitch + event.movementY * CONFIG.mouseSensitivity,
      -CONFIG.maxPitch,
      CONFIG.maxPitch
    );

    ensureAimLerpLoop();
    return;
  }

  cameraYaw = clamp(
    cameraYaw + event.movementX * CONFIG.mouseSensitivity,
    -CONFIG.maxYaw,
    CONFIG.maxYaw
  );

  cameraPitch = clamp(
    cameraPitch + event.movementY * CONFIG.mouseSensitivity,
    -CONFIG.maxPitch,
    CONFIG.maxPitch
  );

  targetCameraYaw = cameraYaw;
  targetCameraPitch = cameraPitch;
  applyView();
  sampleRenderedAim();
  requestFrame();
});

document.addEventListener("mousedown", (event) => {
  // Without WebGL2 there is no game to play: the page only shows the message.
  if (renderer.kind !== "webgl") return;

  // Paused: the mouse is free and the settings panel works like a normal page (its clicks are not cancelled).
  // A right click anywhere resumes and takes the pointer lock again. Nothing else on the screen does anything.
  if (gamePaused) {
    if (event.button === 2) {
      event.preventDefault();
      resumeGame();
      scene.requestPointerLock();
    } else if (!(pausePanel && pausePanel.contains(event.target))) {
      event.preventDefault();
    }
    return;
  }

  event.preventDefault();
  ensureAudio();

  if (document.pointerLockElement !== scene) {
    scene.requestPointerLock();
    return;
  }

  // The right button pauses. It never fires at a key.
  if (event.button === 2) {
    pauseGame();
    return;
  }

  fireAtCrosshair();
});

// The right click must not open the browser's menu.
document.addEventListener("contextmenu", (event) => {
  if (renderer.kind === "webgl") event.preventDefault();
});

function handleStraightLineInterruption(reason) {
  if (lineState === LINE_STATE.TRACKING || lineState === LINE_STATE.LANDED) {
    breakStraightLine(reason, true);
    return;
  }

  if (lineState === LINE_STATE.ARMED || lineState === LINE_STATE.DEPARTURE) {
    resetArmedAttemptToWaiting();
    return;
  }

  // IDLE, WAITING, and BROKEN keep their semantic state. Just clear stale
  // sampling/timer information so no discontinuity appears on resume.
  clearStraightLineStateTimers();
  syncRenderedAimSample();
}

document.addEventListener("pointerlockchange", () => {
  if (document.pointerLockElement === scene) {
    syncRenderedAimSample();
    scheduleTargetHoverUpdate(true);
    return;
  }

  // The pause releases the lock on purpose, and the game is frozen: do not break the aim line for that.
  if (gamePaused) return;
  handleStraightLineInterruption("pointer-lock-loss");
});

window.addEventListener("blur", () => {
  handleStraightLineInterruption("window-blur");
});

document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    handleStraightLineInterruption("tab-hidden");
  } else {
    syncRenderedAimSample();
  }
});

let resizeFrameId = 0;

window.addEventListener("resize", () => {
  window.cancelAnimationFrame(resizeFrameId);
  resizeFrameId = window.requestAnimationFrame(() => {
    warpKeys();
    applyView();
    rerenderCommittedWordArcs();
    rerenderWordBankTransferArcs();
    updateStraightLineVisual();
    scheduleTargetHoverUpdate(true);
  });
});

