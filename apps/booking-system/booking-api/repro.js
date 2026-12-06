// Reproduce the failing call outside the app, against the practice gateway: node repro.js
import { createGatewayClient } from "./gateway-client.js";

const gateway = createGatewayClient({ url: "http://127.0.0.1:4010", secretKey: process.env.GATEWAY_SECRET_KEY });
const request = { reference: "repro-1", notifyUrl: "http://127.0.0.1:3000/webhooks/payments" };

async function attempt(label, args) {
  try {
    const payment = await gateway.createPayment(args);
    console.log(`${label}: ${payment.status} ${payment.id} amount ${payment.amount}`);
  } catch (err) {
    console.log(`${label}: ${err.message}`);
  }
}
await attempt("as app.js calls it  { amountPaise }", { ...request, amountPaise: 149900 });
await attempt("as the client expects { amount_paise }", { ...request, amount_paise: 149900 });

// What did the first call actually send? JSON.stringify leaves out a key whose value is undefined.
console.log("body sent:", JSON.stringify({ amount: undefined, currency: "INR", reference: "repro-1", notify_url: "..." }));
const res = await fetch("http://127.0.0.1:4010/v1/payments", {
  method: "POST",
  headers: { Authorization: `Bearer ${process.env.GATEWAY_SECRET_KEY}`, "Content-Type": "application/json" },
  body: JSON.stringify({ currency: "INR", reference: "repro-2", notify_url: "http://127.0.0.1:3000/webhooks/payments" }),
});
console.log("gateway says:", res.status, await res.text());
