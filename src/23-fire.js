// Nearest key under the crosshair, with each key at its current pop.
function hitKeyAtOrientation(yawDegrees, pitchDegrees, now) {
  const perspective = Number(CONFIG.perspective) || 600;
  const yaw = degreesToRadians(yawDegrees);
  const pitch = degreesToRadians(pitchDegrees);
  const cosPitch = Math.cos(pitch);
  const dx = cosPitch * Math.sin(yaw);
  const dy = Math.sin(pitch);
  const dz = -cosPitch * Math.cos(yaw);
  let bestLetter = null;
  let bestT = Infinity;

  keyGeometryByLetter.forEach((geometry, letter) => {
    const m = geometry.hitModel;
    const pop = keyPopDistanceAt(letter, now);
    const cx = m.cx + m.nx * pop;
    const cy = m.cy + m.ny * pop;
    const cz = m.cz + m.nz * pop;
    const denominator = m.nx * dx + m.ny * dy + m.nz * dz;
    if (denominator >= -1e-9) return; // Back of the key: CSS uses backface-visibility: hidden.
    const t = (m.nx * cx + m.ny * cy + m.nz * (cz - perspective)) / denominator;
    if (!(t > 0) || t >= bestT) return;
    const hitX = t * dx - cx;
    const hitY = t * dy - cy;
    const hitZ = perspective + t * dz - cz;
    const across = hitX * m.ux + hitY * m.uy + hitZ * m.uz;
    const down = hitX * m.vx + hitY * m.vy + hitZ * m.vz;
    if (Math.abs(across) > m.halfWidth || Math.abs(down) > m.halfHeight) return;
    bestT = t;
    bestLetter = letter;
  });

  return bestLetter;
}

function aimedLetter(now = gameNow()) {
  return hitKeyAtOrientation(cameraYaw, cameraPitch, now);
}

function perfectWordStackingActive() {
  return Boolean(
    CONFIG.perfectWordStackingEnabled &&
    CONFIG.straightLineEnabled &&
    CONFIG.wordBankingEnabled
  );
}

// A same-key transition where the crosshair never left the departure key is
// connected without an aim line. Leaving and returning still follows the normal
// line rules because the state has moved past WAITING/ARMED/DEPARTURE.
function isSameKeyStay(letter) {
  return Boolean(
    CONFIG.straightLineEnabled &&
    letter &&
    lineDepartureKeyLetter === letter &&
    (lineState === LINE_STATE.WAITING ||
      lineState === LINE_STATE.ARMED ||
      lineState === LINE_STATE.DEPARTURE)
  );
}

function fireAtCrosshair() {
  const aimed = aimedLetter();
  if (!aimed) return;

  const requiredLetter = currentWord()[typed.length] || null;
  const isCorrectTarget = aimed === requiredLetter;

  // Every clicked key flashes the configured hit color. Scoring/word progress
  // still only respond to the required target.
  flashKey(aimed);

  if (!isCorrectTarget) return;
  playCorrectClickSound();

  const clickedLetter = aimed;
  const stackingActive = perfectWordStackingActive();
  const isFirstLetterOfWord = typed.length === 0;
  const stayedOnSameKey = isSameKeyStay(clickedLetter);
  if (stayedOnSameKey) recordFlickDebugStroke("STAY");
  lastCommittedLineRef = null;
  consumeStraightLineForCorrectClick();
  const committedLineRef = lastCommittedLineRef;
  lastCommittedLineRef = null;
  const result = pressLetter(clickedLetter);

  if (!result.correct) return;

  if (stackingActive) {
    if (isFirstLetterOfWord) {
      // This click settles the connector line from the previous word.
      currentWordHasMissedLink = false;
      if (heldWordAwaitingConnector) {
        heldWordAwaitingConnector = false;
        // No straight connector and no same-key stay: the held word was not
        // perfect after all, so the whole held stack is eaten now as one
        // connected set. This click starts fresh, so its outline is added after
        // the stack is handed off.
        if (!committedLineRef && !stayedOnSameKey) {
          beginCompletedWordBankTransfer();
        } else {
          setChainWordCount(chainWordCount + 1);
        }
      }
    } else if (!committedLineRef && !stayedOnSameKey) {
      currentWordHasMissedLink = true;
    }
  }

  // Every correct click leaves an outline on that key.
  registerCorrectClickKeyOutline(clickedLetter, committedLineRef);

  if (result.completed) {
    if (stackingActive && !currentWordHasMissedLink) {
      // Every letter in this word was joined by a straight line or a same-key
      // stay. Keep it, and everything stacked before it, on screen until the
      // connector is known.
      heldWordAwaitingConnector = true;
    } else if (CONFIG.wordBankingEnabled) {
      // Eats this word together with any stack held before it.
      beginCompletedWordBankTransfer();
      heldWordAwaitingConnector = false;
    }
    // The next word may only create an aim-line opportunity if the crosshair
    // is still occupying this exact clicked key when that word appears.
    pendingNextWordDepartureKeyLetter = clickedLetter;
  } else {
    beginStraightLineOpportunity(clickedLetter);
  }
}

