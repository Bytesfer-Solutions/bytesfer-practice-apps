// Structured logs, metrics and alerts (AC41 to AC44)
import assert from "node:assert/strict";
import { test } from "node:test";
import request from "supertest";
import { createMonitor } from "../alerts.js";
import { fakeGateway, loginAs, makeApp, TEST_METRICS_TOKEN } from "../support/helpers.js";

test("AC41: one JSON line per request with its id, route pattern, status and time; never a secret", async () => {
  const ctx = makeApp();
  const asha = await loginAs(ctx, "asha@example.com"); // sign-up and login, with a password and a token
  const res = await request(ctx.app).get("/bookings/7").set(asha).set("X-Request-Id", "support-ticket-4711");
  assert.equal(res.headers["x-request-id"], "support-ticket-4711");
  const line = ctx.logs.find((l) => l.req_id === "support-ticket-4711");
  assert.deepEqual([line.msg, line.method, line.route, line.status, typeof line.ms, line.user_id], ["request", "GET", "/bookings/:id", 404, "number", 1]);
  const everything = JSON.stringify(ctx.logs);
  assert.ok(!everything.includes("practice-pass-123") && !everything.includes(asha.Authorization.slice(7)));
});

test("AC41: an unsafe request id is replaced by a new one", async () => {
  const ctx = makeApp();
  const res = await request(ctx.app).get("/health").set("X-Request-Id", "<script>x</script> and spaces");
  assert.match(res.headers["x-request-id"], /^[0-9a-f-]{36}$/);
});

test("AC42: /metrics counts requests per route pattern, and only with the token", async () => {
  const ctx = makeApp();
  await request(ctx.app).get("/courses/nodejs/batches");
  await request(ctx.app).get("/courses/react-pro/batches");
  assert.equal((await request(ctx.app).get("/metrics")).status, 404);
  const res = await request(ctx.app).get("/metrics").set("Authorization", `Bearer ${TEST_METRICS_TOKEN}`);
  assert.match(res.text, /http_request_duration_seconds_count\{method="GET",route="\/courses\/:id\/batches",status_code="200"\} 2/);
});

test("AC43: the error-rate alert fires once above 5% (with at least 20 requests) and resolves once", () => {
  let t = Date.parse("2026-12-01T10:00:00Z");
  const alerts = [];
  const monitor = createMonitor({ notify: (a) => alerts.push(`${a.alert} ${a.state} ${a.value}`), now: () => new Date(t) });
  for (let i = 0; i < 17; i++) monitor.record({ status: 200, ms: 3 });
  monitor.record({ status: 502, ms: 3 });
  monitor.record({ status: 502, ms: 3 });
  monitor.check(); // 19 requests: too few to judge
  monitor.record({ status: 200, ms: 3 });
  monitor.check(); // 20 requests, 10% errors
  monitor.check(); // still bad: no second message
  t += 301_000; // the window moves past them
  monitor.check();
  assert.deepEqual(alerts, ["high_error_rate firing 0.1", "high_error_rate resolved 0"]);
});

test("AC43: the latency alert fires when the 95th percentile passes 500 ms", () => {
  const alerts = [];
  const monitor = createMonitor({ notify: (a) => alerts.push(`${a.alert} ${a.state} ${a.value}`) });
  for (let i = 0; i < 18; i++) monitor.record({ status: 200, ms: 20 });
  monitor.record({ status: 200, ms: 900 });
  monitor.record({ status: 200, ms: 950 });
  monitor.check();
  assert.deepEqual(alerts, ["slow_responses firing 900"]);
});

test("AC44: real 502s from a gateway outage reach the monitor and fire the alert", async () => {
  const alerts = [];
  const monitor = createMonitor({ notify: (a) => alerts.push(a) });
  const ctx = makeApp({ gateway: fakeGateway({ down: true }), monitor });
  const asha = await loginAs(ctx, "asha@example.com");
  for (let i = 0; i < 20; i++) await request(ctx.app).post("/bookings").set(asha).send({ batch_id: 1 });
  monitor.check();
  // Only the error-rate alert is this test's business: on a slow machine slow_responses can fire as well.
  assert.deepEqual(alerts.filter((a) => a.alert === "high_error_rate").map((a) => a.state), ["firing"]);
  assert.equal(ctx.logs.filter((l) => l.msg === "gateway error").length, 20);
});
