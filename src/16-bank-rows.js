// Rows are created once per batch (a discrete event), then only their text changes.
// The renderer owns the elements (handle.*); the text cache below stays with the game.
function createBankRowsForBatch() {
  const handle = renderer.createRowPair();
  if (!handle) return null;
  return { handle, baseText: "", multText: "", worthText: "" };
}

function removeBankRowPair(owner) {
  if (!owner || !owner.rows) return;
  renderer.removeRowPair(owner.rows.handle);
  owner.rows = null;
}

function formatBankRowNumber(value) {
  const decimals = boundedInteger(CONFIG.bankRowsDecimals, 1, 0, 4);
  return groupThousands(Math.max(0, Number(value) || 0).toFixed(decimals));
}

function formatBankRowMultiplier(value) {
  return groupThousands(String(Math.round((Number(value) || 1) * 100) / 100));
}

function setBankRowText(rows, key, text) {
  if (rows[`${key}Text`] === text) return;
  rows[`${key}Text`] = text;
  renderer.setRowPart(rows.handle, key, text);
}

function setBankRowPart(rows, key, text) {
  const previous = rows[`${key}Text`];
  if (previous === text) return null;
  rows[`${key}Text`] = text;
  renderer.setRowPart(rows.handle, key, text);
  return previous;
}

// The worth of a line pulses when eating reaches the end of that line.
function pulseBankRowWorth(batch) {
  if (!batch || !batch.rows) return;
  renderer.pulseRowPart(batch.rows.handle, "worth");
}

// After each worth pulse, this pool waits bankDrainPauseDuration seconds before it drains again.
function startBankDrainPause(batch) {
  const pauseMs = Math.max(0, Number(CONFIG.bankDrainPauseDuration) || 0) * 1000;
  batch.drainHoldUntil = performance.now() + pauseMs;
}

// Runs every frame: only sets text, and only when it changed.
function updateBankRows() {
  wordBankTransfers.forEach((batch) => {
    if (!batch.rows) return;
    const current = batch.entries.find((entry) => entry && !entry.complete);
    // With no line left to eat, the last equation stays on screen until the drain ends.
    if (current) {
      // The base counts up with the fraction of this line that has been eaten, from 0 to its full points.
      const currentIndex = batch.entries.indexOf(current);
      const progress = sequentialWordBankEntryProgress(batch, currentIndex);
      setBankRowPart(batch.rows, "base", formatBankRowNumber(current.basePoints * progress));
      setBankRowPart(batch.rows, "baseFull", formatBankRowNumber(current.basePoints));
      // The multiplier pulses only when its value changes (not on first appearance).
      const replacedMultiplier = setBankRowPart(batch.rows, "mult", formatBankRowMultiplier(current.multiplier));
      if (replacedMultiplier) renderer.pulseRowPart(batch.rows.handle, "mult");
    } else {
      // The last line is eaten: its full base stays on screen until the drain ends.
      const last = batch.entries[batch.entries.length - 1];
      if (last) {
        setBankRowPart(batch.rows, "base", formatBankRowNumber(last.basePoints));
        setBankRowPart(batch.rows, "baseFull", formatBankRowNumber(last.basePoints));
      }
    }
    // Worth is the pool: it counts down while it drains.
    setBankRowPart(batch.rows, "worth", formatBankRowNumber(batch.pool));
  });

  scoreDrains.forEach((drain) => {
    if (!drain.rows) return;
    setBankRowPart(drain.rows, "worth", formatBankRowNumber(drain.batch.pool));
  });
}

