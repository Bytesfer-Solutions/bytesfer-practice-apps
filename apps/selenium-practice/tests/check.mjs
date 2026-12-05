// Checks the Selenium practice pages against the spec in headless Chromium.
// Run from the repository root after `npm ci` (uses @playwright/test from the repo):
//   node apps/selenium-practice/tests/check.mjs [port]
// To use another Playwright install: PW_MODULE=/path/to/node_modules/playwright node ...
// It serves this folder on 127.0.0.1:<port> (default 4391), runs every check, prints PASS/FAIL lines,
// then stops the server and the browser. Exit code 1 if any check fails.
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PORT = Number(process.argv[2] || 4391);
const BASE = `http://127.0.0.1:${PORT}/`;
const pwSpec = process.env.PW_MODULE || "@playwright/test";
const pw = await import(pwSpec.startsWith("/") ? pathToFileURL(path.join(pwSpec, "index.js")).href : pwSpec);
const chromium = pw.chromium || pw.default.chromium;

const TYPES = { ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "text/javascript" };
const server = http.createServer((req, res) => {
  const p = decodeURIComponent(new URL(req.url, BASE).pathname);
  const file = path.join(ROOT, p.endsWith("/") ? p + "index.html" : p);
  if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { "Content-Type": TYPES[path.extname(file)] || "application/octet-stream" });
  fs.createReadStream(file).pipe(res);
});
await new Promise((r) => server.listen(PORT, "127.0.0.1", r));

let failures = 0;
const results = [];
function check(name, ok, detail = "") {
  results.push(`${ok ? "PASS" : "FAIL"} ${name}${ok || !detail ? "" : ": " + detail}`);
  if (!ok) failures++;
}
async function eq(name, actual, expected) {
  const a = await actual;
  check(name, a === expected, `expected ${JSON.stringify(expected)}, got ${JSON.stringify(a)}`);
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
const outside = [];
const consoleErrors = [];
context.on("request", (r) => { const u = new URL(r.url()); if (u.hostname !== "127.0.0.1" && u.protocol !== "data:") outside.push(r.url()); });
function watch(page) {
  page.on("console", (m) => { if (m.type() === "error") consoleErrors.push(`${page.url()}: ${m.text()}`); });
  page.on("pageerror", (e) => consoleErrors.push(`${page.url()}: ${e.message}`));
}
context.on("page", watch);

async function open(name) {
  const page = await context.newPage();
  await page.goto(BASE + name);
  return page;
}
async function unique(scope, label, sels) {
  for (const s of sels) {
    const sel = s.startsWith("#") || s.startsWith("[") ? s : `[data-testid="${s}"]`;
    await eq(`${label}: ${sel} matches exactly one element`, scope.locator(sel).count(), 1);
  }
}
const both = (ids) => ids.flatMap((i) => [`#${i}`, `[data-testid="${i}"]`]);
const BANNER = "Practice page for Selenium tests. No real data.";
const PAGES = ["index.html", "frames.html", "frame-payment.html", "frame-card.html", "windows.html", "invoice.html", "alerts.html", "forms.html", "dynamic.html"];

// Every page: banner, no em dash, size, 360 px overflow.
const css = fs.statSync(path.join(ROOT, "style.css")).size;
for (const name of PAGES) {
  const page = await open(name);
  await eq(`${name}: banner text`, page.getByTestId("practice-banner").textContent(), BANNER);
  const text = await page.evaluate(() => document.documentElement.innerText + document.title);
  check(`${name}: no em dash in visible text`, !text.includes("—"));
  const size = fs.statSync(path.join(ROOT, name)).size + css;
  check(`${name}: HTML + CSS under 15 KB (${size} bytes)`, size < 15000);
  await page.setViewportSize({ width: 360, height: 740 });
  const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  check(`${name}: no horizontal overflow at 360 px`, over <= 0, `${over}px`);
  for (const f of page.frames().slice(1)) {
    const fo = await f.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    check(`${name}: frame ${f.name()} no horizontal overflow at 360 px`, fo <= 0, `${fo}px`);
  }
  await page.close();
}

// index
{
  const page = await open("index.html");
  for (const p of ["frames", "windows", "alerts", "forms", "dynamic"]) await eq(`index: link to ${p}.html`, page.getByTestId(`link-${p}`).getAttribute("href"), `${p}.html`);
  await page.close();
}

// frames.html
{
  const page = await open("frames.html");
  await eq("frames: h1", page.locator("h1").textContent(), "Checkout with an embedded payment form");
  await unique(page, "frames", [...both(["order-total", "pay-result", "back-to-cart"]), "#payment", "[name=payment]", "[data-testid=payment-frame]"]);
  await eq("frames: order total", page.locator("#order-total").textContent(), "₹1,598.00");
  await eq("frames: payment frame src", page.locator("#payment").getAttribute("src"), "frame-payment.html");
  await eq("frames: payment frame title", page.locator("#payment").getAttribute("title"), "Payment");
  await eq("frames: pay-result role", page.locator("#pay-result").getAttribute("role"), "status");
  await eq("frames: pay-result empty at load", page.locator("#pay-result").textContent(), "");
  await eq("frames: card-name not reachable without switching", page.locator("#card-name").count(), 0);
  const pay = page.frame({ name: "payment" });
  await unique(pay, "frame-payment", [...both(["card-name", "pay-now", "frame-status"]), "#card-number", "[name=card-number]", "[data-testid=card-frame]"]);
  await eq("frame-payment: label Name on card", pay.locator("label[for=card-name]").textContent(), "Name on card");
  await eq("frame-payment: card frame src", pay.locator("#card-number").getAttribute("src"), "frame-card.html");
  await eq("frame-payment: card frame title", pay.locator("#card-number").getAttribute("title"), "Card number");
  await eq("frame-payment: pay button text", pay.locator("#pay-now").textContent(), "Pay ₹1,598.00");
  const card = page.frame({ name: "card-number" });
  check("frame-card is nested inside payment", card.parentFrame() === pay);
  await unique(card, "frame-card", ["#number", "[name=number]", "[data-testid=card-number-input]"]);
  await eq("frame-card: label", card.locator("label[for=number]").textContent(), "Card number (16 digits)");
  // invalid then valid
  await pay.locator("#card-name").fill("Asha Rao");
  await card.locator("#number").fill("4111");
  await pay.locator("#pay-now").click();
  await eq("frames: short card number rejected", pay.locator("#frame-status").textContent(), "Check the name and card number");
  await eq("frames: pay-result still empty after rejection", page.locator("#pay-result").textContent(), "");
  await pay.locator("#card-name").fill("A");
  await card.locator("#number").fill("4111111111111111");
  await pay.locator("#pay-now").click();
  await eq("frames: 1-letter name rejected", pay.locator("#frame-status").textContent(), "Check the name and card number");
  await pay.locator("#card-name").fill("Asha Rao");
  await pay.locator("#pay-now").click();
  await eq("frames: frame-status Paid", pay.locator("#frame-status").textContent(), "Paid");
  await eq("frames: main pay-result set through window.parent", page.locator("#pay-result").textContent(), "Payment received: ₹1,598.00");
  await page.locator("#back-to-cart").click();
  await eq("frames: back-to-cart href", page.locator("#back-to-cart").getAttribute("href"), "#cart");
  await eq("frames: back-to-cart result", page.locator("#pay-result").textContent(), "You are back in the cart");
  // frame by index (Selenium switch_to.frame(0)) is the payment frame
  check("frames: frame index 0 is payment", page.mainFrame().childFrames()[0] === pay);
  await page.close();
}

// windows.html + invoice.html
{
  const page = await open("windows.html");
  await eq("windows: h1", page.locator("h1").textContent(), "My orders");
  await unique(page, "windows", both(["order-CS-1042", "invoice-link", "help-popup", "windows-opened"]));
  await eq("windows: order row", page.getByTestId("order-CS-1042").textContent(), "CS-1042, Paid, ₹1,598.00");
  await eq("windows: invoice link target", page.locator("#invoice-link").getAttribute("target"), "_blank");
  await eq("windows: invoice link href", page.locator("#invoice-link").getAttribute("href"), "invoice.html?order=CS-1042");
  await eq("windows: invoice link text", page.locator("#invoice-link").textContent(), "Download invoice");
  await eq("windows: help button text", page.locator("#help-popup").textContent(), "Open help");
  await eq("windows: counter 0 at load", page.locator("#windows-opened").textContent(), "0");
  const [tab] = await Promise.all([context.waitForEvent("page"), page.locator("#invoice-link").click()]);
  await tab.waitForLoadState();
  await eq("invoice tab: title", tab.title(), "Invoice CS-1042");
  await eq("invoice tab: h1", tab.locator("h1").textContent(), "Invoice CS-1042");
  await eq("invoice tab: total", tab.getByTestId("invoice-total").textContent(), "₹1,598.00");
  await unique(tab, "invoice", both(["invoice-total", "close-window"]));
  await eq("windows: counter 1 after tab", page.locator("#windows-opened").textContent(), "1");
  const [pop] = await Promise.all([page.waitForEvent("popup"), page.locator("#help-popup").click()]);
  await pop.waitForLoadState();
  await eq("help popup: url", new URL(pop.url()).search, "?help=1");
  await eq("help popup: title", pop.title(), "Help");
  await eq("help popup: h1", pop.locator("h1").textContent(), "Help");
  await eq("help popup: no invoice-total", pop.getByTestId("invoice-total").count(), 0);
  await eq("windows: counter 2 after popup", page.locator("#windows-opened").textContent(), "2");
  await eq("windows: 3 pages open", context.pages().length, 3);
  await Promise.all([pop.waitForEvent("close"), pop.locator("#close-window").click()]);
  check("help popup: Close button closes it", pop.isClosed());
  await Promise.all([tab.waitForEvent("close"), tab.locator("#close-window").click()]);
  check("invoice tab: Close button closes it", tab.isClosed());
  await page.close();
}

// alerts.html
{
  const page = await open("alerts.html");
  await unique(page, "alerts", ["show-alert", "show-confirm", "show-prompt", "show-late-alert", "alert-result"]);
  await eq("alerts: result role", page.getByTestId("alert-result").getAttribute("role"), "status");
  await eq("alerts: result empty at load", page.getByTestId("alert-result").textContent(), "");
  const next = (fn) => new Promise((r) => page.once("dialog", async (d) => { const info = { type: d.type(), message: d.message() }; await fn(d); r(info); }));
  let d = next((x) => x.accept()); await page.getByTestId("show-alert").click();
  let info = await d; await eq("alerts: alert message", `${info.type}|${info.message}`, "alert|Seat booked for Asha Rao");
  d = next((x) => x.accept()); await page.getByTestId("show-confirm").click(); info = await d;
  await eq("alerts: confirm message", `${info.type}|${info.message}`, "confirm|Cancel order CS-1042?");
  await eq("alerts: confirm OK", page.getByTestId("alert-result").textContent(), "Order cancelled");
  d = next((x) => x.dismiss()); await page.getByTestId("show-confirm").click(); await d;
  await eq("alerts: confirm Cancel", page.getByTestId("alert-result").textContent(), "Order kept");
  d = next((x) => x.accept("Ravi")); await page.getByTestId("show-prompt").click(); info = await d;
  await eq("alerts: prompt message", `${info.type}|${info.message}`, "prompt|Enter your name");
  await eq("alerts: prompt with text", page.getByTestId("alert-result").textContent(), "Hello, Ravi");
  d = next((x) => x.accept("")); await page.getByTestId("show-prompt").click(); await d;
  await eq("alerts: prompt empty", page.getByTestId("alert-result").textContent(), "Hello, guest");
  d = next((x) => x.dismiss()); await page.getByTestId("show-prompt").click(); await d;
  await eq("alerts: prompt cancel", page.getByTestId("alert-result").textContent(), "No name given");
  let at = 0; const t0 = Date.now();
  d = next((x) => { at = Date.now() - t0; return x.accept(); });
  await page.getByTestId("show-late-alert").click(); info = await d;
  await eq("alerts: late alert message", info.message, "Your session will end in 1 minute");
  check(`alerts: late alert after about 2000 ms (${at} ms)`, at >= 1950 && at < 3000);
  await page.close();
}

// forms.html
{
  const page = await open("forms.html");
  await unique(page, "forms", [...both(["city", "languages", "role-picker", "terms", "batch-morning", "batch-evening", "batch-weekend", "resume", "upload-name", "photo", "photo-name", "submit-form", "form-summary"]), "role-options", "role-option-qa", "role-option-sdet", "role-option-automation", "role-option-lead", "photo-label"]);
  const labels = { city: "City", languages: "Languages", terms: "I agree to the terms", "batch-morning": "Morning", "batch-evening": "Evening", "batch-weekend": "Weekend", resume: "Resume (PDF)", photo: "Upload photo" };
  for (const [id, text] of Object.entries(labels)) await eq(`forms: label for ${id}`, page.locator(`label[for="${id}"]`).textContent(), text);
  const opts = await page.locator("#city option").evaluateAll((os) => os.map((o) => `${o.value}=${o.text}`).join("|"));
  await eq("forms: city options", opts, "=Choose a city|bengaluru=Bengaluru|chennai=Chennai|hyderabad=Hyderabad|mumbai=Mumbai|pune=Pune");
  await eq("forms: city selected at load", page.locator("#city").inputValue(), "");
  await eq("forms: languages multiple", page.locator("#languages").evaluate((s) => s.multiple), true);
  await eq("forms: languages options", page.locator("#languages option").evaluateAll((os) => os.map((o) => `${o.value}=${o.text}`).join("|")), "python=Python|java=Java|javascript=JavaScript|sql=SQL");
  await eq("forms: role-picker aria-haspopup", page.getByTestId("role-picker").getAttribute("aria-haspopup"), "listbox");
  await eq("forms: role-picker text", page.getByTestId("role-picker").textContent(), "Choose a role");
  await eq("forms: role options", page.locator("[role=option]").evaluateAll((os) => os.map((o) => `${o.dataset.testid}=${o.textContent}`).join("|")), "role-option-qa=QA Engineer|role-option-sdet=SDET|role-option-automation=Automation Tester|role-option-lead=Test Lead");
  await eq("forms: radios none checked at load", page.locator("input[name=batch]:checked").count(), 0);
  await eq("forms: resume accept", page.locator("#resume").getAttribute("accept"), ".pdf");
  await eq("forms: submit disabled at load", page.getByTestId("submit-form").isDisabled(), true);
  await page.locator("#city").selectOption({ label: "Hyderabad" });
  await page.locator("#languages").selectOption(["java", "sql"]);
  await page.getByTestId("role-picker").click();
  const t0 = Date.now();
  await sleep(150);
  await eq("forms: role list still hidden at 150 ms", page.getByTestId("role-options").isVisible(), false);
  await page.getByTestId("role-options").waitFor({ state: "visible" });
  const opened = Date.now() - t0;
  check(`forms: role list opens about 300 ms after the click (${opened} ms)`, opened >= 100 && opened < 1000);
  await page.getByTestId("role-option-sdet").click();
  await eq("forms: role list closes after choosing", page.getByTestId("role-options").isVisible(), false);
  await eq("forms: role-picker shows choice", page.getByTestId("role-picker").textContent(), "SDET");
  await page.locator("#batch-evening").check();
  await page.locator("#resume").setInputFiles({ name: "asha-rao-resume.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4\n") });
  await eq("forms: upload-name", page.getByTestId("upload-name").textContent(), "asha-rao-resume.pdf");
  await page.locator("#photo").setInputFiles({ name: "asha.png", mimeType: "image/png", buffer: Buffer.from("png") });
  await eq("forms: photo-name (hidden input)", page.getByTestId("photo-name").textContent(), "asha.png");
  await eq("forms: photo input is visually hidden (1 px, clipped)", page.locator("#photo").evaluate((i) => { const r = i.getBoundingClientRect(); return r.width <= 1 && r.height <= 1 && getComputedStyle(i).clip !== "auto"; }), true);
  await page.locator("#terms").check();
  await eq("forms: submit enabled after terms", page.getByTestId("submit-form").isEnabled(), true);
  await page.locator("#terms").uncheck();
  await eq("forms: submit disabled again after unchecking", page.getByTestId("submit-form").isDisabled(), true);
  await page.locator("#terms").check();
  await page.getByTestId("submit-form").click();
  await eq("forms: summary (filled)", page.getByTestId("form-summary").textContent(), "City: Hyderabad; Languages: Java, SQL; Role: SDET; Batch: Evening; Resume: asha-rao-resume.pdf");
  await page.reload();
  await page.locator("#terms").check();
  await page.getByTestId("submit-form").click();
  await eq("forms: summary (empty fields)", page.getByTestId("form-summary").textContent(), "City: none; Languages: none; Role: none; Batch: none; Resume: none");
  await eq("forms: summary role", page.getByTestId("form-summary").getAttribute("role"), "status");
  await page.close();
}

// dynamic.html
{
  const page = await open("dynamic.html");
  await unique(page, "dynamic", ["load-report", "spinner", "report-ready", "export", "export-result", "show-banner", "refresh-list", "course-list", "orders-table", "pay-widget", "shadow-result", "menu-reports", "monthly-report", "menu-result", "card-101", "card-102", "column-todo", "column-done", "done-count", "shortcut-box", "shortcut-result", "far-button", "far-result", ...["CS-1040", "CS-1041", "CS-1042", "CS-1043", "CS-1044"].map((o) => `order-row-${o}`)]);
  await eq("dynamic: late-banner absent at load", page.getByTestId("late-banner").count(), 0);
  await eq("dynamic: spinner hidden at load", page.getByTestId("spinner").isVisible(), false);
  // overlay
  await page.getByTestId("load-report").click();
  const t0 = Date.now();
  await eq("dynamic: spinner visible", page.getByTestId("spinner").isVisible(), true);
  const cover = await page.getByTestId("export").evaluate((b) => { const r = b.getBoundingClientRect(); return document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2).dataset.testid; });
  await eq("dynamic: export is under the overlay", cover, "spinner");
  const vp = await page.evaluate(() => { const r = document.getElementById("spinner").getBoundingClientRect(); return r.width === innerWidth && r.height === innerHeight; });
  check("dynamic: spinner covers the whole viewport", vp);
  let intercepted = false;
  try { await page.getByTestId("export").click({ timeout: 500 }); } catch (e) { intercepted = /intercepts pointer events/.test(e.message); }
  check("dynamic: click on export is intercepted while the spinner shows", intercepted);
  await page.getByTestId("spinner").waitFor({ state: "hidden" });
  const gone = Date.now() - t0;
  check(`dynamic: spinner shows about 2000 ms (${gone} ms)`, gone >= 1700 && gone < 3000);
  await eq("dynamic: report-ready", page.getByTestId("report-ready").textContent(), "Report ready: 12 orders");
  await eq("dynamic: export-result empty before export", page.getByTestId("export-result").textContent(), "");
  await page.getByTestId("export").click();
  await eq("dynamic: export-result", page.getByTestId("export-result").textContent(), "Exported 12 orders");
  // late banner
  await page.getByTestId("show-banner").click();
  const t1 = Date.now();
  await sleep(1000);
  await eq("dynamic: late-banner still absent at 1000 ms", page.getByTestId("late-banner").count(), 0);
  await page.getByTestId("late-banner").waitFor();
  const lb = Date.now() - t1;
  check(`dynamic: late-banner appears about 1500 ms (${lb} ms)`, lb >= 1400 && lb < 2500);
  await eq("dynamic: late-banner text", page.getByTestId("late-banner").textContent(), "New batch starts 15 Jan");
  await page.getByTestId("show-banner").click(); await sleep(1700);
  await eq("dynamic: second click adds no second banner", page.getByTestId("late-banner").count(), 1);
  // stale list
  const before = await page.getByTestId("course-list").locator("li").allTextContents();
  const oldLi = await page.getByTestId("course-list").locator("li").first().elementHandle();
  const oldUl = await page.getByTestId("course-list").elementHandle();
  await page.getByTestId("refresh-list").click();
  check("dynamic: old list item detached (stale) after refresh", !(await oldLi.evaluate((e) => e.isConnected)));
  check("dynamic: old list detached after refresh", !(await oldUl.evaluate((e) => e.isConnected)));
  await eq("dynamic: same texts after refresh", JSON.stringify(await page.getByTestId("course-list").locator("li").allTextContents()), JSON.stringify(before));
  // rows with changing ids
  const ids1 = await page.locator("#orders-table tbody tr").evaluateAll((rs) => rs.map((r) => r.id));
  await eq("dynamic: 5 order rows", ids1.length, 5);
  check("dynamic: row ids are order-row-<6 digits>", ids1.every((i) => /^order-row-\d{6}$/.test(i)), ids1.join(","));
  await eq("dynamic: row CS-1042 cells", page.getByTestId("order-row-CS-1042").locator("td").allTextContents().then((c) => c.join("|")), "CS-1042|Asha Rao|Paid|₹1,598.00");
  // shadow DOM
  await eq("dynamic: shadow root is open", page.getByTestId("pay-widget").evaluate((w) => !!w.shadowRoot && w.shadowRoot.mode), "open");
  await eq("dynamic: shadow button not in light DOM", page.evaluate(() => document.querySelectorAll(".pay-now").length), 0);
  await page.getByTestId("pay-widget").locator("button.pay-now").click();
  await eq("dynamic: shadow-result", page.getByTestId("shadow-result").textContent(), "Shadow button clicked");
  // hover menu
  await eq("dynamic: Reports text", page.getByTestId("menu-reports").textContent(), "Reports");
  await eq("dynamic: submenu hidden before hover", page.getByTestId("monthly-report").isVisible(), false);
  await page.getByTestId("menu-reports").hover();
  await eq("dynamic: hover reveals Monthly report", page.getByTestId("monthly-report").isVisible(), true);
  await page.getByTestId("monthly-report").click();
  await eq("dynamic: menu-result", page.getByTestId("menu-result").textContent(), "Monthly report opened");
  // drag and drop with mouse events (what Selenium's drag_and_drop sends)
  await eq("dynamic: done-count at load", page.getByTestId("done-count").textContent(), "Done: 0");
  const box = async (id) => { const b = await page.getByTestId(id).boundingBox(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
  await page.getByTestId("card-101").scrollIntoViewIfNeeded();
  const s = await box("card-101"), t = await box("column-done");
  await page.mouse.move(s.x, s.y); await page.mouse.down(); await page.mouse.move(t.x, t.y, { steps: 5 }); await page.mouse.up();
  await eq("dynamic: card-101 moved to Done", page.getByTestId("card-101").evaluate((c) => c.parentElement.dataset.testid), "column-done");
  await eq("dynamic: done-count after drag", page.getByTestId("done-count").textContent(), "Done: 1");
  await eq("dynamic: card-102 still in To do", page.getByTestId("card-102").evaluate((c) => c.parentElement.dataset.testid), "column-todo");
  await eq("dynamic: board does not use HTML5 draggable", page.locator("[draggable=true]").count(), 0);
  // key chords
  await page.getByTestId("shortcut-box").fill("Selenium practice");
  await page.getByTestId("shortcut-box").press("Control+a");
  await page.getByTestId("shortcut-box").press("Delete");
  await eq("dynamic: Ctrl+A then Delete empties the box", page.getByTestId("shortcut-box").inputValue(), "");
  await page.getByTestId("shortcut-box").pressSequentially("Asha Rao");
  await page.getByTestId("shortcut-box").press("Enter");
  await eq("dynamic: Enter saves", page.getByTestId("shortcut-result").textContent(), "Saved: Asha Rao");
  await eq("dynamic: label Type here", page.locator("label[for=shortcut-box]").textContent(), "Type here");
  // scroll
  const top = await page.getByTestId("far-button").evaluate((b) => b.getBoundingClientRect().top + scrollY);
  check(`dynamic: far-button is below 3000 px (${Math.round(top)} px)`, top > 3000);
  await page.getByTestId("far-button").evaluate((b) => b.scrollIntoView());
  await page.getByTestId("far-button").click();
  await eq("dynamic: far-result", page.getByTestId("far-result").textContent(), "Far button clicked");
  // ids change on every load
  await page.reload();
  const ids2 = await page.locator("#orders-table tbody tr").evaluateAll((rs) => rs.map((r) => r.id));
  check("dynamic: row ids change on reload", ids2.every((i, n) => i !== ids1[n]), `${ids1} vs ${ids2}`);
  await page.close();
}

check(`no console errors (${consoleErrors.length})`, consoleErrors.length === 0, consoleErrors.join(" ; "));
check(`no network requests outside 127.0.0.1 (${outside.length})`, outside.length === 0, outside.join(" ; "));

await browser.close();
await new Promise((r) => server.close(r));
console.log(results.join("\n"));
console.log(`\n${results.length - failures} passed, ${failures} failed`);
process.exit(failures ? 1 : 0);
