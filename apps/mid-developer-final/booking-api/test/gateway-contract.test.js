// Regression tests for incident 1.4.0: the real gateway client must do what the fake promises (AC45, AC46)
import assert from "node:assert/strict";
import { test } from "node:test";
import request from "supertest";
import gatewayModule from "../../practice-gateway/gateway.js";
import { createGatewayClient } from "../gateway-client.js";
import { fakeGateway, loginAs, makeApp } from "../support/helpers.js";

// The practice gateway, started inside the test on a free port, and the REAL client pointed at it.
async function practiceGateway(t) {
  const server = gatewayModule.createGateway({ secretKey: "sk_test_contract", webhookSecret: "whsec_contract", publicUrl: "http://127.0.0.1" });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => { server.closeAllConnections(); server.close(); });
  return createGatewayClient({ url: `http://127.0.0.1:${server.address().port}`, secretKey: "sk_test_contract" });
}

// The same contract, checked against both: if the fake and the real client ever disagree, a test fails.
const GATEWAYS = [["fake gateway", async () => fakeGateway()], ["real client and practice gateway", practiceGateway]];
const asTheAppCallsIt = { amountPaise: 149900, reference: "booking-1", notifyUrl: "http://127.0.0.1:9/webhooks/payments" };

for (const [name, make] of GATEWAYS) {
  test(`AC45 (${name}): createPayment, called the way app.js calls it, creates a payment for exactly that amount`, async (t) => {
    const gateway = await make(t);
    const payment = await gateway.createPayment(asTheAppCallsIt);
    assert.deepEqual([payment.status, payment.amount, typeof payment.pay_url], ["created", 149900, "string"]);
    assert.match(payment.id, /^pay_/);
  });

  test(`AC45 (${name}): a payment without a whole amount of at least 100 paise is refused`, async (t) => {
    const gateway = await make(t);
    await assert.rejects(gateway.createPayment({ ...asTheAppCallsIt, amountPaise: undefined }));
    await assert.rejects(gateway.createPayment({ ...asTheAppCallsIt, amountPaise: 1499.5 }));
  });
}

test("AC46: through the whole app, a paid booking with the real client gets a payment link (the incident's path)", async (t) => {
  const ctx = makeApp({ gateway: await practiceGateway(t) });
  const asha = await loginAs(ctx, "asha@example.com");
  const res = await request(ctx.app).post("/bookings").set(asha).send({ batch_id: 2 });
  assert.deepEqual([res.status, res.body.status, res.body.payment?.amount_paise], [201, "pending_payment", 149900]);
});
