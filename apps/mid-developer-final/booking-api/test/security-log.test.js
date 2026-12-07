// AC37 (A09), now in the structured log: failed and blocked logins, never the password (the lesson's Challenge)
import assert from "node:assert/strict";
import { test } from "node:test";
import request from "supertest";
import { loginAs, makeApp } from "../support/helpers.js";

const security = (ctx) => ctx.logs.filter((l) => l.msg === "security").map((l) => `${l.level} ${l.event} ${l.email} ${typeof l.req_id}`);

test("AC37: 5 failed logins and 1 blocked login give 6 security events with a request id and without the password", async () => {
  const ctx = makeApp();
  await loginAs(ctx, "asha@example.com");
  for (let i = 0; i < 6; i++) await request(ctx.app).post("/auth/login").send({ email: "Asha@Example.com", password: `secret-guess-${i}` });
  assert.deepEqual(security(ctx), [
    ...Array(5).fill("40 login_failed asha@example.com string"),
    "40 login_blocked asha@example.com string",
  ]);
  assert.ok(!JSON.stringify(ctx.logs).includes("secret-guess"));
});

test("AC37: a successful login writes no security event", async () => {
  const ctx = makeApp();
  await loginAs(ctx, "ravi@example.com");
  assert.deepEqual(security(ctx), []);
});
