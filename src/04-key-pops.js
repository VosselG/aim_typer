// CSS "ease-out" is cubic-bezier(0, 0, 0.58, 1); "ease" is cubic-bezier(0.25, 0.1, 0.25, 1).
function cubicBezierEase(x1, y1, x2, y2, t) {
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  let u = t;
  for (let i = 0; i < 8; i += 1) {
    const inverse = 1 - u;
    const x = 3 * inverse * inverse * u * x1 + 3 * inverse * u * u * x2 + u * u * u - t;
    const dx = 3 * inverse * inverse * x1 + 6 * inverse * u * (x2 - x1) + 3 * u * u * (1 - x2);
    if (Math.abs(x) < 1e-6 || Math.abs(dx) < 1e-6) break;
    u = clamp(u - x / dx, 0, 1);
  }
  const inverse = 1 - u;
  return 3 * inverse * inverse * u * y1 + 3 * inverse * u * u * y2 + u * u * u;
}

const easeOut = (t) => cubicBezierEase(0, 0, 0.58, 1, t);

const keyPopStates = new Map();

function keyPopDistanceAt(letter, now) {
  const state = keyPopStates.get(letter);
  if (!state) return 0;
  if (state.duration <= 0 || now >= state.startTime + state.duration) return state.end;
  const t = Math.max(0, now - state.startTime) / state.duration;
  return state.start + (state.end - state.start) * easeOut(t);
}

// Follows the CSS transition rules, including the shortened duration when a
// running transition is sent back to where it started.
function setKeyPopTarget(letter, target, now) {
  const state = keyPopStates.get(letter);
  const baseDuration = Math.max(0, Number(CONFIG.keyPopDuration) || 0) * 1000;
  if (!state) {
    keyPopStates.set(letter, {
      start: 0, end: target, startTime: now,
      duration: target === 0 ? 0 : baseDuration,
      reversingStart: 0, reversingFactor: 1
    });
    return;
  }
  if (state.end === target) return;

  const current = keyPopDistanceAt(letter, now);
  const running = state.duration > 0 && now < state.startTime + state.duration;
  if (running && target === state.reversingStart) {
    const t = Math.max(0, now - state.startTime) / state.duration;
    const factor = clamp(
      Math.abs(easeOut(t) * state.reversingFactor + (1 - state.reversingFactor)),
      0,
      1
    );
    keyPopStates.set(letter, {
      start: current, end: target, startTime: now,
      duration: baseDuration * factor,
      reversingStart: state.end, reversingFactor: factor
    });
    return;
  }

  keyPopStates.set(letter, {
    start: current, end: target, startTime: now, duration: baseDuration,
    reversingStart: current, reversingFactor: 1
  });
}

// Writes the pop offsets of keys that are moving, and stops itself when none are.
// A key is written once more after its pop ends, so it lands exactly on its target.
// The active proxy uses the same distance as its base key.
function renderKeyPops() {
  const now = performance.now();
  let animating = false;
  keyPopStates.forEach((state, letter) => {
    const moving = state.duration > 0 && now < state.startTime + state.duration;
    if (!moving && state.settled) return;

    const distance = keyPopDistanceAt(letter, now);
    renderer.setKeyPop(letter, distance);

    if (moving) {
      animating = true;
    } else {
      state.settled = true;
    }
  });

  if (animating) requestFrame();
}

function keyPopsMoving(now = performance.now()) {
  let moving = false;
  keyPopStates.forEach((state) => {
    if (state.duration > 0 && now < state.startTime + state.duration) moving = true;
  });
  return moving;
}

// The display state of a key that is not hovered: the target, the key after it, or inactive.
function baseKeyStateOf(letter) {
  const word = currentWord();
  if (letter === (word[typed.length] || null)) return "target";
  if (letter === (word[typed.length + 1] || null)) return "following";
  return "inactive";
}

function updateKeyDimming() {
  const word = currentWord();
  const nextLetter = word[typed.length] || null;
  const followingLetter = word[typed.length + 1] || null;
  const fullPop = Math.max(0, Number(CONFIG.keyPopDepth) || 0);
  const previewPop = fullPop * clamp(CONFIG.followingPopRatio, 0, 1);
  const now = performance.now();

  KEY_LETTERS.forEach((letter) => {
    const isNext = letter === nextLetter;
    const isFollowing = !isNext && letter === followingLetter;
    renderer.setKeyState(letter, isNext ? "target" : (isFollowing ? "following" : "inactive"));
    setKeyPopTarget(letter, isNext ? fullPop : (isFollowing ? previewPop : 0), now);
  });
  renderKeyPops();

  hoveredTargetLetter = null;
  scheduleTargetHoverUpdate(true);
}

