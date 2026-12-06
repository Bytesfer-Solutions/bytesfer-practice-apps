// AC14 and AC16 hold at once when an account changes (the lesson's Challenge)
import assert from "node:assert/strict";
import { test } from "node:test";
import request from "supertest";
import { loginAs, makeApp } from "../support/helpers.js";

test("AC14: a deleted account's token stops working at once", async () => {
  const ctx = makeApp();
  const asha = await loginAs(ctx, "asha@example.com");
  ctx.db.prepare("DELETE FROM users WHERE email = ?").run("asha@example.com");
  const res = await request(ctx.app).get("/bookings/mine").set(asha);
  assert.deepEqual([res.status, res.body.error.message], [401, "This account no longer exists. Please log in again"]);
});

test("AC16: an admin who is made a learner loses admin routes at once", async () => {
  const ctx = makeApp();
  const lead = await loginAs(ctx, "lead@example.com", "admin");
  assert.equal((await request(ctx.app).get("/admin/batches/2/bookings").set(lead)).status, 200);
  ctx.db.prepare("UPDATE users SET role = 'learner' WHERE email = ?").run("lead@example.com");
  const res = await request(ctx.app).get("/admin/batches/2/bookings").set(lead);
  assert.deepEqual([res.status, res.body.error.code], [403, "forbidden"]);
});
