CREATE TABLE courses (
  id        TEXT PRIMARY KEY,
  title     TEXT NOT NULL,
  price_inr INTEGER NOT NULL CHECK (price_inr >= 0)
);

CREATE TABLE batches (
  id        INTEGER PRIMARY KEY,
  course_id TEXT NOT NULL REFERENCES courses(id),
  starts_on TEXT NOT NULL,
  place     TEXT NOT NULL,
  seats     INTEGER NOT NULL CHECK (seats > 0)
);

CREATE TABLE bookings (
  id            INTEGER PRIMARY KEY,
  batch_id      INTEGER NOT NULL REFERENCES batches(id),
  learner_email TEXT NOT NULL,
  status        TEXT NOT NULL CHECK (status IN ('booked', 'cancelled')),
  created_at    TEXT NOT NULL
);

-- one active booking per learner per batch
CREATE UNIQUE INDEX one_active_booking ON bookings (batch_id, learner_email) WHERE status = 'booked';
