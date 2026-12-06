// Sign-up, login, protected routes, ownership and roles (AC12 to AC16)
import assert from "node:assert/strict";
import { test } from "node:test";
import jwt from "jsonwebtoken";
import request from "supertest";
import { loginAs, makeApp } from "../support/helpers.js";

const ASHA = { email: "asha@example.com", name: "Asha Rao", password: "practice-pass-123" };

test("AC12: sign-up creates a learner and never returns the password or its hash", async () => {
  const { app } = makeApp();
  const res = await request(app).post("/auth/signup").send(ASHA);
  assert.equal(res.status, 201);
  assert.deepEqual(Object.keys(res.body).sort(), ["email", "id", "name", "role"]);
  assert.equal(res.body.role, "learner");
  const short = await request(app).post("/auth/signup").send({ ...ASHA, email: "ravi@example.com", password: "short" });
  assert.deepEqual([short.status, short.body.error.code], [400, "invalid"]);
});

test("AC13: login gives a token; a wrong password and an unknown email get the same answer", async () => {
  const { app } = makeApp();
  await request(app).post("/auth/signup").send(ASHA);
  const ok = await request(app).post("/auth/login").send({ email: ASHA.email, password: ASHA.password });
  assert.equal(ok.status, 200);
  assert.equal(jwt.decode(ok.body.token).email, "asha@example.com");
  const wrong = await request(app).post("/auth/login").send({ email: ASHA.email, password: "not-her-password" });
  const unknown = await request(app).post("/auth/login").send({ email: "nobody@example.com", password: "not-her-password" });
  assert.deepEqual([wrong.status, wrong.body], [401, unknown.body]);
});

test("AC14: protected routes refuse a missing, broken or foreign token", async () => {
  const { app } = makeApp();
  const foreign = jwt.sign({ sub: 1, email: "asha@example.com", role: "admin" }, "some-other-secret-that-is-long-enough!!");
  for (const header of [{}, { Authorization: "Bearer not-a-token" }, { Authorization: `Bearer ${foreign}` }]) {
    const res = await request(app).get("/bookings/mine").set(header);
    assert.deepEqual([res.status, res.body.error.code], [401, "login_required"], JSON.stringify(header));
  }
});

test("AC15: a learner cannot cancel another learner's booking; it looks like it does not exist", async () => {
  const ctx = makeApp();
  const asha = await loginAs(ctx, "asha@example.com");
  const ravi = await loginAs(ctx, "ravi@example.com");
  const { body } = await request(ctx.app).post("/bookings").set(asha).send({ batch_id: 2 });
  const res = await request(ctx.app).delete(`/bookings/${body.id}`).set(ravi);
  assert.deepEqual([res.status, res.body.error.message], [404, `No booking ${body.id}`]);
  const mine = await request(ctx.app).get("/bookings/mine").set(asha);
  assert.deepEqual(mine.body.map((b) => b.id), [body.id]);
});

test("AC16: only an admin can list a batch's bookings", async () => {
  const ctx = makeApp();
  const asha = await loginAs(ctx, "asha@example.com");
  const lead = await loginAs(ctx, "lead@example.com", "admin");
  await request(ctx.app).post("/bookings").set(asha).send({ batch_id: 2 });
  const learner = await request(ctx.app).get("/admin/batches/2/bookings").set(asha);
  const admin = await request(ctx.app).get("/admin/batches/2/bookings").set(lead);
  assert.deepEqual([learner.status, learner.body.error.code], [403, "forbidden"]);
  assert.deepEqual(admin.body.map((b) => [b.learner_email, b.status]), [["asha@example.com", "pending_payment"]]);
});

test("AC9: passwords and tokens never reach the logs", async (t) => {
  const lines = [];
  for (const name of ["log", "info", "warn", "error"]) {
    t.mock.method(console, name, (...args) => lines.push(args.join(" ")));
  }
  const { app } = makeApp();
  await request(app).post("/auth/signup").send(ASHA);
  const login = await request(app).post("/auth/login").send({ email: ASHA.email, password: ASHA.password });
  await request(app).post("/auth/login").send({ email: ASHA.email, password: "wrong-password-1" });
  await request(app).post("/auth/login").set("Content-Type", "application/json").send(`{"email": "a@b.co", "password": "${ASHA.password}"`);
  const all = lines.join("\n");
  assert.ok(!all.includes(ASHA.password) && !all.includes(login.body.token) && !all.includes("wrong-password-1"));
});
