function clearRenderedAimIdleTimer() {
  if (!renderedAimIdleTimer) return;
  window.clearTimeout(renderedAimIdleTimer);
  renderedAimIdleTimer = 0;
}

function clearSettleCandidateTimer() {
  if (!settleCandidateTimer) return;
  window.clearTimeout(settleCandidateTimer);
  settleCandidateTimer = 0;
}

function clearLandedExitTimer() {
  if (!landedExitTimer) return;
  window.clearTimeout(landedExitTimer);
  landedExitTimer = 0;
}

function clearStraightLineStateTimers() {
  clearRenderedAimIdleTimer();
  clearSettleCandidateTimer();
  clearLandedExitTimer();
}

function syncRenderedAimSample(resetSpeed = true) {
  previousRenderedYaw = cameraYaw;
  previousRenderedPitch = cameraPitch;
  previousRenderedSampleTime = performance.now();

  if (resetSpeed) {
    clearRenderedAimIdleTimer();
    renderedAimSpeed = 0;
  }
}

function currentRequiredLetter() {
  return currentWord()[typed.length] || null;
}

function isAimedAtRequiredTarget() {
  const requiredLetter = currentRequiredLetter();
  if (!requiredLetter) return false;
  return aimedLetter() === requiredLetter;
}

function isAimedAtDepartureKey() {
  if (!lineDepartureKeyLetter) return false;
  return aimedLetter() === lineDepartureKeyLetter;
}

function resetRawFlickGate() {
  lineRawGateActive = false;
  lineRawSamples.length = 0;
  lineRawWindowStartIndex = 0;
  lineRawSampleCount = 0;
  lineRawTotalDistance = 0;
  lineRawWindowDistance = 0;
  lineRawMaxWindowDistance = 0;
  lineRawBurstRatio = 0;
  lineRawBurstViewDegrees = 0;
  lineRawQualified = false;
  lineRawFinalEvaluated = false;
  lineRawFinalPassed = false;
  lineRawWasVisible = false;
}

function resetStraightLineData() {
  lineReferenceDirX = 0;
  lineReferenceDirY = 0;
  lineCounterProjection = 0;
  lineCounterPeak = 0;
  lineLastValidDirX = 0;
  lineLastValidDirY = 0;
  lineHasBeenAboveSettleSpeed = false;
  currentLineDistance = 0;
  currentLinePoints = 0;
  landedLinePoints = 0;
  lineOriginYaw = cameraYaw;
  lineOriginPitch = cameraPitch;
  lineStartYaw = null;
  lineStartPitch = null;
  lineEndYaw = null;
  lineEndPitch = null;
  landedIncomingDirX = 0;
  landedIncomingDirY = 0;
  landedAtTime = 0;
  lineArmSkipSamplesRemaining = 0;
  lineArmRawDirX = 0;
  lineArmRawDirY = 0;
  resetRawFlickGate();
  lineDepartureKeyLetter = null;
  lineArrivalLocked = false;
  lineTickLastLength = 0;
  lineTickLastTime = 0;
  lineTickSpeed = -1;
  lineTickPhase = 0;
}

function resetStraightLineToIdle() {
  lineAttemptId += 1;
  clearStraightLineStateTimers();
  resetStraightLineData();
  lineState = LINE_STATE.IDLE;
  releaseActiveArcGroup();
  syncRenderedAimSample();
}

function beginStraightLineOpportunity(departureKeyLetter = null) {
  lineAttemptId += 1;
  clearStraightLineStateTimers();
  resetStraightLineData();

  if (!CONFIG.straightLineEnabled || !departureKeyLetter) {
    lineState = LINE_STATE.IDLE;
    releaseActiveArcGroup();
    syncRenderedAimSample();
    return;
  }

  lineDepartureKeyLetter = String(departureKeyLetter).toLowerCase();

  // A valid aim line must begin by leaving the key that was actually clicked.
  // If that departure event already happened before this target became active
  // (for example during the between-word delay), it cannot be reconstructed.
  if (!isAimedAtDepartureKey()) {
    lineState = LINE_STATE.BROKEN;
    releaseActiveArcGroup();
    syncRenderedAimSample();
    return;
  }

  // Every target begins by waiting for NEW physical mouse input. Rendered
  // motion left over from the previous lerped flick is deliberately ignored.
  lineState = LINE_STATE.WAITING;
  lineOriginYaw = cameraYaw;
  lineOriginPitch = cameraPitch;
  releaseActiveArcGroup();
  syncRenderedAimSample();
}

function resetArmedAttemptToWaiting() {
  if (!CONFIG.straightLineEnabled || !lineDepartureKeyLetter) {
    resetStraightLineToIdle();
    return;
  }

  lineAttemptId += 1;
  clearStraightLineStateTimers();

  const departureKeyLetter = lineDepartureKeyLetter;
  resetStraightLineData();
  lineDepartureKeyLetter = departureKeyLetter;

  // Interruption recovery is only allowed while the crosshair still occupies
  // the same departure key. Otherwise the key-exit event has already been lost.
  if (!isAimedAtDepartureKey()) {
    lineState = LINE_STATE.BROKEN;
    releaseActiveArcGroup();
    syncRenderedAimSample();
    return;
  }

  lineState = LINE_STATE.WAITING;
  releaseActiveArcGroup();
  syncRenderedAimSample();
}

function armStraightLineFromFreshInput(event) {
  if (!CONFIG.straightLineEnabled) return;
  if (lineState !== LINE_STATE.WAITING && lineState !== LINE_STATE.ARMED) return;

  const rawX = Number(event?.movementX) || 0;
  const rawY = Number(event?.movementY) || 0;
  if (rawX === 0 && rawY === 0) return;

  const rawMagnitude = Math.hypot(rawX, rawY);
  lineArmRawDirX = rawX / rawMagnitude;
  lineArmRawDirY = rawY / rawMagnitude;

  // Once armed but before trusted rendered intent is established, keep the
  // intended direction synced to the player's latest physical movement.
  if (lineState === LINE_STATE.ARMED) return;

  lineState = LINE_STATE.ARMED;
  lineArmSkipSamplesRemaining = CONFIG.aimLerpEnabled
    ? boundedInteger(CONFIG.straightLineArmSkipSamples, 1, 0, 30)
    : 0;
  resetRawFlickGate();
  lineRawGateActive = Boolean(CONFIG.straightLineFlickRequired);
  lineOriginYaw = cameraYaw;
  lineOriginPitch = cameraPitch;
  lineStartYaw = null;
  lineStartPitch = null;
  lineEndYaw = null;
  lineEndPitch = null;

  // Establish a fresh rendered baseline at the instant new physical intent is
  // detected. The configured sample skip absorbs any remaining lerp tail.
  syncRenderedAimSample();
}

function failStraightLineDeparture(reason = "invalid-start") {
  // No valid aim line existed yet, so this is a silent terminal failure for
  // the current target rather than a grey/broken-line fade.
  return breakStraightLine(reason, false);
}

function beginTrackingFromDepartureSample(deltaYaw, deltaPitch, magnitude, now) {
  if (lineState !== LINE_STATE.ARMED && lineState !== LINE_STATE.DEPARTURE) return false;
  if (!(magnitude > 0)) {
    failStraightLineDeparture("invalid-start");
    return false;
  }

  // Build the candidate geometry before deciding whether it may be shown. The
  // visible line still starts on the departure key's resting edge so it
  // connects to that key's outline.
  const departureEdge = findDepartureKeyEdge(
    lineDepartureKeyLetter,
    cameraYaw - deltaYaw,
    cameraPitch - deltaPitch,
    cameraYaw,
    cameraPitch
  );

  const candidateStartYaw = departureEdge ? departureEdge.yaw : cameraYaw;
  const candidateStartPitch = departureEdge ? departureEdge.pitch : cameraPitch;
  let candidateEndYaw = cameraYaw;
  let candidateEndPitch = cameraPitch;

  const startArrivalEdge = findArrivalKeyEdge(
    currentRequiredLetter(),
    candidateStartYaw,
    candidateStartPitch,
    cameraYaw,
    cameraPitch
  );

  if (startArrivalEdge) {
    candidateEndYaw = startArrivalEdge.yaw;
    candidateEndPitch = startArrivalEdge.pitch;
  }

  // The active target is popped, so the live hit test can enter it before its
  // resting face is reachable. This fallback keeps a short link scorable
  // without changing the resting-edge drawing rule.
  const aimedAtTargetOnEntry = isAimedAtRequiredTarget();
  const hasShortLinkSeed =
    Boolean(startArrivalEdge) || (Boolean(departureEdge) && aimedAtTargetOnEntry);

  const dirX = deltaYaw / magnitude;
  const dirY = deltaPitch / magnitude;

  lineState = LINE_STATE.TRACKING;
  lineArmSkipSamplesRemaining = 0;
  lineArmRawDirX = 0;
  lineArmRawDirY = 0;
  lineReferenceDirX = dirX;
  lineReferenceDirY = dirY;
  lineCounterProjection = 0;
  lineCounterPeak = 0;
  lineLastValidDirX = dirX;
  lineLastValidDirY = dirY;

  lineStartYaw = candidateStartYaw;
  lineStartPitch = candidateStartPitch;
  lineEndYaw = candidateEndYaw;
  lineEndPitch = candidateEndPitch;
  lineArrivalLocked = Boolean(startArrivalEdge);

  // Short-link entry distance only. Normal lines keep the old zero start.
  // If the resting arrival edge is known, this is the drawn bridge length.
  // Otherwise it is the departure-edge-to-current fallback distance.
  if (hasShortLinkSeed) {
    currentLineDistance = Math.hypot(
      candidateEndYaw - candidateStartYaw,
      candidateEndPitch - candidateStartPitch
    );
    currentLinePoints =
      currentLineDistance * Math.max(0, Number(CONFIG.straightLinePointsPerDegree) || 0);
  } else {
    currentLineDistance = 0;
    currentLinePoints = 0;
  }

  const settleSpeed = Math.max(0, Number(CONFIG.straightLineSettleSpeed) || 0);
  lineHasBeenAboveSettleSpeed = renderedAimSpeed > settleSpeed;

  // If the first outside sample is already on the target, the raw gate's final
  // target-entry check must run before any settle or landing can happen.
  if (isAimedAtRequiredTarget()) {
    if (!evaluateRawFlickGateAtTargetEntry()) return false;
  }

  // There is no visible zero-length line on the departure sample itself. The
  // next valid rendered sample grows the line outward from this outside point.
  scheduleRenderedAimIdleCheck();
  updateSettleCandidate(now);
  return true;
}

