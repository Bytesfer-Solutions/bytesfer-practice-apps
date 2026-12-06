// Notifications worker: asks the booking API for unsent messages, "sends" each one as an email
// (a line in a mail file, the practice stand-in for an email provider), then marks it sent.
//   BOOKING_API_URL=http://localhost:3000 INTERNAL_TOKEN=... MAIL_FILE=mail.jsonl node worker.js
import { appendFile } from "node:fs/promises";

const SUBJECTS = {
  booking_confirmed: (p) => `Your seat is booked: ${p.course_title}, ${p.starts_on}, ${p.place}`,
  booking_cancelled: (p) => `Your booking is cancelled: ${p.course_title}`,
  refund_completed: (p) => `Your refund is on its way: ${p.course_title}`,
};

export function createWorker({ apiUrl, token, mailFile, log = (line) => console.log(JSON.stringify(line)), crashAfterSend = false }) {
  const headers = { Authorization: `Bearer ${token}`, "Content-Type": "application/json" };
  const api = async (method, path, body) => {
    const res = await fetch(`${apiUrl}${path}`, { method, headers, body: body && JSON.stringify(body), signal: AbortSignal.timeout(5000) });
    if (!res.ok) throw new Error(`booking API answered ${res.status}`);
    return res.json();
  };

  // One round: everything unsent, oldest first. Returns how many were sent.
  async function runOnce() {
    const messages = await api("GET", "/internal/outbox?limit=10");
    let sent = 0;
    for (const m of messages) {
      try {
        const mail = { outbox_id: m.id, to: m.payload.email, subject: SUBJECTS[m.kind](m.payload), sent_at: new Date().toISOString() };
        await appendFile(mailFile, JSON.stringify(mail) + "\n");
        if (crashAfterSend) process.exit(3); // practice switch: dies after sending, before telling the API
        await api("POST", `/internal/outbox/${m.id}/sent`);
        log({ level: "info", msg: "sent", outbox_id: m.id, kind: m.kind });
        sent++;
      } catch (err) {
        log({ level: "warn", msg: "send failed", outbox_id: m.id, err: err.message });
        await api("POST", `/internal/outbox/${m.id}/failed`, { error: err.message }).catch(() => {});
      }
    }
    return sent;
  }
  return { runOnce };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const worker = createWorker({
    apiUrl: process.env.BOOKING_API_URL ?? "http://localhost:3000",
    token: process.env.INTERNAL_TOKEN,
    mailFile: process.env.MAIL_FILE ?? "mail.jsonl",
    crashAfterSend: process.env.CRASH_AFTER_SEND === "1",
  });
  const every = Number(process.env.POLL_MS ?? 1000);
  console.log(JSON.stringify({ level: "info", msg: "notifications worker started", every_ms: every }));
  const loop = async () => {
    try {
      await worker.runOnce();
    } catch (err) {
      console.log(JSON.stringify({ level: "error", msg: "round failed", err: err.message }));
    }
    setTimeout(loop, every);
  };
  loop();
}
