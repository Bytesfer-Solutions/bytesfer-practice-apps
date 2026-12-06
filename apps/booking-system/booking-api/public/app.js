// The practice booking page: sign up or log in, pick a course, book a batch, see and cancel your bookings.
let token = null;
const $ = (id) => document.getElementById(id);
const say = (text) => { $("message").textContent = text; };

async function api(method, path, body) {
  const res = await fetch(path, {
    method,
    headers: { "Content-Type": "application/json", ...(token && { Authorization: `Bearer ${token}` }) },
    body: body && JSON.stringify(body),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error(data?.error?.message ?? `Something went wrong (${res.status})`);
  return data;
}

const credentials = () => ({ email: $("email").value, password: $("password").value });

$("signup-button").addEventListener("click", async () => {
  try {
    const { email } = credentials();
    await api("POST", "/auth/signup", { ...credentials(), name: email.split("@")[0] });
    say("Account created. Now log in.");
  } catch (err) { say(err.message); }
});

$("login").addEventListener("submit", async (event) => {
  event.preventDefault();
  try {
    token = (await api("POST", "/auth/login", credentials())).token;
    say(`Logged in as ${$("email").value}`);
    $("catalogue").hidden = false;
    const courses = await api("GET", "/courses");
    $("course").innerHTML = "";
    for (const c of courses) $("course").append(new Option(`${c.title} (${c.price_inr ? `₹${c.price_inr}` : "free"})`, c.id));
    await showBatches();
    await showMine();
  } catch (err) { say(err.message); }
});

$("course").addEventListener("change", () => showBatches());

async function showBatches() {
  const batches = await api("GET", `/courses/${$("course").value}/batches`);
  $("batches").innerHTML = "";
  for (const b of batches) {
    const li = document.createElement("li");
    li.dataset.batch = b.id;
    li.textContent = `${b.starts_on}, ${b.place}: ${b.seats_left} seats left `;
    const button = document.createElement("button");
    button.textContent = "Book";
    button.disabled = b.seats_left <= 0;
    button.addEventListener("click", () => book(b.id));
    li.append(button);
    $("batches").append(li);
  }
}

async function book(batchId) {
  try {
    const booking = await api("POST", "/bookings", { batch_id: batchId });
    say(booking.payment ? `Seat held. Pay here: ${booking.payment.pay_url}` : "Booked! A confirmation email is on its way.");
    await showBatches();
    await showMine();
  } catch (err) { say(err.message); }
}

async function showMine() {
  const mine = await api("GET", "/bookings/mine");
  $("mine").innerHTML = "";
  if (!mine.length) $("mine").append(Object.assign(document.createElement("li"), { textContent: "No bookings yet" }));
  for (const b of mine) {
    const li = document.createElement("li");
    li.dataset.booking = b.id;
    li.textContent = `${b.course_title}, ${b.starts_on}, ${b.place}: ${b.status} `;
    const button = document.createElement("button");
    button.textContent = "Cancel";
    button.addEventListener("click", async () => {
      try { await api("DELETE", `/bookings/${b.id}`); say("Booking cancelled."); await showBatches(); await showMine(); } catch (err) { say(err.message); }
    });
    li.append(button);
    $("mine").append(li);
  }
}
