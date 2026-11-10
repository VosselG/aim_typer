// Plan 053 check: the render/ files, concatenated in number order, reproduce the old render-webgl.js.
// This checks the phase-2 baseline of plan 053 only. It will stop matching once anyone edits a file in render/ on purpose.
// Usage: node tools/measure/split_check_render.js <expected-sha256>
// It fails if a render/ file is missing from index.html, listed twice, unlisted, or if index.html does not load
// the render/ files in ascending number order (01 to 08).
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const root = path.join(__dirname, "..", "..");
const expected = (process.argv[2] || "").toLowerCase();
if (!/^[0-9a-f]{64}$/.test(expected)) {
  console.error("usage: node tools/measure/split_check_render.js <expected-sha256>");
  process.exit(2);
}

const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
const listed = [];
const tag = /<script\s+src="(render\/[^"]+)"\s*><\/script>/g;
let m;
while ((m = tag.exec(html)) !== null) listed.push(m[1]);

const problems = [];
const seen = new Set();
for (const file of listed) {
  if (seen.has(file)) problems.push(`listed twice: ${file}`);
  seen.add(file);
}
const onDisk = fs.readdirSync(path.join(root, "render")).filter((f) => f.endsWith(".js")).map((f) => `render/${f}`);
for (const file of onDisk) {
  if (!seen.has(file)) problems.push(`in render/ but not listed in index.html: ${file}`);
}
for (const file of listed) {
  if (!fs.existsSync(path.join(root, file))) problems.push(`listed but missing: ${file}`);
}
const numberOf = (file) => file.slice(7, 9);
const sortedByNumber = listed.slice().sort((a, b) => numberOf(a).localeCompare(numberOf(b)));
if (listed.join("|") !== sortedByNumber.join("|")) problems.push("index.html does not load render/ files in ascending number order");
if (listed.length !== 8) problems.push(`expected 8 render/ files, found ${listed.length}`);

const parts = [];
for (const file of sortedByNumber) {
  if (!fs.existsSync(path.join(root, file))) continue;
  parts.push(fs.readFileSync(path.join(root, file)));
}
const all = Buffer.concat(parts);
let lines = 0;
for (const byte of all) if (byte === 0x0a) lines += 1;
if (all.length > 0 && all[all.length - 1] !== 0x0a) lines += 1;
const sha = crypto.createHash("sha256").update(all).digest("hex");

console.log(`render files listed in index.html: ${listed.length}`);
console.log(`bytes: ${all.length}`);
console.log(`lines: ${lines}`);
console.log(`sha256: ${sha}`);
console.log(`expected: ${expected}`);
if (problems.length) {
  for (const p of problems) console.error(`FAIL: ${p}`);
  process.exit(1);
}
if (sha !== expected) {
  console.error("FAIL: sha256 differs from the expected value");
  process.exit(1);
}
console.log("OK: render/ concatenation in number order matches the phase-2 baseline");
