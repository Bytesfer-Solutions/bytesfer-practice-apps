// Shared test set-up: a fresh app and database, and logged-in users.
import request from "supertest";
import { createApp } from "../app.js";
import { openDb } from "../db.js";

export const TEST_SECRET = "test-only-secret-never-used-in-production"; // tests only

export function makeApp() {
  const db = openDb();
  return { db, app: createApp(db, { jwtSecret: TEST_SECRET }) };
}

// Signs up (and, for "admin", promotes) a user, logs in, and returns the Authorization header.
export async function loginAs({ app, db }, email, role = "learner") {
  await request(app).post("/auth/signup").send({ email, name: email.split("@")[0], password: "practice-pass-123" });
  if (role === "admin") db.prepare("UPDATE users SET role = 'admin' WHERE email = ?").run(email);
  const res = await request(app).post("/auth/login").send({ email, password: "practice-pass-123" });
  return { Authorization: `Bearer ${res.body.token}` };
}
