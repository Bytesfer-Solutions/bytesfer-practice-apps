# Course Shop (server edition)

The same practice shop as the browser edition (`apps/course-shop/`), but its API runs as a small Node.js server on
your own computer, at `http://127.0.0.1:4173`. Use it to test the API (pytest + requests, Postman, curl), to check the
data with SQL, and to run local load tests with k6. The shop's data lives in a SQLite file that you can open and query.

**Local practice only.** The server listens on `127.0.0.1`, so only your own computer can reach it. Run load tests
(k6 or any other tool) only against your own copy on `127.0.0.1`. Never point a load test at a real site, at the public
browser edition of the Course Shop, or at any server you do not own or have written permission to test.

## What you need

- Node.js 22 or newer (the current LTS is fine). Check with `node --version`.
- A terminal in this folder.

## Get it

Copy this folder (`apps/course-shop-server/`) into your own project as `course-shop-server`. Either:

- download the repository as a ZIP (on GitHub: **Code**, then **Download ZIP**), unzip it and copy
  `apps/course-shop-server` to your project as `course-shop-server`; or
- with git: `git clone https://github.com/Bytesfer-Solutions/bytesfer-practice-apps.git` and copy the folder the same way.

If your project is a git repository, add `course-shop-server/course-shop.db*` and `node_modules/` to its `.gitignore`.

## Start it

    cd course-shop-server
    npm install
    node course-shop-server.js

It prints `Course Shop server running at http://localhost:4173/`. Open http://127.0.0.1:4173/ in a browser. The pages
and the API (`http://127.0.0.1:4173/api/...`) share one state: a change made in the browser is visible to your API
tests, and the other way round.

## Check that it is up (health check)

In a second terminal:

    curl -s http://127.0.0.1:4173/api/clock

It answers with the shop clock, for example
`{"now":"2026-11-09T10:00:00+05:30","display":"9 Nov 2026, 10:00 IST","isDefault":true}`. `GET /api/courses` (the
catalogue) also answers 200 when the server is up.

## Stop it

- In the terminal where it runs: press **Ctrl+C**.
- From another terminal (macOS, Linux, WSL): `pkill -f course-shop-server.js`
- Windows PowerShell: `Get-CimInstance Win32_Process -Filter "CommandLine like '%course-shop-server.js%'" | ForEach-Object { Stop-Process -Id $_.ProcessId }`

## Options

| Option | Environment variable | Default | Meaning |
|---|---|---|---|
| `--port <number>` | `PORT` | 4173 | Port to listen on |
| `--db <path>` | `SHOP_DB` | `./course-shop.db` | SQLite file to use (created if missing) |
| `--reset` | | | Restore the starting data and the shop clock, then exit |

Examples:

    node course-shop-server.js --port 8080
    node course-shop-server.js --db ./my-run.db
    node course-shop-server.js --reset

Reset also works from the **Reset shop** button in the page footer and with `POST /api/reset`. It restores the starting
data and the shop clock (9 Nov 2026, 10:00 IST).

## Test logins

- asha@example.com / Shop@1234 (has the preset orders)
- ravi@example.com / Shop@1234 (a second learner, for "not your order" checks)
- finance@example.com / Shop@1234 (finance: sees refund requests and can mark an order Refunded)

These are made-up practice accounts that exist only in your local copy.

## API

Send JSON with `Content-Type: application/json`. Log in with `POST /api/login` and send the returned token as
`Authorization: Bearer <token>`. The routes are `GET /api/courses`, `/api/cart` (GET, POST, PUT, DELETE),
`/api/coupon` (POST, DELETE), `POST /api/checkout`, `/api/login` (POST, DELETE), `GET /api/orders`,
`/api/orders/{orderId}` (GET, PATCH), `/api/clock` (GET, POST with `{"advance": "15m"}` or `{"advance": "1d"}`) and
`POST /api/reset`.

## Look at the data with SQL

Open the database file with any SQLite client (for example DB Browser for SQLite, DBeaver, or `sqlite3 course-shop.db`).
Tables:

| Table | What it holds |
|---|---|
| `users` | Learners and the finance login (`failed_attempts`, `locked_until_ms` track the login lock) |
| `sessions` | Login tokens and their user |
| `shop_clock` | One row: `now_ms` (the shop clock, in milliseconds since 1970 UTC) and the next order and token numbers |
| `carts` | The shop's single cart: its coupon code |
| `cart_items` | The courses and seats in the cart |
| `orders` | One row per order (`order_no` 1042 is shown as `CS-1042`), with status, amounts in paise and times in milliseconds |
| `order_lines` | The courses on each order |
| `coupon_uses` | A read-only view: the orders that used a coupon |

There is no table of coupon definitions: the coupon rules live in the shop's code by design, so test them through the
API and the pages. The `coupon_uses` view shows which orders used a coupon.

Amounts are in paise (100 paise = 1 rupee). Every API call reads the tables first, so a change you make with SQL
is seen by the next request. Close any long-running write in your SQL client before you call the API, so the file is not
locked.

## Test payments only

No real payments are made. Do not enter real card or bank details anywhere in the shop.

## Licence

MIT (see LICENSE).
