// Sign-up, login and the checks that protect routes. Passwords and tokens are never logged or returned.
import bcrypt from "bcryptjs";
import express from "express";
import { ipKeyGenerator, rateLimit } from "express-rate-limit";
import jwt from "jsonwebtoken";
import { z } from "zod";

const SignUp = z.object({
  email: z.email().toLowerCase(),
  name: z.string().trim().min(1).max(80),
  password: z.string().min(10).max(72), // bcrypt uses at most 72 bytes
});
const LogIn = z.object({ email: z.email().toLowerCase(), password: z.string().min(1) });
// Compared against when the email is unknown, so both answers take the same bcrypt time.
const DUMMY_HASH = bcrypt.hashSync("not-a-real-password-just-for-timing", 10);

export function authRoutes(db, secret, ApiError) {
  const router = express.Router();

  function read(schema, body) {
    const input = schema.safeParse(body ?? {});
    if (!input.success) {
      const issue = input.error.issues[0];
      throw new ApiError(400, "invalid", `${issue.path.join(".") || "body"}: ${issue.message}`);
    }
    return input.data;
  }

  router.post("/signup", async (req, res) => {
    const { email, name, password } = read(SignUp, req.body);
    const hash = await bcrypt.hash(password, 10);
    try {
      const { lastInsertRowid } = db.prepare(
        "INSERT INTO users (email, name, password_hash, role, created_at) VALUES (?, ?, ?, 'learner', ?)")
        .run(email, name, hash, new Date().toISOString());
      res.status(201).json({ id: Number(lastInsertRowid), email, name, role: "learner" });
    } catch (err) {
      if (err.code === "SQLITE_CONSTRAINT_UNIQUE") throw new ApiError(409, "email_taken", "An account with this email already exists");
      throw err;
    }
  });

  // 5 failed logins per email and address in 15 minutes; successful logins do not count.
  const loginLimit = rateLimit({
    windowMs: 15 * 60_000,
    limit: 5,
    skipSuccessfulRequests: true,
    keyGenerator: (req) => `${ipKeyGenerator(req.ip)}|${String(req.body?.email ?? "").toLowerCase()}`,
    handler: (req, res) => {
      req.log.warn({ event: "login_blocked", email: String(req.body?.email ?? "").toLowerCase() }, "security");
      res.status(429).json({
        error: { code: "too_many_logins", message: "Too many failed logins. Please wait 15 minutes and try again" },
      });
    },
  });

  router.post("/login", loginLimit, async (req, res) => {
    const { email, password } = read(LogIn, req.body);
    const user = db.prepare("SELECT * FROM users WHERE email = ?").get(email);
    // Always run bcrypt: an unknown email must not answer faster than a wrong password.
    const ok = await bcrypt.compare(password, user ? user.password_hash : DUMMY_HASH) && Boolean(user);
    // One answer for "no such user" and "wrong password", so nobody can test which emails exist.
    if (!ok) {
      req.log.warn({ event: "login_failed", email }, "security"); // the email only: never the password
      throw new ApiError(401, "bad_login", "Email or password is wrong");
    }
    const token = jwt.sign({ sub: user.id, email: user.email, role: user.role }, secret,
      { algorithm: "HS256", expiresIn: "1h" });
    res.json({ token, user: { id: user.id, email: user.email, name: user.name, role: user.role } });
  });

  return router;
}

export function requireAuth(secret, ApiError, db) {
  return (req, res, next) => {
    const [kind, token] = (req.get("Authorization") ?? "").split(" ");
    if (kind !== "Bearer" || !token) throw new ApiError(401, "login_required", "Please log in");
    let claims;
    try {
      claims = jwt.verify(token, secret, { algorithms: ["HS256"] });
    } catch {
      throw new ApiError(401, "login_required", "Your login has expired or is not valid. Please log in again");
    }
    // The token proves who logged in; the database says who they are NOW (deleted? role changed?).
    const user = db.prepare("SELECT id, email, role FROM users WHERE id = ?").get(claims.sub);
    if (!user) throw new ApiError(401, "login_required", "This account no longer exists. Please log in again");
    req.user = user;
    next();
  };
}

export function requireRole(role, ApiError) {
  return (req, res, next) => {
    if (req.user?.role !== role) throw new ApiError(403, "forbidden", "You are not allowed to do this");
    next();
  };
}
