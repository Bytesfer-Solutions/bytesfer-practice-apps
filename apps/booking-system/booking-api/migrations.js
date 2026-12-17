// Schema changes after release 1.0, each applied once and recorded in PRAGMA user_version.
export function migrate(db) {
  const version = db.pragma("user_version", { simple: true });

  if (version < 1) {
    // Paid bookings: new statuses and a payments table. SQLite cannot change a CHECK constraint,
    // so the bookings table is rebuilt with the same rows.
    db.transaction(() => {
      db.exec(`
        CREATE TABLE bookings_new (
          id            INTEGER PRIMARY KEY,
          batch_id      INTEGER NOT NULL REFERENCES batches(id),
          learner_email TEXT NOT NULL,
          status        TEXT NOT NULL CHECK (status IN ('pending_payment', 'booked', 'payment_failed', 'cancelled')),
          created_at    TEXT NOT NULL
        );
        INSERT INTO bookings_new (id, batch_id, learner_email, status, created_at)
          SELECT id, batch_id, learner_email, status, created_at FROM bookings;
        DROP TABLE bookings;
        ALTER TABLE bookings_new RENAME TO bookings;
        -- a seat is held while payment is pending, so one learner cannot start two payments for one batch
        CREATE UNIQUE INDEX one_active_booking ON bookings (batch_id, learner_email)
          WHERE status IN ('pending_payment', 'booked');
        CREATE TABLE payments (
          id                 INTEGER PRIMARY KEY,
          booking_id         INTEGER NOT NULL UNIQUE REFERENCES bookings(id),
          gateway_payment_id TEXT UNIQUE,
          amount_paise       INTEGER NOT NULL CHECK (amount_paise > 0),
          status             TEXT NOT NULL CHECK (status IN ('created', 'succeeded', 'failed', 'refunded')),
          created_at         TEXT NOT NULL
        );
      `);
      db.pragma("user_version = 1");
    })();
  }

  if (version < 2) {
    // Webhooks: remember every event id, and flag payments that need a refund or a human look.
    db.transaction(() => {
      db.exec(`
        CREATE TABLE webhook_events (
          id          TEXT PRIMARY KEY,
          type        TEXT NOT NULL,
          received_at TEXT NOT NULL
        );
        ALTER TABLE payments ADD COLUMN needs_refund INTEGER NOT NULL DEFAULT 0;
        ALTER TABLE payments ADD COLUMN needs_review INTEGER NOT NULL DEFAULT 0;
      `);
      db.pragma("user_version = 2");
    })();
  }

  if (version < 3) {
    // Refunds: one refund per payment, tracked from request to the gateway's confirmation.
    db.transaction(() => {
      db.exec(`
        ALTER TABLE payments ADD COLUMN refund_status TEXT CHECK (refund_status IN ('requested', 'succeeded'));
        ALTER TABLE payments ADD COLUMN refund_id TEXT;
      `);
      db.pragma("user_version = 3");
    })();
  }

  if (version < 4) {
    // Indexes for the hot queries, each one chosen from EXPLAIN QUERY PLAN (Project 2 part 2).
    db.transaction(() => {
      db.exec(`
        CREATE INDEX bookings_by_batch_status ON bookings (batch_id, status);   -- seats_left per batch
        CREATE INDEX bookings_by_learner ON bookings (learner_email);           -- my bookings
        CREATE INDEX pending_by_time ON bookings (created_at) WHERE status = 'pending_payment'; -- expired holds
        CREATE INDEX batches_by_course ON batches (course_id, starts_on);      -- a course's batches, in date order
      `);
      db.pragma("user_version = 4");
    })();
  }

  if (version < 5) {
    // The refund run reads only the few payments still waiting for a refund.
    db.transaction(() => {
      db.exec("CREATE INDEX payments_to_refund ON payments (id) WHERE needs_refund = 1 AND refund_status IS NULL");
      db.pragma("user_version = 5");
    })();
  }

  if (version < 6) {
    // Messages for the notifications worker (see outbox.js).
    db.transaction(() => {
      db.exec(`
        CREATE TABLE outbox (
          id         INTEGER PRIMARY KEY,
          kind       TEXT NOT NULL CHECK (kind IN ('booking_confirmed', 'booking_cancelled', 'refund_completed')),
          payload    TEXT NOT NULL,
          created_at TEXT NOT NULL,
          sent_at    TEXT,
          attempts   INTEGER NOT NULL DEFAULT 0,
          last_error TEXT
        );
        CREATE INDEX outbox_unsent ON outbox (id) WHERE sent_at IS NULL;
      `);
      db.pragma("user_version = 6");
    })();
  }

  if (version < 7) {
    // 1.7.0: an optional city on the profile. Safe to run again: the column is added only if it is missing.
    db.transaction(() => {
      const has = db.prepare("PRAGMA table_info(users)").all().some((c) => c.name === "city");
      if (!has) db.exec("ALTER TABLE users ADD COLUMN city TEXT");
      db.pragma("user_version = 7");
    })();
  }
}
