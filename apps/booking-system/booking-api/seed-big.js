// Fills a database file with made-up practice data at a realistic size: node seed-big.js big.db
import bcrypt from "bcryptjs";
import { openDb } from "./db.js";

const path = process.argv[2];
if (!path) throw new Error("usage: node seed-big.js <file.db>");
const db = openDb(path);
const PLACES = ["Bengaluru", "Hyderabad", "Pune", "Chennai", "Online"];

db.transaction(() => {
  const course = db.prepare("INSERT INTO courses VALUES (?, ?, ?)");
  const batch = db.prepare("INSERT INTO batches (course_id, starts_on, place, seats) VALUES (?, ?, ?, ?)");
  for (let c = 1; c <= 50; c++) {
    course.run(`practice-${c}`, `Practice course ${c}`, 999 + c * 10);
    for (let b = 0; b < 40; b++) {
      const day = new Date(Date.UTC(2027, 0, 1 + b * 7)).toISOString().slice(0, 10);
      batch.run(`practice-${c}`, day, PLACES[(c + b) % PLACES.length], 500);
    }
  }
  const batchIds = db.prepare("SELECT id FROM batches").pluck().all();
  const booking = db.prepare("INSERT INTO bookings (batch_id, learner_email, status, created_at) VALUES (?, ?, ?, ?)");
  const STATUSES = ["booked", "booked", "booked", "cancelled", "payment_failed"];
  for (let i = 0; i < 300_000; i++) {
    // learner i books batch (i * 7919) mod the batch count: spread out, no learner twice in one batch
    const batchId = batchIds[(i * 7919) % batchIds.length];
    booking.run(batchId, `learner${String(i % 30_000).padStart(5, "0")}@example.com`, STATUSES[i % 5], "2026-11-01T10:00:00.000Z");
  }
  db.prepare("INSERT INTO users (email, name, password_hash, role, created_at) VALUES (?, ?, ?, 'learner', ?)")
    .run("learner00042@example.com", "Asha Rao", bcrypt.hashSync("practice-pass-123", 10), "2026-11-01T10:00:00.000Z");
})();

const count = (sql) => db.prepare(sql).pluck().get();
console.log(`courses ${count("SELECT COUNT(*) FROM courses")}, batches ${count("SELECT COUNT(*) FROM batches")}, bookings ${count("SELECT COUNT(*) FROM bookings")}`);
