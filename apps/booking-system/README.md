# Bytesfer practice booking system (release 1.6.0)

A practice app for the Engineer Journey courses: book course batches, pay at a practice payment gateway (no real money), and get booking emails from a notifications worker. Everything runs on your own computer. All data is made up.

| Folder | What it is | Port |
|---|---|---|
| `booking-api` | The booking API (Node.js, Express, SQLite) and a minimal booking page, with its tests | 3000 |
| `practice-gateway` | A practice payment gateway: payments, refunds, signed webhooks | 4010 |
| `notifications` | A worker that sends booking emails from the API's outbox to a mail file | none |

## Run it
You need Node.js 23 or later.

1. **Tests:** `cd booking-api && npm ci && npm test` (91 tests).
2. **Gateway:** in a new terminal, `cd practice-gateway` and run
   `GATEWAY_SECRET_KEY=sk_test_practice_123 GATEWAY_WEBHOOK_SECRET=whsec_practice_456 node gateway.js`
3. **API:** in `booking-api`, copy `.env.example` to `.env`, fill in `JWT_SECRET` (32 characters or more), set `GATEWAY_SECRET_KEY=sk_test_practice_123`, `GATEWAY_WEBHOOK_SECRET=whsec_practice_456` and an `INTERNAL_TOKEN` of your choice, then run `node --env-file=.env server.js`.
4. **Worker:** in a new terminal, `cd notifications` and run
   `BOOKING_API_URL=http://localhost:3000 INTERNAL_TOKEN=<the same token> MAIL_FILE=mail.jsonl node worker.js`
5. **The booking page:** open http://localhost:3000/ in your browser: sign up, log in, book a batch, see and cancel your bookings.
6. **A practice day:** in `booking-api`, `node traffic.js morning http://localhost:3000 http://127.0.0.1:4010`. Booking emails appear in `notifications/mail.jsonl`.

The gateway keeps its payments in memory: keep it running for the whole practice day, because after a restart it starts its payment ids again from `pay_0001`.

## Practice switches
- `CRASH_AFTER_SEND=1` on the worker: it stops right after writing a mail, before telling the API it was sent (used to see "at least once" delivery).

Only use these values for practice. Never put real payment keys or real people's data in this app.
