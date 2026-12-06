// Ask questions of a JSON log: node logq.js <file> [field=value ...] [--count field] [--fields a,b,c]
//   node logq.js production.log msg=ALERT
//   node logq.js production.log msg=request status=502 --count route
import { readFileSync } from "node:fs";

const [file, ...args] = process.argv.slice(2);
const filters = [];
let countBy;
let fields;
for (let i = 0; i < args.length; i++) {
  if (args[i] === "--count") countBy = args[++i];
  else if (args[i] === "--fields") fields = args[++i].split(",");
  else filters.push(args[i].split("="));
}

const lines = readFileSync(file, "utf8").split("\n").filter((l) => l.startsWith("{")).map((l) => JSON.parse(l));
const matches = lines.filter((l) => filters.every(([k, v]) => String(l[k]) === v));

if (countBy) {
  const counts = {};
  for (const l of matches) counts[l[countBy]] = (counts[l[countBy]] ?? 0) + 1;
  for (const [value, n] of Object.entries(counts).sort((a, b) => b[1] - a[1])) console.log(`${String(n).padStart(5)}  ${value}`);
} else {
  for (const l of matches) console.log(fields ? fields.filter((f) => f in l).map((f) => `${f}=${l[f]}`).join(" ") : JSON.stringify(l));
}
console.log(`(${matches.length} of ${lines.length} lines)`);
