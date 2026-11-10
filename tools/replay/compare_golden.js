// Plan 053 step 10: compares a replay result with a golden file, key by key.
// Usage: node tools/replay/compare_golden.js <result.json> <golden.json>
// Prints "same <key>" or "DIFF <key>" for every top-level key in the union of both files.
// For a DIFF on an array key it also prints the first differing index and both entries.
// The key "ua" (user agent) is skipped. Exit 0 if nothing but ua differs, 1 otherwise, 2 on bad input.
// It does not start or contact any browser.
const fs = require("fs");

const SKIP_KEYS = new Set(["ua"]);

function load(file) {
  let value;
  try {
    value = JSON.parse(fs.readFileSync(file, "utf8"));
  } catch (err) {
    console.error(`cannot read ${file}: ${err.message}`);
    process.exit(2);
  }
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    console.error(`${file} does not hold a JSON object`);
    process.exit(2);
  }
  return value;
}

const args = process.argv.slice(2);
if (args.length !== 2) {
  console.error("usage: node tools/replay/compare_golden.js <result.json> <golden.json>");
  process.exit(2);
}
const result = load(args[0]);
const golden = load(args[1]);

const keys = [...new Set([...Object.keys(result), ...Object.keys(golden)])];
let differs = 0;

for (const key of keys) {
  if (SKIP_KEYS.has(key)) {
    console.log(`skip ${key}`);
    continue;
  }
  const a = result[key];
  const b = golden[key];
  const sameValue = JSON.stringify(a) === JSON.stringify(b);
  if (sameValue) {
    console.log(`same ${key}`);
    continue;
  }
  differs += 1;
  console.log(`DIFF ${key}`);
  if (Array.isArray(a) && Array.isArray(b)) {
    const n = Math.max(a.length, b.length);
    let index = -1;
    for (let i = 0; i < n; i += 1) {
      if (JSON.stringify(a[i]) !== JSON.stringify(b[i])) {
        index = i;
        break;
      }
    }
    console.log(`  first differing index: ${index} (result length ${a.length}, golden length ${b.length})`);
    console.log(`  result: ${JSON.stringify(a[index])}`);
    console.log(`  golden: ${JSON.stringify(b[index])}`);
  } else {
    console.log(`  result: ${JSON.stringify(a)}`);
    console.log(`  golden: ${JSON.stringify(b)}`);
  }
}

console.log(differs === 0 ? "RESULT: all keys same except ua" : `RESULT: ${differs} key(s) differ`);
process.exit(differs === 0 ? 0 : 1);
