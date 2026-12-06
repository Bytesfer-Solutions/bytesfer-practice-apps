// Payment notifications from the gateway: verify the signature, then apply each event exactly once.
import crypto from "node:crypto";
import { addToOutbox } from "./outbox.js";

const TOLERANCE_SECONDS = 300; // a signed event older than 5 minutes is treated as a replay

// header: "t=<unix seconds>,v1=<hex HMAC-SHA256 of `${t}.${rawBody}`>"
export function verifySignature(rawBody, header, secret, nowSeconds) {
  const parts = Object.fromEntries((header ?? "").split(",").map((p) => p.split("=")));
  const t = Number(parts.t);
  if (!Number.isInteger(t) || !parts.v1) return "malformed";
  if (Math.abs(nowSeconds - t) > TOLERANCE_SECONDS) return "too_old";
  const expected = crypto.createHmac("sha256", secret).update(`${t}.${rawBody}`).digest();
  const given = Buffer.from(parts.v1, "hex");
  // timingSafeEqual: comparing byte by byte with === would leak, through timing, how much of a guess was right
  if (given.length !== expected.length || !crypto.timingSafeEqual(given, expected)) return "bad_signature";
  return "ok";
}

export function webhookRoute(db, { webhookSecret, now, ApiError }) {
  return (req, res) => {
    const verdict = verifySignature(req.rawBody ?? "", req.get("Gateway-Signature"), webhookSecret, Math.floor(now().getTime() / 1000));
    if (verdict !== "ok") throw new ApiError(400, "bad_signature", `Webhook refused: ${verdict}`);
    const event = req.body;

    const outcome = db.transaction(() => {
      // Exactly once: the event id is the key. A second delivery of the same event changes nothing.
      const seen = db.prepare("SELECT id FROM webhook_events WHERE id = ?").get(event.id);
      if (seen) return "duplicate";
      db.prepare("INSERT INTO webhook_events (id, type, received_at) VALUES (?, ?, ?)").run(event.id, event.type, now().toISOString());

      const payment = db.prepare("SELECT * FROM payments WHERE gateway_payment_id = ?").get(event.data?.payment_id);
      if (!payment) return "unknown_payment";
      if (event.data.amount !== payment.amount_paise) {
        db.prepare("UPDATE payments SET needs_review = 1 WHERE id = ?").run(payment.id);
        return "amount_mismatch";
      }
      const booking = db.prepare("SELECT * FROM bookings WHERE id = ?").get(payment.booking_id);

      if (event.type === "payment.succeeded") {
        db.prepare("UPDATE payments SET status = 'succeeded' WHERE id = ?").run(payment.id);
        if (booking.status === "pending_payment") {
          db.prepare("UPDATE bookings SET status = 'booked' WHERE id = ?").run(booking.id);
          addToOutbox(db, "booking_confirmed", booking.id, now);
          return "booked";
        }
        // Paid, but the hold had expired or the booking was cancelled: keep the money safe for a refund.
        db.prepare("UPDATE payments SET needs_refund = 1 WHERE id = ?").run(payment.id);
        return "paid_without_seat";
      }
      if (event.type === "refund.succeeded") {
        db.prepare("UPDATE payments SET status = 'refunded', refund_status = 'succeeded', needs_refund = 0 WHERE id = ?").run(payment.id);
        addToOutbox(db, "refund_completed", booking.id, now);
        return "refunded";
      }
      if (event.type === "payment.failed") {
        db.prepare("UPDATE payments SET status = 'failed' WHERE id = ?").run(payment.id);
        if (booking.status === "pending_payment") db.prepare("UPDATE bookings SET status = 'payment_failed' WHERE id = ?").run(booking.id);
        return "payment_failed";
      }
      return "ignored";
    }).immediate();

    req.log.info({ event_id: event.id, type: event.type, outcome }, "webhook");
    res.json({ received: true, outcome });
  };
}
