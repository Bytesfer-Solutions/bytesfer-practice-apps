// Payment webhooks (AC21 to AC25)
import assert from "node:assert/strict";
import { test } from "node:test";
import request from "supertest";
import { loginAs, makeApp, signed } from "../support/helpers.js";

// Asha books batch 1: a held seat and a payment pay_fake_1 for 149900 paise.
async function heldBooking(options) {
  const ctx = makeApp(options);
  const asha = await loginAs(ctx, "asha@example.com");
  await request(ctx.app).post("/bookings").set(asha).send({ batch_id: 1 });
  return ctx;
}

function send(ctx, event, signOptions) {
  const { body, signature } = signed(event, signOptions);
  return request(ctx.app).post("/webhooks/payments").set("Content-Type", "application/json").set("Gateway-Signature", signature).send(body);
}

const succeeded = (id = "evt_1") => ({ id, type: "payment.succeeded", data: { payment_id: "pay_fake_1", reference: "booking-1", amount: 149900 } });
const statusOf = (ctx) => ctx.db.prepare("SELECT k.status AS booking, p.status AS payment, p.needs_refund FROM bookings k JOIN payments p ON p.booking_id = k.id WHERE k.id = 1").get();

test("AC21: a signed payment.succeeded confirms the booking", async () => {
  const ctx = await heldBooking();
  const res = await send(ctx, succeeded());
  assert.deepEqual([res.status, res.body.outcome], [200, "booked"]);
  assert.deepEqual(statusOf(ctx), { booking: "booked", payment: "succeeded", needs_refund: 0 });
});

test("AC22: a wrong signature or an old timestamp changes nothing", async () => {
  const ctx = await heldBooking();
  const forged = await send(ctx, succeeded(), { secret: "whsec_guessed" });
  const replayed = await send(ctx, succeeded(), { t: Math.floor(Date.now() / 1000) - 600 });
  assert.deepEqual([forged.status, forged.body.error.message], [400, "Webhook refused: bad_signature"]);
  assert.deepEqual([replayed.status, replayed.body.error.message], [400, "Webhook refused: too_old"]);
  assert.deepEqual(statusOf(ctx), { booking: "pending_payment", payment: "created", needs_refund: 0 });
});

test("AC23: the same event delivered twice is applied once", async () => {
  const ctx = await heldBooking();
  await send(ctx, succeeded("evt_7"));
  const again = await send(ctx, succeeded("evt_7"));
  assert.deepEqual([again.status, again.body.outcome], [200, "duplicate"]);
  assert.equal(ctx.db.prepare("SELECT COUNT(*) AS n FROM webhook_events").get().n, 1);
});

test("AC24: payment.failed frees the seat", async () => {
  const ctx = await heldBooking();
  await send(ctx, { id: "evt_2", type: "payment.failed", data: { payment_id: "pay_fake_1", reference: "booking-1", amount: 149900 } });
  assert.deepEqual(statusOf(ctx), { booking: "payment_failed", payment: "failed", needs_refund: 0 });
  assert.equal((await request(ctx.app).get("/batches/1")).body.seats_left, 2);
});

test("AC25: money that arrives after the hold expired is flagged for a refund, not booked", async () => {
  let t = new Date("2026-12-01T10:00:00Z").getTime();
  const ctx = await heldBooking({ now: () => new Date(t) });
  t += 16 * 60_000;
  await request(ctx.app).get("/batches/1"); // the expired hold is released
  const res = await send(ctx, succeeded(), { t: Math.floor(t / 1000) });
  assert.equal(res.body.outcome, "paid_without_seat");
  assert.deepEqual(statusOf(ctx), { booking: "payment_failed", payment: "succeeded", needs_refund: 1 });
});
