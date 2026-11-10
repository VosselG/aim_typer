function cssFontFamily(name) {
  const cleaned = String(name || "").trim().replace(/["\\]/g, "");
  if (!cleaned) return 'Consolas, "Courier New", monospace';
  return `"${cleaned}", Consolas, "Courier New", monospace`;
}

// Thousands commas on the integer part of a number string ("1234567.5" -> "1,234,567.5").
function groupThousands(text) {
  const parts = String(text).split(".");
  parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return parts.join(".");
}

function formatScore(value) {
  const decimals = boundedInteger(CONFIG.scoreRounding, 0, 0, 4);
  return groupThousands(Math.max(0, Number(value) || 0).toFixed(decimals));
}

function chainMultiplierValue() {
  if (!CONFIG.chainMultiplierEnabled) return 1;
  const step = Number(CONFIG.chainMultiplierStep);
  const safeStep = Number.isFinite(step) && step >= 0 ? step : 0.2;
  return 1 + safeStep * chainWordCount;
}

function setChainWordCount(count) {
  chainWordCount = Math.max(0, Math.floor(count));
}

function updateScoreDisplay() {
  const displayValue = scoreDisplayOverride ?? bankedScore;
  renderer.setScoreText(formatScore(displayValue));
  updateBankRows();
  renderer.setScoreVisible(Boolean(CONFIG.scoreEnabled));
  renderer.showDebugOriginDot(Boolean(CONFIG.scoreBankBeatOriginVisualizerEnabled));
}

