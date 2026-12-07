// AC26: the learner's screen reads the payment result from the server (the lesson's Challenge)
import assert from "node:assert/strict";
import { test } from "node:test";
import request from "supertest";
import { loginAs, makeApp, signed } from "../support/helpers.js";

test("AC26: the owner sees pending, then booked once the webhook arrived", async () => {
  const ctx = makeApp();
  const asha = await loginAs(ctx, "asha@example.com");
  await request(ctx.app).post("/bookings").set(asha).send({ batch_id: 1 });
  const before = await request(ctx.app).get("/bookings/1").set(asha);
  assert.deepEqual(before.body, { id: 1, batch_id: 1, status: "pending_payment", payment_status: "created", amount_paise: 149900 });
  const { body, signature } = signed({ id: "evt_1", type: "payment.succeeded", data: { payment_id: "pay_fake_1", reference: "booking-1", amount: 149900 } });
  await request(ctx.app).post("/webhooks/payments").set("Content-Type", "application/json").set("Gateway-Signature", signature).send(body);
  const after = await request(ctx.app).get("/bookings/1").set(asha);
  assert.deepEqual([after.body.status, after.body.payment_status], ["booked", "succeeded"]);
});

test("AC26: another learner cannot read someone's booking status", async () => {
  const ctx = makeApp();
  const asha = await loginAs(ctx, "asha@example.com");
  const ravi = await loginAs(ctx, "ravi@example.com");
  await request(ctx.app).post("/bookings").set(asha).send({ batch_id: 1 });
  const res = await request(ctx.app).get("/bookings/1").set(ravi);
  assert.deepEqual([res.status, res.body.error.code], [404, "not_found"]);
});

test("AC26: a free booking has no payment", async () => {
  const ctx = makeApp();
  const asha = await loginAs(ctx, "asha@example.com");
  await request(ctx.app).post("/bookings").set(asha).send({ batch_id: 4 });
  const res = await request(ctx.app).get("/bookings/1").set(asha);
  assert.deepEqual(res.body, { id: 1, batch_id: 4, status: "booked", payment_status: null, amount_paise: null });
});
