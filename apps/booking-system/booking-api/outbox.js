// The outbox: a message for the notifications worker is written in the SAME transaction as the change it reports,
// so a confirmed booking always gets its message, and a rolled-back change never does.
import crypto from "node:crypto";
import express from "express";

export function addToOutbox(db, kind, bookingId, now) {
  const facts = db.prepare(`
    SELECT k.id AS booking_id, k.learner_email AS email, c.title AS course_title, b.starts_on, b.place
    FROM bookings k JOIN batches b ON b.id = k.batch_id JOIN courses c ON c.id = b.course_id WHERE k.id = ?`).get(bookingId);
  db.prepare("INSERT INTO outbox (kind, payload, created_at) VALUES (?, ?, ?)").run(kind, JSON.stringify(facts), now().toISOString());
}

// Only the notifications worker may read the outbox: it proves itself with the internal token.
export function outboxRoutes(db, { internalToken, now, ApiError }) {
  const router = express.Router();
  const expected = Buffer.from(`Bearer ${internalToken}`);
  router.use((req, res, next) => {
    const given = Buffer.from(req.get("Authorization") ?? "");
    if (given.length !== expected.length || !crypto.timingSafeEqual(given, expected)) throw new ApiError(404, "not_found", "No such route");
    next();
  });
  router.get("/outbox", (req, res) => {
    const limit = Math.min(Number(req.query.limit) || 10, 50);
    const rows = db.prepare("SELECT id, kind, payload, attempts FROM outbox WHERE sent_at IS NULL ORDER BY id LIMIT ?").all(limit);
    res.json(rows.map((r) => ({ ...r, payload: JSON.parse(r.payload) })));
  });
  router.post("/outbox/:id/sent", (req, res) => {
    const changed = db.prepare("UPDATE outbox SET sent_at = ? WHERE id = ? AND sent_at IS NULL").run(now().toISOString(), Number(req.params.id)).changes;
    res.json({ id: Number(req.params.id), marked: changed === 1 });
  });
  router.post("/outbox/:id/failed", (req, res) => {
    db.prepare("UPDATE outbox SET attempts = attempts + 1, last_error = ? WHERE id = ?").run(String(req.body?.error ?? "").slice(0, 200), Number(req.params.id));
    res.json({ id: Number(req.params.id) });
  });
  return router;
}
