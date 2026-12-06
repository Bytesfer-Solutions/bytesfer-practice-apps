// AC40: the refund run finds its payments through an index (the lesson's Challenge)
import assert from "node:assert/strict";
import { test } from "node:test";
import { openDb } from "../db.js";

const REFUND_RUN_SQL = "SELECT * FROM payments WHERE needs_refund = 1 AND refund_status IS NULL";

test("AC40: the refund run's query uses the partial index payments_to_refund", () => {
  const db = openDb();
  const plan = db.prepare(`EXPLAIN QUERY PLAN ${REFUND_RUN_SQL}`).all().map((row) => row.detail).join(" | ");
  assert.match(plan, /USING (COVERING )?INDEX payments_to_refund/);
});

test("AC40: the migration is recorded (version 5 or later)", () => {
  const db = openDb();
  assert.ok(db.pragma("user_version", { simple: true }) >= 5);
});
