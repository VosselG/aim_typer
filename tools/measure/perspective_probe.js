// Step 9a probe (tools/measure/perspective_probe.js): what the CSS perspective is at each step, for CSS.
// Changes CONFIG.perspective to 800, calls applyConfig(), and reads the computed perspective and the
// camera-z origin of the layers that carry the 3D keyboard. Restores 600 afterwards. Posts { done: true }.
(async () => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  await sleep(1500);
  const scene = document.getElementById("scene");
  const world = document.getElementById("world");
  const read = () => ({
    rootPerspectiveVar: getComputedStyle(document.documentElement).getPropertyValue("--perspective"),
    cameraZVar: getComputedStyle(document.documentElement).getPropertyValue("--camera-z"),
    scenePerspective: getComputedStyle(scene).perspective,
    scenePerspectiveOrigin: getComputedStyle(scene).perspectiveOrigin,
    worldTransformOrigin: getComputedStyle(world).transformOrigin,
    worldWidth: world.getBoundingClientRect().width,
    keyPWidth: keyByLetter.get("p").getBoundingClientRect().width,
    keyHWidth: keyByLetter.get("h").getBoundingClientRect().width
  });
  const out = { done: true, page: "perspective-probe", kind: renderer.kind, before: read() };
  CONFIG.perspective = 800;
  applyConfig();
  await sleep(100);
  out.after800 = read();
  CONFIG.perspective = 600;
  applyConfig();
  await sleep(100);
  out.restored600 = read();
  await fetch("/__result", { method: "POST", body: JSON.stringify(out) });
})();
