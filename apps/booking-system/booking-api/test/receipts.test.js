// AC32: receipts for paid bookings (the lesson's Challenge)
import assert from "node:assert/strict";
import { test } from "node:test";
import request from "supertest";
import { loginAs, makeApp, signed } from "../support/helpers.js";

async function setup() {
  const ctx = makeApp();
  const asha = await loginAs(ctx, "asha@example.com");
  const ravi = await loginAs(ctx, "ravi@example.com");
  await request(ctx.app).post("/bookings").set(asha).send({ batch_id: 1 }); // booking 1, paid below
  await request(ctx.app).post("/bookings").set(asha).send({ batch_id: 3 }); // booking 2, still pending
  await request(ctx.app).post("/bookings").set(asha).send({ batch_id: 4 }); // booking 3, free
  const { body, signature } = signed({ id: "evt_1", type: "payment.succeeded", data: { payment_id: "pay_fake_1", reference: "booking-1", amount: 149900 } });
  await request(ctx.app).post("/webhooks/payments").set("Content-Type", "application/json").set("Gateway-Signature", signature).send(body);
  return { ctx, asha, ravi };
}

test("AC32: a paid booking has a receipt with the amount in rupees", async () => {
  const { ctx, asha } = await setup();
  const res = await request(ctx.app).get("/bookings/1/receipt").set(asha);
  assert.equal(res.status, 200);
  assert.deepEqual(res.body, {
    receipt_no: "BS-R-000001", booking_id: 1, course: "Node.js: From Basics to Production",
    batch: "2026-12-07, Bengaluru", amount: "₹1,499.00", amount_paise: 149900, payment_id: "pay_fake_1", status: "paid",
  });
});

test("AC32: no receipt before the payment is finished, and none for a free booking", async () => {
  const { ctx, asha } = await setup();
  const pending = await request(ctx.app).get("/bookings/2/receipt").set(asha);
  const free = await request(ctx.app).get("/bookings/3/receipt").set(asha);
  assert.deepEqual([pending.status, pending.body.error.code], [409, "no_receipt_yet"]);
  assert.deepEqual([free.status, free.body.error.code], [409, "no_receipt_free"]);
});

test("AC32: another learner cannot read Asha's receipt", async () => {
  const { ctx, ravi } = await setup();
  const res = await request(ctx.app).get("/bookings/1/receipt").set(ravi);
  assert.deepEqual([res.status, res.body.error.code], [404, "not_found"]);
});
