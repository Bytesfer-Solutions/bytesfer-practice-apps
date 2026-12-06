// GET /batches/:id (the lesson's Challenge)
import assert from "node:assert/strict";
import { test } from "node:test";
import request from "supertest";
import { makeApp } from "../support/helpers.js";

const api = () => request(makeApp().app);

test("AC10: one batch with its course title and seats left", async () => {
  const res = await api().get("/batches/3");
  assert.equal(res.status, 200);
  assert.deepEqual(res.body, {
    id: 3, course_id: "react-pro", starts_on: "2027-01-11", place: "Bengaluru",
    seats: 20, seats_left: 20, course_title: "React for Professionals",
  });
});

test("AC10: an unknown batch is 404", async () => {
  const res = await api().get("/batches/99");
  assert.deepEqual([res.status, res.body.error.code], [404, "not_found"]);
});

test("AC10: a batch id that is not a whole number is 400", async () => {
  for (const id of ["abc", "2.5", "0", "-1"]) {
    const res = await api().get(`/batches/${id}`);
    assert.deepEqual([res.status, res.body.error.code], [400, "bad_id"], `id ${id}`);
  }
});
