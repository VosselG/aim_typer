// Key geometry comes from CONFIG and the viewport (computeKeyLayout), never from
// measuring the page. The CSS still receives the same warp values as custom properties.
function warpKeys() {
  // innerWidth is 0 while the browser pane is hidden. Keep the previous layout
  // and recompute on the next resize.
  if (!(window.innerWidth > 0)) return;

  const computed = computeKeyLayout(window.innerWidth);
  const layout = computed.keys;

  KEY_LETTERS.forEach((letter) => {
    const geometry = layout.get(letter);
    if (!geometry) return;
    keyGeometryByLetter.set(letter, geometry);
  });
  renderer.setLayout(keyGeometryByLetter, computed);

  // Restore the current active/preview states using the freshly calculated
  // local normals.
  keyPopStates.forEach((state) => { state.settled = false; });
  updateKeyDimming();
}

function applyConfig() {
  const nextWordBankingEnabled = Boolean(CONFIG.wordBankingEnabled);

  // CONFIG owns the resting score position/brightness. Cancel any in-flight
  // bank beat so reapplication cannot leave stale animated values behind.
  renderer.resetScoreBeat(true);

  if (appliedWordBankingEnabled && !nextWordBankingEnabled) {
    finishAllWordBankTransfersImmediately();
    if (pendingWordPoints > 0) {
      bankedScore += pendingWordPoints;
      pendingWordPoints = 0;
    }
    clearCommittedWordArcs();
    // Banking is off: nothing waits to be eaten, so every outline pays out now.
    releaseAllKeyOutlines(true);
    heldWordAwaitingConnector = false;
    setChainWordCount(0);
    scoreDisplayOverride = null;
    updateScoreDisplay();
  } else if (!appliedWordBankingEnabled && nextWordBankingEnabled) {
    pendingWordPoints = 0;
    clearCommittedWordArcs();
    releaseAllKeyOutlines(false);
    heldWordAwaitingConnector = false;
    setChainWordCount(0);
  }
  appliedWordBankingEnabled = nextWordBankingEnabled;

  // Turning stacking off while a perfect word is being held: eat it now.
  const nextPerfectWordStacking = Boolean(CONFIG.perfectWordStackingEnabled);
  if (appliedPerfectWordStacking && !nextPerfectWordStacking) {
    // A chain only exists while stacking is on, so the multiplier drops to x1.
    setChainWordCount(0);
  }
  if (appliedPerfectWordStacking && !nextPerfectWordStacking && heldWordAwaitingConnector) {
    heldWordAwaitingConnector = false;
    setChainWordCount(0);
    if (nextWordBankingEnabled) beginCompletedWordBankTransfer();
  }
  appliedPerfectWordStacking = nextPerfectWordStacking;

  renderer.applyConfig();
  renderer.rebuildEnvironment();
  updateScoreDisplay();
  applyFlickDebugConfig();
  ensureStraightLineArcGroupPool();
  rerenderCommittedWordArcs();
  rerenderWordBankTransferArcs();
  if (
    activeArcGroup &&
    (lineState === LINE_STATE.TRACKING || lineState === LINE_STATE.LANDED) &&
    hasStraightLineGeometry() &&
    rawFlickGateVisible()
  ) {
    renderActiveLineIfAllowed();
  } else if (activeArcGroup) {
    hideArcGroupVisual(activeArcGroup, true);
  }
  warpKeys();
  applyView();
  syncRenderedAimSample();
}

