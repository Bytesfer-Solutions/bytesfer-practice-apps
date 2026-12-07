# Booking API: spec at release 1.4.2 (end of Mid Developer Projects)

Learners book a seat in a batch of a course and pay for paid courses through a payment gateway.
Practice data; prices may differ from the live catalogue. Each line below has at least one test
named after it (check with `node ac-coverage.js`).

## Catalogue
AC1: GET /courses lists every course with id, title and price_inr, sorted by title.
AC2: GET /courses/:id/batches lists the course's batches by start date, each with seats and seats_left.
AC3: an unknown course answers 404 with code "not_found".
AC10: GET /batches/:id gives one batch with its course title and seats_left; unknown is 404, a bad id 400 "bad_id".

## Bookings (logged in)
AC4: POST /bookings {"batch_id"} books one seat for the logged-in learner: 201 with the booking ("pending_payment" for a paid course, "booked" for a free one).
AC5: a missing or invalid batch_id answers 400 with code "invalid" and books nothing.
AC6: a full batch answers 409 "full"; the last seat can be booked exactly once, even at the same moment.
AC7: a learner cannot book the same batch twice while it is held or booked: 409 "already_booked"; one email (any letter case) is one account.
AC8: cancelling frees the seat; cancelling again answers 409 "already_cancelled".
AC11: GET /bookings/mine lists the learner's own held and booked bookings, earliest batch first.

## Accounts and permissions
AC12: sign-up creates a learner and never returns the password or its hash.
AC13: login gives a token; a wrong password and an unknown email get the same answer.
AC14: protected routes refuse a missing, broken or foreign token, and a deleted account's token, with 401.
AC15: another learner's booking looks exactly like a missing one (404).
AC16: only an admin can list a batch's bookings (403 otherwise), and a role change counts at once.

## Payments (Project 1)
AC17: the amount comes from the course price on the server (paise), never from the request.
AC18: when the gateway is down, the learner gets 502 "payment_unavailable" and no seat is held.
AC19: a free course is booked at once, without the gateway.
AC20: a held seat waits 15 minutes for its payment, then becomes "payment_failed" and is free again.
AC21: a signed payment.succeeded confirms the booking.
AC22: a wrong signature or a timestamp older than 5 minutes changes nothing (400 "bad_signature").
AC23: the same event delivered twice is applied once.
AC24: payment.failed frees the seat.
AC25: money that arrives after the hold expired is flagged for a refund, not booked.
AC26: GET /bookings/:id shows the owner the booking and payment status from the server.
AC27: cancelling a paid booking asks the gateway for one full refund.
AC28: the gateway's refund.succeeded finishes the refund, once.
AC29: if the gateway is down, the refund is queued for POST /admin/refunds/run and still sent only once.
AC30: a late payment flagged for a refund is refunded by the refund run.
AC31: development and staging run on test keys only; production runs on live keys only.
AC32: GET /bookings/:id/receipt shows a finished payment's receipt in rupees to its owner only.

## Security, performance and observability (Project 2)
AC33: responses carry security headers and do not name the framework.
AC34: after 5 wrong passwords for one email from one address, logins for it wait (429); others are not blocked.
AC35: an unknown email takes as long as a wrong password.
AC36: a body over 20 kB gets 413 "body_too_large", not a 500.
AC37: failed and blocked logins are logged as security events with a request id, never with the password.
AC38: the hot queries use indexes, not full scans of bookings.
AC39: the catalogue is cached for 5 seconds and emptied when a booking changes seats.
AC40: the refund run's query uses the partial index payments_to_refund (migration 5).
AC41: every request writes one JSON log line with its request id, route pattern, status and time; never a secret.
AC42: GET /metrics counts requests per route pattern, and only with the metrics token.
AC43: alerts fire once above 5% server errors (with at least 20 requests) or a 95th percentile over 500 ms, and resolve once.
AC44: real 502s from a gateway outage reach the monitor and fire the alert.

## Gateway contract (Project 3)
AC45: the real gateway client and the fake both create a payment for exactly the amount asked, and refuse an amount that is not whole paise of at least 100.
AC46: through the whole app, a paid booking with the real client gets a payment link.
AC47: the real client and the fake both give a pending refund for a paid payment, and refuse a refund without a whole amount.

## Everywhere
AC9: every error is {"error": {"code", "message"}}; unknown routes 404; bad JSON 400. Passwords and tokens are never logged.
