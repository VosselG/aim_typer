function sampleRenderedAim(timestamp = performance.now()) {
  const now = Number.isFinite(timestamp) ? timestamp : performance.now();
  const deltaYaw = cameraYaw - previousRenderedYaw;
  const deltaPitch = cameraPitch - previousRenderedPitch;
  const deltaMs = Math.max(0, now - previousRenderedSampleTime);

  previousRenderedYaw = cameraYaw;
  previousRenderedPitch = cameraPitch;
  previousRenderedSampleTime = now;

  const magnitude = Math.hypot(deltaYaw, deltaPitch);
  if (deltaMs > 0.001) {
    renderedAimSpeed = magnitude / (deltaMs / 1000);
  } else if (magnitude === 0) {
    renderedAimSpeed = 0;
  }

  if (!CONFIG.straightLineEnabled) return;

  if (lineState === LINE_STATE.LANDED) {
    updateLandedValidity(now, magnitude, deltaYaw, deltaPitch);
    return;
  }

  if (
    lineState !== LINE_STATE.ARMED &&
    lineState !== LINE_STATE.DEPARTURE &&
    lineState !== LINE_STATE.TRACKING
  ) return;

  // Any actual rendered motion means an active line is not fully still, even
  // when that motion is below the score/direction minimum step.
  if (lineState === LINE_STATE.TRACKING && magnitude > 0) {
    scheduleRenderedAimIdleCheck();
  }

  const minStep = Math.max(0, Number(CONFIG.straightLineMinStep) || 0);

  if (lineState === LINE_STATE.ARMED) {
    const stillOnDepartureKey = isAimedAtDepartureKey();

    // Key exit is a one-time semantic event. Do not let the ordinary min-step
    // or arm-skip filters hide a slow exit and then allow later acceleration to
    // create a line from open space.
    if (!stillOnDepartureKey) {
      if (!(magnitude >= minStep) || !(magnitude > 0)) {
        failStraightLineDeparture("invalid-start");
        return;
      }

      const dirX = deltaYaw / magnitude;
      const dirY = deltaPitch / magnitude;
      const hasArmDirection = lineArmRawDirX !== 0 || lineArmRawDirY !== 0;

      // If the boundary was crossed while rendered motion still disagreed with
      // the fresh physical input, treat that departure as residual/stale motion.
      // The key has already been left, so the attempt cannot be reconstructed.
      if (hasArmDirection) {
        const armDot = lineArmRawDirX * dirX + lineArmRawDirY * dirY;
        if (armDot < 0.5) {
          failStraightLineDeparture("residual-exit");
          return;
        }
      }

      beginTrackingFromDepartureSample(deltaYaw, deltaPitch, magnitude, now);
      return;
    }

    // Everything below is still inside the clicked key and therefore cannot
    // create or score an aim line.
    if (magnitude < minStep) return;

    if (lineArmSkipSamplesRemaining > 0) {
      lineArmSkipSamplesRemaining -= 1;
      lineOriginYaw = cameraYaw;
      lineOriginPitch = cameraPitch;
      lineStartYaw = null;
      lineStartPitch = null;
      lineEndYaw = null;
      lineEndPitch = null;
      currentLineDistance = 0;
      currentLinePoints = 0;
      return;
    }

    const dirX = deltaYaw / magnitude;
    const dirY = deltaPitch / magnitude;

    // If a new flick begins before the previous lerp tail fully settles, wait
    // until rendered motion broadly agrees with the new physical input.
    const hasArmDirection = lineArmRawDirX !== 0 || lineArmRawDirY !== 0;
    if (hasArmDirection) {
      const armDot = lineArmRawDirX * dirX + lineArmRawDirY * dirY;
      if (armDot < 0.5) {
        lineOriginYaw = cameraYaw;
        lineOriginPitch = cameraPitch;
        lineStartYaw = null;
        lineStartPitch = null;
        lineEndYaw = null;
        lineEndPitch = null;
        return;
      }
    }

    // Trusted rendered intent exists, but the crosshair is still inside the
    // clicked key. From here, movement stays irrelevant until the boundary is
    // actually crossed.
    lineState = LINE_STATE.DEPARTURE;
    lineArmRawDirX = 0;
    lineArmRawDirY = 0;
    return;
  }

  if (lineState === LINE_STATE.DEPARTURE) {
    if (isAimedAtDepartureKey()) {
      // Inside-key movement is deliberately irrelevant. It does not affect
      // start point, direction, score, distance, settle state, or line visuals.
      return;
    }

    // The key has just been left. Decide exactly once, even if this rendered
    // movement is smaller than straightLineMinStep; otherwise a slow exit could
    // be followed by later acceleration and incorrectly earn a second chance.
    if (!(magnitude > 0)) {
      failStraightLineDeparture("invalid-start");
      return;
    }

    beginTrackingFromDepartureSample(deltaYaw, deltaPitch, magnitude, now);
    return;
  }

  // TRACKING
  if (magnitude < minStep) {
    if (!lineRawFinalEvaluated && isAimedAtRequiredTarget()) {
      if (!evaluateRawFlickGateAtTargetEntry()) return;
    }
    if (lineState !== LINE_STATE.TRACKING) return;

    const gateVisible = updateRawFlickGateForTracking();
    if (lineState !== LINE_STATE.TRACKING) return;
    if (gateVisible) renderActiveLineIfAllowed();
    updateSettleCandidate(now);
    return;
  }

  const dirX = deltaYaw / magnitude;
  const dirY = deltaPitch / magnitude;
  const dot = clamp(
    lineReferenceDirX * dirX + lineReferenceDirY * dirY,
    -1,
    1
  );
  const changeAngle = Math.acos(dot) * 180 / Math.PI;
  const breakAngle = Math.max(0, Number(CONFIG.straightLineBreakAngle) || 0);

  if (changeAngle > breakAngle) {
    breakStraightLine("direction", true);
    return;
  }

  // Only valid movement after the departure point extends the path and earns
  // points. The boundary-crossing sample itself established direction only.
  currentLineDistance += magnitude;
  currentLinePoints = currentLineDistance * Math.max(0, Number(CONFIG.straightLinePointsPerDegree) || 0);
  lineLastValidDirX = dirX;
  lineLastValidDirY = dirY;

  // The drawn line grows with the crosshair until it reaches the target key's
  // resting edge, then stays there. Distance and points keep counting exactly
  // as before; only the drawing stops at the edge.
  if (!lineArrivalLocked) {
    const arrivalEdge = findArrivalKeyEdge(
      currentRequiredLetter(),
      lineEndYaw,
      lineEndPitch,
      cameraYaw,
      cameraPitch
    );
    if (arrivalEdge) {
      lineEndYaw = arrivalEdge.yaw;
      lineEndPitch = arrivalEdge.pitch;
      lineArrivalLocked = true;
    } else {
      lineEndYaw = cameraYaw;
      lineEndPitch = cameraPitch;
    }
  }

  const settleSpeed = Math.max(0, Number(CONFIG.straightLineSettleSpeed) || 0);
  if (renderedAimSpeed > settleSpeed) lineHasBeenAboveSettleSpeed = true;

  if (!lineRawFinalEvaluated && isAimedAtRequiredTarget()) {
    if (!evaluateRawFlickGateAtTargetEntry()) return;
  }
  if (lineState !== LINE_STATE.TRACKING) return;

  const gateVisible = updateRawFlickGateForTracking();
  if (lineState !== LINE_STATE.TRACKING) return;
  if (gateVisible) renderActiveLineIfAllowed();
  updateSettleCandidate(now);
}

