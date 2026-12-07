// AC11: GET /bookings/mine, a learner's own active bookings (Junior Project 1 part 2's Challenge, with login since Project 3)
import assert from "node:assert/strict";
import { test } from "node:test";
import request from "supertest";
import { loginAs, makeApp } from "../support/helpers.js";

test("AC11: a learner's active bookings, earliest batch first", async () => {
  const ctx = makeApp();
  const asha = await loginAs(ctx, "asha@example.com");
  const ravi = await loginAs(ctx, "ravi@example.com");
  await request(ctx.app).post("/bookings").set(asha).send({ batch_id: 3 });
  await request(ctx.app).post("/bookings").set(asha).send({ batch_id: 2 });
  const cancelled = await request(ctx.app).post("/bookings").set(asha).send({ batch_id: 4 });
  await request(ctx.app).delete(`/bookings/${cancelled.body.id}`).set(asha);
  await request(ctx.app).post("/bookings").set(ravi).send({ batch_id: 2 });
  const res = await request(ctx.app).get("/bookings/mine").set(asha);
  assert.equal(res.status, 200);
  assert.deepEqual(res.body.map((b) => [b.batch_id, b.course_title]), [
    [2, "Node.js: From Basics to Production"],
    [3, "React for Professionals"],
  ]);
});

test("AC11: without a valid login there is no list: 401 login_required", async () => {
  const { app } = makeApp();
  for (const header of [{}, { Authorization: "Bearer not-a-token" }]) {
    const res = await request(app).get("/bookings/mine").set(header);
    assert.deepEqual([res.status, res.body.error.code], [401, "login_required"], JSON.stringify(header));
  }
});
