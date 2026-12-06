// AC9: one error shape everywhere
import assert from "node:assert/strict";
import { test } from "node:test";
import request from "supertest";
import { makeApp } from "../support/helpers.js";

const api = () => request(makeApp().app);

function assertErrorShape(body, code) {
  assert.deepEqual(Object.keys(body), ["error"]);
  assert.deepEqual(Object.keys(body.error).sort(), ["code", "message"]);
  assert.equal(body.error.code, code);
}

test("AC9: an unknown route is 404 not_found", async () => {
  const res = await api().get("/nothing");
  assert.equal(res.status, 404);
  assertErrorShape(res.body, "not_found");
});

test("AC9: broken JSON is 400 bad_json", async () => {
  const res = await api().post("/bookings").set("Content-Type", "application/json").send('{"batch_id": 1');
  assert.equal(res.status, 400);
  assertErrorShape(res.body, "bad_json");
});

test("AC9: every error the API sends has the same shape", async () => {
  const calls = [
    ["get", "/courses/rust/batches", "not_found"],
    ["get", "/batches/abc", "bad_id"],
    ["delete", "/bookings/99", "login_required"],
    ["post", "/bookings", "login_required"],
  ];
  for (const [method, path, code] of calls) {
    const res = await api()[method](path);
    assertErrorShape(res.body, code);
  }
});
