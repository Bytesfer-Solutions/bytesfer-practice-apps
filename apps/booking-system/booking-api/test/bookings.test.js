// POST /bookings and DELETE /bookings/:id (AC4 to AC8), as logged-in learners
import assert from "node:assert/strict";
import { test } from "node:test";
import request from "supertest";
import { loginAs, makeApp } from "../support/helpers.js";

test("AC4: booking a paid course holds one seat and starts a payment", async () => {
  const ctx = makeApp();
  const asha = await loginAs(ctx, "asha@example.com");
  const res = await request(ctx.app).post("/bookings").set(asha).send({ batch_id: 1 });
  assert.equal(res.status, 201);
  assert.deepEqual([res.body.status, res.body.learner_email], ["pending_payment", "asha@example.com"]);
  assert.deepEqual(res.body.payment, { id: "pay_fake_1", amount_paise: 149900, pay_url: "http://gateway.test/pay/pay_fake_1" });
  const batches = await request(ctx.app).get("/courses/nodejs/batches");
  assert.equal(batches.body[0].seats_left, 1);
});

test("AC5: a bad body is 400 invalid", async () => {
  const ctx = makeApp();
  const asha = await loginAs(ctx, "asha@example.com");
  const res = await request(ctx.app).post("/bookings").set(asha).send({ batch_id: "1" });
  assert.equal(res.status, 400);
  assert.deepEqual(res.body, { error: { code: "invalid", message: "batch_id: Invalid input: expected number, received string" } });
});

test("AC6: the last seat is sold once, then the batch is full", async () => {
  const ctx = makeApp();
  const [asha, ravi, meena] = [await loginAs(ctx, "asha@example.com"), await loginAs(ctx, "ravi@example.com"), await loginAs(ctx, "meena@example.com")];
  await request(ctx.app).post("/bookings").set(asha).send({ batch_id: 1 });
  const last = await request(ctx.app).post("/bookings").set(ravi).send({ batch_id: 1 });
  const late = await request(ctx.app).post("/bookings").set(meena).send({ batch_id: 1 });
  assert.deepEqual([last.status, late.status, late.body.error.code], [201, 409, "full"]);
});

test("AC7: the same learner cannot book the same batch twice", async () => {
  const ctx = makeApp();
  const asha = await loginAs(ctx, "asha@example.com");
  await request(ctx.app).post("/bookings").set(asha).send({ batch_id: 1 });
  const again = await request(ctx.app).post("/bookings").set(asha).send({ batch_id: 1 });
  assert.deepEqual([again.status, again.body.error.code], [409, "already_booked"]);
});

test("AC8: cancelling frees the seat, and cannot happen twice", async () => {
  const ctx = makeApp();
  const asha = await loginAs(ctx, "asha@example.com");
  const { body } = await request(ctx.app).post("/bookings").set(asha).send({ batch_id: 1 });
  assert.equal((await request(ctx.app).delete(`/bookings/${body.id}`).set(asha)).status, 200);
  assert.equal((await request(ctx.app).get("/courses/nodejs/batches")).body[0].seats_left, 2);
  const again = await request(ctx.app).delete(`/bookings/${body.id}`).set(asha);
  assert.deepEqual([again.status, again.body.error.code], [409, "already_cancelled"]);
});
