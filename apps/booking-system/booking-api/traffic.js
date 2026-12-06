// Practice traffic for the incident drill: made-up learners browse, book and pay.
// usage: node traffic.js <phase> <api url> <gateway url>
const [phase, api, gateway] = process.argv.slice(2);
const LEARNERS = {
  morning: ["asha", "ravi", "meera", "kiran", "farah", "john", "priya", "arjun"],
  afternoon: ["divya", "rahul", "sneha", "imran", "lakshmi", "vikram", "neha", "joseph"],
  rollback: ["anil", "bhavna", "chetan", "deepa", "esha", "faisal", "gita", "harish"],
  evening: ["isha", "jatin", "kavya", "lokesh", "mohan", "nisha", "omkar", "pooja"],
}[phase];
const BATCHES = [2, 3, 4, 2, 3, 4, 2, 3]; // batch 4 is the free SQL course; 2 and 3 are paid

async function call(method, path, { token, id, body } = {}) {
  const res = await fetch(`${api}${path}`, {
    method,
    headers: { "Content-Type": "application/json", "X-Request-Id": id, ...(token && { Authorization: `Bearer ${token}` }) },
    body: body && JSON.stringify(body),
  });
  return { status: res.status, body: await res.json() };
}

const results = [];
for (const [i, name] of LEARNERS.entries()) {
  const email = `${name}@example.com`;
  await call("POST", "/auth/signup", { id: `${phase}-${name}-signup`, body: { email, name, password: "practice-pass-123" } });
  const { body: { token } } = await call("POST", "/auth/login", { id: `${phase}-${name}-login`, body: { email, password: "practice-pass-123" } });
  await call("GET", "/courses/nodejs/batches", { id: `${phase}-${name}-browse` });
  const booking = await call("POST", "/bookings", { token, id: `${phase}-${name}-book`, body: { batch_id: BATCHES[i] } });
  if (booking.status === 201 && booking.body.payment) {
    await fetch(`${gateway}/test/payments/${booking.body.payment.id}/succeed`, { method: "POST" }); // the learner pays
  }
  results.push(`${name} ${booking.status}${booking.body.error ? ` ${booking.body.error.code}` : ""}`);
}
console.log(results.join(", "));
