// Sign-up, login and the checks that protect routes. Passwords and tokens are never logged or returned.
import bcrypt from "bcryptjs";
import express from "express";
import jwt from "jsonwebtoken";
import { z } from "zod";

const SignUp = z.object({
  email: z.email().toLowerCase(),
  name: z.string().trim().min(1).max(80),
  password: z.string().min(10).max(72), // bcrypt uses at most 72 bytes
});
const LogIn = z.object({ email: z.email().toLowerCase(), password: z.string().min(1) });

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

  router.post("/login", async (req, res) => {
    const { email, password } = read(LogIn, req.body);
    const user = db.prepare("SELECT * FROM users WHERE email = ?").get(email);
    const ok = user ? await bcrypt.compare(password, user.password_hash) : false;
    // One answer for "no such user" and "wrong password", so nobody can test which emails exist.
    if (!ok) throw new ApiError(401, "bad_login", "Email or password is wrong");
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
