// The facts of an incident from a JSON log, for the incident report: node incident-summary.js production.log
import { readFileSync } from "node:fs";

const lines = readFileSync(process.argv[2], "utf8").split("\n").filter((l) => l.startsWith("{")).map((l) => JSON.parse(l));
const releases = lines.filter((l) => l.msg === "booking API started");
const startOf = (time) => releases.filter((r) => r.time <= time).at(-1); // the start that was running at that time
const releaseAt = (time) => startOf(time)?.version ?? "unknown";
const failures = lines.filter((l) => l.msg === "request" && l.status >= 500);
const count = (items, key) => Object.entries(Object.groupBy(items, key)).map(([k, v]) => `${k} x${v.length}`).join(", ");

console.log(`releases: ${releases.map((r) => `${r.version} at ${r.time}`).join("; ")}`);
console.log(`alerts: ${lines.filter((l) => l.msg === "ALERT").map((a) => `${a.alert} ${a.state} at ${a.time} (${a.value})`).join("; ") || "none"}`);
if (failures.length) {
  console.log(`server errors: ${failures.length}, first ${failures[0].time} (release ${releaseAt(failures[0].time)}), last ${failures.at(-1).time}`);
  console.log(`by route and status: ${count(failures, (l) => `${l.method} ${l.route} ${l.status}`)}`);
  console.log(`learners affected: ${new Set(failures.map((l) => l.user_id)).size}`);
}
const reasons = lines.filter((l) => l.level >= 40 && l.err);
console.log(`errors behind them: ${count(reasons, (l) => `${l.msg}: ${l.err}`) || "none"}`);
// The period just before the failures began, by time (a version can run twice, for example after a rollback).
const failingStart = failures.length ? startOf(failures[0].time) : releases.at(-1);
const previousStart = releases[releases.indexOf(failingStart) - 1];
const before = lines.filter((l) => l.msg === "request" && l.route === "/bookings" && startOf(l.time) === previousStart);
console.log(`bookings in the release before (${previousStart?.version ?? "none"}): ${count(before, (l) => l.status) || "none"}`);
