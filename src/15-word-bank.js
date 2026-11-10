function commitLandedStrokeToCurrentWord() {
  if (!CONFIG.straightLineEnabled || lineState !== LINE_STATE.LANDED) return 0;

  const basePoints = Math.max(0, landedLinePoints);
  const multiplier = chainMultiplierValue();
  const points = basePoints * multiplier;
  pendingWordPoints += points;

  const group = activeArcGroup;
  if (group) {
    clearArcGroupFadeTimer(group);
    group.startYaw = lineStartYaw;
    group.startPitch = lineStartPitch;
    group.endYaw = lineEndYaw;
    group.endPitch = lineEndPitch;
    group.bankPoints = points;
    group.basePoints = basePoints;
    group.multiplier = multiplier;
    group.committed = true;
    group.broken = false;
    renderer.setLineBroken(group, false);
    // Lets key outlines know when the eating reaches or leaves this line.
    group.lineRef = { started: false, finished: false };
    lastCommittedLineRef = group.lineRef;
    placeCommittedArc(group);
    if (!committedWordArcs.includes(group)) committedWordArcs.push(group);
    activeArcGroup = null;
  }

  return points;
}

function sequentialWordBankEntryProgress(batch, index) {
  if (!batch || !Array.isArray(batch.entries) || batch.entries.length === 0) return 1;

  const entry = batch.entries[index];
  if (!entry) return 1;

  const lengthDegrees = Math.max(0, Number(entry.lineDegrees) || 0);
  const startDegrees = Math.max(0, Number(entry.consumeStartDegrees) || 0);
  const consumedDegrees = Math.max(0, Number(batch.consumedDegrees) || 0);

  if (lengthDegrees <= 1e-9) {
    return consumedDegrees >= startDegrees ? 1 : 0;
  }

  return clamp((consumedDegrees - startDegrees) / lengthDegrees, 0, 1);
}

// Points that bankedScore already holds but the overall number must not show yet: outline points credited
// to each batch, and the pool points that have not drained out yet. A batch that is still being eaten has
// its line points out of bankedScore until it completes.
function computeWordBankTransferScoreOverride() {
  if (wordBankTransfers.length === 0 && scoreDrains.length === 0) {
    scoreDisplayOverride = null;
    return;
  }

  let held = 0;
  wordBankTransfers.forEach((batch) => {
    held += (batch.complete ? batch.points : 0) + batch.outlineCredited - batch.drained;
  });
  scoreDrains.forEach((drain) => {
    held += (drain.batch.complete ? drain.batch.points : 0) + drain.batch.outlineCredited - drain.batch.drained;
  });

  scoreDisplayOverride = bankedScore - held;
}

// Moves part of a batch's worth pool into the overall number. Uses performance.now(), not the frame timestamp.
function drainBankPool(batch, now) {
  // A worth pulse starts a pause (see startBankDrainPause). Time inside the pause is never counted.
  const holdUntil = batch.drainHoldUntil || 0;
  const dtMs = Math.max(0, now - Math.max(batch.lastDrainTime, holdUntil));
  batch.lastDrainTime = now;
  if (batch.pool <= 0) {
    batch.pool = 0;
    return;
  }
  if (now < holdUntil) return;

  const rate = Number(CONFIG.bankDrainRate);
  // A rate of 0 (or an invalid one) drains the whole pool at once.
  const amount = Number.isFinite(rate) && rate > 0 ? Math.min(batch.pool, (rate * dtMs) / 1000) : batch.pool;
  batch.pool -= amount;
  batch.drained += amount;
  if (batch.pool < 1e-9) batch.pool = 0;
}

