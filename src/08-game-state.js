let straightLineArcGroups = [];
let activeArcGroup = null;
let committedWordArcs = [];
// Frozen aim lines are painted once on this single plane instead of being kept
// as many 3D pieces. The camera only rotates around its pivot, so a line projected
// through the pivot onto any surface looks identical from every view.
let wordBankTransfers = [];
let scoreDrains = [];
let wordBankTransferGeneration = 0;
let nextWordBankTransferId = 1;
let scoreDisplayOverride = null;
let appliedWordBankingEnabled = Boolean(CONFIG.wordBankingEnabled);
let appliedPerfectWordStacking = Boolean(CONFIG.perfectWordStackingEnabled);
// Perfect word stacking. A finished word whose own letters were all joined by
// straight lines is held (not eaten) until the next word's first click shows
// whether the connector line to it is straight too.
let heldWordAwaitingConnector = false;
// True once any letter after the first in the current word had no straight line.
let currentWordHasMissedLink = false;
// Chain multiplier (display only). Confirmed words currently held in the stack.
let chainWordCount = 0;

// Key letters in keyboard order (the same order as the key elements in index.html).
const KEY_LETTERS = "qwertyuiopasdfghjklzxcvbnm".split("");

// Cached base geometry for each key. Pop motion is derived from the same
// rotations that make the curved key face the player, so the key extrudes
// along its own outward normal instead of one shared world-Z direction.
const keyGeometryByLetter = new Map();

// Straight-line banking evaluates rendered camera movement (post-lerp).
const LINE_STATE = Object.freeze({
  IDLE: "idle",
  WAITING: "waiting",
  ARMED: "armed",
  DEPARTURE: "departure",
  TRACKING: "tracking",
  LANDED: "landed",
  BROKEN: "broken"
});

let bankedScore = 0;
let pendingWordPoints = 0;
let lineState = LINE_STATE.IDLE;
let lineAttemptId = 0;
let lineReferenceDirX = 0;
let lineReferenceDirY = 0;
let lineLastValidDirX = 0;
let lineLastValidDirY = 0;
let lineHasBeenAboveSettleSpeed = false;
let currentLineDistance = 0;
let currentLinePoints = 0;
let landedLinePoints = 0;
let lineOriginYaw = 0;
let lineOriginPitch = 0;
let lineStartYaw = null;
let lineStartPitch = null;
let lineEndYaw = null;
let lineEndPitch = null;
let landedIncomingDirX = 0;
let landedIncomingDirY = 0;
let landedAtTime = 0;
let previousRenderedYaw = cameraYaw;
let previousRenderedPitch = cameraPitch;
let previousRenderedSampleTime = performance.now();
let renderedAimSpeed = 0;
let renderedAimIdleTimer = 0;
let settleCandidateTimer = 0;
let landedExitTimer = 0;
let lineArmSkipSamplesRemaining = 0;
let lineArmRawDirX = 0;
let lineArmRawDirY = 0;
let lineRawGateActive = false;
let lineRawSamples = [];
let lineRawWindowStartIndex = 0;
let lineRawSampleCount = 0;
let lineRawTotalDistance = 0;
let lineRawWindowDistance = 0;
let lineRawMaxWindowDistance = 0;
let lineRawBurstRatio = 0;
let lineRawBurstViewDegrees = 0;
let lineRawQualified = false;
let lineRawFinalEvaluated = false;
let lineRawFinalPassed = false;
let lineRawWasVisible = false;
let lineCounterProjection = 0;
let lineCounterPeak = 0;
const FLICK_DEBUG_MAX_STROKES = 5;
let flickDebugReadoutEl = null;
let flickDebugEntries = [];
let lineDepartureKeyLetter = null;
let hoveredTargetLetter = null;
let hoverPending = false; // a hover recalculation is due this frame
let hoverForcePending = false;
let pendingNextWordDepartureKeyLetter = null;
let lineArrivalLocked = false;
let keyOutlineTokens = [];
let nextKeyOutlineTokenId = 1;
let lastClickOutlineToken = null;
let lastCommittedLineRef = null;
let lineTickLastLength = 0;
let lineTickLastTime = 0;
let lineTickSpeed = -1; // smoothed drawn-line speed in deg/s; -1 = not measured yet.
let lineTickPhase = 0; // 0..1 position between ticks.
const keyOutlineStateByLetter = new Map();

