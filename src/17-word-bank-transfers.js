function triggerNewlyCompletedAimLineBeats(batch, previousConsumedDegrees) {
  if (!batch || !Array.isArray(batch.entries)) return;

  const previous = Math.max(0, Number(previousConsumedDegrees) || 0);
  const current = Math.max(0, Number(batch.consumedDegrees) || 0);
  const epsilon = 1e-9;

  batch.entries.forEach((entry) => {
    if (!entry || entry.bankBeatTriggered) return;

    const lineDegrees = Math.max(0, Number(entry.lineDegrees) || 0);
    const endDegrees = Math.max(0, Number(entry.consumeStartDegrees) || 0) + lineDegrees;

    // Degenerate aim lines have no meaningful consumption span and therefore
    // do not create a repeated/ambiguous completion beat.
    if (lineDegrees <= epsilon) {
      entry.bankBeatTriggered = true;
      return;
    }

    if (previous < endDegrees - epsilon && current >= endDegrees - epsilon) {
      entry.bankBeatTriggered = true;
      // Settle the drain up to this line end first, so the drain before it is counted and nothing moves into the pause.
      drainBankPool(batch, performance.now());
      const linePoints = Math.max(0, Number(entry.points) || 0);
      batch.pool += linePoints;
      batch.pooledLinePoints += linePoints;
      pulseBankRowWorth(batch);
      const startSemitones = Number(CONFIG.orchHitStartSemitones) || 0;
      const stepSemitones = positiveNumber(CONFIG.orchHitStepSemitones, 1, 0);
      const maxSemitones = positiveNumber(CONFIG.orchHitMaxSemitones, 24, 0);
      const hitSemitones = startSemitones + Math.min(orchHitStep * stepSemitones, maxSemitones);
      const minGapMs = Math.max(0, Number(CONFIG.orchHitMinGapSeconds) || 0) * 1000;
      const hitNow = performance.now();
      if (hitNow - orchHitLastPlayedAt >= minGapMs) {
        playOrchHit(hitSemitones);
        orchHitLastPlayedAt = hitNow;
      }
      orchHitStep += 1;
      startBankDrainPause(batch);
    }
  });
}

function renderSequentialWordBankBatch(batch) {
  if (!batch || !Array.isArray(batch.entries)) return;

  batch.entries.forEach((entry, index) => {
    if (!entry || entry.complete || !entry.group) return;
    const group = entry.group;
    if (!group.inUse || !arcGroupHasGeometry(group)) return;

    // The eating has reached the start of this line.
    if (
      group.lineRef &&
      Math.max(0, Number(batch.consumedDegrees) || 0) >=
        Math.max(0, Number(entry.consumeStartDegrees) || 0) - 1e-9
    ) {
      group.lineRef.started = true;
    }

    const entryProgress = sequentialWordBankEntryProgress(batch, index);
    if (entryProgress >= 1 - 1e-9) {
      releaseArcGroup(group);
      entry.group = null;
      entry.complete = true;
      return;
    }

    // Waiting its turn: a painted line needs no work at all.
    if (entryProgress <= 1e-9) {
      if (!group.baked) renderArcGroupRange(group, 0, 1, false);
      return;
    }

    // Its turn: it leaves the plane and becomes 3D pieces while it is eaten.
    if (group.baked) unbakeArcGroup(group);
    renderArcGroupRange(group, entryProgress, 1, false, true);
  });
}

function rerenderWordBankTransferArcs() {
  wordBankTransfers.forEach((batch) => {
    // Lines still waiting their turn follow the current baking settings.
    batch.entries.forEach((entry, index) => {
      if (
        entry?.group?.inUse &&
        !entry.complete &&
        sequentialWordBankEntryProgress(batch, index) <= 1e-9
      ) {
        placeCommittedArc(entry.group);
      }
    });
    renderSequentialWordBankBatch(batch);
  });
}

function releaseWordBankTransferBatch(batch) {
  if (!batch) return;
  (batch.entries || []).forEach((entry) => {
    if (entry?.group) releaseArcGroup(entry.group);
    if (entry) {
      entry.group = null;
      entry.complete = true;
    }
  });
  batch.entries = [];
  batch.complete = true;
}

function finishAllWordBankTransfersImmediately() {
  wordBankTransferGeneration += 1;

  if (wordBankTransfers.length > 0) {
    wordBankTransfers.forEach((batch) => {
      bankedScore += Math.max(0, Number(batch.points) || 0);
      releaseWordBankTransferBatch(batch);
      removeBankRowPair(batch);
    });
    wordBankTransfers = [];
  }

  // Drains have already banked their batch points; only their rows go.
  scoreDrains.forEach((drain) => {
    removeBankRowPair(drain);
    removeBankRowPair(drain.batch);
  });
  scoreDrains = [];

  scoreDisplayOverride = null;
  updateKeyOutlineReleases();
  updateScoreDisplay();
}

function updateWordBankTransfers(timestamp) {
  if (wordBankTransfers.length === 0 && scoreDrains.length === 0) {
    orchHitStep = 0;
    scoreDisplayOverride = null;
    updateScoreDisplay();
    return;
  }

  const completedIds = new Set();

  wordBankTransfers.forEach((batch) => {
    const previousTimestamp = Number.isFinite(batch.lastTimestamp)
      ? batch.lastTimestamp
      : timestamp;
    const deltaSeconds = Math.max(0, timestamp - previousTimestamp) / 1000;
    batch.lastTimestamp = timestamp;

    const consumeRate = Math.max(0, Number(batch.consumeRate) || 0);
    const totalDegrees = Math.max(0, Number(batch.totalDegrees) || 0);
    const previousConsumedDegrees = Math.max(0, Number(batch.consumedDegrees) || 0);

    if (consumeRate <= 0 || totalDegrees <= 1e-9) {
      batch.consumedDegrees = totalDegrees;
    } else {
      batch.consumedDegrees = Math.min(
        totalDegrees,
        previousConsumedDegrees + consumeRate * deltaSeconds
      );
    }

    triggerNewlyCompletedAimLineBeats(batch, previousConsumedDegrees);
    renderSequentialWordBankBatch(batch);

    if (batch.consumedDegrees >= totalDegrees - 1e-9) {
      batch.consumedDegrees = totalDegrees;
      renderSequentialWordBankBatch(batch);
      completedIds.add(batch.id);
    }
  });

  if (completedIds.size > 0) {
    const remaining = [];

    wordBankTransfers.forEach((batch) => {
      if (!completedIds.has(batch.id)) {
        remaining.push(batch);
        return;
      }

      bankedScore += Math.max(0, Number(batch.points) || 0);
      releaseWordBankTransferBatch(batch);
      // Points not yet in the pool (zero-length lines, float drift) go in now, so the pool holds the batch's points.
      const rest = Math.max(0, Number(batch.points) || 0) - batch.pooledLinePoints;
      if (rest > 1e-9) {
        batch.pool += rest;
        batch.pooledLinePoints += rest;
      }
      scoreDrains.push({ batch, rows: batch.rows });
    });

    wordBankTransfers = remaining;
  }

  // Outline points reach their batch's pool before the pools drain.
  updateKeyOutlineReleases();

  const drainNow = performance.now();
  wordBankTransfers.forEach((batch) => drainBankPool(batch, drainNow));
  scoreDrains.forEach((drain) => drainBankPool(drain.batch, drainNow));

  // A drain whose pool is empty is finished: its row goes, and the overall number pulses once.
  let drainFinished = false;
  scoreDrains = scoreDrains.filter((drain) => {
    if (drain.batch.pool > 0) return true;
    removeBankRowPair(drain);
    removeBankRowPair(drain.batch);
    drainFinished = true;
    return false;
  });
  if (drainFinished) renderer.playScoreBeat();
  // The chain is over once no word transfer or drain is left, so the next one starts at the base pitch.
  if (wordBankTransfers.length === 0 && scoreDrains.length === 0) orchHitStep = 0;

  computeWordBankTransferScoreOverride();
  updateScoreDisplay();
}

function ensureWordBankTransferLoop() {
  if (wordBankTransfers.length === 0 && scoreDrains.length === 0) return;
  requestFrame();
}

