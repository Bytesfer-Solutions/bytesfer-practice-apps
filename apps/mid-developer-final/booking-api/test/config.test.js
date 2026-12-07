// AC31: test keys outside production, live keys only in production (Project 1 part 3)
import assert from "node:assert/strict";
import { test } from "node:test";
import { loadConfig } from "../config.js";

const BASE = { JWT_SECRET: "test-only-secret-never-used-in-production", GATEWAY_WEBHOOK_SECRET: "whsec_test_only" };

test("AC31: development and staging accept test keys", () => {
  for (const APP_ENV of ["development", "staging"]) {
    const config = loadConfig({ ...BASE, APP_ENV, GATEWAY_SECRET_KEY: "sk_test_practice_123" });
    assert.deepEqual([config.appEnv, config.problems], [APP_ENV, []]);
  }
});

test("AC31: staging refuses a live key", () => {
  const config = loadConfig({ ...BASE, APP_ENV: "staging", GATEWAY_SECRET_KEY: "sk_live_not_a_real_key" });
  assert.deepEqual(config.problems, ["staging must never use a live gateway key: real money would move"]);
});

test("AC31: production refuses a test key", () => {
  const config = loadConfig({ ...BASE, APP_ENV: "production", GATEWAY_SECRET_KEY: "sk_test_practice_123" });
  assert.deepEqual(config.problems, ["production must use a live gateway key (sk_live_...)"]);
});
