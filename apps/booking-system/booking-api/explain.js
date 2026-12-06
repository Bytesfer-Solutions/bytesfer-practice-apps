// Prints the query plan and the time of each query the hot routes run: node explain.js big.db
import Database from "better-sqlite3";

const db = new Database(process.argv[2], { readonly: true });
const QUERIES = {
  "release expired holds": ["SELECT COUNT(*) FROM bookings WHERE status = 'pending_payment' AND created_at < ?", ["2026-11-26T10:00:00.000Z"]],
  "batches of a course": [`SELECT b.id, b.seats - (SELECT COUNT(*) FROM bookings k WHERE k.batch_id = b.id AND k.status IN ('booked', 'pending_payment')) AS seats_left
     FROM batches b WHERE b.course_id = ? ORDER BY b.starts_on`, ["practice-7"]],
  "my bookings": [`SELECT k.id FROM bookings k JOIN batches b ON b.id = k.batch_id
     WHERE k.learner_email = ? AND k.status IN ('booked', 'pending_payment') ORDER BY b.starts_on`, ["learner00042@example.com"]],
};
for (const [name, [sql, params]] of Object.entries(QUERIES)) {
  console.log(`-- ${name}`);
  for (const row of db.prepare(`EXPLAIN QUERY PLAN ${sql}`).all(...params)) console.log(`   ${row.detail}`);
  const stmt = db.prepare(sql);
  stmt.all(...params); // warm up
  const start = process.hrtime.bigint();
  for (let i = 0; i < 20; i++) stmt.all(...params);
  console.log(`   ${(Number(process.hrtime.bigint() - start) / 1e6 / 20).toFixed(2)} ms per run`);
}
