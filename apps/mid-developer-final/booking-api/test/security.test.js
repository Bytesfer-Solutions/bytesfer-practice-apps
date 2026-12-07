// The OWASP pass: each finding is proven by a test first (AC33 to AC36)
import assert from "node:assert/strict";
import { test } from "node:test";
import request from "supertest";
import { loginAs, makeApp } from "../support/helpers.js";

test("AC33 (A05): responses carry security headers and do not name the framework", async () => {
  const { app } = makeApp();
  const res = await request(app).get("/health");
  assert.equal(res.headers["x-powered-by"], undefined);
  assert.equal(res.headers["x-content-type-options"], "nosniff");
  assert.ok(res.headers["content-security-policy"], "a Content-Security-Policy header");
});

test("AC34 (A07): after 5 wrong passwords for one email, logins for it wait; other learners are not blocked", async () => {
  const ctx = makeApp();
  await loginAs(ctx, "asha@example.com");
  await loginAs(ctx, "ravi@example.com");
  const tries = [];
  for (let i = 0; i < 6; i++) tries.push((await request(ctx.app).post("/auth/login").send({ email: "asha@example.com", password: `guess-${i}` })).status);
  assert.deepEqual(tries, [401, 401, 401, 401, 401, 429]);
  const blocked = await request(ctx.app).post("/auth/login").send({ email: "asha@example.com", password: "practice-pass-123" });
  assert.equal(blocked.body.error.code, "too_many_logins");
  const ravi = await request(ctx.app).post("/auth/login").send({ email: "ravi@example.com", password: "practice-pass-123" });
  assert.equal(ravi.status, 200);
});

async function loginMs(app, email) {
  const start = process.hrtime.bigint();
  await request(app).post("/auth/login").send({ email, password: "wrong-password-1" });
  return Number(process.hrtime.bigint() - start) / 1e6;
}
const median = (times) => [...times].sort((a, b) => a - b)[Math.floor(times.length / 2)];

test("AC35 (A07): an unknown email takes as long as a wrong password, so timing does not reveal accounts", async () => {
  const ctx = makeApp();
  await loginAs(ctx, "asha@example.com");
  const known = [];
  const unknown = [];
  for (let i = 0; i < 5; i++) { // in turns, so a slow moment on the machine slows both; 5 each stays under the login limit
    known.push(await loginMs(ctx.app, "asha@example.com"));
    unknown.push(await loginMs(ctx.app, "nobody@example.com"));
  }
  // Skipping bcrypt for an unknown email makes it about 50 times faster; with the dummy hash both take about as long.
  const [k, u] = [median(known), median(unknown)];
  assert.ok(u > k * 0.3, `unknown ${u.toFixed(1)} ms vs known ${k.toFixed(1)} ms`);
});

test("AC36 (A04): a body over the limit gets 413, not a 500", async () => {
  const { app } = makeApp();
  const res = await request(app).post("/auth/login").set("Content-Type", "application/json")
    .send(JSON.stringify({ email: "asha@example.com", password: "x".repeat(200_000) }));
  assert.deepEqual([res.status, res.body.error.code], [413, "body_too_large"]);
});
