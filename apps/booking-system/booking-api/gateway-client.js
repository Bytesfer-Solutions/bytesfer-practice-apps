// Talks to the payment gateway with the secret key. The app only ever sees this small interface,
// so tests can pass a fake gateway and production can pass a real one.
// The interface is checked against the practice gateway in test/gateway-contract.test.js.
const GATEWAY_TIMEOUT_MS = 5000; // never wait forever for a gateway

export function createGatewayClient({ url, secretKey }) {
  async function post(path, body) {
    const res = await fetch(`${url}${path}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${secretKey}`, "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(GATEWAY_TIMEOUT_MS),
    });
    if (!res.ok) throw new Error(`gateway answered ${res.status}: ${(await res.text()).slice(0, 200)}`);
    return res.json();
  }

  function wholePaise(amountPaise) {
    // Fail loudly in OUR code: JSON.stringify would silently drop an undefined amount.
    if (!Number.isInteger(amountPaise) || amountPaise < 100) throw new Error(`invalid amount in paise: ${amountPaise}`);
    return amountPaise;
  }

  return {
    async createPayment({ amountPaise, reference, notifyUrl }) {
      return post("/v1/payments", { amount: wholePaise(amountPaise), currency: "INR", reference, notify_url: notifyUrl });
    },
    async createRefund({ paymentId, amountPaise }) {
      return post("/v1/refunds", { payment_id: paymentId, amount: amountPaise });
    },
  };
}
