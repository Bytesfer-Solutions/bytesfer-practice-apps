# Selenium practice pages

Five small static pages for practising Selenium WebDriver: frames, windows, alerts, forms (dropdowns and uploads)
and a dynamic page (waits, overlays, stale elements, shadow DOM, hover, drag and drop, keys, scrolling).
Plain HTML, CSS and JavaScript. No server code, no network calls, no cookies, no storage: every page starts fresh on each load.

## Open it

On GitHub Pages: https://bytesfer-solutions.github.io/bytesfer-practice-apps/apps/selenium-practice/

On your computer, from the repository root:

    python3 -m http.server 8080 --bind 127.0.0.1

Then open http://127.0.0.1:8080/apps/selenium-practice/ (the frames must be served over HTTP from the same origin).

## Pages

| Page | What it practises |
|---|---|
| `frames.html` (+ `frame-payment.html`, `frame-card.html`) | switching into a frame, a nested frame, back to the parent and the main page |
| `windows.html` (+ `invoice.html`) | a new tab (`target="_blank"`), a pop-up window, window handles, closing a window |
| `alerts.html` | alert, confirm, prompt, and an alert that appears 2000 ms after the click |
| `forms.html` | native select, multi-select, a custom listbox dropdown (opens 300 ms after the click), checkbox, radios, file uploads (one visually hidden), a button enabled by the checkbox |
| `dynamic.html` | a 2000 ms overlay, an element added 1500 ms after a click, a re-rendered list, table rows whose ids change on every load (on purpose), an open shadow root, a hover menu, drag and drop with mouse events, Ctrl+A / Delete / Enter, a button below 3000 px |

The ids, `data-testid` values, texts and delays are a contract with the Bytesfer lessons. Do not rename them without telling the content team.
These pages have no planted bugs; bug-finding tasks plant bugs in the test code.

## Checks

`tests/check.mjs` serves this folder on 127.0.0.1 and checks every page in headless Chromium against the spec
(ids and test ids, texts, delays, interactions, no console errors, no outside requests, no horizontal scroll at 360 px):

    npm ci
    npx playwright install chromium
    node apps/selenium-practice/tests/check.mjs 4391

## Licence

MIT (see LICENSE).
