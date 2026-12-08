// Give an existing account the admin role: node make-admin.js lead@example.com
import { openDb } from "./db.js";

const email = (process.argv[2] ?? "").toLowerCase();
const db = openDb(process.env.DB_PATH ?? "booking.db");
const { changes } = db.prepare("UPDATE users SET role = 'admin' WHERE email = ?").run(email);
console.log(changes ? `${email} is now an admin` : `No account for ${email}; sign up first`);
