// Findings from the review against SPEC.md, kept as tests
import assert from "node:assert/strict";
import { test } from "node:test";
import request from "supertest";
import { loginAs, makeApp } from "../support/helpers.js";

test("AC7: the same learner typing their email in capitals cannot open a second account", async () => {
  const ctx = makeApp();
  await loginAs(ctx, "asha@example.com");
  const again = await request(ctx.app).post("/auth/signup").send({ email: "Asha@Example.com", name: "Asha", password: "practice-pass-123" });
  assert.deepEqual([again.status, again.body.error?.code], [409, "email_taken"]);
});
