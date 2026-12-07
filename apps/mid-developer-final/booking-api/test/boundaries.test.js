// Boundaries and concurrency
import assert from "node:assert/strict";
import { test } from "node:test";
import request from "supertest";
import { loginAs, makeApp } from "../support/helpers.js";

const BAD_BODIES = [{}, { batch_id: 0 }, { batch_id: -1 }, { batch_id: 1.5 }, { batch_id: "1" }, { batch_id: null }];

test("AC5: every bad body is 400 invalid and books nothing", async () => {
  const ctx = makeApp();
  const asha = await loginAs(ctx, "asha@example.com");
  for (const body of BAD_BODIES) {
    const res = await request(ctx.app).post("/bookings").set(asha).send(body);
    assert.deepEqual([res.status, res.body.error.code], [400, "invalid"], JSON.stringify(body));
  }
  const batches = await request(ctx.app).get("/courses/nodejs/batches");
  assert.equal(batches.body[0].seats_left, 2);
});

test("AC6: five learners at once for the last 2 seats: exactly 2 bookings", async () => {
  const ctx = makeApp();
  const learners = [];
  for (const name of ["asha", "ravi", "meena", "farhan", "divya"]) learners.push(await loginAs(ctx, `${name}@example.com`));
  const results = await Promise.all(learners.map((auth) => request(ctx.app).post("/bookings").set(auth).send({ batch_id: 1 })));
  assert.deepEqual(results.map((r) => r.status).sort(), [201, 201, 409, 409, 409]);
  const batches = await request(ctx.app).get("/courses/nodejs/batches");
  assert.equal(batches.body[0].seats_left, 0);
});
