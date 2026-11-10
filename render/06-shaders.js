const WEBGL_KEY_VS = `#version 300 es
layout(location = 0) in vec3 aPos;
layout(location = 1) in float aKey;
uniform mat4 uViewProj;
uniform vec3 uKeyOffset[26];
uniform vec3 uKeyColor[26];
out vec3 vColor;
void main() {
  int k = int(aKey + 0.5);
  gl_Position = uViewProj * vec4(aPos + uKeyOffset[k], 1.0);
  vColor = uKeyColor[k];
}`;

const WEBGL_KEY_FS = `#version 300 es
precision highp float;
in vec3 vColor;
out vec4 outColor;
void main() {
  outColor = vec4(vColor, 1.0);
}`;

// Letters and the word: textured glyphs. aKey >= 0 marks a key letter (offset and color per key);
// aKey < 0 is a word glyph (its color is per vertex).
const WEBGL_TEXT_VS = `#version 300 es
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec2 aUv;
layout(location = 2) in vec3 aColor;
layout(location = 3) in float aKey;
uniform mat4 uViewProj;
uniform vec3 uKeyOffset[26];
uniform vec3 uKeyText[26];
out vec2 vUv;
out vec3 vColor;
void main() {
  vec3 p = aPos;
  vec3 c = aColor;
  if (aKey >= 0.0) {
    int k = int(aKey + 0.5);
    p += uKeyOffset[k];
    c = uKeyText[k];
  }
  gl_Position = uViewProj * vec4(p, 1.0);
  vUv = aUv;
  vColor = c;
}`;

const WEBGL_TEXT_FS = `#version 300 es
precision highp float;
in vec2 vUv;
in vec3 vColor;
uniform sampler2D uAtlas;
out vec4 outColor;
void main() {
  outColor = vec4(vColor, texture(uAtlas, vUv).a);
}`;

// Room lines: a flat color with alpha, no texture.
const WEBGL_ROOM_VS = `#version 300 es
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec4 aColor;
uniform mat4 uViewProj;
out vec4 vColor;
void main() {
  gl_Position = uViewProj * vec4(aPos, 1.0);
  vColor = aColor;
}`;

const WEBGL_ROOM_FS = `#version 300 es
precision highp float;
in vec4 vColor;
out vec4 outColor;
void main() {
  outColor = vColor;
}`;

// Score and bank rows (plan 034 step 8): glyph quads with a color and an alpha per vertex, and the
// green origin dot (a disc: the fragment is discarded outside the circle).
const WEBGL_SCORE_VS = `#version 300 es
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec2 aUv;
layout(location = 2) in vec3 aColor;
layout(location = 3) in float aAlpha;
uniform mat4 uViewProj;
out vec2 vUv;
out vec3 vColor;
out float vAlpha;
void main() {
  gl_Position = uViewProj * vec4(aPos, 1.0);
  vUv = aUv;
  vColor = aColor;
  vAlpha = aAlpha;
}`;

const WEBGL_SCORE_FS = `#version 300 es
precision highp float;
in vec2 vUv;
in vec3 vColor;
in float vAlpha;
uniform sampler2D uAtlas;
out vec4 outColor;
void main() {
  outColor = vec4(vColor, texture(uAtlas, vUv).a * vAlpha);
}`;

const WEBGL_DOT_VS = `#version 300 es
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec2 aUv;
uniform mat4 uViewProj;
out vec2 vUv;
void main() {
  gl_Position = uViewProj * vec4(aPos, 1.0);
  vUv = aUv;
}`;

const WEBGL_DOT_FS = `#version 300 es
precision highp float;
in vec2 vUv;
uniform vec3 uDotRgb;
out vec4 outColor;
void main() {
  if (dot(vUv, vUv) > 1.0) discard;
  outColor = vec4(uDotRgb, 1.0);
}`;

// Clicked-key outlines (plan 034 step 7): a flat ring per key, one alpha per key from a uniform array.
const WEBGL_OUTLINE_VS = `#version 300 es
layout(location = 0) in vec3 aPos;
layout(location = 1) in float aKey;
uniform mat4 uViewProj;
uniform float uOutlineAlpha[26];
out float vAlpha;
void main() {
  gl_Position = uViewProj * vec4(aPos, 1.0);
  vAlpha = uOutlineAlpha[int(aKey + 0.5)];
}`;

const WEBGL_OUTLINE_FS = `#version 300 es
precision highp float;
in float vAlpha;
uniform vec3 uOutlineRgb;
out vec4 outColor;
void main() {
  outColor = vec4(uOutlineRgb, vAlpha);
}`;

// The crosshair is a round dot 5 CSS px across, drawn as a quad and inverted by blending.
const WEBGL_CROSS_VS = `#version 300 es
layout(location = 0) in vec2 aDummy;
uniform vec2 uHalf;
out vec2 vUv;
const vec2 corners[6] = vec2[6](
  vec2(-1.0, -1.0), vec2(1.0, -1.0), vec2(1.0, 1.0),
  vec2(-1.0, -1.0), vec2(1.0, 1.0), vec2(-1.0, 1.0)
);
void main() {
  vec2 c = corners[gl_VertexID];
  vUv = c;
  gl_Position = vec4(c * uHalf, 0.0, 1.0);
}`;

const WEBGL_CROSS_FS = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 outColor;
void main() {
  if (dot(vUv, vUv) > 1.0) discard;
  outColor = vec4(1.0);
}`;

