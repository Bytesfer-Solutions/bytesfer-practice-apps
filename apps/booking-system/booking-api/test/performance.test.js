// Indexes and the catalogue cache (AC38, AC39)
import assert from "node:assert/strict";
import { test } from "node:test";
import request from "supertest";
import { openDb } from "../db.js";
import { loginAs, makeApp } from "../support/helpers.js";

const plan = (db, sql) => db.prepare(`EXPLAIN QUERY PLAN ${sql}`).all().map((row) => row.detail).join(" | ");

test("AC38: the hot queries use indexes, not full scans of bookings", () => {
  const db = openDb();
  const seats = plan(db, `SELECT (SELECT COUNT(*) FROM bookings k WHERE k.batch_id = b.id AND k.status IN ('booked', 'pending_payment'))
    FROM batches b WHERE b.course_id = 'nodejs' ORDER BY b.starts_on`);
  const mine = plan(db, "SELECT id FROM bookings WHERE learner_email = 'asha@example.com'");
  const holds = plan(db, "SELECT id FROM bookings WHERE status = 'pending_payment' AND created_at < '2026-12-01'");
  assert.match(seats, /SEARCH b USING (COVERING )?INDEX batches_by_course/);
  assert.match(seats, /SEARCH k USING COVERING INDEX bookings_by_batch_status/);
  assert.doesNotMatch(seats, /TEMP B-TREE/);
  assert.match(mine, /USING (COVERING )?INDEX bookings_by_learner/);
  assert.match(holds, /USING (COVERING )?INDEX pending_by_time/);
});

test("AC39: the catalogue is cached for 5 seconds and emptied when a booking changes seats", async () => {
  let t = new Date("2026-12-01T10:00:00Z").getTime();
  const ctx = makeApp({ now: () => new Date(t) });
  const asha = await loginAs(ctx, "asha@example.com");
  const list = () => request(ctx.app).get("/courses/sql-basics/batches");
  const first = await list();
  const second = await list();
  assert.deepEqual([first.headers["x-cache"], second.headers["x-cache"]], ["MISS", "HIT"]);
  await request(ctx.app).post("/bookings").set(asha).send({ batch_id: 4 }); // a free batch: booked at once
  const afterBooking = await list();
  assert.deepEqual([afterBooking.headers["x-cache"], afterBooking.body[0].seats_left], ["MISS", first.body[0].seats_left - 1]);
  t += 6_000;
  assert.equal((await list()).headers["x-cache"], "MISS");
});
