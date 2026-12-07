// Paying for a booking (AC17 to AC19): the amount, a gateway that is down, and free courses
import assert from "node:assert/strict";
import { test } from "node:test";
import request from "supertest";
import { fakeGateway, loginAs, makeApp } from "../support/helpers.js";

test("AC17: the amount comes from the course price on the server, never from the request", async () => {
  const ctx = makeApp();
  const asha = await loginAs(ctx, "asha@example.com");
  await request(ctx.app).post("/bookings").set(asha).send({ batch_id: 3, amount: 1, amount_paise: 1 });
  assert.deepEqual(ctx.gateway.created, [{ amountPaise: 199900, reference: "booking-1", notifyUrl: "http://api.test/webhooks/payments" }]);
});

test("AC18: when the gateway is down, the learner gets 502 and no seat is held", async () => {
  const ctx = makeApp({ gateway: fakeGateway({ down: true }) });
  const asha = await loginAs(ctx, "asha@example.com");
  const res = await request(ctx.app).post("/bookings").set(asha).send({ batch_id: 1 });
  assert.deepEqual([res.status, res.body.error.code], [502, "payment_unavailable"]);
  const batches = await request(ctx.app).get("/courses/nodejs/batches");
  assert.equal(batches.body[0].seats_left, 2);
  assert.equal(ctx.db.prepare("SELECT status FROM bookings WHERE id = 1").get().status, "payment_failed");
});

test("AC19: a free course is booked at once, without the gateway", async () => {
  const ctx = makeApp();
  const asha = await loginAs(ctx, "asha@example.com");
  const res = await request(ctx.app).post("/bookings").set(asha).send({ batch_id: 4 });
  assert.deepEqual([res.status, res.body.status, res.body.payment], [201, "booked", undefined]);
  assert.equal(ctx.gateway.created.length, 0);
});
