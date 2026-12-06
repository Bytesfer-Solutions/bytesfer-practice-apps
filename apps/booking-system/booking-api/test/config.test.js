// Keys per environment (AC31)
import assert from "node:assert/strict";
import { test } from "node:test";
import { loadConfig } from "../config.js";

const base = { JWT_SECRET: "x".repeat(32), GATEWAY_WEBHOOK_SECRET: "whsec_x" };

test("AC31: development and staging run on test keys", () => {
  for (const APP_ENV of ["development", "staging"]) {
    assert.deepEqual(loadConfig({ ...base, APP_ENV, GATEWAY_SECRET_KEY: "sk_test_1" }).problems, []);
  }
});

test("AC31: a live key outside production is refused", () => {
  assert.deepEqual(loadConfig({ ...base, APP_ENV: "staging", GATEWAY_SECRET_KEY: "sk_live_1" }).problems,
    ["staging must never use a live gateway key: real money would move"]);
});

test("AC31: production refuses a test key", () => {
  assert.deepEqual(loadConfig({ ...base, APP_ENV: "production", GATEWAY_SECRET_KEY: "sk_test_1" }).problems,
    ["production must use a live gateway key (sk_live_...)"]);
});
