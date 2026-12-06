// GET /bookings/mine (AC11): the logged-in learner's own active bookings
import assert from "node:assert/strict";
import { test } from "node:test";
import request from "supertest";
import { loginAs, makeApp } from "../support/helpers.js";

test("AC11: my active bookings, earliest batch first", async () => {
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

test("AC11: my bookings need a login", async () => {
  const res = await request(makeApp().app).get("/bookings/mine");
  assert.deepEqual([res.status, res.body.error.code], [401, "login_required"]);
});
