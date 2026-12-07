// Start the API: JWT_SECRET=<long random text> npm start  (PORT and DB_PATH can be set too)
import { createApp } from "./app.js";
import { openDb } from "./db.js";

const secret = process.env.JWT_SECRET;
if (!secret || secret.length < 32) {
  console.error("Set JWT_SECRET to a random text of at least 32 characters (see .env.example).");
  process.exit(1);
}
const port = Number(process.env.PORT ?? 3000);
const db = openDb(process.env.DB_PATH ?? "booking.db");

createApp(db, { jwtSecret: secret }).listen(port, () => {
  console.log(`Booking API on http://localhost:${port}`);
});
