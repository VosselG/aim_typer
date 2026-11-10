// ------------------------------------------------------------
// Clicked key outlines
// Every correct click puts an outline on that key. An outline stays until the
// eating of the finished word's lines reaches it, flashes, then disappears.
// Each outline is worth keyOutlinePoints, added when it flashes.
// ------------------------------------------------------------
function keyOutlineLetterState(letter) {
  let state = keyOutlineStateByLetter.get(letter);
  if (!state) {
    state = { holds: 0, flashTimer: 0, generation: 0, shown: false, flashing: false };
    keyOutlineStateByLetter.set(letter, state);
  }
  return state;
}

// Shows one key's outline in the renderer: none, normal, or flash (outline and flash).
function syncKeyOutline(letter) {
  const state = keyOutlineLetterState(letter);
  renderer.setKeyOutline(letter, state.shown ? (state.flashing ? "flash" : "normal") : "none");
}

function holdKeyOutline(letter) {
  const state = keyOutlineLetterState(letter);
  state.holds += 1;
  state.generation += 1;
  if (state.flashTimer) {
    window.clearTimeout(state.flashTimer);
    state.flashTimer = 0;
  }
  state.flashing = false;
  state.shown = true;
  syncKeyOutline(letter);
}

function flashAndReleaseKeyOutline(letter) {
  const state = keyOutlineLetterState(letter);
  state.holds = Math.max(0, state.holds - 1);
  state.generation += 1;
  const generation = state.generation;
  if (state.flashTimer) {
    window.clearTimeout(state.flashTimer);
    state.flashTimer = 0;
  }

  const finish = () => {
    state.flashTimer = 0;
    if (generation !== state.generation) return;
    state.flashing = false;
    // The same key can hold more than one outline at once. It looks like one
    // outline and only disappears when the last one is released.
    if (state.holds <= 0) state.shown = false;
    syncKeyOutline(letter);
  };

  const flashMs = Math.max(0, Number(CONFIG.keyOutlineFlashMs) || 0);
  state.flashing = true;
  syncKeyOutline(letter);
  if (flashMs <= 0) {
    finish();
    return;
  }
  state.flashTimer = window.setTimeout(finish, flashMs);
}

function clearAllKeyOutlineVisuals() {
  keyOutlineStateByLetter.forEach((state, letter) => {
    if (state.flashTimer) window.clearTimeout(state.flashTimer);
    state.flashTimer = 0;
    state.holds = 0;
    state.generation += 1;
    state.shown = false;
    state.flashing = false;
    syncKeyOutline(letter);
  });
}

function keyOutlineTokenReady(token) {
  const arrival = token.arrivalLine;
  const departure = token.departureLine;

  // The line that reached this key must be fully eaten.
  if (arrival && !arrival.finished) return false;

  // The line that leaves this key must have started being eaten. Inside a
  // word it is unknown until the next correct click.
  if (!token.departureResolved) return false;
  if (departure && !departure.started) return false;

  // No line touches this key: it goes when its word's eating is finished.
  if (!arrival && !departure) return !token.batch || token.batch.complete;
  return true;
}

function updateKeyOutlineReleases() {
  if (keyOutlineTokens.length === 0) return;

  const stillHeld = [];
  let creditedPoints = 0;
  let releasedAny = false;

  keyOutlineTokens.forEach((token) => {
    if (token.wordCompleted && keyOutlineTokenReady(token)) {
      creditedPoints += token.points;
      if (token.batch) {
        token.batch.outlineCredited += token.points;
        token.batch.pool += token.points;
      }
      releasedAny = true;
      flashAndReleaseKeyOutline(token.letter);
      return;
    }
    stillHeld.push(token);
  });

  if (!releasedAny) return;

  keyOutlineTokens = stillHeld;
  bankedScore += creditedPoints;
  computeWordBankTransferScoreOverride();
  updateScoreDisplay();
}

function finalizeCompletedWordKeyOutlines(tokens, batch) {
  tokens.forEach((token) => {
    token.wordCompleted = true;
    token.batch = batch || null;
    // The last key of the word does not wait for the next word's line. It
    // flashes away when the eating reaches it, like every other key.
    if (!token.departureResolved) {
      token.departureResolved = true;
      token.departureLine = null;
    }
  });
  updateKeyOutlineReleases();
}

function releaseAllKeyOutlines(creditCurrentWord = false) {
  let creditedPoints = 0;
  keyOutlineTokens.forEach((token) => {
    if (token.wordCompleted || creditCurrentWord) creditedPoints += token.points;
  });

  keyOutlineTokens = [];
  lastClickOutlineToken = null;
  clearAllKeyOutlineVisuals();

  if (creditedPoints > 0) bankedScore += creditedPoints;
  computeWordBankTransferScoreOverride();
  updateScoreDisplay();
}

function registerCorrectClickKeyOutline(letter, lineRef) {
  if (!CONFIG.straightLineEnabled || !CONFIG.wordBankingEnabled) {
    lastClickOutlineToken = null;
    return;
  }

  // This click settles whether the previous key got an outgoing line.
  const previousToken = lastClickOutlineToken;
  if (previousToken && !previousToken.departureResolved) {
    previousToken.departureResolved = true;
    previousToken.departureLine = lineRef || null;
  }

  const token = {
    id: nextKeyOutlineTokenId++,
    letter,
    points: Math.max(0, Number(CONFIG.keyOutlinePoints) || 0) * chainMultiplierValue(),
    arrivalLine: lineRef || null,
    departureLine: null,
    departureResolved: false,
    wordCompleted: false,
    batch: null
  };

  keyOutlineTokens.push(token);
  lastClickOutlineToken = token;
  holdKeyOutline(letter);
  updateKeyOutlineReleases();
}

