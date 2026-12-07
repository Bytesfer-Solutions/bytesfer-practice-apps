// AC20: a seat waits 15 minutes for its payment, then is released (the lesson's Challenge)
import assert from "node:assert/strict";
import { test } from "node:test";
import request from "supertest";
import { loginAs, makeApp } from "../support/helpers.js";

function clock(start) {
  let t = new Date(start).getTime();
  return { now: () => new Date(t), advance: (minutes) => (t += minutes * 60_000) };
}

test("AC20: a held seat is still held after 14 minutes", async () => {
  const time = clock("2026-12-01T10:00:00Z");
  const ctx = makeApp({ now: time.now });
  const asha = await loginAs(ctx, "asha@example.com");
  await request(ctx.app).post("/bookings").set(asha).send({ batch_id: 1 });
  time.advance(14);
  assert.equal((await request(ctx.app).get("/batches/1")).body.seats_left, 1);
});

test("AC20: after 16 minutes the seat is free again and the booking is payment_failed", async () => {
  const time = clock("2026-12-01T10:00:00Z");
  const ctx = makeApp({ now: time.now });
  const asha = await loginAs(ctx, "asha@example.com");
  await request(ctx.app).post("/bookings").set(asha).send({ batch_id: 1 });
  time.advance(16);
  assert.equal((await request(ctx.app).get("/batches/1")).body.seats_left, 2);
  assert.equal(ctx.db.prepare("SELECT status FROM bookings WHERE id = 1").get().status, "payment_failed");
});

test("AC20: after an expired hold, the same learner can start again", async () => {
  const time = clock("2026-12-01T10:00:00Z");
  const ctx = makeApp({ now: time.now });
  const asha = await loginAs(ctx, "asha@example.com");
  await request(ctx.app).post("/bookings").set(asha).send({ batch_id: 1 });
  time.advance(16);
  const again = await request(ctx.app).post("/bookings").set(asha).send({ batch_id: 1 });
  assert.deepEqual([again.status, again.body.status], [201, "pending_payment"]);
});
