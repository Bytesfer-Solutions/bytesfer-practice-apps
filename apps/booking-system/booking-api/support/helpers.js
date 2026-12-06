// Shared test set-up: a fresh app and database, and logged-in users.
import crypto from "node:crypto";
import request from "supertest";
import { createApp } from "../app.js";
import { openDb } from "../db.js";
import { createLogger } from "../observe.js";

export const TEST_SECRET = "test-only-secret-never-used-in-production"; // tests only

// A fake gateway for tests: records each payment it is asked for, or fails like a gateway that is down.
export function fakeGateway({ down = false } = {}) {
  const created = [];
  return {
    created,
    async createPayment(request) {
      if (down) throw new Error("gateway answered 503");
      // As strict as the real gateway: the fake must never accept what the real one refuses.
      const { amountPaise, reference, notifyUrl } = request;
      if (!Number.isInteger(amountPaise) || amountPaise < 100 || !reference || !notifyUrl) throw new Error("gateway answered 400");
      created.push(request);
      return { id: `pay_fake_${created.length}`, status: "created", amount: amountPaise, pay_url: `http://gateway.test/pay/pay_fake_${created.length}` };
    },
    refunds: [],
    async createRefund(request) {
      if (down) throw new Error("gateway answered 503");
      const { paymentId, amountPaise } = request;
      if (!paymentId || !Number.isInteger(amountPaise) || amountPaise < 1) throw new Error("gateway answered 400");
      this.refunds.push(request);
      return { id: `rfd_fake_${this.refunds.length}`, status: "pending" };
    },
  };
}

export const TEST_WEBHOOK_SECRET = "whsec_test_only"; // tests only

export const TEST_METRICS_TOKEN = "metrics-test-only"; // tests only
export const TEST_INTERNAL_TOKEN = "internal-test-only"; // tests only

// Log lines go to ctx.logs (parsed JSON) instead of the terminal, so tests can read them.
export function makeApp({ gateway = fakeGateway(), now, monitor } = {}) {
  const db = openDb();
  const logs = [];
  const log = createLogger({ write: (line) => logs.push(JSON.parse(line)) });
  const app = createApp(db, { jwtSecret: TEST_SECRET, gateway, publicUrl: "http://api.test", webhookSecret: TEST_WEBHOOK_SECRET, now,
    log, monitor, metricsToken: TEST_METRICS_TOKEN, internalToken: TEST_INTERNAL_TOKEN });
  return { db, gateway, app, logs };
}

// Signs an event the way the gateway does, so tests can send real-looking webhooks.
export function signed(event, { secret = TEST_WEBHOOK_SECRET, t = Math.floor(Date.now() / 1000) } = {}) {
  const body = JSON.stringify(event);
  const v1 = crypto.createHmac("sha256", secret).update(`${t}.${body}`).digest("hex");
  return { body, signature: `t=${t},v1=${v1}` };
}

// Signs up (and, for "admin", promotes) a user, logs in, and returns the Authorization header.
export async function loginAs({ app, db }, email, role = "learner") {
  await request(app).post("/auth/signup").send({ email, name: email.split("@")[0], password: "practice-pass-123" });
  if (role === "admin") db.prepare("UPDATE users SET role = 'admin' WHERE email = ?").run(email);
  const res = await request(app).post("/auth/login").send({ email, password: "practice-pass-123" });
  return { Authorization: `Bearer ${res.body.token}` };
}
