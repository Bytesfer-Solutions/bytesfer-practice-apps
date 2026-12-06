# Booking API: spec v2 (Project 3, with login)

Learners book a seat in a batch of a course. Practice data; prices may differ from the live catalogue.
Changed from v1: bookings need a login, and the learner comes from the login token, never from the body.

## GET /courses
AC1: lists every course with id, title and price_inr, sorted by title.

## GET /courses/:id/batches
AC2: lists the course's batches by start date, each with seats and seats_left.
AC3: an unknown course answers 404 with code "not_found".

## POST /bookings  (login)
AC4: {"batch_id"} books one seat for the logged-in learner: 201 with the booking.
AC5: a missing or invalid batch_id answers 400 with code "invalid".
AC6: a full batch answers 409 "full"; the last seat can be booked exactly once.
AC7: a learner cannot book the same batch twice while booked: 409 "already_booked"; one email is one account, whatever its letter case.

## DELETE /bookings/:id  (login)
AC8: cancelling frees the seat; cancelling again answers 409 "already_cancelled".

## GET /batches/:id
AC10: one batch with seats_left and course_title; a bad id answers 400 "bad_id", an unknown id 404.

## GET /bookings/mine  (login)
AC11: the learner's own active bookings, earliest batch first.

## POST /auth/signup and POST /auth/login
AC12: sign-up {"email", "name", "password" (10 to 72 characters)} creates a learner; the answer never contains the password or its hash; a used email answers 409 "email_taken".
AC13: login answers a token valid for 1 hour; a wrong password and an unknown email get the same 401 "bad_login".

## Login, ownership and roles
AC14: routes marked (login) answer 401 "login_required" without a valid token signed by this API.
AC15: a learner can cancel only their own bookings; another learner's booking answers 404, as if it did not exist.
AC16: GET /admin/batches/:id/bookings is for admins only; a learner gets 403 "forbidden".

## Everywhere
AC9: every error is {"error": {"code", "message"}}; unknown routes 404; bad JSON 400. Passwords and tokens are never logged.
