# Bytesfer practice apps

Small practice applications that Bytesfer learners test, by hand and with automation (UI, API and AI testing).
Each app lives in its own folder under `apps/` and runs in the browser, with no real server and no real payments.

## Apps

- `apps/course-shop/` (available): the Course Shop, a small course store with a cart, coupons, a test checkout,
  login and "My orders". Used by the Bytesfer course Test Design and QA Foundations.
- `apps/course-shop-server/` (available): the Course Shop server edition, a local Node.js server (127.0.0.1:4173) with the
  same pages and `/api/*` routes and a SQLite database. Used by the Bytesfer course Engineer Journey: Mid SDET Projects
  (k6 performance testing). Local practice only. See its README.
- `apps/practice-api/` (available): a small local API for the API Testing with Python course.
- `apps/demo-shop/` (available): a tiny made-up shop (login and checkout) with a Playwright demo suite in `tests/`
  that runs in GitHub Actions on every pull request. See `tests/README.md`. It is separate from the Course Shop.
- `apps/selenium-practice/` (available): five small pages for Selenium practice (frames, windows, alerts, forms and
  dropdowns, dynamic elements with hover, drag and drop and keys). Used by the Bytesfer Selenium courses.
- `apps/booking-system/` (available): the practice booking system, release 1.6.0: a booking API (Node.js, Express, SQLite)
  with a small booking page and 91 tests, a practice payment gateway and a notifications worker, all run on your own
  computer (Node.js 23 or later). Used by the Bytesfer courses Engineer Journey: Senior SDET Projects and Lead SDET
  Projects. Practice data and test keys only. See its README.

- `apps/junior-developer-final/` (available): the booking API as it stands at the end of Engineer Journey: Junior Developer
  Projects (38 tests, SPEC v2). The starting point for Engineer Journey: Mid Developer Projects if your own Junior copy
  is missing or differs. Practice data only. See its README.
- `apps/mid-developer-final/` (available): the booking app as it stands at the end of Engineer Journey: Mid Developer
  Projects (booking API 1.4.1 with 87 tests, plus the practice payment gateway). The starting point for Engineer Journey:
  Senior Developer Projects if your own Mid copy is missing or differs. Practice data and test keys only. See its README.

- `apps/junior-ai-final/` (available): the help desk AI app as it stands at the end of Engineer Journey: Junior AI
  Projects (72 tests, practice models, no API key needed). The starting point for Engineer Journey: Mid AI Projects if
  your own Junior copy is missing or differs. See its README.
- `apps/mid-ai-final/` (available): the help desk AI app as it stands at the end of Engineer Journey: Mid AI Projects
  (release 1.1.1, 135 tests, practice models so no API key is needed). The starting point for Engineer Journey: Senior AI
  Projects if your own Mid copy is missing or differs. See its README.

## Using an app

Each app's README will say how to open it and how to start from a clean state ("Reset shop").
Test only the practice apps in this repository, not third-party sites.

## Licence

MIT (see LICENSE).
