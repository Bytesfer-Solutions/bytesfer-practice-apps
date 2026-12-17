// The booking API (see SPEC.md). createApp(db, { jwtSecret, gateway, publicUrl }): tests pass their own database, secret and gateway.
import express from "express";
import helmet from "helmet";
import { z } from "zod";
import { authRoutes, requireAuth, requireRole } from "./auth.js";
import { ttlCache } from "./cache.js";
import { createLogger, createMetrics, metricsRoute, observe } from "./observe.js";
import { addToOutbox, outboxRoutes } from "./outbox.js";
import { refundPayment } from "./refunds.js";
import { webhookRoute } from "./webhooks.js";

export class ApiError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

// The learner now comes from the login token, never from the body.
const BookingBody = z.object({ batch_id: z.number().int().positive() });

// Profile edits (1.7.0). Strict: email, role, id or any unknown field is refused. name is trimmed, then must be 2 to 50 characters.
// city is trimmed, 1 to 60 characters, or null (no city). PUT replaces both; PATCH changes only what is sent.
const Name = z.string().trim().min(2).max(50);
const City = z.string().trim().min(1).max(60).nullable();
const ProfilePut = z.strictObject({ name: Name, city: City.optional() });
const ProfilePatch = z.strictObject({ name: Name.optional(), city: City.optional() })
  .refine((v) => v.name !== undefined || v.city !== undefined, { message: "send name and/or city" });

const BATCH_SQL = `
  SELECT b.id, b.course_id, b.starts_on, b.place, b.seats,
         b.seats - (SELECT COUNT(*) FROM bookings k WHERE k.batch_id = b.id AND k.status IN ('booked', 'pending_payment')) AS seats_left
  FROM batches b`;

const HOLD_MINUTES = 15; // how long a seat waits for its payment

// A payment that was never finished must not hold a seat for ever.
function releaseExpiredHolds(db, now) {
  const cutoff = new Date(now().getTime() - HOLD_MINUTES * 60_000).toISOString();
  db.prepare("UPDATE bookings SET status = 'payment_failed' WHERE status = 'pending_payment' AND created_at < ?").run(cutoff);
}

function wholeId(raw, what) {
  const id = Number(raw);
  if (!Number.isInteger(id) || id < 1) throw new ApiError(400, "bad_id", `A ${what} id is a whole number like 3`);
  return id;
}

export function createApp(db, { jwtSecret, gateway, publicUrl, webhookSecret, now = () => new Date(), catalogueCacheSeconds = 5,
  log = createLogger(), monitor, metricsToken, internalToken } = {}) {
  if (!jwtSecret || jwtSecret.length < 32) throw new Error("createApp needs a jwtSecret of at least 32 characters");
  if (!gateway || !publicUrl || !webhookSecret) throw new Error("createApp needs a gateway client, the API's public URL and the webhook secret");
  const app = express();
  const metrics = createMetrics();
  app.use(observe({ log, metrics, monitor })); // first, so every request is counted and logged, even refused ones
  // Keep the exact bytes of each body: a webhook signature is checked against the raw text, not re-encoded JSON.
  app.use(helmet()); // security headers, and no "X-Powered-By: Express"
  app.use(express.static(new URL("./public/", import.meta.url).pathname)); // the practice booking page (1.6.0)
  app.use(express.json({ limit: "20kb", verify: (req, res, buf) => { req.rawBody = buf.toString("utf8"); } }));
  const loggedIn = requireAuth(jwtSecret, ApiError, db);
  const adminOnly = requireRole("admin", ApiError);

  app.use("/auth", authRoutes(db, jwtSecret, ApiError));
  if (internalToken) app.use("/internal", outboxRoutes(db, { internalToken, now, ApiError })); // for the notifications worker

  // No login: the gateway proves itself with the signature instead.
  app.post("/webhooks/payments", webhookRoute(db, { webhookSecret, now, ApiError }));

  app.get("/health", (req, res) => {
    res.json({ status: "ok" });
  });

  if (metricsToken) app.get("/metrics", metricsRoute(metrics, metricsToken));

  app.get("/courses", (req, res) => {
    res.json(db.prepare("SELECT id, title, price_inr FROM courses ORDER BY title").all());
  });

  // The busiest page: a few seconds old is fine here, because booking always counts the seats live.
  const catalogue = ttlCache({ seconds: catalogueCacheSeconds, now });

  app.get("/courses/:id/batches", (req, res) => {
    const cached = catalogue.get(req.params.id);
    if (cached) return res.set("X-Cache", "HIT").json(cached);
    releaseExpiredHolds(db, now);
    const course = db.prepare("SELECT id FROM courses WHERE id = ?").get(req.params.id);
    if (!course) throw new ApiError(404, "not_found", `No course ${req.params.id}`);
    const batches = db.prepare(`${BATCH_SQL} WHERE b.course_id = ? ORDER BY b.starts_on`).all(req.params.id);
    catalogue.set(req.params.id, batches);
    res.set("X-Cache", "MISS").json(batches);
  });

  app.get("/batches/:id", (req, res) => {
    releaseExpiredHolds(db, now);
    const id = wholeId(req.params.id, "batch");
    const batch = db.prepare(`
      SELECT x.*, c.title AS course_title FROM (${BATCH_SQL} WHERE b.id = ?) x
      JOIN courses c ON c.id = x.course_id`).get(id);
    if (!batch) throw new ApiError(404, "not_found", `No batch ${id}`);
    res.json(batch);
  });

  app.post("/bookings", loggedIn, async (req, res) => {
    const input = BookingBody.safeParse(req.body ?? {});
    if (!input.success) {
      const issue = input.error.issues[0];
      throw new ApiError(400, "invalid", `${issue.path.join(".") || "body"}: ${issue.message}`);
    }
    const { batch_id } = input.data;
    const email = req.user.email;
    // Check and insert in ONE transaction: no other booking can slip in between.
    const book = db.transaction(() => {
      releaseExpiredHolds(db, now);
      const batch = db.prepare(`${BATCH_SQL} WHERE b.id = ?`).get(batch_id);
      if (!batch) throw new ApiError(404, "not_found", `No batch ${batch_id}`);
      const mine = db.prepare("SELECT id FROM bookings WHERE batch_id = ? AND learner_email = ? AND status IN ('booked', 'pending_payment')")
        .get(batch_id, email);
      if (mine) throw new ApiError(409, "already_booked", `You already have a seat in batch ${batch_id}`);
      if (batch.seats_left <= 0) throw new ApiError(409, "full", `Batch ${batch_id} is full`);
      const { price_inr } = db.prepare("SELECT price_inr FROM courses WHERE id = ?").get(batch.course_id);
      const status = price_inr > 0 ? "pending_payment" : "booked"; // a paid seat is held until payment is confirmed
      const { lastInsertRowid } = db.prepare(
        "INSERT INTO bookings (batch_id, learner_email, status, created_at) VALUES (?, ?, ?, ?)")
        .run(batch_id, email, status, now().toISOString());
      if (status === "booked") addToOutbox(db, "booking_confirmed", lastInsertRowid, now);
      return { booking: db.prepare("SELECT * FROM bookings WHERE id = ?").get(lastInsertRowid), amountPaise: price_inr * 100 };
    });
    const { booking, amountPaise } = book.immediate();
    catalogue.clear(); // seats changed
    if (booking.status === "booked") return res.status(201).json(booking); // a free course needs no payment

    // Outside the transaction: never hold the database while waiting for another service.
    let payment;
    try {
      payment = await gateway.createPayment({ amountPaise, reference: `booking-${booking.id}`, notifyUrl: `${publicUrl}/webhooks/payments` });
    } catch (err) {
      req.log.warn({ booking_id: booking.id, err: err.message }, "gateway error");
      db.prepare("UPDATE bookings SET status = 'payment_failed' WHERE id = ?").run(booking.id); // frees the seat
      catalogue.clear();
      throw new ApiError(502, "payment_unavailable", "Payments are not available right now. No seat was held; please try again in a few minutes.");
    }
    db.prepare("INSERT INTO payments (booking_id, gateway_payment_id, amount_paise, status, created_at) VALUES (?, ?, ?, 'created', ?)")
      .run(booking.id, payment.id, amountPaise, new Date().toISOString());
    res.status(201).json({ ...booking, payment: { id: payment.id, amount_paise: amountPaise, pay_url: payment.pay_url } });
  });

  // The caller's own profile: the id always comes from the token, never from the URL or the body.
  const profile = (id) => db.prepare("SELECT id, email, name, city, role FROM users WHERE id = ?").get(id);
  const readProfile = (schema, body) => {
    const input = schema.safeParse(body ?? {});
    if (!input.success) {
      const issue = input.error.issues[0];
      throw new ApiError(400, "invalid", `${issue.path.join(".") || "body"}: ${issue.message}`);
    }
    return input.data;
  };

  app.get("/users/me", loggedIn, (req, res) => {
    res.json(profile(req.user.id));
  });

  app.put("/users/me", loggedIn, (req, res) => {
    const { name, city = null } = readProfile(ProfilePut, req.body);
    db.prepare("UPDATE users SET name = ?, city = ? WHERE id = ?").run(name, city, req.user.id);
    res.json(profile(req.user.id));
  });

  app.patch("/users/me", loggedIn, (req, res) => {
    const input = readProfile(ProfilePatch, req.body);
    if (input.name !== undefined) db.prepare("UPDATE users SET name = ? WHERE id = ?").run(input.name, req.user.id);
    if (input.city !== undefined) db.prepare("UPDATE users SET city = ? WHERE id = ?").run(input.city, req.user.id);
    res.json(profile(req.user.id));
  });

  app.get("/bookings/mine", loggedIn, (req, res) => {
    res.json(db.prepare(`
      SELECT k.id, k.batch_id, c.title AS course_title, b.starts_on, b.place, k.status, k.created_at
      FROM bookings k JOIN batches b ON b.id = k.batch_id JOIN courses c ON c.id = b.course_id
      WHERE k.learner_email = ? AND k.status IN ('booked', 'pending_payment')
      ORDER BY b.starts_on`).all(req.user.email));
  });

  // The screen asks this after the learner comes back from the gateway: the server, not the browser, knows the result.
  app.get("/bookings/:id", loggedIn, (req, res) => {
    const id = wholeId(req.params.id, "booking");
    const booking = db.prepare(`
      SELECT k.id, k.batch_id, k.status, p.status AS payment_status, p.amount_paise
      FROM bookings k LEFT JOIN payments p ON p.booking_id = k.id
      WHERE k.id = ? AND (k.learner_email = ? OR ? = 'admin')`).get(id, req.user.email, req.user.role);
    if (!booking) throw new ApiError(404, "not_found", `No booking ${id}`);
    res.json(booking);
  });

  const rupees = (paise) => (paise / 100).toLocaleString("en-IN", { style: "currency", currency: "INR" });

  app.get("/bookings/:id/receipt", loggedIn, (req, res) => {
    const id = wholeId(req.params.id, "booking");
    const row = db.prepare(`
      SELECT k.id, k.status, c.title, b.starts_on, b.place, p.id AS payment_row, p.gateway_payment_id, p.amount_paise, p.status AS payment_status
      FROM bookings k JOIN batches b ON b.id = k.batch_id JOIN courses c ON c.id = b.course_id
      LEFT JOIN payments p ON p.booking_id = k.id
      WHERE k.id = ? AND (k.learner_email = ? OR ? = 'admin')`).get(id, req.user.email, req.user.role);
    if (!row) throw new ApiError(404, "not_found", `No booking ${id}`);
    if (!row.payment_row) throw new ApiError(409, "no_receipt_free", "Free bookings have no receipt");
    if (!["succeeded", "refunded"].includes(row.payment_status)) throw new ApiError(409, "no_receipt_yet", "The payment is not finished yet");
    res.json({
      receipt_no: `BS-R-${String(row.payment_row).padStart(6, "0")}`,
      booking_id: row.id,
      course: row.title,
      batch: `${row.starts_on}, ${row.place}`,
      amount: rupees(row.amount_paise),
      amount_paise: row.amount_paise,
      payment_id: row.gateway_payment_id,
      status: row.payment_status === "refunded" ? "refunded" : "paid",
    });
  });

  app.delete("/bookings/:id", loggedIn, async (req, res) => {
    const id = wholeId(req.params.id, "booking");
    const booking = db.prepare("SELECT * FROM bookings WHERE id = ?").get(id);
    const allowed = booking && (booking.learner_email === req.user.email || req.user.role === "admin");
    // Someone else's booking looks exactly like a missing one.
    if (!allowed) throw new ApiError(404, "not_found", `No booking ${id}`);
    if (booking.status === "cancelled") throw new ApiError(409, "already_cancelled", `Booking ${id} is already cancelled`);
    db.transaction(() => {
      db.prepare("UPDATE bookings SET status = 'cancelled' WHERE id = ?").run(id);
      addToOutbox(db, "booking_cancelled", id, now);
    })();
    // A paid booking is refunded in full. (A payment still pending is refunded later if it ever succeeds: see the webhook.)
    const payment = db.prepare("SELECT * FROM payments WHERE booking_id = ?").get(id);
    const refund = payment?.status === "succeeded" ? await refundPayment(db, gateway, payment, req.log) : "nothing_to_refund";
    catalogue.clear();
    res.json({ ...booking, status: "cancelled", refund });
  });

  // Refund every payment that arrived without a seat (late payments, cancelled while paying).
  app.post("/admin/refunds/run", loggedIn, adminOnly, async (req, res) => {
    const due = db.prepare("SELECT * FROM payments WHERE needs_refund = 1 AND refund_status IS NULL").all();
    const results = [];
    for (const payment of due) results.push({ payment: payment.gateway_payment_id, outcome: await refundPayment(db, gateway, payment, req.log) });
    res.json({ checked: due.length, results });
  });

  app.get("/admin/batches/:id/bookings", loggedIn, adminOnly, (req, res) => {
    const id = wholeId(req.params.id, "batch");
    if (!db.prepare("SELECT id FROM batches WHERE id = ?").get(id)) throw new ApiError(404, "not_found", `No batch ${id}`);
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
    if (err.type === "entity.too.large") {
      return res.status(413).json({ error: { code: "body_too_large", message: "The request body is too large" } });
    }
    if (err.type === "entity.parse.failed") {
      // err.body holds the raw text, which may contain a password: never log it.
      return res.status(400).json({ error: { code: "bad_json", message: "The body is not valid JSON" } });
    }
    req.log.error({ err: { name: err.name, message: err.message } }, "unhandled error"); // no bodies, no headers
    res.status(500).json({ error: { code: "internal", message: "Something went wrong" } });
  });

  return app;
}
