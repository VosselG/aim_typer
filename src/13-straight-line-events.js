function breakStraightLine(reason = "broken", showBroken = true, renderLastGeometry = true) {
  if (lineState === LINE_STATE.BROKEN) return;

  // A never-visible raw-gate candidate must not paint a line when it breaks,
  // even if it has valid hidden geometry.
  lineRawGateActive = false;
  const mayRenderLast =
    renderLastGeometry && (!rawFlickGateRequired() || lineRawWasVisible);
  const hadVisibleLine =
    mayRenderLast &&
    (lineState === LINE_STATE.TRACKING || lineState === LINE_STATE.LANDED) &&
    hasStraightLineGeometry();

  lineAttemptId += 1;
  clearStraightLineStateTimers();
  lineState = LINE_STATE.BROKEN;
  lineArmSkipSamplesRemaining = 0;
  lineArmRawDirX = 0;
  lineArmRawDirY = 0;
  currentLinePoints = 0;
  landedLinePoints = 0;

  // Keep the last valid/frozen world-space geometry for the broken fade.
  if (hadVisibleLine) {
    renderStraightLineArc(showBroken);
    hideStraightLineVisual(false, showBroken);
  } else {
    hideStraightLineVisual(true);
  }

  syncRenderedAimSample();
  return reason;
}

function landStraightLine(timestamp = performance.now()) {
  if (lineState !== LINE_STATE.TRACKING) return false;

  if (!lineRawFinalEvaluated && isAimedAtRequiredTarget()) {
    if (!evaluateRawFlickGateAtTargetEntry()) return false;
  }

  if (!rawFlickGateAllowsLanding()) return false;

  clearSettleCandidateTimer();
  clearRenderedAimIdleTimer();

  // Once the line has reached the target's edge, that edge stays the end.
  if (!lineArrivalLocked) {
    lineEndYaw = cameraYaw;
    lineEndPitch = cameraPitch;
  }
  landedLinePoints = Math.max(0, currentLinePoints);
  landedIncomingDirX = lineLastValidDirX || lineReferenceDirX;
  landedIncomingDirY = lineLastValidDirY || lineReferenceDirY;
  landedAtTime = Number.isFinite(timestamp) ? timestamp : performance.now();
  lineState = LINE_STATE.LANDED;
  lineRawGateActive = false;

  renderActiveLineIfAllowed();
  return true;
}

function canResolveStraightLineSettle() {
  if (lineState !== LINE_STATE.TRACKING) return false;

  const minimumDistance = Math.max(0, Number(CONFIG.straightLineMinSettleDistance) || 0);
  const settleSpeed = Math.max(0, Number(CONFIG.straightLineSettleSpeed) || 0);

  return (
    lineHasBeenAboveSettleSpeed &&
    currentLineDistance >= minimumDistance &&
    renderedAimSpeed <= settleSpeed
  );
}

function resolveStraightLineLowSpeedSettle(
  attemptId = lineAttemptId,
  timestamp = performance.now()
) {
  if (attemptId !== lineAttemptId || lineState !== LINE_STATE.TRACKING) return false;
  if (!canResolveStraightLineSettle()) return false;

  // Low speed is enough to accept a landing once the crosshair is already on
  // the required key, but it is no longer enough to declare an off-target
  // miss. Residual rendered movement may still carry the cursor onto the key.
  if (!isAimedAtRequiredTarget()) return false;

  return landStraightLine(timestamp);
}

function resolveStraightLineFullStop(
  attemptId = lineAttemptId,
  timestamp = performance.now()
) {
  if (attemptId !== lineAttemptId || lineState !== LINE_STATE.TRACKING) return false;
  if (!canResolveStraightLineSettle()) return false;

  if (isAimedAtRequiredTarget()) {
    return landStraightLine(timestamp);
  }

  clearSettleCandidateTimer();
  clearRenderedAimIdleTimer();

  // Full rendered stillness makes the current camera orientation the actual
  // endpoint. Tiny below-min-step tail movement can therefore finish before
  // an off-target attempt is finally declared broken.
  if (!lineArrivalLocked) {
    lineEndYaw = cameraYaw;
    lineEndPitch = cameraPitch;
  }

  breakStraightLine("settled-off-target", true);
  return true;
}

function updateSettleCandidate(timestamp = performance.now()) {
  if (lineState !== LINE_STATE.TRACKING) {
    clearSettleCandidateTimer();
    return;
  }

  const settleSpeed = Math.max(0, Number(CONFIG.straightLineSettleSpeed) || 0);
  const minimumDistance = Math.max(0, Number(CONFIG.straightLineMinSettleDistance) || 0);

  if (renderedAimSpeed > settleSpeed) {
    lineHasBeenAboveSettleSpeed = true;
    clearSettleCandidateTimer();
    return;
  }

  if (!lineHasBeenAboveSettleSpeed || currentLineDistance < minimumDistance) {
    clearSettleCandidateTimer();
    return;
  }

  if (settleCandidateTimer) return;

  const attemptId = lineAttemptId;
  const confirmMs = Math.max(0, Number(CONFIG.straightLineSettleConfirmMs) || 0);

  if (confirmMs <= 0) {
    resolveStraightLineLowSpeedSettle(attemptId, timestamp);
    return;
  }

  settleCandidateTimer = window.setTimeout(() => {
    settleCandidateTimer = 0;
    if (attemptId !== lineAttemptId || lineState !== LINE_STATE.TRACKING) return;
    resolveStraightLineLowSpeedSettle(attemptId, performance.now());
  }, confirmMs);
}

function scheduleRenderedAimIdleCheck() {
  clearRenderedAimIdleTimer();
  if (lineState !== LINE_STATE.TRACKING) return;

  const attemptId = lineAttemptId;
  const confirmMs = Math.max(0, Number(CONFIG.straightLineSettleConfirmMs) || 0);

  renderedAimIdleTimer = window.setTimeout(() => {
    renderedAimIdleTimer = 0;
    if (attemptId !== lineAttemptId || lineState !== LINE_STATE.TRACKING) return;

    // If no rendered movement sample arrived for the confirmation window,
    // the visible camera is fully still. Only this confirmed full stop may
    // turn an off-target slowing stroke into BROKEN.
    renderedAimSpeed = 0;
    resolveStraightLineFullStop(attemptId, performance.now());
  }, confirmMs);
}

function scheduleLandedExitCheck() {
  if (landedExitTimer || lineState !== LINE_STATE.LANDED) return;

  const attemptId = lineAttemptId;
  const graceMs = Math.max(0, Number(CONFIG.straightLineLandedExitGraceMs) || 0);

  if (graceMs <= 0) {
    if (!isAimedAtRequiredTarget()) breakStraightLine("landed-left-target", true);
    return;
  }

  landedExitTimer = window.setTimeout(() => {
    landedExitTimer = 0;
    if (attemptId !== lineAttemptId || lineState !== LINE_STATE.LANDED) return;
    if (!isAimedAtRequiredTarget()) {
      breakStraightLine("landed-left-target", true);
    }
  }, graceMs);
}

function updateLandedValidity(timestamp, magnitude, deltaYaw, deltaPitch) {
  if (lineState !== LINE_STATE.LANDED) return;

  const now = Number.isFinite(timestamp) ? timestamp : performance.now();
  if (now <= landedAtTime) return;

  if (isAimedAtRequiredTarget()) {
    clearLandedExitTimer();
  } else {
    scheduleLandedExitCheck();
  }

  if (lineState !== LINE_STATE.LANDED) return;

  const resumeBreakSpeed = Math.max(0, Number(CONFIG.straightLineResumeBreakSpeed) || 0);
  if (magnitude > 0 && renderedAimSpeed >= resumeBreakSpeed) {
    breakStraightLine("landed-resume", true);
    return;
  }

  const settleSpeed = Math.max(0, Number(CONFIG.straightLineSettleSpeed) || 0);
  const minStep = Math.max(0, Number(CONFIG.straightLineMinStep) || 0);

  // Do not normalize microscopic movement. Near zero speed, the apparent
  // direction is numerically unstable and should not invalidate a landing.
  if (renderedAimSpeed <= settleSpeed || magnitude < minStep) return;

  const dirX = deltaYaw / magnitude;
  const dirY = deltaPitch / magnitude;
  const dot = clamp(
    landedIncomingDirX * dirX + landedIncomingDirY * dirY,
    -1,
    1
  );
  const changeAngle = Math.acos(dot) * 180 / Math.PI;
  const breakAngle = Math.max(0, Number(CONFIG.straightLineBreakAngle) || 0);

  if (changeAngle > breakAngle) {
    breakStraightLine("landed-direction-change", true);
  }
}

