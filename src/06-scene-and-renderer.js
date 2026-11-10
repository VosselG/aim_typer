let currentIndex = Math.floor(Math.random() * words.length);
let typed = "";
let cameraYaw = 0;
let cameraPitch = 0;
let targetCameraYaw = 0;
let targetCameraPitch = 0;
let aimLerpActive = false; // the smoothing loop wants frames
let lastAimLerpTime = 0;

const scene = document.getElementById("scene");
// All drawing goes through the WebGL renderer (render-webgl.js). Without WebGL2 a plain message is shown instead.
const pageQuery = new URLSearchParams(window.location.search);
// WebGL context settings, read the same way at page load (for the GPU cost test only).
if (pageQuery.has("webglAntialias")) CONFIG.webglAntialias = pageQuery.get("webglAntialias") !== "false";
if (pageQuery.has("webglPowerPreference")) CONFIG.webglPowerPreference = pageQuery.get("webglPowerPreference");
const renderer = createWebglRenderer() || createUnavailableRenderer();
