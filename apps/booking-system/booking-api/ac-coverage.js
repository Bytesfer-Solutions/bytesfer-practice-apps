// Which acceptance criteria in SPEC.md have at least one test named after them?
import { readFileSync, readdirSync } from "node:fs";

const spec = readFileSync("SPEC.md", "utf8");
const criteria = [...spec.matchAll(/^(AC\d+): (.*)$/gm)].map(([, id, text]) => ({ id, text }));

const tests = {};
for (const file of readdirSync("test").filter((f) => f.endsWith(".test.js"))) {
  const source = readFileSync(`test/${file}`, "utf8");
  for (const [, id] of source.matchAll(/test\(\s*["'`](AC\d+)\b/g)) {
    tests[id] = (tests[id] ?? 0) + 1;
  }
}

let missing = 0;
for (const { id, text } of criteria) {
  const count = tests[id] ?? 0;
  if (count === 0) missing += 1;
  console.log(`${count ? "ok     " : "MISSING"} ${id} (${count} tests)  ${text.slice(0, 60)}`);
}
console.log(missing ? `${missing} of ${criteria.length} criteria have no test` : `All ${criteria.length} criteria have tests`);
process.exitCode = missing ? 1 : 0;
