# Junior-final starter: the booking app

This is the booking API as it stands at the end of Engineer Journey: Junior Developer Projects. It is the starting point for Engineer Journey: Mid Developer Projects. If you finished the Junior course with your own app and its tests pass, keep yours. If your copy is missing or its tests do not pass, start from this one.

It has the API with login, roles and ownership checks, the spec with acceptance criteria AC1 to AC16, 38 tests, and the GitHub Actions workflow from the Junior course. The React app (`booking-ui`) is not included, because the Mid course works on the API only.

## Node versions

The API needs Node 22 or later (its SQLite driver, better-sqlite3 13.2.0, asks for it). This starter was checked from a clean clone on Node 23.11.0.

## Make it your own repository

Copy this folder to where you keep your projects, then turn it into a git repository:

```text
cd junior-developer-final
git init
git add .
git commit -m "Junior final: booking API with 38 tests"
```

Push it to a new repository of your own on GitHub if you want the workflow in `.github/workflows/ci.yml` to run. It runs the API tests and `node ac-coverage.js` on every push. The Junior course's UI job is left out of it, because this starter has no `booking-ui` folder.

## Install and test

```text
cd booking-api
npm ci
npm test
```

At the end of the test run you should see these two lines (with other lines between them):

```text
ℹ tests 38
ℹ pass 38
```

Then check that every acceptance criterion in `SPEC.md` has a test:

```text
node ac-coverage.js
```

Its last line is `All 16 criteria have tests`. The tests need no server and no network: each one uses a fresh database in memory.

## Start the API

The API refuses to start without a secret for its login tokens. Make one with `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`, then:

```text
cd booking-api
JWT_SECRET=<your 64 hex characters> npm start
```

It answers on http://localhost:3000 and keeps its data in `booking.db`. `PORT` and `DB_PATH` can change both. `.env.example` lists the setting, and `.gitignore` keeps `.env`, databases and log files out of git. To make an account an admin, sign up first, then run `node make-admin.js <email>`.

## What is in booking-api

`server.js` starts the API. `app.js` has the routes, `auth.js` sign-up, login and roles, `db.js` and `schema.sql` the SQLite database with its practice data. `SPEC.md` lists the rules, and `ac-coverage.js` shows that each one has a test. `support/helpers.js` holds the test set-up, and `test/` holds the 38 tests.

The race demo `race.js` from the Junior course is left out. It was written before login, so it no longer runs on this version; the Junior course shows its recorded output instead.

## Practice only

This is practice code with made-up data: made-up learners, made-up batches and made-up prices. Never put real learner data, real passwords or a real secret into it.
