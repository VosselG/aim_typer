function rawEventTime(event) {
  const timestamp = Number(event?.timeStamp);
  return Number.isFinite(timestamp) && timestamp > 0 ? gameTime(timestamp) : gameNow();
}

function rawBurstWindowMs() {
  const numeric = Number(CONFIG.straightLineFlickBurstWindowMs);
  return Number.isFinite(numeric) && numeric > 0 ? numeric : 150;
}

function rawBurstRatio() {
  const numeric = Number(CONFIG.straightLineFlickBurstRatio);
  return Number.isFinite(numeric) ? clamp(numeric, 0, 1) : 0.75;
}

function rawBurstMinDegrees() {
  const value = CONFIG.straightLineFlickMinBurstDegrees;
  if (typeof value !== "number") return 1;
  if (!Number.isFinite(value) || value < 0) return 1;
  return value;
}

function rawSensitivity() {
  const numeric = Number(CONFIG.mouseSensitivity);
  return Number.isFinite(numeric) && numeric > 0 ? numeric : 0;
}

function counterFlickDegrees() {
  const value = CONFIG.straightLineCounterFlickDegrees;
  if (typeof value !== "number") return 1;
  if (!Number.isFinite(value) || value < 0) return 1;
  return value;
}

function rawFlickGateRequired() {
  return CONFIG.straightLineFlickRequired !== false;
}

function rawFlickGateVisible() {
  return !rawFlickGateRequired() || lineRawQualified || lineRawFinalPassed;
}

function rawFlickGateAllowsLanding() {
  return !rawFlickGateRequired() ||
    (lineRawFinalEvaluated && lineRawFinalPassed);
}

function rawFlickEligible() {
  return (
    lineRawTotalDistance > 0 &&
    lineRawBurstRatio >= rawBurstRatio() &&
    lineRawBurstViewDegrees >= rawBurstMinDegrees()
  );
}

function flickDebugPercent(value) {
  const numeric = Number(value);
  const safe = Number.isFinite(numeric) ? clamp(numeric, 0, 1) : 0;
  return `${(safe * 100).toFixed(1)}%`;
}

function flickDebugDegrees(value) {
  const numeric = Number(value);
  const safe = Number.isFinite(numeric) ? Math.max(0, numeric) : 0;
  return `${safe.toFixed(2)}°`;
}

function flickDebugMs(value) {
  const numeric = Number(value);
  const safe = Number.isFinite(numeric) ? Math.max(0, Math.round(numeric)) : 0;
  return `${safe}ms`;
}

function ensureFlickDebugReadoutEl() {
  if (flickDebugReadoutEl?.isConnected) return flickDebugReadoutEl;

  const existing = document.getElementById("flickDebugReadout");
  if (existing) {
    flickDebugReadoutEl = existing;
    return existing;
  }

  const element = document.createElement("pre");
  element.id = "flickDebugReadout";
  element.className = "flick-debug-readout";
  element.setAttribute("aria-hidden", "true");
  element.hidden = true;

  document.body.appendChild(element);
  flickDebugReadoutEl = element;
  return element;
}

function renderFlickDebugReadout() {
  if (!CONFIG.flickDebugEnabled || !flickDebugReadoutEl) return;

  const gateOn = rawFlickGateRequired();
  const lines = [
    `flick gate ${gateOn ? "on" : "off"} | window ${flickDebugMs(rawBurstWindowMs())} | ` +
    `share ${flickDebugPercent(rawBurstRatio())} | min ${flickDebugDegrees(rawBurstMinDegrees())}`
  ];

  if (gateOn) {
    flickDebugEntries.forEach((entry) => {
      lines.push(
        `${entry.outcome} | share ${flickDebugPercent(entry.share)} | ` +
        `burst ${flickDebugDegrees(entry.burstDegrees)} | ` +
        `total ${flickDebugDegrees(entry.totalDegrees)} | ` +
        `samples ${entry.sampleCount}`
      );
    });
  }

  flickDebugReadoutEl.textContent = lines.join("\n");
}

function recordFlickDebugStroke(outcome) {
  if (!CONFIG.flickDebugEnabled || !rawFlickGateRequired() || !flickDebugReadoutEl) return;

  flickDebugEntries.unshift({
    outcome,
    share: lineRawBurstRatio,
    burstDegrees: lineRawBurstViewDegrees,
    totalDegrees: lineRawTotalDistance * rawSensitivity(),
    sampleCount: lineRawSampleCount
  });

  if (flickDebugEntries.length > FLICK_DEBUG_MAX_STROKES) {
    flickDebugEntries.length = FLICK_DEBUG_MAX_STROKES;
  }

  renderFlickDebugReadout();
}

function rawFlickDebugFailureOutcome() {
  if (lineRawTotalDistance <= 0 || lineRawBurstRatio < rawBurstRatio()) {
    return "FAIL shape";
  }
  return "FAIL too small";
}

function applyFlickDebugConfig() {
  const existing = flickDebugReadoutEl?.isConnected
    ? flickDebugReadoutEl
    : document.getElementById("flickDebugReadout");
  flickDebugReadoutEl = existing || null;

  if (!CONFIG.flickDebugEnabled) {
    flickDebugEntries.length = 0;
    if (flickDebugReadoutEl) flickDebugReadoutEl.remove();
    flickDebugReadoutEl = null;
    return;
  }

  const element = ensureFlickDebugReadoutEl();
  if (!element) return;

  element.hidden = false;
  if (!rawFlickGateRequired()) flickDebugEntries.length = 0;
  renderFlickDebugReadout();
}

function recordRawFlickMovement(event) {
  if (!lineRawGateActive || lineRawFinalEvaluated) return;
  if (!rawFlickGateRequired()) return;

  const rawX = Number(event?.movementX) || 0;
  const rawY = Number(event?.movementY) || 0;
  const distance = Math.hypot(rawX, rawY);
  if (!(distance > 0)) return;

  const prior = lineRawSamples.length
    ? lineRawSamples[lineRawSamples.length - 1]
    : null;
  const time = Math.max(prior?.time || 0, rawEventTime(event));
  const windowMs = rawBurstWindowMs();

  lineRawSamples.push({ time, distance });
  lineRawSampleCount += 1;
  lineRawTotalDistance += distance;
  lineRawWindowDistance += distance;

  while (
    lineRawWindowStartIndex < lineRawSamples.length &&
    time - lineRawSamples[lineRawWindowStartIndex].time > windowMs
  ) {
    lineRawWindowDistance -= lineRawSamples[lineRawWindowStartIndex].distance;
    lineRawWindowStartIndex += 1;
  }

  lineRawMaxWindowDistance = Math.max(lineRawMaxWindowDistance, lineRawWindowDistance);
  lineRawBurstRatio = lineRawTotalDistance > 0
    ? lineRawMaxWindowDistance / lineRawTotalDistance
    : 0;
  lineRawBurstViewDegrees = lineRawMaxWindowDistance * rawSensitivity();

  // Do not publish a line from a single early sample. One sample can look
  // like a perfect burst, but a slow drag needs a second sample to reveal its
  // shape. Target-entry finalization may still accept a genuine one-event jump.
  if (lineRawSampleCount >= 2 && rawFlickEligible()) lineRawQualified = true;

  // Keep the sample history bounded without shifting the array every event.
  if (lineRawWindowStartIndex > 64) {
    lineRawSamples = lineRawSamples.slice(lineRawWindowStartIndex);
    lineRawWindowStartIndex = 0;
  }
}

function renderActiveLineIfAllowed() {
  if (!rawFlickGateVisible() || !hasStraightLineGeometry()) return false;
  renderStraightLineArc(false);
  lineRawWasVisible = true;
  playAimLineTicks();
  return true;
}

function failRawFlickGate(reason, wasVisible) {
  if (CONFIG.flickDebugEnabled && rawFlickGateRequired()) {
    recordFlickDebugStroke(
      reason === "raw-flick-drop"
        ? "DROP"
        : rawFlickDebugFailureOutcome()
    );
  }

  lineRawGateActive = false;
  breakStraightLine(reason, wasVisible, wasVisible);
}

function updateRawFlickGateForTracking() {
  if (!rawFlickGateRequired()) return true;
  if (!lineRawGateActive && !lineRawFinalEvaluated) return false;
  if (lineRawFinalEvaluated) return lineRawFinalPassed;

  if (lineRawSampleCount >= 2 && rawFlickEligible()) {
    lineRawQualified = true;
    return true;
  }

  if (lineRawQualified) {
    failRawFlickGate("raw-flick-drop", lineRawWasVisible);
    return false;
  }

  return false;
}

function evaluateRawFlickGateAtTargetEntry() {
  if (!rawFlickGateRequired()) return true;
  if (lineRawFinalEvaluated) return lineRawFinalPassed;

  lineRawFinalEvaluated = true;
  lineRawGateActive = false;

  const passed = rawFlickEligible();
  lineRawFinalPassed = passed;

  if (passed) recordFlickDebugStroke("PASS");

  if (!passed) {
    lineRawSamples.length = 0;
    lineRawWindowStartIndex = 0;
    failRawFlickGate("raw-flick", lineRawWasVisible);
    return false;
  }

  lineRawQualified = true;
  if (!lineRawWasVisible && hasStraightLineGeometry()) {
    renderStraightLineArc(false);
    lineRawWasVisible = true;
    playAimLineTicks();
  }

  lineRawSamples.length = 0;
  lineRawWindowStartIndex = 0;
  return true;
}

