// ------------------------------------------------------------
// WebGL renderer (plan 034, step 5). Loaded before script.js. It is the only renderer.
// The game reaches it only through createWebglRenderer(), which returns null when WebGL2 is missing.
// Part A: flat key faces, the crosshair dot, and the accessibility elements.
// Part B: letters (a glyph atlas), the word, and the room (box and sphere).
// Lines, outlines, the score and bank rows come in later parts; those methods do nothing yet.
// The geometry builders below are plain functions, so tests can run them on their own.
// ------------------------------------------------------------

// Vertical nudge of the letters, in CSS px. Zero: the glyph box is centered on the key the way the
// CSS grid centers the letter. Change it only after comparing with the CSS letter.
const WEBGL_LETTER_NUDGE_Y_PX = 0;

// Glyphs in the atlas, in cell order (8 per row).
const WEBGL_GLYPHS = "abcdefghijklmnopqrstuvwxyz0123456789.,×= ";
const WEBGL_ATLAS_SIZE_PX = 64;   // glyphs are drawn at this size; the true CSS size is applied when they are placed
const WEBGL_ATLAS_PAD_PX = 4;
const WEBGL_ATLAS_COLUMNS = 8;
const WEBGL_CROSS_DIAMETER_CSS_PX = 5;
const WEBGL_RING_SEGMENTS = 256;

