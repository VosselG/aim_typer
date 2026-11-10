function maxWordArcGroupCapacity() {
  const maxWordLength = words.reduce((maximum, word) => Math.max(maximum, word.length), 1);
  return Math.max(1, maxWordLength);
}

function clearArcGroupFadeTimer(group) {
  if (!group || !group.fadeTimer) return;
  window.clearTimeout(group.fadeTimer);
  group.fadeTimer = 0;
}


function clearArcGroupSegments(group) {
  if (!group) return;
  renderer.clearLine(group);
  group.broken = false;
}

function resetArcGroup(group, release = true) {
  if (!group) return;
  // A line that is gone can no longer hold any key outline back.
  if (group.lineRef) {
    group.lineRef.started = true;
    group.lineRef.finished = true;
    group.lineRef = null;
  }
  unbakeArcGroup(group);
  clearArcGroupFadeTimer(group);
  group.visualGeneration += 1;
  clearArcGroupSegments(group);
  group.committed = false;
  group.startYaw = null;
  group.startPitch = null;
  group.endYaw = null;
  group.endPitch = null;
  group.bankPoints = 0;
  group.basePoints = 0;
  group.multiplier = 1;
  group.inUse = !release;
}

function createStraightLineArcGroup(segmentCount) {
  const group = {
    segmentCount,
    inUse: false,
    committed: false,
    broken: false,
    fadeTimer: 0,
    visualGeneration: 0,
    lineRef: null,
    startYaw: null,
    startPitch: null,
    endYaw: null,
    endPitch: null,
    bankPoints: 0,
    basePoints: 0,
    multiplier: 1,
    baked: false
  };
  // The renderer draws the group's segments; the group keeps only plain data.
  renderer.attachLine(group, segmentCount);
  return group;
}

function arcGroupHasGeometry(group) {
  if (!group) return false;
  return [group.startYaw, group.startPitch, group.endYaw, group.endPitch].every(Number.isFinite);
}

function snapshotArcGroup(group) {
  if (!group || !group.inUse) return null;
  return {
    committed: Boolean(group.committed),
    broken: Boolean(group.broken),
    startYaw: group.startYaw,
    startPitch: group.startPitch,
    endYaw: group.endYaw,
    endPitch: group.endPitch,
    bankPoints: Math.max(0, Number(group.bankPoints) || 0),
    lineRef: group.lineRef || null
  };
}

function ensureStraightLineArcGroupPool() {
  const requiredGroupCount = maxWordArcGroupCapacity();
  const requiredSegmentCount = boundedInteger(CONFIG.straightLineArcMaxSegments, 32, 1, 128);
  const segmentCountMatches = straightLineArcGroups.every(
    (group) => group.segmentCount === requiredSegmentCount
  );

  // Dynamic growth caused by overlapping completed-word transfers is allowed
  // to remain in the reusable pool. Only guarantee the baseline word capacity.
  if (segmentCountMatches && straightLineArcGroups.length >= requiredGroupCount) return;

  // If only the baseline group count is short, grow discretely now without
  // disturbing any in-use groups. This never runs inside the animation frame.
  if (segmentCountMatches) {
    while (straightLineArcGroups.length < requiredGroupCount) {
      straightLineArcGroups.push(createStraightLineArcGroup(requiredSegmentCount));
    }
    return;
  }

  // Segment-capacity changes require rebuilding every group. Completed-word
  // transfers are already-earned gameplay results, so finish them exactly
  // before rebuilding instead of risking stale ownership or lost points.
  finishAllWordBankTransfersImmediately();

  const activeSnapshot = snapshotArcGroup(activeArcGroup);
  const committedSnapshots = committedWordArcs
    .map(snapshotArcGroup)
    .filter(Boolean);

  straightLineArcGroups.forEach((group) => clearArcGroupFadeTimer(group));
  straightLineArcGroups.forEach((group) => renderer.detachLine(group));
  straightLineArcGroups = [];
  activeArcGroup = null;
  committedWordArcs = [];

  const rebuiltCount = Math.max(
    requiredGroupCount,
    committedSnapshots.length + (activeSnapshot ? 1 : 0)
  );

  for (let index = 0; index < rebuiltCount; index += 1) {
    straightLineArcGroups.push(createStraightLineArcGroup(requiredSegmentCount));
  }

  committedSnapshots.forEach((snapshot) => {
    const group = acquireFreeArcGroup(false);
    Object.assign(group, snapshot, { inUse: true, committed: true, broken: false });
    committedWordArcs.push(group);
    placeCommittedArc(group);
  });

  if (activeSnapshot) {
    const group = acquireFreeArcGroup(false);
    Object.assign(group, activeSnapshot, { inUse: true, committed: false });
    activeArcGroup = group;
    renderArcGroup(group, Boolean(activeSnapshot.broken));
  }
}

function acquireFreeArcGroup(ensurePool = true) {
  if (ensurePool) ensureStraightLineArcGroupPool();

  let group = straightLineArcGroups.find((candidate) => !candidate.inUse);

  // Completed-word transfers can overlap the next word. If every preallocated
  // group is owned, grow the reusable pool once at acquisition time.
  if (!group) {
    const segmentCount = boundedInteger(CONFIG.straightLineArcMaxSegments, 32, 1, 128);
    group = createStraightLineArcGroup(segmentCount);
    straightLineArcGroups.push(group);
  }

  resetArcGroup(group, false);
  return group;
}

function ensureActiveArcGroup() {
  if (activeArcGroup?.inUse && !activeArcGroup.committed) return activeArcGroup;
  activeArcGroup = acquireFreeArcGroup();
  return activeArcGroup;
}

function releaseArcGroup(group) {
  if (!group) return;
  resetArcGroup(group, true);
}

function releaseActiveArcGroup() {
  if (!activeArcGroup) return;
  releaseArcGroup(activeArcGroup);
  activeArcGroup = null;
}


// Where the ray from the camera pivot through this orientation meets the plane.

// Same yaw/pitch interpolation as the 3D pieces. Null means the line does not
// fit on the plane, so it stays as 3D pieces instead of being cut off.


// Runs after the current task and before the browser draws, so several changes
// share one repaint and a line swapping to or from pieces never skips a frame.

function unbakeArcGroup(group) {
  if (!group || !group.baked) return;
  group.baked = false;
  renderer.unfreezeLine(group);
}

function bakeArcGroup(group) {
  if (!group?.inUse || !arcGroupHasGeometry(group)) return false;

  if (!renderer.freezeLine(group)) return false;
  group.baked = true;
  clearArcGroupFadeTimer(group);
  group.visualGeneration += 1;
  clearArcGroupSegments(group);
  return true;
}

// A frozen line goes on the plane when it can, otherwise it stays as 3D pieces.
function placeCommittedArc(group) {
  if (bakeArcGroup(group)) return;
  unbakeArcGroup(group);
  renderArcGroup(group, false);
}

// Sized from the cached key geometry. It only ever grows, so a line that already
// fits never stops fitting after a resize.

function clearCommittedWordArcs() {
  committedWordArcs.forEach((group) => releaseArcGroup(group));
  committedWordArcs = [];
}

function hideArcGroupVisual(group, immediate = false, broken = false) {
  if (!group) return;
  clearArcGroupFadeTimer(group);
  group.broken = Boolean(broken);

  if (immediate || Number(CONFIG.straightLineFadeDuration) <= 0) {
    clearArcGroupSegments(group);
    return;
  }

  renderer.fadeLine(group);

  const generation = group.visualGeneration;
  group.fadeTimer = window.setTimeout(() => {
    if (generation !== group.visualGeneration) return;
    clearArcGroupSegments(group);
    group.fadeTimer = 0;
  }, Math.max(0, Number(CONFIG.straightLineFadeDuration) || 0) * 1000);
}

function hideStraightLineVisual(immediate = false, broken = false) {
  hideArcGroupVisual(activeArcGroup, immediate, broken);
}




function aimWorldPointForOrientation(yawDegrees, pitchDegrees) {
  const radius = Math.max(1, Number(CONFIG.straightLineWorldDistance) || 500);
  const yaw = degreesToRadians(yawDegrees);
  const pitch = degreesToRadians(pitchDegrees);
  const cosPitch = Math.cos(pitch);

  // The camera/player pivot for this CSS 3D world is at z = perspective.
  // Every sampled aim-line point lies on one fixed-radius shell around that pivot.
  return {
    x: radius * cosPitch * Math.sin(yaw),
    y: radius * Math.sin(pitch),
    z: Number(CONFIG.perspective) - radius * cosPitch * Math.cos(yaw)
  };
}

function hasStraightLineGeometry() {
  return [lineStartYaw, lineStartPitch, lineEndYaw, lineEndPitch].every(Number.isFinite);
}

// True when the centered crosshair, looking in this yaw/pitch, is over the
// key's RESTING face (no pop). This uses the cached base geometry and the same
// camera ray as the aim line shell, so it is visual-only: gameplay hit testing
// uses aimedLetter() (the rendered camera against each key's popped face).
function aimInsideKeyBase(letter, yawDegrees, pitchDegrees) {
  const geometry = keyGeometryByLetter.get(letter);
  const model = geometry ? geometry.hitModel : null;
  if (!model) return false;

  const perspective = Number(CONFIG.perspective) || 600;
  const yaw = degreesToRadians(yawDegrees);
  const pitch = degreesToRadians(pitchDegrees);
  const cosPitch = Math.cos(pitch);
  const dx = cosPitch * Math.sin(yaw);
  const dy = Math.sin(pitch);
  const dz = -cosPitch * Math.cos(yaw);

  const denominator = model.nx * dx + model.ny * dy + model.nz * dz;
  if (denominator >= -1e-9) return false;

  const t = (model.nx * model.cx + model.ny * model.cy + model.nz * (model.cz - perspective)) / denominator;
  if (!(t > 0)) return false;

  const hitX = t * dx - model.cx;
  const hitY = t * dy - model.cy;
  const hitZ = perspective + t * dz - model.cz;
  const across = hitX * model.ux + hitY * model.uy + hitZ * model.uz;
  const down = hitX * model.vx + hitY * model.vy + hitZ * model.vz;

  return Math.abs(across) <= model.halfWidth && Math.abs(down) <= model.halfHeight;
}

// The two orientations must be on opposite sides of the key edge. Returns the
// point closest to the edge on the `to` side, along the straight yaw/pitch path.
function bisectKeyBoundary(letter, fromYaw, fromPitch, toYaw, toPitch) {
  const fromInside = aimInsideKeyBase(letter, fromYaw, fromPitch);
  let low = 0;
  let high = 1;

  for (let step = 0; step < 18; step += 1) {
    const mid = (low + high) / 2;
    const inside = aimInsideKeyBase(
      letter,
      fromYaw + (toYaw - fromYaw) * mid,
      fromPitch + (toPitch - fromPitch) * mid
    );
    if (inside === fromInside) low = mid;
    else high = mid;
  }

  return {
    yaw: fromYaw + (toYaw - fromYaw) * high,
    pitch: fromPitch + (toPitch - fromPitch) * high
  };
}

// Where the stroke left the departure key's resting edge (drawing only).
// Returns null when it cannot be found, and the caller keeps the old start.
function findDepartureKeyEdge(letter, previousYaw, previousPitch, currentYaw, currentPitch) {
  if (!letter) return null;
  if (aimInsideKeyBase(letter, currentYaw, currentPitch)) return null;

  if (aimInsideKeyBase(letter, previousYaw, previousPitch)) {
    return bisectKeyBoundary(letter, previousYaw, previousPitch, currentYaw, currentPitch);
  }

  // The clicked key may still be easing back from its pop, so the live hit
  // test can say "still on the key" for a few pixels after the crosshair has
  // already left its resting face. Walk back along the stroke to that edge.
  const deltaYaw = currentYaw - previousYaw;
  const deltaPitch = currentPitch - previousPitch;
  const length = Math.hypot(deltaYaw, deltaPitch);
  if (!(length > 1e-9)) return null;

  const dirYaw = deltaYaw / length;
  const dirPitch = deltaPitch / length;
  const stepDegrees = 0.05;
  let outsideYaw = previousYaw;
  let outsidePitch = previousPitch;

  for (let step = 1; step <= 60; step += 1) {
    const testYaw = previousYaw - dirYaw * stepDegrees * step;
    const testPitch = previousPitch - dirPitch * stepDegrees * step;
    if (aimInsideKeyBase(letter, testYaw, testPitch)) {
      return bisectKeyBoundary(letter, testYaw, testPitch, outsideYaw, outsidePitch);
    }
    outsideYaw = testYaw;
    outsidePitch = testPitch;
  }

  return null;
}

// Where the stroke first entered the target key's resting edge (drawing only).
// The anchor is the last drawn end, which must still be outside the key.
function findArrivalKeyEdge(letter, anchorYaw, anchorPitch, currentYaw, currentPitch) {
  if (!letter) return null;
  if (!aimInsideKeyBase(letter, currentYaw, currentPitch)) return null;
  if (aimInsideKeyBase(letter, anchorYaw, anchorPitch)) return null;
  return bisectKeyBoundary(letter, anchorYaw, anchorPitch, currentYaw, currentPitch);
}



function renderArcGroupRange(group, fromT = 0, toT = 1, broken = false, showHead = false) {
  if (!group || !group.inUse || !arcGroupHasGeometry(group)) return;

  clearArcGroupFadeTimer(group);
  group.visualGeneration += 1;
  group.broken = Boolean(broken);
  renderer.drawLineRange(group, fromT, toT, group.broken, showHead);
}

function renderArcGroup(group, broken = false) {
  renderArcGroupRange(group, 0, 1, broken);
}

function renderStraightLineArc(broken = false) {
  if (!CONFIG.straightLineEnabled || !hasStraightLineGeometry()) return;

  const group = ensureActiveArcGroup();
  if (!group) return;

  group.startYaw = lineStartYaw;
  group.startPitch = lineStartPitch;
  group.endYaw = lineEndYaw;
  group.endPitch = lineEndPitch;
  group.committed = false;
  renderArcGroup(group, broken);
}

function rerenderCommittedWordArcs() {
  committedWordArcs.forEach((group) => {
    if (group.inUse && group.committed && arcGroupHasGeometry(group)) {
      placeCommittedArc(group);
    }
  });
}

function updateStraightLineVisual() {
  if (!CONFIG.straightLineEnabled) return;

  if (
    (lineState === LINE_STATE.TRACKING || lineState === LINE_STATE.LANDED) &&
    hasStraightLineGeometry()
  ) {
    if (rawFlickGateVisible()) {
      renderActiveLineIfAllowed();
    } else if (activeArcGroup) {
      hideArcGroupVisual(activeArcGroup, true);
    }
  }
}

