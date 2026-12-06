// Opens the SQLite database; creates and fills the tables on first use.
import { readFileSync } from "node:fs";
import Database from "better-sqlite3";
import { migrate } from "./migrations.js";

// Practice data: made-up batches; prices may differ from the live catalogue.
const COURSES = [
  ["nodejs", "Node.js: From Basics to Production", 1499],
  ["react-pro", "React for Professionals", 1999],
  ["sql-basics", "SQL for Beginners", 0],
];

const BATCHES = [
  [1, "nodejs", "2026-12-07", "Bengaluru", 2],
  [2, "nodejs", "2026-12-14", "Online", 30],
  [3, "react-pro", "2027-01-11", "Bengaluru", 20],
  [4, "sql-basics", "2026-12-01", "Online", 50],
];

export function openDb(path = ":memory:") {
  const db = new Database(path);
  db.pragma("foreign_keys = ON");
  const ready = db.prepare("SELECT name FROM sqlite_master WHERE name = 'courses'").get();
  if (!ready) {
    db.exec(readFileSync(new URL("./schema.sql", import.meta.url), "utf8"));
    const addCourse = db.prepare("INSERT INTO courses VALUES (?, ?, ?)");
    const addBatch = db.prepare("INSERT INTO batches VALUES (?, ?, ?, ?, ?)");
    COURSES.forEach((row) => addCourse.run(...row));
    BATCHES.forEach((row) => addBatch.run(...row));
  }
  // Added in Project 3: works for new databases and for a booking.db made before it.
  db.exec(`CREATE TABLE IF NOT EXISTS users (
    id            INTEGER PRIMARY KEY,
    email         TEXT NOT NULL UNIQUE,
    name          TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    role          TEXT NOT NULL CHECK (role IN ('learner', 'admin')),
    created_at    TEXT NOT NULL
  )`);
  migrate(db); // Mid course: payments
  return db;
}
