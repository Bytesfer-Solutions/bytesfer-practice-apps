# Mid-final starter: the booking app

This is the booking app as it stands at the end of Engineer Journey: Mid Developer Projects. It is the starting point for Engineer Journey: Senior Developer Projects. If you finished the Mid course with your own app, you can keep yours; if your copy differs or is missing parts, start from this one.

It has two folders:

- `booking-api` is the API at release 1.4.1: bookings with login, payments through a gateway, signed webhooks, refunds, receipts, the OWASP fixes, indexes and the catalogue cache, structured logs, metrics and alerts, the incident tools, and the hotfix with its contract tests.
- `practice-gateway` is the pretend payment gateway from the Mid course, with payments and refunds. It moves no real money.

## Node versions

The API needs Node 22 or later (its SQLite driver, better-sqlite3 13.2.0, asks for it). This starter was checked from a clean clone on Node 23.11.0. The Mid lessons were run on Node 23.11.0 and Node 26.13.1.

## Install and test

```text
cd booking-api
npm ci
npm test
```

At the end of the test run you should see these two lines (with other lines between them):

```text
ℹ tests 87
ℹ pass 87
```

The tests need no servers and no network: they use an in-memory database, and the contract tests start the practice gateway themselves on a free port. Keep the two folders side by side, because the tests load `../practice-gateway/gateway.js`.

## Run the gateway and the API

Use two terminals. The keys below are the practice keys from the Mid course. They are test keys for the practice gateway only, never real ones.

Terminal 1, the practice gateway on port 4010:

```text
cd practice-gateway
GATEWAY_SECRET_KEY=sk_test_practice_123 GATEWAY_WEBHOOK_SECRET=whsec_practice_456 node gateway.js
```

Terminal 2, the API on port 3000. Make your own JWT secret first with `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`:

```text
cd booking-api
JWT_SECRET=<your 64 hex characters> APP_ENV=development GATEWAY_URL=http://127.0.0.1:4010 GATEWAY_SECRET_KEY=sk_test_practice_123 GATEWAY_WEBHOOK_SECRET=whsec_practice_456 npm start
```

The API refuses to start without these settings, and it refuses a live key (`sk_live_...`) outside production. `.env.example` lists every setting; `PORT`, `DB_PATH`, `PUBLIC_URL` (where the gateway sends webhooks, by default `http://127.0.0.1:<PORT>`), `METRICS_TOKEN`, `ALERT_CHECK_SECONDS` and `CATALOGUE_CACHE_SECONDS` are optional. If you change the API's port, set `PORT` and keep `PUBLIC_URL` on the same port.

## One paid booking with curl

```text
curl -s -X POST http://127.0.0.1:3000/auth/signup -H "Content-Type: application/json" -d '{"email":"asha@example.com","name":"Asha Rao","password":"practice-pass-123"}'
curl -s -X POST http://127.0.0.1:3000/auth/login -H "Content-Type: application/json" -d '{"email":"asha@example.com","password":"practice-pass-123"}'
```

Copy the `token` from the login answer, then book batch 1 (Node.js, Bengaluru, a paid batch):

```text
curl -s -X POST http://127.0.0.1:3000/bookings -H "Content-Type: application/json" -H "Authorization: Bearer <token>" -d '{"batch_id":1}'
```

The answer has `"status":"pending_payment"` and a `payment` with its `id` (for example `pay_0001`), `"amount_paise":149900` and a `pay_url`. Open the `pay_url` in a browser and press "Pay with the test card", or settle it without a browser:

```text
curl -s -X POST http://127.0.0.1:4010/test/payments/pay_0001/succeed
curl -s http://127.0.0.1:3000/bookings/1 -H "Authorization: Bearer <token>"
```

The gateway sends a signed webhook to the API, and the booking is now `"status":"booked"` with `"payment_status":"succeeded"`. `GET /bookings/1/receipt` with the same token shows the receipt for ₹1,499.00.

## What is in booking-api

- `server.js` starts the API from the settings checked in `config.js`. `app.js` has the routes, `auth.js` sign-up, login and roles, `webhooks.js` the gateway's notifications, `refunds.js` refunds, `gateway-client.js` the calls to the gateway.
- `db.js`, `schema.sql` and `migrations.js` (versions 1 to 5) build and upgrade the SQLite database.
- `observe.js` and `alerts.js` give logs, metrics and alerts; `cache.js` the catalogue cache.
- `SPEC.md` lists the rules (AC1 to AC47); `node ac-coverage.js` shows each one has a test.
- Scripts from the courses: `make-admin.js`, `owasp-probe.js`, `seed-big.js`, `explain.js`, `traffic.js`, `logq.js`, `repro.js` and `incident-summary.js`.
- `support/helpers.js` holds the test set-up, with a strict fake gateway; `test/` holds the 87 tests.

The Junior course's race demo `race.js` is left out: it was written before login and no longer runs on this version.

## Practice only

This is practice code with made-up data: made-up learners, made-up batches and a pretend payment gateway. Never put real card details, real learner data or a real gateway key into it.
