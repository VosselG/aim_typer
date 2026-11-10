// Plan 052 check: the src/ files, concatenated in the original order of script.js, reproduce the old script.js.
// This checks the phase-1 baseline of plan 052 only. It will stop matching once anyone edits a file in src/ on purpose.
// Usage: node tools/measure/split_check.js <expected-sha256>
// It fails if a src/ file is missing from index.html, listed twice, unlisted, or if index.html does not load the
// src/ files in ascending number order (01 to 26).
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const root = path.join(__dirname, "..", "..");
const expected = (process.argv[2] || "").toLowerCase();
if (!/^[0-9a-f]{64}$/.test(expected)) {
  console.error("usage: node tools/measure/split_check.js <expected-sha256>");
  process.exit(2);
}

// Original order of the text in script.js (the concatenation proof). Written here, not read from index.html.
const ORIGINAL_ORDER = ["01", "02", "06", "07", "08", "03", "04", "09", "05", "10", "11", "12", "13", "14",
  "15", "16", "17", "18", "19", "20", "21", "22", "23", "24", "25", "26"];

const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
const listed = [];
const tag = /<script\s+src="(src\/[^"]+)"\s*><\/script>/g;
let m;
while ((m = tag.exec(html)) !== null) listed.push(m[1]);

const problems = [];
const seen = new Set();
for (const file of listed) {
  if (seen.has(file)) problems.push(`listed twice: ${file}`);
  seen.add(file);
}
const onDisk = fs.readdirSync(path.join(root, "src")).filter((f) => f.endsWith(".js")).map((f) => `src/${f}`);
for (const file of onDisk) {
  if (!seen.has(file)) problems.push(`in src/ but not listed in index.html: ${file}`);
}
for (const file of listed) {
  if (!fs.existsSync(path.join(root, file))) problems.push(`listed but missing: ${file}`);
}
const numberOf = (file) => file.slice(4, 6);
const sortedByNumber = listed.slice().sort((a, b) => numberOf(a).localeCompare(numberOf(b)));
if (listed.join("|") !== sortedByNumber.join("|")) problems.push("index.html does not load src/ files in ascending number order");
if (listed.length !== ORIGINAL_ORDER.length) problems.push(`expected ${ORIGINAL_ORDER.length} src/ files, found ${listed.length}`);

const byNumber = new Map(listed.map((file) => [numberOf(file), file]));
const parts = [];
for (const n of ORIGINAL_ORDER) {
  const file = byNumber.get(n);
  if (!file || !fs.existsSync(path.join(root, file))) { problems.push(`missing file number ${n}`); continue; }
  parts.push(fs.readFileSync(path.join(root, file)));
}
const all = Buffer.concat(parts);
let lines = 0;
for (const byte of all) if (byte === 0x0a) lines += 1;
if (all.length > 0 && all[all.length - 1] !== 0x0a) lines += 1;
const sha = crypto.createHash("sha256").update(all).digest("hex");

console.log(`src files listed in index.html: ${listed.length}`);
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
console.log("OK: src/ concatenation in original order matches the phase-1 baseline");
