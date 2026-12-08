// The booking API (see SPEC.md). createApp(db) so tests can pass their own database.
import express from "express";
import { z } from "zod";
import { authRoutes, requireAuth, requireRole } from "./auth.js";

export class ApiError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

// The learner now comes from the login token, never from the body.
const BookingBody = z.object({ batch_id: z.number().int().positive() });

const BATCH_SQL = `
  SELECT b.id, b.course_id, b.starts_on, b.place, b.seats,
         b.seats - (SELECT COUNT(*) FROM bookings k WHERE k.batch_id = b.id AND k.status = 'booked') AS seats_left
  FROM batches b`;

function wholeId(raw, what) {
  const id = Number(raw);
  if (!Number.isInteger(id) || id < 1) throw new ApiError(400, "bad_id", `A ${what} id is a whole number like 3`);
  return id;
}

export function createApp(db, { jwtSecret } = {}) {
  if (!jwtSecret || jwtSecret.length < 32) throw new Error("createApp needs a jwtSecret of at least 32 characters");
  const app = express();
  app.use(express.json());
  const loggedIn = requireAuth(jwtSecret, ApiError, db);
  const adminOnly = requireRole("admin", ApiError);

  app.use("/auth", authRoutes(db, jwtSecret, ApiError));

  app.get("/health", (req, res) => {
    res.json({ status: "ok" });
  });

  app.get("/courses", (req, res) => {
    res.json(db.prepare("SELECT id, title, price_inr FROM courses ORDER BY title").all());
  });

  app.get("/courses/:id/batches", (req, res) => {
    const course = db.prepare("SELECT id FROM courses WHERE id = ?").get(req.params.id);
    if (!course) throw new ApiError(404, "not_found", `No course ${req.params.id}`);
    res.json(db.prepare(`${BATCH_SQL} WHERE b.course_id = ? ORDER BY b.starts_on`).all(req.params.id));
  });

  app.get("/batches/:id", (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id < 1) {
      throw new ApiError(400, "bad_id", "A batch id is a whole number like 3");
    }
    const batch = db.prepare(`
      SELECT x.*, c.title AS course_title FROM (${BATCH_SQL} WHERE b.id = ?) x
      JOIN courses c ON c.id = x.course_id`).get(id);
    if (!batch) throw new ApiError(404, "not_found", `No batch ${id}`);
    res.json(batch);
  });

  app.post("/bookings", loggedIn, (req, res) => {
    const input = BookingBody.safeParse(req.body ?? {});
    if (!input.success) {
      const issue = input.error.issues[0];
      throw new ApiError(400, "invalid", `${issue.path.join(".") || "body"}: ${issue.message}`);
    }
    const { batch_id } = input.data;
    const email = req.user.email;
    // Check and insert in ONE transaction: no other booking can slip in between.
    const book = db.transaction(() => {
      const batch = db.prepare(`${BATCH_SQL} WHERE b.id = ?`).get(batch_id);
      if (!batch) throw new ApiError(404, "not_found", `No batch ${batch_id}`);
      const mine = db.prepare("SELECT id FROM bookings WHERE batch_id = ? AND learner_email = ? AND status = 'booked'")
        .get(batch_id, email);
      if (mine) throw new ApiError(409, "already_booked", `You already have a seat in batch ${batch_id}`);
      if (batch.seats_left <= 0) throw new ApiError(409, "full", `Batch ${batch_id} is full`);
      const { lastInsertRowid } = db.prepare(
        "INSERT INTO bookings (batch_id, learner_email, status, created_at) VALUES (?, ?, 'booked', ?)")
        .run(batch_id, email, new Date().toISOString());
      return db.prepare("SELECT * FROM bookings WHERE id = ?").get(lastInsertRowid);
    });
    res.status(201).json(book.immediate());
  });

  app.get("/bookings/mine", loggedIn, (req, res) => {
    res.json(db.prepare(`
      SELECT k.id, k.batch_id, c.title AS course_title, b.starts_on, b.place, k.created_at
      FROM bookings k JOIN batches b ON b.id = k.batch_id JOIN courses c ON c.id = b.course_id
      WHERE k.learner_email = ? AND k.status = 'booked'
      ORDER BY b.starts_on`).all(req.user.email));
  });

  app.delete("/bookings/:id", loggedIn, (req, res) => {
    const id = wholeId(req.params.id, "booking");
    const booking = db.prepare("SELECT * FROM bookings WHERE id = ?").get(id);
    const allowed = booking && (booking.learner_email === req.user.email || req.user.role === "admin");
    // Someone else's booking looks exactly like a missing one.
    if (!allowed) throw new ApiError(404, "not_found", `No booking ${id}`);
    if (booking.status === "cancelled") throw new ApiError(409, "already_cancelled", `Booking ${id} is already cancelled`);
    db.prepare("UPDATE bookings SET status = 'cancelled' WHERE id = ?").run(id);
    res.json({ ...booking, status: "cancelled" });
  });

  app.get("/admin/batches/:id/bookings", loggedIn, adminOnly, (req, res) => {
    const id = wholeId(req.params.id, "batch");
    res.json(db.prepare(
      "SELECT id, learner_email, status, created_at FROM bookings WHERE batch_id = ? ORDER BY id").all(id));
  });

  app.use((req, res) => {
    res.status(404).json({ error: { code: "not_found", message: `No route ${req.method} ${req.path}` } });
  });

  app.use((err, req, res, next) => {
    if (err instanceof ApiError) {
      return res.status(err.status).json({ error: { code: err.code, message: err.message } });
    }
    if (err.type === "entity.parse.failed") {
      return res.status(400).json({ error: { code: "bad_json", message: "The body is not valid JSON" } });
    }
    console.error(err.name, err.message);
    res.status(500).json({ error: { code: "internal", message: "Something went wrong" } });
  });

  return app;
}
