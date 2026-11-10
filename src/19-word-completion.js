function beginCompletedWordBankTransfer() {
  setChainWordCount(0);
  if (!CONFIG.wordBankingEnabled) return 0;

  const points = Math.max(0, pendingWordPoints);
  const aimLineGroups = committedWordArcs.filter((group) => group?.inUse);
  const completedWordOutlineTokens = keyOutlineTokens.filter((token) => !token.wordCompleted);

  // Detach completed-word ownership immediately so the next word can begin
  // on the existing schedule while this old word continues banking visually.
  pendingWordPoints = 0;
  committedWordArcs = [];

  if (aimLineGroups.length === 0) {
    if (points > 0) {
      bankedScore += points;
      computeWordBankTransferScoreOverride();
      updateScoreDisplay();
    }
    finalizeCompletedWordKeyOutlines(completedWordOutlineTokens, null);
    return points;
  }

  const consumeRate = Math.max(0, Number(CONFIG.wordBankConsumeRate) || 0);

  if (consumeRate <= 0) {
    bankedScore += points;
    aimLineGroups.forEach((group) => releaseArcGroup(group));
    computeWordBankTransferScoreOverride();
    updateScoreDisplay();
    finalizeCompletedWordKeyOutlines(completedWordOutlineTokens, null);
    return points;
  }

  let consumeStartDegrees = 0;
  const entries = aimLineGroups.map((group) => {
    const lineDegrees = Math.max(
      0,
      Math.hypot(
        Number(group.endYaw) - Number(group.startYaw),
        Number(group.endPitch) - Number(group.startPitch)
      ) || 0
    );

    const entry = {
      group,
      points: Math.max(0, Number(group.bankPoints) || 0),
      basePoints: Math.max(0, Number(group.basePoints) || 0),
      multiplier: Number(group.multiplier) || 1,
      lineDegrees,
      consumeStartDegrees,
      complete: false,
      bankBeatTriggered: false
    };

    consumeStartDegrees += lineDegrees;
    return entry;
  });

  // `pendingWordPoints` is still the authoritative completed-word total.
  // Reconcile any floating-point accumulation difference onto the newest aim
  // line so the animated score reaches that exact total with no final jump.
  const entryPointTotal = entries.reduce((sum, entry) => sum + entry.points, 0);
  const residual = points - entryPointTotal;
  if (entries.length > 0 && Number.isFinite(residual)) {
    entries[entries.length - 1].points = Math.max(0, entries[entries.length - 1].points + residual);
  }

  const totalDegrees = Math.max(0, consumeStartDegrees);

  if (totalDegrees <= 1e-9) {
    bankedScore += points;
    aimLineGroups.forEach((group) => releaseArcGroup(group));
    computeWordBankTransferScoreOverride();
    updateScoreDisplay();
    finalizeCompletedWordKeyOutlines(completedWordOutlineTokens, null);
    return points;
  }

  const now = performance.now();
  const batch = {
    id: nextWordBankTransferId++,
    entries,
    points,
    consumeRate,
    consumedDegrees: 0,
    totalDegrees,
    lastTimestamp: now,
    complete: false,
    outlineCredited: 0,
    pool: 0,
    drained: 0,
    pooledLinePoints: 0,
    lastDrainTime: now,
    drainHoldUntil: 0,
    rows: null
  };
  batch.rows = createBankRowsForBatch();

  // The oldest aim line starts consuming first. Every newer aim line remains
  // fully visible until the fixed-rate consumed distance reaches its turn.
  renderSequentialWordBankBatch(batch);
  wordBankTransfers.push(batch);
  finalizeCompletedWordKeyOutlines(completedWordOutlineTokens, batch);
  computeWordBankTransferScoreOverride();
  updateScoreDisplay();
  ensureWordBankTransferLoop();
  return points;
}

function consumeStraightLineForCorrectClick() {
  let earned = 0;

  if (CONFIG.straightLineEnabled && lineState === LINE_STATE.LANDED) {
    earned = Math.max(0, landedLinePoints);

    if (CONFIG.wordBankingEnabled) {
      commitLandedStrokeToCurrentWord();
    } else {
      bankedScore += earned;
      updateScoreDisplay();
      releaseActiveArcGroup();
    }
  } else {
    releaseActiveArcGroup();
  }

  // The current gameplay attempt is finished at the accepted click. In word
  // banking mode, a successful aim line has already transferred to committed
  // visual ownership and therefore remains untouched by this reset.
  lineAttemptId += 1;
  clearStraightLineStateTimers();
  resetStraightLineData();
  lineState = LINE_STATE.IDLE;
  syncRenderedAimSample();
  return earned;
}

function setAimTyperStraightLine(enabled) {
  CONFIG.straightLineEnabled = Boolean(enabled);

  if (!CONFIG.straightLineEnabled) {
    // Completed-word transfers contain already-earned points. Resolve them
    // exactly before clearing current-word line state.
    finishAllWordBankTransfersImmediately();
    pendingWordPoints = 0;
    clearCommittedWordArcs();
    // Outlines of finished words keep their earned points. Outlines of the
    // word in progress are cleared with that word's pending points.
    releaseAllKeyOutlines(false);
    heldWordAwaitingConnector = false;
    setChainWordCount(0);
    currentWordHasMissedLink = false;
  }

  // Enabling mid-target intentionally does not create a free incoming stroke.
  // The next accepted correct click creates the next WAITING opportunity.
  resetStraightLineToIdle();
  return CONFIG.straightLineEnabled;
}

window.setAimTyperStraightLine = setAimTyperStraightLine;

function updateTargetHoverState(force = false) {
  const targetLetter = currentWord()[typed.length] || null;
  const aimed = targetLetter ? aimedLetter() : null;
  const nextHovered = aimed && aimed === targetLetter ? targetLetter : null;

  if (!force && nextHovered === hoveredTargetLetter) return;

  if (hoveredTargetLetter) {
    renderer.setKeyState(hoveredTargetLetter, baseKeyStateOf(hoveredTargetLetter));
  }

  hoveredTargetLetter = nextHovered;

  if (hoveredTargetLetter) {
    renderer.setKeyState(hoveredTargetLetter, "hover");
  }
}

function scheduleTargetHoverUpdate(force = false) {
  if (force) hoverForcePending = true;
  hoverPending = true;
  requestFrame();
}

