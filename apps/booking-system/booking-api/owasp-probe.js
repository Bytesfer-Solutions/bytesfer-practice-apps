// A quick OWASP pass on our own app, in memory (no server, no network).
import request from "supertest";
import { loginAs, makeApp } from "./support/helpers.js";

const ctx = makeApp();
const api = () => request(ctx.app);
const asha = await loginAs(ctx, "asha@example.com");

const h = (await api().get("/health")).headers;
console.log("A05 headers:", JSON.stringify({ "x-powered-by": h["x-powered-by"] ?? null, "x-content-type-options": h["x-content-type-options"] ?? null, "content-security-policy": h["content-security-policy"] ? "set" : null }));

const codes = [];
for (let i = 0; i < 20; i++) codes.push((await api().post("/auth/login").send({ email: "asha@example.com", password: `guess-${i}` })).status);
console.log("A07 20 wrong passwords:", [...new Set(codes)].join(","));

const fresh = makeApp(); // timing on a fresh app, so the guesses above do not get in the way
await loginAs(fresh, "asha@example.com");
async function time(email) {
  const start = process.hrtime.bigint();
  for (let i = 0; i < 4; i++) await request(fresh.app).post("/auth/login").send({ email, password: "wrong-password-1" });
  return Number(process.hrtime.bigint() - start) / 1e6 / 4;
}
console.log(`A07 login time: existing email ${(await time("asha@example.com")).toFixed(1)} ms, unknown email ${(await time("nobody@example.com")).toFixed(1)} ms`);

const bad = await api().post("/bookings").set(asha).set("Content-Type", "application/json").send('{"batch_id": 1');
console.log("A05 broken JSON:", bad.status, JSON.stringify(bad.body).slice(0, 160));

const big = await api().post("/auth/login").set("Content-Type", "application/json").send(JSON.stringify({ email: "a@b.co", password: "x".repeat(200_000) }));
console.log("A04 200 kB body:", big.status, JSON.stringify(big.body).slice(0, 120));

const sqli = await api().get("/courses/1 OR 1=1/batches");
console.log("A03 injection in a path:", sqli.status, JSON.stringify(sqli.body).slice(0, 120));

const admin = await api().get("/admin/batches/1/bookings").set(asha);
console.log("A01 learner on admin route:", admin.status);
const role = await api().post("/auth/signup").send({ email: "eve@example.com", name: "Eve", password: "practice-pass-123", role: "admin" });
console.log("A01 signup with role admin:", role.status, role.body.role);
