// Camera look: rotate ONE world around the viewer position.
// The keyboard, active-key overlay, and enclosure all inherit
// this exact transform instead of each calculating their own camera perspective.
function applyView() {
  renderer.setCamera(cameraYaw, cameraPitch);
  scheduleTargetHoverUpdate();
}

// Optional cinematic/smoothed aim. Mouse input updates a target orientation,
// then the visible camera eases toward it. The damping is normalized to a
// 60 Hz reference so the feel stays consistent across frame rates.
function aimLerpFactor(deltaMs) {
  const strength = clamp(Number(CONFIG.aimLerpStrength) || 0, 0, 1);
  if (strength <= 0) return 0;
  if (strength >= 1) return 1;

  const frameScale = Math.max(0, deltaMs) / (1000 / 60);
  return 1 - Math.pow(1 - strength, frameScale);
}

function stopAimLerpLoop() {
  aimLerpActive = false;
  lastAimLerpTime = 0;
}

function updateAimLerp(timestamp) {
  if (!aimLerpActive) return;

  if (!CONFIG.aimLerpEnabled) {
    aimLerpActive = false;
    lastAimLerpTime = 0;
    return;
  }

  if (!lastAimLerpTime) lastAimLerpTime = timestamp;
  const deltaMs = Math.min(100, Math.max(0, timestamp - lastAimLerpTime));
  lastAimLerpTime = timestamp;

  const factor = aimLerpFactor(deltaMs || (1000 / 60));
  cameraYaw += (targetCameraYaw - cameraYaw) * factor;
  cameraPitch += (targetCameraPitch - cameraPitch) * factor;

  const yawRemaining = Math.abs(targetCameraYaw - cameraYaw);
  const pitchRemaining = Math.abs(targetCameraPitch - cameraPitch);

  if (yawRemaining < 0.001 && pitchRemaining < 0.001) {
    cameraYaw = targetCameraYaw;
    cameraPitch = targetCameraPitch;
    applyView();
    sampleRenderedAim(timestamp);
    aimLerpActive = false;
    lastAimLerpTime = 0;
    return;
  }

  applyView();
  sampleRenderedAim(timestamp);
}

function ensureAimLerpLoop() {
  if (!CONFIG.aimLerpEnabled || aimLerpActive) return;
  lastAimLerpTime = 0;
  aimLerpActive = true;
  requestFrame();
}

function setAimTyperAimLerp(enabled) {
  const nextEnabled = Boolean(enabled);
  const changed = CONFIG.aimLerpEnabled !== nextEnabled;

  CONFIG.aimLerpEnabled = nextEnabled;

  // Toggling either direction preserves the camera's current visible angle.
  targetCameraYaw = cameraYaw;
  targetCameraPitch = cameraPitch;

  if (changed) {
    if (lineState === LINE_STATE.TRACKING || lineState === LINE_STATE.LANDED) {
      breakStraightLine("lerp-toggle", true);
    } else if (lineState === LINE_STATE.ARMED || lineState === LINE_STATE.DEPARTURE) {
      resetArmedAttemptToWaiting();
    } else {
      syncRenderedAimSample();
    }
  } else {
    syncRenderedAimSample();
  }

  if (nextEnabled) {
    ensureAimLerpLoop();
  } else {
    stopAimLerpLoop();
    applyView();
  }

  return CONFIG.aimLerpEnabled;
}

window.setAimTyperAimLerp = setAimTyperAimLerp;

