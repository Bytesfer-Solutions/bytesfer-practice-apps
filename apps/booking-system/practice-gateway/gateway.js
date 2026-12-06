// A PRACTICE payment gateway (no real money), modelled on how real gateways work:
// the merchant creates a payment with its secret key, the customer pays on the gateway's page,
// and the gateway tells the merchant with an HMAC-signed webhook.
//   GATEWAY_SECRET_KEY=sk_test_... GATEWAY_WEBHOOK_SECRET=whsec_... node gateway.js
const crypto = require("crypto");
const http = require("http");

function createGateway({ secretKey, webhookSecret, publicUrl }) {
  const payments = new Map();
  const events = new Map();
  let next = 1;

  function sign(body) {
    const t = Math.floor(Date.now() / 1000);
    const v1 = crypto.createHmac("sha256", webhookSecret).update(`${t}.${body}`).digest("hex");
    return `t=${t},v1=${v1}`;
  }

  async function notify(payment, type) {
    const event = { id: `evt_${next++}`, type, data: { payment_id: payment.id, reference: payment.reference, amount: payment.amount } };
    events.set(event.id, { event, url: payment.notify_url });
    await deliver(event.id);
    return event;
  }

  async function deliver(eventId) {
    const { event, url } = events.get(eventId);
    const body = JSON.stringify(event);
    try {
      const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json", "Gateway-Signature": sign(body) }, body });
      return res.status;
    } catch {
      return "unreachable";
    }
  }

  function json(res, status, body) {
    res.writeHead(status, { "Content-Type": "application/json" });
    res.end(JSON.stringify(body));
  }

  async function readBody(req) {
    let raw = "";
    for await (const chunk of req) raw += chunk;
    try { return JSON.parse(raw || "{}"); } catch { return null; }
  }

  async function settle(id, outcome, res, asHtml) {
    const payment = payments.get(id);
    if (!payment) return json(res, 404, { error: "no_such_payment" });
    if (payment.status !== "created") return json(res, 409, { error: "already_settled", status: payment.status });
    payment.status = outcome === "succeed" ? "succeeded" : "failed";
    const event = await notify(payment, outcome === "succeed" ? "payment.succeeded" : "payment.failed");
    if (asHtml) {
      res.writeHead(200, { "Content-Type": "text/html" });
      return res.end(`<p>Payment ${payment.status}. You can close this page.</p>`);
    }
    return json(res, 200, { payment, event_id: event.id });
  }

  return http.createServer(async (req, res) => {
    const url = new URL(req.url, "http://localhost");
    const parts = url.pathname.split("/").filter(Boolean);
    const merchant = req.headers.authorization === `Bearer ${secretKey}`;

    if (req.method === "POST" && url.pathname === "/v1/payments") {
      if (!merchant) return json(res, 401, { error: "bad_api_key" });
      const body = await readBody(req);
      if (!body || !Number.isInteger(body.amount) || body.amount < 100 || body.currency !== "INR" || !body.reference || !body.notify_url) {
        return json(res, 400, { error: "invalid_request", message: "amount (integer paise, at least 100), currency INR, reference and notify_url are required" });
      }
      const id = `pay_${String(next++).padStart(4, "0")}`;
      const payment = { id, status: "created", amount: body.amount, currency: "INR", reference: body.reference,
        notify_url: body.notify_url, pay_url: `${publicUrl}/pay/${id}` };
      payments.set(id, payment);
      return json(res, 201, payment);
    }
    if (req.method === "POST" && url.pathname === "/v1/refunds") {
      if (!merchant) return json(res, 401, { error: "bad_api_key" });
      const body = await readBody(req);
      const payment = payments.get(body?.payment_id);
      if (!payment) return json(res, 404, { error: "no_such_payment" });
      if (payment.status !== "succeeded") return json(res, 409, { error: "not_refundable", status: payment.status });
      if (!Number.isInteger(body.amount) || body.amount < 1 || body.amount > payment.amount) {
        return json(res, 400, { error: "invalid_request", message: "amount must be whole paise, at most the payment" });
      }
      payment.status = "refunded";
      const refund = { id: `rfd_${String(next++).padStart(4, "0")}`, status: "pending", payment_id: payment.id, amount: body.amount };
      json(res, 201, refund);
      // The money moves later; the gateway tells the merchant with a signed webhook.
      setImmediate(async () => {
        const event = { id: `evt_${next++}`, type: "refund.succeeded", data: { refund_id: refund.id, payment_id: payment.id, amount: refund.amount } };
        events.set(event.id, { event, url: payment.notify_url });
        await deliver(event.id);
      });
      return;
    }
    if (req.method === "GET" && parts[0] === "v1" && parts[1] === "payments" && parts[2]) {
      if (!merchant) return json(res, 401, { error: "bad_api_key" });
      const payment = payments.get(parts[2]);
      return payment ? json(res, 200, payment) : json(res, 404, { error: "no_such_payment" });
    }
    if (req.method === "GET" && parts[0] === "pay" && parts[1]) {
      const payment = payments.get(parts[1]);
      if (!payment) return json(res, 404, { error: "no_such_payment" });
      res.writeHead(200, { "Content-Type": "text/html" });
      return res.end(`<h1>Practice gateway</h1><p>Pay ₹${(payment.amount / 100).toFixed(2)} for ${payment.reference}</p>
<form method="post" action="/pay/${payment.id}/succeed"><button>Pay with the test card</button></form>
<form method="post" action="/pay/${payment.id}/fail"><button>Decline the payment</button></form>`);
    }
    if (req.method === "POST" && parts[0] === "pay" && ["succeed", "fail"].includes(parts[2])) {
      return settle(parts[1], parts[2], res, true);
    }
    // Test helpers: settle a payment or re-send an event without a browser.
    if (req.method === "POST" && parts[0] === "test" && parts[1] === "payments" && ["succeed", "fail"].includes(parts[3])) {
      return settle(parts[2], parts[3], res, false);
    }
    if (req.method === "POST" && parts[0] === "test" && parts[1] === "events" && parts[3] === "resend") {
      if (!events.has(parts[2])) return json(res, 404, { error: "no_such_event" });
      return json(res, 200, { delivered: await deliver(parts[2]) });
    }
    json(res, 404, { error: "not_found" });
  });
}

module.exports = { createGateway };

if (require.main === module) {
  const port = Number(process.env.PORT ?? 4010);
  const secretKey = process.env.GATEWAY_SECRET_KEY;
  const webhookSecret = process.env.GATEWAY_WEBHOOK_SECRET;
  if (!secretKey || !webhookSecret) {
    console.error("Set GATEWAY_SECRET_KEY and GATEWAY_WEBHOOK_SECRET (practice values are fine).");
    process.exit(1);
  }
  createGateway({ secretKey, webhookSecret, publicUrl: `http://127.0.0.1:${port}` })
    .listen(port, "127.0.0.1", () => console.log(`Practice gateway on http://127.0.0.1:${port}`));
}
