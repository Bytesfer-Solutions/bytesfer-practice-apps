// Findings from reviews against SPEC.md, kept as tests
import assert from "node:assert/strict";
import { test } from "node:test";
import request from "supertest";
import { makeApp } from "../support/helpers.js";

test("AC7: an email in capitals cannot make a second account", async () => {
  const { app } = makeApp();
  const first = await request(app).post("/auth/signup").send({ email: "asha@example.com", name: "Asha", password: "practice-pass-123" });
  const again = await request(app).post("/auth/signup").send({ email: "Asha@Example.com", name: "Asha", password: "practice-pass-123" });
  assert.deepEqual([first.status, again.status, again.body.error.code], [201, 409, "email_taken"]);
});
