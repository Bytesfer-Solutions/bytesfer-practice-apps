// Refunds (AC27 to AC30)
import assert from "node:assert/strict";
import { test } from "node:test";
import request from "supertest";
import { fakeGateway, loginAs, makeApp, signed } from "../support/helpers.js";

function send(ctx, event) {
  const { body, signature } = signed(event);
  return request(ctx.app).post("/webhooks/payments").set("Content-Type", "application/json").set("Gateway-Signature", signature).send(body);
}
const paid = { id: "evt_1", type: "payment.succeeded", data: { payment_id: "pay_fake_1", reference: "booking-1", amount: 149900 } };
const payment = (ctx) => ctx.db.prepare("SELECT status, refund_status, refund_id, needs_refund FROM payments WHERE id = 1").get();

// Asha has paid for batch 1 (booking 1, pay_fake_1).
async function paidBooking(options) {
  const ctx = makeApp(options);
  const asha = await loginAs(ctx, "asha@example.com");
  await request(ctx.app).post("/bookings").set(asha).send({ batch_id: 1 });
  await send(ctx, paid);
  return { ctx, asha };
}

test("AC27: cancelling a paid booking asks the gateway for one full refund", async () => {
  const { ctx, asha } = await paidBooking();
  const res = await request(ctx.app).delete("/bookings/1").set(asha);
  assert.deepEqual([res.status, res.body.status, res.body.refund], [200, "cancelled", "requested"]);
  assert.deepEqual(ctx.gateway.refunds, [{ paymentId: "pay_fake_1", amountPaise: 149900 }]);
  assert.deepEqual(payment(ctx), { status: "succeeded", refund_status: "requested", refund_id: "rfd_fake_1", needs_refund: 0 });
});

test("AC28: the gateway's refund.succeeded finishes the refund, once", async () => {
  const { ctx, asha } = await paidBooking();
  await request(ctx.app).delete("/bookings/1").set(asha);
  const refunded = { id: "evt_9", type: "refund.succeeded", data: { refund_id: "rfd_fake_1", payment_id: "pay_fake_1", amount: 149900 } };
  assert.equal((await send(ctx, refunded)).body.outcome, "refunded");
  assert.equal((await send(ctx, refunded)).body.outcome, "duplicate");
  assert.deepEqual(payment(ctx), { status: "refunded", refund_status: "succeeded", refund_id: "rfd_fake_1", needs_refund: 0 });
});

test("AC29: if the gateway is down, the refund can be tried again later and is still sent only once", async () => {
  const gateway = fakeGateway();
  const { ctx, asha } = await paidBooking({ gateway });
  const lead = await loginAs(ctx, "lead@example.com", "admin");
  const working = gateway.createRefund;
  gateway.createRefund = async () => { throw new Error("gateway answered 503"); };
  const res = await request(ctx.app).delete("/bookings/1").set(asha);
  assert.equal(res.body.refund, "failed");
  assert.deepEqual([payment(ctx).refund_status, payment(ctx).needs_refund], [null, 1]); // released and queued
  gateway.createRefund = working; // the gateway is back
  const first = await request(ctx.app).post("/admin/refunds/run").set(lead);
  const second = await request(ctx.app).post("/admin/refunds/run").set(lead);
  assert.deepEqual([first.body.results, second.body.checked], [[{ payment: "pay_fake_1", outcome: "requested" }], 0]);
});

test("AC30: a late payment flagged in part 2 is refunded by the refund run, not by hand", async () => {
  let t = new Date("2026-12-01T10:00:00Z").getTime();
  const ctx = makeApp({ now: () => new Date(t) });
  const asha = await loginAs(ctx, "asha@example.com");
  const lead = await loginAs(ctx, "lead@example.com", "admin");
  await request(ctx.app).post("/bookings").set(asha).send({ batch_id: 1 });
  t += 16 * 60_000;
  await request(ctx.app).get("/batches/1");
  const { body, signature } = signed(paid, { t: Math.floor(t / 1000) });
  await request(ctx.app).post("/webhooks/payments").set("Content-Type", "application/json").set("Gateway-Signature", signature).send(body);
  const run = await request(ctx.app).post("/admin/refunds/run").set(lead);
  assert.deepEqual(run.body, { checked: 1, results: [{ payment: "pay_fake_1", outcome: "requested" }] });
});
