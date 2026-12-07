// Who may do what: one row per person and action, each on a fresh app where Asha has booked batch 2.
import assert from "node:assert/strict";
import { test } from "node:test";
import request from "supertest";
import { loginAs, makeApp } from "../support/helpers.js";

async function world() {
  const ctx = makeApp();
  const people = {
    visitor: {},
    asha: await loginAs(ctx, "asha@example.com"),
    ravi: await loginAs(ctx, "ravi@example.com"),
    lead: await loginAs(ctx, "lead@example.com", "admin"),
  };
  const { body } = await request(ctx.app).post("/bookings").set(people.asha).send({ batch_id: 2 });
  return { ...ctx, people, ashaBooking: body.id };
}

const MATRIX = [
  // [criterion, who, what, method, path (BOOKING = Asha's booking id), expected status]
  ["AC14", "visitor", "lists my bookings", "get", "/bookings/mine", 401],
  ["AC14", "visitor", "books a seat", "post", "/bookings", 401],
  ["AC14", "visitor", "cancels Asha's booking", "delete", "/bookings/BOOKING", 401],
  ["AC15", "ravi", "cancels Asha's booking", "delete", "/bookings/BOOKING", 404],
  ["AC15", "asha", "cancels her own booking", "delete", "/bookings/BOOKING", 200],
  ["AC15", "lead", "cancels Asha's booking as admin", "delete", "/bookings/BOOKING", 200],
  ["AC16", "asha", "lists batch 2's bookings", "get", "/admin/batches/2/bookings", 403],
  ["AC16", "ravi", "lists batch 2's bookings", "get", "/admin/batches/2/bookings", 403],
  ["AC16", "lead", "lists batch 2's bookings", "get", "/admin/batches/2/bookings", 200],
];

for (const [ac, who, what, method, path, status] of MATRIX) {
  test(`${ac} matrix: ${who} ${what} -> ${status}`, async () => {
    const w = await world();
    let call = request(w.app)[method](path.replace("BOOKING", w.ashaBooking)).set(w.people[who]);
    if (method === "post") call = call.send({ batch_id: 1 });
    const res = await call;
    assert.equal(res.status, status, JSON.stringify(res.body));
  });
}

test("AC11 and AC15: Ravi's list never shows Asha's booking, and his attempt changed nothing", async () => {
  const w = await world();
  await request(w.app).delete(`/bookings/${w.ashaBooking}`).set(w.people.ravi);
  const ravi = await request(w.app).get("/bookings/mine").set(w.people.ravi);
  const asha = await request(w.app).get("/bookings/mine").set(w.people.asha);
  assert.deepEqual(ravi.body, []);
  assert.deepEqual(asha.body.map((b) => b.id), [w.ashaBooking]);
});
