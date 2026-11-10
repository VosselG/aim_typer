// ------------------------------------------------------------
// aim_typer parameters
// Change these values to tune the 3D aimer.
// ------------------------------------------------------------
const CONFIG = {
  webglAntialias: true,            // WebGL context antialiasing (applies at page load).
  webglPowerPreference: "default", // WebGL power preference: "default", "low-power" or "high-performance" (applies at page load).
  loadingFadeSeconds: 0.5,         // seconds. The loading screen fades out over this long when the game is ready. 0 = at once.
  loadingTimeoutSeconds: 5,        // seconds. The loading screen fades out after this long even if the game is not ready. 0 = no timeout.
  loadingWarmupSeconds: 1,         // seconds. The loading screen draws the whole scene for this long before it fades out, so the first seconds of play are not slow. 0 = no warm-up time (one GPU sync only).
  perspective: 600,          // px. Camera distance / field of view. Lower = stronger perspective.
  mouseSensitivity: 0.10,   // degrees per mouse movement unit.
  mouseInputScale: 0.125,   // how much the browser scales mouse movement (Windows pointer speed 3 of 11 = 0.125, default speed = 1). Only used to convert sensitivities from other games on the pause screen.
  maxYaw: 64,                // max camera look left/right in degrees.
  maxPitch: 32,              // max camera look up/down in degrees.
  aimLerpEnabled: true,      // true/false. Smoothly ease the camera toward mouse input.
  aimLerpStrength: 0.075,    // 0-1. Fraction of remaining aim distance closed per 60 Hz frame.

  horizontalWarp: 25,        // degrees. Outer keys rotate inward toward the viewer.
  verticalWarp: 5,           // degrees. Top/bottom rows rotate inward toward the viewer.
  horizontalDepth: 64,       // px. Outer keys move TOWARD the viewer.
  verticalDepth: 10,         // px. Top/bottom rows move TOWARD the viewer.
  curvePower: 1.7,           // curvature shape. Higher = flatter center, stronger edges.

  keyPopDepth: 28,           // px. How far the current target pops along its own local normal.
  followingPopRatio: 0.5,    // 0-1. Preview pop distance relative to the current target.
  keyPopDuration: 0.25,      // seconds. Ease-out duration for popping out and returning.

  // Key state colors. All gameplay stages are explicit hex values.
  inactiveKeyColor: "#0d0d0d", // darker inactive base.
  futureKeyColor: "#404040",   // ~25% brightness for ONLY the immediately following letter.
  targetKeyColor: "#999999",   // ~60% brightness for the immediate next target.
  hoverKeyColor: "#ffffff",    // 100% brightness when the crosshair is on the target.
  hitKeyColor: "#0066ff",      // successful/pressed hit flash.
  wrongKeyColor: "#4d4d4d",     // click on a wrong key: slight gray flash instead of the hit color.

  inactiveKeyTextColor: "#666666",
  futureKeyTextColor: "#ffffff",
  targetKeyTextColor: "#ffffff",
  hoverKeyTextColor: "#000000",
  hitKeyTextColor: "#ffffff",
  wrongKeyTextColor: "#ffffff",

  // Straight-line movement / banking.
  straightLineEnabled: true,
  wordBankingEnabled: true, // true = successful stroke points bank when the current word completes.
  perfectWordStackingEnabled: true, // true = perfectly connected words stay on screen and stack until a line breaks. Needs straightLineEnabled and wordBankingEnabled.
  wordBankConsumeRate: 50, // aim-line angular degrees consumed per second.
  consumptionHeadOpacity: 1.0, // 0-1. Brightness of the leading point on the edge of a consuming aim line.
  consumptionHeadLength: 1.5,  // degrees. Angular length of the bright leading point.
  keyOutlinePoints: 1,         // points each clicked key outline adds when the eating reaches it.
  keyOutlineFlashOpacity: 1.0, // 0-1. Outline brightness for the brief flash just before it disappears.
  keyOutlineFlashMs: 100,      // ms. How long the outline flash lasts before the outline disappears.
  straightLineColor: "#ffffff",
  straightLineBrokenColor: "#555555",
  straightLineThickness: 2,       // px.
  straightLineOpacity: 0.5,       // 0-1. Normal aim line brightness (kept below 1 so the consumption head stands out).
  straightLineBreakAngle: 15,     // degrees from the initial rendered movement direction.
  straightLineFlickRequired: true, // true = enforce the raw physical flick gate. false = no flick gate.
  straightLineFlickBurstWindowMs: 150, // ms. Fastest raw movement window used for the burst shape.
  straightLineFlickBurstRatio: 0.75,   // 0-1. Fraction of total raw distance required inside the fastest window.
  straightLineFlickMinBurstDegrees: 1, // view degrees. Minimum movement inside the fastest window; 0 disables it.
  straightLineCounterFlickDegrees: 1, // view degrees. How far the raw mouse may fall back from its furthest point along the stroke before the line breaks; 0 disables it.
  flickDebugEnabled: false,            // true = show the last five flick strokes; false = no debug work or history.
  straightLineMinStep: 0.01,      // minimum rendered angular movement (degrees) to count.
  straightLineSettleSpeed: 6,     // deg/s. Falling to/below this can resolve the single movement burst.
  straightLineSettleConfirmMs: 35, // ms. Confirms low-speed target landings and final rendered full stops.
  straightLineResumeBreakSpeed: 8,// deg/s. Re-accelerating to/above this after settling breaks the line.
  straightLineMinSettleDistance: 0.25, // degrees. Prevents near-zero movement from settling/banking.
  straightLineArmSkipSamples: 1,  // meaningful rendered samples ignored after fresh raw input arms a new attempt.
  straightLinePointsPerDegree: 1,
  straightLineFadeDuration: 0.15, // seconds.
  straightLineWorldDistance: 500, // world px. Radius of the invisible aim shell used only for line rendering.
  straightLineArcMaxSegments: 32, // maximum reusable 3D pieces used to draw the spherical aim line.
  straightLineArcDegreesPerSegment: 3, // target angular span per visual segment.
  straightLineLandedExitGraceMs: 35, // ms. Tiny target-edge flicker grace after a valid landing.

  // Aim-line tick sound (procedural Web Audio).
  soundEnabled: true,            // true/false. Master toggle for all procedural sound.
  soundVolume: 0.02,             // 0-1. Peak loudness of one tick.
  soundClickVolume: 0.8,        // 0-1. Peak loudness of the correct-click thud. Lower = lighter. It repeats a lot, so keep it soft.
  soundClickPitchHz: 750,       // Hz. Low-pass cutoff of the correct-click thud. Lower = deeper and duller, higher = brighter (above about 2000 it starts to click again).
  soundClickPitchVariation: 0,  // 0-1. Random +/- spread of the correct-click cutoff on every click (0.1 = up to 10% higher or lower). 0 = every click identical.
  soundClickDecayMs: 24,        // ms. How long the correct-click thud lasts (at most 50). Shorter = lighter and snappier.
  soundTickSpacingDegrees: 2,        // degrees of drawn line per tick at steady speed, so tick rate = line speed / this. Smaller = more ticks.
  soundTickPitchHz: 8000,        // Hz. Center frequency of the click (bandpass).
  soundTickPitchVariation: 0.05, // 0-1. Random +/- spread so ticks do not sound identical.
  soundTickDecayMs: 75,          // ms. How quickly one tick fades out.
  soundTickMinGapMs: 20,             // ms. Shortest gap between ticks (20 = at most 50 per second) so fast flicks stay distinct clicks.
  soundTickMinSpeedDegPerSec: 1,    // deg/s. Below this line speed ticking stops, which removes the long slow tail.
  soundTickSpeedSmoothingMs: 20,     // ms. How much the measured line speed is smoothed. Larger = steadier rhythm, slower to follow speed changes.

  // Orchestra hit on each worth pulse (audio file in assets/audio).
  orchHitStartSemitones: -12,    // semitones. Pitch of the first hit in a chain, relative to the file's own pitch.
  orchHitStepSemitones: 2,       // semitones. Added per worth pulse within one chain.
  orchHitMaxSemitones: 24,       // semitones. Rise stops at this height above the start pitch.
  orchHitVolume: 0.05,           // 0-1. Peak loudness of one hit.
  orchHitMinGapSeconds: 0.25,   // seconds. Minimum time between two audible hits. A worth pulse that comes sooner after the last audible hit plays no sound. 0 = no gate.

  // Banked-point counter below the keyboard.
  scoreEnabled: true,
  scoreColor: "#ffffff",
  scoreFontSize: 32,
  scoreFontFamily: "JetBrains Mono",
  scoreOffsetX: 0,
  scoreOffsetY: 50,
  scoreOffsetZ: 0,
  scoreRounding: 0,
  scoreBrightness: 0.75,        // 0-1. Resting score brightness.
  scoreBankFlashBrightness: 1,  // peak brightness of the overall total's pulse, when a stack finishes banking into it.
  scoreBankBeatDepth: 10,       // px. Positive Z movement toward the player on the overall total's pulse, when a stack finishes banking into it.
  scoreBankBeatScale: 1.2,      // multiplier. Peak scale of the overall total's pulse, when a stack finishes banking into it.
  scoreBankBeatOriginX: 0,      // px. Positive moves the score scale origin right from visual center.
  scoreBankBeatOriginY: 0,      // px. Positive moves the score scale origin down from visual center.
  scoreBankBeatOriginVisualizerEnabled: false, // true = show a green dot at the exact scale origin for tuning.
  scoreBankBeatInDuration: 0.08,// seconds. Overall total's pulse: depth, brightness, and scale use ease-out toward the peak (same as bankRowPulseInDuration).
  scoreBankBeatOutDuration: 0.3, // seconds. Overall total's pulse: depth, brightness, and scale use ease back to rest (same as bankRowPulseOutDuration).
  scoreBankFlashColor: "#fdcf09", // hex. Overall total's color at the peak of its pulse (scoreBankFlashBrightness scales it).
  scoreBankFlashFadeDuration: 0.5, // seconds. Overall total's pulse color fades from its peak back to rest over this, starting at the peak.

  chainMultiplierEnabled: true,   // true = multiply incoming points by the chain multiplier and show it in the bank rows.
  chainMultiplierStep: 0.2,       // multiplier added per confirmed word in the chain (x1, x1.2, x1.4, ...).
  bankRowsFontSize: 18,      // px. Text size of the equation and stack rows under the keyboard.
  bankRowsOpacity: 0.85,     // 0-1.
  bankRowsGap: 4,            // px between stacked row pairs.
  bankRowsOffsetY: 10,        // px. Moves the newest equation row down (positive) or up (negative).
  bankRowsSlideDuration: 1, // seconds. How long the overall number and the rows slide when the number of rows changes; 0 = no slide (they jump).
  bankRowsSlideEasing: "easeOutExpo", // "easeOutExpo", "easeOutCubic", "easeInOutCubic" or "linear". The curve of that slide.
  bankRowsPieceGap: 6,       // px. Space between each pair of neighboring pieces of the equation (base | × | mult | = | worth).
  bankRowsBaseSlotChars: 6,  // width of the base slot, in digit-widths (the advance of the 0 glyph at the row size).
  bankRowsMultSlotChars: 4,  // width of the multiplier slot, in digit-widths.
  bankRowsWorthSlotChars: 6, // width reserved for the worth when centering the equation, in digit-widths. The worth is left-aligned and grows to the right past it.
  bankRowsDecimals: 0,       // decimals shown in the equation and stack rows.
  bankDrainRate: 40,         // points per second each worth pool drains into the overall total. 0 = instant.
  bankDrainPauseDuration: 0.5, // seconds. The pause after each worth pulse before its pool drains again. 0 = no pause.
  bankRowPulseScale: 1.35,       // multiplier. Peak scale of the multiplier and worth pulses in the equation row.
  bankRowPulseInDuration: 0.08,  // seconds. Ease-out up to the row pulse's peak.
  bankRowPulseOutDuration: 0.3,  // seconds. Ease back to rest after the row pulse's peak.
  bankRowPulseFlashColor: "#ffffff", // hex. Worth's color at the peak of its pulse. Multiplier pulses do not glow.
  bankRowPulseFlashFadeDuration: 0.5, // seconds. Worth pulse color fades from its peak back to rest over this, starting at the peak.
  bankRowPulseStyleFontFamily: "Bowlby One", // font. The worth uses this font during its pulse window. Empty = the game font.
  bankRowPulseStyleDuration: 0.5, // seconds. The worth's font and tilt hold for this long after each worth pulse. 0 = no font swap, no tilt.
  bankRowPulseStyleTiltDegrees: 15, // degrees. Largest random tilt of the worth on either side during its pulse window. 0 = no tilt.
  bankRowPulseStyleTiltMinDegrees: 6, // degrees. Smallest tilt of the worth on either side during its pulse window. Above the maximum, the maximum is used.
  bankRowPulseStyleTiltFlipChance: 0.7, // 0 to 1. Chance that a worth pulse tilts the opposite way from the previous one. 0 = same way, 1 = always alternate.

  // Global project font. Google Fonts is loaded in index.html; monospace is the fallback.
  fontFamily: "JetBrains Mono",

  environmentEnabled: true,
  environmentShape: "box",       // "box" or "sphere".
  environmentCenterX: 0,          // px. Enclosure center in world space.
  environmentCenterY: 0,          // px. Enclosure center in world space.
  environmentCenterZ: 0,          // px. Enclosure center in world space.
  environmentOpacity: 0.1,       // 0-1. Surface-grid / normal ring visibility.
  environmentMajorOpacity: 0.4,  // 0-1. Major sphere rings.
  environmentLineThickness: 2,    // px.

  environmentBoxWidth: 2400,      // px. Full enclosing box width.
  environmentBoxHeight: 1600,     // px. Full enclosing box height.
  environmentBoxDepth: 2400,      // px. Full enclosing box depth.
  environmentBoxGridSize: 160,    // px. Preferred square-cell size; snaps to a shared divisor.

  environmentSphereRadius: 1400,  // px. Full shell radius around the play space.
  environmentSphereLongitudes: 12,
  environmentSphereLatitudes: 7,

  keyFlashMs: 90,            // ms. Hit-flash duration.
  nextWordDelayMs: 180       // delay before the next word.
};

