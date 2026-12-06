// Five learners press "Book" at the same moment for the last 2 seats of batch 1.
import { setTimeout as wait } from "node:timers/promises";
import express from "express";
import request from "supertest";
import { createApp } from "./app.js";
import { openDb } from "./db.js";

const learners = ["asha", "ravi", "meena", "farhan", "divya"].map((n) => `${n}@example.com`);

// A NAIVE route: check the seats, wait for something (here a pretend payment hold), then insert.
function naiveApp(db) {
  const app = express();
  app.use(express.json());
  app.post("/bookings", async (req, res) => {
    const { batch_id, learner_email } = req.body;
    const { left } = db.prepare(
      "SELECT b.seats - COUNT(k.id) AS left FROM batches b LEFT JOIN bookings k ON k.batch_id = b.id AND k.status = 'booked' WHERE b.id = ?",
    ).get(batch_id);
    if (left <= 0) return res.status(409).json({ error: { code: "full" } });
    await wait(20); // any await here lets the other requests run
    db.prepare("INSERT INTO bookings (batch_id, learner_email, status, created_at) VALUES (?, ?, 'booked', ?)")
      .run(batch_id, learner_email, new Date().toISOString());
    res.status(201).json({ ok: true });
  });
  return app;
}

async function rush(name, app, db) {
  const results = await Promise.all(
    learners.map((email) => request(app).post("/bookings").send({ batch_id: 1, learner_email: email })),
  );
  const booked = db.prepare("SELECT COUNT(*) AS n FROM bookings WHERE batch_id = 1 AND status = 'booked'").get().n;
  console.log(`${name}: statuses ${results.map((r) => r.status).join(" ")} | booked ${booked} of 2 seats`);
}

const naiveDb = openDb();
await rush("naive", naiveApp(naiveDb), naiveDb);
const realDb = openDb();
await rush("transaction", createApp(realDb), realDb);
