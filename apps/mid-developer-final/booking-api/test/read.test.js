// Tests for the read endpoints, each with a fresh in-memory database.
import assert from "node:assert/strict";
import { test } from "node:test";
import request from "supertest";
import { makeApp } from "../support/helpers.js";

const api = () => request(makeApp().app);

test("health answers ok", async () => {
  const res = await api().get("/health");
  assert.equal(res.status, 200);
  assert.deepEqual(res.body, { status: "ok" });
});

test("AC1: courses are listed by title with their price", async () => {
  const res = await api().get("/courses");
  assert.equal(res.status, 200);
  assert.deepEqual(res.body.map((c) => c.id), ["nodejs", "react-pro", "sql-basics"]);
  assert.equal(res.body[0].price_inr, 1499);
});

test("AC2: a course's batches show the seats left", async () => {
  const res = await api().get("/courses/nodejs/batches");
  assert.equal(res.status, 200);
  assert.deepEqual(res.body.map((b) => [b.id, b.place, b.seats_left]), [[1, "Bengaluru", 2], [2, "Online", 30]]);
});

test("AC3: an unknown course is 404 with the error shape", async () => {
  const res = await api().get("/courses/rust/batches");
  assert.equal(res.status, 404);
  assert.deepEqual(res.body, { error: { code: "not_found", message: "No course rust" } });
});
