// ------------------------------------------------------------
// Glyph atlas metrics. Measured at WEBGL_ATLAS_SIZE_PX, with the same font stack as the CSS.
// ------------------------------------------------------------
function webglGlyphMetrics(family, weight) {
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  ctx.font = `${weight} ${WEBGL_ATLAS_SIZE_PX}px ${cssFontFamily(family)}`;
  ctx.textBaseline = "alphabetic";
  const adv = new Float64Array(WEBGL_GLYPHS.length);
  let ascent = 0;
  let descent = 0;
  for (let i = 0; i < WEBGL_GLYPHS.length; i += 1) {
    const m = ctx.measureText(WEBGL_GLYPHS[i]);
    adv[i] = m.width;
    ascent = Math.max(ascent, m.fontBoundingBoxAscent ?? m.actualBoundingBoxAscent ?? 0);
    descent = Math.max(descent, m.fontBoundingBoxDescent ?? m.actualBoundingBoxDescent ?? 0);
  }
  return { family, weight, adv, ascent, descent };
}

function webglGlyphIndex(char) {
  const i = WEBGL_GLYPHS.indexOf(char);
  return i >= 0 ? i : WEBGL_GLYPHS.length - 1; // unknown characters draw as a space
}

// The glyph's box in CSS px at `sizePx`, centered on (0, 0) in its own plane.
function webglGlyphBox(metrics, char, sizePx) {
  const s = sizePx / WEBGL_ATLAS_SIZE_PX;
  const i = webglGlyphIndex(char);
  return {
    halfWidth: metrics.adv[i] * s / 2,
    halfHeight: (metrics.ascent + metrics.descent) * s / 2
  };
}

// ------------------------------------------------------------
// Letters. A letter lies on its key face, 0.5 px out along the face normal (so it never shares
// a plane with the face). It is centered on the face, the way the CSS grid centers the letter.
// hitModel is the key's geometry from computeKeyLayout / keyGeometryByLetter.
// Returns the four corners in world space, top-left, top-right, bottom-right, bottom-left.
// ------------------------------------------------------------
function webglLetterCorners(hitModel, char, sizePx, metrics) {
  const m = hitModel;
  const box = webglGlyphBox(metrics, char, sizePx);
  const nudge = WEBGL_LETTER_NUDGE_Y_PX;
  const c = [m.cx + m.nx * 0.5, m.cy + m.ny * 0.5 + nudge * m.vy, m.cz + m.nz * 0.5 + nudge * m.vz];
  const hu = [m.ux * box.halfWidth, m.uy * box.halfWidth, m.uz * box.halfWidth];
  const hv = [m.vx * box.halfHeight, m.vy * box.halfHeight, m.vz * box.halfHeight];
  const corner = (sx, sy) => [c[0] + sx * hu[0] + sy * hv[0], c[1] + sx * hu[1] + sy * hv[1], c[2] + sx * hu[2] + sy * hv[2]];
  return [corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1)];
}

// The CSS line box of the word is line-height 1, so the glyph box is centered on the word's box.
// Returns one entry per character, in screen order, with the centre (x, y) and the half sizes.
// The trailing letter spacing (0.08 em) is part of the line, so the line is centered including it.
const WEBGL_WORD_LETTER_SPACING_EM = 0.08;
function webglWordGlyphs(typed, remaining, wordHeightPx, worldHeight, metrics) {
  const word = `${typed}${remaining}`;
  const s = wordHeightPx / WEBGL_ATLAS_SIZE_PX;
  const spacing = WEBGL_WORD_LETTER_SPACING_EM * wordHeightPx;
  let total = 0;
  for (const ch of word) total += metrics.adv[webglGlyphIndex(ch)] * s + spacing;
  const centreY = -worldHeight / 2 + wordHeightPx / 2;
  let x = -total / 2;
  const glyphs = [];
  let index = 0;
  for (const ch of word) {
    const advance = metrics.adv[webglGlyphIndex(ch)] * s;
    glyphs.push({
      char: ch,
      typed: index < typed.length,
      centreX: x + advance / 2,
      centreY,
      halfWidth: advance / 2,
      halfHeight: (metrics.ascent + metrics.descent) * s / 2
    });
    x += advance + spacing;
    index += 1;
  }
  return { glyphs, totalWidth: total };
}

