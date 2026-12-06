// AC47: the refund side of the gateway contract, for the fake and the real client (the lesson's Challenge)
import assert from "node:assert/strict";
import { test } from "node:test";
import gatewayModule from "../../practice-gateway/gateway.js";
import { createGatewayClient } from "../gateway-client.js";
import { fakeGateway } from "../support/helpers.js";

// Returns a gateway client and a way to get one succeeded payment to refund.
async function practiceGateway(t) {
  const server = gatewayModule.createGateway({ secretKey: "sk_test_contract", webhookSecret: "whsec_contract", publicUrl: "http://127.0.0.1" });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => { server.closeAllConnections(); server.close(); });
  const url = `http://127.0.0.1:${server.address().port}`;
  const gateway = createGatewayClient({ url, secretKey: "sk_test_contract" });
  async function paidPayment() {
    const payment = await gateway.createPayment({ amountPaise: 149900, reference: "booking-1", notifyUrl: "http://127.0.0.1:9/webhooks/payments" });
    await fetch(`${url}/test/payments/${payment.id}/succeed`, { method: "POST" }); // the learner pays
    return payment.id;
  }
  return { gateway, paidPayment };
}

async function fake() {
  const gateway = fakeGateway();
  return { gateway, paidPayment: async () => (await gateway.createPayment({ amountPaise: 149900, reference: "booking-1", notifyUrl: "x" })).id };
}

for (const [name, make] of [["fake gateway", fake], ["real client and practice gateway", practiceGateway]]) {
  test(`AC47 (${name}): createRefund, called the way refunds.js calls it, gives a pending refund`, async (t) => {
    const { gateway, paidPayment } = await make(t);
    const refund = await gateway.createRefund({ paymentId: await paidPayment(), amountPaise: 149900 });
    assert.equal(refund.status, "pending");
    assert.match(refund.id, /^rfd_/);
  });

  test(`AC47 (${name}): a refund without a whole amount is refused`, async (t) => {
    const { gateway, paidPayment } = await make(t);
    await assert.rejects(gateway.createRefund({ paymentId: await paidPayment(), amountPaise: undefined }));
  });
}
