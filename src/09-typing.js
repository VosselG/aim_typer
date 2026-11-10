function renderWord() {
  const word = currentWord();
  const safeTyped = typed.slice(0, word.length);
  const remaining = word.slice(safeTyped.length);

  renderer.setWord(safeTyped, remaining);

  updateKeyDimming();
}

function nextWord() {
  let nextIndex;

  do {
    nextIndex = Math.floor(Math.random() * words.length);
  } while (words.length > 1 && nextIndex === currentIndex);

  currentIndex = nextIndex;
  typed = "";
  renderWord();

  if (pendingNextWordDepartureKeyLetter) {
    const departureKeyLetter = pendingNextWordDepartureKeyLetter;
    pendingNextWordDepartureKeyLetter = null;
    beginStraightLineOpportunity(departureKeyLetter);
  }
}

function pressLetter(letter) {
  const word = currentWord();

  if (typed.length >= word.length) return { correct: false, completed: false };
  if (letter !== word[typed.length]) return { correct: false, completed: false };

  typed += letter;
  const completed = typed === word;
  renderWord();

  if (completed) {
    gameSetTimeout(nextWord, CONFIG.nextWordDelayMs);
  }

  return { correct: true, completed };
}

const keyFlashTimers = new Map();

function flashKey(letter) {
  if (!letter) return;

  // A click on a key that is not the required letter flashes gray (wrongKeyColor)
  // instead of the hit color. Wrong clicks flash gray, correct clicks flash blue.
  const wrong = letter !== (currentWord()[typed.length] || null);

  // Flash both the normal key and the top active-key proxy. This matters for
  // repeated letters: the same key can remain the white target after a hit,
  // so the proxy would otherwise cover the hit flash underneath it.
  renderer.setKeyFlash(letter, true, wrong);

  const previousTimer = keyFlashTimers.get(letter);
  if (previousTimer) gameClearTimeout(previousTimer);

  const timer = gameSetTimeout(() => {
    renderer.setKeyFlash(letter, false);
    keyFlashTimers.delete(letter);
  }, Math.max(0, Number(CONFIG.keyFlashMs) || 0));

  keyFlashTimers.set(letter, timer);
}

