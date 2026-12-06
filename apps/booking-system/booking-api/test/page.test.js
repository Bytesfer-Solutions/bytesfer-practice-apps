// The booking page is served by the API, with the same security headers (AC49)
import assert from "node:assert/strict";
import { test } from "node:test";
import request from "supertest";
import { makeApp } from "../support/helpers.js";

test("AC49: GET / serves the booking page, and /app.js its script, under the API's security headers", async () => {
  const { app } = makeApp();
  const page = await request(app).get("/");
  assert.equal(page.status, 200);
  assert.match(page.headers["content-type"], /text\/html/);
  assert.match(page.text, /<title>Bytesfer Solutions: book a batch<\/title>/);
  assert.match(page.headers["content-security-policy"], /script-src 'self'/); // only our own script may run
  const script = await request(app).get("/app.js");
  assert.deepEqual([script.status, /javascript/.test(script.headers["content-type"])], [200, true]);
});
