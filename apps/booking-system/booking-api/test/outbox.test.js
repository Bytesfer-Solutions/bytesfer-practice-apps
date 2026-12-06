// The outbox for the notifications worker (AC48)
import assert from "node:assert/strict";
import { test } from "node:test";
import request from "supertest";
import { loginAs, makeApp, signed, TEST_INTERNAL_TOKEN } from "../support/helpers.js";

const internal = { Authorization: `Bearer ${TEST_INTERNAL_TOKEN}` };

test("AC48: a free booking, a paid booking confirmed by webhook and a cancel each leave one message", async () => {
  const ctx = makeApp();
  const asha = await loginAs(ctx, "asha@example.com");
  await request(ctx.app).post("/bookings").set(asha).send({ batch_id: 4 }); // free: booked at once
  await request(ctx.app).post("/bookings").set(asha).send({ batch_id: 2 }); // paid: pending until the webhook
  const { body, signature } = signed({ id: "evt_1", type: "payment.succeeded", data: { payment_id: "pay_fake_1", reference: "booking-2", amount: 149900 } });
  await request(ctx.app).post("/webhooks/payments").set("Content-Type", "application/json").set("Gateway-Signature", signature).send(body);
  await request(ctx.app).delete("/bookings/1").set(asha);
  const res = await request(ctx.app).get("/internal/outbox").set(internal);
  assert.deepEqual(res.body.map((m) => `${m.kind} ${m.payload.booking_id} ${m.payload.email}`),
    ["booking_confirmed 1 asha@example.com", "booking_confirmed 2 asha@example.com", "booking_cancelled 1 asha@example.com"]);
});

test("AC48: a message marked sent is not handed out again, and marking twice changes nothing", async () => {
  const ctx = makeApp();
  const asha = await loginAs(ctx, "asha@example.com");
  await request(ctx.app).post("/bookings").set(asha).send({ batch_id: 4 });
  const first = await request(ctx.app).post("/internal/outbox/1/sent").set(internal);
  const again = await request(ctx.app).post("/internal/outbox/1/sent").set(internal);
  assert.deepEqual([first.body.marked, again.body.marked], [true, false]);
  assert.deepEqual((await request(ctx.app).get("/internal/outbox").set(internal)).body, []);
});

test("AC48: without the internal token the outbox looks like it does not exist", async () => {
  const ctx = makeApp();
  const asha = await loginAs(ctx, "asha@example.com");
  assert.equal((await request(ctx.app).get("/internal/outbox")).status, 404);
  assert.equal((await request(ctx.app).get("/internal/outbox").set(asha)).status, 404);
});
