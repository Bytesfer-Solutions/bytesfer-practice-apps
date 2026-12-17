// 1.7.0: the profile (GET, PUT, PATCH /users/me), the city migration and the admin bookings 404
import assert from "node:assert/strict";
import { test } from "node:test";
import Database from "better-sqlite3";
import request from "supertest";
import { migrate } from "../migrations.js";
import { loginAs, makeApp } from "../support/helpers.js";

const row = (ctx, email) => ctx.db.prepare("SELECT name, city FROM users WHERE email = ?").get(email);
const code = (res) => [res.status, res.body.error?.code];

test("AC50: GET /users/me returns the profile, city null at first", async () => {
  const ctx = makeApp();
  const asha = await loginAs(ctx, "asha@example.com");
  const res = await request(ctx.app).get("/users/me").set(asha);
  assert.equal(res.status, 200);
  assert.deepEqual(res.body, { id: res.body.id, email: "asha@example.com", name: "asha", city: null, role: "learner" });
  assert.equal("password_hash" in res.body, false);
});

test("AC50: GET /users/me without a token is 401 login_required", async () => {
  const ctx = makeApp();
  assert.deepEqual(code(await request(ctx.app).get("/users/me")), [401, "login_required"]);
  assert.deepEqual(code(await request(ctx.app).put("/users/me").send({ name: "Asha" })), [401, "login_required"]);
  assert.deepEqual(code(await request(ctx.app).patch("/users/me").send({ name: "Asha" })), [401, "login_required"]);
});

test("AC51: PUT replaces name and city and returns the profile", async () => {
  const ctx = makeApp();
  const asha = await loginAs(ctx, "asha@example.com");
  const res = await request(ctx.app).put("/users/me").set(asha).send({ name: "  Asha Rao  ", city: " Pune " });
  assert.equal(res.status, 200);
  assert.deepEqual([res.body.name, res.body.city, res.body.email, res.body.role], ["Asha Rao", "Pune", "asha@example.com", "learner"]);
  assert.equal((await request(ctx.app).get("/users/me").set(asha)).body.city, "Pune");
});

test("AC51: PUT with city omitted sets city to null", async () => {
  const ctx = makeApp();
  const asha = await loginAs(ctx, "asha@example.com");
  await request(ctx.app).put("/users/me").set(asha).send({ name: "Asha", city: "Pune" });
  const res = await request(ctx.app).put("/users/me").set(asha).send({ name: "Asha R" });
  assert.deepEqual([res.status, res.body.city], [200, null]);
  assert.equal(row(ctx, "asha@example.com").city, null);
});

test("AC51: PUT name too short, too long or missing is 400 invalid", async () => {
  const ctx = makeApp();
  const asha = await loginAs(ctx, "asha@example.com");
  for (const body of [{ name: "A" }, { name: " A " }, { name: "x".repeat(51) }, { city: "Pune" }, { name: 5 }]) {
    assert.deepEqual(code(await request(ctx.app).put("/users/me").set(asha).send(body)), [400, "invalid"], JSON.stringify(body));
  }
  assert.equal((await request(ctx.app).put("/users/me").set(asha).send({ name: "x".repeat(50) })).status, 200);
  assert.equal((await request(ctx.app).put("/users/me").set(asha).send({ name: "Ab" })).status, 200);
});

test("AC52: PUT with email, role or an unknown field is 400 invalid and changes nothing", async () => {
  const ctx = makeApp();
  const asha = await loginAs(ctx, "asha@example.com");
  for (const extra of [{ email: "new@example.com" }, { role: "admin" }, { id: 9 }, { nickname: "A" }]) {
    assert.deepEqual(code(await request(ctx.app).put("/users/me").set(asha).send({ name: "Changed", ...extra })), [400, "invalid"]);
  }
  assert.deepEqual(row(ctx, "asha@example.com"), { name: "asha", city: null });
  assert.equal(ctx.db.prepare("SELECT role FROM users WHERE email = ?").get("asha@example.com").role, "learner");
});

test("AC52: PATCH with email or an unknown field is 400 invalid; an empty city is 400", async () => {
  const ctx = makeApp();
  const asha = await loginAs(ctx, "asha@example.com");
  for (const body of [{ email: "new@example.com" }, { name: "Ok Name", email: "n@example.com" }, { foo: 1 }, { city: "   " }, { city: 7 }]) {
    assert.deepEqual(code(await request(ctx.app).patch("/users/me").set(asha).send(body)), [400, "invalid"], JSON.stringify(body));
  }
  assert.deepEqual(row(ctx, "asha@example.com"), { name: "asha", city: null });
});

test("AC53: PATCH name only and city only change just that field", async () => {
  const ctx = makeApp();
  const asha = await loginAs(ctx, "asha@example.com");
  let res = await request(ctx.app).patch("/users/me").set(asha).send({ city: "Pune" });
  assert.deepEqual([res.status, res.body.name, res.body.city], [200, "asha", "Pune"]);
  res = await request(ctx.app).patch("/users/me").set(asha).send({ name: "Asha Rao" });
  assert.deepEqual([res.status, res.body.name, res.body.city], [200, "Asha Rao", "Pune"]);
});

test("AC53: PATCH city null clears the city", async () => {
  const ctx = makeApp();
  const asha = await loginAs(ctx, "asha@example.com");
  await request(ctx.app).patch("/users/me").set(asha).send({ city: "Pune" });
  const res = await request(ctx.app).patch("/users/me").set(asha).send({ city: null });
  assert.deepEqual([res.status, res.body.city, res.body.name], [200, null, "asha"]);
});

test("AC53: PATCH with an empty body is 400 invalid", async () => {
  const ctx = makeApp();
  const asha = await loginAs(ctx, "asha@example.com");
  assert.deepEqual(code(await request(ctx.app).patch("/users/me").set(asha).send({})), [400, "invalid"]);
  assert.deepEqual(code(await request(ctx.app).patch("/users/me").set(asha)), [400, "invalid"]);
});

test("AC54: learner A cannot change learner B", async () => {
  const ctx = makeApp();
  const asha = await loginAs(ctx, "asha@example.com");
  await loginAs(ctx, "ravi@example.com");
  const before = row(ctx, "ravi@example.com");
  const res = await request(ctx.app).put("/users/me").set(asha).send({ name: "Hacked", city: "Nowhere", id: 2 });
  assert.equal(res.status, 400);
  await request(ctx.app).put("/users/me").set(asha).send({ name: "Asha Rao", city: "Pune" });
  await request(ctx.app).patch("/users/me").set(asha).send({ name: "Asha Two" });
  assert.deepEqual(row(ctx, "ravi@example.com"), before);
  assert.deepEqual(row(ctx, "asha@example.com"), { name: "Asha Two", city: "Pune" });
});

test("AC55: migration 7 adds users.city once and can run again", () => {
  const db = new Database(":memory:");
  db.exec("CREATE TABLE users (id INTEGER PRIMARY KEY, email TEXT NOT NULL UNIQUE, name TEXT NOT NULL, password_hash TEXT NOT NULL, role TEXT NOT NULL, created_at TEXT NOT NULL)");
  db.exec("CREATE TABLE batches (id INTEGER PRIMARY KEY); CREATE TABLE bookings (id INTEGER PRIMARY KEY, batch_id INTEGER, learner_email TEXT, status TEXT, created_at TEXT)");
  db.pragma("user_version = 6"); // a 1.6.0 database
  db.prepare("INSERT INTO users VALUES (1, 'a@example.com', 'Asha', 'h', 'learner', 'now')").run();
  migrate(db);
  const cities = () => db.prepare("PRAGMA table_info(users)").all().filter((c) => c.name === "city").length;
  assert.equal(cities(), 1);
  assert.equal(db.pragma("user_version", { simple: true }), 7);
  assert.equal(db.prepare("SELECT city FROM users WHERE id = 1").get().city, null);
  migrate(db);
  db.pragma("user_version = 6"); // even if the version marker is lost, the column is not added twice
  migrate(db);
  assert.equal(cities(), 1);
});

test("AC56: an unknown batch is 404 for an admin; a known empty batch is 200 []", async () => {
  const ctx = makeApp();
  const lead = await loginAs(ctx, "lead@example.com", "admin");
  const missing = await request(ctx.app).get("/admin/batches/999/bookings").set(lead);
  assert.deepEqual([missing.status, missing.body.error.code, missing.body.error.message], [404, "not_found", "No batch 999"]);
  const empty = await request(ctx.app).get("/admin/batches/2/bookings").set(lead);
  assert.deepEqual([empty.status, empty.body], [200, []]);
});
